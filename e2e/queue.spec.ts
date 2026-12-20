import { expect, test } from "@playwright/test";

test("the queue shows every claim and where it stands", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Queue" })).toBeVisible();
  await expect(page.locator("table.queue tbody tr")).toHaveCount(25);

  const counts = page.getByRole("region", { name: "Claims by status" });
  for (const status of [
    "Waiting",
    "In progress",
    "Waiting for sign-off",
    "Decided",
  ]) {
    await expect(counts.getByText(status, { exact: true })).toBeVisible();
  }

  const first = page.locator("table.queue tbody tr").first();
  await expect(first).toContainText("Maya Patel");
  await expect(first).toContainText("$420.00");
  await expect(first).toContainText("Waiting");
});
