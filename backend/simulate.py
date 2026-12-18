# Plan B: simulated conversation; tools and data are real.
"""Run a scripted visitor/tree conversation against the live server tools.

    python backend/simulate.py "Vienna State Opera" --sponsor Anna --amount 5
"""
from __future__ import annotations

import argparse
import os
import sys
import time

import httpx

TIMEOUT_S = 6
POLL_EVERY_S = 2
POLL_MAX_S = 30

COMMON_NAMES = {
    "Fraxinus": "ash", "Acer": "maple", "Tilia": "lime tree", "Platanus": "plane tree",
    "Ginkgo": "ginkgo", "Quercus": "oak", "Aesculus": "horse chestnut", "Celtis": "hackberry",
    "Magnolia": "magnolia", "Prunus": "cherry tree", "Pyrus": "pear tree",
    "Styphnolobium": "pagoda tree", "Sophora": "pagoda tree", "Carpinus": "hornbeam",
    "Betula": "birch", "Robinia": "black locust", "Gleditsia": "honey locust", "Ulmus": "elm",
    "Corylus": "hazel", "Sorbus": "rowan", "Hibiscus": "hibiscus",
    "Koelreuteria": "golden rain tree", "Liquidambar": "sweetgum", "Pinus": "pine",
    "Ostrya": "hop hornbeam",
}


class Fail(Exception):
    pass


def say(who: str, text: str, pause: float) -> None:
    print(f"{who}: {text}", flush=True)
    time.sleep(pause)


def common_name(species: str | None) -> str:
    genus = (species or "").strip().split(" ")[0].strip("'(),")
    if not genus:
        return "a tree"
    return COMMON_NAMES.get(genus, f"a kind of {genus}")


def article(name: str) -> str:
    if name.startswith("a kind of"):
        return name
    if name == "a tree":
        return name
    return ("an " if name[0] in "aeiou" else "a ") + name


def call(client: httpx.Client, method: str, path: str, **kw) -> dict:
    url = client.base_url.join(path)
    try:
        resp = client.request(method, path, **kw)
    except httpx.ConnectError:
        raise Fail(f"Cannot connect to {url}. Is the server running?")
    except httpx.TimeoutException:
        raise Fail(f"{path} did not answer within {TIMEOUT_S} s.")
    except httpx.HTTPError as exc:
        raise Fail(f"{path} failed ({type(exc).__name__}).")
    if resp.status_code == 403:
        raise Fail(f"{path}: 403 - the request came through the tunnel; run this on the laptop itself.")
    if resp.status_code == 422:
        raise Fail(f"{path}: 422 - invalid input (amount must be 1-50, sponsor 1-60 characters).")
    if resp.status_code >= 400:
        raise Fail(f"{path}: HTTP {resp.status_code}.")
    try:
        return resp.json()
    except ValueError:
        raise Fail(f"{path}: answer was not JSON.")


def tree_lines(tree: dict) -> list[str]:
    lines: list[str] = []
    name = common_name(tree.get("species"))
    street = tree.get("street")
    on_street = f" on {street}" if street else ""
    dist = tree.get("distance_m")
    intro = f"Hello! I'm {article(name)}."
    planted = tree.get("planted")
    if street and planted:
        intro += f" I've stood on {street} since {planted}."
    elif street:
        intro += f" I stand on {street}."
    if tree.get("demo"):
        lines.append("My roots are a bit tangled today, so the ash tree from "
                     "Argentinierstraße answers for my neighbours.")
    lines.append(intro)
    if isinstance(dist, (int, float)) and not tree.get("demo"):
        if dist < 50:
            lines.append("I'm right here.")
        elif dist <= 100:
            lines.append(f"I'm just around the corner{on_street}.")
        else:
            lines.append("I'm the nearest street tree in the city's register, "
                         f"about {int(round(dist / 10.0)) * 10} metres away{on_street}.")
    height = str(tree.get("height") or "")
    top = height.replace(" m", "").split("-")[-1].strip()
    if top.isdigit():
        lines.append(f"I'm up to {top} metres tall.")
    return lines


def run(args: argparse.Namespace) -> None:
    with httpx.Client(base_url=args.server, timeout=TIMEOUT_S) as client:
        say("Visitor", f"Hi tree, I'm at {args.address}.", args.pause)
        tree = call(client, "POST", "/api/find_tree", json={"address": args.address})
        for line in tree_lines(tree):
            say("Tree", line, args.pause)
        say("Tree", tree.get("source") or "Data: City of Vienna – data.wien.gv.at (CC BY 4.0)", args.pause)
        if args.no_adopt:
            return

        who = f"My name is {args.sponsor}, {args.amount:g} euros."
        who_co = f" for {args.company}" if args.company else ""
        say("Visitor", f"I'd like to adopt you. {who[:-1]}{who_co}.", args.pause)
        say("Tree", f"{args.sponsor}, {args.amount:g} euros{who_co}. I'm writing your name into my rings... "
                    "this takes a few seconds.", args.pause)
        tree_id = tree.get("tree_id")
        if not tree_id:
            raise Fail("find_tree returned no tree_id; cannot adopt.")
        body = {"tree_id": tree_id, "amount": args.amount, "sponsor": args.sponsor, "company": args.company}
        res = call(client, "POST", "/api/adopt", json=body)
        cert = res.get("certificate_id")
        if res.get("ok") and res.get("tx_url"):
            say("Tree", f"Thank you, {args.sponsor}! Your certificate is on the screen. Public link: {res['tx_url']}",
                args.pause)
            return
        say("Tree", f"Thank you, {args.sponsor}! Your certificate is on the screen; the public link follows.",
            args.pause)
        deadline = time.monotonic() + POLL_MAX_S
        while time.monotonic() < deadline:
            time.sleep(POLL_EVERY_S)
            st = call(client, "GET", "/api/state")
            for a in st.get("adoptions", []):
                if a.get("certificate_id") == cert and a.get("tx_url"):
                    say("Tree", f"The link is ready: {a['tx_url']}", 0)
                    return
        say("Tree", "The link stays pending for now; the certificate is stored and the link will appear later.", 0)


def main() -> int:
    ap = argparse.ArgumentParser(description="Plan B: simulated tree conversation with real tools.")
    ap.add_argument("address", nargs="?", default="Vienna University of Economics")
    ap.add_argument("--sponsor", default="Anna")
    ap.add_argument("--amount", type=float, default=5)
    ap.add_argument("--company")
    ap.add_argument("--no-adopt", action="store_true")
    ap.add_argument("--server", default=os.getenv("SERVER_URL") or "http://127.0.0.1:8000")
    ap.add_argument("--pause", type=float, default=1.5)
    args = ap.parse_args()
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        run(args)
    except Fail as exc:
        print(f"Error: {exc}", flush=True)
        return 1
    except KeyboardInterrupt:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
