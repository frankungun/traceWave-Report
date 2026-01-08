# Using tracewave-reports Scripts in Your Project

## Important Note

The `config` and `config:manager` scripts exist in the tracewave-reports package, but **they are NOT automatically added to your project's package.json** when you install the package.

## Two Ways to Use Scripts

### Option 1: Direct Execution (Always Works)

You can always run scripts directly from node_modules:

```bash
# Config
node node_modules/tracewave-reports/scripts/reportConfig.js

# Config Manager
node node_modules/tracewave-reports/scripts/open-config-manager.js

# UI Report
node node_modules/tracewave-reports/scripts/generate-ui-report.js

# API Report
node node_modules/tracewave-reports/scripts/generate-api-report.js
```

### Option 2: Add to Your Project's package.json (Recommended)

Add these scripts to your project's `package.json`:

```json
{
  "scripts": {
    "config": "node node_modules/tracewave-reports/scripts/reportConfig.js",
    "config:manager": "node node_modules/tracewave-reports/scripts/open-config-manager.js",
    "ui-report:generate": "node node_modules/tracewave-reports/scripts/generate-ui-report.js",
    "api-report:generate": "node node_modules/tracewave-reports/scripts/generate-api-report.js",
    "unified-report:generate": "node node_modules/tracewave-reports/scripts/generate-unified-report.js"
  }
}
```

Then you can use:
```bash
npm run config
npm run config:manager
npm run ui-report:generate
```

## After Uninstall/Install

**Important:** If you uninstall and reinstall tracewave-reports, the scripts in your project's `package.json` will **NOT be automatically removed or added**. 

- ✅ Scripts in tracewave-reports package: Always available (Option 1)
- ⚠️ Scripts in your project's package.json: You need to add them manually (Option 2)

## Recommendation

Add the scripts to your project's `package.json` once, and they will persist even after uninstall/install cycles. The package itself will always have the scripts available via direct execution (Option 1).
