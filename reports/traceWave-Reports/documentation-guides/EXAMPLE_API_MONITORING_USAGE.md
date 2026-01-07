# API Monitoring Usage Guide

## 📊 Features

With the API monitoring system added to the Navigation class, you can:

- ✅ Log all API calls
- ❌ Capture failed APIs (4xx, 5xx, network errors)
- ⏱️ **Measure API execution times accurately** (calculates duration from request start to response end)
- 📈 Generate API statistics and reports
- 🔍 Monitor specific APIs with URL filtering
- 🐌 Detect slow APIs with configurable thresholds

---

## 🚀 Usage Examples

### Example 1: Monitor All APIs (Basic Usage)

```typescript
import { describeWithFhConfig, expect, test } from "tests/fixtures/fhFixture";

describeWithFhConfig(
  {
    description: "Vendor Setup with API Monitoring",
    cityCode: ["fhCode_stg_14"],
    hub: "financehub",
    features: ["vendor"],
  },
  () => {
    test("Test with full API monitoring", async ({ 
      vendorManagementPage, 
      addVendorCrud,
      navigation // Add navigation fixture
    }) => {
      // Start API monitoring
      await navigation.startApiMonitoring();
      
      // Your test steps
      await vendorManagementPage.navigateToVendorManagementPage();
      const vendor = await addVendorCrud.createVendorsFinanceHub("1099 - M - ATTY", 4, "ACH");
      await vendorManagementPage.navigateToSpecificVendor(vendor.vendorName);
      
      // Print statistics at the end of test
      navigation.printApiStatistics();
      
      // Check for failed APIs
      const failedApis = navigation.getFailedApiLogs();
      if (failedApis.length > 0) {
        console.warn(`⚠️  ${failedApis.length} API call(s) failed!`);
      }
    });
  }
);
```

---

### Example 2: Filter Specific APIs Only

```typescript
test("Monitor only specific APIs", async ({ vendorManagementPage, navigation }) => {
  // Monitor only APIs containing 'vendor' and 'finance'
  await navigation.startApiMonitoring(
    ['api/v1/vendor', 'api/v1/finance'],
    true,  // Also log successful APIs
    false  // Log only failures (false = log all)
  );
  
  await vendorManagementPage.navigateToVendorManagementPage();
  
  // Display statistics
  navigation.printApiStatistics();
});
```

---

### Example 3: Monitor Only Failed APIs

```typescript
test("Monitor only failed APIs", async ({ vendorManagementPage, navigation }) => {
  // Log only failed APIs
  await navigation.startApiMonitoring(
    [],     // All URLs
    false,  // Don't log successful APIs
    true    // Log only failures
  );
  
  await vendorManagementPage.navigateToVendorManagementPage();
  
  // Get only failed APIs
  const failedApis = navigation.getFailedApiLogs();
  console.log(`Total failed APIs: ${failedApis.length}`);
  
  failedApis.forEach(api => {
    console.log(`❌ ${api.method} ${api.url} - ${api.errorText}`);
  });
});
```

---

### Example 4: Detect Slow APIs

```typescript
test("Detect slow APIs", async ({ vendorManagementPage, navigation }) => {
  await navigation.startApiMonitoring();
  
  await vendorManagementPage.navigateToVendorManagementPage();
  
  // Find APIs slower than 2 seconds
  const slowApis = navigation.getSlowApis(2000);
  
  if (slowApis.length > 0) {
    console.warn(`🐌 ${slowApis.length} slow API(s) detected:`);
    slowApis.forEach(api => {
      console.log(`   ${api.method} ${api.url} - ${api.duration.toFixed(2)}ms`);
    });
  }
});
```

---

### Example 5: Using in Test Groups (beforeEach/afterEach)

```typescript
describeWithFhConfig(
  {
    description: "Vendor Tests with API Monitoring",
    cityCode: ["fhCode_stg_14"],
    hub: "financehub",
    features: ["vendor"],
  },
  () => {
    let navigation: any;

    test.beforeEach(async ({ navigation: nav }) => {
      navigation = nav;
      // Start monitoring before each test
      await navigation.startApiMonitoring(['api/v1'], true, false);
      console.log("🟢 Test started - API monitoring active");
    });

    test.afterEach(async () => {
      // Show statistics after each test
      navigation.printApiStatistics();
      
      // Clear logs (for next test)
      navigation.clearApiLogs();
      
      // Stop monitoring
      navigation.stopApiMonitoring();
      console.log("🔴 Test completed - API monitoring stopped");
    });

    test("Test 1", async ({ vendorManagementPage }) => {
      await vendorManagementPage.navigateToVendorManagementPage();
      // ...
    });

    test("Test 2", async ({ vendorManagementPage }) => {
      await vendorManagementPage.navigateToVendorManagementPage();
      // ...
    });
  }
);
```

---

### Example 6: Using with Assertions

```typescript
test("Assert no failed APIs", async ({ vendorManagementPage, navigation }) => {
  await navigation.startApiMonitoring();
  
  await vendorManagementPage.navigateToVendorManagementPage();
  
  // Assert no failed APIs at the end of test
  const failedApis = navigation.getFailedApiLogs();
  expect(failedApis.length).toBe(0);
  
  // Assert no slow APIs (more than 3 seconds)
  const slowApis = navigation.getSlowApis(3000);
  expect(slowApis.length).toBe(0);
});
```

---

## 📋 Available Methods

### `startApiMonitoring(filterUrls?, logSuccessful?, logFailedOnly?)`
Starts API monitoring.
- `filterUrls`: Array (optional) - Monitor only APIs containing these URLs
- `logSuccessful`: Boolean (default: true) - Also log successful APIs
- `logFailedOnly`: Boolean (default: false) - Log only failed APIs

### `stopApiMonitoring()`
Stops API monitoring.

### `getApiLogs()`
Returns all collected successful API logs.

### `getFailedApiLogs()`
Returns failed API logs.

### `clearApiLogs()`
Clears all API logs.

### `printApiStatistics()`
Prints detailed API statistics to console.

### `getSlowApis(thresholdMs)`
Returns APIs slower than the specified threshold.
- `thresholdMs`: Number (default: 3000) - Duration to be considered slow (ms)

---

## 🎯 Console Output Examples

**During Test:** No console logs (silent monitoring)

**At Test End (Simple One-Line Summary):**

```
📊 API Summary: 25 calls | ❌ 2 failed | 🐌 1 slow (>2min)
```

**Examples:**

```
📊 API Summary: 15 calls | ❌ 0 failed | 🐌 0 slow (>2min)  ✅ All good!
📊 API Summary: 30 calls | ❌ 3 failed | 🐌  0 slow (>2min)  ⚠️ Has failures
📊 API Summary: 20 calls | ❌ 0 failed | 🐌  2 slow (>2min)  ⚠️ Slow APIs detected
📊 API Summary: 18 calls | ❌ 1 failed | 🐌  1 slow (>2min)  ⚠️ Issues found
```

**JSON Log File (src/resources/api-logs.json) - Complete Details:**

All API calls are logged to JSON file with complete information:

```json
[
  {
    "testName": "Verify the attributes and warning message of GL Distributions @vendor @financehub",
    "startTime": "2025-11-03T10:30:00.000Z",
    "endTime": "2025-11-03T10:30:55.000Z",
    "successfulApis": [
      {
        "url": "https://example.com/api/v1/vendors",
        "status": 200,
        "duration": 245.5,
        "timestamp": "2025-11-03T10:30:10.123Z",
        "method": "GET"
      },
      {
        "url": "https://example.com/api/v1/gl-distributions",
        "status": 200,
        "duration": 532.8,
        "timestamp": "2025-11-03T10:30:15.456Z",
        "method": "GET"
      }
    ],
    "failedApis": [
      {
        "url": "https://example.com/api/v1/vendor/create",
        "errorText": "HTTP 500",
        "timestamp": "2025-11-03T10:30:45.123Z",
        "method": "POST"
      }
    ],
    "summary": {
      "totalApis": 15,
      "totalFailed": 1,
      "totalSuccessful": 14,
      "avgDuration": 456.32,
      "maxDuration": 2345.67,
      "minDuration": 123.45
    }
  }
]
```

---

## 💡 Tips

1. **Silent Monitoring**: Tests run silently without console noise during execution
2. **Simple One-Line Summary**: Console shows a simple summary: total calls, failures, and slow APIs (>2min)
3. **Complete JSON Logs**: All API calls (successful and failed) are automatically logged to `src/resources/api-logs.json`
4. **Test Names**: Real test names (with tags) are automatically captured in the JSON log
5. **2-Minute Threshold**: APIs taking longer than 2 minutes are flagged as "slow"
6. **Quick Scan**: One glance at the summary tells you if there are issues
7. **Performance Testing**: Use `getSlowApis()` to detect slow APIs programmatically
8. **Debugging**: Check JSON log file for complete detailed API history with timestamps
9. **CI/CD Integration**: Parse JSON file or use `getFailedApiLogs()` for integration with monitoring systems
10. **Memory Management**: Clear logs with `clearApiLogs()` in long tests
11. **Selective Monitoring**: Use `filterUrls` parameter to reduce log file size
12. **Git Ignore**: `api-logs.json` is automatically ignored by git
13. **AWS S3 Storage**: In CI/CD, logs are automatically uploaded to S3 bucket `automation-api-logs`

---

## ☁️ AWS S3 Integration (CI/CD)

### Automatic Upload to S3

In CI/CD pipeline (GitHub Actions), API logs are automatically uploaded to AWS S3 after each test run.

**S3 Bucket Structure:**
```
s3://automation-api-logs/
├── financehub/
│   ├── stg/
│   │   ├── 2025-11-03/
│   │   │   ├── api-logs-20251103_140530.json
│   │   │   ├── api-logs-20251103_150245.json
│   │   │   └── ...
│   │   └── 2025-11-04/
│   ├── dev/
│   └── prod/
├── ubhub/
│   ├── stg/
│   ├── dev/
│   └── prod/
├── hrhub/
│   └── ...
├── opshub/
│   └── ...
└── frontdesk/
    └── ...
```

**File Naming Convention:**
```
api-logs-{YYYYMMDD_HHMMSS}.json
```

**Example:**
```
s3://automation-api-logs/financehub/stg/2025-11-03/api-logs-20251103_140530.json
```

### How It Works in CI/CD

1. **Test Execution** → API monitoring runs automatically
2. **Test Completion** → `api-logs.json` is generated locally
3. **S3 Upload** → File is uploaded with timestamp to S3
4. **Path Format** → `{suite}/{environment}/{date}/api-logs-{timestamp}.json`

### Accessing Logs from S3

**AWS CLI:**
```bash
# List logs for a specific suite and date
aws s3 ls s3://automation-api-logs/financehub/stg/2025-11-03/

# Download a specific log file
aws s3 cp s3://automation-api-logs/financehub/stg/2025-11-03/api-logs-20251103_140530.json ./

# Download all logs for a date
aws s3 sync s3://automation-api-logs/financehub/stg/2025-11-03/ ./local-logs/
```

**AWS Console:**
- Navigate to S3 → `automation-api-logs` bucket
- Browse by: Suite → Environment → Date
- Download or view logs directly

### Benefits

✅ **Centralized Storage** - All test execution logs in one place  
✅ **Historical Data** - Keep logs organized by date  
✅ **Easy Access** - Download and analyze logs anytime  
✅ **Multi-Environment** - Separate logs for stg, dev, prod  
✅ **Timestamped** - Each execution has unique identifier  
✅ **No Git Bloat** - Logs stored in S3, not in repository  

---

## 📊 traceWave API Logs Report

A comprehensive HTML report is automatically generated for CI/CD runs, similar to Playwright's HTML report.

### Report Features

1. **Summary Statistics**
   - Total tests executed
   - Total API calls made
   - Successful vs Failed APIs
   - Slow APIs (> 2 minutes)
   - Average and Max response times

2. **📚 Execution History Table (Last 5 Days)** 
   - Shows test runs from the last 5 days only
   - Displays: Run Date, Tests, Total APIs, Success, Failed, Slow count, Avg Duration, Max Duration
   - **Current run is highlighted in blue** with a "Current" badge
   - **Trend indicators**: ↑ (worse), ↓ (better), → (same) compared to previous run
   - Sorted by date (newest first)
   - Similar to Allure's history feature
   - Automatically cleans up history older than 5 days

3. **Failed Tests Highlight**
   - Shows only tests that had API failures
   - Displays test names and failed API details
   - Color-coded for easy identification

4. **Performance Degradation Detection**
   - Compares current run with previous run
   - Highlights APIs with > 1 minute performance difference
   - Shows both current and previous durations
   - Helps identify performance regressions

5. **History Tracking**
   - Keeps track of test runs from the **last 5 days** in `history.json`
   - Automatically removes history older than 5 days
   - Stored in S3 bucket for persistence across runs
   - Downloaded and updated in each CI/CD run

### How It Works in CI/CD

```yaml
# Workflow automatically:
1. Downloads history.json from S3
2. Generates the report with npm run api-report:generate
3. Uploads updated history.json back to S3
4. Publishes report to S3 and GitHub Actions artifacts
```

### Accessing the Report

**In GitHub Actions:**
- View as an artifact after test run completion
- Download from the "Artifacts" section

**In S3:**
```bash
# Latest report
s3://automation-api-logs/reports/{suite}/{env}/latest/

# Timestamped reports
s3://automation-api-logs/reports/{suite}/{env}/{timestamp}/
```

### Local Report Generation

```bash
# Generate report from local logs
npm run api-report:generate

# Open report in browser
npm run api-report:open
```

### Report Structure

```
reports/api-logs-report/
├── index.html              # Main report
└── history.json            # Historical data
```

### Report Highlights

✅ **Simple & Clean** - Similar to Playwright's report design  
✅ **History Tracking** - View trends across multiple runs  
✅ **Performance Monitoring** - Quickly spot slow APIs  
✅ **Failed Tests** - Only shows tests with issues  
✅ **Comparison** - Day-to-day performance differences  
✅ **Current Run Highlighted** - Easy to identify latest execution  

---

## ⚙️ AWS CloudWatch Integration (Future Enhancement)

For sending logs to CloudWatch in the future:

```typescript
// Can be added inside navigation.ts
private async sendToCloudWatch(log: ApiLog | FailedApiLog) {
  // Send log using CloudWatch SDK
  // await cloudWatchClient.putLogEvents({ ... });
}
```
