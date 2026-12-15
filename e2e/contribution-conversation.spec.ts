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

test("a collaboration request keeps a reply between the two people", async ({ browser }) => {
  test.setTimeout(180_000);
  const stamp = Date.now().toString(36);
  const name = `Talk ${stamp}`;
  const reply = `I can start Monday ${stamp}`;
  const answer = `Tuesday works ${stamp}`;
  const ownerContext = await browser.newContext();
  const otherContext = await browser.newContext();
  const strangerContext = await browser.newContext();
  const owner = await ownerContext.newPage();
  const other = await otherContext.newPage();
  const stranger = await strangerContext.newPage();
  await onboard(owner, `tka${stamp}`, `Tka ${stamp}`, `tka.${stamp}@example.com`);
  await owner.goto("/forge");
  await owner.getByLabel("Project name").fill(name);
  await owner.getByLabel("Description").fill("A project with a request conversation.");
  await owner.getByRole("button", { name: "Create project" }).click();
  await expect(owner).toHaveURL(/\/forge\/talk-/);
  const url = owner.url();
  await onboard(other, `tkb${stamp}`, `Tkb ${stamp}`, `tkb.${stamp}@example.com`);
  await other.goto(url);
  await other.locator("#contribution-message").fill(`I can help ${stamp}`);
  await other.locator("#contribution-proposal").fill(`I would test the board ${stamp}`);
  await other.getByRole("button", { name: "Send request" }).click();
  await expect(other.getByText("Request sent.")).toBeVisible();
  await other.getByLabel("Reply").fill(reply);
  await other.getByRole("button", { name: "Send reply" }).click();
  await expect(other.getByText(reply)).toBeVisible();
  await owner.goto(url);
  await expect(owner.getByText(reply)).toBeVisible();
  await owner.getByLabel("Reply").fill(answer);
  await owner.getByRole("button", { name: "Send reply" }).click();
  await other.goto(url);
  await expect(other.getByText(answer)).toBeVisible();
  await onboard(stranger, `tkc${stamp}`, `Tkc ${stamp}`, `tkc.${stamp}@example.com`);
  await stranger.goto(url);
  await expect(stranger.getByText(reply)).toHaveCount(0);
  await expect(stranger.getByText(answer)).toHaveCount(0);
  await ownerContext.close();
  await otherContext.close();
  await strangerContext.close();
});
