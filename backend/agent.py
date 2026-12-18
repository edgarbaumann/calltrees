"""Call a Tree – Percept-1 voice + vision agent (role A).

Percept-1 (Mazed) listens, talks and sees the user's camera through LiveKit. The tree speaks German.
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
from dataclasses import dataclass
from pathlib import Path

import httpx
from dotenv import load_dotenv
from livekit.agents import Agent, AgentServer, AgentSession, JobContext, RunContext, ToolError, cli, function_tool
from livekit.plugins import mazed

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")

SERVER_URL = os.getenv("SERVER_URL", "http://127.0.0.1:8000")
VOICE = os.getenv("TREE_VOICE", "sophie")  # "derek" or "sophie", fixed per session
INSTRUCTIONS_FILE = ROOT / "agent" / "instructions.md"
KEYTERMS_FILE = ROOT / "agent" / "keyterms.txt"
TOOL_LIMIT_S = 4.8
WEB_LIMIT_S = 3.0
GREETING = (
    "Sprich nur Deutsch. Sag genau diesen Satz und sonst nichts: "
    "Hallo, ich bin ein Straßenbaum in Wien. Sag mir Straße und Hausnummer."
)


def load_instructions() -> str:
    return INSTRUCTIONS_FILE.read_text(encoding="utf-8")


def load_keyterms() -> list[str]:
    if not KEYTERMS_FILE.exists():
        return []
    lines = KEYTERMS_FILE.read_text(encoding="utf-8").splitlines()
    return [t.strip() for t in lines if t.strip() and not t.startswith("#")]


@dataclass
class CallState:
    tree_id: int | None = None
    pothole_id: int | None = None


@function_tool
async def find_tree(ctx: RunContext[CallState], address: str) -> dict:
    """Find the real street tree closest to an address in Vienna and return its data
    (species, year planted, height, trunk, street, district). Use for an initial location or
    an explicit change of tree. Never recheck a selected tree.

    Args:
        address: Where the visitor is. Pass street and house number in German spelling as used
            in Vienna, e.g. "Argentinierstraße 20". If only a street is named, pass the street.
            If they name a landmark, pass it as said, e.g. "Vienna State Opera".
    """
    t0 = time.monotonic()
    try:
        ctx.userdata.tree_id = None
        tree = await asyncio.wait_for(_post("/api/find_tree", {"address": address}), TOOL_LIMIT_S)
        ctx.userdata.tree_id = tree.get("tree_id")
        print(f"tool find_tree: {time.monotonic() - t0:.1f} s, tree {tree.get('tree_id')}, demo={tree.get('demo')}", flush=True)
        return tree
    except Exception as exc:
        print(f"tool find_tree: failed after {time.monotonic() - t0:.1f} s ({type(exc).__name__})", flush=True)
        raise ToolError(f"Tree lookup failed ({type(exc).__name__}). Ask the visitor to repeat the street.") from exc


@function_tool
async def find_pothole(ctx: RunContext[CallState], address: str) -> dict:
    """Find the nearest rough street or mapped pothole in Vienna from OpenStreetMap.
    Call this when the visitor asks about a pothole, a rough road, or donating to fix the street.

    Args:
        address: Where the visitor is, street and house number, e.g. "Argentinierstraße 20".
    """
    try:
        ctx.userdata.pothole_id = None
        hole = await asyncio.wait_for(_post("/api/find_pothole", {"address": address}), TOOL_LIMIT_S)
        ctx.userdata.pothole_id = hole.get("pothole_id")
        print(f"tool find_pothole: id {hole.get('pothole_id')}, demo={hole.get('demo')}", flush=True)
        return hole
    except Exception as exc:
        print(f"tool find_pothole: failed ({type(exc).__name__})", flush=True)
        raise ToolError("Pothole lookup failed. Ask for the street again.") from exc


@function_tool
async def fix_pothole(ctx: RunContext[CallState], pothole_id: int, amount: float, sponsor: str, company: str | None = None) -> dict:
    """Record a play-money donation to repair one rough street. Only after the visitor confirms
    name and an amount from 1 to 50 euros.

    Args:
        pothole_id: The pothole_id from find_pothole.
        amount: Euros of play money, 1 to 50.
        sponsor: First name.
        company: Optional company name.
    """
    if pothole_id != ctx.userdata.pothole_id:
        raise ToolError("This is not the current selection. Confirm the location before continuing.")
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
        async with asyncio.timeout(WEB_LIMIT_S), httpx.AsyncClient(timeout=WEB_LIMIT_S) as client:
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
        async with asyncio.timeout(WEB_LIMIT_S), httpx.AsyncClient(timeout=WEB_LIMIT_S) as client:
            resp = await client.get(
                "https://rag-web-browser.apify.actor/search",
                params={
                    "query": f"site:wien.gv.at {street.strip()} Wien",
                    "maxResults": 1,
                    "scrapingTool": "raw-http",
                    "requestTimeoutSecs": 3,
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
async def adopt(ctx: RunContext[CallState], tree_id: int, amount: float, sponsor: str, company: str | None = None) -> dict:
    """Adopt the current tree: records a sponsorship on the Avalanche Fuji testnet (play money)
    and creates a certificate on the web page. Only call once after repeating the details
    and receiving explicit confirmation from the visitor.

    Args:
        tree_id: The selected tree_id or the latest tree_id from find_tree.
        amount: Amount in euros (play money), between 1 and 50.
        sponsor: First name of the visitor.
        company: Optional. Company name, only if the visitor adopts on behalf of a company.
    """
    if tree_id != ctx.userdata.tree_id:
        raise ToolError("This is not the current selection. Confirm the location before continuing.")
    payload = {"tree_id": tree_id, "amount": amount, "sponsor": sponsor, "company": company}
    t0 = time.monotonic()
    try:
        result = await asyncio.wait_for(_post("/api/adopt", payload), TOOL_LIMIT_S)
        print(f"tool adopt tree {tree_id}: {time.monotonic() - t0:.1f} s, ok={result.get('ok')}, pending={result.get('pending', False)}", flush=True)
        return result
    except Exception as exc:
        print(f"tool adopt tree {tree_id}: failed after {time.monotonic() - t0:.1f} s ({type(exc).__name__})", flush=True)
        raise ToolError("Could not confirm the adoption. Check the certificates before trying again.") from exc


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


async def call_instructions(ctx: JobContext, state: CallState) -> tuple[str, str]:
    """Resolve the visitor's signed selection for this room, never the shared map state."""
    instructions = load_instructions()
    visitor = next((p for p in ctx.room.remote_participants.values()
                    if p.identity.startswith("visitor-")), None)
    selected = visitor.attributes.get("tree_id") if visitor else None
    if not selected:
        return instructions, GREETING
    try:
        if not (selected.isascii() and selected.isdigit() and len(selected) <= 10 and int(selected) > 0):
            raise ValueError("Invalid selection")
        tree = await asyncio.wait_for(_post("/api/find_tree", {"tree_id": int(selected)}), 1.5)
        if tree.get("tree_id") != int(selected) or tree.get("demo"):
            raise ValueError("Wrong tree")
    except Exception as exc:
        print(f"Selected tree unavailable ({type(exc).__name__})", flush=True)
        return instructions, (
            "Sprich nur Deutsch. Sag, dass der gewählte Baum gerade nicht geladen werden konnte, "
            "und frag nach einer Straße in Wien."
        )
    state.tree_id = tree["tree_id"]
    facts = {key: tree[key] for key in ("tree_id", "species", "street", "district", "planted",
                                       "height", "crown", "trunk_cm") if tree.get(key) is not None}
    instructions += "\nSelected tree for this call (register data): " + json.dumps(facts, ensure_ascii=False)
    return instructions, (
        "Sprich nur Deutsch. Stelle dich in einem kurzen Satz als dieser Baum vor. "
        "Nenne die deutsche Art, die Straße und das Pflanzjahr, wenn sie bekannt sind. "
        "Frag nicht nach dem Ort."
    )


@server.rtc_session()
async def entrypoint(ctx: JobContext) -> None:
    await ctx.connect()
    if not _visitor_still_here(ctx):
        ctx.delete_room()
        return

    state = CallState()
    session = AgentSession(
        userdata=state,
        llm=mazed.realtime.RealtimeModel(voice=VOICE, keyterms=load_keyterms() or None),
        # Short noises must not count as a turn, or the tree waits and answers late.
        min_endpointing_delay=0.35,
        max_endpointing_delay=1.0,
        min_interruption_duration=1.2,
        min_interruption_words=3,
        resume_false_interruption=True,
        false_interruption_timeout=0.6,
        user_away_timeout=12.0,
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
    instructions, greeting = await call_instructions(ctx, state)
    if not _visitor_still_here(ctx):
        return
    await session.start(
        agent=Agent(
            instructions=instructions,
            tools=[find_tree, adopt, find_pothole, fix_pothole, lookup, city_page],
        ),
        room=ctx.room,
    )
    if not _visitor_still_here(ctx):
        ctx.delete_room()
        ctx.shutdown("visitor ended the call")
        return
    await session.generate_reply(instructions=greeting)


if __name__ == "__main__":
    cli.run_app(server)
