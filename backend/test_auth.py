"""End-to-end tests for real backend authentication and account certificates."""
from __future__ import annotations

import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend import auth, main, trees


class AuthAndAccountTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.db_file = Path(self.tmp.name) / "test_users.db"
        self.adoptions_file = Path(self.tmp.name) / "test_adoptions.json"
        self._old_db = os.environ.get("USERS_DB_FILE")
        os.environ["USERS_DB_FILE"] = str(self.db_file)
        self._old_adoptions_file = main.ADOPTIONS_FILE
        main.ADOPTIONS_FILE = self.adoptions_file
        self._old_adoptions = list(main.STATE["adoptions"])
        main.STATE["adoptions"] = []
        main.AUTH_ATTEMPTS.clear()
        auth.init_db()
        self.client = TestClient(main.app)

    def tearDown(self) -> None:
        main.ADOPTIONS_FILE = self._old_adoptions_file
        main.STATE["adoptions"] = self._old_adoptions
        main.AUTH_ATTEMPTS.clear()
        if self._old_db is None:
            os.environ.pop("USERS_DB_FILE", None)
        else:
            os.environ["USERS_DB_FILE"] = self._old_db
        self.tmp.cleanup()

    def test_requires_auth_for_account_endpoints(self) -> None:
        self.assertEqual(self.client.get("/api/account/certificates").status_code, 401)
        self.assertEqual(
            self.client.post("/api/account/adopt", json={"tree_id": trees.DEMO_TREE["tree_id"], "amount": 10}).status_code,
            401,
        )
        me = self.client.get("/api/auth/me")
        self.assertEqual(me.status_code, 200)
        self.assertIsNone(me.json()["user"])

    def test_register_login_adopt_and_logout_flow(self) -> None:
        reg = self.client.post(
            "/api/auth/register",
            json={
                "email": "anna@acme-vienna.at",
                "password": "StrongPassword2026!",
                "name": "Anna Novak",
                "company": "Acme Vienna GmbH",
                "account_type": "company",
            },
        )
        self.assertEqual(reg.status_code, 201)
        user = reg.json()["user"]
        self.assertEqual(user["email"], "anna@acme-vienna.at")
        self.assertEqual(user["company"], "Acme Vienna GmbH")
        self.assertEqual(user["account_type"], "company")
        self.assertNotIn("password", user)
        self.assertNotIn("password_hash", user)
        self.assertIn(auth.SESSION_COOKIE, reg.cookies)
        set_cookie = reg.headers.get("set-cookie", "").lower()
        self.assertIn("httponly", set_cookie)
        self.assertIn("samesite=lax", set_cookie)

        # Duplicate email rejected
        dup = self.client.post(
            "/api/auth/register",
            json={
                "email": "ANNA@acme-vienna.at",
                "password": "AnotherPassword2026!",
                "name": "Duplicate",
                "account_type": "citizen",
            },
        )
        self.assertEqual(dup.status_code, 409)

        # Session works for /api/auth/me
        me = self.client.get("/api/auth/me")
        self.assertEqual(me.json()["user"]["email"], "anna@acme-vienna.at")

        # Sponsor a tree as logged-in company user (mock chain send so tests stay offline)
        async def fake_chain(entry: dict, sponsor_label: str) -> None:
            entry["tx_url"] = "https://testnet.snowtrace.io/tx/0x1234567890abcdef1234567890abcdef"

        with patch.object(main, "_send_to_chain", side_effect=fake_chain):
            adopted = self.client.post(
                "/api/account/adopt",
                json={"tree_id": trees.DEMO_TREE["tree_id"], "amount": 25},
            )
            self.assertEqual(adopted.status_code, 200)
            self.assertEqual(adopted.json()["certificate"]["company"], "Acme Vienna GmbH")

        # Certificates live under the user's account
        certs = self.client.get("/api/account/certificates")
        self.assertEqual(certs.status_code, 200)
        payload = certs.json()
        self.assertEqual(len(payload["certificates"]), 1)
        self.assertEqual(payload["company_impact"]["company"], "Acme Vienna GmbH")
        self.assertEqual(payload["company_impact"]["tree_count"], 1)
        self.assertEqual(payload["company_impact"]["total_eur"], 25.0)

        # Public corporate impact board reflects the sponsorship without leaking emails
        board = self.client.get("/api/companies/impact")
        self.assertEqual(board.status_code, 200)
        self.assertEqual(board.json()["total_companies"], 1)
        self.assertNotIn("anna@acme-vienna.at", board.text)

        # Logout invalidates the session
        out = self.client.post("/api/auth/logout")
        self.assertEqual(out.status_code, 200)
        self.assertEqual(self.client.get("/api/account/certificates").status_code, 401)

        # Wrong password fails with 401
        bad = self.client.post(
            "/api/auth/login",
            json={"email": "anna@acme-vienna.at", "password": "WrongPassword!"},
        )
        self.assertEqual(bad.status_code, 401)

        # Correct password signs back in and still sees own certificates
        good = self.client.post(
            "/api/auth/login",
            json={"email": "anna@acme-vienna.at", "password": "StrongPassword2026!"},
        )
        self.assertEqual(good.status_code, 200)
        again = self.client.get("/api/account/certificates")
        self.assertEqual(again.status_code, 200)
        self.assertEqual(len(again.json()["certificates"]), 1)

    def test_cross_origin_post_blocked(self) -> None:
        resp = self.client.post(
            "/api/auth/login",
            json={"email": "a@b.com", "password": "password123"},
            headers={"Origin": "https://evil.example"},
        )
        self.assertEqual(resp.status_code, 403)

    def test_batch_trees_and_potholes_sponsorship(self) -> None:
        reg = self.client.post(
            "/api/auth/register",
            json={
                "email": "fleet@vienna-corp.at",
                "password": "BatchPassword2026!",
                "name": "Lukas Lead",
                "company": "Vienna Corp AG",
                "account_type": "company",
            },
        )
        self.assertEqual(reg.status_code, 201)

        suggested = self.client.get("/api/trees/suggest?district=4&count=3")
        self.assertEqual(suggested.status_code, 200)
        tree_ids = [t["tree_id"] for t in suggested.json()["trees"]]
        self.assertEqual(len(tree_ids), 3)

        async def fake_tree_chain(entry: dict, sponsor_label: str) -> None:
            entry["tx_url"] = f"https://testnet.snowtrace.io/tx/0x{'a' * 32}"

        async def fake_road_chain(entry: dict, sponsor_label: str) -> None:
            entry["tx_url"] = f"https://testnet.snowtrace.io/tx/0x{'b' * 32}"

        with patch.object(main, "_send_to_chain", side_effect=fake_tree_chain):
            batch_trees = self.client.post(
                "/api/account/adopt_batch",
                json={"tree_ids": tree_ids, "amount_per_tree": 15},
            )
        self.assertEqual(batch_trees.status_code, 200)
        self.assertEqual(batch_trees.json()["count"], 3)
        self.assertEqual(batch_trees.json()["total_eur"], 45.0)

        pothole_ids = [4952863, 4952871, 4952882]
        with patch.object(main, "_send_pothole_to_chain", side_effect=fake_road_chain):
            batch_roads = self.client.post(
                "/api/account/fix_potholes_batch",
                json={"pothole_ids": pothole_ids, "amount_per_road": 20},
            )
        self.assertEqual(batch_roads.status_code, 200)
        self.assertEqual(batch_roads.json()["count"], 3)
        self.assertEqual(batch_roads.json()["total_eur"], 60.0)

        certs = self.client.get("/api/account/certificates").json()
        self.assertEqual(len(certs["certificates"]), 6)
        self.assertEqual(certs["company_impact"]["tree_count"], 3)
        self.assertEqual(certs["company_impact"]["road_count"], 3)
        self.assertEqual(certs["company_impact"]["total_eur"], 105.0)

    def test_google_auth_verification_and_account_creation(self) -> None:
        # Without GOOGLE_CLIENT_ID configured -> config reports false and POST returns 503
        with patch.dict(os.environ, {"GOOGLE_CLIENT_ID": ""}):
            cfg = self.client.get("/api/auth/config").json()
            self.assertFalse(cfg["google_enabled"])
            unavail = self.client.post("/api/auth/google", json={"credential": "x" * 30})
            self.assertEqual(unavail.status_code, 503)

        # With GOOGLE_CLIENT_ID configured and mocked server-side verification -> registers & signs in
        async def fake_verify(credential: str, expected_aud: str) -> dict:
            self.assertEqual(expected_aud, "test-client.apps.googleusercontent.com")
            return {"sub": "google-sub-12345", "email": "google.user@example.com", "name": "Google Tester"}

        with patch.dict(os.environ, {"GOOGLE_CLIENT_ID": "test-client.apps.googleusercontent.com"}), patch.object(
            main, "_verify_google_id_token", side_effect=fake_verify
        ):
            cfg = self.client.get("/api/auth/config").json()
            self.assertTrue(cfg["google_enabled"])
            resp = self.client.post(
                "/api/auth/google",
                json={"credential": "valid-jwt-" + "x" * 30, "account_type": "company", "company": "Cloud Vienna GmbH"},
            )
            self.assertEqual(resp.status_code, 200)
            user = resp.json()["user"]
            self.assertEqual(user["email"], "google.user@example.com")
            self.assertEqual(user["company"], "Cloud Vienna GmbH")
            self.assertTrue(user["google_linked"])
            self.assertIn(auth.SESSION_COOKIE, resp.cookies)
            # Google-only account cannot be signed into with password login
            pw_login = self.client.post(
                "/api/auth/login",
                json={"email": "google.user@example.com", "password": "!google-only"},
            )
            self.assertEqual(pw_login.status_code, 401)


if __name__ == "__main__":
    unittest.main()
