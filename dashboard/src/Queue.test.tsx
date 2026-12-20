import { act, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { Claim } from "./api";
import { Queue } from "./Queue";
import { Failure, approved, claim, reset, stubApi, summary } from "./testing";

afterEach(reset);

const signOff: Claim = {
  ...approved,
  claim_id: "CLM-1002",
  status: "waiting_for_sign_off",
  payout: 1250,
  paid_amount: null,
};
const declined: Claim = {
  ...approved,
  claim_id: "CLM-1003",
  decision: "decline",
  payout: 0,
  paid_amount: null,
};

it("shows each claim and the counts by status", async () => {
  stubApi({
    "GET /api/claims": [claim, signOff, declined].map(summary),
  });
  render(<Queue />);

  const counts = await screen.findByRole("region", {
    name: "Claims by status",
  });
  expect(counts.textContent).toBe(
    "1Waiting0In progress1Waiting for sign-off1Decided",
  );

  const rows = screen.getAllByRole("row");
  expect(rows).toHaveLength(4);
  expect(
    within(rows[1])
      .getByRole("link", { name: "CLM-1001" })
      .getAttribute("href"),
  ).toBe("#/claims/CLM-1001");
  expect(rows[1].textContent).toContain("Maya Patel");
  expect(rows[1].textContent).toContain("Trip delay");
  expect(rows[1].textContent).toContain("Jun 24, 2026");
  expect(rows[1].textContent).toContain("$340.00");
  expect(rows[2].textContent).toContain("Approve $1,250.00");
  expect(rows[3].textContent).toContain("Decline");
  expect(rows[3].textContent).not.toContain("$0.00");
});

it("refreshes the queue every two seconds", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  let current = summary(claim);
  stubApi({ "GET /api/claims": () => [current] });
  render(<Queue />);
  expect(
    await screen.findByText("Waiting", { selector: "td span" }),
  ).toBeDefined();

  current = { ...current, status: "in_progress" };
  await act(() => vi.advanceTimersByTimeAsync(2000));
  expect(
    await screen.findByText("In progress", { selector: "td span" }),
  ).toBeDefined();
});

it("says when the queue cannot load", async () => {
  stubApi({ "GET /api/claims": new Failure(500, "Internal error") });
  render(<Queue />);
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Could not load the queue. Error: Internal error",
  );
});

it("says when the backend is down", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockRejectedValue(new TypeError("Failed to fetch")),
  );
  render(<Queue />);
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Failed to fetch",
  );
});

it("shows that it is loading", () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise(() => undefined)),
  );
  render(<Queue />);
  expect(screen.getByText("Loading the queue...")).toBeDefined();
});
