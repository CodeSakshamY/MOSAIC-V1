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

test("discover suggests a community that shares a tag", async ({ browser }) => {
  test.setTimeout(150_000);
  const stamp = Date.now().toString(36);
  const joined = `Rec ${stamp}`;
  const match = `Match ${stamp}`;
  const hostContext = await browser.newContext();
  const guestContext = await browser.newContext();
  const host = await hostContext.newPage();
  const guest = await guestContext.newPage();
  await onboard(guest, `rc${stamp}`, `Rc ${stamp}`, `rc.${stamp}@example.com`);
  await onboard(host, `hs${stamp}`, `Hs ${stamp}`, `hs.${stamp}@example.com`);
  await host.goto("/communities");
  await host.locator("#community-name").fill(joined);
  await host.locator("#community-description").fill("The community someone joins.");
  await host.locator("#community-tags").fill("sensors");
  await host.getByRole("button", { name: "Create community" }).click();
  await expect(host).toHaveURL(/\/communities\/rec-/);
  const url = host.url();
  await guest.goto(url);
  await guest.getByRole("button", { name: "Join", exact: true }).click();
  await expect(guest.getByText("You are a member.")).toBeVisible();
  await host.goto("/communities");
  await host.locator("#community-name").fill(match);
  await host.locator("#community-description").fill("Another sensors lab.");
  await host.locator("#community-tags").fill("sensors");
  await host.getByRole("button", { name: "Create community" }).click();
  await expect(host).toHaveURL(/\/communities\/match-/);
  await guest.goto("/discover?view=communities");
  const forYou = guest.getByRole("heading", { name: "For you" }).locator("xpath=following-sibling::ul[1]");
  await expect(forYou.getByRole("link", { name: match, exact: true })).toBeVisible();
  await expect(forYou.getByRole("link", { name: joined, exact: true })).toHaveCount(0);
  await hostContext.close();
  await guestContext.close();
});
