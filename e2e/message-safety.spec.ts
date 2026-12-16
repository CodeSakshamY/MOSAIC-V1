import { execFileSync } from "node:child_process";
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


test("a stranger's project message waits for the owner, and members-only stops the next one", async ({ browser }) => {
  test.setTimeout(180_000);
  const stamp = Date.now().toString(36);
  const ask = `Please let me in ${stamp}`;
  const again = `Second try ${stamp}`;
  const ownerContext = await browser.newContext();
  const strangerContext = await browser.newContext();
  const visitorContext = await browser.newContext();
  const owner = await ownerContext.newPage();
  const stranger = await strangerContext.newPage();
  const visitor = await visitorContext.newPage();
  await onboard(owner, `sf${stamp}`, `Sf ${stamp}`, `sf.${stamp}@example.com`);
  await onboard(stranger, `sg${stamp}`, `Sg ${stamp}`, `sg.${stamp}@example.com`);
  await owner.goto("/forge");
  await owner.getByLabel("Project name").fill(`Gate ${stamp}`);
  await owner.getByLabel("Description").fill("A project that reviews messages.");
  await owner.getByRole("button", { name: "Create project" }).click();
  await expect(owner).toHaveURL(/\/forge\/gate-/);
  const url = owner.url();
  await stranger.goto(url);
  await stranger.locator("#project-message").fill(ask);
  await stranger.getByRole("button", { name: "Send project message" }).click();
  await owner.goto(url);
  await expect(owner.getByText("Message request")).toBeVisible();
  await expect(owner.getByText(ask)).toBeVisible();
  await visitor.goto(url);
  await expect(visitor.getByText(ask)).toHaveCount(0);
  await owner.getByRole("button", { name: "Accept message" }).click();
  await visitor.goto(url);
  await expect(visitor.getByText(ask)).toBeVisible();
  await owner.locator("#message-privacy").selectOption("members");
  const saved = owner.waitForResponse((response) => response.request().method() === "POST");
  await owner.getByRole("button", { name: "Save who can message" }).click();
  await saved;
  await expect(owner.locator("#message-privacy")).toHaveValue("members");
  await stranger.locator("#project-message").fill(again);
  await stranger.getByRole("button", { name: "Send project message" }).click();
  await expect(stranger.getByText("That message was not sent.")).toBeVisible();
  await owner.goto(url);
  await expect(owner.getByText(again)).toHaveCount(0);
  await ownerContext.close();
  await strangerContext.close();
  await visitorContext.close();
});

test("mute hides a message and a block stops a new one", async ({ browser }) => {
  test.setTimeout(180_000);
  const stamp = Date.now().toString(36);
  const note = `Public note ${stamp}`;
  const ownerContext = await browser.newContext();
  const readerContext = await browser.newContext();
  const owner = await ownerContext.newPage();
  const reader = await readerContext.newPage();
  await onboard(reader, `rd${stamp}`, `Rd ${stamp}`, `rd.${stamp}@example.com`);
  await onboard(owner, `ow${stamp}`, `Ow ${stamp}`, `ow.${stamp}@example.com`);
  await owner.goto("/forge");
  await owner.getByLabel("Project name").fill(`Quiet ${stamp}`);
  await owner.getByLabel("Description").fill("A project whose messages can be muted.");
  await owner.getByRole("button", { name: "Create project" }).click();
  await expect(owner).toHaveURL(/\/forge\/quiet-/);
  const url = owner.url();
  await owner.locator("#project-message").fill(note);
  await owner.getByRole("button", { name: "Send project message" }).click();
  await reader.goto(url);
  await expect(reader.getByText(note)).toBeVisible();
  await reader.goto(`/people/ow${stamp}`);
  await reader.getByRole("button", { name: "Mute" }).click();
  await expect(reader.getByRole("button", { name: "Unmute" })).toBeVisible();
  await reader.goto(url);
  await expect(reader.getByText(note)).toHaveCount(0);
  await owner.goto(`/people/rd${stamp}`);
  await owner.getByRole("button", { name: "Block" }).click();
  await expect(owner.getByRole("button", { name: "Unblock" })).toBeVisible();
  await reader.goto(url);
  await reader.locator("#project-message").fill(`After the block ${stamp}`);
  await reader.getByRole("button", { name: "Send project message" }).click();
  await expect(reader.getByText("That message was not sent.")).toBeVisible();
  await ownerContext.close();
  await readerContext.close();
});

test("a repeated message is refused, and staff can remove a reported message", async ({ browser }) => {
  test.setTimeout(180_000);
  const stamp = Date.now().toString(36);
  const note = `Repeat ${stamp}`;
  const ownerContext = await browser.newContext();
  const reporterContext = await browser.newContext();
  const owner = await ownerContext.newPage();
  const reporter = await reporterContext.newPage();
  const reporterName = `rp${stamp}`;
  await onboard(reporter, reporterName, `Rp ${stamp}`, `rp.${stamp}@example.com`);
  await onboard(owner, `sp${stamp}`, `Sp ${stamp}`, `sp.${stamp}@example.com`);
  await owner.goto("/forge");
  await owner.getByLabel("Project name").fill(`Spam ${stamp}`);
  await owner.getByLabel("Description").fill("A project with a send limit.");
  await owner.getByRole("button", { name: "Create project" }).click();
  await expect(owner).toHaveURL(/\/forge\/spam-/);
  const url = owner.url();
  await owner.locator("#project-message").fill(note);
  await owner.getByRole("button", { name: "Send project message" }).click();
  await expect(owner.locator("#project-messages-heading").locator("xpath=following-sibling::ul[1]").getByText(note)).toHaveCount(1);
  await owner.locator("#project-message").fill(note);
  await owner.getByRole("button", { name: "Send project message" }).click();
  await expect(owner.getByText("That message was not sent.")).toBeVisible();
  await expect(owner.locator("#project-messages-heading").locator("xpath=following-sibling::ul[1]").getByText(note)).toHaveCount(1);
  await reporter.goto(url);
  await reporter.getByRole("button", { name: "Report message" }).click();
  await expect(reporter).toHaveURL(/reported=1/);
  execFileSync("docker", ["exec", "supabase_db_cursor_saksham", "psql", "-U", "postgres", "-d", "postgres", "-c", `insert into public.admin_roles (user_id, role) select id, 'moderator' from public.profiles where username = '${reporterName}'`]);
  await reporter.goto("/moderation");
  await expect(reporter.getByText(`Message: ${note}`)).toBeVisible();
  await reporter.locator("li").filter({ hasText: `Message: ${note}` }).getByRole("button", { name: "Remove" }).click();
  await reporter.goto(url);
  await expect(reporter.getByText(note)).toHaveCount(0);
  await ownerContext.close();
  await reporterContext.close();
});
