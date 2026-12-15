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

test("a helpful mark raises the profile count by one", async ({ browser }) => {
  test.setTimeout(150_000);
  const stamp = Date.now().toString(36);
  const title = `Question ${stamp}`;
  const note = `Try a lighter lid ${stamp}`;
  const authorContext = await browser.newContext();
  const readerContext = await browser.newContext();
  const author = await authorContext.newPage();
  const reader = await readerContext.newPage();
  await onboard(author, `ask${stamp}`, `Ask ${stamp}`, `ask.${stamp}@example.com`);
  await author.goto("/discover?view=posts");
  await author.locator("#feed-post-type").selectOption("Question");
  await author.locator("#feed-post-title").fill(title);
  await author.locator("#feed-post-body").fill("How should the lid close?");
  await author.getByRole("button", { name: "Publish" }).click();
  await author.getByRole("link", { name: title }).click();
  await expect(author).toHaveURL(/\/posts\//);
  const postUrl = author.url();
  await onboard(reader, `ans${stamp}`, `Ans ${stamp}`, `ans.${stamp}@example.com`);
  await reader.goto(postUrl);
  await expect(reader.getByRole("button", { name: "Mark helpful" })).toHaveCount(0);
  await reader.getByRole("textbox", { name: "Comment" }).fill(note);
  await reader.getByRole("button", { name: "Comment", exact: true }).click();
  await expect(reader.getByText(note)).toBeVisible();
  await author.goto(postUrl);
  const marked = author.waitForResponse((response) => response.request().method() === "POST");
  await author.getByRole("button", { name: "Mark helpful" }).click();
  await marked;
  await expect(author.getByText("Helpful", { exact: true })).toBeVisible();
  await expect(author.getByRole("button", { name: "Mark helpful" })).toHaveCount(0);
  await reader.reload();
  await expect(reader.getByText("Helpful", { exact: true })).toBeVisible();
  await reader.goto(`/people/ans${stamp}`);
  const recognition = reader.locator("section", { has: reader.locator("#recognition-heading") });
  await expect(recognition).toContainText("Helpful comments: 1");
  await expect(recognition).toContainText("It is not a score.");
  await authorContext.close();
  await readerContext.close();
});
