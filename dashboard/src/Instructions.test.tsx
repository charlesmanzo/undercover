import { render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Instructions } from "./Instructions";
import { Failure, reset, stubApi } from "./testing";

afterEach(reset);

it("shows the agent's instructions, read only", async () => {
  stubApi({
    "GET /api/instructions": {
      instructions: "# The UnderCover Agent\n\nYou decide claims.",
    },
  });
  render(<Instructions />);

  expect((await screen.findByText(/You decide claims/)).textContent).toBe(
    "# The UnderCover Agent\n\nYou decide claims.",
  );
  expect(screen.getByText(/Read only/)).toBeDefined();
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
  expect(document.querySelector("[contenteditable]")).toBeNull();
});

it("says when the instructions cannot load", async () => {
  stubApi({ "GET /api/instructions": new Failure(500, "Internal error") });
  render(<Instructions />);
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Could not load the instructions. Error: Internal error",
  );
});

it("shows that it is loading", () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise(() => undefined)),
  );
  render(<Instructions />);
  expect(screen.getByText("Loading the instructions...")).toBeDefined();
});
