import { useEffect, useState } from "react";

export const REFRESH_MS = 2000;

export type Status =
  "waiting" | "in_progress" | "waiting_for_sign_off" | "decided";

export type DecisionKind = "approve" | "decline" | "refer";

export interface ClaimSummary {
  claim_id: string;
  customer_name: string;
  claim_type: string;
  summary: string;
  submitted_on: string;
  amount_claimed: number;
  status: Status;
  decision: DecisionKind | null;
  payout: number | null;
  paid_amount: number | null;
}

export interface Claim extends ClaimSummary {
  policy_id: string;
  customer_id: string;
  incident_date: string;
  incident_location: string;
  story: string;
  items: { description: string; category: string; amount: number }[];
  documents: { name: string; type: string; content: string }[];
  thread_id: string | null;
  reason: string | null;
  policy_section: string | null;
  decided_at: string | null;
  paid_at: string | null;
  signed_off_by: string | null;
  signed_off_at: string | null;
}

export interface Policy {
  policy_id: string;
  plan: string;
  add_ons: string[];
  purchased_on: string;
  sold_through: string;
  trip: {
    destination: string;
    departs_on: string;
    returns_on: string;
    trip_cost: number;
  };
  travelers: string[];
  status: string;
}

export interface History {
  customer_id: string;
  name: string;
  customer_since: string;
  previous_claims: {
    claim_id: string;
    filed_on: string;
    incident_date: string;
    claim_type: string;
    summary: string;
    outcome: string;
    amount_paid: number;
  }[];
}

export interface Handler {
  handler_id: string;
  name: string;
  role: string;
  can_approve_over_limit: boolean;
}

export interface Step {
  step_id: number;
  thread_id: string;
  kind: "call" | "result" | "message";
  text: string;
  created_at: string;
}

async function read<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const body = (await response.json()) as { detail?: string };
    throw new Error(
      body.detail ?? `The backend replied ${String(response.status)}`,
    );
  }
  return (await response.json()) as T;
}

export async function getJson<T>(path: string): Promise<T> {
  return read<T>(await fetch(path));
}

export async function postJson<T>(path: string, body: object): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return read<T>(response);
}

export interface Loaded<T> {
  data: T | undefined;
  error: string | undefined;
}

export function useJson<T>(
  path: string,
  refreshMs: number | ((data: T | undefined) => number),
): Loaded<T> & { replace: (data: T) => void } {
  const [loaded, setLoaded] = useState<Loaded<T>>({
    data: undefined,
    error: undefined,
  });
  const ms = typeof refreshMs === "number" ? refreshMs : refreshMs(loaded.data);

  useEffect(() => {
    let live = true;
    const load = () => {
      getJson<T>(path).then(
        (data) => {
          if (live) setLoaded({ data, error: undefined });
        },
        (error: unknown) => {
          if (live) setLoaded((old) => ({ ...old, error: String(error) }));
        },
      );
    };
    load();
    const timer = ms > 0 ? window.setInterval(load, ms) : 0;
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [path, ms]);

  return {
    ...loaded,
    replace: (data: T) => {
      setLoaded({ data, error: undefined });
    },
  };
}
