import { act, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { App } from "./App";
import { claim, claimRoutes, reset, stubApi, summary } from "./testing";

afterEach(reset);

function stub() {
  stubApi({
    "GET /api/claims": [summary(claim)],
    "GET /api/instructions": { instructions: "You decide claims." },
    ...claimRoutes(claim),
  });
}

it("opens on the queue", async () => {
  stub();
  render(<App />);
  expect(await screen.findByRole("heading", { name: "Queue" })).toBeDefined();
  expect(
    screen.getByRole("link", { name: "Queue" }).getAttribute("aria-current"),
  ).toBe("page");
});

it("goes to a claim and back", async () => {
  stub();
  render(<App />);
  await screen.findByRole("heading", { name: "Queue" });

  act(() => {
    window.location.hash = "#/claims/CLM-1001";
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
  expect(
    (await screen.findByRole("heading", { level: 1 })).textContent,
  ).toContain("CLM-1001");

  act(() => {
    window.location.hash = "#/";
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
  expect(await screen.findByRole("heading", { name: "Queue" })).toBeDefined();
});

it("opens a claim from the address", async () => {
  window.location.hash = "#/claims/CLM-1001";
  stub();
  render(<App />);
  expect(
    await screen.findByText("My flight home from Rome", { exact: false }),
  ).toBeDefined();
});

it("opens the agent's instructions", async () => {
  window.location.hash = "#/instructions";
  stub();
  render(<App />);
  expect(
    await screen.findByRole("heading", { name: "Agent instructions" }),
  ).toBeDefined();
  expect(
    screen
      .getByRole("link", { name: "Agent instructions" })
      .getAttribute("aria-current"),
  ).toBe("page");
  expect(
    screen.getByRole("link", { name: "Queue" }).getAttribute("aria-current"),
  ).toBeNull();
});
