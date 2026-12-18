"""Read one Fuji transaction and check the adoption note. Never sends."""

from __future__ import annotations

import os
import sys
from pathlib import Path

from dotenv import load_dotenv
from web3 import Web3

CHAIN_ID = 43113
EXPLORER = "https://testnet.snowtrace.io/tx/"


def _rpc_url() -> str:
    load_dotenv(Path(__file__).resolve().parent.parent / ".env")
    url = (os.getenv("FUJI_RPC_URL") or "").strip()
    if not url:
        raise RuntimeError("FUJI_RPC_URL missing")
    return url


def _hash_from(arg: str) -> str:
    if "/tx/" in arg:
        arg = arg.split("/tx/", 1)[1]
    arg = arg.split("?", 1)[0].split("/", 1)[0].strip()
    if not arg.startswith("0x"):
        arg = "0x" + arg
    return arg


def _note(data) -> str:
    if isinstance(data, str):
        raw = data[2:] if data.startswith("0x") else data
        blob = bytes.fromhex(raw) if raw else b""
    else:
        blob = bytes(data)
    return blob.decode("utf-8", errors="replace")


def check(arg: str) -> int:
    tx_hash = _hash_from(arg)
    link = EXPLORER + tx_hash
    w3 = Web3(
        Web3.HTTPProvider(
            _rpc_url(),
            request_kwargs={"timeout": 4},
            exception_retry_configuration=None,
        )
    )
    lines = []
    ok = True

    def mark(passed: bool, label: str) -> None:
        nonlocal ok
        ok = ok and passed
        lines.append(("OK  " if passed else "FAIL") + " " + label)

    try:
        chain_id = int(w3.eth.chain_id)
        tx = w3.eth.get_transaction(tx_hash)
        receipt = w3.eth.get_transaction_receipt(tx_hash)
    except Exception as exc:
        print("FAIL " + type(exc).__name__)
        print(link)
        return 1

    mark(chain_id == CHAIN_ID, f"chain id {chain_id}")
    status = int(receipt["status"])
    mark(status == 1, f"status {status}")
    sender = tx["from"]
    receiver = tx["to"]
    same = sender is not None and receiver is not None and sender.lower() == receiver.lower()
    mark(same, "sender is receiver" if same else "sender is not receiver")
    note = _note(tx["input"])
    mark(
        note.startswith("CallATree|tree:") or note.startswith("CallATree|pothole:"),
        "note starts with CallATree|tree: or CallATree|pothole:",
    )
    print("\n".join(lines))
    print(note)
    print(link)
    return 0 if ok else 1


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("usage: python crypto/check_tx.py <explorer-link-or-hash>")
        sys.exit(2)
    sys.exit(check(sys.argv[1]))
