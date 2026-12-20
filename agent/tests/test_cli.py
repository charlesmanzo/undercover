import runpy
import sys

import pytest

from agent import __main__ as cli
from agent import main


@pytest.fixture
def worked(monkeypatch, backend):
    """Replace the agent with one that approves each claim for $100.00 and pays it."""
    claim_ids = []

    def run(claim_id, thread_id):
        claim_ids.append(claim_id)
        backend.post(f"/api/claims/{claim_id}/start", json={"thread_id": thread_id})
        backend.post(
            f"/api/claims/{claim_id}/decision",
            json={
                "decision": "approve",
                "payout": 100.0,
                "reason": "Covered.",
                "policy_section": "3. Trip Delay",
            },
        )
        backend.post(f"/api/claims/{claim_id}/payment", json={"amount": 100.0})
        backend.post(f"/api/claims/{claim_id}/finish")

    monkeypatch.setattr(main, "run", run)
    return claim_ids


def test_the_queue_works_every_waiting_claim_in_order(worked, capsys):
    cli.work(["CLM-1002"])
    worked.clear()
    cli.work([])
    assert worked == [f"CLM-{n}" for n in range(1001, 1026) if n != 1002]
    assert (
        "CLM-1025: approve $100.00 (decided, paid $100.00)" in capsys.readouterr().out
    )


def test_one_claim(worked, capsys):
    cli.work(["CLM-1003"])
    assert worked == ["CLM-1003"]
    assert capsys.readouterr().out == (
        "Working CLM-1003...\n"
        "CLM-1003: approve $100.00 (decided, paid $100.00)\n"
        "  3. Trip Delay: Covered.\n"
    )


def test_a_claim_already_worked_is_left_alone(worked, capsys):
    cli.work(["CLM-1003"])
    worked.clear()
    cli.work(["CLM-1003", "CLM-9999"])
    assert worked == []
    assert capsys.readouterr().out.endswith(
        "CLM-1003: already decided. npm run reset starts the queue over.\n"
        "CLM-9999: no such claim\n"
    )


def test_a_run_without_a_decision(monkeypatch, capsys):
    monkeypatch.setattr(main, "run", lambda claim_id, thread_id: "")
    cli.work(["CLM-1004"])
    assert capsys.readouterr().out.endswith("CLM-1004: no decision recorded\n")


def test_report_of_a_payout_waiting_for_sign_off():
    claim = {
        "claim_id": "CLM-1002",
        "decision": "approve",
        "payout": 1250.0,
        "status": "waiting_for_sign_off",
        "paid_amount": None,
        "policy_section": "5. Baggage and Personal Effects",
        "reason": "Covered.",
    }
    assert cli.report(claim).startswith(
        "CLM-1002: approve $1,250.00 (waiting for sign off, not paid)"
    )


def test_the_command_line(worked, monkeypatch):
    monkeypatch.setattr(sys, "argv", ["agent", "CLM-1005"])
    monkeypatch.delitem(sys.modules, "agent.__main__")
    runpy.run_module("agent", run_name="__main__")
    assert worked == ["CLM-1005"]
