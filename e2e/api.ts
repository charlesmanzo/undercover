import type { APIRequestContext } from "@playwright/test";

export async function decide(
  request: APIRequestContext,
  claimId: string,
  payout: number,
) {
  const claim = `/api/claims/${claimId}`;
  await request.post(`${claim}/start`, { data: { thread_id: "e2e" } });
  await request.post(`${claim}/steps`, {
    data: {
      thread_id: "e2e",
      kind: "call",
      text: `get_claim({"claim_id": "${claimId}"})`,
    },
  });
  await request.post(`${claim}/decision`, {
    data: {
      decision: "approve",
      payout,
      reason: "Set up by the end-to-end tests.",
      policy_section: "5. Baggage and Personal Effects",
    },
  });
  return claim;
}
