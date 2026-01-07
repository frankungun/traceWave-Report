# traceWave Reports - Framework-Agnostic Test Reporting

**Professional test reporting system with AI-powered insights**

traceWave Reports is a portable, ready-to-use test reporting system that works with **any test framework** (Playwright, Cypress, WebDriverIO, Jest, TestCafe, etc.). It has been running flawlessly for 5+ months in production.

## 🚀 Installation

### Option 1: GitHub Install (Current - Recommended)

Since the package is not yet published to npm registry, install directly from GitHub:

```bash
npm install git+https://github.com/frankungun/traceWave-Report.git
```

After installation, the package will automatically set up directories and configuration.

### Option 2: npm Install (When Published)

```bash
npm install tracewave-reports
```

### Option 3: Manual Copy

Copy the entire contents to your test automation project root.

## 📦 Quick Start

### 1. Install

```bash
# Install from GitHub (current method)
npm install git+https://github.com/frankungun/traceWave-Report.git

# Or when published to npm:
# npm install tracewave-reports
```

### 2. Add Scripts to package.json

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

**Note:** On Mac/Linux, replace `start` with `open` (Mac) or `xdg-open` (Linux).

### 3. Configure Your Test Framework

#### For Playwright:
- Ensure your Playwright config outputs results to: `reports/playwright-report/results.json`
- Use CTRF format reporter (already included in Playwright)

#### For Other Frameworks:
- Convert your test results to CTRF format (JSON)
- Place results in: `reports/playwright-report/results.json`
- See `node_modules/tracewave-reports/reports/traceWave-Reports/documentation-guides/INTEGRATION_GUIDE.md` for details

### 4. Generate Your First Report

```bash
# After running your tests
npm run reports:all
npm run reports:open
```

## 📋 Requirements

### Input Files Expected:

1. **UI Test Results** (CTRF format):
   - Location: `reports/playwright-report/results.json`
   - Format: CTRF (Common Test Results Format) JSON

2. **API Logs** (Optional):
   - Location: `src/resources/api-logs.json`
   - Format: Array of API call objects

3. **Custom Test Data** (Optional):
   - Location: `reports/custom-test-data/*.json`
   - Format: JSON files with test metadata

### Output Directories Created:

- `reports/ui-test-report/` - UI test report
- `reports/api-logs-report/` - API test report  
- `reports/unified-report/` - Combined report
- `reports/ui-test-report/history.json` - History tracking
- `reports/api-logs-report/history.json` - API history

## ⚙️ Configuration

### Quick Configuration

```bash
# View current config
npm run config

# Set report title
node node_modules/tracewave-reports/scripts/reportConfig.js set general.reportTitle "My Test Reports"

# Set history retention
node node_modules/tracewave-reports/scripts/reportConfig.js set history.maxUIReportHistory 15

# Open visual config manager
npm run config:manager
```

### Configuration File

Edit `report-config.json` directly or use the CLI/visual manager.

## 📚 Documentation

Full documentation is available in:
- `node_modules/tracewave-reports/reports/traceWave-Reports/README.md` - Main documentation
- `node_modules/tracewave-reports/reports/traceWave-Reports/documentation-guides/INTEGRATION_GUIDE.md` - Framework integration
- `node_modules/tracewave-reports/reports/traceWave-Reports/documentation-guides/QUICK_MIGRATION_CHECKLIST.md` - Quick setup
- `node_modules/tracewave-reports/reports/traceWave-Reports/documentation-guides/CONFIGURATION_SYSTEM_README.md` - Configuration guide

## 🎯 Features

- ✅ **Framework-Agnostic** - Works with any test framework
- ✅ **Self-Contained Reports** - Single HTML files, no dependencies
- ✅ **AI-Powered Insights** - Advanced failure analysis
- ✅ **History Tracking** - Trend analysis over time
- ✅ **Unified Reports** - Combine UI + API tests
- ✅ **Local Mode** - Lightweight for development
- ✅ **Customizable** - Branding, colors, retention policies
- ✅ **No Dependencies** - Pure Node.js, no npm packages needed

## 🔧 Troubleshooting

### Reports not generating?

1. Check that test results exist:
   ```bash
   # For Playwright
   ls reports/playwright-report/results.json
   ```

2. Verify file paths in scripts match your project structure

3. Check console output for specific error messages

### Path issues?

All scripts use relative paths from project root. Ensure you run scripts from project root:
```bash
cd /path/to/your/project
node node_modules/tracewave-reports/scripts/generate-ui-report.js
```

### Framework-specific issues?

See `node_modules/tracewave-reports/reports/traceWave-Reports/documentation-guides/INTEGRATION_GUIDE.md` for framework-specific setup.

## 📝 Notes

- All file paths are relative to project root
- Scripts use `process.cwd()` to determine project root
- Reports are self-contained HTML files (can be shared via email/Slack)
- History files are JSON and can be version controlled
- Configuration is stored in `report-config.json` (can be committed)

## 🆘 Support

For issues or questions:
- Check documentation in `node_modules/tracewave-reports/reports/traceWave-Reports/`
- Review integration guide for framework-specific help
- Ensure all required input files exist

## 📄 License

MIT License

---

**Ready to use!** Install with `npm install git+https://github.com/frankungun/traceWave-Report.git` and start generating beautiful test reports! 🚀
