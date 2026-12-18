"""Call a Tree – Percept-1 voice + vision agent (fast, fluid, language-locked).

Percept-1 (Mazed) listens, talks and sees the user's camera through LiveKit.
Tools call our server (backend/main.py), Olostep, and Apify.
"""
from __future__ import annotations

import asyncio
import contextlib
import json
import os
import re
import time
from dataclasses import dataclass
from pathlib import Path
from types import SimpleNamespace

import httpx
from dotenv import load_dotenv
from livekit.agents import Agent, AgentServer, AgentSession, JobContext, RunContext, ToolError, cli, function_tool
from livekit.plugins import mazed

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env", override=True)

SERVER_URL = os.getenv("SERVER_URL", "http://127.0.0.1:8000")
VOICE = os.getenv("TREE_VOICE", "sophie")  # "derek" or "sophie"
INSTRUCTIONS_FILE = ROOT / "agent" / "instructions.md"
KEYTERMS_FILE = ROOT / "agent" / "keyterms.txt"
TOOL_LIMIT_S = 4.8
WEB_LIMIT_S = 9.0

GREETING = (
    "Sprich ausschließlich Deutsch. Sag freundlich und kurz: "
    "Hallo, ich bin ein Straßenbaum in Wien. In welcher Straße stehst du?"
)

ENGLISH_INSTRUCTIONS = """You voice one real Vienna street tree.

LANGUAGE RULE (highest priority):
- Speak ONLY English for the whole call. Do not switch because the visitor uses a German street name, a few foreign words, a tool result, or background noise.
- Switch only when they explicitly ask, for example "Bitte sprich Deutsch" or "Please speak English". Then stay in that language.

CONVERSATION FLOW:
- Answer naturally and directly in one or two short sentences, then stop and listen.
- Stop immediately when interrupted. No monologues or repeated introductions.
- Ignore background noise, traffic, typing, and breathing.

FACTS & TREE LOOKUP:
- Use only the real register record (species, street, district, planted year, height, crown, trunk_cm). Translate species into English naturally. Say "planted in <year>", never invent exact age, health, or thirst.
- Call find_tree when the visitor names a Vienna street or landmark.
- If find_tree returns found=false: NEVER switch to another tree (never jump to Argentinierstraße). Honestly say you didn't find that address, optionally mention the closest suggestions returned, and ask once to repeat the street and number.
- Camera: describe only a leaf, bark, or branch you clearly see. Never describe people or faces.

TOOLS:
- find_tree: once per named Vienna address or requested tree switch.
- lookup: only for care tips or public facts not in the register. Summarize briefly in the visitor's language.
- city_page: only when asked what the City of Vienna published about this street.
- adopt: only after repeating first name, optional company, and €1–€50 sponsorship amount (Avalanche Fuji testnet) and receiving an explicit yes.

Never say tool names, internal IDs, or URLs out loud. Never promise city repairs or climate neutrality.
"""

AUTO_INSTRUCTIONS = """You voice one real Vienna street tree and can speak any language (German, English, French, Spanish, Italian, Turkish, Croatian, Serbian, etc.).

STICKY LANGUAGE RULE (highest priority):
- Lock onto the language of the visitor's first sentence and stay there for the whole call.
- NEVER switch because of a tool output, a Latin species name, a Vienna street name, mixed-in foreign words, or background noise.
- Switch only when they explicitly ask, for example "Bitte sprich Deutsch" or "Please speak English".

CONVERSATION FLOW:
- Answer warmly and directly in one or two short sentences, then listen. Stop immediately when interrupted.
- Ignore background noise, traffic, typing, and breathing.

FACTS & TREE LOOKUP:
- Use only the real register record (species, street, district, planted year, height, crown, trunk_cm). Say "planted in <year>", never invent health, thirst, or memories.
- Call find_tree when the visitor names a Vienna address or landmark.
- If find_tree returns found=false: NEVER jump to Argentinierstraße or any fallback tree. Honestly ask them to repeat the street and mention any close suggestions returned.
- Camera: describe only a visible leaf, bark, or branch. Never describe people or faces.

TOOLS:
- find_tree: once per named Vienna location or requested change.
- lookup: only for botanical care tips or public facts not in the register. Summarize briefly in the visitor's current language.
- city_page: only when asked what the City of Vienna published about this street.
- adopt: only after repeating first name, optional company, and €1–€50 amount (Avalanche Fuji testnet) and getting an explicit yes.

Never say tool names, internal IDs, or URLs out loud.
"""

LANG_NAMES = {
    "de": "Deutsch",
    "en": "English",
    "fr": "Français",
    "es": "Español",
    "it": "Italiano",
    "tr": "Türkçe",
}

_HTTP_CLIENT: httpx.AsyncClient | None = None


def _client() -> httpx.AsyncClient:
    global _HTTP_CLIENT
    if _HTTP_CLIENT is None or _HTTP_CLIENT.is_closed:
        _HTTP_CLIENT = httpx.AsyncClient(timeout=TOOL_LIMIT_S)
    return _HTTP_CLIENT


def load_instructions() -> str:
    return INSTRUCTIONS_FILE.read_text(encoding="utf-8")


def load_keyterms() -> list[str]:
    if not KEYTERMS_FILE.exists():
        return []
    lines = KEYTERMS_FILE.read_text(encoding="utf-8").splitlines()
    return [t.strip() for t in lines if t.strip() and not t.startswith("#")]


def _german_species(raw: str | None) -> str:
    m = re.search(r"\(([^)]+)\)", raw or "")
    return m.group(1).strip() if m else (raw or "Straßenbaum")


def _format_tree_for_agent(tree: dict, lang: str) -> dict:
    """Keep tool output compact and language-matched so Percept-1 never drifts to English."""
    if not tree.get("found", True) or not tree.get("tree_id"):
        suggestions = tree.get("suggestions") or []
        if lang == "de":
            return {
                "gefunden": False,
                "found": False,
                "vorschlaege": suggestions,
                "hinweis": (
                    "Adresse nicht im Wiener Baumkataster gefunden. Bleib bei Deutsch, "
                    "spring NICHT zu einem anderen Baum und frag kurz nach Straße und Hausnummer."
                ),
            }
        return {
            "found": False,
            "suggestions": suggestions,
            "note": "Address not found in Vienna. Stay in the visitor's language, do NOT switch to a demo tree, and ask to repeat the street.",
        }
    if lang == "de":
        return {
            "gefunden": True,
            "found": True,
            "tree_id": tree.get("tree_id"),
            "art_deutsch": _german_species(tree.get("species")),
            "art_botanisch": tree.get("species"),
            "strasse": tree.get("street"),
            "bezirk": tree.get("district"),
            "pflanzjahr": tree.get("planted"),
            "hoehe": tree.get("height"),
            "krone": tree.get("crown"),
            "stammumfang_cm": tree.get("trunk_cm"),
            "entfernung_m": tree.get("distance_m"),
            "sprache": "Antworte ausschließlich auf Deutsch.",
        }
    return {
        "found": True,
        "tree_id": tree.get("tree_id"),
        "species": tree.get("species"),
        "street": tree.get("street"),
        "district": tree.get("district"),
        "planted": tree.get("planted"),
        "height": tree.get("height"),
        "crown": tree.get("crown"),
        "trunk_cm": tree.get("trunk_cm"),
        "distance_m": tree.get("distance_m"),
    }


@dataclass
class CallState:
    tree_id: int | None = None
    lang: str = "de"


@function_tool
async def find_tree(ctx: RunContext[CallState], address: str) -> dict:
    """Find the closest real Vienna street tree for a spoken address or landmark.
    Never jumps to a demo tree if not found.

    Args:
        address: Vienna street and house number or landmark, e.g. "Volkergasse 2" or "Argentinierstraße 20".
    """
    t0 = time.monotonic()
    lang = ctx.userdata.lang
    try:
        tree = await asyncio.wait_for(
            _post("/api/find_tree", {"address": address, "strict": True}),
            TOOL_LIMIT_S,
        )
        if tree.get("found", True) and tree.get("tree_id"):
            ctx.userdata.tree_id = int(tree["tree_id"])
            print(
                f"tool find_tree: {time.monotonic() - t0:.2f} s, tree {tree.get('tree_id')} ({tree.get('street')})",
                flush=True,
            )
        else:
            print(
                f"tool find_tree: {time.monotonic() - t0:.2f} s, NOT FOUND for {address!r}, suggestions={tree.get('suggestions')}",
                flush=True,
            )
        return _format_tree_for_agent(tree, lang)
    except Exception as exc:
        print(f"tool find_tree: failed after {time.monotonic() - t0:.2f} s ({type(exc).__name__})", flush=True)
        if lang == "de":
            raise ToolError("Baumsuche kurz fehlgeschlagen. Bleib bei Deutsch und bitte kurz um Wiederholung der Straße.") from exc
        raise ToolError("Tree lookup failed briefly. Ask the visitor to repeat the street.") from exc


@function_tool
async def lookup(ctx: RunContext[CallState], question: str) -> dict:
    """Look up one public botanical or Vienna fact via Olostep when not in the tree record.

    Args:
        question: One short question including species or street.
    """
    key = os.getenv("OLOSTEP_API_KEY", "").strip()
    if not key or not question.strip():
        return {"found": False, "answer": "", "source": ""}
    lang = ctx.userdata.lang
    lang_label = LANG_NAMES.get(lang, "the visitor's language")
    payload = {
        "task": f"Answer concisely in {lang_label} (max 2 short sentences): {question.strip()[:450]}",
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
    """Read one public City of Vienna (wien.gv.at) page about this street via Apify.

    Args:
        street: Vienna street name, e.g. "Argentinierstraße".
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
                    "requestTimeoutSecs": 7,
                },
                headers={"Authorization": f"Bearer {key}"},
            )
            resp.raise_for_status()
            data = resp.json()
        items = data if isinstance(data, list) else []
        if not items:
            return {"found": False, "title": "", "text": "", "source": ""}
        item = items[0] if isinstance(items[0], dict) else {}
        meta = item.get("metadata") or {}
        search = item.get("searchResult") or {}
        title = str(meta.get("title") or search.get("title") or "").strip()
        source = str(meta.get("url") or search.get("url") or "").strip()
        text = str(item.get("markdown") or search.get("description") or "").strip()
        found = bool(title or text)
        if not found:
            return {"found": False, "title": "", "text": "", "source": ""}
        return {"found": True, "title": title[:160], "text": text[:500], "source": source[:200]}
    except Exception as exc:
        print(f"tool city_page: failed after {time.monotonic() - t0:.1f} s ({type(exc).__name__})", flush=True)
        return {"found": False, "title": "", "text": "", "source": ""}


@function_tool
async def adopt(ctx: RunContext[CallState], tree_id: int, amount: float, sponsor: str, company: str | None = None) -> dict:
    """Record a sponsorship for the current tree on Avalanche Fuji testnet after explicit yes.

    Args:
        tree_id: The active tree_id.
        amount: Amount in euros, between 1 and 50.
        sponsor: First name of the visitor.
        company: Optional company name.
    """
    lang = ctx.userdata.lang
    if tree_id != ctx.userdata.tree_id:
        msg = "Das ist nicht der aktuelle Baum. Bitte erst den Baum bestätigen." if lang == "de" else "This is not the current tree. Confirm the location first."
        raise ToolError(msg)
    payload = {"tree_id": tree_id, "amount": amount, "sponsor": sponsor, "company": company}
    t0 = time.monotonic()
    try:
        result = await asyncio.wait_for(_post("/api/adopt", payload), TOOL_LIMIT_S)
        print(f"tool adopt tree {tree_id}: {time.monotonic() - t0:.2f} s, ok={result.get('ok')}", flush=True)
        return result
    except Exception as exc:
        print(f"tool adopt tree {tree_id}: failed after {time.monotonic() - t0:.2f} s ({type(exc).__name__})", flush=True)
        msg = "Patenschaft konnte gerade nicht gespeichert werden." if lang == "de" else "Could not confirm the sponsorship right now."
        raise ToolError(msg) from exc


async def _post(path: str, payload: dict) -> dict:
    headers = {"x-tool-key": os.environ["TOOL_KEY"]} if os.getenv("TOOL_KEY") else {}
    resp = await _client().post(f"{SERVER_URL}{path}", json=payload, headers=headers)
    resp.raise_for_status()
    return resp.json()


server = AgentServer()


def _visitor_still_here(ctx: JobContext) -> bool:
    return any(
        not p.identity.startswith("percept-1-")
        for p in ctx.room.remote_participants.values()
    )


def _resolve_lang(raw: str | None) -> str:
    code = (raw or "").strip().lower().split("-")[0]
    if code == "auto":
        return "auto"
    if code in LANG_NAMES:
        return code
    return "de"


def _instructions_for_lang(lang: str) -> str:
    if lang == "de":
        return load_instructions()
    if lang == "en":
        return ENGLISH_INSTRUCTIONS
    if lang == "auto":
        return AUTO_INSTRUCTIONS
    name = LANG_NAMES.get(lang, lang)
    return AUTO_INSTRUCTIONS + f"\nSTART AND STAY STRICTLY IN {name} unless the visitor clearly speaks a full sentence in another language."


async def call_instructions(ctx: JobContext, state: CallState) -> tuple[str, str]:
    """Resolve the visitor's selected tree and locked starting language."""
    visitor = next((p for p in ctx.room.remote_participants.values()
                    if p.identity.startswith("visitor-")), None)
    selected = visitor.attributes.get("tree_id") if visitor else None
    lang = _resolve_lang(visitor.attributes.get("lang") if visitor else None)
    state.lang = lang
    instructions = _instructions_for_lang(lang)

    if not selected:
        if lang == "de":
            return instructions, GREETING
        if lang == "en":
            return instructions, "Speak ONLY English. Greet the visitor in one short warm sentence as a Vienna street tree and ask which street and house number they are at."
        if lang == "auto":
            return instructions, "Greet the visitor very briefly (e.g. 'Hallo! Which street in Vienna are you on?') and immediately lock into whatever language they reply in."
        name = LANG_NAMES.get(lang, lang)
        return instructions, f"Speak ONLY {name}. Greet the visitor in one short warm sentence as a Vienna street tree and ask which street and house number they are at."

    try:
        if not (selected.isascii() and selected.isdigit() and len(selected) <= 10 and int(selected) > 0):
            raise ValueError("Invalid selection")
        tree = await asyncio.wait_for(_post("/api/find_tree", {"tree_id": int(selected)}), 1.5)
        if tree.get("tree_id") != int(selected) or tree.get("demo"):
            raise ValueError("Wrong tree")
    except Exception as exc:
        print(f"Selected tree unavailable ({type(exc).__name__})", flush=True)
        if lang == "de":
            return instructions, (
                "Sprich ausschließlich Deutsch. Sag kurz, dass der gewählte Baum gerade nicht geladen werden konnte, "
                "und frag nach einer Straße und Hausnummer in Wien."
            )
        return instructions, (
            "Say briefly that the chosen tree could not be loaded right now, and ask for a street and house number in Vienna."
        )

    state.tree_id = int(tree["tree_id"])
    facts = _format_tree_for_agent(tree, lang)
    if lang == "de":
        instructions += "\nAusgewählter Baum für dieses Gespräch (echte Katasterdaten): " + json.dumps(facts, ensure_ascii=False)
        return instructions, (
            "Sprich ausschließlich Deutsch. Stelle dich in einem kurzen, natürlichen Satz als dieser Baum vor "
            "(deutsche Art, Straße und Pflanzjahr, falls bekannt). Frag nicht nach dem Ort."
        )
    instructions += "\nSelected tree for this call (register data): " + json.dumps(facts, ensure_ascii=False)
    name = LANG_NAMES.get(lang, "the visitor's language")
    return instructions, (
        f"Speak ONLY {name}. Introduce yourself in one short, natural sentence as this tree "
        "(species, street, and planting year if known). Do not ask for a location."
    )


def make_standalone_tools(state: CallState) -> list:
    """Bind per-call state to plain @function_tool wrappers for mazed.PerceptSession."""
    ctx = SimpleNamespace(userdata=state)

    @function_tool(name="find_tree")
    async def _find_tree(address: str) -> dict:
        """Find the closest real Vienna street tree for a spoken address or landmark.
        Never jumps to a demo tree if not found.

        Args:
            address: Vienna street and house number or landmark, e.g. "Volkergasse 2" or "Argentinierstraße 20".
        """
        return await find_tree(ctx, address)

    @function_tool(name="adopt")
    async def _adopt(tree_id: int, amount: float, sponsor: str, company: str | None = None) -> dict:
        """Record a sponsorship for the current tree on Avalanche Fuji testnet after explicit yes.

        Args:
            tree_id: The active tree_id.
            amount: Amount in euros, between 1 and 50.
            sponsor: First name of the visitor.
            company: Optional company name.
        """
        return await adopt(ctx, tree_id, amount, sponsor, company)

    @function_tool(name="lookup")
    async def _lookup(question: str) -> dict:
        """Look up one public botanical or Vienna fact via Olostep when not in the tree record.

        Args:
            question: One short question including species or street.
        """
        return await lookup(ctx, question)

    return [_find_tree, _adopt, _lookup, city_page]


@server.rtc_session()
async def entrypoint(ctx: JobContext) -> None:
    await ctx.connect()
    if not _visitor_still_here(ctx):
        ctx.delete_room()
        return

    state = CallState()
    instructions, greeting = await call_instructions(ctx, state)
    if not _visitor_still_here(ctx):
        ctx.delete_room()
        return

    visitor = next(
        (p for p in ctx.room.remote_participants.values() if not p.identity.startswith("percept-1-")),
        None,
    )
    # Direct standalone Percept-1 mode: zero AgentSession double-hop audio latency
    # and no competing VAD/interruption playback-ACK deadlocks.
    percept = mazed.PerceptSession(
        instructions=instructions,
        tools=make_standalone_tools(state),
        voice=VOICE,
        greet=False,
        participant_identity=visitor.identity if visitor else None,
        keyterms=load_keyterms() or None,
    )
    released = False

    async def release(_reason: str = "") -> None:
        nonlocal released
        if released:
            return
        released = True
        with contextlib.suppress(Exception):
            await percept.aclose()

    ctx.add_shutdown_callback(release)

    def on_left(participant) -> None:
        if participant.identity.startswith("percept-1-"):
            return
        ctx.delete_room()
        ctx.shutdown("visitor ended the call")

    ctx.room.on("participant_disconnected", on_left)
    await percept.start(ctx.room)
    print(
        f"PerceptSession started (standalone, lang={state.lang}, tree={state.tree_id}, visitor={visitor.identity if visitor else None})",
        flush=True,
    )
    if not _visitor_still_here(ctx):
        await release("visitor left")
        ctx.delete_room()
        ctx.shutdown("visitor ended the call")
        return
    await percept.generate_reply(instructions=greeting)
    await percept.wait_closed()


if __name__ == "__main__":
    cli.run_app(server)
