"""Call a Tree – Percept-1 voice + vision agent (role A).

Percept-1 (Mazed) listens, talks and sees the user's camera through LiveKit. English only.
The tree's personality lives in agent/instructions.md (role B) and is loaded at start.
Tools call our own server (backend/main.py), which must be running.

Start (from the repo root, .env filled in by A):
    python backend/agent.py dev
Test: http://localhost:8000/talk.html (or the Agent Console in LiveKit Cloud). Never `console` mode.
Do not enable video_input and do not add stt/tts/vad: Percept-1 subscribes to camera and mic itself.
Docs: https://percept.mazed.ai/#quickstart  ·  https://percept.mazed.ai/#guide-tools
"""
from __future__ import annotations

import asyncio
import contextlib
import json
import os
import time
from pathlib import Path

import httpx
from dotenv import load_dotenv
from livekit.agents import Agent, AgentServer, AgentSession, JobContext, ToolError, cli, function_tool
from livekit.plugins import mazed

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")

SERVER_URL = os.getenv("SERVER_URL", "http://127.0.0.1:8000")
VOICE = os.getenv("TREE_VOICE", "sophie")  # "derek" or "sophie", fixed per session
INSTRUCTIONS_FILE = ROOT / "agent" / "instructions.md"
KEYTERMS_FILE = ROOT / "agent" / "keyterms.txt"
TOOL_LIMIT_S = 4.8  # every tool answers in < 5 s (the server caps find_tree at 4.5 s, adopt at 4 s)
LOOKUP_LIMIT_S = 28  # Olostep answers often take about 20 s; Percept waits up to 55 s
CITY_LIMIT_S = 18  # Apify standby search for one city page
GREETING = (  # role B owns the wording: agent/instructions.md, section "## Greeting"
    "Sprich nur Deutsch. Begrüße mit einem der beiden Sätze aus dem Abschnitt Greeting, "
    "wortwörtlich, und antworte danach weiter auf Deutsch. Wechsle nicht ins Englische."
)


def load_instructions() -> str:
    return INSTRUCTIONS_FILE.read_text(encoding="utf-8")


def load_keyterms() -> list[str]:
    if not KEYTERMS_FILE.exists():
        return []
    lines = KEYTERMS_FILE.read_text(encoding="utf-8").splitlines()
    return [t.strip() for t in lines if t.strip() and not t.startswith("#")]


@function_tool
async def find_tree(address: str) -> dict:
    """Find the real street tree closest to an address in Vienna and return its data
    (species, year planted, height, trunk, street, district). Call this as soon as the
    visitor says where they are. Then speak AS this tree.

    Args:
        address: Where the visitor is. Pass street and house number in German spelling as used
            in Vienna, e.g. "Argentinierstraße 20". If only a street is named, pass the street.
            If they name a landmark, pass it as said, e.g. "Vienna State Opera".
    """
    t0 = time.monotonic()
    try:
        tree = await asyncio.wait_for(_post("/api/find_tree", {"address": address}), TOOL_LIMIT_S)
        print(f"tool find_tree {address!r}: {time.monotonic() - t0:.1f} s, tree {tree.get('tree_id')}, demo={tree.get('demo')}", flush=True)
        return tree
    except Exception as exc:
        print(f"tool find_tree {address!r}: failed after {time.monotonic() - t0:.1f} s ({type(exc).__name__})", flush=True)
        raise ToolError(f"Tree lookup failed ({type(exc).__name__}). Ask the visitor to repeat the street.") from exc


@function_tool
async def find_pothole(address: str) -> dict:
    """Find the nearest rough street or mapped pothole in Vienna from OpenStreetMap.
    Call this when the visitor asks about a pothole, a rough road, or donating to fix the street.

    Args:
        address: Where the visitor is, street and house number, e.g. "Argentinierstraße 20".
    """
    try:
        hole = await asyncio.wait_for(_post("/api/find_pothole", {"address": address}), TOOL_LIMIT_S)
        print(f"tool find_pothole {address!r}: id {hole.get('pothole_id')}, demo={hole.get('demo')}", flush=True)
        return hole
    except Exception as exc:
        print(f"tool find_pothole {address!r}: failed ({type(exc).__name__})", flush=True)
        raise ToolError("Pothole lookup failed. Ask for the street again.") from exc


@function_tool
async def fix_pothole(pothole_id: int, amount: float, sponsor: str, company: str | None = None) -> dict:
    """Record a play-money donation to repair one rough street. Only after the visitor confirms
    name and an amount from 1 to 50 euros.

    Args:
        pothole_id: The pothole_id from find_pothole.
        amount: Euros of play money, 1 to 50.
        sponsor: First name.
        company: Optional company name.
    """
    payload = {"pothole_id": pothole_id, "amount": amount, "sponsor": sponsor, "company": company}
    try:
        result = await asyncio.wait_for(_post("/api/fix_pothole", payload), TOOL_LIMIT_S)
        print(f"tool fix_pothole {pothole_id}: ok={result.get('ok')}", flush=True)
        return result
    except Exception as exc:
        print(f"tool fix_pothole {pothole_id}: failed ({type(exc).__name__})", flush=True)
        raise ToolError("The donation could not be recorded.") from exc


@function_tool
async def lookup(question: str) -> dict:
    """Look up one public fact on the live web with Olostep. Use only when the tree register
    and the map do not contain the answer, such as how to care for this species or a public
    fact about the street. Do not use it to identify the tree or to adopt it.

    Args:
        question: One short question. Include the species or street when that matters.
    """
    key = os.getenv("OLOSTEP_API_KEY", "").strip()
    if not key or not question.strip():
        return {"found": False, "answer": "", "source": ""}
    payload = {
        "task": question.strip()[:500],
        "json_format": {"answer": "", "source": ""},
    }
    t0 = time.monotonic()
    try:
        async with httpx.AsyncClient(timeout=LOOKUP_LIMIT_S) as client:
            resp = await client.post(
                "https://api.olostep.com/v1/answers",
                json=payload,
                headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
            )
            resp.raise_for_status()
            data = resp.json()
        result = data.get("result") or {}
        parsed = json.loads(result.get("json_content") or "{}")
        answer = str(parsed.get("answer") or "").strip()
        source = str(parsed.get("source") or "").strip()
        if not source:
            sources = result.get("sources") or []
            if sources:
                source = str(sources[0])
        found = bool(answer) and answer != "NOT_FOUND"
        print(f"tool lookup: {time.monotonic() - t0:.1f} s, found={found}", flush=True)
        if not found:
            return {"found": False, "answer": "", "source": ""}
        return {"found": True, "answer": answer[:400], "source": source[:200]}
    except Exception as exc:
        print(f"tool lookup: failed after {time.monotonic() - t0:.1f} s ({type(exc).__name__})", flush=True)
        return {"found": False, "answer": "", "source": ""}


@function_tool
async def city_page(street: str) -> dict:
    """Read one public page from the City of Vienna website about this street, via Apify.
    Use only when the visitor asks what the city has published about the street: works,
    plans, or a city page. Do not use it to identify the tree, to adopt it, or for care tips.

    Args:
        street: The street name, for example "Argentinierstraße".
    """
    key = os.getenv("APIFY_TOKEN", "").strip()
    if not key or not street.strip():
        return {"found": False, "title": "", "text": "", "source": ""}
    t0 = time.monotonic()
    try:
        async with httpx.AsyncClient(timeout=CITY_LIMIT_S) as client:
            resp = await client.get(
                "https://rag-web-browser.apify.actor/search",
                params={
                    "query": f"site:wien.gv.at {street.strip()} Wien",
                    "maxResults": 1,
                    "scrapingTool": "raw-http",
                    "requestTimeoutSecs": 12,
                },
                headers={"Authorization": f"Bearer {key}"},
            )
            resp.raise_for_status()
            data = resp.json()
        items = data if isinstance(data, list) else []
        if not items:
            print(f"tool city_page: {time.monotonic() - t0:.1f} s, found=False", flush=True)
            return {"found": False, "title": "", "text": "", "source": ""}
        item = items[0] if isinstance(items[0], dict) else {}
        meta = item.get("metadata") or {}
        search = item.get("searchResult") or {}
        title = str(meta.get("title") or search.get("title") or "").strip()
        source = str(meta.get("url") or search.get("url") or "").strip()
        text = str(item.get("markdown") or search.get("description") or "").strip()
        found = bool(title or text)
        print(f"tool city_page: {time.monotonic() - t0:.1f} s, found={found}", flush=True)
        if not found:
            return {"found": False, "title": "", "text": "", "source": ""}
        return {"found": True, "title": title[:160], "text": text[:500], "source": source[:200]}
    except Exception as exc:
        print(f"tool city_page: failed after {time.monotonic() - t0:.1f} s ({type(exc).__name__})", flush=True)
        return {"found": False, "title": "", "text": "", "source": ""}


@function_tool
async def adopt(tree_id: int, amount: float, sponsor: str, company: str | None = None) -> dict:
    """Adopt the current tree: records a sponsorship on the Avalanche Fuji testnet (play money)
    and creates a certificate on the web page. Only call after the visitor clearly says they
    want to adopt and has told you their first name and an amount between 1 and 50 euros.

    Args:
        tree_id: The tree_id returned by find_tree.
        amount: Amount in euros (play money), between 1 and 50.
        sponsor: First name of the visitor.
        company: Optional. Company name, only if the visitor adopts on behalf of a company.
    """
    payload = {"tree_id": tree_id, "amount": amount, "sponsor": sponsor, "company": company}
    t0 = time.monotonic()
    try:
        result = await asyncio.wait_for(_post("/api/adopt", payload), TOOL_LIMIT_S)
        print(f"tool adopt tree {tree_id}: {time.monotonic() - t0:.1f} s, ok={result.get('ok')}, pending={result.get('pending', False)}", flush=True)
        return result
    except Exception as exc:
        print(f"tool adopt tree {tree_id}: failed after {time.monotonic() - t0:.1f} s ({type(exc).__name__})", flush=True)
        raise ToolError(f"Adoption failed ({type(exc).__name__}). Amount must be 1 to 50 euros.") from exc


async def _post(path: str, payload: dict) -> dict:
    # TOOL_KEY: only needed when the agent runs in LiveKit Cloud and reaches the laptop via the tunnel
    headers = {"x-tool-key": os.environ["TOOL_KEY"]} if os.getenv("TOOL_KEY") else {}
    async with httpx.AsyncClient(timeout=TOOL_LIMIT_S) as client:
        resp = await client.post(f"{SERVER_URL}{path}", json=payload, headers=headers)
        resp.raise_for_status()
        return resp.json()


server = AgentServer()


# agent_name empty = the agent joins every new room of our LiveKit project automatically
# (web/talk.html creates a fresh room per visit via /api/token).
def _visitor_still_here(ctx: JobContext) -> bool:
    return any(
        not p.identity.startswith("percept-1-")
        for p in ctx.room.remote_participants.values()
    )


@server.rtc_session()
async def entrypoint(ctx: JobContext) -> None:
    await ctx.connect()
    if not _visitor_still_here(ctx):
        ctx.delete_room()
        return

    session = AgentSession(
        llm=mazed.realtime.RealtimeModel(voice=VOICE, keyterms=load_keyterms() or None),
    )
    released = False

    async def release(_reason: str = "") -> None:
        nonlocal released
        if released:
            return
        released = True
        with contextlib.suppress(Exception):
            await session.aclose()

    ctx.add_shutdown_callback(release)

    def on_left(participant) -> None:
        if participant.identity.startswith("percept-1-"):
            return
        ctx.delete_room()
        ctx.shutdown("visitor ended the call")

    ctx.room.on("participant_disconnected", on_left)
    await session.start(
        agent=Agent(
            instructions=load_instructions(),
            tools=[find_tree, adopt, find_pothole, fix_pothole, lookup, city_page],
        ),
        room=ctx.room,
    )
    if not _visitor_still_here(ctx):
        ctx.delete_room()
        ctx.shutdown("visitor ended the call")
        return
    await session.generate_reply(instructions=GREETING)


if __name__ == "__main__":
    cli.run_app(server)
