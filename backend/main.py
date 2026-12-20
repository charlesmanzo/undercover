"""The UnderCover backend."""

import json
import sqlite3
from collections.abc import Iterator
from contextlib import closing
from pathlib import Path
from typing import Annotated, Any

from fastapi import Depends, FastAPI, HTTPException

from backend.db import DATA, connect

app = FastAPI(title="UnderCover")

INSTRUCTIONS = Path(__file__).parent / "instructions.md"
STATE = [
    "status",
    "thread_id",
    "decision",
    "payout",
    "reason",
    "policy_section",
    "decided_at",
    "paid_amount",
    "paid_at",
    "signed_off_by",
    "signed_off_at",
]
SUMMARY = [
    "claim_id",
    "customer_name",
    "claim_type",
    "summary",
    "submitted_on",
    "amount_claimed",
    "status",
    "decision",
    "payout",
    "paid_amount",
]
CLAIMS = """
SELECT claims.*, json_extract(customers.data, '$.name') AS customer_name
FROM claims
JOIN customers ON customers.customer_id = json_extract(claims.data, '$.customer_id')
"""


def database() -> Iterator[sqlite3.Connection]:
    """Open the database for one request."""
    with closing(connect()) as conn:
        yield conn


Database = Annotated[sqlite3.Connection, Depends(database)]


def claim_record(db: sqlite3.Connection, claim_id: str) -> dict[str, Any]:
    """Return a claim with where it stands, or 404."""
    row = db.execute(CLAIMS + "WHERE claim_id = ?", (claim_id,)).fetchone()
    if row is None:
        raise HTTPException(404, f"No claim {claim_id}")
    return to_claim(row)


def to_claim(row: sqlite3.Row) -> dict[str, Any]:
    """Combine a claim's original record with its current state."""
    return {
        **json.loads(row["data"]),
        "customer_name": row["customer_name"],
        **{key: row[key] for key in STATE},
    }


@app.get("/api/health", operation_id="health")
def health() -> dict[str, str]:
    """Check that the backend is running."""
    return {"status": "ok"}


@app.get("/api/claims", operation_id="list_claims")
def list_claims(db: Database) -> list[dict[str, Any]]:
    """List the claims queue in order, with where each claim stands."""
    rows = db.execute(CLAIMS + "ORDER BY position").fetchall()
    return [{key: to_claim(row)[key] for key in SUMMARY} for row in rows]


@app.get("/api/claims/{claim_id}", operation_id="get_claim")
def get_claim(claim_id: str, db: Database) -> dict[str, Any]:
    """Read a claim in full: the story, the items, the documents and the decision."""
    return claim_record(db, claim_id)


@app.get("/api/policies/{policy_id}", operation_id="get_policy")
def get_policy(policy_id: str, db: Database) -> dict[str, Any]:
    """Read a policy: the plan, the add-ons, the trip and the travelers."""
    row = db.execute(
        "SELECT data FROM policies WHERE policy_id = ?", (policy_id,)
    ).fetchone()
    if row is None:
        raise HTTPException(404, f"No policy {policy_id}")
    return json.loads(row["data"])


@app.get("/api/customers/{customer_id}/history", operation_id="get_customer_history")
def get_customer_history(customer_id: str, db: Database) -> dict[str, Any]:
    """Read a customer's claim history, without their contact details."""
    row = db.execute(
        "SELECT data FROM customers WHERE customer_id = ?", (customer_id,)
    ).fetchone()
    if row is None:
        raise HTTPException(404, f"No customer {customer_id}")
    customer = json.loads(row["data"])
    return {
        key: customer[key]
        for key in ["customer_id", "name", "customer_since", "previous_claims"]
    }


@app.get("/api/handlers", operation_id="list_handlers")
def list_handlers(db: Database) -> list[dict[str, Any]]:
    """List the claims handlers."""
    rows = db.execute("SELECT data FROM handlers ORDER BY handler_id").fetchall()
    return [json.loads(row["data"]) for row in rows]


@app.get("/api/instructions", operation_id="get_instructions")
def get_instructions() -> dict[str, str]:
    """Read the agent's instructions, which include the policy wording."""
    wording = (DATA / "policy_wording.md").read_text(encoding="utf-8")
    return {"instructions": INSTRUCTIONS.read_text(encoding="utf-8") + "\n" + wording}
