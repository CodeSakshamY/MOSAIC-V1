import { expect, type Page, test } from "@playwright/test";

async function confirmationLink(email: string) {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const list = (await fetch("http://127.0.0.1:54324/api/v1/messages").then((response) =>
      response.json(),
    )) as { messages?: { ID: string; To: { Address: string }[] }[] };
    const hit = list.messages?.find((message) =>
      message.To.some((person) => person.Address === email),
    );
    if (hit) {
      const detail = (await fetch(`http://127.0.0.1:54324/api/v1/message/${hit.ID}`).then(
        (response) => response.json(),
      )) as { HTML?: string; Text?: string };
      const raw = `${detail.HTML ?? ""}\n${detail.Text ?? ""}`.replaceAll("&amp;", "&");
      const link = [...raw.matchAll(/https?:\/\/[^\s"'<>]+/g)]
        .map((match) => match[0])
        .find((item) => item.includes("/auth/v1/verify") || item.includes("/auth/callback"));
      if (link) return link;
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error("The confirmation email did not arrive.");
}

async function onboard(page: Page, username: string, displayName: string, email: string) {
  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("Local-test-1!");
  await page.getByLabel("Confirm password").fill("Local-test-1!");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.goto(await confirmationLink(email));
  await expect(page.getByText("Step 1 of 9")).toBeVisible();
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Display name").fill(displayName);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Step 2 of 9")).toBeVisible();
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(page.getByText("Step 3 of 9")).toBeVisible();
  await page.getByLabel("City").fill("Bengaluru");
  await page.getByLabel("State").fill("Karnataka");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Step 4 of 9")).toBeVisible();
  await page.getByLabel("Age band").selectOption("18_24");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Step 5 of 9")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Step 6 of 9")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Step 7 of 9")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Step 8 of 9")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Step 9 of 9")).toBeVisible();
  await page.getByLabel("Find teammates").check();
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
}

test("a saved deadline within seven days leaves one reminder", async ({ page }) => {
  test.setTimeout(150_000);
  const stamp = Date.now().toString(36);
  const far = `Far ${stamp}`;
  const past = `Past ${stamp}`;
  const near = `Near ${stamp}`;
  const soon = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  await onboard(page, `rem${stamp}`, `Rem ${stamp}`, `rem.${stamp}@example.com`);

  async function saveListing(title: string, deadline: string) {
    await page.goto("/opportunities");
    await page.locator("#opportunity-title").fill(title);
    await page.locator("#opportunity-organizer").fill("City science office");
    await page.locator("#opportunity-url").fill("https://example.com/remind");
    await page.locator("#opportunity-deadline").fill(deadline);
    await page.locator("#opportunity-description").fill("Apply through the official page.");
    await page.getByRole("button", { name: "Announce", exact: true }).click();
    await page.getByRole("link", { name: title }).click();
    const saved = page.waitForResponse((response) => response.request().method() === "POST");
    await page.getByRole("button", { name: "Save opportunity" }).click();
    await saved;
    await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
  }

  await saveListing(far, "2027-12-01");
  await saveListing(past, "2020-01-02");
  await page.goto("/notifications");
  await expect(page.getByText(`Deadline 2027-12-01 for ${far}`, { exact: true })).toHaveCount(0);
  await expect(page.getByText(`Deadline 2020-01-02 for ${past}`, { exact: true })).toHaveCount(0);
  await saveListing(near, soon);
  await page.goto("/notifications");
  const message = `Deadline ${soon} for ${near}`;
  await expect(page.getByText(message, { exact: true })).toHaveCount(1);
  await page.reload();
  await expect(page.getByText(message, { exact: true })).toHaveCount(1);
});
