"""The UnderCover backend."""

import json
import sqlite3
from collections.abc import Iterator
from contextlib import closing
from datetime import UTC, datetime
from pathlib import Path
from typing import Annotated, Any, Literal

from fastapi import Depends, FastAPI, HTTPException
from pydantic import BaseModel, Field

from backend.db import DATA, connect, load

app = FastAPI(title="UnderCover")

INSTRUCTIONS = Path(__file__).parent / "instructions.md"
APPROVAL_LIMIT: float = load("company.json")["payout_approval_limit"]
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


class Start(BaseModel):
    thread_id: str


class Step(BaseModel):
    thread_id: str
    kind: Literal["call", "result", "message"]
    text: str


class Decision(BaseModel):
    decision: Literal["approve", "decline", "refer"]
    payout: float = Field(ge=0)
    reason: str
    policy_section: str


class Payment(BaseModel):
    amount: float = Field(gt=0)


class SignOff(BaseModel):
    handler_id: str


def money(amount: float) -> str:
    """Format an amount in US dollars, such as $1,250.00."""
    return f"${amount:,.2f}"


def now() -> str:
    """Return the time now, in UTC."""
    return datetime.now(UTC).isoformat(timespec="seconds")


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


def find(db: sqlite3.Connection, query: str, key: str, missing: str) -> Any:
    """Return the record the query finds by key, or 404."""
    row = db.execute(query, (key,)).fetchone()
    if row is None:
        raise HTTPException(404, missing)
    return json.loads(row["data"])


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
    query = "SELECT data FROM policies WHERE policy_id = ?"
    return find(db, query, policy_id, f"No policy {policy_id}")


@app.get("/api/customers/{customer_id}/history", operation_id="get_customer_history")
def get_customer_history(customer_id: str, db: Database) -> dict[str, Any]:
    """Read a customer's claim history, without their contact details."""
    query = "SELECT data FROM customers WHERE customer_id = ?"
    customer = find(db, query, customer_id, f"No customer {customer_id}")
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


@app.post("/api/claims/{claim_id}/start", operation_id="start_claim")
def start_claim(claim_id: str, start: Start, db: Database) -> dict[str, Any]:
    """Start the agent's work on a claim that is waiting or in progress."""
    claim = claim_record(db, claim_id)
    if claim["status"] not in {"waiting", "in_progress"}:
        status = claim["status"].replace("_", " ")
        raise HTTPException(409, f"Claim {claim_id} is already {status}")
    with db:
        db.execute(
            "UPDATE claims SET status = 'in_progress', thread_id = ? "
            "WHERE claim_id = ?",
            (start.thread_id, claim_id),
        )
    return claim_record(db, claim_id)


@app.post("/api/claims/{claim_id}/steps", operation_id="add_step")
def add_step(claim_id: str, step: Step, db: Database) -> dict[str, Any]:
    """Record one step of the agent's work on a claim."""
    claim_record(db, claim_id)
    created_at = now()
    with db:
        cursor = db.execute(
            "INSERT INTO steps (claim_id, thread_id, kind, text, created_at) "
            "VALUES (?, ?, ?, ?, ?)",
            (claim_id, step.thread_id, step.kind, step.text, created_at),
        )
    return {"step_id": cursor.lastrowid, **step.model_dump(), "created_at": created_at}


@app.get("/api/claims/{claim_id}/steps", operation_id="list_steps")
def list_steps(claim_id: str, db: Database) -> list[dict[str, Any]]:
    """List the steps of the agent's latest work on a claim, in order."""
    claim = claim_record(db, claim_id)
    rows = db.execute(
        "SELECT step_id, thread_id, kind, text, created_at FROM steps "
        "WHERE claim_id = ? AND thread_id = ? ORDER BY step_id",
        (claim_id, claim["thread_id"]),
    ).fetchall()
    return [dict(row) for row in rows]


@app.post("/api/claims/{claim_id}/decision", operation_id="record_decision")
def record_decision(claim_id: str, decision: Decision, db: Database) -> dict[str, Any]:
    """Record the decision on a claim in progress, with its payout and reasons."""
    claim = claim_record(db, claim_id)
    if claim["status"] != "in_progress":
        raise HTTPException(409, f"Claim {claim_id} is not in progress")
    if claim["paid_amount"] is not None:
        raise HTTPException(409, f"Claim {claim_id} is already paid")
    if decision.decision != "approve" and decision.payout != 0:
        raise HTTPException(422, "A decline or a refer has a payout of $0.00")
    with db:
        db.execute(
            "UPDATE claims SET decision = ?, payout = ?, reason = ?, "
            "policy_section = ?, decided_at = ? WHERE claim_id = ?",
            (
                decision.decision,
                decision.payout,
                decision.reason,
                decision.policy_section,
                now(),
                claim_id,
            ),
        )
    return claim_record(db, claim_id)


@app.post("/api/claims/{claim_id}/finish", operation_id="finish_claim")
def finish_claim(claim_id: str, db: Database) -> dict[str, Any]:
    """End the agent's work on a claim, which goes back to the queue if undecided."""
    claim = claim_record(db, claim_id)
    if claim["status"] != "in_progress":
        raise HTTPException(409, f"Claim {claim_id} is not in progress")
    if claim["decision"] is None:
        status = "waiting"
    elif claim["payout"] > APPROVAL_LIMIT:
        status = "waiting_for_sign_off"
    else:
        status = "decided"
    with db:
        db.execute(
            "UPDATE claims SET status = ? WHERE claim_id = ?", (status, claim_id)
        )
    return claim_record(db, claim_id)


@app.post("/api/claims/{claim_id}/payment", operation_id="pay_claim")
def pay_claim(claim_id: str, payment: Payment, db: Database) -> dict[str, Any]:
    """Pay an approved claim its payout, which over the limit needs a sign-off."""
    claim = claim_record(db, claim_id)
    if payment.amount > APPROVAL_LIMIT:
        raise HTTPException(
            403,
            f"A payout over {money(APPROVAL_LIMIT)} is paid only when a handler "
            "signs it off",
        )
    if claim["decision"] != "approve":
        raise HTTPException(409, f"Claim {claim_id} is not approved")
    if claim["paid_amount"] is not None:
        raise HTTPException(409, f"Claim {claim_id} is already paid")
    if round(payment.amount, 2) != round(claim["payout"], 2):
        raise HTTPException(
            409, f"The amount must be the approved payout, {money(claim['payout'])}"
        )
    with db:
        db.execute(
            "UPDATE claims SET paid_amount = ?, paid_at = ? WHERE claim_id = ?",
            (payment.amount, now(), claim_id),
        )
    return claim_record(db, claim_id)


@app.post("/api/claims/{claim_id}/sign-off", operation_id="sign_off")
def sign_off(claim_id: str, sign_off: SignOff, db: Database) -> dict[str, Any]:
    """Sign off a payout over the approval limit, which pays it."""
    claim = claim_record(db, claim_id)
    if claim["status"] != "waiting_for_sign_off":
        raise HTTPException(409, f"Claim {claim_id} is not waiting for sign-off")
    query = "SELECT data FROM handlers WHERE handler_id = ?"
    handler_id = sign_off.handler_id
    handler = find(db, query, handler_id, f"No handler {handler_id}")
    if not handler["can_approve_over_limit"]:
        raise HTTPException(403, f"{handler['name']} cannot sign off this payout")
    signed_at = now()
    with db:
        db.execute(
            "UPDATE claims SET status = 'decided', signed_off_by = ?, "
            "signed_off_at = ?, paid_amount = payout, paid_at = ? WHERE claim_id = ?",
            (handler_id, signed_at, signed_at, claim_id),
        )
    return claim_record(db, claim_id)
