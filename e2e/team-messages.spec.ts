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

test("a team message stays with the owner and an accepted member", async ({ browser }) => {
  test.setTimeout(180_000);
  const stamp = Date.now().toString(36);
  const note = `Meet at the bench ${stamp}`;
  const memberName = `Tm ${stamp}`;
  const ownerContext = await browser.newContext();
  const memberContext = await browser.newContext();
  const strangerContext = await browser.newContext();
  const owner = await ownerContext.newPage();
  const member = await memberContext.newPage();
  const stranger = await strangerContext.newPage();
  await onboard(member, `tm${stamp}`, memberName, `tm.${stamp}@example.com`);
  await onboard(owner, `to${stamp}`, `To ${stamp}`, `to.${stamp}@example.com`);
  await owner.goto("/forge");
  await owner.getByLabel("Project name").fill(`Team ${stamp}`);
  await owner.getByLabel("Description").fill("A project with a team conversation.");
  await owner.getByRole("button", { name: "Create project" }).click();
  await expect(owner).toHaveURL(/\/forge\/team-/);
  const url = owner.url();
  await member.goto(url);
  await member.locator("#contribution-message").fill(`I can help ${stamp}`);
  await member.locator("#contribution-proposal").fill(`I would test the board ${stamp}`);
  await member.getByRole("button", { name: "Send request" }).click();
  await expect(member.getByText("Request sent.")).toBeVisible();
  await owner.goto(url);
  await owner.getByRole("button", { name: `Accept ${memberName}` }).click();
  await expect(owner.getByText(`${memberName}: Accepted`)).toBeVisible();
  await owner.locator("#team-message").fill(note);
  await owner.getByRole("button", { name: "Send team message" }).click();
  await expect(owner.locator("#team-messages-heading").locator("xpath=following-sibling::ul[1]")).toContainText(note);
  await member.goto(url);
  await expect(member.locator("#team-messages-heading").locator("xpath=following-sibling::ul[1]")).toContainText(note);
  await stranger.goto(url);
  await expect(stranger.getByText(note)).toHaveCount(0);
  await ownerContext.close();
  await memberContext.close();
  await strangerContext.close();
});
