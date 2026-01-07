# Installation Guide - traceWave Reports

## Installation Methods

### Method 1: GitHub Install (Current - Recommended)

Since the package is not yet published to npm registry, install directly from GitHub:

```bash
npm install git+https://github.com/frankungun/traceWave-Report.git
```

After installation, the package automatically:
- Creates necessary directories
- Initializes default configuration
- Sets up all required files

### Method 2: npm Install (When Published)

```bash
npm install tracewave-reports
```

### Method 3: Manual Copy

Copy the following directories and files to your test automation project root:

```
📁 Copy these:
├── scripts/                          → Your-Project/scripts/
│   ├── generate-ui-report.js
│   ├── generate-api-report.js
│   ├── generate-unified-report.js
│   ├── generate-ui-report-local.js
│   ├── advanced-ai-insights.js
│   ├── reportConfig.js
│   ├── check-history.js
│   ├── open-config-manager.js
│   └── utils/
│       └── emojiNormalizer.js
│
├── reports/
│   └── traceWave-Reports/                → Your-Project/reports/traceWave-Reports/
│       ├── documentation-guides/
│       ├── config-manager/
│       └── *.md files
│
└── report-config.json                 → Your-Project/report-config.json
```

## Step-by-Step Setup

### Step 1: Install Package

```bash
# Install from GitHub (current method)
npm install git+https://github.com/frankungun/traceWave-Report.git

# Or when published to npm:
# npm install tracewave-reports
```

### Step 2: Update package.json

Add these scripts to your `package.json`:

```json
{
  "scripts": {
    "ui-report:generate": "node node_modules/tracewave-reports/scripts/generate-ui-report.js",
    "ui-report:open": "start reports/ui-test-report/index.html",
    "ui-report:local": "node node_modules/tracewave-reports/scripts/generate-ui-report-local.js",
    "ui-report:local:open": "start reports/ui-test-report/index-local.html",
    "api-report:generate": "node node_modules/tracewave-reports/scripts/generate-api-report.js",
    "api-report:open": "start reports/api-logs-report/index.html",
    "api-report:history": "node node_modules/tracewave-reports/scripts/check-history.js",
    "unified-report:generate": "node node_modules/tracewave-reports/scripts/generate-unified-report.js",
    "unified-report:open": "start reports/unified-report/index.html",
    "reports:all": "npm run ui-report:generate && npm run api-report:generate && npm run unified-report:generate",
    "reports:open": "start reports/unified-report/index.html",
    "report:local": "npm run ui-report:local && npm run ui-report:local:open",
    "test:local": "playwright test && npm run ui-report:local && npm run ui-report:local:open",
    "config": "node node_modules/tracewave-reports/scripts/reportConfig.js",
    "config:manager": "node node_modules/tracewave-reports/scripts/open-config-manager.js"
  }
}
```

**Platform-specific open commands:**
- Windows: `start` (as shown above)
- Mac: Replace `start` with `open`
- Linux: Replace `start` with `xdg-open`

### Step 3: Configure Test Framework Output

#### For Playwright:

Ensure your `playwright.config.ts/js` outputs CTRF format:

```typescript
import { defineConfig } from '@playwright/test';

export default defineConfig({
  reporter: [
    ['playwright-ctrf-json-reporter', { outputFile: 'reports/playwright-report/results.json' }],
    // ... other reporters
  ],
  // ... rest of config
});
```

#### For Other Frameworks:

1. Convert test results to CTRF format
2. Save to: `reports/playwright-report/results.json`
3. See `node_modules/tracewave-reports/reports/traceWave-Reports/documentation-guides/INTEGRATION_GUIDE.md` for details

### Step 4: Configure API Logs (Optional)

If you want API test reports, create `src/resources/api-logs.json`:

```json
[
  {
    "testName": "Test Name",
    "successfulApis": [
      {
        "method": "GET",
        "url": "https://api.example.com/endpoint",
        "status": 200,
        "duration": 150
      }
    ],
    "failedApis": []
  }
]
```

### Step 5: Customize Configuration (Optional)

```bash
# View current config
npm run config

# Change report title
node node_modules/tracewave-reports/scripts/reportConfig.js set general.reportTitle "My Custom Reports"

# Open visual config manager
npm run config:manager
```

### Step 6: Generate First Report

```bash
# Run your tests first
npm run test

# Generate all reports
npm run reports:all

# Open unified report
npm run reports:open
```

## Verification Checklist

- [ ] Package installed: `npm install git+https://github.com/frankungun/traceWave-Report.git`
- [ ] npm scripts added to package.json
- [ ] Test framework outputs to `reports/playwright-report/results.json`
- [ ] Can run `npm run config` without errors
- [ ] Can generate report: `npm run ui-report:generate`
- [ ] Report opens in browser: `npm run ui-report:open`

## Common Issues

### "Cannot find module" errors

- Ensure you're running scripts from project root
- Check that package is installed: `npm list tracewave-reports`
- Verify file paths match your project structure

### "Results file not found"

- Run your tests first to generate results
- Check that results file exists at: `reports/playwright-report/results.json`
- Verify your test framework is configured to output CTRF format

### Reports don't open

- Check platform-specific open command (start/open/xdg-open)
- Try opening manually: `reports/unified-report/index.html`
- Verify report was generated successfully

## Next Steps

1. Read `node_modules/tracewave-reports/reports/traceWave-Reports/README.md` for full documentation
2. Check `node_modules/tracewave-reports/reports/traceWave-Reports/documentation-guides/` for advanced features
3. Customize `report-config.json` for your needs
4. Set up CI/CD integration (reports can be archived as artifacts)

## Support

- Documentation: `node_modules/tracewave-reports/reports/traceWave-Reports/`
- Integration Guide: `node_modules/tracewave-reports/reports/traceWave-Reports/documentation-guides/INTEGRATION_GUIDE.md`
- Configuration: `node_modules/tracewave-reports/reports/traceWave-Reports/documentation-guides/CONFIGURATION_SYSTEM_README.md`

---

**Installation complete!** You're ready to generate beautiful test reports! 🎉
