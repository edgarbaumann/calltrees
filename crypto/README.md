# crypto/ – tree adoption on the Avalanche Fuji testnet

Owner: B (team of 3) or D (team of 4). The server only calls this function; it never changes this folder.
Testnet = play money, no real value.

## What the function gets and returns

File: `crypto/adoption.py`

```python
def send_adoption(tree_id: int, amount: float, sponsor: str) -> str:
    """Send one adoption transaction on Fuji. Returns the explorer link of the transaction."""
```

- **Gets:** `tree_id` (from `find_tree`, e.g. `313023`), `amount` in euros (symbolic, 1–50), `sponsor` (first name).
- **Returns:** explorer link as text, e.g. `https://testnet.snowtrace.io/tx/0xabc…`
- **On failure:** raise an exception (no test money, network down). The server then stores the adoption as `pending` and the tree says the certificate comes soon.
- **Speed:** normal (not async) function, back in under 20 seconds: send the transaction, wait at most 15 s for the receipt, return the link.

## How the transaction looks

- Network: Avalanche Fuji C-Chain, chain id `43113`, RPC from `.env` (`FUJI_RPC_URL`, public RPC `https://api.avax-test.network/ext/bc/C/rpc`, checked 18.12.2026).
- From: the team's test wallet (`FUJI_PRIVATE_KEY` in `.env`, never printed, never committed).
- To: the wallet itself (or a fixed "tree fund" test address).
- Value: a tiny fixed amount, e.g. `0.001` test AVAX (the euro amount is only written into the note).
- Note in the data field, UTF-8 as hex: `CallATree|tree:313023|sponsor:Anna|eur:5`
- Explorer link: `https://testnet.snowtrace.io/tx/<hash>` (checked 18.12.2026).

## Test alone (before the server uses it)

```bash
python crypto/adoption.py
```
Should print a link. Open it: the transaction is visible, the note is in "Input Data".

## Packages

`pip install web3 python-dotenv` (already in `requirements.txt`).

## Plan B

No test money → the function raises, adoption stays `pending`, the certificate still shows on the page without a link. Say it openly in the demo.

## Why blockchain

Companies fund, citizens care, the chain proves it.

Every adoption is a public record of who paid how much for which tree and when – anyone can check it without trusting us. The chain proves money flow, tree id and time, not that the tree thrives. Today: Fuji testnet, play money; companies appear as "Name (Company)"; real funds are planned, not built.

## Verify yourself

https://testnet.snowtrace.io/address/0xCef1F8719F2c5636fF6557DABb5D19c31904273D
