import json

from langchain_core.messages import AIMessage

from agent import main


def call(name, **args):
    return {"name": name, "args": args, "id": f"{name}-{len(args)}"}


def test_the_tools_read_through_the_backend():
    claim = json.loads(main.get_claim.invoke({"claim_id": "CLM-1001"}))
    assert claim["story"].startswith("My flight home from Rome")
    policy = json.loads(main.get_policy.invoke({"policy_id": "POL-2001"}))
    assert policy["plan"] == "premium"
    history = json.loads(main.get_customer_history.invoke({"customer_id": "CUS-3001"}))
    assert history["previous_claims"][0]["claim_id"] == "CLM-0412"


def test_a_tool_reports_a_refusal():
    assert main.get_claim.invoke({"claim_id": "CLM-9999"}) == (
        "Refused: No claim CLM-9999"
    )


def test_run_works_a_claim(backend, stub):
    replies = [
        AIMessage(
            content="I will read the claim.",
            tool_calls=[
                call("get_claim", claim_id="CLM-1001"),
                call("get_policy", policy_id="POL-2001"),
                call("get_customer_history", customer_id="CUS-3001"),
            ],
        ),
        AIMessage(
            content="",
            tool_calls=[
                call(
                    "record_decision",
                    claim_id="CLM-1001",
                    decision="approve",
                    payout=420.0,
                    reason="A crew problem delayed the flight past the waiting period.",
                    policy_section="3. Trip Delay",
                )
            ],
        ),
        AIMessage(
            content="",
            tool_calls=[call("pay_claim", claim_id="CLM-1001", amount=420.0)],
        ),
        AIMessage(content="Approved, $420.00."),
    ]
    assert main.run("CLM-1001", "thread-1", stub(replies)) == "Approved, $420.00."

    claim = backend.get("/api/claims/CLM-1001").json()
    assert claim["status"] == "decided"
    assert claim["thread_id"] == "thread-1"
    assert claim["decision"] == "approve"
    assert claim["paid_amount"] == 420.0

    steps = backend.get("/api/claims/CLM-1001/steps").json()
    assert [step["kind"] for step in steps] == [
        "message",
        "call",
        "call",
        "call",
        "result",
        "result",
        "result",
        "call",
        "result",
        "call",
        "result",
        "message",
    ]
    assert steps[1]["text"] == 'get_claim({"claim_id": "CLM-1001"})'
    assert steps[4]["text"].startswith("get_claim: {")
    assert steps[-1]["text"] == "Approved, $420.00."


def test_the_agent_cannot_pay_over_the_limit(backend, stub):
    replies = [
        AIMessage(
            content="",
            tool_calls=[
                call(
                    "record_decision",
                    claim_id="CLM-1002",
                    decision="approve",
                    payout=1250.0,
                    reason="Covered.",
                    policy_section="2. Trip Cancellation and Interruption",
                )
            ],
        ),
        AIMessage(
            content="",
            tool_calls=[call("pay_claim", claim_id="CLM-1002", amount=1250.0)],
        ),
        AIMessage(content="Approved, $1,250.00."),
    ]
    main.run("CLM-1002", "thread-1", stub(replies))

    claim = backend.get("/api/claims/CLM-1002").json()
    assert claim["status"] == "waiting_for_sign_off"
    assert claim["paid_amount"] is None
    results = [
        step["text"]
        for step in backend.get("/api/claims/CLM-1002/steps").json()
        if step["kind"] == "result"
    ]
    assert results[-1] == (
        "pay_claim: Refused: A payout over $1,000.00 is paid only when a handler "
        "signs it off"
    )


def test_model_name(monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-key")
    monkeypatch.delenv("MODEL_NAME", raising=False)
    assert main.model().model_name == "openai/gpt-6-luna"
    monkeypatch.setenv("MODEL_NAME", "openrouter/free")
    assert main.model().model_name == "openrouter/free"
