"""Check command for role A: does the server follow docs/vertrag.md?

Server must be running (python -m uvicorn backend.main:app --port 8000). Then:
    python backend/check.py             # health, find_tree, state
    python backend/check.py --adopt     # also sends one test adoption (Fuji testnet!)
Result: ALL OK · DEGRADED (works, but demo tree or pending certificate) · SOMETHING FAILED
"""
from __future__ import annotations

import json
import os
import sys
import time

import httpx

BASE = os.getenv("SERVER_URL", "http://127.0.0.1:8000")
sys.stdout.reconfigure(encoding="utf-8")  # umlauts on Windows consoles
CERT_FIELDS = ["certificate_id", "tree_id", "species", "street", "lat", "lon", "sponsor", "company", "amount", "tx_url", "time"]
TREE_FIELDS = ["tree_id", "species", "planted", "height", "trunk_cm", "street", "district", "lat", "lon", "distance_m", "demo"]


def show(label: str, ok: bool, detail: str) -> bool:
    print(f"[{'OK ' if ok else 'FAIL'}] {label}: {detail}")
    return ok


def main() -> int:
    results = []
    degraded = []
    with httpx.Client(timeout=45) as c:
        r = c.get(f"{BASE}/api/health")
        results.append(show("GET /api/health", r.status_code == 200, r.text))

        t0 = time.time()
        r = c.post(f"{BASE}/api/find_tree", json={"address": "Argentinierstraße 20, Wien"})
        tree = r.json()
        missing = [f for f in TREE_FIELDS if f not in tree]
        secs = time.time() - t0
        results.append(show("POST /api/find_tree", r.status_code == 200 and not missing,
                            f"{secs:.1f}s, demo={tree.get('demo')}, missing={missing}"))
        print(json.dumps(tree, ensure_ascii=False, indent=2))
        results.append(show("find_tree under 5 s", secs < 5, f"{secs:.1f}s"))
        if tree.get("demo") is not False:
            degraded.append("find_tree answered with the demo tree (tree data slow or unreachable)")

        if "--adopt" in sys.argv:
            t0 = time.time()
            r = c.post(f"{BASE}/api/adopt", json={"tree_id": tree["tree_id"], "amount": 5, "sponsor": "Check"})
            secs = time.time() - t0
            a = r.json() if r.status_code == 200 else {}
            results.append(show("POST /api/adopt", r.status_code == 200 and "certificate_id" in a, r.text))
            results.append(show("adopt under 5 s", secs < 5, f"{secs:.1f}s"))
            if not a.get("ok") or not a.get("tx_url"):
                degraded.append("adopt is pending (no testnet link yet; see the server log)")

        r = c.get(f"{BASE}/api/state")
        s = r.json()
        results.append(show("GET /api/state", r.status_code == 200 and "current_tree" in s and "adoptions" in s,
                            f"current_tree={s.get('current_tree', {}).get('tree_id')}, adoptions={len(s.get('adoptions', []))}"))
        bad = [a.get("certificate_id") for a in s.get("adoptions", []) if any(f not in a for f in CERT_FIELDS)]
        results.append(show("certificate fields", not bad, f"incomplete certificates: {bad}" if bad else "complete"))
    if not all(results):
        print("SOMETHING FAILED")
        return 1
    for d in degraded:
        print(f"[WARN] {d}")
    print("DEGRADED" if degraded else "ALL OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
