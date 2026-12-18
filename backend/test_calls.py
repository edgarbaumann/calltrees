"""Offline regression checks. No LiveKit room, web search or testnet transfer is started."""
import asyncio
import json
import os
import secrets
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import httpx
from livekit import api
from livekit.plugins.mazed._tools import tool_schemas

from backend import agent, main, trees
from backend.make_stage_trees import ADDRESSES


def room(attributes):
    caller = SimpleNamespace(identity="visitor-test", attributes=attributes)
    members = {"model": SimpleNamespace(identity="percept-1-test"), "visitor": caller}
    return SimpleNamespace(room=SimpleNamespace(remote_participants=members))


class Calls(unittest.IsolatedAsyncioTestCase):
    @classmethod
    def setUpClass(cls):
        trees.load_register()

    async def asyncSetUp(self):
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=main.app), base_url="http://test")
        self.addAsyncCleanup(self.client.aclose)
        folder = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(patch.object(main, "ADOPTIONS_FILE", Path(folder) / "records.json"))
        self.enterContext(patch.object(main, "STATE", {"current_tree": None, "adoptions": []}))
        self.enterContext(patch.object(main, "TREES_SEEN", {}))
        self.enterContext(patch.object(main, "BACKGROUND", set()))
        self.enterContext(patch.object(main, "TOKEN_TIMES", main.deque()))
        self.send = self.enterContext(patch.object(main, "_send_to_chain", new_callable=AsyncMock))
        self.send_road = self.enterContext(patch.object(main, "_send_pothole_to_chain", new_callable=AsyncMock))

    async def local_post(self, path, payload):
        response = await self.client.post(path, json=payload)
        response.raise_for_status()
        return response.json()

    async def test_prepared_addresses_and_local_coordinates(self):
        with patch.object(trees, "geocode", side_effect=AssertionError), patch.object(
            trees, "nearest_tree", side_effect=AssertionError
        ):
            for address in ADDRESSES:
                tree = await trees.find_tree(address)
                self.assertFalse(tree["demo"], address)
                self.assertEqual(tree["species"], trees.tree_by_id(tree["tree_id"])["species"])
            heard = await trees.find_tree("Argentinier street twenty, Vienna")
            self.assertEqual(heard["tree_id"], 395521)
            self.assertIsNone(trees._stage_tree("Argentinierstraße 22"))
            self.assertIsNone(trees._stage_tree("Argentinierstraße"))
            nearby = await trees.find_tree(lat=48.213227, lon=16.407238)
            self.assertEqual(nearby["tree_id"], 303658)
            self.assertEqual(nearby["distance_m"], 0)

    async def test_unknown_address_and_missing_register(self):
        # Known Vienna street resolves locally even when network geocoders are offline (e.g. Volkergasse 2)
        with patch.object(trees, "geocode_vienna_ogd", return_value=None), patch.object(
            trees, "geocode", side_effect=httpx.ConnectTimeout("offline")
        ):
            volker = await trees.find_tree("Volkergasse 2", allow_demo_fallback=False)
            self.assertTrue(volker["found"])
            self.assertFalse(volker["demo"])
            self.assertEqual(volker["street"], "Volkergasse")

            # Non-existent street with strict mode NEVER jumps to Argentinierstraße 20 demo tree
            missing = await trees.find_tree("Fantasieweg 9999", allow_demo_fallback=False)
            self.assertFalse(missing["found"])
            self.assertFalse(missing["demo"])
            self.assertNotIn("tree_id", missing)

            # Non-strict mode still falls back cleanly for unknown address
            self.assertTrue((await trees.find_tree("Fantasieweg 9999"))["demo"])
        with patch.object(trees, "load_register", return_value=None):
            response = await self.client.post("/api/find_tree", json={"tree_id": 303658})
            self.assertEqual(response.status_code, 404)

    async def test_verified_tokens_and_parallel_calls(self):
        issuer, secret = secrets.token_hex(16), secrets.token_hex(32)
        verifier = api.TokenVerifier(issuer, secret)
        with patch.dict(os.environ, LIVEKIT_URL="wss://test.invalid", LIVEKIT_API_KEY=issuer,
                        LIVEKIT_API_SECRET=secret):
            visitors = []
            for query in ("?tree_id=303658", "?tree_id=395521", ""):
                res = await self.client.get("/api/token" + query)
                self.assertEqual(res.status_code, 200)
                self.assertEqual(res.headers["cache-control"], "no-store")
                claims = verifier.verify(res.json()["participant_token"])
                self.assertEqual(claims.video.room, res.json()["room"])
                visitors.append(room(claims.attributes or {}))
            for invalid in ("0", "9999999999", "invalid"):
                res = await self.client.get("/api/token?tree_id=" + invalid)
                self.assertIn(res.status_code, (404, 422))
            self.assertEqual(len(main.TOKEN_TIMES), 3)
        states = [agent.CallState() for _ in visitors]
        with patch.object(agent, "_post", self.local_post):
            a, b, generic = await asyncio.gather(*(
                agent.call_instructions(v, state) for v, state in zip(visitors, states)
            ))
            self.assertIn("Ginkgo", a[0])
            self.assertIn("Südportalstraße", a[0])
            self.assertIn("2013", a[0])
            self.assertNotIn("Hibiscus", a[0])
            self.assertIn("Hibiscus", b[0])
            self.assertIn("Frag nicht nach dem Ort", b[1])
            self.assertEqual(generic[1], agent.GREETING)
            self.assertEqual([s.tree_id for s in states], [303658, 395521, None])
            ctx = SimpleNamespace(userdata=states[0])
            with self.assertRaises(agent.ToolError):
                await agent.adopt(ctx, 395521, 5, "Test")
            self.send.assert_not_called()
            await agent.find_tree(ctx, "Argentinierstraße 20")
            self.assertEqual(states[0].tree_id, 395521)

    async def test_mismatch_never_becomes_selected_tree(self):
        state = agent.CallState()
        with patch.object(agent, "_post", return_value=trees.tree_by_id(303658)):
            instructions, greeting = await agent.call_instructions(room({"tree_id": "395521"}), state)
            self.assertNotIn("Ginkgo", instructions)
            self.assertIn("nicht geladen", greeting)
            self.assertIsNone(state.tree_id)

    async def test_background_confirmation(self):
        done = asyncio.Event()

        async def hold(*args):
            await done.wait()

        self.send.side_effect = self.send_road.side_effect = hold
        await self.local_post("/api/find_tree", {"tree_id": 303658})
        try:
            for path, target in [("/api/adopt", {"tree_id": 303658}), ("/api/fix_pothole", {"pothole_id": 1})]:
                result = await asyncio.wait_for(self.local_post(path, target), timeout=0.5)
                self.assertTrue(result["pending"])
                saved = json.loads(main.ADOPTIONS_FILE.read_text())
                self.assertEqual(saved[-1]["certificate_id"], result["certificate_id"])
                self.assertIsNone(saved[-1]["tx_url"])
            self.assertEqual(len(main.BACKGROUND), 2)
        finally:
            done.set()
            await asyncio.gather(*main.BACKGROUND)

    async def test_failed_save_and_amount_limits(self):
        with patch.object(main, "_write_adoptions", side_effect=OSError):
            for amount, expected in ((0, 422), (51, 422), (5, 503)):
                res = await self.client.post("/api/adopt", json={"tree_id": 303658, "amount": amount})
                self.assertEqual(res.status_code, expected)
        self.assertEqual(main.STATE["adoptions"], [])
        self.send.assert_not_called()

    async def test_search_deadlines(self):
        async def stall(*args, **kwargs):
            await asyncio.sleep(10)

        self.assertGreaterEqual(agent.WEB_LIMIT_S, 3)
        ctx = SimpleNamespace(userdata=agent.CallState(lang="de"))
        with patch.object(agent, "WEB_LIMIT_S", 0.3), patch.dict(
            os.environ, OLOSTEP_API_KEY=secrets.token_hex(), APIFY_TOKEN=secrets.token_hex()
        ), patch.object(httpx.AsyncClient, "post", stall), patch.object(httpx.AsyncClient, "get", stall):
            replies = await asyncio.wait_for(asyncio.gather(agent.lookup(ctx, "Tree care"), agent.city_page("Ring")), 2)
        self.assertTrue(all(not reply["found"] for reply in replies))

    async def test_tool_contract_and_voice(self):
        from livekit.plugins.mazed._tools import run_tool
        state = agent.CallState(lang="de")
        tools = agent.make_standalone_tools(state)
        schemas = {s["name"]: list(s["parameters"]["properties"]) for s in tool_schemas(tools)}
        self.assertEqual(schemas["find_tree"], ["address"])
        self.assertEqual(schemas["adopt"], ["tree_id", "amount", "sponsor", "company"])
        with patch.object(agent, "_post", self.local_post):
            res = await run_tool(tools, {"name": "find_tree", "arguments": json.dumps({"address": "Volkergasse 2"})})
            self.assertFalse(res["error"])
            self.assertIn("Volkergasse", res["output"])
            self.assertIsNotNone(state.tree_id)
        self.assertIn("ausschließlich Deutsch", agent.load_instructions())
        self.assertIn("Deutsch", agent.GREETING)
        self.assertIn("Speak ONLY English", agent._instructions_for_lang("en"))
        self.assertIn("STICKY LANGUAGE RULE", agent._instructions_for_lang("auto"))
