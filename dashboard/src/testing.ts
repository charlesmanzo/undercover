import { cleanup } from "@testing-library/react";
import { vi } from "vitest";
import type {
  Claim,
  ClaimSummary,
  Handler,
  History,
  Policy,
  Step,
} from "./api";

export class Failure {
  constructor(
    readonly status: number,
    readonly detail: string,
  ) {}
}

export function stubApi(routes: Record<string, unknown>) {
  const fetchMock = vi.fn((path: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${path}`;
    const route = routes[key];
    const data: unknown =
      typeof route === "function"
        ? (route as (init?: RequestInit) => unknown)(init)
        : route;
    if (data === undefined) {
      return Promise.resolve(Response.json({}, { status: 404 }));
    }
    if (data instanceof Failure) {
      return Promise.resolve(
        Response.json({ detail: data.detail }, { status: data.status }),
      );
    }
    return Promise.resolve(Response.json(data));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

export function reset() {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  window.location.hash = "";
}

export const claim: Claim = {
  claim_id: "CLM-1001",
  policy_id: "POL-2001",
  customer_id: "CUS-3001",
  customer_name: "Maya Patel",
  claim_type: "trip_delay",
  submitted_on: "2026-06-24",
  incident_date: "2026-06-18",
  incident_location: "Rome, Italy",
  summary: "Flight home canceled by the airline, rebooked the next morning",
  story: "My flight home from Rome on June 18 was canceled by Meridian Air.",
  items: [
    {
      description: "Airport hotel, one night",
      category: "accommodation",
      amount: 245,
    },
    { description: "Dinner and breakfast", category: "meals", amount: 95 },
  ],
  amount_claimed: 340,
  documents: [
    {
      name: "Meridian Air cancellation notice",
      type: "carrier_report",
      content: "Flight MA 611 was canceled because of crew availability.",
    },
  ],
  status: "waiting",
  thread_id: null,
  decision: null,
  payout: null,
  reason: null,
  policy_section: null,
  decided_at: null,
  paid_amount: null,
  paid_at: null,
  signed_off_by: null,
  signed_off_at: null,
};

export const approved: Claim = {
  ...claim,
  status: "decided",
  thread_id: "thread-1",
  decision: "approve",
  payout: 340,
  reason: "A crew problem delayed the flight past the waiting period.",
  policy_section: "3. Trip Delay",
  decided_at: "2026-12-20T10:00:00+00:00",
  paid_amount: 340,
  paid_at: "2026-12-20T10:00:05+00:00",
};

export function summary(full: Claim): ClaimSummary {
  return {
    claim_id: full.claim_id,
    customer_name: full.customer_name,
    claim_type: full.claim_type,
    summary: full.summary,
    submitted_on: full.submitted_on,
    amount_claimed: full.amount_claimed,
    status: full.status,
    decision: full.decision,
    payout: full.payout,
    paid_amount: full.paid_amount,
  };
}

export const policy: Policy = {
  policy_id: "POL-2001",
  plan: "premium",
  add_ons: [],
  purchased_on: "2026-04-22",
  sold_through: "Meridian Air checkout",
  trip: {
    destination: "Rome, Italy",
    departs_on: "2026-06-10",
    returns_on: "2026-06-18",
    trip_cost: 3100,
  },
  travelers: ["Maya Patel"],
  status: "active",
};

export const history: History = {
  customer_id: "CUS-3001",
  name: "Maya Patel",
  customer_since: "2023-04-11",
  previous_claims: [
    {
      claim_id: "CLM-0412",
      filed_on: "2024-08-19",
      incident_date: "2024-08-09",
      claim_type: "baggage_delay",
      summary: "Checked bag arrived 30 hours late in Lisbon",
      outcome: "approved",
      amount_paid: 140,
    },
  ],
};

export const handlers: Handler[] = [
  {
    handler_id: "HND-01",
    name: "Dana Whitfield",
    role: "Senior Claims Handler",
    can_approve_over_limit: true,
  },
  {
    handler_id: "HND-02",
    name: "Marcus Oyelaran",
    role: "Claims Handler",
    can_approve_over_limit: true,
  },
];

export const steps: Step[] = [
  {
    step_id: 1,
    thread_id: "thread-1",
    kind: "call",
    text: 'get_claim({"claim_id": "CLM-1001"})',
    created_at: "2026-12-20T10:00:00+00:00",
  },
  {
    step_id: 2,
    thread_id: "thread-1",
    kind: "result",
    text: 'get_claim: {"claim_id": "CLM-1001"}',
    created_at: "2026-12-20T10:00:01+00:00",
  },
  {
    step_id: 3,
    thread_id: "thread-1",
    kind: "message",
    text: "Approved, $340.00.",
    created_at: "2026-12-20T10:00:02+00:00",
  },
];

export function claimRoutes(full: Claim): Record<string, unknown> {
  return {
    [`GET /api/claims/${full.claim_id}`]: full,
    "GET /api/policies/POL-2001": policy,
    "GET /api/customers/CUS-3001/history": history,
    [`GET /api/claims/${full.claim_id}/steps`]: [],
    "GET /api/handlers": handlers,
  };
}
