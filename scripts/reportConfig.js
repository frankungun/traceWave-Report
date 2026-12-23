#!/usr/bin/env node

/**
 * Report Configuration Manager
 * Centralized configuration for all traceWave test reports
 */

const fs = require("fs");
const path = require("path");

const CONFIG_FILE = "report-config.json";

// Default configuration
const DEFAULT_CONFIG = {
	general: {
		reportTitle: "traceWave Test Reports",
		organization: "traceWave",
		timezone: "UTC",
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
		checkHistoryDays: 5,
	},
	display: {
		dateFormat: "locale",
		showTimestamps: true,
		defaultTab: "overview",
	},
	limits: {
		maxTestsPerPage: 1000,
		maxAPIsPerTest: 500,
	},
	features: {
		enableCharts: true,
		enableExport: true,
		enableFilters: true,
		showRetryDetails: true,
		enableLocalMode: true,
		enableVideoRecording: true,
	},
	localMode: {
		enabled: true,
		includeScreenshots: true,
		includePlaywrightActions: true,
		includeTestSteps: true,
		includeAPICalls: true,
		autoOpen: false,
	},
	branding: {
		primaryColor: "#667eea",
		secondaryColor: "#f59e0b",
		logoUrl: "",
	},
};

/**
 * Load configuration from file
 * @returns {Object} Configuration object
 */
function loadConfig() {
	try {
		if (fs.existsSync(CONFIG_FILE)) {
			const data = fs.readFileSync(CONFIG_FILE, "utf-8");
			const config = JSON.parse(data);
			// Merge with defaults to ensure all keys exist
			return mergeDeep(DEFAULT_CONFIG, config);
		}
	} catch (error) {
		console.warn(`⚠️  Could not load config file: ${error.message}`);
		console.warn("⚠️  Using default configuration");
	}
	return DEFAULT_CONFIG;
}

/**
 * Save configuration to file
 * @param {Object} config - Configuration object to save
 */
function saveConfig(config) {
	try {
		fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
		console.log("✅ Configuration saved successfully");
		return true;
	} catch (error) {
		console.error(`❌ Failed to save config: ${error.message}`);
		return false;
	}
}

/**
 * Get a specific configuration value
 * @param {string} path - Dot-notation path (e.g., "history.maxUIReportHistory")
 * @returns {*} Configuration value
 */
function getConfigValue(path) {
	const config = loadConfig();
	return path.split(".").reduce((obj, key) => obj?.[key], config);
}

/**
 * Set a specific configuration value
 * @param {string} path - Dot-notation path (e.g., "history.maxUIReportHistory")
 * @param {*} value - Value to set
 */
function setConfigValue(path, value) {
	const config = loadConfig();
	const keys = path.split(".");
	const lastKey = keys.pop();
	const target = keys.reduce((obj, key) => {
		if (!obj[key]) obj[key] = {};
		return obj[key];
	}, config);
	target[lastKey] = value;
	return saveConfig(config);
}

/**
 * Reset configuration to defaults
 */
function resetConfig() {
	return saveConfig(DEFAULT_CONFIG);
}

/**
 * Deep merge two objects
 * @param {Object} target - Target object
 * @param {Object} source - Source object
 * @returns {Object} Merged object
 */
function mergeDeep(target, source) {
	const output = Object.assign({}, target);
	if (isObject(target) && isObject(source)) {
		Object.keys(source).forEach((key) => {
			if (isObject(source[key])) {
				if (!(key in target)) Object.assign(output, { [key]: source[key] });
				else output[key] = mergeDeep(target[key], source[key]);
			} else {
				Object.assign(output, { [key]: source[key] });
			}
		});
	}
	return output;
}

/**
 * Check if value is an object
 * @param {*} item - Item to check
 * @returns {boolean}
 */
function isObject(item) {
	return item && typeof item === "object" && !Array.isArray(item);
}

/**
 * Print current configuration
 */
function printConfig() {
	const config = loadConfig();
	console.log("\n📋 Current Report Configuration:\n");
	console.log(JSON.stringify(config, null, 2));
	console.log("\n");
}

// CLI Interface
if (require.main === module) {
	const args = process.argv.slice(2);
	const command = args[0];

	switch (command) {
		case "get":
			if (args[1]) {
				const value = getConfigValue(args[1]);
				console.log(value);
			} else {
				printConfig();
			}
			break;

		case "set":
			if (args[1] && args[2]) {
				// Try to parse value as JSON, otherwise use as string
				let value = args[2];
				try {
					value = JSON.parse(args[2]);
				} catch (e) {
					// Keep as string
				}
				setConfigValue(args[1], value);
			} else {
				console.error("❌ Usage: node reportConfig.js set <path> <value>");
			}
			break;

		case "reset":
			resetConfig();
			console.log("✅ Configuration reset to defaults");
			break;

		case "init":
			if (!fs.existsSync(CONFIG_FILE)) {
				saveConfig(DEFAULT_CONFIG);
				console.log("✅ Configuration file created");
			} else {
				console.log("⚠️  Configuration file already exists");
			}
			break;

		default:
			console.log(`
📋 Report Configuration Manager

Usage:
  node scripts/reportConfig.js <command> [options]

Commands:
  get [path]          Get configuration value (or all if no path)
  set <path> <value>  Set configuration value
  reset               Reset configuration to defaults
  init                Create configuration file if it doesn't exist

Examples:
  node scripts/reportConfig.js get
  node scripts/reportConfig.js get general.reportTitle
  node scripts/reportConfig.js set general.reportTitle "My Custom Title"
  node scripts/reportConfig.js set history.maxUIReportHistory 15
  node scripts/reportConfig.js set localMode.autoOpen true
  node scripts/reportConfig.js set localMode.includeAPICalls false
  node scripts/reportConfig.js reset

Report Types:
  - Full Mode (npm run ui-report:generate)     - Complete with history & quality intelligence
  - Local Mode (npm run ui-report:local)       - Lightweight for local development
  - Unified (npm run unified-report:generate)  - UI + API combined
			`);
	}
}

// Export for use in other modules
module.exports = {
	loadConfig,
	saveConfig,
	getConfigValue,
	setConfigValue,
	resetConfig,
	DEFAULT_CONFIG,
};
