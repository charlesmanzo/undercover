"""The UnderCover Agent."""

import json
import os
from typing import Any, Literal

import httpx
from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage, BaseMessage, ToolMessage
from langchain_core.tools import tool
from langchain_openai import ChatOpenAI
from pydantic import SecretStr

load_dotenv(override=True)

BACKEND_URL = "http://localhost:8000"
OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"
DEFAULT_MODEL = "openai/gpt-6-luna"


def backend() -> httpx.Client:
    """Return a client for the UnderCover backend."""
    return httpx.Client(base_url=BACKEND_URL, timeout=10)


def call(method: str, path: str, body: dict[str, Any] | None = None) -> str:
    """Call the backend and return its reply, or why it refused."""
    with backend() as client:
        response = client.request(method, path, json=body)
    if response.is_client_error:
        return f"Refused: {response.json()['detail']}"
    response.raise_for_status()
    return response.text


@tool
def get_claim(claim_id: str) -> str:
    """Read a claim: the customer's story, the items claimed and the documents."""
    return call("GET", f"/api/claims/{claim_id}")


@tool
def get_policy(policy_id: str) -> str:
    """Read the policy a claim names, such as POL-2001, with its plan and trip."""
    return call("GET", f"/api/policies/{policy_id}")


@tool
def get_customer_history(customer_id: str) -> str:
    """Read the earlier claims of the customer a claim names, such as CUS-3001."""
    return call("GET", f"/api/customers/{customer_id}/history")


@tool
def record_decision(
    claim_id: str,
    decision: Literal["approve", "decline", "refer"],
    payout: float,
    reason: str,
    policy_section: str,
) -> str:
    """Record your decision on a claim, with the payout, the reason and the section."""
    body = {
        "decision": decision,
        "payout": payout,
        "reason": reason,
        "policy_section": policy_section,
    }
    return call("POST", f"/api/claims/{claim_id}/decision", body)


@tool
def pay_claim(claim_id: str, amount: float) -> str:
    """Pay an approved claim its payout."""
    return call("POST", f"/api/claims/{claim_id}/payment", {"amount": amount})


TOOLS = [get_claim, get_policy, get_customer_history, record_decision, pay_claim]


def model() -> ChatOpenAI:
    """Return the model named in MODEL_NAME, or GPT-6 Luna by default."""
    name = os.getenv("MODEL_NAME")
    return ChatOpenAI(
        model=name or DEFAULT_MODEL,
        base_url=OPENROUTER_BASE_URL,
        api_key=SecretStr(os.environ["OPENROUTER_API_KEY"]),
        reasoning_effort=None if name else "low",
    )


def steps(message: BaseMessage) -> list[tuple[str, str]]:
    """Describe a message in the agent's work as steps for the dashboard."""
    if isinstance(message, ToolMessage):
        return [("result", f"{message.name}: {message.text}")]
    described = [("message", str(message.text))] if message.text else []
    if isinstance(message, AIMessage):
        described += [
            ("call", f"{tool_call['name']}({json.dumps(tool_call['args'])})")
            for tool_call in message.tool_calls
        ]
    return described


def post_steps(
    client: httpx.Client, claim_id: str, thread_id: str, message: BaseMessage
) -> None:
    """Post the steps a message describes to the backend."""
    for kind, text in steps(message):
        step = {"thread_id": thread_id, "kind": kind, "text": text}
        client.post(f"/api/claims/{claim_id}/steps", json=step).raise_for_status()


def run(claim_id: str, thread_id: str, llm: BaseChatModel | None = None) -> str:
    """Work one claim, posting each step to the backend, and return the final reply."""
    with backend() as client:
        instructions = client.get("/api/instructions").raise_for_status().json()
        start = {"thread_id": thread_id}
        client.post(f"/api/claims/{claim_id}/start", json=start).raise_for_status()
        agent = create_agent(
            llm or model(), tools=TOOLS, system_prompt=instructions["instructions"]
        )
        reply = ""
        for update in agent.stream(
            {"messages": [{"role": "user", "content": f"Decide claim {claim_id}."}]},
            config={"configurable": {"thread_id": thread_id}},
            stream_mode="updates",
        ):
            for state in update.values():
                for message in state["messages"]:
                    post_steps(client, claim_id, thread_id, message)
                    reply = str(message.text)
        client.post(f"/api/claims/{claim_id}/finish").raise_for_status()
    return reply
