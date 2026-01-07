#!/usr/bin/env node

/**
 * Post-install script for traceWave Reports
 * Creates necessary directories and initializes configuration
 */

const fs = require("fs");
const path = require("path");

console.log("📦 traceWave Reports - Post-install setup...");

// Create necessary directories
const directories = [
	"reports/ui-test-report",
	"reports/api-logs-report",
	"reports/unified-report",
	"reports/playwright-report",
	"reports/custom-test-data",
	"src/resources"
];

directories.forEach((dir) => {
	const fullPath = path.join(process.cwd(), dir);
	if (!fs.existsSync(fullPath)) {
		fs.mkdirSync(fullPath, { recursive: true });
		console.log(`   ✅ Created: ${dir}`);
	}
});

// Create default config if it doesn't exist
const configPath = path.join(process.cwd(), "report-config.json");
if (!fs.existsSync(configPath)) {
	const defaultConfig = {
		general: {
			reportTitle: "traceWave Test Reports",
			organization: "traceWave",
			timezone: "UTC"
		},
		history: {
			maxUIReportHistory: 10,
			maxAPIReportHistory: 5,
			retentionDays: 10,
			allTestHistoryDays: 20,
			trendAnalysisRuns: 3,
			failureAnalysisRuns: 10,
			newFailureDetectionRuns: 5,
			performanceDegradationRuns: 3,
			tagHistoryRuns: 5,
			volatilityAnalysisRuns: 7,
			predictiveAnalysisRuns: 5,
			checkHistoryRuns: 5,
			checkHistoryDays: 5
		},
		display: {
			dateFormat: "locale",
			showTimestamps: true,
			defaultTab: "overview"
		},
		limits: {
			maxTestsPerPage: 1000,
			maxAPIsPerTest: 500
		},
		features: {
			enableCharts: true,
			enableExport: true,
			enableFilters: true,
			showRetryDetails: true,
			enableLocalMode: true,
			enableVideoRecording: true
		},
		localMode: {
			enabled: true,
			includeScreenshots: true,
			includePlaywrightActions: true,
			includeTestSteps: true,
			includeAPICalls: true,
			autoOpen: false
		},
		branding: {
			primaryColor: "#667eea",
			secondaryColor: "#f59e0b",
			logoUrl: ""
		},
		optimization: {
			enableMinification: true
		},
		analysis: {
			enableOverallHealth: true,
			enableModulePerformance: true,
			enableFailureRateAnalysis: true,
			enableDurationAnalysis: true,
			enableNewFailuresDetection: true,
			enableSkippedTestsAnalysis: true,
			enableFlakyTestsDetection: true,
			enableTrendAnalysis: true,
			enableTagBasedAnalysis: true,
			enableModuleSpecificInsights: true,
			enableAdvancedAIInsights: true,
			enableTimeBasedPatterns: true,
			enableRecurringInstability: true,
			enablePerformanceDegradation: true,
			enableBrowserSpecificPatterns: true,
			enableLocatorBasedAnalysis: true
		}
	};

	fs.writeFileSync(configPath, JSON.stringify(defaultConfig, null, 2));
	console.log("   ✅ Created: report-config.json");
}

console.log("✅ traceWave Reports setup complete!");
console.log("💡 Run 'npm run config' to view configuration");
console.log("💡 Run 'npm run reports:all' after running your tests");

