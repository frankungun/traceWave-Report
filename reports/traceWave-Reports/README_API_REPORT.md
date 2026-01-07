# 📊 API Logs Report System

A simple, playwright-report style HTML report for API monitoring with history tracking and performance comparison.

## Features

✅ **Failed Tests Display** - Shows all failed tests with API error details  
✅ **Performance Comparison** - Compares with previous run, highlights >1 minute differences  
✅ **Performance Trends** - 📈 Interactive charts showing historical trends (requires 2+ runs)  
✅ **History Tracking** - Keeps last 5 days of runs  
✅ **Simple HTML Report** - Clean, modern UI similar to playwright-report  
✅ **S3 Integration** - Automatically uploaded in CI/CD  
✅ **GitHub Actions Artifact** - Available as downloadable artifact

> 📈 **Note:** Performance Trends tab requires at least 2 test runs in history. Use `npm run api-report:upload-history` to bootstrap S3 history if needed.  

---

## 🚀 Quick Start

### 1. Generate Report Locally

After running tests:

```bash
# Generate report
npm run api-report:generate

# Open report in browser
npm run api-report:open
```

The report will be created at: `reports/api-logs-report/index.html`

### 2. Manual S3 Upload (Optional)

```powershell
# Upload current logs
aws s3 cp src/resources/api-logs.json s3://automation-api-logs/financehub/stg/$(Get-Date -Format "yyyy-MM-dd")/api-logs-$(Get-Date -Format "yyyyMMdd_HHmmss").json

# Generate and upload report
npm run api-report:generate
aws s3 sync reports/api-logs-report/ s3://automation-api-logs/reports/financehub/stg/latest/
```

---

## 📊 Report Sections

### 1. Summary Statistics
- Total Tests
- Total API Calls  
- Successful/Failed counts
- Slow APIs (>2 minutes)
- Max Duration

### 2. Failed Tests
Shows all tests that had API failures with:
- Test name
- Failed API URLs
- Error messages
- Timestamps

### 3. Performance Comparison
Compares with previous run:
- Shows tests with >1 minute duration difference
- Highlights slower 🐌 and faster ⚡ tests
- Display difference in minutes

### 4. All Test Results
Complete list of all tests with:
- Pass/Fail status
- API call statistics
- Average and max duration

---

## 🔄 How It Works

### Locally

1. Run tests → `api-logs.json` is created
2. Generate report → `npm run api-report:generate`
3. History is stored in `reports/api-logs-report/history.json`
4. Report compares with previous run if history exists

### CI/CD (GitHub Actions)

```
Run Tests
    ↓
Upload Logs to S3 (timestamped)
    ↓
Download History from S3
    ↓
Generate Report
    ↓
Upload History to S3
    ↓
Upload Report to S3 (latest + timestamped)
    ↓
GitHub Artifact (30 days retention)
```

---

## 🌐 Accessing Reports

### GitHub Actions

**After workflow completes:**

1. Go to Actions → Select workflow run
2. Scroll to **Artifacts** section
3. Download `api-logs-report`
4. Extract and open `index.html`

**S3 Direct Link (if bucket is public):**
```
https://automation-api-logs.s3.amazonaws.com/reports/{suite}/{env}/latest/index.html
```

Examples:
```
https://automation-api-logs.s3.amazonaws.com/reports/financehub/stg/latest/index.html
https://automation-api-logs.s3.amazonaws.com/reports/ubhub/stg/latest/index.html
https://automation-api-logs.s3.amazonaws.com/reports/hrhub/dev/latest/index.html
```

### AWS S3 Structure

```
s3://automation-api-logs/
├── reports/
│   ├── financehub/
│   │   ├── stg/
│   │   │   ├── latest/          ← Always latest report
│   │   │   │   └── index.html
│   │   │   ├── 20251103_140530/  ← Timestamped archive
│   │   │   └── 20251103_160245/
│   │   ├── dev/
│   │   └── prod/
│   └── ubhub/...
├── report-history/
│   └── history.json              ← Shared history for comparison
└── {suite}/{env}/{date}/
    └── api-logs-*.json          ← Raw log files
```

---

## 📥 Download Reports from S3

```bash
# List available reports
aws s3 ls s3://automation-api-logs/reports/financehub/stg/

# Download latest report
aws s3 sync s3://automation-api-logs/reports/financehub/stg/latest/ ./local-report/

# Download specific timestamped report
aws s3 sync s3://automation-api-logs/reports/financehub/stg/20251103_140530/ ./archived-report/

# Open in browser
start ./local-report/index.html  # Windows
open ./local-report/index.html   # Mac
```

---

## 🎯 Performance Comparison Logic

The report compares API performance between runs:

**Criteria:**
- Compares average duration of same test from previous run
- Only shows differences **>1 minute** (60,000ms)
- Shows both slower 🐌 and faster ⚡ changes

**Example:**
```
Test: "Create Vendor and Verify GL Distributions"
Previous run: 2.5 minutes average
Current run: 4.0 minutes average
Difference: +1.5 minutes → Shown as SLOWER 🐌
```

---

## 📝 NPM Scripts

```json
{
  "api-report:generate": "node scripts/generate-api-report.js",
  "api-report:open": "start reports/api-logs-report/index.html"
}
```

---

## 🔧 Customization

### Change Slow API Threshold

Edit `scripts/generate-api-report.js`:

```javascript
// Line ~49
const slowThreshold = 120000; // 2 minutes in ms
// Change to:
const slowThreshold = 180000; // 3 minutes in ms
```

### Change Performance Diff Threshold

Edit `scripts/generate-api-report.js`:

```javascript
// Line ~83
if (Math.abs(diffInMinutes) > 1) {
// Change to:
if (Math.abs(diffInMinutes) > 2) {  // Show only >2 min diff
```

### Change History Retention

Edit `scripts/generate-api-report.js`:

```javascript
// Line ~299
if (history.length > 30) {
// Change to:
if (history.length > 50) {  // Keep 50 runs
```

---

## 🐛 Troubleshooting

**Report not generating?**
```bash
# Check if logs exist
Test-Path src/resources/api-logs.json

# Check logs content
Get-Content src/resources/api-logs.json | ConvertFrom-Json | Select -First 1
```

**History not working?**
```bash
# Download history from S3
aws s3 cp s3://automation-api-logs/report-history/history.json reports/api-logs-report/history.json

# Check history file
Get-Content reports/api-logs-report/history.json
```

**S3 upload failing?**
```bash
# Check AWS credentials
aws sts get-caller-identity

# Test S3 access
aws s3 ls s3://automation-api-logs/
```

**📈 Performance Trends tab not showing?**
```bash
# Check if history has multiple runs
npm run api-report:history

# If history is missing or has only 1 run, upload it to S3
npm run api-report:upload-history

# Or manually for specific suite:
aws s3 cp reports/api-logs-report/history.json \
  s3://automation-api-logs/report-history/ubhub/stg/history.json
```

---

## 📚 Related Documentation

- [API Monitoring Usage](./EXAMPLE_API_MONITORING_USAGE.md)
- [GitHub Actions Workflow](./.github/workflows/regression.yml)

---

## 🎨 Report Preview

The report includes:
- 📊 **Header** - Purple gradient with timestamp
- 📈 **Stats Cards** - Color-coded metrics grid
- ❌ **Failed Tests** - Red-bordered cards with error details  
- 📊 **Performance Comparison** - Green (faster) / Red (slower) cards
- 🧪 **All Tests** - Complete test list with badges

**Style:** Clean, modern, responsive, similar to playwright-report

---

## ✨ Future Enhancements

- [x] ~~Add charts for performance trends~~ ✅ Done! (Available when history has 2+ runs)
- [ ] Add filtering by test name
- [ ] Add export to PDF
- [ ] Add email notifications for failures
- [ ] Add Slack integration

---

**Last Updated:** 2025-11-05  
**Version:** 1.1.0 - Added Performance Trends with interactive charts

