"""Call a Tree – web server (role A).

Start from the repo root:
    python -m uvicorn backend.main:app --reload --port 8000
Then open http://127.0.0.1:8000 (web page) and http://127.0.0.1:8000/api/state (data).
Contract: docs/vertrag.md
"""
from __future__ import annotations

import asyncio
import json
import os
import uuid
from datetime import datetime, timedelta
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from backend import trees

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")
ADOPTIONS_FILE = Path(__file__).resolve().parent / "adoptions.json"  # gitignored
CRYPTO_TIMEOUT_S = 25

app = FastAPI(title="Call a Tree")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


def _load_adoptions() -> list[dict]:
    try:
        return json.loads(ADOPTIONS_FILE.read_text(encoding="utf-8"))
    except Exception:
        return []


STATE: dict = {"current_tree": trees.DEMO_TREE, "adoptions": _load_adoptions()}


class FindTreeIn(BaseModel):
    address: str | None = None
    lat: float | None = None
    lon: float | None = None


class AdoptIn(BaseModel):
    tree_id: int
    amount: float = 5
    sponsor: str = "Anonymous"
    company: str | None = None  # optional: company sponsorship (Soll), shown as impact proof


@app.get("/api/health")
def health() -> dict:
    return {"ok": True}


@app.post("/api/find_tree")
async def find_tree(body: FindTreeIn) -> dict:
    tree = await trees.find_tree(body.address, body.lat, body.lon)
    STATE["current_tree"] = tree
    return tree


@app.post("/api/adopt")
async def adopt(body: AdoptIn) -> dict:
    """Record an adoption and send it to the Fuji testnet via crypto/adoption.py.
    If the crypto part is missing or fails, the adoption is stored as pending."""
    certificate_id = len(STATE["adoptions"]) + 1
    sponsor_label = f"{body.sponsor} ({body.company})" if body.company else body.sponsor
    tx_url = None
    try:
        from crypto.adoption import send_adoption  # built by the crypto person (B or D)

        tx_url = await asyncio.wait_for(
            asyncio.to_thread(send_adoption, body.tree_id, body.amount, sponsor_label),
            timeout=CRYPTO_TIMEOUT_S,
        )
    except Exception as exc:  # module missing, no test funds, timeout ...
        print(f"adopt: blockchain step failed, stored as pending: {exc!r}")

    tree = STATE["current_tree"] if STATE["current_tree"].get("tree_id") == body.tree_id else {}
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
        "tx_url": tx_url,
        "time": datetime.now().strftime("%H:%M"),
    }
    STATE["adoptions"].append(entry)
    try:
        ADOPTIONS_FILE.write_text(json.dumps(STATE["adoptions"], ensure_ascii=False, indent=2), encoding="utf-8")
    except Exception as exc:
        print(f"adopt: could not save adoptions: {exc!r}")

    if tx_url:
        return {"ok": True, "tx_url": tx_url, "certificate_id": certificate_id}
    return {"ok": False, "pending": True, "certificate_id": certificate_id}


@app.get("/api/state")
def state() -> dict:
    return STATE


@app.get("/api/token")
def token() -> dict:
    """LiveKit access for web/talk.html: a fresh room per visit; the agent joins automatically
    (agent_name is empty in backend/agent.py). Needs LIVEKIT_* in .env."""
    url, key, secret = (os.getenv(n) for n in ("LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"))
    if not (url and key and secret):
        raise HTTPException(503, "LiveKit is not configured on this laptop (.env)")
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
