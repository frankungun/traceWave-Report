# traceWave Reports

Single-file HTML test reports for **Playwright**: UI results, API call logs, history trends, security checks and a "Release Readiness" verdict, all in one report.

## Install

```bash
npm install git+https://github.com/frankungun/traceWave-Report.git
```

Run it from the root of your Playwright project. No other dependencies are needed.

## Set up with AI (recommended)

1. Run `npm run config:manager` (after step 2 below) or open `reports/traceWave-Reports/config-manager/index.html`.
2. Go to the **AI Setup** tab and copy a prompt.
3. Paste it into your AI coding assistant (Claude Code, Cursor, Copilot Chat) in your project root.

| Prompt | What it does |
| --- | --- |
| Full setup | Installs traceWave, adds scripts and the CTRF reporter |
| Add API logging | Writes API calls to `src/resources/api-logs.json` |
| CI + history (GitHub Actions) | Keeps run history with the Actions cache |
| CI + history (S3) | Keeps run history in an S3 bucket |
| Configure with AI | Edits `report-config.json` for you |

Or paste this minimal prompt:

> Install traceWave Reports in this Playwright project from `git+https://github.com/frankungun/traceWave-Report.git`. Add the CTRF JSON reporter so results go to `reports/playwright-report/results.json`, add the npm scripts from the traceWave README, run the tests, then run `npm run reports:all`. Do not change my tests.

## Set up manually

**1. Add scripts to `package.json`**

```json
{
  "scripts": {
    "reports:all": "node node_modules/tracewave-reports/scripts/generate-ui-report.js && node node_modules/tracewave-reports/scripts/generate-api-report.js && node node_modules/tracewave-reports/scripts/generate-unified-report.js",
    "reports:open": "open reports/unified-report/index.html",
    "config:manager": "node node_modules/tracewave-reports/scripts/open-config-manager.js"
  }
}
```

On Windows use `start` instead of `open`; on Linux use `xdg-open`.

**2. Add the CTRF reporter to `playwright.config.ts`**

```bash
npm install -D playwright-ctrf-json-reporter
```

```ts
reporter: [
  ["list"],
  ["playwright-ctrf-json-reporter", { outputDir: "reports/playwright-report", outputFile: "results.json" }]
],
use: { screenshot: "only-on-failure", video: "retain-on-failure", trace: "retain-on-failure" }
```

**3. (Optional) Log API calls** to `src/resources/api-logs.json` so the API tabs have data. See the **Get Started** tab in the Config Manager for the record shape.

**4. Generate and open**

```bash
npx playwright test
npm run reports:all
npm run reports:open
```

## Files

| Path | Purpose |
| --- | --- |
| `reports/playwright-report/results.json` | Input: test results (CTRF) |
| `src/resources/api-logs.json` | Input (optional): API calls |
| `src/resources/security-logs.json` | Input (optional): security checks |
| `reports/unified-report/index.html` | Output: combined report |
| `reports/ui-test-report/`, `reports/api-logs-report/` | Output: UI and API reports, plus `history.json` |

## Run history

History makes trends possible. Locally it is kept in `history.json` files. In CI you must persist them between runs: use the GitHub Actions cache or S3. The Config Manager's **History & CI** tab has copy-ready steps for both, and AI prompts 3 and 4 set them up.

## Configure

```bash
npm run config:manager                                  # visual editor
node node_modules/tracewave-reports/scripts/reportConfig.js set general.reportTitle "My Reports"
```

Settings live in `report-config.json` in your project root (title, logo, theme colors, history size, analysis toggles).

## Requirements

Node.js 18+ and a Playwright project.
