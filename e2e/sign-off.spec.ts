import { expect, test } from "@playwright/test";
import { decide } from "./api";

test("a payout over $1,000 is paid only when a handler signs it off", async ({
  page,
  request,
}) => {
  const claim = await decide(request, "CLM-1011", 1250);
  const payment = await request.post(`${claim}/payment`, {
    data: { amount: 1250 },
  });
  expect(payment.status()).toBe(403);
  await request.post(`${claim}/finish`);

  await page.goto("/#/claims/CLM-1011");
  const decision = page.getByRole("region", { name: "Decision" });
  await expect(decision).toContainText(
    "The payment waits for a handler's sign-off.",
  );

  await page.getByLabel("Handler").selectOption("HND-01");
  await page
    .getByRole("button", { name: "Sign off and pay $1,250.00" })
    .click();

  await expect(decision).toContainText(
    "Paid $1,250.00 after sign-off by Dana Whitfield.",
  );
  await expect(page.getByRole("region", { name: "Sign-off" })).toBeHidden();
  const signedOff: unknown = await (await request.get(claim)).json();
  expect(signedOff).toMatchObject({ status: "decided", paid_amount: 1250 });
});
