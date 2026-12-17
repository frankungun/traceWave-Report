#!/usr/bin/env node

/**
 * Post-install script for traceWave Reports
 * Creates necessary directories and initializes configuration
 * 
 * This script runs automatically when the package is installed:
 * - From npm registry: via postinstall hook
 * - From GitHub: via prepare hook (npm 5.0.0+)
 */

const fs = require("fs");
const path = require("path");

// Get the project root directory (parent of node_modules)
function getProjectRoot() {
	let currentDir = __dirname;
	
	// If we're in node_modules/tracewave-reports/scripts, go up to project root
	if (currentDir.includes("node_modules")) {
		const parts = currentDir.split(path.sep);
		const nodeModulesIndex = parts.lastIndexOf("node_modules");
		if (nodeModulesIndex !== -1) {
			// NOTE: path.join() drops the leading "" that split() produces for absolute
			// POSIX paths, turning "/Users/x/proj" into the relative "Users/x/proj" and
			// making every mkdir land inside the package instead of the project.
			// Join manually so the root separator survives.
			const projectRootPath = parts.slice(0, nodeModulesIndex).join(path.sep);
			return projectRootPath || path.sep;
		}
	}
	
	// Otherwise, use process.cwd()
	return process.cwd();
}

const projectRoot = getProjectRoot();

try {
	console.log("📦 traceWave Reports - Post-install setup...");
	console.log(`   📍 Project root: ${projectRoot}`);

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
		const fullPath = path.join(projectRoot, dir);
		if (!fs.existsSync(fullPath)) {
			try {
				fs.mkdirSync(fullPath, { recursive: true });
				console.log(`   ✅ Created: ${dir}`);
			} catch (error) {
				console.warn(`   ⚠️  Warning: Could not create ${dir}: ${error.message}`);
			}
		}
	});

// Create default config if it doesn't exist
const configPath = path.join(projectRoot, "report-config.json");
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

		try {
			fs.writeFileSync(configPath, JSON.stringify(defaultConfig, null, 2));
			console.log("   ✅ Created: report-config.json");
		} catch (error) {
			console.warn(`   ⚠️  Warning: Could not create report-config.json: ${error.message}`);
		}
	} else {
		console.log("   ℹ️  Config already exists: report-config.json");
	}

	// Rewriting the host project's package.json on every install dirties its working tree (and
	// reformats the file), so it is opt-in: run the install with TRACEWAVE_ADD_SCRIPTS=1 to add the scripts.
	const projectPackageJsonPath = path.join(projectRoot, "package.json");
	const addScripts = process.env.TRACEWAVE_ADD_SCRIPTS === "1";
	if (!addScripts) {
		console.log("   ℹ️  Skipped adding scripts to package.json (set TRACEWAVE_ADD_SCRIPTS=1 to add them)");
	}
	if (addScripts && fs.existsSync(projectPackageJsonPath)) {
		try {
			const projectPackageJson = JSON.parse(fs.readFileSync(projectPackageJsonPath, "utf8"));
			const scriptsToAdd = {
				// Configuration
				"config": "node node_modules/tracewave-reports/scripts/reportConfig.js",
				"config:manager": "node node_modules/tracewave-reports/scripts/open-config-manager.js",
				"report:config": "node node_modules/tracewave-reports/scripts/reportConfig.js",
				"report:config:open": "node node_modules/tracewave-reports/scripts/open-config-manager.js",
				
				// UI Reports
				"ui-report:generate": "node node_modules/tracewave-reports/scripts/generate-ui-report.js",
				"ui-report:open": "start reports/ui-test-report/index.html",
				"report:ui": "node node_modules/tracewave-reports/scripts/generate-ui-report.js",
				"report:ui-open": "start reports/ui-test-report/index.html",
				
				// API Reports
				"api-report:generate": "node node_modules/tracewave-reports/scripts/generate-api-report.js",
				"api-report:open": "start reports/api-logs-report/index.html",
				"report:api": "node node_modules/tracewave-reports/scripts/generate-api-report.js",
				"report:api-open": "start reports/api-logs-report/index.html",
				
				// Unified Reports
				"unified-report:generate": "node node_modules/tracewave-reports/scripts/generate-unified-report.js",
				"unified-report:open": "start reports/unified-report/index.html",
				"report:unified": "node node_modules/tracewave-reports/scripts/generate-unified-report.js",
				
				// All Reports
				"reports:all": "npm run ui-report:generate && npm run api-report:generate && npm run unified-report:generate",
				"reports:open": "start reports/unified-report/index.html",
				
				// Local Reports
				"report:local": "node node_modules/tracewave-reports/scripts/generate-ui-report-local.js",
				"report:local-open": "start reports/ui-test-report/index-local.html"
			};

			let scriptsAdded = false;
			if (!projectPackageJson.scripts) {
				projectPackageJson.scripts = {};
			}

			Object.keys(scriptsToAdd).forEach((scriptName) => {
				if (!projectPackageJson.scripts[scriptName]) {
					projectPackageJson.scripts[scriptName] = scriptsToAdd[scriptName];
					scriptsAdded = true;
					console.log(`   ✅ Added script: ${scriptName}`);
				}
			});

			if (scriptsAdded) {
				fs.writeFileSync(
					projectPackageJsonPath,
					JSON.stringify(projectPackageJson, null, 4)
				);
				console.log("   ✅ Updated package.json with tracewave-reports scripts");
			}
		} catch (error) {
			console.warn(`   ⚠️  Warning: Could not update package.json: ${error.message}`);
		}
	}

	console.log("✅ traceWave Reports setup complete!");
	console.log("💡 Run 'npm run config' to view configuration");
	console.log("💡 Run 'npm run config:manager' to open config manager");
	console.log("💡 Run 'npm run reports:all' after running your tests");
} catch (error) {
	console.error("❌ Error during traceWave Reports setup:", error.message);
	console.error(error.stack);
	// Don't fail the installation, just warn
	process.exit(0);
}

