import { test, expect } from "../../fixtures";

test.describe("@status-pages HTTP status pages", () => {
  test("@ui the 404 status page renders (expected 404 response)", async ({ page }) => {
    const res = await page.goto("https://the-internet.herokuapp.com/status_codes/404");
    expect(res?.status()).toBe(404);
    await expect(page.getByText("This page returned a 404 status code")).toBeVisible();
  });
});
