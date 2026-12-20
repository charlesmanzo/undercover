import builtins
import io
import os
import runpy
from concurrent.futures import ThreadPoolExecutor

import pytest

from backend import db


def test_list_claims(client):
    claims = client.get("/api/claims").json()
    assert len(claims) == 25
    assert [claim["claim_id"] for claim in claims[:3]] == [
        "CLM-1001",
        "CLM-1002",
        "CLM-1003",
    ]
    assert {claim["status"] for claim in claims} == {"waiting"}
    assert claims[0]["customer_name"] == "Maya Patel"
    assert "story" not in claims[0]


def test_get_claim(client):
    claim = client.get("/api/claims/CLM-1001").json()
    assert claim["story"].startswith("My flight home from Rome")
    assert len(claim["items"]) == 3
    assert len(claim["documents"]) == 4
    assert claim["status"] == "waiting"
    assert claim["decision"] is None


def test_get_policy(client):
    policy = client.get("/api/policies/POL-2001").json()
    assert policy["plan"] == "premium"
    assert policy["travelers"] == ["Maya Patel"]


def test_get_customer_history(client):
    history = client.get("/api/customers/CUS-3001/history").json()
    assert history["name"] == "Maya Patel"
    assert history["previous_claims"][0]["claim_id"] == "CLM-0412"
    assert "email" not in history
    assert "address" not in history


def test_list_handlers(client):
    handlers = client.get("/api/handlers").json()
    assert [handler["name"] for handler in handlers] == [
        "Dana Whitfield",
        "Marcus Oyelaran",
        "Priya Raman",
    ]


def test_get_instructions(client):
    instructions = client.get("/api/instructions").json()["instructions"]
    assert instructions.startswith("# The UnderCover Agent")
    assert "UnderCover Travel Insurance: Policy Wording" in instructions
    assert "Claims Handling Manual" not in instructions


@pytest.mark.parametrize(
    "path",
    [
        "/api/claims/CLM-9999",
        "/api/policies/POL-9999",
        "/api/customers/CUS-9999/history",
    ],
)
def test_unknown_id(client, path):
    response = client.get(path)
    assert response.status_code == 404
    assert response.json()["detail"].endswith("9999")


def test_seeding_never_opens_the_evals(tmp_path, monkeypatch):
    opened = []
    original = io.open

    def recording_open(file, *args, **kwargs):
        opened.append(os.fspath(file))
        return original(file, *args, **kwargs)

    monkeypatch.setattr(io, "open", recording_open)
    monkeypatch.setattr(builtins, "open", recording_open)
    db.seed(tmp_path / "seeded.db")
    assert any(path.endswith("claims.json") for path in opened)
    assert not any("evals" in path for path in opened)


def test_reset(client):
    with db.connect() as conn:
        conn.execute("UPDATE claims SET status = 'decided'")
    assert client.get("/api/claims/CLM-1001").json()["status"] == "decided"
    runpy.run_module("backend.reset")
    assert client.get("/api/claims/CLM-1001").json()["status"] == "waiting"


def test_every_operation_is_documented_with_required_inputs(client):
    spec = client.get("/openapi.json").json()
    schemas = spec["components"]["schemas"]
    for operations in spec["paths"].values():
        for operation in operations.values():
            assert operation["operationId"]
            assert operation["description"]
            assert "\n" not in operation["description"]
            assert all(
                parameter["required"] for parameter in operation.get("parameters", [])
            )
            if "requestBody" in operation:
                assert operation["requestBody"]["required"]
                ref = operation["requestBody"]["content"]["application/json"]["schema"]
                schema = schemas[ref["$ref"].split("/")[-1]]
                assert set(schema["required"]) == set(schema["properties"])


def test_requests_at_once_seed_the_database_once(client):
    with ThreadPoolExecutor(8) as pool:
        responses = list(pool.map(client.get, ["/api/claims/CLM-1001"] * 8))
    assert {response.status_code for response in responses} == {200}
