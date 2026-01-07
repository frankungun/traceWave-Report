# 📊 traceWave Unified Test Report

## 🎯 Overview

traceWave Unified Test Report combines **UI Tests** and **API Tests** in a single modern, user-friendly interface. It incorporates the best features from Allure and Playwright reporting systems.

## ✨ Features

### 🎨 UI Test Report
Modern and comprehensive UI test reporting system with:

| Feature | Description |
|---------|-------------|
| **📊 Test Transparency** | Detailed display of test steps and execution flow |
| **🔍 Error Analysis** | Trace, screenshot, and console log support |
| **📸 Screenshot Support** | Automatic screenshots on test failures |
| **🎥 Video Recording** | Video capture of test execution |
| **🌐 Network Inspection** | API request/response details |
| **⚡ Parallel Test Support** | Proper reporting of concurrent test results |
| **🔄 CI/CD Integration** | Automatic pipeline result publishing |
| **🏷️ Test Categorization** | Grouping by tags, modules, and severity |
| **📦 Module-Based Reporting** | Test results organized by hub/module |
| **🌍 Multi-Browser Support** | Chromium, Firefox, WebKit support |
| **📈 Trend Analysis** | Historical comparison and trending |
| **🔄 Retry Tracking** | Visualization of test retry patterns |

### 🔌 API Test Report
All existing traceWave API Logs Report features:

- **📊 API Statistics** - Total, Success, Failed, Slow APIs
- **🔍 Endpoint Analysis** - Detailed API-based reporting
- **⏱️ Performance Monitoring** - Duration and performance metrics
- **📚 History Tracking** - 5-day trend analysis
- **🎯 Filtering** - Powerful search and filter capabilities
- **🔄 Duration Formatting** - Smart format (<1000ms → ms, ≥1000ms → s)

## 📂 Report Structure

```
reports/
├── unified-report/          # 🎯 Main Report (UI + API)
│   └── index.html
├── ui-test-report/          # 🎨 UI Test Report
│   ├── index.html
│   └── history.json
├── api-logs-report/         # 🔌 API Test Report
│   ├── index.html
│   └── history.json
├── playwright-report/       # 📁 Playwright Raw Report
│   └── results.json
└── allure-report/          # 📁 Allure Raw Report
```

## 🚀 Usage

### 1️⃣ Generate All Reports

```bash
npm run reports:all
```

This command sequentially:
1. Generates API Test Report
2. Generates UI Test Report
3. Generates Unified Report

### 2️⃣ Open Unified Report

```bash
npm run reports:open
```

Or manually:

```bash
start reports/unified-report/index.html
```

### 3️⃣ Generate Individual Reports

#### API Report
```bash
npm run api-report:generate    # Generate report
npm run api-report:open        # Open report
npm run api-report:history     # Check history
```

#### UI Report
```bash
npm run ui-report:generate     # Generate report
npm run ui-report:open         # Open report
```

#### Unified Report
```bash
npm run unified-report:generate  # Generate unified report
npm run unified-report:open      # Open unified report
```

## 🎨 UI Report Features

### 📊 Overview Tab
- Test statistics summary
- Pass rate indicator
- Module and browser distribution
- Average duration metrics

### 📦 Modules Tab
- Hub/module-based grouping
- Per module metrics:
  - Total test count
  - Passed/Failed distribution
  - Total duration
  - Pass rate indicator

### 🧪 All Tests Tab
- Complete test listing
- Filtering capabilities:
  - Test name
  - Module
  - Status (passed/failed)
  - Browser
- Tag-based viewing

### ❌ Failed Tests Tab (when failures exist)
- Failed test listing
- Attachment information:
  - 📹 Trace
  - 📸 Screenshot
- Detailed error information

### 🏷️ Tags Tab
- Tag-based grouping
- Per tag metrics:
  - Test count
  - Pass/Fail distribution
  - Pass rate

### 📚 History Tab (with Trend Charts)
- **Pass Rate Trend** - Historical pass rate visualization
- **Execution Time Trend** - Duration changes over time
- **Failures Trend** - Failed test count trending
- **Retries Trend** - Test retry pattern analysis
- Last 10 test runs history
- Trend indicators
- Date-based comparison

## 🔄 CI/CD Integration

### GitHub Actions / GitLab CI

```yaml
- name: Generate Test Reports
  run: |
    npm run reports:all
    
- name: Upload Unified Report
  uses: actions/upload-artifact@v3
  with:
    name: unified-test-report
    path: reports/unified-report/
```

### Jenkins

```groovy
stage('Generate Reports') {
    steps {
        sh 'npm run reports:all'
        publishHTML([
            reportDir: 'reports/unified-report',
            reportFiles: 'index.html',
            reportName: 'traceWave Test Report'
        ])
    }
}
```

## 📈 Report Flow

```mermaid
graph LR
    A[Test Execution] --> B[Playwright Results]
    A --> C[API Monitor Logs]
    B --> D[generate-ui-report.js]
    C --> E[generate-api-report.js]
    D --> F[UI Report]
    E --> G[API Report]
    F --> H[generate-unified-report.js]
    G --> H
    H --> I[Unified Report]
```

## 🎯 Best Practices

### 1. Test Tagging
Add meaningful tags to your tests:

```typescript
test('My test @smoke @financehub', async ({ page }) => {
  // Test code
});
```

### 2. Automatic Report Generation
Add to your CI/CD pipeline:

```bash
# Auto-generate report after tests
npm test && npm run reports:all
```

### 3. Report Archiving
Save unified report as artifact:
- For history tracking
- For team sharing
- For post-mortem analysis

### 4. Regular Cleanup
Clean old reports:

```bash
# Delete reports older than 30 days
find reports/ -name "*.html" -mtime +30 -delete
```

## 🔧 Configuration

### UI Report History Limit
In `scripts/generate-ui-report.js`:

```javascript
// Keep only last 10 runs (configurable)
const filteredHistory = history.slice(-10);
```

### API Report History Limit
In `scripts/generate-api-report.js`:

```javascript
// Keep only last 5 days (configurable)
const fiveDaysAgo = new Date();
fiveDaysAgo.setDate(fiveDaysAgo.getDate() - 5);
```

## 📊 Feature Comparison

| Feature | Playwright Default | Allure | traceWave UI Report |
|---------|-------------------|---------|------------------|
| Modern UI | ✅ | ✅ | ✅ |
| Test Details | ✅ | ✅ | ✅ |
| Screenshot | ✅ | ✅ | ✅ |
| Video | ✅ | ⚠️ Plugin | ✅ |
| Trace | ✅ | ❌ | ✅ |
| Module Grouping | ❌ | ✅ | ✅ |
| Tag Filtering | ⚠️ Basic | ✅ | ✅ |
| History | ❌ | ✅ | ✅ |
| Trend Analysis | ❌ | ✅ | ✅ + Charts |
| API Integration | ❌ | ❌ | ✅ (Unified) |
| Single File | ✅ | ⚠️ Complex | ✅ |
| Retry Tracking | ❌ | ⚠️ Limited | ✅ + Charts |

## 🎨 Customization

### Change Color Theme
In `scripts/generate-ui-report.js`, modify CSS variables:

```css
.header {
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}
```

### Change Logo
Replace the SVG logo:

```javascript
const html = `
<svg class="header-logo" ...>
  <!-- Your custom SVG -->
</svg>
`;
```

## 🐛 Troubleshooting

### Report Not Generated
```bash
# Check results.json
cat reports/playwright-report/results.json

# Check api-logs.json
cat src/resources/api-logs.json
```

### Unified Report Empty
```bash
# Regenerate all reports
npm run reports:all
```

### Charts Not Showing
- Ensure you have test history (run tests multiple times)
- Check browser console for JavaScript errors
- Verify Chart.js CDN is accessible

### History Not Displayed
```bash
# Check history files
cat reports/ui-test-report/history.json
cat reports/api-logs-report/history.json
```

## 📈 Trend Chart Details

### Pass Rate Trend
- **Type**: Line chart
- **Data**: Percentage of passed tests over time
- **Color**: Green (#10b981)
- **Best For**: Monitoring overall test health

### Execution Time Trend
- **Type**: Line chart
- **Data**: Total test suite duration
- **Color**: Orange (#f59e0b)
- **Best For**: Performance regression detection

### Failures Trend
- **Type**: Bar chart
- **Data**: Number of failed tests per run
- **Color**: Red (#ef4444)
- **Best For**: Identifying failure patterns

### Retries Trend
- **Type**: Bar chart
- **Data**: Number of test retries
- **Color**: Blue (#3b82f6)
- **Best For**: Flaky test identification

## 📚 Additional Documentation

- [API Report Documentation](./README_API_REPORT.md)
- [API Monitoring Usage](./EXAMPLE_API_MONITORING_USAGE.md)
- [Main README](./README.md)

## 🎯 Next Steps

1. ✅ Add meaningful tags to all tests
2. ✅ Integrate report generation into CI/CD pipeline
3. ✅ Review reports regularly
4. ✅ Track trend analysis
5. ✅ Optimize based on performance metrics
6. ✅ Monitor retry patterns for flaky tests

## 💡 Tips

- **Run tests multiple times** to build history for trend charts
- **Use consistent tagging** for better categorization
- **Monitor execution time trends** to catch performance regressions early
- **Track retry trends** to identify and fix flaky tests
- **Archive reports** for long-term analysis

## 🤝 Support

For questions:
- QA Team
- Documentation: `docs/` folder
- GitHub Issues

---

**Created with ❤️ by traceWave QA Team**
