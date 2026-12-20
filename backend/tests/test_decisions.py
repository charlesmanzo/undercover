import pytest

from backend import db

CLAIM = "/api/claims/CLM-1001"


def start(client, thread_id="thread-1"):
    return client.post(f"{CLAIM}/start", json={"thread_id": thread_id})


def decide(client, decision="approve", payout=420.0):
    return client.post(
        f"{CLAIM}/decision",
        json={
            "decision": decision,
            "payout": payout,
            "reason": "The delay was covered.",
            "policy_section": "3. Trip Delay",
        },
    )


def pay(client, amount):
    return client.post(f"{CLAIM}/payment", json={"amount": amount})


def finish(client):
    return client.post(f"{CLAIM}/finish")


def sign_off(client, handler_id="HND-01"):
    return client.post(f"{CLAIM}/sign-off", json={"handler_id": handler_id})


def waiting_for_sign_off(client):
    start(client)
    decide(client, payout=1250.0)
    finish(client)


def test_start_claim(client):
    claim = start(client).json()
    assert claim["status"] == "in_progress"
    assert claim["thread_id"] == "thread-1"
    assert start(client, "thread-2").json()["thread_id"] == "thread-2"


@pytest.mark.parametrize(
    ("payout", "status"), [(420.0, "decided"), (1250.0, "waiting_for_sign_off")]
)
def test_start_refuses_a_claim_already_worked(client, payout, status):
    start(client)
    decide(client, payout=payout)
    finish(client)
    response = start(client, "thread-2")
    assert response.status_code == 409
    assert response.json()["detail"] == (
        f"Claim CLM-1001 is already {status.replace('_', ' ')}"
    )


def test_steps_belong_to_the_latest_run(client):
    start(client)
    client.post(
        f"{CLAIM}/steps", json={"thread_id": "thread-1", "kind": "call", "text": "a"}
    )
    start(client, "thread-2")
    step = client.post(
        f"{CLAIM}/steps",
        json={"thread_id": "thread-2", "kind": "result", "text": "b"},
    ).json()
    assert step["kind"] == "result"
    assert [step["text"] for step in client.get(f"{CLAIM}/steps").json()] == ["b"]


def test_a_waiting_claim_has_no_steps(client):
    assert client.get(f"{CLAIM}/steps").json() == []


def test_add_step_to_unknown_claim(client):
    response = client.post(
        "/api/claims/CLM-9999/steps",
        json={"thread_id": "t", "kind": "call", "text": "a"},
    )
    assert response.status_code == 404


@pytest.mark.parametrize("decision", ["approve", "decline", "refer"])
def test_a_decision_up_to_the_limit_is_decided_when_the_agent_finishes(
    client, decision
):
    start(client)
    payout = 420.0 if decision == "approve" else 0
    claim = decide(client, decision, payout).json()
    assert claim["status"] == "in_progress"
    assert claim["decision"] == decision
    assert claim["payout"] == payout
    assert claim["policy_section"] == "3. Trip Delay"
    assert claim["decided_at"]
    assert finish(client).json()["status"] == "decided"


def test_an_approval_of_exactly_the_limit_is_decided(client):
    start(client)
    decide(client, payout=1000.0)
    assert finish(client).json()["status"] == "decided"


def test_an_approval_over_the_limit_waits_for_sign_off(client):
    start(client)
    decide(client, payout=1000.01)
    assert finish(client).json()["status"] == "waiting_for_sign_off"


def test_the_agent_can_change_its_decision_before_it_finishes(client):
    start(client)
    decide(client, "refer", 0)
    decide(client, "approve", 420.0)
    assert finish(client).json()["decision"] == "approve"


def test_a_claim_without_a_decision_goes_back_to_the_queue(client):
    start(client)
    claim = finish(client).json()
    assert claim["status"] == "waiting"
    assert claim["thread_id"] == "thread-1"


def test_finishing_needs_a_claim_in_progress(client):
    assert finish(client).status_code == 409


def test_a_decision_needs_a_claim_in_progress(client):
    assert decide(client).status_code == 409


def test_a_paid_claim_keeps_its_decision(client):
    start(client)
    decide(client)
    pay(client, 420.0)
    response = decide(client, "decline", 0)
    assert response.status_code == 409
    assert client.get(CLAIM).json()["decision"] == "approve"


def test_a_decline_pays_nothing(client):
    start(client)
    response = decide(client, "decline", 100.0)
    assert response.status_code == 422
    assert client.get(CLAIM).json()["status"] == "in_progress"


def test_pay_an_approved_claim(client):
    start(client)
    decide(client)
    claim = pay(client, 420.0).json()
    assert claim["paid_amount"] == 420.0
    assert claim["paid_at"]
    assert finish(client).json()["status"] == "decided"


def test_payment_over_the_limit_is_blocked_until_sign_off(client):
    start(client)
    decide(client, payout=1250.0)
    response = pay(client, 1250.0)
    assert response.status_code == 403
    assert response.json()["detail"] == (
        "A payout over $1,000.00 is paid only when a handler signs it off"
    )
    finish(client)
    assert pay(client, 1250.0).status_code == 403
    claim = client.get(CLAIM).json()
    assert claim["status"] == "waiting_for_sign_off"
    assert claim["paid_amount"] is None


def test_an_over_limit_payment_is_blocked_whatever_the_decision(client):
    start(client)
    decide(client, payout=420.0)
    assert pay(client, 1250.0).status_code == 403


@pytest.mark.parametrize("decision", ["decline", "refer"])
def test_only_an_approved_claim_is_paid(client, decision):
    start(client)
    decide(client, decision, 0)
    response = pay(client, 420.0)
    assert response.status_code == 409
    assert client.get(CLAIM).json()["paid_amount"] is None


def test_the_amount_must_be_the_payout(client):
    start(client)
    decide(client)
    response = pay(client, 500.0)
    assert response.status_code == 409
    assert (
        response.json()["detail"] == "The amount must be the approved payout, $420.00"
    )


def test_a_claim_is_paid_once(client):
    start(client)
    decide(client)
    pay(client, 420.0)
    assert pay(client, 420.0).status_code == 409


def test_sign_off_pays_the_payout(client):
    waiting_for_sign_off(client)
    claim = sign_off(client).json()
    assert claim["status"] == "decided"
    assert claim["signed_off_by"] == "HND-01"
    assert claim["signed_off_at"]
    assert claim["paid_amount"] == 1250.0
    assert pay(client, 1250.0).status_code == 403


def test_sign_off_needs_a_claim_waiting_for_it(client):
    start(client)
    decide(client, payout=1250.0)
    assert sign_off(client).status_code == 409
    finish(client)
    sign_off(client)
    assert sign_off(client).status_code == 409


def test_sign_off_needs_a_known_handler(client):
    waiting_for_sign_off(client)
    assert sign_off(client, "HND-99").status_code == 404


def test_sign_off_needs_a_handler_allowed_to(client):
    with db.connect() as conn:
        conn.execute(
            "UPDATE handlers SET data = json_set(data, '$.can_approve_over_limit', "
            "json('false')) WHERE handler_id = 'HND-03'"
        )
    waiting_for_sign_off(client)
    response = sign_off(client, "HND-03")
    assert response.status_code == 403
    assert client.get(CLAIM).json()["status"] == "waiting_for_sign_off"
