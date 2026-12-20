import { render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import type { Step } from "./api";
import { Steps } from "./Steps";
import { reset, steps, stubApi } from "./testing";

afterEach(reset);

const refused: Step = {
  ...steps[1],
  step_id: 4,
  text: "pay_claim: Refused: A payout over $1,000.00 is paid only when a handler signs it off",
};

it("shows each step of the agent's work", async () => {
  stubApi({ "GET /api/claims/CLM-1001/steps": [...steps, refused] });
  render(<Steps claimId="CLM-1001" status="decided" />);

  expect(
    await screen.findByText('get_claim({"claim_id": "CLM-1001"})'),
  ).toBeDefined();
  expect(screen.getByText("Approved, $340.00.")).toBeDefined();
  const results = screen.getAllByText("The backend replies to");
  expect(results).toHaveLength(2);
  expect(document.querySelector("pre")?.textContent).toBe(
    '{\n  "claim_id": "CLM-1001"\n}',
  );
  expect(screen.getByText("Refused", { selector: ".badge" })).toBeDefined();
  expect(
    screen.getByText(
      "Refused: A payout over $1,000.00 is paid only when a handler signs it off",
    ),
  ).toBeDefined();
  expect(screen.queryByText("The agent is working on this claim.")).toBeNull();
});

it("says when the agent is working", async () => {
  stubApi({ "GET /api/claims/CLM-1001/steps": steps.slice(0, 1) });
  render(<Steps claimId="CLM-1001" status="in_progress" />);
  expect(
    await screen.findByText("The agent is working on this claim."),
  ).toBeDefined();
});

it("says when there are no steps", async () => {
  stubApi({ "GET /api/claims/CLM-1001/steps": [] });
  render(<Steps claimId="CLM-1001" status="waiting" />);
  expect(await screen.findByText("No steps yet.")).toBeDefined();
});
