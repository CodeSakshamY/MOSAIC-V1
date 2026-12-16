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

async function onboard(page: Page, username: string, displayName: string, email: string, options?: { age?: string; skill?: boolean; interest?: boolean }) {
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
  await page.getByLabel("Age band").selectOption(options?.age ?? "18_24");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Step 5 of 9")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Step 6 of 9")).toBeVisible();
  if (options?.skill) await page.getByRole("checkbox", { name: "Python" }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Step 7 of 9")).toBeVisible();
  if (options?.interest) await page.getByRole("checkbox", { name: "Robotics" }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Step 8 of 9")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Step 9 of 9")).toBeVisible();
  await page.getByLabel("Find teammates").check();
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
}


test("shared skills and interests are listed, and a phrase search is read directly", async ({ browser, page }) => {
  test.setTimeout(180_000);
  const stamp = Date.now().toString(36);
  const name = `0match ${stamp}`;
  const project = `Sensorboard ${stamp}`;
  await onboard(page, `ma${stamp}`, name, `ma.${stamp}@example.com`, { skill: true, interest: true });
  await page.goto("/forge");
  await page.getByLabel("Project name").fill(project);
  await page.getByLabel("Description").fill("A board that listens for a phrase.");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page).toHaveURL(/\/forge\/sensorboard-/);
  const other = await browser.newContext();
  const reader = await other.newPage();
  await onboard(reader, `mb${stamp}`, `Mb ${stamp}`, `mb.${stamp}@example.com`, { skill: true, interest: true });
  await reader.goto("/discover?view=people");
  await expect(reader.locator("#skill-matches-heading").locator("xpath=..")).toContainText(name);
  await expect(reader.locator("#skill-matches-heading").locator("xpath=..")).toContainText("1 shared skill");
  await expect(reader.locator("#interest-suggestions-heading").locator("xpath=..")).toContainText(name);
  await other.close();
  await page.goto(`/discover?q=${encodeURIComponent(`projects about Sensorboard ${stamp}`)}`);
  await expect(page.getByText("There is no language model.")).toBeVisible();
  await expect(page.getByRole("link", { name: project })).toBeVisible();
});

test("the project shows the author's first sentence and writing checks", async ({ page }) => {
  test.setTimeout(120_000);
  const stamp = Date.now().toString(36);
  await onboard(page, `wr${stamp}`, `Wr ${stamp}`, `wr.${stamp}@example.com`);
  await page.goto("/forge");
  await page.getByLabel("Project name").fill(`Words ${stamp}`);
  await page.getByLabel("Description").fill("The node listens. It sends a packet every minute from the bench.");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page).toHaveURL(/\/forge\/words-/);
  await expect(page.getByTestId("project-excerpt")).toHaveText("The node listens.");
  await expect(page.getByText("MOSAIC does not write a summary.")).toBeVisible();
  const writing = page.locator("#writing-help-heading").locator("xpath=..");
  await expect(writing).toContainText("Description is long enough to read.");
  await expect(writing).toContainText("No tagline yet.");
  await expect(writing).toContainText("No cover yet.");
});

test("an age range is compared with the signed-in age band", async ({ browser, page }) => {
  test.setTimeout(180_000);
  const stamp = Date.now().toString(36);
  const title = `Ages ${stamp}`;
  await onboard(page, `ag${stamp}`, `Ag ${stamp}`, `ag.${stamp}@example.com`);
  await page.goto("/opportunities");
  await page.locator("#opportunity-title").fill(title);
  await page.locator("#opportunity-organizer").fill("Lab");
  await page.locator("#opportunity-url").fill("https://example.com/ages");
  await page.locator("#opportunity-description").fill("A listing with an age range.");
  await page.locator("#opportunity-min-age").fill("18");
  await page.locator("#opportunity-max-age").fill("24");
  await page.getByRole("button", { name: "Announce", exact: true }).click();
  await page.getByRole("link", { name: title }).click();
  await expect(page.getByText("Your age band fits the ages on this listing.")).toBeVisible();
  const younger = await browser.newContext();
  const youth = await younger.newPage();
  await onboard(youth, `yh${stamp}`, `Yh ${stamp}`, `yh.${stamp}@example.com`, { age: "13_15" });
  await youth.goto(page.url());
  await expect(youth.getByText("Your age band is outside the ages on this listing.")).toBeVisible();
  await younger.close();
});

test("staff see how many open reports a post has", async ({ browser, page }) => {
  test.setTimeout(180_000);
  const stamp = Date.now().toString(36);
  const title = `Signal ${stamp}`;
  const note = `Count ${stamp}`;
  const moderator = `sg${stamp}`;
  await onboard(page, `au${stamp}`, `Au ${stamp}`, `au.${stamp}@example.com`);
  await page.goto("/discover?view=posts");
  await page.locator("#feed-post-title").fill(title);
  await page.locator("#feed-post-body").fill("A post that will be reported once.");
  await page.getByRole("button", { name: "Publish" }).click();
  await page.getByRole("link", { name: title }).click();
  await expect(page).toHaveURL(/\/posts\//);
  const url = page.url();
  const other = await browser.newContext();
  const reporter = await other.newPage();
  await onboard(reporter, moderator, `Sg ${stamp}`, `sg.${stamp}@example.com`);
  await reporter.goto(url);
  await reporter.getByText("Report", { exact: true }).click();
  await reporter.locator("select[name='reason']").selectOption("spam");
  await reporter.locator("textarea[name='note']").fill(note);
  await reporter.getByRole("button", { name: "Send report" }).click();
  await expect(reporter.getByText("Report sent.")).toBeVisible();
  execFileSync("docker", ["exec", "supabase_db_cursor_saksham", "psql", "-U", "postgres", "-d", "postgres", "-c", `insert into public.admin_roles (user_id, role) select id, 'moderator' from public.profiles where username = '${moderator}'`]);
  await reporter.goto("/moderation");
  await expect(reporter.locator(".repo-row", { hasText: note })).toContainText("Open reports: 1");
  await other.close();
});
