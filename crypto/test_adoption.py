"""Checks for the adoption note and failure paths. No transaction is sent."""

from __future__ import annotations

import inspect
import os
import time

import adoption
from adoption import build_note, send_adoption
from eth_account import Account


def _restore(saved: dict[str, str | None]) -> None:
    for name, value in saved.items():
        if value is None:
            os.environ.pop(name, None)
        else:
            os.environ[name] = value


def main() -> None:
    assert build_note(395521, 5, "An|na") == "CallATree|tree:395521|sponsor:Anna|eur:5"
    assert (
        build_note(303658, 50, "Anna (Acme GmbH)")
        == "CallATree|tree:303658|sponsor:Anna (Acme GmbH)|eur:50"
    )
    long_name = "A" * 300
    long_note = build_note(303658, 50, long_name)
    assert len(long_note) <= 200
    assert long_note.startswith("CallATree|tree:303658|sponsor:")
    assert long_note.endswith("|eur:50")

    saved = {name: os.environ.get(name) for name in ("FUJI_RPC_URL", "FUJI_PRIVATE_KEY")}
    try:
        os.environ["FUJI_RPC_URL"] = "https://api.avax-test.network/ext/bc/C/rpc"
        os.environ["FUJI_PRIVATE_KEY"] = ""
        try:
            send_adoption(395521, 5, "Test")
            raise AssertionError("empty key should fail")
        except RuntimeError as exc:
            text = str(exc)
            assert "missing" in text.lower()
            assert "0x" not in text

        secret = Account.create().key.hex()
        os.environ["FUJI_PRIVATE_KEY"] = secret
        os.environ["FUJI_RPC_URL"] = "http://127.0.0.1:9"
        started = time.time()
        try:
            send_adoption(395521, 5, "Test")
            raise AssertionError("dead rpc should fail")
        except Exception as exc:
            assert time.time() - started < 10
            leaked = secret in str(exc) or secret.removeprefix("0x") in str(exc)
            assert not leaked, "key appeared in the error"
    finally:
        _restore(saved)

    params = list(inspect.signature(send_adoption).parameters)
    assert params == ["tree_id", "amount", "sponsor"]
    print("ALL OK")


if __name__ == "__main__":
    main()
