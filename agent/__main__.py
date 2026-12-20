"""Work the claims queue: `uv run -m agent` for every waiting claim, or name claims."""

import sys
from typing import Any
from uuid import uuid4

from agent import main

DONE = {"decided", "waiting_for_sign_off"}


def report(claim: dict[str, Any]) -> str:
    """Describe where a claim stands after the agent's work."""
    claim_id = claim["claim_id"]
    if claim["decision"] is None:
        return f"{claim_id}: no decision recorded"
    status = claim["status"].replace("_", " ")
    paid = claim["paid_amount"]
    payment = f", paid ${paid:,.2f}" if paid is not None else ", not paid"
    return (
        f"{claim_id}: {claim['decision']} ${claim['payout']:,.2f} ({status}{payment})\n"
        f"  {claim['policy_section']}: {claim['reason']}"
    )


def work(claim_ids: list[str]) -> None:
    """Work the claims named, or every waiting claim in queue order."""
    with main.backend() as client:
        queue = client.get("/api/claims").raise_for_status().json()
    statuses = {claim["claim_id"]: claim["status"] for claim in queue}
    waiting = [claim_id for claim_id, status in statuses.items() if status == "waiting"]
    for claim_id in claim_ids or waiting:
        if claim_id not in statuses:
            print(f"{claim_id}: no such claim")
        elif statuses[claim_id] in DONE:
            status = statuses[claim_id].replace("_", " ")
            print(f"{claim_id}: already {status}. npm run reset starts the queue over.")
        else:
            print(f"Working {claim_id}...", flush=True)
            main.run(claim_id, str(uuid4()))
            with main.backend() as client:
                claim = client.get(f"/api/claims/{claim_id}").raise_for_status()
            print(report(claim.json()))


if __name__ == "__main__":
    work(sys.argv[1:])
