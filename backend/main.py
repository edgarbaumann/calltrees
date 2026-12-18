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
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from backend import potholes, trees

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")
ADOPTIONS_FILE = Path(os.getenv("ADOPTIONS_FILE") or Path(__file__).resolve().parent / "adoptions.json")  # gitignored
ADOPT_WAIT_S = 4.0  # the agent tool answers in < 5 s; the chain step goes on in the background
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


async def _save_adoptions() -> None:
    """Call while holding STATE_LOCK."""
    text = json.dumps(STATE["adoptions"], ensure_ascii=False, indent=2)
    try:
        await asyncio.to_thread(_write_adoptions, text)
    except Exception as exc:
        print(f"adopt: could not save adoptions ({type(exc).__name__})")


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
    address: str | None = None
    lat: float | None = None
    lon: float | None = None


class AdoptIn(BaseModel):
    tree_id: int = Field(ge=1)
    amount: float = Field(default=5, ge=1, le=50, allow_inf_nan=False)  # euros, play money
    sponsor: str = Field(default="Anonymous", min_length=1, max_length=60)
    company: str | None = Field(default=None, max_length=80)  # optional: company sponsorship (Soll)


@app.get("/api/health")
def health() -> dict:
    return {"ok": True}


@app.post("/api/find_tree")
async def find_tree(body: FindTreeIn, request: Request) -> dict:
    _local_only(request)
    tree = await trees.find_tree(body.address, body.lat, body.lon)
    STATE["current_tree"] = tree
    if tree.get("tree_id"):
        TREES_SEEN[tree["tree_id"]] = tree
    return tree


@app.on_event("startup")
async def _preload_crypto() -> None:
    """Import the crypto module (web3, about 1 s) at start, not during the first adoption,
    so the first adoption also fits into the 4 s wait. Missing module = fine, adopt stays pending."""
    async def load() -> None:
        try:
            await asyncio.to_thread(__import__, "crypto.adoption")
            print("crypto module preloaded")
        except Exception as exc:
            print(f"crypto module not loaded yet ({type(exc).__name__}); adoptions stay pending")

    task = asyncio.create_task(load())
    BACKGROUND.add(task)
    task.add_done_callback(BACKGROUND.discard)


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
        STATE["adoptions"].append(entry)
        await _save_adoptions()
    task = asyncio.create_task(_send_pothole_to_chain(entry, sponsor_label))
    BACKGROUND.add(task)
    task.add_done_callback(BACKGROUND.discard)
    try:
        await asyncio.wait_for(asyncio.shield(task), timeout=ADOPT_WAIT_S)
    except asyncio.TimeoutError:
        pass
    if entry["tx_url"]:
        return {"ok": True, "tx_url": entry["tx_url"], "certificate_id": certificate_id}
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
            await _save_adoptions()
        print(f"adopt #{entry['certificate_id']}: on the testnet")


@app.post("/api/adopt")
async def adopt(body: AdoptIn, request: Request) -> dict:
    """Store the certificate at once, send it to the Fuji testnet in the background and wait
    at most ADOPT_WAIT_S for the link. Without a link the answer is pending; the page shows
    the link as soon as the transaction is sent."""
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
        STATE["adoptions"].append(entry)
        await _save_adoptions()

    task = asyncio.create_task(_send_to_chain(entry, sponsor_label))
    BACKGROUND.add(task)
    task.add_done_callback(BACKGROUND.discard)
    try:
        await asyncio.wait_for(asyncio.shield(task), timeout=ADOPT_WAIT_S)
    except asyncio.TimeoutError:
        pass

    if entry["tx_url"]:
        return {"ok": True, "tx_url": entry["tx_url"], "certificate_id": certificate_id}
    return {"ok": False, "pending": True, "certificate_id": certificate_id}


@app.get("/api/state")
def state() -> dict:
    return STATE


@app.get("/api/token")
def token() -> dict:
    """LiveKit access for web/talk.html: a fresh room per visit; the agent joins automatically
    (agent_name is empty in backend/agent.py). Needs LIVEKIT_* in .env.
    Limited to TOKENS_PER_HOUR, because every token can start a paid Percept-1 session."""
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
    jwt = (
        api.AccessToken(key, secret)
        .with_identity(f"visitor-{uuid.uuid4().hex[:6]}")
        .with_name("Visitor")
        .with_grants(api.VideoGrants(room_join=True, room=room, can_publish=True, can_subscribe=True))
        .with_ttl(timedelta(hours=1))
        .to_jwt()
    )
    return {"server_url": url, "participant_token": jwt, "room": room}


# The server also serves the web page (T-8: one app). Must stay the last line.
app.mount("/", StaticFiles(directory=ROOT / "web", html=True), name="web")
