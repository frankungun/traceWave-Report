# ✅ traceWave Reports - Quick Migration Checklist

## 🎯 30-Minute Integration

Follow this checklist to integrate traceWave Reports into your existing test framework.

---

## 📦 Phase 1: Copy Files (5 minutes)

```bash
# Your source (current Playwright project)
SOURCE_DIR="/path/to/qa-automation"

# Your target (new framework project)
TARGET_DIR="/path/to/your-project"
```

### Copy Commands:

```bash
# 1. Copy scripts folder
cp -r $SOURCE_DIR/scripts $TARGET_DIR/

# 2. Copy documentation
mkdir -p $TARGET_DIR/reports
cp -r $SOURCE_DIR/reports/traceWave-Reports $TARGET_DIR/reports/

# 3. Copy config (optional)
cp $SOURCE_DIR/report-config*.json $TARGET_DIR/
```

### What You've Copied:

- ✅ `scripts/generate-ui-report.js` (200KB)
- ✅ `scripts/generate-api-report.js` (150KB)
- ✅ `scripts/generate-unified-report.js` (100KB)
- ✅ `scripts/advanced-ai-insights.js` (50KB) **← NEW AI Features!**
- ✅ `scripts/reportConfig.js` (30KB)
- ✅ `reports/traceWave-Reports/` (All docs)

---

## 🔧 Phase 2: Create Adapter (15 minutes)

### Choose Your Framework:

<details>
<summary><strong>Cypress</strong></summary>

Create `scripts/cypress-adapter.js`:

```javascript
const fs = require('fs');
const path = require('path');

// Read Cypress mochawesome results
const cypressJson = JSON.parse(fs.readFileSync('cypress/results/mochawesome.json', 'utf-8'));

// Convert to CTRF format
const ctrf = {
    results: {
        summary: {
            tests: cypressJson.stats.tests,
            passed: cypressJson.stats.passes,
            failed: cypressJson.stats.failures,
            pending: cypressJson.stats.pending,
            skipped: cypressJson.stats.skipped,
            start: new Date(cypressJson.stats.start).getTime(),
            stop: new Date(cypressJson.stats.end).getTime(),
            duration: cypressJson.stats.duration
        },
        tests: cypressJson.results.flatMap(result => 
            result.suites.flatMap(suite =>
                suite.tests.map(test => ({
                    name: test.title,
                    status: test.pass ? 'passed' : 'failed',
                    duration: test.duration,
                    filePath: result.file,
                    suite: suite.title,
                    retries: test.currentRetry || 0,
                    message: test.err?.message || '',
                    trace: test.err?.stack || ''
                }))
            )
        )
    }
};

// Save to expected location
fs.mkdirSync('reports/playwright-report', { recursive: true });
fs.writeFileSync('reports/playwright-report/results.json', JSON.stringify(ctrf, null, 2));
console.log('✅ Converted Cypress results to CTRF format');
```

**Add to `package.json`:**
```json
{
  "scripts": {
    "test:cypress": "cypress run",
    "posttest:cypress": "node scripts/cypress-adapter.js && npm run reports:all"
  }
}
```

</details>

<details>
<summary><strong>WebDriverIO</strong></summary>

Create `scripts/wdio-adapter.js`:

```javascript
const fs = require('fs');
const path = require('path');

// Read WDIO results
const wdioJson = JSON.parse(fs.readFileSync('.wdio-results/wdio-results.json', 'utf-8'));

// Convert to CTRF format
const ctrf = {
    results: {
        summary: {
            tests: wdioJson.capabilities[0].specs.reduce((sum, spec) => sum + spec.suites.reduce((s, suite) => s + suite.tests.length, 0), 0),
            passed: wdioJson.capabilities[0].specs.reduce((sum, spec) => sum + spec.suites.reduce((s, suite) => s + suite.tests.filter(t => t.state === 'passed').length, 0), 0),
            failed: wdioJson.capabilities[0].specs.reduce((sum, spec) => sum + spec.suites.reduce((s, suite) => s + suite.tests.filter(t => t.state === 'failed').length, 0), 0),
            start: new Date(wdioJson.start).getTime(),
            stop: new Date(wdioJson.end).getTime(),
            duration: new Date(wdioJson.end).getTime() - new Date(wdioJson.start).getTime()
        },
        tests: []
    }
};

// Extract tests
wdioJson.capabilities[0].specs.forEach(spec => {
    spec.suites.forEach(suite => {
        suite.tests.forEach(test => {
            ctrf.results.tests.push({
                name: test.title,
                status: test.state,
                duration: test.duration,
                filePath: spec.file,
                suite: suite.title,
                retries: test._retries || 0,
                message: test.error?.message || '',
                trace: test.error?.stack || ''
            });
        });
    });
});

// Save
fs.mkdirSync('reports/playwright-report', { recursive: true });
fs.writeFileSync('reports/playwright-report/results.json', JSON.stringify(ctrf, null, 2));
console.log('✅ Converted WDIO results to CTRF format');
```

**Add to `wdio.conf.js`:**
```javascript
exports.config = {
    onComplete: function() {
        require('./scripts/wdio-adapter');
        require('child_process').execSync('npm run reports:all', { stdio: 'inherit' });
    }
};
```

</details>

<details>
<summary><strong>Jest</strong></summary>

Create `scripts/jest-adapter.js`:

```javascript
const fs = require('fs');
const path = require('path');

// Read Jest results
const jestJson = JSON.parse(fs.readFileSync('jest-results.json', 'utf-8'));

// Convert to CTRF format
const ctrf = {
    results: {
        summary: {
            tests: jestJson.numTotalTests,
            passed: jestJson.numPassedTests,
            failed: jestJson.numFailedTests,
            pending: jestJson.numPendingTests,
            skipped: 0,
            start: jestJson.startTime,
            stop: jestJson.startTime + (jestJson.testResults.reduce((sum, r) => sum + (r.endTime - r.startTime), 0)),
            duration: jestJson.testResults.reduce((sum, r) => sum + (r.endTime - r.startTime), 0)
        },
        tests: jestJson.testResults.flatMap(result =>
            result.testResults.map(test => ({
                name: test.fullName,
                status: test.status === 'passed' ? 'passed' : 'failed',
                duration: test.duration,
                filePath: result.name,
                suite: result.testResults[0]?.ancestorTitles?.join(' > ') || '',
                retries: 0,
                message: test.failureMessages?.join('\n') || '',
                trace: test.failureMessages?.join('\n') || ''
            }))
        )
    }
};

// Save
fs.mkdirSync('reports/playwright-report', { recursive: true });
fs.writeFileSync('reports/playwright-report/results.json', JSON.stringify(ctrf, null, 2));
console.log('✅ Converted Jest results to CTRF format');
```

**Add to `package.json`:**
```json
{
  "scripts": {
    "test": "jest --json --outputFile=jest-results.json",
    "posttest": "node scripts/jest-adapter.js && npm run reports:all"
  }
}
```

</details>

---

## ⚙️ Phase 3: Configure (5 minutes)

### 1. Add npm Scripts

Add to your `package.json`:

```json
{
  "scripts": {
    "ui-report:generate": "node scripts/generate-ui-report.js",
    "ui-report:open": "open reports/ui-test-report/index.html",
    "api-report:generate": "node scripts/generate-api-report.js",
    "api-report:open": "open reports/api-logs-report/index.html",
    "unified-report:generate": "node scripts/generate-unified-report.js",
    "unified-report:open": "open reports/unified-report/index.html",
    "reports:all": "npm run ui-report:generate && npm run api-report:generate && npm run unified-report:generate"
  }
}
```

### 2. Create Config File

Create `report-config.json`:

```json
{
  "theme": {
    "primaryColor": "#6366f1",
    "logo": "",
    "favicon": "",
    "title": "Test Reports"
  },
  "branding": {
    "productName": "Your Product",
    "companyName": "Your Company",
    "reportTitle": "Test Execution Report"
  },
  "history": {
    "maxUIReportHistory": 10,
    "maxAPIReportHistory": 10
  }
}
```

---

## 🧪 Phase 4: Test (5 minutes)

### Run Your Tests:

```bash
# 1. Run your framework's tests
npm test  # or cypress run, wdio, etc.

# 2. Generate reports
npm run reports:all

# 3. Open unified report
npm run unified-report:open
```

### ✅ Verification Checklist:

- [ ] Tests run successfully
- [ ] `reports/playwright-report/results.json` created
- [ ] UI report generated (`reports/ui-test-report/index.html`)
- [ ] Report opens in browser
- [ ] Test count matches your actual tests
- [ ] Pass/fail stats correct
- [ ] **NEW:** AI Insights visible in Analysis section

---

## 🎨 Phase 5: Customize (Optional)

### Add Your Branding:

```json
{
  "theme": {
    "primaryColor": "#your-brand-color",
    "logo": "https://your-cdn.com/logo.png",
    "favicon": "https://your-cdn.com/favicon.ico"
  },
  "branding": {
    "productName": "Your Product Name",
    "companyName": "Your Company Name"
  }
}
```

### Configure History Retention:

```json
{
  "history": {
    "maxUIReportHistory": 20,  // Keep last 20 runs
    "maxAPIReportHistory": 15
  }
}
```

---

## 📊 What You Get

After integration, you'll have:

### ✅ **Professional HTML Reports**
- Beautiful, responsive UI
- Dark/light mode
- Interactive charts
- Exportable to Excel/CSV

### ✅ **10 AI-Powered Insights** (NEW!)
1. 🔄 Retry Effectiveness Analysis
2. 🔥 Chronic Failure Detection (5+ runs)
3. ⏰ Recovery Time Analysis
4. ⚡ Test Instability Scoring
5. 🐌 Duration Anomaly Detection (2σ)
6. ⏰ Time-of-Day Performance Patterns
7. 📅 Weekend vs Weekday Analysis
8. 🎯 Failure Clustering
9. 📊 Success Rate Volatility
10. 🔮 Predictive Failure Risk

### ✅ **History Tracking**
- Trend analysis (last 10 runs)
- Performance comparison
- Regression detection

### ✅ **Unified Report**
- UI + API combined
- Self-contained HTML (works offline)
- Shareable via Slack/email

---

## 🚨 Troubleshooting

### Problem: "results.json not found"

**Check:**
```bash
ls -la reports/playwright-report/results.json
```

**Fix:** Ensure your adapter saves to this exact path.

### Problem: "No tests showing in report"

**Check:**
```bash
cat reports/playwright-report/results.json | grep "tests"
```

**Fix:** Verify CTRF format has `results.tests` array.

### Problem: "Advanced AI insights not appearing"

**Reason:** Need at least 3 runs for trend analysis

**Fix:** Run tests 3 times, then AI insights will appear.

---

## 📝 Quick Reference

### File Locations:

| File | Purpose |
|------|---------|
| `scripts/generate-ui-report.js` | UI report generator |
| `scripts/generate-api-report.js` | API report generator |
| `scripts/generate-unified-report.js` | Unified report |
| `scripts/advanced-ai-insights.js` | AI metrics |
| `reports/playwright-report/results.json` | Test results (CTRF) |
| `reports/ui-test-report/index.html` | Generated UI report |
| `reports/unified-report/index.html` | Generated unified report |
| `reports/ui-test-report/history.json` | History data |
| `report-config.json` | Configuration |

### Commands:

```bash
npm run reports:all          # Generate all reports
npm run ui-report:open       # Open UI report
npm run unified-report:open  # Open unified report
npm run api-report:generate  # Generate API report only
```

---

## 🎯 Success Criteria

You're done when:

- ✅ Tests run in your framework
- ✅ Reports generate successfully
- ✅ Report opens in browser showing your tests
- ✅ Stats match your test results
- ✅ Can run multiple times and see history
- ✅ AI Insights appear after 3+ runs

---

## 📚 Next Steps

1. **Read Full Integration Guide**: `INTEGRATION_GUIDE.md`
2. **Explore AI Insights**: `documentation-guides/ADVANCED_AI_INSIGHTS.md`
3. **Configure Advanced Features**: `documentation-guides/REPORT_CONFIG_GUIDE.md`
4. **Add API Monitoring**: See INTEGRATION_GUIDE.md
5. **Set up CI/CD**: Add to your pipeline

---

## 💡 Pro Tips

1. **Run 3+ times** to see AI trend analysis
2. **Add tags to tests** for better grouping
3. **Enable API monitoring** for full insights
4. **Customize branding** for professional look
5. **Share unified report** - it's self-contained!

---

**Estimated Time**: ⏱️ 30 minutes total  
**Difficulty**: 🟢 Easy  
**Prerequisites**: ✅ Node.js, npm, test framework installed

Ready? Start with **Phase 1** above! 🚀

