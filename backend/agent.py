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
GREETING = (  # role B owns the wording: agent/instructions.md, section "## Greeting"
    "Greet the visitor with one of the two greetings from the Greeting section of your "
    "instructions, word for word, then listen."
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
@server.rtc_session()
async def entrypoint(ctx: JobContext) -> None:
    await ctx.connect()
    session = AgentSession(
        llm=mazed.realtime.RealtimeModel(voice=VOICE, keyterms=load_keyterms() or None),
    )
    await session.start(
        agent=Agent(instructions=load_instructions(), tools=[find_tree, adopt]),
        room=ctx.room,
    )
    await session.generate_reply(instructions=GREETING)


if __name__ == "__main__":
    cli.run_app(server)
