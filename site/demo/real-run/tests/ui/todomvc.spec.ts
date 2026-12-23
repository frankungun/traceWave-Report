import { test, expect, log } from "../../fixtures";

// UI tests against the public Playwright TodoMVC demo. Two of them are intentionally unstable/failing,
// controlled by env vars, so the demo report has real evidence to show (see ../../run-real.js).
const BREAK = process.env.DEMO_BREAK === "1";
const FLAKY = process.env.DEMO_FLAKY === "1";

test.describe("@todomvc TodoMVC", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("https://demo.playwright.dev/todomvc/");
  });

  const add = async (page: any, text: string) => {
    log(`Fill the new-todo field with "${text}"`);
    await page.getByPlaceholder("What needs to be done?").fill(text);
    log("Press Enter to add the item");
    await page.getByPlaceholder("What needs to be done?").press("Enter");
  };

  test("@smoke @ui a todo item can be added", async ({ page }) => {
    await add(page, "Write the demo report");
    await expect(page.getByTestId("todo-title")).toHaveText(["Write the demo report"]);
  });

  test("@ui a todo item can be completed", async ({ page }) => {
    await add(page, "Review the failures");
    log("Click the Toggle Todo checkbox");
    await page.getByRole("checkbox", { name: "Toggle Todo" }).check();
    await expect(page.getByTestId("todo-item")).toHaveClass(/completed/);
  });

  test("@ui the Active and Completed filters narrow the list", async ({ page }) => {
    await add(page, "Active item");
    await add(page, "Done item");
    await page.getByTestId("todo-item").nth(1).getByRole("checkbox").check();
    log("Click the Active filter");
    await page.getByRole("link", { name: "Active" }).click();
    await expect(page.getByTestId("todo-title")).toHaveText(["Active item"]);
    log("Click the Completed filter");
    await page.getByRole("link", { name: "Completed" }).click();
    await expect(page.getByTestId("todo-title")).toHaveText(["Done item"]);
  });

  test("@ui a todo item can be deleted", async ({ page }) => {
    await add(page, "Temporary item");
    await page.getByTestId("todo-item").hover();
    log("Click the Delete button");
    await page.getByRole("button", { name: "Delete" }).click();
    await expect(page.getByTestId("todo-item")).toHaveCount(0);
  });

  test("@ui completed items can be cleared in one step", async ({ page }) => {
    await add(page, "One");
    await add(page, "Two");
    await page.getByRole("checkbox", { name: "Toggle Todo" }).first().check();
    log("Click Clear completed");
    await page.getByRole("button", { name: "Clear completed" }).click();
    await expect(page.getByTestId("todo-title")).toHaveText(["Two"]);
  });

  test("@ui todo items survive a page reload", async ({ page }) => {
    await add(page, "Persistent item");
    log("Reload the page");
    await page.reload();
    await expect(page.getByTestId("todo-title")).toHaveText(["Persistent item"]);
  });

  test("@regression @ui editing a todo item saves it on Enter", async ({ page }, info) => {
    await add(page, "Original text");
    await page.getByTestId("todo-title").dblclick();
    await page.getByRole("textbox", { name: "Edit" }).fill("Edited text");
    // Intentionally unstable (demo): the first attempt waits for a state that never appears.
    if (FLAKY && info.retry === 0) {
      await expect(page.getByText("Saved!")).toBeVisible({ timeout: 1500 });
    }
    await page.getByRole("textbox", { name: "Edit" }).press("Enter");
    await expect(page.getByTestId("todo-title")).toHaveText(["Edited text"]);
  });

  test("@regression @ui the counter uses the correct singular form", async ({ page }) => {
    await add(page, "Only item");
    // Intentionally wrong expectation (demo): the app says "1 item left", not "1 items left".
    log("Wait for the item counter to be visible");
    await expect(page.getByTestId("todo-count")).toContainText(BREAK ? "1 items left" : "1 item left");
  });

  test.fixme("@ui drag and drop reorders items (not supported by the demo app)", async () => {});
});
