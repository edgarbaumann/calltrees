"""Call a Tree – web server (role A).

Start from the repo root:
    python -m uvicorn backend.main:app --reload --port 8000
Then open http://127.0.0.1:8000 (web page) and http://127.0.0.1:8000/api/state (data).
Contract: docs/vertrag.md
"""
from __future__ import annotations

import asyncio
import hmac
import json
import os
import re
import time
import uuid
from collections import deque
from datetime import datetime, timedelta
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import httpx
from pydantic import BaseModel, Field

from backend import auth, potholes, trees

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env", override=True)
ADOPTIONS_FILE = Path(os.getenv("ADOPTIONS_FILE") or Path(__file__).resolve().parent / "adoptions.json")  # gitignored
CRYPTO_TIMEOUT_S = 60  # background limit for one testnet transaction
TOKENS_PER_HOUR = 60  # LiveKit tokens per hour for the whole team (the tunnel link is public)
TUNNEL_HEADERS = ("cf-connecting-ip", "cf-ray", "x-forwarded-for")  # set by cloudflared

app = FastAPI(title="Call a Tree")
# Read-only from other origins; POST only from this laptop (see _local_only).
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET"], allow_headers=["*"])

STATE_LOCK = asyncio.Lock()  # certificate ids and the adoptions file
CHAIN_LOCK = asyncio.Lock()  # one transaction at a time (same wallet, same nonce)
BACKGROUND: set[asyncio.Task] = set()
TOKEN_TIMES: deque[float] = deque()
AUTH_ATTEMPTS: dict[str, deque[float]] = {}
AUTH_WINDOW_S = 300
AUTH_MAX_ATTEMPTS = 25


def _load_adoptions() -> list[dict]:
    try:
        data = json.loads(ADOPTIONS_FILE.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return []
    except Exception as exc:
        print(f"adoptions.json unreadable, starting empty ({type(exc).__name__})")
        return []
    return data if isinstance(data, list) else []


def _write_adoptions(text: str) -> None:
    tmp = ADOPTIONS_FILE.with_suffix(".tmp")
    tmp.write_text(text, encoding="utf-8")
    os.replace(tmp, ADOPTIONS_FILE)  # never leaves a half-written file


async def _save_adoptions() -> bool:
    """Call while holding STATE_LOCK."""
    text = json.dumps(STATE["adoptions"], ensure_ascii=False, indent=2)
    try:
        await asyncio.to_thread(_write_adoptions, text)
        return True
    except Exception as exc:
        print(f"adopt: could not save adoptions ({type(exc).__name__})")
        return False


async def _record_certificate(entry: dict) -> None:
    """Hold STATE_LOCK until the record is durable, before scheduling any transfer."""
    STATE["adoptions"].append(entry)
    if not await _save_adoptions():
        STATE["adoptions"].pop()
        raise HTTPException(503, "Certificate could not be saved.")


def _safe_error(exc: BaseException) -> str:
    """Error text for the log without anything that looks like a key or hash."""
    text = re.sub(r"(0x)?[0-9a-fA-F]{64}", "<hidden>", str(exc))
    return f"{type(exc).__name__}: {text[:160]}"


def _local_only(request: Request) -> None:
    """Writes come from the agent and check.py on this laptop. Through the tunnel only with the
    shared TOOL_KEY header (for an agent hosted in LiveKit Cloud); without TOOL_KEY in .env never."""
    if not any(h in request.headers for h in TUNNEL_HEADERS):
        return
    key = os.getenv("TOOL_KEY", "")
    sent = request.headers.get("x-tool-key", "")
    if key and hmac.compare_digest(sent.encode(), key.encode()):
        return
    raise HTTPException(403, "Only the tree agent may call this.")


STATE: dict = {"current_tree": trees.DEMO_TREE, "current_pothole": None, "adoptions": _load_adoptions()}
TREES_SEEN: dict[int, dict] = {trees.DEMO_TREE["tree_id"]: trees.DEMO_TREE}
POTHOLES_SEEN: dict[int, dict] = {}


class FindTreeIn(BaseModel):
    tree_id: int | None = Field(default=None, ge=1, le=9_999_999_999)
    address: str | None = None
    lat: float | None = None
    lon: float | None = None
    strict: bool = False


class AdoptIn(BaseModel):
    tree_id: int = Field(ge=1)
    amount: float = Field(default=5, ge=1, le=50, allow_inf_nan=False)  # euros, play money
    sponsor: str = Field(default="Anonymous", min_length=1, max_length=60)
    company: str | None = Field(default=None, max_length=80)  # optional: company sponsorship (Soll)


@app.get("/api/health")
def health() -> dict:
    return {"ok": True}


def _selected_tree(tree_id: int) -> dict:
    tree = trees.tree_by_id(tree_id)
    if tree is None:
        raise HTTPException(404, "Selected tree unavailable.")
    return tree


@app.post("/api/find_tree")
async def find_tree(body: FindTreeIn, request: Request) -> dict:
    _local_only(request)
    if body.tree_id is not None:
        tree = _selected_tree(body.tree_id)
    else:
        tree = await trees.find_tree(
            body.address, body.lat, body.lon, allow_demo_fallback=not body.strict
        )
    if tree.get("tree_id"):
        STATE["current_tree"] = tree
        TREES_SEEN[tree["tree_id"]] = tree
    return tree


@app.on_event("startup")
async def _preload() -> None:
    """Warm the local tree index and auth DB before requests arrive. Crypto loads in the background."""
    await asyncio.to_thread(auth.init_db)
    await asyncio.to_thread(trees.load_register)

    async def load() -> None:
        try:
            await asyncio.to_thread(__import__, "crypto.adoption")
            print("crypto module preloaded")
        except Exception as exc:
            print(f"crypto module not loaded yet ({type(exc).__name__}); adoptions stay pending")

    task = asyncio.create_task(load())
    BACKGROUND.add(task)
    task.add_done_callback(BACKGROUND.discard)


@app.get("/api/pothole")
async def find_pothole_get(address: str = Query(..., min_length=2, max_length=200)) -> dict:
    hole = await potholes.find_pothole(address, None, None)
    STATE["current_pothole"] = hole
    if hole.get("pothole_id"):
        POTHOLES_SEEN[int(hole["pothole_id"])] = hole
    return hole


@app.post("/api/find_pothole")
async def find_pothole(body: FindTreeIn, request: Request) -> dict:
    _local_only(request)
    hole = await potholes.find_pothole(body.address, body.lat, body.lon)
    STATE["current_pothole"] = hole
    if hole.get("pothole_id"):
        POTHOLES_SEEN[int(hole["pothole_id"])] = hole
    return hole


class FixPotholeIn(BaseModel):
    pothole_id: int = Field(ge=1)
    amount: float = Field(default=5, ge=1, le=50, allow_inf_nan=False)
    sponsor: str = Field(default="Anonymous", min_length=1, max_length=60)
    company: str | None = Field(default=None, max_length=80)


async def _send_pothole_to_chain(entry: dict, sponsor_label: str) -> None:
    try:
        from crypto.adoption import send_pothole

        async with CHAIN_LOCK:
            tx_url = await asyncio.wait_for(
                asyncio.to_thread(send_pothole, entry["pothole_id"], entry["amount"], sponsor_label),
                timeout=CRYPTO_TIMEOUT_S,
            )
    except Exception as exc:
        print(f"pothole #{entry['certificate_id']}: blockchain step failed, stays pending ({_safe_error(exc)})")
        return
    if tx_url:
        async with STATE_LOCK:
            entry["tx_url"] = str(tx_url)
            await _save_adoptions()


@app.post("/api/fix_pothole")
async def fix_pothole(body: FixPotholeIn, request: Request) -> dict:
    """Same certificate flow as adopt, for one rough street from OpenStreetMap. Play money."""
    _local_only(request)
    hole = POTHOLES_SEEN.get(body.pothole_id, {})
    sponsor_label = f"{body.sponsor} ({body.company})" if body.company else body.sponsor
    async with STATE_LOCK:
        certificate_id = len(STATE["adoptions"]) + 1
        entry = {
            "certificate_id": certificate_id,
            "kind": "pothole",
            "pothole_id": body.pothole_id,
            "tree_id": body.pothole_id,
            "species": hole.get("kind") or "rough road",
            "street": hole.get("street"),
            "lat": hole.get("lat"),
            "lon": hole.get("lon"),
            "sponsor": body.sponsor,
            "company": body.company,
            "amount": body.amount,
            "tx_url": None,
            "time": datetime.now().strftime("%H:%M"),
        }
        await _record_certificate(entry)
    task = asyncio.create_task(_send_pothole_to_chain(entry, sponsor_label))
    BACKGROUND.add(task)
    task.add_done_callback(BACKGROUND.discard)
    return {"ok": False, "pending": True, "certificate_id": certificate_id}


async def _send_to_chain(entry: dict, sponsor_label: str) -> None:
    """Runs in the background: one testnet transaction, then the certificate gets its link."""
    try:
        from crypto.adoption import send_adoption  # built by the crypto person (B or D)

        async with CHAIN_LOCK:
            tx_url = await asyncio.wait_for(
                asyncio.to_thread(send_adoption, entry["tree_id"], entry["amount"], sponsor_label),
                timeout=CRYPTO_TIMEOUT_S,
            )
    except Exception as exc:  # module missing, no test funds, timeout ...
        print(f"adopt #{entry['certificate_id']}: blockchain step failed, stays pending ({_safe_error(exc)})")
        return
    if tx_url:
        async with STATE_LOCK:
            entry["tx_url"] = str(tx_url)
            if not auth.using_supabase():
                await _save_adoptions()
        if auth.using_supabase() and entry.get("certificate_id"):
            try:
                await asyncio.to_thread(auth.update_certificate_tx_supabase, int(entry["certificate_id"]), str(tx_url))
            except Exception as exc:
                print(f"adopt #{entry['certificate_id']}: supabase tx update skipped ({_safe_error(exc)})")
        print(f"adopt #{entry['certificate_id']}: on the testnet")


@app.post("/api/adopt")
async def adopt(body: AdoptIn, request: Request) -> dict:
    """Save locally and return immediately while Fuji processes the transfer."""
    _local_only(request)
    tree = TREES_SEEN.get(body.tree_id, {})
    sponsor_label = f"{body.sponsor} ({body.company})" if body.company else body.sponsor
    async with STATE_LOCK:
        certificate_id = len(STATE["adoptions"]) + 1
        entry = {
            "certificate_id": certificate_id,
            "tree_id": body.tree_id,
            "species": tree.get("species"),
            "street": tree.get("street"),
            "lat": tree.get("lat"),
            "lon": tree.get("lon"),
            "sponsor": body.sponsor,
            "company": body.company,
            "amount": body.amount,
            "tx_url": None,
            "time": datetime.now().strftime("%H:%M"),
        }
        await _record_certificate(entry)

    task = asyncio.create_task(_send_to_chain(entry, sponsor_label))
    BACKGROUND.add(task)
    task.add_done_callback(BACKGROUND.discard)
    return {"ok": False, "pending": True, "certificate_id": certificate_id}


class RegisterIn(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=8, max_length=128)
    name: str = Field(min_length=1, max_length=60)
    company: str | None = Field(default=None, max_length=80)
    account_type: str = Field(default="citizen", max_length=20)


class LoginIn(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)


class AccountAdoptIn(BaseModel):
    tree_id: int = Field(ge=1)
    amount: float = Field(default=10, ge=1, le=50, allow_inf_nan=False)
    company: str | None = Field(default=None, max_length=80)


class AccountRoadIn(BaseModel):
    pothole_id: int = Field(ge=1)
    amount: float = Field(default=10, ge=1, le=50, allow_inf_nan=False)
    company: str | None = Field(default=None, max_length=80)


class GoogleAuthIn(BaseModel):
    credential: str = Field(min_length=20, max_length=8192)
    account_type: str = Field(default="citizen", max_length=20)
    company: str | None = Field(default=None, max_length=80)


class BatchAdoptIn(BaseModel):
    tree_ids: list[int] = Field(min_length=1, max_length=20)
    amount_per_tree: float = Field(default=10, ge=1, le=50, allow_inf_nan=False)
    company: str | None = Field(default=None, max_length=80)


class BatchPotholesIn(BaseModel):
    pothole_ids: list[int] = Field(min_length=1, max_length=20)
    amount_per_road: float = Field(default=10, ge=1, le=50, allow_inf_nan=False)
    company: str | None = Field(default=None, max_length=80)


class ProfileUpdateIn(BaseModel):
    name: str | None = Field(default=None, max_length=60)
    company: str | None = Field(default=None, max_length=80)
    account_type: str | None = Field(default=None, max_length=20)
    preferred_language: str | None = Field(default=None, max_length=16)
    vat_id: str | None = Field(default=None, max_length=32)
    billing_address: str | None = Field(default=None, max_length=200)
    billing_email: str | None = Field(default=None, max_length=254)
    payment_method_type: str | None = Field(default=None, max_length=20)
    payment_label: str | None = Field(default=None, max_length=60)
    payment_last4: str | None = Field(default=None, max_length=16)
    payment_expiry: str | None = Field(default=None, max_length=7)
    wallet_address: str | None = Field(default=None, max_length=64)
    email_notifications: bool | None = None


class TreeIntelIn(BaseModel):
    tree_id: int | None = Field(default=None, ge=1)
    species: str = Field(min_length=1, max_length=160)
    street: str | None = Field(default=None, max_length=120)
    planted: int | None = None


class TreeNewsIn(BaseModel):
    street: str = Field(min_length=1, max_length=120)
    district: int | None = None


GCP_PROJECT_HINT = "finanz-508911"


def _google_client_id() -> str:
    return (os.getenv("GOOGLE_CLIENT_ID") or "").strip()


async def _verify_google_id_token(credential: str, expected_client_id: str) -> dict:
    """Verify a Google Identity Services ID token server-side via Google's tokeninfo endpoint."""
    async with httpx.AsyncClient(timeout=5.0) as client:
        resp = await client.get(
            "https://oauth2.googleapis.com/tokeninfo",
            params={"id_token": credential},
        )
    if resp.status_code != 200:
        raise HTTPException(401, "Invalid Google sign-in token.")
    data = resp.json()
    if data.get("aud") != expected_client_id:
        raise HTTPException(401, "Google sign-in token audience mismatch.")
    if data.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
        raise HTTPException(401, "Invalid Google token issuer.")
    verified = data.get("email_verified")
    if verified not in (True, "true", "True"):
        raise HTTPException(401, "Google account email is not verified.")
    try:
        if int(data.get("exp", 0)) <= int(time.time()):
            raise HTTPException(401, "Google sign-in token has expired.")
    except (TypeError, ValueError):
        raise HTTPException(401, "Invalid Google token expiry.") from None
    sub = str(data.get("sub") or "").strip()
    email = str(data.get("email") or "").strip()
    name = str(data.get("name") or data.get("given_name") or "").strip()
    if not sub or not email:
        raise HTTPException(401, "Google token missing account identity.")
    return {"sub": sub, "email": email, "name": name}


def _client_key(request: Request) -> str:
    return request.client.host if request.client else "local"


def _check_auth_rate(request: Request) -> None:
    key = _client_key(request)
    now = time.monotonic()
    bucket = AUTH_ATTEMPTS.setdefault(key, deque())
    while bucket and now - bucket[0] > AUTH_WINDOW_S:
        bucket.popleft()
    if len(bucket) >= AUTH_MAX_ATTEMPTS:
        raise HTTPException(429, "Too many authentication attempts. Please wait a few minutes.")
    bucket.append(now)


def _check_same_origin(request: Request) -> None:
    origin = request.headers.get("origin")
    if not origin:
        return
    expected = f"{request.url.scheme}://{request.headers.get('host', '')}"
    if origin.rstrip("/") != expected.rstrip("/"):
        raise HTTPException(403, "Cross-origin requests are not allowed.")


def _set_session_cookie(response: Response, request: Request, token: str) -> None:
    response.set_cookie(
        key=auth.SESSION_COOKIE,
        value=token,
        max_age=auth.SESSION_TTL_S,
        httponly=True,
        samesite="lax",
        secure=request.url.scheme == "https",
        path="/",
    )


def _clear_session_cookie(response: Response, request: Request) -> None:
    response.delete_cookie(
        key=auth.SESSION_COOKIE,
        httponly=True,
        samesite="lax",
        secure=request.url.scheme == "https",
        path="/",
    )


async def _current_user(request: Request) -> dict | None:
    token = request.cookies.get(auth.SESSION_COOKIE)
    if not token:
        return None
    return await asyncio.to_thread(auth.get_session_user, token)


async def _require_user(request: Request) -> dict:
    user = await _current_user(request)
    if user is None:
        raise HTTPException(401, "Sign in required.")
    return user


def _owns_certificate(entry: dict, user: dict) -> bool:
    owner_id = entry.get("user_id")
    if owner_id is not None:
        return int(owner_id) == int(user["id"])
    user_company = (user.get("company") or "").strip().lower()
    entry_company = (entry.get("company") or "").strip().lower()
    if user_company and entry_company and user_company == entry_company:
        return True
    user_name = (user.get("name") or "").strip().lower()
    entry_sponsor = (entry.get("sponsor") or "").strip().lower()
    return bool(user_name and entry_sponsor and user_name == entry_sponsor)


def _summarize_companies(adoptions: list[dict], only_company: str | None = None) -> list[dict]:
    groups: dict[str, dict] = {}
    filter_key = (only_company or "").strip().lower()
    for a in adoptions:
        company = (a.get("company") or "").strip()
        if not company:
            continue
        key = company.lower()
        if filter_key and key != filter_key:
            continue
        bucket = groups.setdefault(
            key,
            {
                "company": company,
                "trees": set(),
                "roads": set(),
                "total_eur": 0.0,
                "certificates": [],
            },
        )
        if a.get("kind") == "pothole":
            bucket["roads"].add(a.get("pothole_id") or a.get("tree_id"))
        elif a.get("tree_id") is not None:
            bucket["trees"].add(a["tree_id"])
        bucket["total_eur"] += float(a.get("amount") or 0)
        bucket["certificates"].append(
            {
                "certificate_id": a.get("certificate_id"),
                "kind": a.get("kind") or "tree",
                "tree_id": a.get("tree_id"),
                "species": a.get("species"),
                "street": a.get("street"),
                "amount": a.get("amount"),
                "tx_url": a.get("tx_url"),
                "time": a.get("time"),
            }
        )
    result = []
    for bucket in groups.values():
        result.append(
            {
                "company": bucket["company"],
                "tree_count": len(bucket["trees"]),
                "road_count": len(bucket["roads"]),
                "certificate_count": len(bucket["certificates"]),
                "total_eur": round(bucket["total_eur"], 2),
                "certificates": list(reversed(bucket["certificates"])),
            }
        )
    result.sort(key=lambda item: (-item["total_eur"], item["company"].lower()))
    return result


@app.post("/api/auth/register", status_code=201)
async def register(body: RegisterIn, request: Request, response: Response) -> dict:
    _check_same_origin(request)
    _check_auth_rate(request)
    response.headers["Cache-Control"] = "no-store"
    try:
        user = await asyncio.to_thread(
            auth.register_user,
            body.email,
            body.password,
            body.name,
            body.company,
            body.account_type,
        )
    except FileExistsError as exc:
        raise HTTPException(409, str(exc)) from None
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None
    token = await asyncio.to_thread(auth.create_session, user["id"])
    _set_session_cookie(response, request, token)
    return {"user": user}


@app.post("/api/auth/login")
async def login(body: LoginIn, request: Request, response: Response) -> dict:
    _check_same_origin(request)
    _check_auth_rate(request)
    response.headers["Cache-Control"] = "no-store"
    user = await asyncio.to_thread(auth.authenticate_user, body.email, body.password)
    if user is None:
        raise HTTPException(401, "Invalid email or password.")
    token = await asyncio.to_thread(auth.create_session, user["id"])
    _set_session_cookie(response, request, token)
    return {"user": user}


@app.post("/api/auth/logout")
async def logout(request: Request, response: Response) -> dict:
    _check_same_origin(request)
    response.headers["Cache-Control"] = "no-store"
    token = request.cookies.get(auth.SESSION_COOKIE)
    await asyncio.to_thread(auth.delete_session, token)
    _clear_session_cookie(response, request)
    return {"ok": True}


@app.get("/api/auth/me")
async def auth_me(request: Request, response: Response) -> dict:
    response.headers["Cache-Control"] = "no-store"
    user = await _current_user(request)
    return {"user": user}


@app.get("/api/auth/config")
async def auth_config(response: Response) -> dict:
    response.headers["Cache-Control"] = "no-store"
    client_id = _google_client_id()
    return {
        "google_enabled": bool(client_id),
        "google_client_id": client_id or None,
        "gcp_project": GCP_PROJECT_HINT,
        "setup_url": f"https://console.cloud.google.com/auth/clients/create?project={GCP_PROJECT_HINT}",
    }


@app.post("/api/auth/google")
async def auth_google(body: GoogleAuthIn, request: Request, response: Response) -> dict:
    _check_same_origin(request)
    _check_auth_rate(request)
    response.headers["Cache-Control"] = "no-store"
    client_id = _google_client_id()
    if not client_id:
        raise HTTPException(503, "Google Sign-In is not configured yet (set GOOGLE_CLIENT_ID in .env).")
    claims = await _verify_google_id_token(body.credential, client_id)
    try:
        user = await asyncio.to_thread(
            auth.upsert_google_user,
            claims["sub"],
            claims["email"],
            claims["name"],
            body.account_type,
            body.company,
        )
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None
    token = await asyncio.to_thread(auth.create_session, user["id"])
    _set_session_cookie(response, request, token)
    return {"user": user}


@app.get("/api/trees/suggest")
async def suggest_trees_endpoint(
    district: int | None = Query(default=None, ge=1, le=23),
    query: str | None = Query(default=None, max_length=120),
    count: int = Query(default=5, ge=1, le=20),
) -> dict:
    async with STATE_LOCK:
        adopted_ids = {int(a["tree_id"]) for a in STATE["adoptions"] if a.get("kind") != "pothole" and a.get("tree_id")}
    items = await asyncio.to_thread(trees.suggest_trees, district, query, count, adopted_ids)
    for item in items:
        if item.get("tree_id"):
            TREES_SEEN[int(item["tree_id"])] = item
    return {"trees": items}


@app.get("/api/potholes/suggest")
async def suggest_potholes_endpoint(
    address: str | None = Query(default=None, max_length=200),
    count: int = Query(default=5, ge=1, le=20),
) -> dict:
    items = await potholes.find_potholes_batch(address, count)
    for item in items:
        if item.get("pothole_id"):
            POTHOLES_SEEN[int(item["pothole_id"])] = item
    return {"potholes": items}


@app.post("/api/account/adopt_batch")
async def account_adopt_batch(body: BatchAdoptIn, request: Request) -> dict:
    _check_same_origin(request)
    user = await _require_user(request)
    unique_ids = list(dict.fromkeys(int(tid) for tid in body.tree_ids if tid >= 1))
    if not unique_ids:
        raise HTTPException(422, "Select at least one tree.")
    resolved: list[dict] = []
    for tid in unique_ids:
        tree = TREES_SEEN.get(tid) or trees.tree_by_id(tid)
        if not tree:
            raise HTTPException(404, f"Tree #{tid} unavailable.")
        TREES_SEEN[tid] = tree
        resolved.append(tree)
    company = (body.company or user.get("company") or "").strip() or None
    sponsor = user["name"]
    sponsor_label = f"{sponsor} ({company})" if company else sponsor
    batch_id = f"batch-{uuid.uuid4().hex[:8]}"
    now_hm = datetime.now().strftime("%H:%M")
    if auth.using_supabase():
        payload_items = [
            {
                "kind": "tree",
                "tree_id": int(tree["tree_id"]),
                "species": tree.get("species"),
                "street": tree.get("street"),
                "lat": tree.get("lat"),
                "lon": tree.get("lon"),
                "sponsor": sponsor,
                "company": company,
                "amount": body.amount_per_tree,
                "tx_url": None,
                "time": now_hm,
            }
            for tree in resolved
        ]
        created = await asyncio.to_thread(auth.create_certificates_supabase, int(user["id"]), batch_id, payload_items)
        async with STATE_LOCK:
            STATE["adoptions"].extend(created)
    else:
        created = []
        async with STATE_LOCK:
            base_id = len(STATE["adoptions"])
            for idx, tree in enumerate(resolved, start=1):
                entry = {
                    "certificate_id": base_id + idx,
                    "batch_id": batch_id,
                    "user_id": user["id"],
                    "tree_id": int(tree["tree_id"]),
                    "species": tree.get("species"),
                    "street": tree.get("street"),
                    "lat": tree.get("lat"),
                    "lon": tree.get("lon"),
                    "sponsor": sponsor,
                    "company": company,
                    "amount": body.amount_per_tree,
                    "tx_url": None,
                    "time": now_hm,
                }
                STATE["adoptions"].append(entry)
                created.append(entry)
            if not await _save_adoptions():
                del STATE["adoptions"][base_id:]
                raise HTTPException(503, "Certificates could not be saved.")
    for entry in created:
        task = asyncio.create_task(_send_to_chain(entry, sponsor_label))
        BACKGROUND.add(task)
        task.add_done_callback(BACKGROUND.discard)
    return {
        "ok": True,
        "batch_id": batch_id,
        "count": len(created),
        "total_eur": round(body.amount_per_tree * len(created), 2),
        "certificates": created,
    }


@app.post("/api/account/fix_potholes_batch")
async def account_fix_potholes_batch(body: BatchPotholesIn, request: Request) -> dict:
    _check_same_origin(request)
    user = await _require_user(request)
    unique_ids = list(dict.fromkeys(int(pid) for pid in body.pothole_ids if pid >= 1))
    if not unique_ids:
        raise HTTPException(422, "Select at least one rough road.")
    resolved: list[dict] = []
    for pid in unique_ids:
        hole = POTHOLES_SEEN.get(pid) or potholes.DEMO_BY_ID.get(pid)
        if not hole:
            raise HTTPException(404, f"Rough road #{pid} unavailable. Search again first.")
        POTHOLES_SEEN[pid] = hole
        resolved.append(hole)
    company = (body.company or user.get("company") or "").strip() or None
    sponsor = user["name"]
    sponsor_label = f"{sponsor} ({company})" if company else sponsor
    batch_id = f"roads-{uuid.uuid4().hex[:8]}"
    created: list[dict] = []
    async with STATE_LOCK:
        base_id = len(STATE["adoptions"])
        now_hm = datetime.now().strftime("%H:%M")
        for idx, hole in enumerate(resolved, start=1):
            entry = {
                "certificate_id": base_id + idx,
                "batch_id": batch_id,
                "user_id": user["id"],
                "kind": "pothole",
                "pothole_id": int(hole["pothole_id"]),
                "tree_id": int(hole["pothole_id"]),
                "species": hole.get("kind") or "rough road",
                "street": hole.get("street"),
                "lat": hole.get("lat"),
                "lon": hole.get("lon"),
                "sponsor": sponsor,
                "company": company,
                "amount": body.amount_per_road,
                "tx_url": None,
                "time": now_hm,
            }
            STATE["adoptions"].append(entry)
            created.append(entry)
        if not await _save_adoptions():
            del STATE["adoptions"][base_id:]
            raise HTTPException(503, "Certificates could not be saved.")
    for entry in created:
        task = asyncio.create_task(_send_pothole_to_chain(entry, sponsor_label))
        BACKGROUND.add(task)
        task.add_done_callback(BACKGROUND.discard)
    return {
        "ok": True,
        "batch_id": batch_id,
        "count": len(created),
        "total_eur": round(body.amount_per_road * len(created), 2),
        "certificates": created,
    }


@app.api_route("/api/account/profile", methods=["PATCH", "POST"])
async def account_profile_update(body: ProfileUpdateIn, request: Request, response: Response) -> dict:
    _check_same_origin(request)
    response.headers["Cache-Control"] = "no-store"
    user = await _require_user(request)
    payload = body.model_dump(exclude_unset=True)
    try:
        updated = await asyncio.to_thread(auth.update_user_profile, int(user["id"]), payload)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None
    if not updated:
        raise HTTPException(404, "Account not found.")
    return {"user": updated}


@app.post("/api/trees/intel")
async def tree_intel_olostep(body: TreeIntelIn) -> dict:
    """Live botanical care, ecological value & local context powered by Olostep Answers API."""
    key = (os.getenv("OLOSTEP_API_KEY") or "").strip()
    if not key:
        raise HTTPException(503, "Olostep is not configured (OLOSTEP_API_KEY missing).")
    street_part = f" on {body.street} in Vienna" if body.street else " in Vienna"
    year_part = f", planted in {body.planted}" if body.planted else ""
    task = (
        f"Provide concise, factual urban forestry insights for the street tree species "
        f"'{body.species}'{street_part}{year_part}. "
        f"Return: (1) care_guide: seasonal watering and maintenance needs in Central Europe in 2 short sentences; "
        f"(2) urban_benefit: shade, heat resilience, and biodiversity value in 2 short sentences; "
        f"(3) local_note: one interesting botanical or Vienna context fact in 1 short sentence."
    )
    payload = {
        "task": task[:650],
        "json_format": {
            "care_guide": "",
            "urban_benefit": "",
            "local_note": "",
        },
    }
    try:
        async with httpx.AsyncClient(timeout=38.0) as client:
            resp = await client.post(
                "https://api.olostep.com/v1/answers",
                json=payload,
                headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
            )
            resp.raise_for_status()
            data = resp.json()
        result = data.get("result") or {}
        raw_json = result.get("json_content") or "{}"
        parsed = json.loads(raw_json) if isinstance(raw_json, str) else raw_json
        sources = [str(s) for s in (result.get("sources") or []) if isinstance(s, str) and s.startswith("http")][:3]
        return {
            "provider": "Olostep",
            "care_guide": str(parsed.get("care_guide") or "").strip()[:500],
            "urban_benefit": str(parsed.get("urban_benefit") or "").strip()[:500],
            "local_note": str(parsed.get("local_note") or "").strip()[:350],
            "sources": sources,
        }
    except Exception as exc:
        raise HTTPException(502, f"Olostep lookup failed ({type(exc).__name__}).") from None


@app.post("/api/trees/news")
async def tree_city_news_apify(body: TreeNewsIn) -> dict:
    """Live City of Vienna (wien.gv.at) street & greening updates via Apify with Olostep fallback."""
    token = (os.getenv("APIFY_TOKEN") or "").strip()
    olostep_key = (os.getenv("OLOSTEP_API_KEY") or "").strip()
    street = body.street.strip()
    articles: list[dict] = []
    provider = "Apify"

    if token:
        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                resp = await client.get(
                    "https://rag-web-browser.apify.actor/search",
                    params={
                        "query": f"site:wien.gv.at {street} Wien",
                        "maxResults": 2,
                        "scrapingTool": "raw-http",
                        "requestTimeoutSecs": 10,
                    },
                    headers={"Authorization": f"Bearer {token}"},
                )
                resp.raise_for_status()
                data = resp.json()
            for item in (data if isinstance(data, list) else [])[:3]:
                if not isinstance(item, dict):
                    continue
                meta = item.get("metadata") or {}
                search = item.get("searchResult") or {}
                title = str(meta.get("title") or search.get("title") or "").strip()
                url = str(meta.get("url") or search.get("url") or "").strip()
                desc = re.sub(r"\s+", " ", str(search.get("description") or item.get("markdown") or "").strip())[:240]
                if title and url.startswith("http"):
                    articles.append({"title": title[:140], "summary": desc, "url": url[:260]})
        except Exception:
            articles = []

    if not articles and olostep_key:
        provider = "Olostep"
        try:
            async with httpx.AsyncClient(timeout=35.0) as client:
                resp = await client.post(
                    "https://api.olostep.com/v1/answers",
                    json={
                        "task": f"Find up to 2 official City of Vienna (wien.gv.at) updates or pages about {street} in Vienna, greening, trees, or street projects. Return short title, summary, and url.",
                        "json_format": {"title": "", "summary": "", "url": ""},
                    },
                    headers={"Authorization": f"Bearer {olostep_key}", "Content-Type": "application/json"},
                )
                resp.raise_for_status()
                data = resp.json()
            res_obj = data.get("result") or {}
            raw = res_obj.get("json_content") or "{}"
            parsed = json.loads(raw) if isinstance(raw, str) else raw
            sources = [str(s) for s in (res_obj.get("sources") or []) if isinstance(s, str) and s.startswith("http")]
            title = str(parsed.get("title") or f"City of Vienna · {street}").strip()
            summary = str(parsed.get("summary") or "").strip()
            url = str(parsed.get("url") or (sources[0] if sources else "https://www.wien.gv.at/umwelt/stadtbaeume")).strip()
            if summary or url.startswith("http"):
                articles.append({"title": title[:140], "summary": summary[:260], "url": url[:260]})
        except Exception as exc:
            raise HTTPException(502, f"City news lookup failed ({type(exc).__name__}).") from None

    if not token and not olostep_key:
        raise HTTPException(503, "Neither APIFY_TOKEN nor OLOSTEP_API_KEY is configured.")
    return {"provider": provider, "street": street, "articles": articles}


@app.get("/api/account/certificates")
async def account_certificates(request: Request, response: Response) -> dict:
    response.headers["Cache-Control"] = "no-store"
    user = await _require_user(request)
    if auth.using_supabase():
        mine = await asyncio.to_thread(auth.list_user_certificates_supabase, user)
    else:
        async with STATE_LOCK:
            mine = [dict(a) for a in STATE["adoptions"] if _owns_certificate(a, user)]
        mine.reverse()
    company_summaries = _summarize_companies(mine, user.get("company")) if user.get("company") else _summarize_companies(mine)
    return {
        "user": user,
        "certificates": mine,
        "company_impact": company_summaries[0] if company_summaries else None,
    }


@app.post("/api/account/adopt")
async def account_adopt(body: AccountAdoptIn, request: Request) -> dict:
    _check_same_origin(request)
    user = await _require_user(request)
    tree = TREES_SEEN.get(body.tree_id) or trees.tree_by_id(body.tree_id)
    if not tree:
        raise HTTPException(404, "Selected tree unavailable.")
    TREES_SEEN[body.tree_id] = tree
    company = (body.company or user.get("company") or "").strip() or None
    sponsor = user["name"]
    sponsor_label = f"{sponsor} ({company})" if company else sponsor
    now_hm = datetime.now().strftime("%H:%M")
    if auth.using_supabase():
        created = await asyncio.to_thread(
            auth.create_certificates_supabase,
            int(user["id"]),
            None,
            [
                {
                    "kind": "tree",
                    "tree_id": body.tree_id,
                    "species": tree.get("species"),
                    "street": tree.get("street"),
                    "lat": tree.get("lat"),
                    "lon": tree.get("lon"),
                    "sponsor": sponsor,
                    "company": company,
                    "amount": body.amount,
                    "tx_url": None,
                    "time": now_hm,
                }
            ],
        )
        entry = created[0]
        certificate_id = entry["certificate_id"]
        async with STATE_LOCK:
            STATE["adoptions"].append(entry)
    else:
        async with STATE_LOCK:
            certificate_id = len(STATE["adoptions"]) + 1
            entry = {
                "certificate_id": certificate_id,
                "user_id": user["id"],
                "tree_id": body.tree_id,
                "species": tree.get("species"),
                "street": tree.get("street"),
                "lat": tree.get("lat"),
                "lon": tree.get("lon"),
                "sponsor": sponsor,
                "company": company,
                "amount": body.amount,
                "tx_url": None,
                "time": now_hm,
            }
            await _record_certificate(entry)
    task = asyncio.create_task(_send_to_chain(entry, sponsor_label))
    BACKGROUND.add(task)
    task.add_done_callback(BACKGROUND.discard)
    return {"ok": False, "pending": True, "certificate_id": certificate_id, "certificate": entry}


@app.post("/api/account/fix_pothole")
async def account_fix_pothole(body: AccountRoadIn, request: Request) -> dict:
    _check_same_origin(request)
    user = await _require_user(request)
    hole = POTHOLES_SEEN.get(body.pothole_id)
    if not hole and STATE.get("current_pothole") and int(STATE["current_pothole"].get("pothole_id") or 0) == body.pothole_id:
        hole = STATE["current_pothole"]
    if not hole:
        raise HTTPException(404, "Selected rough road unavailable. Search for the street first.")
    company = (body.company or user.get("company") or "").strip() or None
    sponsor = user["name"]
    sponsor_label = f"{sponsor} ({company})" if company else sponsor
    async with STATE_LOCK:
        certificate_id = len(STATE["adoptions"]) + 1
        entry = {
            "certificate_id": certificate_id,
            "user_id": user["id"],
            "kind": "pothole",
            "pothole_id": body.pothole_id,
            "tree_id": body.pothole_id,
            "species": hole.get("kind") or "rough road",
            "street": hole.get("street"),
            "lat": hole.get("lat"),
            "lon": hole.get("lon"),
            "sponsor": sponsor,
            "company": company,
            "amount": body.amount,
            "tx_url": None,
            "time": datetime.now().strftime("%H:%M"),
        }
        await _record_certificate(entry)
    task = asyncio.create_task(_send_pothole_to_chain(entry, sponsor_label))
    BACKGROUND.add(task)
    task.add_done_callback(BACKGROUND.discard)
    return {"ok": False, "pending": True, "certificate_id": certificate_id, "certificate": entry}


@app.get("/api/companies/impact")
async def companies_impact() -> dict:
    if auth.using_supabase():
        try:
            adoptions = await asyncio.to_thread(auth.list_all_certificates_supabase)
        except Exception:
            adoptions = []
    else:
        async with STATE_LOCK:
            adoptions = list(STATE["adoptions"])
    companies = _summarize_companies(adoptions)
    return {
        "companies": companies,
        "total_companies": len(companies),
        "total_trees": sum(c["tree_count"] for c in companies),
        "total_eur": round(sum(c["total_eur"] for c in companies), 2),
    }


@app.get("/api/state")
async def state() -> dict:
    if auth.using_supabase():
        try:
            adoptions = await asyncio.to_thread(auth.list_all_certificates_supabase)
            return {
                "current_tree": STATE["current_tree"],
                "current_pothole": None,
                "adoptions": adoptions,
            }
        except Exception:
            pass
    return STATE


@app.get("/api/token")
def token(
    response: Response,
    tree_id: int | None = Query(None, ge=1, le=9_999_999_999),
    lang: str | None = Query(None, max_length=16),
) -> dict:
    """LiveKit access for web/talk.html: a fresh room per visit; the agent joins automatically
    (agent_name is empty in backend/agent.py). Needs LIVEKIT_* in .env.
    Limited to TOKENS_PER_HOUR, because every token can start a paid Percept-1 session."""
    response.headers["Cache-Control"] = "no-store"
    if tree_id is not None:
        _selected_tree(tree_id)
    url, key, secret = (os.getenv(n) for n in ("LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"))
    if not (url and key and secret):
        raise HTTPException(503, "LiveKit is not configured on this laptop (.env)")
    now = time.monotonic()
    while TOKEN_TIMES and now - TOKEN_TIMES[0] > 3600:
        TOKEN_TIMES.popleft()
    if len(TOKEN_TIMES) >= TOKENS_PER_HOUR:
        raise HTTPException(429, "Too many calls this hour. Ask Nils to restart the server.")
    TOKEN_TIMES.append(now)
    from livekit import api  # imported here so the server also starts without livekit-api

    room = f"tree-{uuid.uuid4().hex[:8]}"
    access = (
        api.AccessToken(key, secret)
        .with_identity(f"visitor-{uuid.uuid4().hex[:6]}")
        .with_name("Visitor")
        .with_grants(api.VideoGrants(room_join=True, room=room, can_publish=True, can_subscribe=True))
        .with_ttl(timedelta(hours=1))
    )
    attrs = {}
    result = {"server_url": url, "room": room}
    if tree_id is not None:
        attrs["tree_id"] = str(tree_id)
        result["tree_id"] = tree_id
    clean_lang = (lang or "").strip()
    if clean_lang and re.match(r"^[a-zA-Z-]{2,12}$", clean_lang):
        attrs["lang"] = clean_lang
    if attrs:
        access.with_attributes(attrs)
    result["participant_token"] = access.to_jwt()
    return result


# The server also serves the web page (T-8: one app). Must stay the last line.
app.mount("/", StaticFiles(directory=ROOT / "web", html=True), name="web")
