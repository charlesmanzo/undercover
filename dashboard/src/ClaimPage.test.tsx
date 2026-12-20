import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { Claim, Step } from "./api";
import { ClaimPage } from "./ClaimPage";
import {
  Failure,
  approved,
  claim,
  claimRoutes,
  handlers,
  history,
  policy,
  reset,
  steps,
  stubApi,
} from "./testing";

afterEach(reset);

async function decisionText(full: Claim) {
  stubApi(claimRoutes(full));
  render(<ClaimPage claimId={full.claim_id} />);
  return (await screen.findByRole("region", { name: "Decision" })).textContent;
}

it("shows the claim in full", async () => {
  stubApi(claimRoutes(claim));
  render(<ClaimPage claimId="CLM-1001" />);

  expect((await screen.findByRole("heading", { level: 1 })).textContent).toBe(
    "CLM-1001 Flight home canceled by the airline, rebooked the next morning",
  );
  const theClaim = screen.getByRole("region", {
    name: "The claim",
  }).textContent;
  expect(theClaim).toContain("Jun 18, 2026 in Rome, Italy");
  expect(theClaim).toContain("My flight home from Rome");
  expect(theClaim).toContain("Airport hotel, one nightAccommodation$245.00");
  expect(theClaim).toContain("Total claimed$340.00");
  expect(theClaim).toContain("Meridian Air cancellation notice Carrier report");
  expect(theClaim).toContain("crew availability");
  expect(screen.getByText("Waiting", { selector: "span" })).toBeDefined();
});

it("shows the policy and the claim history", async () => {
  stubApi(claimRoutes(claim));
  render(<ClaimPage claimId="CLM-1001" />);

  const thePolicy = (await screen.findByRole("region", { name: "Policy" }))
    .textContent;
  expect(thePolicy).toContain("PlanPremium");
  expect(thePolicy).toContain("Add-onsNone");
  expect(thePolicy).toContain("Rome, Italy, Jun 10, 2026 to Jun 18, 2026");
  expect(thePolicy).toContain("Trip cost$3,100.00");
  expect(thePolicy).toContain("TravelersMaya Patel");
  const theHistory = (
    await screen.findByRole("region", { name: "Claim history" })
  ).textContent;
  expect(theHistory).toContain("a customer since Apr 11, 2023");
  expect(theHistory).toContain(
    "CLM-0412, filed Aug 19, 2024: Checked bag arrived 30 hours late in Lisbon. Approved, paid $140.00.",
  );
});

it("lists add-ons, and says when there are no earlier claims", async () => {
  stubApi({
    ...claimRoutes(claim),
    "GET /api/policies/POL-2001": {
      ...policy,
      add_ons: ["electronics_plus", "adventure_sports"],
    },
    "GET /api/customers/CUS-3001/history": { ...history, previous_claims: [] },
  });
  render(<ClaimPage claimId="CLM-1001" />);
  expect(
    await screen.findByText("Electronics plus, Adventure sports"),
  ).toBeDefined();
  expect(await screen.findByText("No earlier claims.")).toBeDefined();
});

it("says when the agent has not decided", async () => {
  expect(await decisionText(claim)).toContain(
    "The agent has not decided this claim yet.",
  );
});

it("shows the decision, its reasons and the payment", async () => {
  const text = await decisionText(approved);
  expect(text).toContain("Approve$340.00");
  expect(text).toContain(
    "A crew problem delayed the flight past the waiting period.",
  );
  expect(text).toContain("Policy section: 3. Trip Delay");
  expect(text).toContain("Paid $340.00.");
});

it("shows a payment waiting for sign-off", async () => {
  const text = await decisionText({
    ...approved,
    status: "waiting_for_sign_off",
    payout: 1250,
    paid_amount: null,
  });
  expect(text).toContain("Approve$1,250.00");
  expect(text).toContain("The payment waits for a handler's sign-off.");
});

it("shows an approval not paid yet", async () => {
  expect(await decisionText({ ...approved, paid_amount: null })).toContain(
    "Not paid yet.",
  );
});

it.each(["decline", "refer"] as const)(
  "shows that a %s pays nothing",
  async (decision) => {
    const text = await decisionText({
      ...approved,
      decision,
      payout: 0,
      paid_amount: null,
    });
    expect(text).toContain("$0.00");
    expect(text).toContain("No payment.");
  },
);

it("says when the claim cannot load", async () => {
  stubApi({
    "GET /api/claims/CLM-9999": new Failure(404, "No claim CLM-9999"),
  });
  render(<ClaimPage claimId="CLM-9999" />);
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Could not load CLM-9999. Error: No claim CLM-9999",
  );
});

it("shows that it is loading", () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise(() => undefined)),
  );
  render(<ClaimPage claimId="CLM-1001" />);
  expect(screen.getByText("Loading CLM-1001...")).toBeDefined();
});

it("follows the agent's work until it finishes, then stops", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  let current: Claim = {
    ...claim,
    status: "in_progress",
    thread_id: "thread-1",
  };
  let currentSteps: Step[] = steps.slice(0, 1);
  const fetchMock = stubApi({
    ...claimRoutes(claim),
    "GET /api/claims/CLM-1001": () => current,
    "GET /api/claims/CLM-1001/steps": () => currentSteps,
  });
  render(<ClaimPage claimId="CLM-1001" />);
  expect(
    await screen.findByText("The agent is working on this claim."),
  ).toBeDefined();
  expect(screen.queryByText("Approved, $340.00.")).toBeNull();

  currentSteps = steps;
  await act(() => vi.advanceTimersByTimeAsync(2000));
  expect(await screen.findByText("Approved, $340.00.")).toBeDefined();

  current = approved;
  await act(() => vi.advanceTimersByTimeAsync(2000));
  expect(await screen.findByText("Paid $340.00.")).toBeDefined();
  expect(screen.queryByText("The agent is working on this claim.")).toBeNull();

  const calls = () =>
    fetchMock.mock.calls.filter(([path]) => path.startsWith("/api/claims/"))
      .length;
  const before = calls();
  await act(() => vi.advanceTimersByTimeAsync(10000));
  expect(calls()).toBe(before);
});

const waitingForSignOff: Claim = {
  ...approved,
  status: "waiting_for_sign_off",
  payout: 1250,
  paid_amount: null,
  paid_at: null,
};

it("signs off a payout over the limit, which pays it", async () => {
  const fetchMock = stubApi({
    ...claimRoutes(waitingForSignOff),
    "GET /api/handlers": [
      ...handlers,
      {
        ...handlers[1],
        handler_id: "HND-09",
        name: "Sam Lee",
        can_approve_over_limit: false,
      },
    ],
    "POST /api/claims/CLM-1001/sign-off": {
      ...waitingForSignOff,
      status: "decided",
      paid_amount: 1250,
      signed_off_by: "HND-01",
    },
  });
  render(<ClaimPage claimId="CLM-1001" />);

  const button = await screen.findByRole<HTMLButtonElement>("button", {
    name: "Sign off and pay $1,250.00",
  });
  expect(button.disabled).toBe(true);
  await screen.findByRole("option", {
    name: "Dana Whitfield, Senior Claims Handler",
  });
  expect(screen.queryByRole("option", { name: /Sam Lee/ })).toBeNull();

  fireEvent.change(screen.getByLabelText("Handler"), {
    target: { value: "HND-01" },
  });
  fireEvent.click(button);

  expect(
    await screen.findByText("Paid $1,250.00 after sign-off by Dana Whitfield."),
  ).toBeDefined();
  expect(screen.queryByRole("region", { name: "Sign-off" })).toBeNull();
  const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
  expect(post?.[1]?.body).toBe(JSON.stringify({ handler_id: "HND-01" }));
});

it("says why a sign-off failed", async () => {
  stubApi({
    ...claimRoutes(waitingForSignOff),
    "POST /api/claims/CLM-1001/sign-off": new Failure(
      403,
      "Marcus Oyelaran cannot sign off this payout",
    ),
  });
  render(<ClaimPage claimId="CLM-1001" />);
  await screen.findByRole("option", {
    name: "Marcus Oyelaran, Claims Handler",
  });
  fireEvent.change(screen.getByLabelText("Handler"), {
    target: { value: "HND-02" },
  });
  fireEvent.click(screen.getByRole("button"));

  expect((await screen.findByRole("alert")).textContent).toBe(
    "Error: Marcus Oyelaran cannot sign off this payout",
  );
  expect(screen.getByRole<HTMLButtonElement>("button").disabled).toBe(false);
});
