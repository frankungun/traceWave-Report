# Setup After GitHub Push

## Step 1: Test the Updated Package from GitHub

Test in your project to verify the `prepare` script works:

```bash
# Navigate to your project
cd /path/to/gworks-automation_hubs

# Remove old version
npm uninstall tracewave-reports

# Install from GitHub (with the new prepare script)
npm install git+https://github.com/frankungun/traceWave-Report.git
```

**Expected Output:**
You should see:
```
📦 traceWave Reports - Post-install setup...
   ✅ Created: reports/ui-test-report
   ✅ Created: reports/api-logs-report
   ...
✅ traceWave Reports setup complete!
```

## Step 2: Verify Installation

Check that directories were created:

```bash
# Check if directories exist
ls reports/ui-test-report
ls reports/api-logs-report
ls reports/unified-report

# Check if config was created
cat report-config.json
```

## Step 3: Test the Scripts

```bash
# Test config command
npm run config

# If config:manager doesn't exist in your project's package.json, add it:
# Or run directly:
node node_modules/tracewave-reports/scripts/reportConfig.js
```

## Step 4: Update Your Project's package.json (Optional)

If you want to use the scripts from tracewave-reports in your project, you can add them to your `package.json`:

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

## Step 5: Publish to npm (Optional - When Ready)

When you're ready to publish to npm:

```bash
# Navigate to traceWave-Report directory
cd /path/to/traceWave-Report

# Login to npm
npm login

# Check if package name is available
npm view tracewave-reports

# Publish
npm publish --access public
```

After publishing, update your project's `package.json`:

```json
{
  "dependencies": {
    "tracewave-reports": "^1.0.0"
  }
}
```

Then install:
```bash
npm install
```

## Troubleshooting

### Postinstall script doesn't run
- Make sure you're using npm 5.0.0 or higher
- Check that `prepare` script exists in package.json
- Try: `npm install --verbose` to see detailed logs

### Scripts not found
- Make sure package is installed: `npm list tracewave-reports`
- Check node_modules path: `ls node_modules/tracewave-reports/scripts/`

### Config file not created
- Run postinstall manually: `node node_modules/tracewave-reports/scripts/postinstall.js`

---

**Next Steps:**
1. ✅ Test GitHub installation
2. ✅ Verify postinstall works
3. ⏳ Publish to npm (when ready)
4. ⏳ Update projects to use npm version
