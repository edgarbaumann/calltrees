"""Tree adoption payments on the Avalanche Fuji testnet (play money)."""

from __future__ import annotations

import os
import sys
import threading
from pathlib import Path

from dotenv import load_dotenv
from web3 import Web3
from web3.exceptions import TimeExhausted

VALUE_AVAX = 0.001
CHAIN_ID = 43113
EXPLORER = "https://testnet.snowtrace.io/tx/"
_LOCK = threading.Lock()


def _note(prefix: str, amount: float, sponsor: str) -> str:
    name = sponsor.replace("|", "").replace("\r", "").replace("\n", "")
    suffix = f"|eur:{amount:g}"
    room = 200 - len(prefix) - len(suffix)
    if room < 1:
        name = ""
    elif len(name) > room:
        name = name[:room]
    return f"{prefix}{name}{suffix}"[:200]


def build_note(tree_id: int, amount: float, sponsor: str) -> str:
    return _note(f"CallATree|tree:{tree_id}|sponsor:", amount, sponsor)


def build_pothole_note(pothole_id: int, amount: float, sponsor: str) -> str:
    return _note(f"CallATree|pothole:{pothole_id}|sponsor:", amount, sponsor)


def _credentials() -> tuple[str, str]:
    load_dotenv(Path(__file__).resolve().parent.parent / ".env")
    url = (os.getenv("FUJI_RPC_URL") or "").strip()
    key = (os.getenv("FUJI_PRIVATE_KEY") or "").strip()
    if not url:
        raise RuntimeError("FUJI_RPC_URL missing")
    if not key:
        raise RuntimeError("FUJI_PRIVATE_KEY missing")
    return url, key


def _web3(url: str, timeout: float) -> Web3:
    return Web3(
        Web3.HTTPProvider(
            url,
            request_kwargs={"timeout": timeout},
            exception_retry_configuration=None,
        )
    )


def _fees(w3: Web3) -> tuple[int, int]:
    try:
        priority = int(w3.eth.max_priority_fee)
    except Exception:
        priority = int(w3.to_wei(1, "gwei"))
    base = int(w3.eth.get_block("latest")["baseFeePerGas"])
    return priority, 2 * base + priority


def _account(w3: Web3, key: str):
    try:
        return w3.eth.account.from_key(key)
    except Exception:
        raise RuntimeError("FUJI_PRIVATE_KEY invalid") from None


def _sign(tree_id: int, amount: float, sponsor: str, *, for_send: bool, note: str | None = None) -> dict:
    url, key = _credentials()
    w3 = _web3(url, 3)
    chain_id = int(w3.eth.chain_id)
    if chain_id != CHAIN_ID:
        raise RuntimeError(f"wrong chain id {chain_id}")
    account = _account(w3, key)
    address = account.address
    note = note or build_note(tree_id, amount, sponsor)
    data = Web3.to_hex(text=note)
    pay = w3.to_wei(VALUE_AVAX, "ether")
    estimate_value = pay if for_send else 0
    with _LOCK:
        gas_est = w3.eth.estimate_gas(
            {"from": address, "to": address, "value": estimate_value, "data": data}
        )
        gas = int(gas_est * 1.2)
        priority, max_fee = _fees(w3)
        balance = int(w3.eth.get_balance(address))
        if for_send and balance < pay + gas * max_fee:
            raise RuntimeError("not enough test AVAX, faucet needed")
        nonce = w3.eth.get_transaction_count(address, "pending")
        tx = {
            "type": 2,
            "chainId": CHAIN_ID,
            "from": address,
            "to": address,
            "value": pay,
            "data": data,
            "nonce": nonce,
            "gas": gas,
            "maxPriorityFeePerGas": priority,
            "maxFeePerGas": max_fee,
        }
        signed = account.sign_transaction(tx)
        sent = None
        if for_send:
            sent = w3.eth.send_raw_transaction(signed.raw_transaction)
    return {
        "chain_id": chain_id,
        "address": address,
        "balance": balance,
        "gas": gas,
        "note": note,
        "signed": signed,
        "sent": sent,
        "w3": w3,
    }


def dry_run(tree_id: int, amount: float, sponsor: str) -> str:
    built = _sign(tree_id, amount, sponsor, for_send=False)
    signed_hash = Web3.to_hex(built["signed"].hash)
    print(built["chain_id"])
    print(built["address"])
    print(built["balance"])
    print(built["gas"])
    print(built["note"])
    return "DRY RUN - not sent: " + signed_hash


def _broadcast(built: dict) -> str:
    w3 = built["w3"]
    tx_hash = built["sent"]
    link = EXPLORER + Web3.to_hex(tx_hash)
    try:
        receipt = w3.eth.wait_for_transaction_receipt(tx_hash, timeout=15, poll_latency=1)
    except TimeExhausted:
        return link
    if int(receipt["status"]) == 0:
        raise RuntimeError("transaction failed")
    return link


def send_adoption(tree_id: int, amount: float, sponsor: str) -> str:
    return _broadcast(_sign(tree_id, amount, sponsor, for_send=True))


def send_pothole(pothole_id: int, amount: float, sponsor: str) -> str:
    note = build_pothole_note(pothole_id, amount, sponsor)
    return _broadcast(_sign(pothole_id, amount, sponsor, for_send=True, note=note))


if __name__ == "__main__":
    if "--dry-run" in sys.argv:
        print(dry_run(395521, 5, "Test"))
    else:
        print(send_adoption(395521, 5, "Test"))
