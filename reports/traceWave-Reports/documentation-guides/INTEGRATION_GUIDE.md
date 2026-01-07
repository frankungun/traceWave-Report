# 🚀 traceWave Reports - Integration Guide for Other Frameworks

## Overview

This guide explains how to integrate traceWave Reports into **any test automation framework** (Cypress, WebDriverIO, TestCafe, Jest, etc.).

---

## 📦 What You Need to Copy

### 1️⃣ Core Files (REQUIRED)

```
📁 Your-New-Project/
├── scripts/
│   ├── generate-ui-report.js          ← Core UI report generator
│   ├── generate-api-report.js         ← Core API report generator
│   ├── generate-unified-report.js     ← Unified report generator
│   ├── advanced-ai-insights.js        ← AI-powered metrics (NEW!)
│   └── reportConfig.js                ← Configuration manager
│
└── reports/
    └── traceWave-Reports/
        ├── README.md
        ├── documentation-guides/      ← All documentation
        └── config-manager/            ← Config UI (optional)
```

### 2️⃣ Configuration Files

```
📁 Your-New-Project/
├── report-config.json                 ← Base configuration
├── report-config.dev.json             ← Dev environment (optional)
├── report-config.stg.json             ← Staging environment (optional)
└── report-config.prod.json            ← Production environment (optional)
```

### 3️⃣ Dependencies (package.json)

```json
{
  "dependencies": {
    "fs": "built-in",
    "path": "built-in"
  }
}
```

**No external dependencies required!** Pure Node.js.

---

## 🔧 Step-by-Step Integration

### Step 1: Copy Files

```bash
# In your new project root
mkdir -p scripts
mkdir -p reports/traceWave-Reports

# Copy scripts
cp /path/to/qa-automation/scripts/generate-*.js scripts/
cp /path/to/qa-automation/scripts/advanced-ai-insights.js scripts/
cp /path/to/qa-automation/scripts/reportConfig.js scripts/

# Copy documentation
cp -r /path/to/qa-automation/reports/traceWave-Reports/* reports/traceWave-Reports/
```

### Step 2: Create Test Results Adapter

The reports need test results in **CTRF format** (Common Test Report Format). Create an adapter for your framework:

#### 📝 Example: Cypress Adapter

```javascript
// scripts/cypress-to-ctrf.js
const fs = require('fs');
const path = require('path');

function convertCypressResults() {
    // Read Cypress JSON results
    const cypressResults = JSON.parse(
        fs.readFileSync('cypress/results/output.json', 'utf-8')
    );
    
    // Convert to CTRF format
    const ctrfResults = {
        results: {
            summary: {
                tests: cypressResults.stats.tests,
                passed: cypressResults.stats.passes,
                failed: cypressResults.stats.failures,
                pending: cypressResults.stats.pending,
                skipped: cypressResults.stats.skipped,
                start: cypressResults.stats.startedAt,
                stop: cypressResults.stats.endedAt
            },
            tests: cypressResults.tests.map(test => ({
                name: test.title,
                status: test.state === 'passed' ? 'passed' : 'failed',
                duration: test.duration,
                filePath: test.file,
                retries: test.attempts ? test.attempts.length - 1 : 0,
                message: test.err?.message || '',
                trace: test.err?.stack || ''
            }))
        }
    };
    
    // Save to expected location
    const outputDir = 'reports/playwright-report';
    if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
    }
    
    fs.writeFileSync(
        path.join(outputDir, 'results.json'),
        JSON.stringify(ctrfResults, null, 2)
    );
}

module.exports = { convertCypressResults };
```

#### 📝 Example: WebDriverIO Adapter

```javascript
// scripts/wdio-to-ctrf.js
const fs = require('fs');
const path = require('path');

function convertWdioResults() {
    // Read WDIO JSON results
    const wdioResults = JSON.parse(
        fs.readFileSync('wdio-results/results.json', 'utf-8')
    );
    
    // Convert to CTRF format
    const ctrfResults = {
        results: {
            summary: {
                tests: wdioResults.specs.reduce((sum, spec) => 
                    sum + spec.suites.reduce((s, suite) => s + suite.tests.length, 0), 0),
                passed: wdioResults.specs.reduce((sum, spec) => 
                    sum + spec.suites.reduce((s, suite) => 
                        s + suite.tests.filter(t => t.state === 'passed').length, 0), 0),
                failed: wdioResults.specs.reduce((sum, spec) => 
                    sum + spec.suites.reduce((s, suite) => 
                        s + suite.tests.filter(t => t.state === 'failed').length, 0), 0),
                start: wdioResults.start,
                stop: wdioResults.end
            },
            tests: []
        }
    };
    
    // Flatten and convert tests
    wdioResults.specs.forEach(spec => {
        spec.suites.forEach(suite => {
            suite.tests.forEach(test => {
                ctrfResults.results.tests.push({
                    name: test.title,
                    status: test.state,
                    duration: test.duration,
                    filePath: spec.file,
                    retries: test._retries || 0,
                    message: test.error?.message || '',
                    trace: test.error?.stack || ''
                });
            });
        });
    });
    
    // Save to expected location
    const outputDir = 'reports/playwright-report';
    if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
    }
    
    fs.writeFileSync(
        path.join(outputDir, 'results.json'),
        JSON.stringify(ctrfResults, null, 2)
    );
}

module.exports = { convertWdioResults };
```

### Step 3: Add npm Scripts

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

### Step 4: Configure Report Settings

Create `report-config.json`:

```json
{
  "theme": {
    "primaryColor": "#6366f1",
    "logo": "https://your-company.com/logo.png",
    "favicon": "https://your-company.com/favicon.ico",
    "title": "Your Project Test Reports"
  },
  "branding": {
    "productName": "Your Product",
    "companyName": "Your Company",
    "reportTitle": "Test Execution Report"
  },
  "history": {
    "maxUIReportHistory": 10,
    "maxAPIReportHistory": 10
  },
  "s3": {
    "enabled": false
  }
}
```

### Step 5: Integrate with Your Test Runner

#### For Cypress:

```javascript
// cypress/support/e2e.js
afterEach(() => {
    // Convert and generate reports after all tests
    cy.task('generateReports');
});

// cypress.config.js
const { convertCypressResults } = require('./scripts/cypress-to-ctrf');
const { execSync } = require('child_process');

module.exports = defineConfig({
    e2e: {
        setupNodeEvents(on, config) {
            on('task', {
                generateReports() {
                    convertCypressResults();
                    execSync('npm run reports:all', { stdio: 'inherit' });
                    return null;
                }
            });
        }
    }
});
```

#### For WebDriverIO:

```javascript
// wdio.conf.js
const { convertWdioResults } = require('./scripts/wdio-to-ctrf');
const { execSync } = require('child_process');

exports.config = {
    onComplete: function() {
        console.log('Converting results and generating reports...');
        convertWdioResults();
        execSync('npm run reports:all', { stdio: 'inherit' });
    }
};
```

#### For Jest:

```javascript
// jest.config.js
module.exports = {
    globalTeardown: './scripts/jest-teardown.js'
};

// scripts/jest-teardown.js
const { convertJestResults } = require('./jest-to-ctrf');
const { execSync } = require('child_process');

module.exports = async () => {
    console.log('Generating reports...');
    convertJestResults();
    execSync('npm run reports:all', { stdio: 'inherit' });
};
```

---

## 🔄 CTRF Format Specification

Your adapter must generate this structure:

```json
{
  "results": {
    "summary": {
      "tests": 100,
      "passed": 95,
      "failed": 5,
      "pending": 0,
      "skipped": 0,
      "start": 1699564800000,
      "stop": 1699568400000,
      "duration": 3600000
    },
    "tests": [
      {
        "name": "Test name",
        "status": "passed",
        "duration": 5000,
        "start": 1699564800000,
        "stop": 1699564805000,
        "filePath": "tests/example.spec.js",
        "retries": 0,
        "flaky": false,
        "message": "",
        "trace": "",
        "suite": "Test Suite Name",
        "tags": ["@smoke", "@critical"]
      }
    ]
  }
}
```

**Minimum Required Fields:**
- `summary.tests`, `summary.passed`, `summary.failed`
- `tests[].name`, `tests[].status`, `tests[].duration`

**Optional But Recommended:**
- `tests[].filePath` - For module grouping
- `tests[].retries` - For flaky test detection
- `tests[].suite` - For suite grouping
- `tests[].tags` - For tag-based analysis

---

## 🌐 API Monitoring Integration

If your framework makes HTTP requests, integrate API monitoring:

### Step 1: Create API Logger

```javascript
// your-framework/api-logger.js
const fs = require('fs');
const path = require('path');

class APILogger {
    constructor() {
        this.logs = [];
    }
    
    logRequest(testName, method, url, statusCode, duration, error = null) {
        this.logs.push({
            testName,
            method,
            url,
            statusCode,
            duration,
            timestamp: new Date().toISOString(),
            error: error ? error.message : null
        });
    }
    
    save() {
        const outputDir = 'src/resources';
        if (!fs.existsSync(outputDir)) {
            fs.mkdirSync(outputDir, { recursive: true });
        }
        
        fs.writeFileSync(
            path.join(outputDir, 'api-logs.json'),
            JSON.stringify(this.logs, null, 2)
        );
    }
}

module.exports = new APILogger();
```

### Step 2: Intercept Requests

**Cypress:**
```javascript
import apiLogger from './api-logger';

beforeEach(() => {
    cy.intercept('**', (req) => {
        const startTime = Date.now();
        req.continue((res) => {
            apiLogger.logRequest(
                Cypress.currentTest.title,
                req.method,
                req.url,
                res.statusCode,
                Date.now() - startTime
            );
        });
    });
});

after(() => {
    apiLogger.save();
});
```

**WebDriverIO:**
```javascript
import apiLogger from './api-logger';

beforeEach(function() {
    browser.setupInterceptor();
});

afterEach(function() {
    const requests = browser.getRequests();
    requests.forEach(req => {
        apiLogger.logRequest(
            this.test.title,
            req.method,
            req.url,
            req.response?.statusCode,
            req.response?.time
        );
    });
});

after(() => {
    apiLogger.save();
});
```

---

## 📊 History Management

The reports use history files to show trends. Two options:

### Option 1: Local History (Default)

History stored in `reports/*/history.json` - automatically managed.

### Option 2: AWS S3 History (CI/CD)

For centralized history across CI runs:

```bash
# Add to your CI pipeline
npm run api-report:upload-history
```

Or adapt the upload scripts for your cloud provider.

---

## 🎨 Customization

### Change Theme Colors

```json
{
  "theme": {
    "primaryColor": "#your-color",
    "successColor": "#10b981",
    "errorColor": "#ef4444",
    "warningColor": "#f59e0b"
  }
}
```

### Add Your Logo

```json
{
  "theme": {
    "logo": "https://your-cdn.com/logo.png",
    "favicon": "https://your-cdn.com/favicon.ico"
  }
}
```

### Customize Report Title

```json
{
  "branding": {
    "productName": "Your Product Name",
    "companyName": "Your Company",
    "reportTitle": "Automated Test Results"
  }
}
```

---

## 🚀 Quick Start Templates

### Template 1: Cypress Integration

```bash
# 1. Copy files
cp -r traceWave-reports/scripts .
cp -r traceWave-reports/reports .

# 2. Create adapter
# (Copy Cypress adapter code above to scripts/cypress-to-ctrf.js)

# 3. Add to package.json
npm pkg set scripts.reports:all="npm run ui-report:generate && npm run api-report:generate && npm run unified-report:generate"

# 4. Run tests
npm run cypress
npm run reports:all
npm run unified-report:open
```

### Template 2: WebDriverIO Integration

```bash
# 1. Copy files
cp -r traceWave-reports/scripts .
cp -r traceWave-reports/reports .

# 2. Create adapter
# (Copy WDIO adapter code above to scripts/wdio-to-ctrf.js)

# 3. Update wdio.conf.js
# (Add onComplete hook as shown above)

# 4. Run tests
npm run wdio
# Reports auto-generated via onComplete hook
```

---

## 📦 Create Portable Package

Want to distribute as npm package?

### Step 1: Package Structure

```
traceWave-reports/
├── package.json
├── README.md
├── index.js                    ← Main entry point
├── scripts/
│   ├── generate-ui-report.js
│   ├── generate-api-report.js
│   ├── generate-unified-report.js
│   ├── advanced-ai-insights.js
│   └── reportConfig.js
└── adapters/
    ├── cypress.js
    ├── wdio.js
    ├── jest.js
    └── playwright.js
```

### Step 2: Create package.json

```json
{
  "name": "@traceWave/test-reports",
  "version": "1.0.0",
  "description": "Beautiful, AI-powered test reports for any framework",
  "main": "index.js",
  "bin": {
    "traceWave-reports": "./cli.js"
  },
  "scripts": {
    "generate": "node scripts/generate-unified-report.js"
  },
  "keywords": ["testing", "reports", "ai", "analytics"],
  "author": "traceWave",
  "license": "MIT"
}
```

### Step 3: Publish

```bash
npm publish --access public
```

### Step 4: Use in Any Project

```bash
npm install @traceWave/test-reports

# In your project
const { generateReports } = require('@traceWave/test-reports');
generateReports();
```

---

## ✅ Checklist

Before integrating, ensure:

- [ ] Test results can be converted to CTRF format
- [ ] API monitoring integrated (if needed)
- [ ] npm scripts added
- [ ] Configuration file created
- [ ] Reports generate successfully
- [ ] History tracking works
- [ ] Documentation copied

---

## 🆘 Troubleshooting

### Issue: "results.json not found"

**Solution:** Check your adapter is saving to `reports/playwright-report/results.json`

### Issue: "No tests found in report"

**Solution:** Verify CTRF format has `results.tests` array

### Issue: "Advanced AI insights not showing"

**Solution:** Need at least 3 runs in history for trend analysis

### Issue: "History not persisting"

**Solution:** Ensure `reports/*/history.json` has write permissions

---

## 📞 Support

For integration help:
- Check documentation: `reports/traceWave-Reports/documentation-guides/`
- GitHub Issues: Create with label `integration`
- Example projects: See `examples/` folder (if available)

---

## 🎯 Summary

**3 Simple Steps:**
1. **Copy** → `scripts/` + `reports/traceWave-Reports/`
2. **Adapt** → Create CTRF converter for your framework
3. **Run** → `npm run reports:all`

**That's it!** You now have beautiful, AI-powered test reports in your new framework! 🚀

---

**Created**: November 10, 2025  
**Framework Compatibility**: ✅ Cypress, WebDriverIO, Jest, TestCafe, Mocha, Jasmine, Playwright, Custom  
**Version**: 1.0.0

