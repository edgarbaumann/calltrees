"""Real user registration, login, Google Sign-In, and HttpOnly session auth.

Uses Supabase Postgres RPCs when SUPABASE_URL + SUPABASE_PUBLISHABLE_KEY +
SUPABASE_BACKEND_SECRET are configured (shared with the Vercel deployment),
and falls back to local SQLite when running offline or in unit tests with USERS_DB_FILE.
"""
from __future__ import annotations

from contextlib import contextmanager
import hashlib
import hmac
import os
import re
import secrets
import sqlite3
import threading
import time
from datetime import datetime, timezone
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB = Path(__file__).resolve().parent / "users.db"

SESSION_COOKIE = "calltrees_session"
SESSION_TTL_S = 7 * 24 * 3600  # 7 days
SCRYPT_N = 16384
SCRYPT_R = 8
SCRYPT_P = 1
SCRYPT_DKLEN = 32
EMAIL_RE = re.compile(r"^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$")

_DB_LOCK = threading.Lock()


def supabase_config() -> tuple[str, str, str] | None:
    if os.getenv("USERS_DB_FILE"):
        return None
    url = (os.getenv("SUPABASE_URL") or "").strip().rstrip("/")
    key = (os.getenv("SUPABASE_PUBLISHABLE_KEY") or "").strip()
    secret = (os.getenv("SUPABASE_BACKEND_SECRET") or "").strip()
    if url and key and secret:
        return url, key, secret
    return None


def using_supabase() -> bool:
    return supabase_config() is not None


def supabase_rpc(fn_name: str, params: dict | None = None):
    cfg = supabase_config()
    if not cfg:
        raise RuntimeError("Supabase not configured")
    url, key, secret = cfg
    payload = {"p_secret": secret, **(params or {})}
    with httpx.Client(timeout=8.0) as client:
        resp = client.post(
            f"{url}/rest/v1/rpc/{fn_name}",
            headers={
                "Content-Type": "application/json",
                "apikey": key,
                "Authorization": f"Bearer {key}",
            },
            json=payload,
        )
    if resp.status_code >= 400:
        msg = ""
        try:
            data = resp.json()
            msg = str(data.get("message") or data.get("error") or "")
        except Exception:
            msg = resp.text[:200]
        if "email_exists" in msg:
            raise FileExistsError("An account with this email already exists.")
        raise RuntimeError(f"Supabase RPC {fn_name} failed: {msg}")
    return resp.json()


def db_path() -> Path:
    return Path(os.getenv("USERS_DB_FILE") or DEFAULT_DB)


@contextmanager
def _connect():
    path = db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    if using_supabase():
        return
    with _DB_LOCK, _connect() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT NOT NULL UNIQUE,
                name TEXT NOT NULL,
                company TEXT,
                account_type TEXT NOT NULL DEFAULT 'citizen',
                password_hash TEXT NOT NULL,
                google_sub TEXT,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS sessions (
                token_hash TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                created_at REAL NOT NULL,
                expires_at REAL NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
            """
        )
        cols = {row["name"] for row in conn.execute("PRAGMA table_info(users)").fetchall()}
        extra_cols = {
            "google_sub": "TEXT",
            "preferred_language": "TEXT NOT NULL DEFAULT 'auto'",
            "vat_id": "TEXT",
            "billing_address": "TEXT",
            "billing_email": "TEXT",
            "payment_method_type": "TEXT NOT NULL DEFAULT 'card'",
            "payment_label": "TEXT",
            "payment_last4": "TEXT",
            "payment_expiry": "TEXT",
            "wallet_address": "TEXT",
            "email_notifications": "INTEGER NOT NULL DEFAULT 1",
        }
        for col, spec in extra_cols.items():
            if col not in cols:
                conn.execute(f"ALTER TABLE users ADD COLUMN {col} {spec}")
        conn.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub) WHERE google_sub IS NOT NULL")


def normalize_email(raw: str) -> str:
    email = (raw or "").strip().lower()
    if not email or len(email) > 254 or not EMAIL_RE.match(email):
        raise ValueError("Please enter a valid email address.")
    return email


def hash_password(password: str) -> str:
    if not isinstance(password, str) or len(password) < 8 or len(password) > 128:
        raise ValueError("Password must be between 8 and 128 characters.")
    salt = secrets.token_bytes(16)
    derived = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=SCRYPT_N,
        r=SCRYPT_R,
        p=SCRYPT_P,
        dklen=SCRYPT_DKLEN,
    )
    return f"scrypt${SCRYPT_N}${SCRYPT_R}${SCRYPT_P}${salt.hex()}${derived.hex()}"


def verify_password(password: str, stored: str) -> bool:
    if not password or not stored:
        return False
    try:
        algo, n_s, r_s, p_s, salt_hex, hash_hex = stored.split("$")
        if algo != "scrypt":
            return False
        derived = hashlib.scrypt(
            password.encode("utf-8"),
            salt=bytes.fromhex(salt_hex),
            n=int(n_s),
            r=int(r_s),
            p=int(p_s),
            dklen=len(bytes.fromhex(hash_hex)),
        )
        return hmac.compare_digest(derived, bytes.fromhex(hash_hex))
    except Exception:
        return False


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _public_user(row: sqlite3.Row) -> dict:
    keys = set(row.keys())
    return {
        "id": int(row["id"]),
        "email": row["email"],
        "name": row["name"],
        "company": row["company"],
        "account_type": row["account_type"],
        "google_linked": bool(row["google_sub"]) if "google_sub" in keys else False,
        "preferred_language": row["preferred_language"] if "preferred_language" in keys and row["preferred_language"] else "auto",
        "vat_id": row["vat_id"] if "vat_id" in keys else None,
        "billing_address": row["billing_address"] if "billing_address" in keys else None,
        "billing_email": row["billing_email"] if "billing_email" in keys else None,
        "payment_method_type": row["payment_method_type"] if "payment_method_type" in keys and row["payment_method_type"] else "card",
        "payment_label": row["payment_label"] if "payment_label" in keys else None,
        "payment_last4": row["payment_last4"] if "payment_last4" in keys else None,
        "payment_expiry": row["payment_expiry"] if "payment_expiry" in keys else None,
        "wallet_address": row["wallet_address"] if "wallet_address" in keys else None,
        "email_notifications": bool(row["email_notifications"]) if "email_notifications" in keys else True,
        "created_at": row["created_at"],
    }


def register_user(
    email: str,
    password: str,
    name: str,
    company: str | None = None,
    account_type: str = "citizen",
) -> dict:
    clean_email = normalize_email(email)
    clean_name = (name or "").strip()
    if not clean_name or len(clean_name) > 60:
        raise ValueError("Name must be between 1 and 60 characters.")
    clean_type = "company" if account_type == "company" else "citizen"
    clean_company = (company or "").strip() or None
    if clean_company and len(clean_company) > 80:
        raise ValueError("Company name must be at most 80 characters.")
    if clean_type == "company" and not clean_company:
        raise ValueError("Company name is required for company accounts.")
    pw_hash = hash_password(password)

    if using_supabase():
        return supabase_rpc(
            "ct_register_user",
            {
                "p_email": clean_email,
                "p_name": clean_name,
                "p_company": clean_company,
                "p_account_type": clean_type,
                "p_password_hash": pw_hash,
            },
        )

    created_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    init_db()
    with _DB_LOCK, _connect() as conn:
        try:
            cursor = conn.execute(
                """
                INSERT INTO users (email, name, company, account_type, password_hash, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (clean_email, clean_name, clean_company, clean_type, pw_hash, created_at),
            )
            user_id = cursor.lastrowid
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        except sqlite3.IntegrityError:
            raise FileExistsError("An account with this email already exists.") from None
    return _public_user(row)


def authenticate_user(email: str, password: str) -> dict | None:
    try:
        clean_email = normalize_email(email)
    except ValueError:
        return None

    if using_supabase():
        row = supabase_rpc("ct_get_user_by_email", {"p_email": clean_email})
        if not row:
            hashlib.scrypt(b"dummy", salt=b"0123456789abcdef", n=SCRYPT_N, r=SCRYPT_R, p=SCRYPT_P, dklen=SCRYPT_DKLEN)
            return None
        if not verify_password(password, row.get("password_hash") or ""):
            return None
        return {k: v for k, v in row.items() if k != "password_hash"}

    init_db()
    with _DB_LOCK, _connect() as conn:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (clean_email,)).fetchone()
    if row is None:
        hashlib.scrypt(b"dummy", salt=b"0123456789abcdef", n=SCRYPT_N, r=SCRYPT_R, p=SCRYPT_P, dklen=SCRYPT_DKLEN)
        return None
    if not verify_password(password, row["password_hash"]):
        return None
    return _public_user(row)


def create_session(user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    hashed = _token_hash(token)
    if using_supabase():
        supabase_rpc(
            "ct_create_session",
            {"p_token_hash": hashed, "p_user_id": int(user_id), "p_ttl_seconds": SESSION_TTL_S},
        )
        return token

    now = time.time()
    expires = now + SESSION_TTL_S
    init_db()
    with _DB_LOCK, _connect() as conn:
        conn.execute("DELETE FROM sessions WHERE expires_at < ?", (now,))
        conn.execute(
            "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
            (hashed, int(user_id), now, expires),
        )
    return token


def get_session_user(token: str | None) -> dict | None:
    if not token or len(token) < 16 or len(token) > 256:
        return None
    hashed = _token_hash(token)
    if using_supabase():
        return supabase_rpc("ct_get_session_user", {"p_token_hash": hashed})

    now = time.time()
    init_db()
    with _DB_LOCK, _connect() as conn:
        row = conn.execute(
            """
            SELECT u.* FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token_hash = ? AND s.expires_at > ?
            """,
            (hashed, now),
        ).fetchone()
    return _public_user(row) if row is not None else None


def delete_session(token: str | None) -> None:
    if not token:
        return
    hashed = _token_hash(token)
    if using_supabase():
        supabase_rpc("ct_delete_session", {"p_token_hash": hashed})
        return
    init_db()
    with _DB_LOCK, _connect() as conn:
        conn.execute("DELETE FROM sessions WHERE token_hash = ?", (hashed,))


def upsert_google_user(
    google_sub: str,
    email: str,
    name: str,
    account_type: str = "citizen",
    company: str | None = None,
) -> dict:
    """Find or create a user for a server-verified Google identity."""
    sub = (google_sub or "").strip()
    if not sub or len(sub) > 128:
        raise ValueError("Invalid Google subject.")
    clean_email = normalize_email(email)
    clean_name = ((name or "").strip() or clean_email.split("@")[0])[:60]
    clean_type = "company" if account_type == "company" else "citizen"
    clean_company = (company or "").strip()[:80] or None

    if using_supabase():
        return supabase_rpc(
            "ct_upsert_google_user",
            {
                "p_google_sub": sub,
                "p_email": clean_email,
                "p_name": clean_name,
                "p_account_type": clean_type,
                "p_company": clean_company,
            },
        )

    init_db()
    with _DB_LOCK, _connect() as conn:
        row = conn.execute("SELECT * FROM users WHERE google_sub = ?", (sub,)).fetchone()
        if row is not None:
            return _public_user(row)
        row = conn.execute("SELECT * FROM users WHERE email = ?", (clean_email,)).fetchone()
        if row is not None:
            conn.execute("UPDATE users SET google_sub = ? WHERE id = ?", (sub, row["id"]))
            updated = conn.execute("SELECT * FROM users WHERE id = ?", (row["id"],)).fetchone()
            return _public_user(updated)
        created_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
        cursor = conn.execute(
            """
            INSERT INTO users (email, name, company, account_type, password_hash, google_sub, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (clean_email, clean_name, clean_company, clean_type, "!google-only", sub, created_at),
        )
        created = conn.execute("SELECT * FROM users WHERE id = ?", (cursor.lastrowid,)).fetchone()
        return _public_user(created)


def create_certificates_supabase(user_id: int | None, batch_id: str | None, items: list[dict]) -> list[dict]:
    return supabase_rpc(
        "ct_create_certificates",
        {"p_user_id": user_id, "p_batch_id": batch_id, "p_items": items},
    )


def update_certificate_tx_supabase(cert_id: int, tx_url: str) -> None:
    supabase_rpc("ct_update_certificate_tx", {"p_cert_id": int(cert_id), "p_tx_url": tx_url})


def list_user_certificates_supabase(user: dict) -> list[dict]:
    rows = supabase_rpc(
        "ct_list_user_certificates",
        {
            "p_user_id": int(user["id"]),
            "p_user_name": user.get("name") or "",
            "p_user_company": user.get("company") or "",
        },
    )
    return rows if isinstance(rows, list) else []


def list_all_certificates_supabase() -> list[dict]:
    rows = supabase_rpc("ct_list_all_certificates", {})
    return rows if isinstance(rows, list) else []


def update_user_profile(user_id: int, fields: dict) -> dict | None:
    allowed = {
        "name", "company", "account_type", "preferred_language",
        "vat_id", "billing_address", "billing_email",
        "payment_method_type", "payment_label", "payment_last4",
        "payment_expiry", "wallet_address", "email_notifications",
    }
    clean = {k: v for k, v in fields.items() if k in allowed}
    if "payment_last4" in clean and clean["payment_last4"] is not None:
        clean["payment_last4"] = re.sub(r"[^0-9A-Za-z]", "", str(clean["payment_last4"]))[-4:]
    if "wallet_address" in clean and clean["wallet_address"]:
        w = str(clean["wallet_address"]).strip()
        if not re.match(r"^0x[0-9a-fA-F]{40}$", w):
            raise ValueError("Avalanche wallet address must be a valid 0x… 42-character address.")
        clean["wallet_address"] = w
    if "billing_email" in clean and clean["billing_email"]:
        clean["billing_email"] = normalize_email(str(clean["billing_email"]))

    if using_supabase():
        rpc_params = {"p_user_id": int(user_id)}
        for k, v in clean.items():
            rpc_params[f"p_{k}"] = v
        return supabase_rpc("ct_update_user_profile", rpc_params)

    init_db()
    if not clean:
        with _DB_LOCK, _connect() as conn:
            row = conn.execute("SELECT * FROM users WHERE id = ?", (int(user_id),)).fetchone()
        return _public_user(row) if row else None
    assignments = []
    values = []
    for k, v in clean.items():
        if k == "email_notifications" and v is not None:
            v = 1 if v else 0
        assignments.append(f"{k} = ?")
        values.append(v)
    values.append(int(user_id))
    with _DB_LOCK, _connect() as conn:
        conn.execute(f"UPDATE users SET {', '.join(assignments)} WHERE id = ?", values)
        row = conn.execute("SELECT * FROM users WHERE id = ?", (int(user_id),)).fetchone()
    return _public_user(row) if row else None
