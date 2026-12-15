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

test("a community page holds a post, a question, a project, and an event", async ({ page }) => {
  test.setTimeout(150_000);
  const stamp = Date.now().toString(36);
  const community = `Hub ${stamp}`;
  const project = `Hub project ${stamp}`;
  const event = `Hub meetup ${stamp}`;
  const post = `Hello ${stamp}`;
  const question = `When ${stamp}`;
  const note = `See you there ${stamp}`;
  await onboard(page, `hub${stamp}`, `Hub ${stamp}`, `hub.${stamp}@example.com`);
  await page.goto("/forge");
  await page.getByLabel("Project name").fill(project);
  await page.getByLabel("Description").fill("A project for the community.");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page).toHaveURL(/\/forge\/hub-project-/);
  await page.goto("/opportunities");
  await page.locator("#event-title").fill(event);
  await page.locator("#event-start").fill("2027-09-01");
  await page.locator("#event-url").fill("https://example.com/hub");
  await page.locator("#event-description").fill("A community meetup.");
  await page.getByRole("button", { name: "Announce event" }).click();
  await page.goto("/communities");
  await page.locator("#community-name").fill(community);
  await page.locator("#community-description").fill("A hub for the lab.");
  await page.getByRole("button", { name: "Create community" }).click();
  await expect(page).toHaveURL(/\/communities\/hub-/);
  await page.locator("#community-post-title").fill(post);
  await page.locator("#community-post-body").fill("The first community post.");
  await page.getByRole("button", { name: "Publish in the community" }).click();
  await expect(page.locator("#community-feed-heading").locator("xpath=..")).toContainText(post);
  await page.locator("#community-post-kind").selectOption("help");
  await page.locator("#community-post-title").fill(question);
  await page.locator("#community-post-body").fill("When should we meet?");
  await page.getByRole("button", { name: "Publish in the community" }).click();
  await expect(page.locator("#community-questions-heading").locator("xpath=..")).toContainText(question);
  await page.locator("#community-comment").fill(note);
  await page.getByRole("button", { name: "Add to discussion" }).click();
  await expect(page.locator("#community-discussion-heading").locator("xpath=..")).toContainText(note);
  await page.locator("#community-project").selectOption({ label: project });
  await page.getByRole("button", { name: "Link project" }).click();
  await expect(page.locator("#community-projects-heading").locator("xpath=..")).toContainText(project);
  await page.locator("#community-event").selectOption({ label: event });
  await page.getByRole("button", { name: "Link event" }).click();
  await expect(page.locator("#community-events-heading").locator("xpath=..")).toContainText(event);
});
