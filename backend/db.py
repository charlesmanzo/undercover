"""The UnderCover database: SQLite, seeded from the business data in data/."""

import json
import os
import sqlite3
import threading
from pathlib import Path
from typing import Any

ROOT = Path(__file__).parent.parent
DATA = ROOT / "data"
DEFAULT_PATH = ROOT / "backend" / "undercover.db"
SEEDING = threading.Lock()

SCHEMA = """
CREATE TABLE claims (
    claim_id TEXT PRIMARY KEY,
    position INTEGER NOT NULL,
    data TEXT NOT NULL,
    status TEXT NOT NULL,
    thread_id TEXT,
    decision TEXT,
    payout REAL,
    reason TEXT,
    policy_section TEXT,
    decided_at TEXT,
    paid_amount REAL,
    paid_at TEXT,
    signed_off_by TEXT,
    signed_off_at TEXT
);
CREATE TABLE policies (policy_id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE customers (customer_id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE handlers (handler_id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE steps (
    step_id INTEGER PRIMARY KEY AUTOINCREMENT,
    claim_id TEXT NOT NULL,
    thread_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    text TEXT NOT NULL,
    created_at TEXT NOT NULL
);
"""


def load(name: str) -> Any:
    """Read one of the JSON files in data/."""
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def database_path() -> Path:
    """Return the database file, from UNDERCOVER_DB or the default."""
    return Path(os.environ.get("UNDERCOVER_DB", DEFAULT_PATH))


def seed(path: Path) -> None:
    """Create the database at path afresh from data/, never from data/evals/."""
    path.unlink(missing_ok=True)
    with sqlite3.connect(path) as conn:
        conn.executescript(SCHEMA)
        conn.executemany(
            "INSERT INTO claims (claim_id, position, data, status) VALUES (?, ?, ?, ?)",
            [
                (claim["claim_id"], position, json.dumps(claim), "waiting")
                for position, claim in enumerate(load("claims.json"))
            ],
        )
        for table, key, records in [
            ("policies", "policy_id", load("policies.json")),
            ("customers", "customer_id", load("customers.json")),
            ("handlers", "handler_id", load("handlers.json")),
        ]:
            conn.executemany(
                f"INSERT INTO {table} ({key}, data) VALUES (?, ?)",  # noqa: S608
                [(record[key], json.dumps(record)) for record in records],
            )
    conn.close()


def connect() -> sqlite3.Connection:
    """Open the database, seeding it first if it does not exist yet."""
    path = database_path()
    with SEEDING:
        if not path.exists():
            seed(path)
    conn = sqlite3.connect(path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn
