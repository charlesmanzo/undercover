import { expect, test } from "@playwright/test";

test("the agent's instructions are shown, read only", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Agent instructions" }).click();

  await expect(
    page.getByRole("heading", { name: "Agent instructions" }),
  ).toBeVisible();
  const instructions = page.locator("pre.instructions");
  await expect(instructions).toContainText("# The UnderCover Agent");
  await expect(instructions).toContainText(
    "UnderCover Travel Insurance: Policy Wording",
  );
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expect(page.getByRole("button")).toHaveCount(0);
});
