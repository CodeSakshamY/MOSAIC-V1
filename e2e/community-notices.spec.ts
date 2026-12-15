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

test("an announcement notifies members and an invitation notifies the person named", async ({ browser }) => {
  test.setTimeout(180_000);
  const stamp = Date.now().toString(36);
  const name = `Note ${stamp}`;
  const ownerContext = await browser.newContext();
  const memberContext = await browser.newContext();
  const guestContext = await browser.newContext();
  const owner = await ownerContext.newPage();
  const member = await memberContext.newPage();
  const guest = await guestContext.newPage();
  const guestName = `iv${stamp}`;
  await onboard(member, `mb${stamp}`, `Mb ${stamp}`, `mb.${stamp}@example.com`);
  await onboard(guest, guestName, `Iv ${stamp}`, `iv.${stamp}@example.com`);
  await onboard(owner, `nt${stamp}`, `Nt ${stamp}`, `nt.${stamp}@example.com`);
  await owner.goto("/communities");
  await owner.locator("#community-name").fill(name);
  await owner.locator("#community-description").fill("Notices for the lab.");
  await owner.getByRole("button", { name: "Create community" }).click();
  await expect(owner).toHaveURL(/\/communities\/note-/);
  const url = owner.url();
  await member.goto(url);
  await member.getByRole("button", { name: "Join", exact: true }).click();
  await expect(member.getByText("You are a member.")).toBeVisible();
  await owner.locator("#announcement-title").fill(`Hall ${stamp}`);
  await owner.locator("#announcement-body").fill("Meet in the hall.");
  await owner.getByRole("button", { name: "Publish announcement" }).click();
  await member.goto("/notifications");
  await expect(member.getByRole("button", { name: `Announcement in ${name}: Hall ${stamp}` })).toBeVisible();
  await owner.locator("#invite-username").fill(guestName);
  await owner.getByRole("button", { name: "Invite", exact: true }).click();
  await guest.goto("/notifications");
  await expect(guest.getByRole("button", { name: `Invitation to ${name}` })).toBeVisible();
  await ownerContext.close();
  await memberContext.close();
  await guestContext.close();
});
