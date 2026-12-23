import { defineConfig } from "@playwright/test";

// A tiny, real Playwright suite against public DEMO sites. It exists only to produce the traceWave "Real Run"
// demo report from a genuine execution (real timings, real failures, real screenshots and trace steps).
export default defineConfig({
  testDir: "./tests",
  workers: 1,
  retries: 1,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  reporter: [
    ["list"],
    ["playwright-ctrf-json-reporter", { outputDir: "reports/playwright-report", outputFile: "results.json" }],
  ],
  use: {
    headless: true,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    video: { mode: "retain-on-failure", size: { width: 800, height: 450 } },
    viewport: { width: 800, height: 450 },
    userAgent: "traceWave-demo-run/1.0 (open-source test reporting demo; low volume)",
  },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
});
