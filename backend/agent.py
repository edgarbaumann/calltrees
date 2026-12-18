"""Call a Tree – Percept-1 voice + vision agent (role A).

Percept-1 (Mazed) listens, talks and sees the user's camera through LiveKit. English only.
The tree's personality lives in agent/instructions.md (role B) and is loaded at start.
Tools call our own server (backend/main.py), which must be running.

Start (from the repo root, .env filled in by A):
    python backend/agent.py dev
Test: https://agents-playground.livekit.io  (connect to our LiveKit project, camera + mic on)
Docs: https://percept.mazed.ai/#quickstart  ·  https://percept.mazed.ai/#guide-tools
"""
from __future__ import annotations

import os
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
GREETING = (
    "Greet the visitor in one or two short sentences as a friendly Vienna street tree "
    "and ask where they are standing right now (street and house number)."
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
        address: Street and house number in Vienna, for example "Argentinierstraße 20".
    """
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.post(f"{SERVER_URL}/api/find_tree", json={"address": address})
            resp.raise_for_status()
            return resp.json()
    except Exception as exc:
        raise ToolError(f"Tree lookup failed: {exc}") from exc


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
    try:
        async with httpx.AsyncClient(timeout=40) as client:
            resp = await client.post(
                f"{SERVER_URL}/api/adopt",
                json={"tree_id": tree_id, "amount": amount, "sponsor": sponsor, "company": company},
            )
            resp.raise_for_status()
            return resp.json()
    except Exception as exc:
        raise ToolError(f"Adoption failed: {exc}") from exc


server = AgentServer()


# agent_name empty = the agent joins every new room of our LiveKit project automatically
# (simplest for the Playground). Verify in the Playground; see docs/setup.md.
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
