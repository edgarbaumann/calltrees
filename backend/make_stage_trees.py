"""Offline builder for backend/stage_trees.json (pre-checked trees for stage addresses).

Run from the repo root:  .venv/Scripts/python.exe -m backend.make_stage_trees
Existing entries are kept when a lookup fails now. Data: City of Vienna - data.wien.gv.at (CC BY 4.0)
"""
from __future__ import annotations

import asyncio
import json
import os
import re
import sys
import time
from pathlib import Path

from backend import trees

ADDRESSES = [
    "Argentinierstraße 20", "Welthandelsplatz 1", "Vienna University of Economics",
    "Vienna State Opera", "Vienna City Hall", "Karlsplatz", "Stephansplatz", "Schwedenplatz",
    "Mariahilfer Straße 100", "Praterstraße 20", "Universitätsring 1", "Rathausplatz 1",
    "Landstraßer Hauptstraße 50", "Favoritenstraße 50", "Neubaugasse 30", "Museumsquartier",
    "Naschmarkt", "Votivkirche",
]
LOOKUP_TIMEOUT_S = 10  # offline builder: more time than the live lookup
PAUSE_S = 1.5  # Nominatim allows at most 1 request per second
BUEHNE_FILE = trees.ROOT / "agent" / "buehne.md"


def joker_streets() -> list[str]:
    """Read-only: street names from a 'joker' section of agent/buehne.md, if present."""
    try:
        text = BUEHNE_FILE.read_text(encoding="utf-8")
    except OSError:
        return []
    found, active = [], False
    for line in text.splitlines():
        if line.lstrip().startswith("#") or "joker" in line.lower() and not line.lstrip().startswith(("-", "*")):
            active = "joker" in line.lower()
            continue
        if active:
            m = re.match(r"^\s*[-*]\s+(.+?)\s*$", line)
            if m:
                found.append(m.group(1).strip("`*"))
    return found


async def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    path = trees.STAGE_TREES_FILE
    table: dict = {}
    if path.exists():
        try:
            table = json.loads(path.read_text(encoding="utf-8"))
        except Exception as exc:
            print(f"could not read old table: {exc}")
    addresses = list(dict.fromkeys(ADDRESSES + joker_streets()))
    for i, address in enumerate(addresses):
        if i:
            await asyncio.sleep(PAUSE_S)
        key = trees.stage_key(address)
        t0 = time.monotonic()
        try:
            tree = await asyncio.wait_for(trees._lookup(address, None, None), timeout=LOOKUP_TIMEOUT_S)
        except Exception as exc:
            print(f"SKIP {address!r} (key {key!r}): {type(exc).__name__} {exc}")
            continue
        tree.pop("address", None)
        table[key] = tree
        print(f"{key} | {tree.get('species')} | {tree.get('planted')} | {tree.get('street')} | "
              f"{tree.get('distance_m')} m | {time.monotonic() - t0:.1f} s")
    tmp = path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(table, ensure_ascii=False, indent=2, sort_keys=True), encoding="utf-8")
    os.replace(tmp, path)
    print(f"wrote {len(table)} entries to {path}")


if __name__ == "__main__":
    asyncio.run(main())
