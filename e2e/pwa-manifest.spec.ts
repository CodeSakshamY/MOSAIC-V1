import { expect, test } from "@playwright/test";

test("the install manifest names MOSAIC and stands alone", async ({ page }) => {
  const response = await page.request.get("/manifest.webmanifest");
  expect(response.ok()).toBeTruthy();
  const body = (await response.json()) as { name: string; display: string; start_url: string };
  expect(body.name).toBe("MOSAIC");
  expect(body.display).toBe("standalone");
  expect(body.start_url).toBe("/");
  await page.goto("/");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", /manifest\.webmanifest/);
});
