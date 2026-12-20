import { expect, test } from "@playwright/test";
import { decide } from "./api";

test("a claim shows the decision, its reasons and the agent's steps", async ({
  page,
  request,
}) => {
  const claim = await decide(request, "CLM-1009", 830);
  await request.post(`${claim}/payment`, { data: { amount: 830 } });
  await request.post(`${claim}/finish`);

  await page.goto("/");
  await page.getByRole("link", { name: "CLM-1009" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Camera snatched on the Barcelona metro",
  );
  const decision = page.getByRole("region", { name: "Decision" });
  await expect(decision).toContainText("Approve");
  await expect(decision).toContainText("$830.00");
  await expect(decision).toContainText("Set up by the end-to-end tests.");
  await expect(decision).toContainText(
    "Policy section: 5. Baggage and Personal Effects",
  );
  await expect(decision).toContainText("Paid $830.00.");
  await expect(
    page.getByRole("region", { name: "The agent's work" }),
  ).toContainText('get_claim({"claim_id": "CLM-1009"})');
});
