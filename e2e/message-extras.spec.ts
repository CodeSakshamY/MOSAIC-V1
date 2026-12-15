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

test("a message can carry a link and a photo, and search respects who can read it", async ({ browser }) => {
  test.setTimeout(150_000);
  const stamp = Date.now().toString(36);
  const note = `Searchable ${stamp}`;
  const secret = `Secret bench ${stamp}`;
  const link = "https://example.com/notes";
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  const ownerContext = await browser.newContext();
  const strangerContext = await browser.newContext();
  const owner = await ownerContext.newPage();
  const stranger = await strangerContext.newPage();
  await onboard(owner, `ms${stamp}`, `Ms ${stamp}`, `ms.${stamp}@example.com`);
  await owner.goto("/forge");
  await owner.getByLabel("Project name").fill(`File ${stamp}`);
  await owner.getByLabel("Description").fill("A project message with a link and a photo.");
  await owner.getByRole("button", { name: "Create project" }).click();
  await expect(owner).toHaveURL(/\/forge\/file-/);
  await owner.locator("#project-message").fill(note);
  await owner.locator("#project-message-link").fill(link);
  await owner.locator("#project-message-file").setInputFiles({ name: "note.png", mimeType: "image/png", buffer: png });
  await owner.getByRole("button", { name: "Send project message" }).click();
  const messages = owner.locator("#project-messages-heading").locator("xpath=following-sibling::ul[1]");
  await expect(messages.getByRole("link", { name: link })).toHaveAttribute("href", link);
  await expect(messages.locator("img")).toHaveCount(1);
  await owner.locator("#team-message").fill(secret);
  await owner.getByRole("button", { name: "Send team message" }).click();
  await owner.goto(`/messages?q=${encodeURIComponent(note)}`);
  await expect(owner.getByText(note)).toBeVisible();
  await expect(owner.getByRole("link", { name: link })).toBeVisible();
  await stranger.goto(`/messages?q=${encodeURIComponent(secret)}`);
  await expect(stranger.getByText(secret)).toHaveCount(0);
  await stranger.goto(`/messages?q=${encodeURIComponent(note)}`);
  await expect(stranger.getByText(note)).toBeVisible();
  await ownerContext.close();
  await strangerContext.close();
});
