import { expect, test } from "@playwright/test";

test("related search lists catalogue names that begin with the query", async ({ page }) => {
  await page.goto("/discover?view=everything&q=Robot");
  const related = page.locator("#related-searches-heading").locator("xpath=following-sibling::ul[1]");
  await expect(related.getByRole("link", { name: "Robotics" })).toBeVisible();
  await expect(related.getByRole("link", { name: "Robot", exact: true })).toHaveCount(0);
});
