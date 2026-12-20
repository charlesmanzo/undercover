import { expect, it } from "vitest";
import { date, dateTime, label, money } from "./format";

it("formats money in US dollars", () => {
  expect(money(1250)).toBe("$1,250.00");
  expect(money(0)).toBe("$0.00");
});

it("formats a date without shifting it by time zone", () => {
  expect(date("2026-06-24")).toBe("Jun 24, 2026");
});

it("formats a moment", () => {
  expect(dateTime("2026-12-20T10:00:00+00:00")).toContain("2026");
});

it("labels a code", () => {
  expect(label("waiting_for_sign_off")).toBe("Waiting for sign off");
  expect(label("premium")).toBe("Premium");
});
