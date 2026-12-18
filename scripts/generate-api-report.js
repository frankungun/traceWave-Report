#!/usr/bin/env node

/**
 * API Logs Report Generator
 * Generates a simple HTML report from api-logs.json
 * Similar to playwright-report style
 */

const fs = require("fs");
const path = require("path");
const { loadConfig } = require("./reportConfig");
const { processHtmlForReport } = require("./utils/emojiNormalizer");

// Load configuration
const CONFIG = loadConfig();

// Configuration
const LOG_FILE = "src/resources/api-logs.json";
const REPORT_DIR = "reports/api-logs-report";
const HISTORY_FILE = path.join(REPORT_DIR, "history.json");

// Helper function to darken a hex color
function darkenColor(hex, percent) {
	const num = parseInt(hex.replace("#", ""), 16);
	const amt = Math.round(2.55 * percent);
	const R = Math.max(0, Math.min(255, (num >> 16) - amt));
	const G = Math.max(0, Math.min(255, ((num >> 8) & 0x00ff) - amt));
	const B = Math.max(0, Math.min(255, (num & 0x0000ff) - amt));
	return "#" + (0x1000000 + R * 0x10000 + G * 0x100 + B).toString(16).slice(1);
}

// Helper function to convert hex to rgba
function hexToRgba(hex, alpha) {
	const num = parseInt(hex.replace("#", ""), 16);
	const R = (num >> 16) & 255;
	const G = (num >> 8) & 255;
	const B = num & 255;
	return `rgba(${R}, ${G}, ${B}, ${alpha})`;
}

// Read API logs
function readApiLogs() {
	try {
		const data = fs.readFileSync(LOG_FILE, "utf-8");
		return JSON.parse(data);
	} catch (error) {
		console.error("❌ Error reading api-logs.json:", error.message);
		return [];
	}
}

// Read history
function readHistory() {
	try {
		if (fs.existsSync(HISTORY_FILE)) {
			const data = fs.readFileSync(HISTORY_FILE, "utf-8");
			return JSON.parse(data);
		}
	} catch (error) {
		console.log("⚠️  No history found, starting fresh");
	}
	return [];
}

// Save history
function saveHistory(history) {
	fs.writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2));
}

// Generate AI Insights for API Report (Quality Trend Analysis & Predictive Insights)
function generateAPIInsights(currentStats, history, logs) {
	const insights = [];

	// Always show: Current API Health
	const successRate =
		currentStats.totalApis > 0 ? ((currentStats.totalSuccessful / currentStats.totalApis) * 100).toFixed(1) : 0;
	const failRate =
		currentStats.totalApis > 0 ? ((currentStats.totalFailed / currentStats.totalApis) * 100).toFixed(1) : 0;

	// Yesterday vs Today comparison
	let comparison = "";
	if (history.length > 0) {
		const lastRun = history[history.length - 1].stats || history[history.length - 1]; // Support both old and new history format (get most recent previous run)

		if (lastRun && lastRun.totalApis > 0) {
			// 1. Failed API calls change
			const currentFailed = currentStats.totalFailed || 0;
			const lastFailed = lastRun.totalFailed || 0;
			const failChange =
				lastFailed > 0
					? (((currentFailed - lastFailed) / lastFailed) * 100).toFixed(0)
					: currentFailed > 0
						? "+100"
						: "0";
			const failIcon = failChange > 0 ? "📈" : failChange < 0 ? "📉" : "➡️";
			const failColor = failChange > 0 ? "🔴" : failChange < 0 ? "🟢" : "⚪";
			const failText = failChange > 0 ? "increased" : failChange < 0 ? "decreased" : "unchanged";

			// 2. Total API calls change
			const totalChange =
				lastRun.totalApis > 0
					? (((currentStats.totalApis - lastRun.totalApis) / lastRun.totalApis) * 100).toFixed(0)
					: "0";
			const totalIcon = totalChange > 0 ? "📈" : totalChange < 0 ? "📉" : "➡️";
			const totalColor = totalChange != 0 ? "🔵" : "⚪";
			const totalText = totalChange > 0 ? "increased" : totalChange < 0 ? "decreased" : "unchanged";

			// 3. Average duration change
			const lastAvgDuration = lastRun.avgDuration || 0;
			const avgDurationChange =
				lastAvgDuration > 0 ? (((currentStats.avgDuration - lastAvgDuration) / lastAvgDuration) * 100).toFixed(0) : "0";
			const avgDurationIcon = avgDurationChange > 0 ? "📈" : avgDurationChange < 0 ? "📉" : "➡️";
			const avgDurationColor = avgDurationChange > 0 ? "🔴" : avgDurationChange < 0 ? "🟢" : "⚪";
			const avgDurationText = avgDurationChange > 0 ? "increased" : avgDurationChange < 0 ? "decreased" : "unchanged";

			comparison = ` | 📅 vs <strong>Previous Run:</strong> ${failColor} Fails ${failIcon}${failChange > 0 ? "+" : ""}${failChange}% ${failText} | ${totalColor} Total ${totalIcon}${totalChange > 0 ? "+" : ""}${totalChange}% ${totalText} | ${avgDurationColor} Avg ${avgDurationIcon}${avgDurationChange > 0 ? "+" : ""}${avgDurationChange}% ${avgDurationText}`;
		}
	}

	insights.push({
		type: failRate < 5 ? "success" : failRate < 15 ? "warning" : "critical",
		icon: failRate < 5 ? "✅" : failRate < 15 ? "⚠️" : "🚨",
		title: "API Health Status",
		message: `${currentStats.totalSuccessful}/${currentStats.totalApis} API calls successful (${successRate}% success) | ${currentStats.totalFailed} failures (${failRate}%) | Avg response: ${formatDuration(currentStats.avgDuration)}${comparison}`,
	});

	// Performance Analysis (always show)
	if (currentStats.slowApis > 0 || currentStats.maxDuration > 60000) {
		insights.push({
			type: "warning",
			icon: "⏱️",
			title: "Performance Alert",
			message: `${currentStats.slowApis} slow API(s) detected (>2 min) | Slowest response: ${formatDuration(currentStats.maxDuration)} | Review performance optimization`,
		});
	} else if (currentStats.avgDuration < 2000) {
		insights.push({
			type: "success",
			icon: "⚡",
			title: "Excellent Performance",
			message: `All APIs responding quickly | Average: ${formatDuration(currentStats.avgDuration)} | Max: ${formatDuration(currentStats.maxDuration)}`,
		});
	}

	// Test Coverage (always show)
	const testsWithFailures = currentStats.failedTests.length;
	const testCoverage =
		currentStats.totalTests > 0
			? (((currentStats.totalTests - testsWithFailures) / currentStats.totalTests) * 100).toFixed(1)
			: 0;

	if (testsWithFailures > 0) {
		insights.push({
			type: testsWithFailures > currentStats.totalTests * 0.3 ? "critical" : "warning",
			icon: "📊",
			title: "Test Coverage Impact",
			message: `${testsWithFailures} out of ${currentStats.totalTests} tests have API failures | ${testCoverage}% tests fully passed | Review failing endpoints`,
		});
	} else if (currentStats.totalTests > 0) {
		insights.push({
			type: "success",
			icon: "🎯",
			title: "Perfect Coverage",
			message: `All ${currentStats.totalTests} tests completed successfully | No API failures detected | System stability confirmed`,
		});
	}

	// If no history, show baseline and return
	if (history.length === 0) {
		insights.push({
			type: "info",
			icon: "ℹ️",
			title: "Baseline Established",
			message: "This is the first API test run. Future runs will show performance trends and comparisons.",
		});
		return insights;
	}

	const lastRun = history[history.length - 1].stats || history[history.length - 1]; // Support both old and new history format (get most recent previous run)

	// 1. API Failure Rate Analysis
	const currentFailRate = currentStats.totalApis > 0 ? (currentStats.totalFailed / currentStats.totalApis) * 100 : 0;
	const lastFailRate = lastRun.totalApis > 0 ? (lastRun.totalFailed / lastRun.totalApis) * 100 : 0;
	const failRateChange = currentFailRate - lastFailRate;

	if (Math.abs(failRateChange) > 5) {
		insights.push({
			type: failRateChange > 0 ? "critical" : "success",
			icon: failRateChange > 0 ? "🚨" : "✅",
			title: "API Failure Rate",
			message: `API failure rate ${failRateChange > 0 ? "increased" : "decreased"} by ${Math.abs(failRateChange).toFixed(1)}% (${currentFailRate.toFixed(1)}% vs ${lastFailRate.toFixed(1)}%)`,
		});
	}

	// 2. Abnormal Failures Spike
	if (currentStats.totalFailed > 0 && lastRun.totalFailed > 0) {
		const failureIncrease = ((currentStats.totalFailed - lastRun.totalFailed) / lastRun.totalFailed) * 100;
		if (failureIncrease > 50) {
			insights.push({
				type: "critical",
				icon: "⚠️",
				title: "Abnormal Failure Spike",
				message: `${currentStats.totalFailed} API calls failed (${failureIncrease.toFixed(1)}% increase) - investigate immediately`,
			});
		}
	}

	// 3. Performance Degradation
	if (currentStats.avgDuration && lastRun.avgDuration) {
		const perfChange = ((currentStats.avgDuration - lastRun.avgDuration) / lastRun.avgDuration) * 100;
		if (Math.abs(perfChange) > 20) {
			insights.push({
				type: perfChange > 0 ? "warning" : "success",
				icon: perfChange > 0 ? "🐌" : "⚡",
				title: "Performance Change",
				message: `Average API response time ${perfChange > 0 ? "increased" : "decreased"} by ${Math.abs(perfChange).toFixed(1)}%`,
			});
		}
	}

	// 4. Slow APIs Alert
	if (currentStats.slowApis > 0) {
		insights.push({
			type: "warning",
			icon: "⏱️",
			title: "Slow APIs Detected",
			message: `${currentStats.slowApis} API call(s) exceeded 2 minutes - review performance`,
		});
	}

	// 5. Widespread Failures Check
	const failedTestCount = currentStats.failedTests.length;
	const failureConcentration = currentStats.totalTests > 0 ? (failedTestCount / currentStats.totalTests) * 100 : 0;

	if (failureConcentration > 30) {
		insights.push({
			type: "warning",
			icon: "📊",
			title: "Widespread Failures",
			message: `${failedTestCount} out of ${currentStats.totalTests} tests have API failures (${failureConcentration.toFixed(1)}%)`,
		});
	}

	// 6. Trend Analysis (last 3 runs)
	if (history.length >= 3) {
		const last3FailRates = history.slice(-3).map((h) => {
			const stats = h.stats || h;
			return stats.totalApis > 0 ? (stats.totalFailed / stats.totalApis) * 100 : 0;
		});
		// For FAILURE rates: decreasing = improving, increasing = declining
		const isImproving = last3FailRates[0] > last3FailRates[1] && last3FailRates[1] > last3FailRates[2];
		const isDeclining = last3FailRates[0] < last3FailRates[1] && last3FailRates[1] < last3FailRates[2];

		if (isImproving) {
			insights.push({
				type: "success",
				icon: "📈",
				title: "Positive Trend",
				message: `API reliability improving over last 3 runs (${last3FailRates[0].toFixed(1)}% → ${last3FailRates[2].toFixed(1)}% failure rate)`,
			});
		} else if (isDeclining) {
			insights.push({
				type: "critical",
				icon: "📉",
				title: "Declining Trend",
				message: `API reliability declining over last 3 runs (${last3FailRates[0].toFixed(1)}% → ${last3FailRates[2].toFixed(1)}% failure rate)`,
			});
		}
	}

	// 7. Time-Based API Failure Patterns
	if (logs && logs.length > 0) {
		const failedApis = logs.filter((log) => log.failedApis && log.failedApis.length > 0);
		const hourlyApiFailures = new Map();

		failedApis.forEach((log) => {
			if (log.failedApis) {
				log.failedApis.forEach((api) => {
					if (api.timestamp) {
						const hour = new Date(api.timestamp).getHours();
						hourlyApiFailures.set(hour, (hourlyApiFailures.get(hour) || 0) + 1);
					}
				});
			}
		});

		const totalApiFailures = Array.from(hourlyApiFailures.values()).reduce((sum, count) => sum + count, 0);
		const peakHours = Array.from(hourlyApiFailures.entries())
			.filter(([hour, count]) => count / totalApiFailures > 0.3)
			.sort((a, b) => b[1] - a[1]);

		if (peakHours.length > 0 && totalApiFailures >= 3) {
			const hourRanges = peakHours
				.map(([hour, count]) => {
					const percentage = ((count / totalApiFailures) * 100).toFixed(0);
					return `${hour}:00-${hour + 1}:00 (${percentage}%)`;
				})
				.join(", ");

			insights.push({
				type: "warning",
				icon: "⏰",
				title: "Time-Based API Failure Pattern",
				message: `${peakHours.reduce((sum, [, count]) => sum + count, 0)} API failures concentrated in: ${hourRanges} - Potential deployment/load issue`,
			});
		}
	}

	// 8. Recurring API Endpoint Instability
	if (logs && logs.length > 0 && history.length >= 3) {
		const endpointFailures = new Map();

		// Collect failures from current run with status codes
		logs.forEach((log) => {
			if (log.failedApis) {
				log.failedApis.forEach((api) => {
					const key = `${api.method}::${api.url}`;
					if (!endpointFailures.has(key)) {
						endpointFailures.set(key, { count: 0, statusCodes: new Set() });
					}
					const data = endpointFailures.get(key);
					data.count += 1;

					// Extract status code from error text
					const statusMatch = api.errorText?.match(/(\d{3})/);
					if (statusMatch) {
						data.statusCodes.add(statusMatch[1]);
					}
				});
			}
		});

		// Check historical failures (last 5 runs)
		const unstableEndpoints = [];
		endpointFailures.forEach((data, endpoint) => {
			let historicalFailures = 0;
			let historicalRuns = 0;

			history.slice(0, 5).forEach((run) => {
				historicalRuns++;
				if (run.logs) {
					run.logs.forEach((log) => {
						if (log.failedApis) {
							log.failedApis.forEach((api) => {
								const key = `${api.method}::${api.url}`;
								if (key === endpoint) {
									historicalFailures++;
								}
							});
						}
					});
				}
			});

			// If endpoint failed in 3+ of last 5 runs
			if (historicalRuns >= 3 && historicalFailures >= 3) {
				const [method, url] = endpoint.split("::");
				const statusCodes = Array.from(data.statusCodes).join(", ");
				unstableEndpoints.push({
					method,
					url: url, // Show full URL without truncation
					failures: historicalFailures,
					runs: historicalRuns,
					statusCodes: statusCodes || "Unknown",
				});
			}
		});

		if (unstableEndpoints.length > 0) {
			const topUnstable = unstableEndpoints.slice(0, 2);
			const endpointList = topUnstable
				.map((e) => `${e.method} ${e.url} (${e.failures}/${e.runs} runs) - Status: ${e.statusCodes}`)
				.join(" | ");

			insights.push({
				type: "critical",
				icon: "🔄",
				title: "Recurring API Endpoint Instability",
				message: `${unstableEndpoints.length} endpoint(s) failing consistently - High priority: ${endpointList}`,
			});
		}
	}

	// 9. API Performance Degradation Trend (enhanced)
	if (history.length >= 3) {
		const last3Runs = history.slice(0, 3);
		const avgDurations = last3Runs
			.map((run) => {
				const stats = run.stats || run;
				return stats.avgDuration || 0;
			})
			.filter((d) => d > 0);

		if (avgDurations.length >= 3) {
			const oldest = avgDurations[avgDurations.length - 1];
			const newest = avgDurations[0];
			const degradation = ((newest - oldest) / oldest) * 100;

			if (degradation > 40) {
				// Find slowest endpoints
				const slowEndpoints = [];
				logs.forEach((log) => {
					if (log.successfulApis) {
						log.successfulApis.forEach((api) => {
							if (api.duration > currentStats.avgDuration * 2) {
								slowEndpoints.push({
									endpoint: `${api.method} ${api.url.substring(0, 50)}`,
									duration: api.duration,
								});
							}
						});
					}
				});

				insights.push({
					type: "warning",
					icon: "⚡",
					title: "API Performance Degradation Trend",
					message: `API response time degraded ${degradation.toFixed(0)}% over last 3 runs | Current avg: ${formatDuration(newest)} vs Baseline: ${formatDuration(oldest)} | ${slowEndpoints.length} slow endpoint(s)`,
				});
			} else if (degradation < -30) {
				insights.push({
					type: "success",
					icon: "⚡",
					title: "API Performance Improvement",
					message: `API response time improved ${Math.abs(degradation).toFixed(0)}% over last 3 runs - Backend optimization working!`,
				});
			}
		}
	}

	// 10. HTTP Status Code Patterns
	if (logs && logs.length > 0) {
		const statusCodes = new Map();

		logs.forEach((log) => {
			if (log.failedApis) {
				log.failedApis.forEach((api) => {
					// Extract status code from error text
					const statusMatch = api.errorText?.match(/(\d{3})/);
					if (statusMatch) {
						const code = statusMatch[1];
						statusCodes.set(code, (statusCodes.get(code) || 0) + 1);
					}
				});
			}
		});

		const criticalErrors = Array.from(statusCodes.entries())
			.filter(([code]) => code.startsWith("5"))
			.reduce((sum, [, count]) => sum + count, 0);

		const clientErrors = Array.from(statusCodes.entries())
			.filter(([code]) => code.startsWith("4"))
			.reduce((sum, [, count]) => sum + count, 0);

		if (criticalErrors > 0) {
			const topErrors = Array.from(statusCodes.entries())
				.filter(([code]) => code.startsWith("5"))
				.sort((a, b) => b[1] - a[1])
				.slice(0, 2)
				.map(([code, count]) => `${code} (${count}x)`)
				.join(", ");

			insights.push({
				type: "critical",
				icon: "🚨",
				title: "Server Error Pattern Detected",
				message: `${criticalErrors} server error(s) detected (5xx) - Backend issue: ${topErrors} - Investigate immediately`,
			});
		} else if (clientErrors > currentStats.totalFailed * 0.5) {
			insights.push({
				type: "warning",
				icon: "⚠️",
				title: "Client Error Pattern",
				message: `${clientErrors} client error(s) (4xx) - Possible test data or authentication issues`,
			});
		}
	}

	return insights;
}

// A test counts as failed when Playwright says so (testStatus, written by the
// fixture), or - for older logs without testStatus - when an HTTP call failed.
// HTTP-only detection misses assertion failures against a healthy 200 response.
const FAILED_TEST_STATUSES = new Set(["failed", "timedOut", "interrupted"]);
function isFailedLog(log) {
	if (log.testStatus) {
		return FAILED_TEST_STATUSES.has(log.testStatus) || (log.failedApis && log.failedApis.length > 0);
	}
	return Boolean(log.failedApis && log.failedApis.length > 0);
}

// Calculate statistics
function calculateStats(logs) {
	const stats = {
		totalTests: logs.length,
		totalApis: 0,
		totalFailed: 0,
		totalSuccessful: 0,
		avgDuration: 0,
		maxDuration: 0,
		slowApis: 0,
		failedTests: [],
	};

	logs.forEach((log) => {
		stats.totalApis += log.summary.totalApis;
		stats.totalFailed += log.summary.totalFailed;
		stats.totalSuccessful += log.summary.totalSuccessful;

		if (log.summary.avgDuration > stats.avgDuration) {
			stats.avgDuration = log.summary.avgDuration;
		}
		if (log.summary.maxDuration > stats.maxDuration) {
			stats.maxDuration = log.summary.maxDuration;
		}

		// Check for slow APIs (>2 min = 120000ms)
		const slowCount = log.successfulApis.filter((api) => api.duration > 120000).length;
		stats.slowApis += slowCount;

		// Track failed tests
		if (isFailedLog(log)) {
			stats.failedTests.push({
				testName: log.testName,
				failedCount: log.failedApis.length,
				failedApis: log.failedApis,
				testStatus: log.testStatus,
				testError: log.testError,
			});
		}
	});

	return stats;
}

// Group slow APIs by endpoint (>2 minutes)
function groupSlowApisByEndpoint(logs) {
	const apiMap = new Map();

	logs.forEach((log) => {
		if (log.successfulApis && log.successfulApis.length > 0) {
			log.successfulApis.forEach((api) => {
				// Check if API is slow (>2 minutes = 120000ms)
				if (api.duration > 120000) {
					const key = `${api.method}::${api.url}`;

					if (!apiMap.has(key)) {
						apiMap.set(key, {
							method: api.method,
							url: api.url,
							totalCalls: 0,
							durations: [],
							slowInTests: [],
						});
					}

					const apiData = apiMap.get(key);
					apiData.totalCalls++;
					apiData.durations.push(api.duration);
					apiData.slowInTests.push({
						testName: log.testName,
						duration: api.duration,
						timestamp: api.timestamp,
					});
				}
			});
		}
	});

	// Convert map to array and calculate averages
	const groupedApis = Array.from(apiMap.values()).map((api) => {
		const avgDuration = api.durations.reduce((a, b) => a + b, 0) / api.durations.length;
		const maxDuration = Math.max(...api.durations);
		return {
			...api,
			avgDuration: avgDuration.toFixed(0),
			maxDuration: maxDuration.toFixed(0),
		};
	});

	// Sort by average duration (slowest first)
	groupedApis.sort((a, b) => parseFloat(b.avgDuration) - parseFloat(a.avgDuration));

	return groupedApis;
}

// Group failed APIs by endpoint (instead of by test)
function groupFailedApisByEndpoint(logs) {
	const apiMap = new Map();

	logs.forEach((log) => {
		if (log.failedApis && log.failedApis.length > 0) {
			log.failedApis.forEach((api) => {
				const key = `${api.method}::${api.url}`;

				if (!apiMap.has(key)) {
					apiMap.set(key, {
						method: api.method,
						url: api.url,
						totalFailures: 0,
						failedInTests: [],
					});
				}

				const apiData = apiMap.get(key);
				apiData.totalFailures++;
				apiData.failedInTests.push({
					testName: log.testName,
					errorText: api.errorText,
					timestamp: api.timestamp,
				});
			});
		}
	});

	// Convert map to array and sort by total failures (most failures first)
	const groupedApis = Array.from(apiMap.values());
	groupedApis.sort((a, b) => b.totalFailures - a.totalFailures);

	return groupedApis;
}

// Compare with previous run (performance diff)
function comparePerformance(currentLogs, history) {
	if (history.length === 0) return [];

	const previousLogs = history[history.length - 1].logs;
	const comparisons = [];

	currentLogs.forEach((currentLog) => {
		const previousLog = previousLogs.find((log) => log.testName === currentLog.testName);

		if (previousLog) {
			const currentAvg = currentLog.summary.avgDuration;
			const previousAvg = previousLog.summary.avgDuration;
			const diff = currentAvg - previousAvg;
			const diffInMinutes = diff / 60000;

			// Only show if difference is > 1 minute
			if (Math.abs(diffInMinutes) > 1) {
				comparisons.push({
					testName: currentLog.testName,
					currentAvg: currentAvg.toFixed(2),
					previousAvg: previousAvg.toFixed(2),
					diff: diff.toFixed(2),
					diffMinutes: diffInMinutes.toFixed(2),
					status: diff > 0 ? "slower" : "faster",
				});
			}
		}
	});

	return comparisons;
}

// Detect API Performance Degradation (specific APIs that got slower)
function detectApiPerformanceDegradation(currentLogs, history) {
	if (history.length === 0) return [];

	const previousLogs = history[history.length - 1].logs;
	const degradedApis = [];

	// Create a map of previous APIs by URL
	const previousApiMap = new Map();
	previousLogs.forEach((log) => {
		log.successfulApis.forEach((api) => {
			const key = `${api.method}::${api.url}`;
			if (!previousApiMap.has(key)) {
				previousApiMap.set(key, []);
			}
			previousApiMap.get(key).push(api.duration);
		});
	});

	// Calculate average duration for each API in previous run
	const previousApiAvg = new Map();
	previousApiMap.forEach((durations, key) => {
		const avg = durations.reduce((a, b) => a + b, 0) / durations.length;
		previousApiAvg.set(key, avg);
	});

	// Compare with current run
	const currentApiMap = new Map();
	currentLogs.forEach((log) => {
		log.successfulApis.forEach((api) => {
			const key = `${api.method}::${api.url}`;
			if (!currentApiMap.has(key)) {
				currentApiMap.set(key, []);
			}
			currentApiMap.get(key).push(api.duration);
		});
	});

	// Find degraded APIs (>60 seconds slower)
	currentApiMap.forEach((durations, key) => {
		const currentAvg = durations.reduce((a, b) => a + b, 0) / durations.length;
		const previousAvg = previousApiAvg.get(key);

		if (previousAvg) {
			const diff = currentAvg - previousAvg;
			const diffInSeconds = diff / 1000;

			// Alert if API is 60+ seconds slower
			if (diffInSeconds >= 60) {
				const [method, url] = key.split("::");
				degradedApis.push({
					method,
					url,
					previousAvg: previousAvg.toFixed(0),
					currentAvg: currentAvg.toFixed(0),
					diff: diff.toFixed(0),
					diffInSeconds: diffInSeconds.toFixed(1),
					callCount: durations.length,
				});
			}
		}
	});

	// Sort by difference (worst first)
	degradedApis.sort((a, b) => parseFloat(b.diff) - parseFloat(a.diff));

	return degradedApis;
}

// Generate HTML report
function generateHtmlReport(
	logs,
	stats,
	comparisons,
	timestamp,
	history,
	degradedApis = [],
	groupedFailedApis = [],
	groupedSlowApis = [],
	aiInsights = []
) {
	// Get branding colors from config
	const primaryColor = CONFIG.branding?.primaryColor || "#667eea";
	const secondaryColor = CONFIG.branding?.secondaryColor || "#f59e0b";
	// Create darker shade for gradient end
	const primaryColorDark = darkenColor(primaryColor, 15);
	const secondaryColorDark = darkenColor(secondaryColor, 15);

	const html = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${CONFIG.general.reportTitle} - API Tests</title>
    <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 640 480'%3E%3Cellipse cx='80' cy='60' rx='55' ry='45' fill='%23e9b00f'/%3E%3Cellipse cx='350' cy='60' rx='50' ry='50' fill='%23e9b00f'/%3E%3Cellipse cx='135' cy='160' rx='45' ry='35' fill='%23e9b00f'/%3E%3Cellipse cx='243' cy='160' rx='40' ry='30' fill='%23e9b00f'/%3E%3Cellipse cx='353' cy='160' rx='40' ry='30' fill='%23e9b00f'/%3E%3Cellipse cx='570' cy='160' rx='50' ry='35' fill='%23e9b00f'/%3E%3Cellipse cx='260' cy='230' rx='35' ry='25' fill='%23e9b00f'/%3E%3Cellipse cx='365' cy='230' rx='35' ry='25' fill='%23e9b00f'/%3E%3Cellipse cx='445' cy='230' rx='35' ry='25' fill='%23e9b00f'/%3E%3Cellipse cx='535' cy='230' rx='35' ry='25' fill='%23e9b00f'/%3E%3Cellipse cx='195' cy='280' rx='30' ry='20' fill='%23e9b00f'/%3E%3Cellipse cx='273' cy='280' rx='25' ry='20' fill='%23e9b00f'/%3E%3Cellipse cx='355' cy='280' rx='25' ry='20' fill='%23e9b00f'/%3E%3Cellipse cx='505' cy='280' rx='30' ry='20' fill='%23e9b00f'/%3E%3Cellipse cx='215' cy='310' rx='25' ry='18' fill='%23e9b00f'/%3E%3Cellipse cx='285' cy='310' rx='20' ry='15' fill='%23e9b00f'/%3E%3Cellipse cx='420' cy='310' rx='25' ry='18' fill='%23e9b00f'/%3E%3Cellipse cx='485' cy='310' rx='25' ry='18' fill='%23e9b00f'/%3E%3Cellipse cx='230' cy='340' rx='20' ry='15' fill='%23e9b00f'/%3E%3Cellipse cx='350' cy='340' rx='20' ry='15' fill='%23e9b00f'/%3E%3Cellipse cx='415' cy='340' rx='20' ry='15' fill='%23e9b00f'/%3E%3Cellipse cx='350' cy='365' rx='18' ry='12' fill='%23e9b00f'/%3E%3C/svg%3E">
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif;
            background: #f5f5f5;
            margin: 0;
            padding: 0;
        }
        .container { 
            max-width: 100%; 
            margin: 0;
            display: flex;
            flex-direction: column;
            height: 100vh;
        }
        .main-content {
            display: flex;
            flex: 1;
            overflow: hidden;
        }
        .header {
            background: linear-gradient(135deg, ${primaryColor} 0%, ${primaryColorDark} 100%);
            color: white;
            padding: 15px 30px;
            border-radius: 8px;
            margin-bottom: 15px;
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        }
        .header h1 { 
            font-size: 24px; 
            margin: 0;
            display: flex; 
            align-items: center; 
            gap: 12px;
        }
        .header-logo {
            width: 32px;
            height: 32px;
            flex-shrink: 0;
        }
        
        .stats-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
            gap: 12px;
            margin-bottom: 15px;
        }
        .stat-card {
            background: white;
            padding: 12px 15px;
            border-radius: 6px;
            box-shadow: 0 1px 3px rgba(0,0,0,0.1);
        }
        .stat-card h3 { font-size: 12px; color: #666; margin-bottom: 6px; font-weight: 500; }
        .stat-card .value { font-size: 22px; font-weight: bold; color: #333; }
        .stat-card.success .value { color: #10b981; }
        .stat-card.error .value { color: #ef4444; }
        .stat-card.warning .value { color: ${secondaryColor}; }
        
        .section {
            background: white;
            padding: 25px;
            border-radius: 8px;
            margin-bottom: 20px;
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        }
        .section h2 {
            font-size: 20px;
            margin-bottom: 15px;
            padding-bottom: 10px;
            border-bottom: 2px solid #f0f0f0;
        }
        
        .test-item {
            padding: 15px;
            border: 1px solid #e5e7eb;
            border-radius: 6px;
            margin-bottom: 10px;
            background: #fafafa;
        }
        .test-item h4 {
            font-size: 14px;
            color: #333;
            margin-bottom: 10px;
        }
        
        /* Collapsible styles */
        details {
            margin-bottom: 10px;
        }
        details summary {
            cursor: pointer;
            user-select: none;
            padding: 15px;
            border: 1px solid #e5e7eb;
            border-radius: 6px;
            background: #fafafa;
            list-style: none;
            transition: all 0.2s ease;
        }
        details summary::-webkit-details-marker {
            display: none;
        }
        details summary:hover {
            background: #f5f5f5;
            border-color: #d1d5db;
        }
        details[open] summary {
            border-bottom-left-radius: 0;
            border-bottom-right-radius: 0;
            border-bottom-color: transparent;
            background: #fef2f2;
        }
        details summary::before {
            content: "▶";
            display: inline-block;
            margin-right: 8px;
            transition: transform 0.2s ease;
            color: #ef4444;
            font-size: 12px;
        }
        details[open] summary::before {
            transform: rotate(90deg);
        }
        details summary .summary-title {
            display: inline-flex;
            align-items: center;
            gap: 10px;
            font-size: 14px;
            font-weight: 500;
            color: #333;
        }
        details summary .summary-count {
            display: inline-block;
            padding: 2px 8px;
            background: #fee2e2;
            color: #dc2626;
            border-radius: 12px;
            font-size: 12px;
            font-weight: 600;
        }
        .details-content {
            padding: 15px;
            border: 1px solid #e5e7eb;
            border-top: none;
            border-bottom-left-radius: 6px;
            border-bottom-right-radius: 6px;
            background: white;
        }
        
        /* Nested collapsible for API endpoints */
        details details {
            margin-bottom: 8px;
        }
        details details summary {
            padding: 10px 12px;
            background: #fff;
            border: 1px solid #fecaca;
            font-size: 13px;
        }
        details details summary:hover {
            background: #fef2f2;
        }
        details details[open] summary {
            background: #fef2f2;
            border-bottom-color: #fecaca;
        }
        details details summary::before {
            content: "▶";
            font-size: 10px;
            color: #dc2626;
        }
        details details summary .endpoint-info {
            display: flex;
            align-items: center;
            gap: 8px;
            flex-wrap: wrap;
        }
        details details summary .method-badge {
            padding: 2px 6px;
            background: #1e40af;
            color: white;
            border-radius: 3px;
            font-size: 11px;
            font-weight: 700;
        }
        details details summary .method-badge.get { background: #10b981; }
        details details summary .method-badge.post { background: ${secondaryColor}; }
        details details summary .method-badge.put { background: #3b82f6; }
        details details summary .method-badge.patch { background: #8b5cf6; }
        details details summary .method-badge.delete { background: #ef4444; }
        details details summary .url-text {
            color: #374151;
            word-break: break-all;
            flex: 1;
        }
        details details summary .count-badge {
            padding: 2px 8px;
            background: #fee2e2;
            color: #dc2626;
            border-radius: 12px;
            font-size: 11px;
            font-weight: 600;
            white-space: nowrap;
        }
        .details-content .details-content {
            padding: 10px;
            background: #fafafa;
        }
        .error-instance {
            padding: 8px 10px;
            background: white;
            border-left: 2px solid #ef4444;
            margin-bottom: 6px;
            font-size: 12px;
            color: #6b7280;
        }
        .error-instance .error-text {
            color: #dc2626;
            font-weight: 500;
        }
        .error-instance .timestamp {
            color: #9ca3af;
            font-size: 11px;
            margin-left: 8px;
        }
        
        .api-list {
            margin-top: 10px;
            padding-left: 15px;
        }
        .api-item {
            padding: 8px;
            background: white;
            border-left: 3px solid #ef4444;
            margin-bottom: 8px;
            font-size: 13px;
        }
        .api-item.slow {
            border-left-color: ${secondaryColor};
        }
        
        .comparison-item {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 15px;
            border: 1px solid #e5e7eb;
            border-radius: 6px;
            margin-bottom: 10px;
        }
        .comparison-item.slower {
            background: #fef2f2;
            border-color: #fecaca;
        }
        .comparison-item.faster {
            background: #f0fdf4;
            border-color: #bbf7d0;
        }
        .comparison-item .test-name {
            flex: 1;
            font-size: 14px;
            color: #333;
        }
        .comparison-item .perf-diff {
            font-size: 16px;
            font-weight: bold;
            padding: 5px 10px;
            border-radius: 4px;
        }
        .comparison-item.slower .perf-diff {
            color: #dc2626;
            background: #fee2e2;
        }
        .comparison-item.faster .perf-diff {
            color: #16a34a;
            background: #dcfce7;
        }
        
        .empty-state {
            text-align: center;
            padding: 40px;
            color: #9ca3af;
        }
        .empty-state svg {
            width: 64px;
            height: 64px;
            margin-bottom: 15px;
            opacity: 0.5;
        }
        
        .badge {
            display: inline-block;
            padding: 4px 8px;
            border-radius: 4px;
            font-size: 12px;
            font-weight: 600;
            margin-left: 10px;
        }
        .badge.error { background: #fee2e2; color: #dc2626; }
        .badge.warning { background: #fef3c7; color: ${secondaryColorDark}; }
        
        .history-table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 15px;
        }
        .history-table th {
            background: #f9fafb;
            padding: 12px;
            text-align: left;
            font-size: 13px;
            font-weight: 600;
            color: #374151;
            border-bottom: 2px solid #e5e7eb;
        }
        .history-table td {
            padding: 12px;
            border-bottom: 1px solid #e5e7eb;
            font-size: 13px;
            color: #6b7280;
        }
        .history-table tbody tr:hover {
            background: #f9fafb;
        }
        .history-table .current-run {
            background: #eff6ff;
            font-weight: 600;
        }
        .history-table .current-run td {
            color: #1e40af;
        }
        .trend-indicator {
            display: inline-block;
            margin-left: 8px;
            font-size: 14px;
        }
        .trend-up { color: #dc2626; }
        .trend-down { color: #16a34a; }
        .trend-same { color: #6b7280; }
        
        /* Filter Styles */
        .filter-container {
            background: #f9fafb;
            padding: 15px;
            border-radius: 6px;
            margin-bottom: 15px;
            display: flex;
            gap: 15px;
            align-items: center;
            flex-wrap: wrap;
        }
        .filter-input {
            flex: 1;
            min-width: 250px;
            padding: 10px 15px;
            border: 1px solid #d1d5db;
            border-radius: 6px;
            font-size: 14px;
            font-family: inherit;
        }
        .filter-input:focus {
            outline: none;
            border-color: ${primaryColor};
            box-shadow: 0 0 0 3px ${hexToRgba(primaryColor, 0.1)};
        }
        .filter-label {
            font-size: 13px;
            font-weight: 600;
            color: #374151;
        }
        .filter-select {
            padding: 8px 12px;
            border: 1px solid #d1d5db;
            border-radius: 6px;
            font-size: 13px;
            background: white;
            cursor: pointer;
        }
        .filter-select:focus {
            outline: none;
            border-color: ${primaryColor};
            box-shadow: 0 0 0 3px ${hexToRgba(primaryColor, 0.1)};
        }
        .clear-filter-btn {
            padding: 8px 16px;
            background: ${primaryColor};
            color: white;
            border: none;
            border-radius: 6px;
            cursor: pointer;
            font-size: 13px;
            font-weight: 600;
            transition: background 0.2s;
        }
        .clear-filter-btn:hover {
            background: ${primaryColorDark};
        }
        .table-container {
            overflow-x: auto;
        }
        .data-table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 15px;
            background: white;
        }
        .data-table th {
            background: #f9fafb;
            padding: 12px;
            text-align: left;
            font-size: 13px;
            font-weight: 600;
            color: #374151;
            border-bottom: 2px solid #e5e7eb;
            position: sticky;
            top: 0;
            z-index: 10;
        }
        .data-table td {
            padding: 12px;
            border-bottom: 1px solid #e5e7eb;
            font-size: 13px;
            color: #6b7280;
        }
        .data-table tbody tr {
            transition: background 0.15s;
        }
        .data-table tbody tr:hover {
            background: #f9fafb;
        }
        .test-row-expandable {
            cursor: pointer;
        }
        .expanded-row {
            background: #fef2f2 !important;
        }
        .api-details-cell {
            padding: 0 !important;
        }
        .api-details-container {
            padding: 15px 20px;
            background: #fafafa;
            border-top: 1px solid #fee2e2;
        }
        .api-detail-item {
            padding: 10px;
            background: white;
            border-left: 3px solid #ef4444;
            margin-bottom: 8px;
            font-size: 12px;
        }
        .api-detail-item.success {
            border-left-color: #10b981;
        }
        .api-detail-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 5px;
        }
        .api-method {
            padding: 2px 6px;
            border-radius: 3px;
            font-size: 11px;
            font-weight: 700;
            color: white;
        }
        .api-method.get { background: #10b981; }
        .api-method.post { background: ${secondaryColor}; }
        .api-method.put { background: #3b82f6; }
        .api-method.patch { background: #8b5cf6; }
        .api-method.delete { background: #ef4444; }
        .expand-icon {
            transition: transform 0.2s;
            display: inline-block;
            margin-right: 8px;
            font-size: 12px;
            color: ${primaryColor};
        }
        .expand-icon.expanded {
            transform: rotate(90deg);
        }
        
        /* Tab Navigation Styles */
        .tabs-container {
            background: white;
            border-radius: 8px;
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
            margin-bottom: 20px;
            overflow: hidden;
        }
        /* Sidebar Navigation */
        .sidebar {
            width: 192px;
            background: #ffffff;
            border-right: 1px solid #e2e8f0;
            display: flex;
            flex-direction: column;
			transition: width 0.2s ease;
        }
		.sidebar.collapsed {
			width: 64px;
		}
		.sidebar.collapsed .sidebar-header,
		.sidebar.collapsed .tab-button span:not(.tab-icon),
		.sidebar.collapsed .sidebar-collapse-text {
			display: none;
		}
		.sidebar.collapsed .tab-button {
			justify-content: center;
		}
		.sidebar-nav {
			overflow-y: auto;
		}
		.sidebar-footer {
			padding: 10px;
			border-top: 1px solid #f1f5f9;
		}
		.sidebar-collapse-btn {
			width: 100%;
			padding: 10px 12px;
			border: none;
			border-radius: 10px;
			background: transparent;
			cursor: pointer;
			font-size: 13px;
			font-weight: 600;
			color: #6b7280;
			transition: all 0.2s ease;
			display: flex;
			align-items: center;
			gap: 12px;
			text-align: left;
		}
		.sidebar-collapse-btn:hover {
			color: #1f2937;
			background: #f8fafc;
		}
		.sidebar.collapsed .sidebar-collapse-btn {
			justify-content: center;
		}
		.sidebar.collapsed .sidebar-collapse-icon {
			transform: rotate(180deg);
		}
        .sidebar-header {
            padding: 14px 14px 10px;
            border-bottom: 1px solid #f1f5f9;
            background: #ffffff;
        }
        .sidebar-header h3 {
            font-size: 11px;
            font-weight: 700;
            color: #94a3b8;
            text-transform: uppercase;
            letter-spacing: 0.8px;
            margin: 0;
        }
        .sidebar-nav {
            flex: 1;
            padding: 10px;
        }
        .tab-button {
            width: 100%;
            padding: 10px 12px;
            margin-bottom: 4px;
            border: none;
            border-radius: 10px;
            background: transparent;
            cursor: pointer;
            font-size: 13px;
            font-weight: 600;
            color: #6b7280;
            transition: all 0.2s ease;
            display: flex;
            align-items: center;
            gap: 12px;
            text-align: left;
        }
        .tab-button:hover {
            color: #1f2937;
            background: #f8fafc;
        }
        .tab-button.active {
            color: #4f46e5;
            background: rgba(79, 70, 229, 0.1);
            font-weight: 600;
        }
        .tab-icon {
            width: 32px;
            height: 32px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            border-radius: 8px;
            background: #f1f5f9;
            color: #475569;
            font-size: 15px;
            text-align: center;
            flex-shrink: 0;
        }
        .tab-button.active .tab-icon {
            background: rgba(79, 70, 229, 0.16);
            color: #4f46e5;
        }
        .tab-button span:not(.tab-icon):not(.badge):not(.tab-badge) {
            font-size: 13px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .sidebar-nav .badge,
        .sidebar-nav .tab-badge {
            margin-left: auto;
            min-width: 22px;
            height: 22px;
            padding: 0 7px;
            border-radius: 999px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 11px;
            font-weight: 700;
            background: #e2e8f0;
            color: #64748b;
        }
        .tab-button.active .badge,
        .tab-button.active .tab-badge {
            background: rgba(79, 70, 229, 0.16);
            color: #4f46e5;
        }
        .content-area {
            flex: 1;
            overflow-y: auto;
            background: #f5f5f5;
        }
        .tab-badge {
            display: inline-block;
            padding: 2px 8px;
            border-radius: 12px;
            font-size: 11px;
            font-weight: 700;
        }
        .tab-badge.error {
            background: #fee2e2;
            color: #dc2626;
        }
        .tab-badge.warning {
            background: #fef3c7;
            color: ${secondaryColorDark};
        }
        .tab-badge.info {
            background: #e0e7ff;
            color: #4338ca;
        }
        .tab-badge.success {
            background: #dcfce7;
            color: #16a34a;
        }
        .tab-content {
            display: none;
            padding: 30px;
            animation: fadeIn 0.3s ease-in;
        }
        .tab-content.active {
            display: block;
        }
        @keyframes fadeIn {
            from { opacity: 0; transform: translateY(10px); }
            to { opacity: 1; transform: translateY(0); }
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="main-content">
            <!-- Sidebar Navigation -->
            <div class="sidebar" id="sidebar">
                <div class="sidebar-header">
                    <h3>Navigation</h3>
                </div>
                <div class="sidebar-nav">
                    <button class="tab-button active" onclick="switchTab('overview')" title="Quick summary of current test execution">
                        <span class="tab-icon">📊</span>
                        <span>Overview</span>
                    </button>
                    <button class="tab-button" onclick="switchTab('insights')" title="AI-powered quality insights and predictions">
                        <span class="tab-icon">🤖</span>
                        <span>Release Readiness</span>
                        <span class="badge info" style="margin-left: auto;">${aiInsights.length}</span>
                    </button>
                    ${
											history.length > 1
												? `
                    <button class="tab-button" onclick="switchTab('trends')" title="Historical performance analysis with interactive charts">
                        <span class="tab-icon">📊</span>
                        <span>Trends</span>
                    </button>
                    `
												: ""
										}
                    <button class="tab-button" onclick="switchTab('failedApis')" title="${
											groupedFailedApis.length > 0
												? `${groupedFailedApis.length} API endpoint${groupedFailedApis.length > 1 ? "s" : ""} failed - Click to see details`
												: "All API calls passed successfully"
										}">
                        <span class="tab-icon">❌</span>
                        <span>Failed</span>
                        ${groupedFailedApis.length > 0 ? `<span class="tab-badge error" style="margin-left: auto;">${groupedFailedApis.length}</span>` : ""}
                    </button>
                    <button class="tab-button" onclick="switchTab('slowApis')" title="${
											groupedSlowApis.length > 0
												? `${groupedSlowApis.length} API${groupedSlowApis.length > 1 ? "s" : ""} took more than 2 minutes to respond`
												: "All API calls completed in under 2 minutes"
										}">
                        <span class="tab-icon">🐌</span>
                        <span>Slow</span>
                        ${groupedSlowApis.length > 0 ? `<span class="tab-badge warning" style="margin-left: auto;">${groupedSlowApis.length}</span>` : ""}
                    </button>
                    <button class="tab-button" onclick="switchTab('performance')" title="${
											degradedApis.length > 0 || comparisons.length > 0
												? `${degradedApis.length + comparisons.length} performance issue${degradedApis.length + comparisons.length > 1 ? "s" : ""} detected`
												: "All APIs are performing well compared to previous runs"
										}">
                        <span class="tab-icon">⚡</span>
                        <span>Performance</span>
                        ${degradedApis.length > 0 || comparisons.length > 0 ? `<span class="tab-badge warning" style="margin-left: auto;">${degradedApis.length + comparisons.length}</span>` : ""}
                    </button>
                    ${
											history.length > 0
												? `
                    <button class="tab-button" onclick="switchTab('history')" title="Last ${CONFIG.history.maxAPIReportHistory} runs (${CONFIG.history.retentionDays} days) execution history with trend indicators">
                        <span class="tab-icon">📚</span>
                        <span>History</span>
                        <span class="tab-badge info" style="margin-left: auto;">${history.length}</span>
                    </button>
                    `
												: ""
										}
                    <button class="tab-button" onclick="switchTab('allTests')" title="View all ${logs.length} test${logs.length > 1 ? "s" : ""} with detailed API call information">
                        <span class="tab-icon">🧪</span>
                        <span>All Tests</span>
                        <span class="tab-badge success" style="margin-left: auto;">${logs.length}</span>
                    </button>
                </div>
                <div class="sidebar-footer">
                    <button class="sidebar-collapse-btn" onclick="toggleSidebar()" title="Collapse">
                        <span class="tab-icon sidebar-collapse-icon">«</span>
                        <span class="sidebar-collapse-text">Collapse</span>
                    </button>
                </div>
            </div>
            
            <!-- Content Area -->
            <div class="content-area">
            
            <!-- Overview Tab -->
            <div id="overviewTab" class="tab-content active">
                <h2 style="margin-top: 0; font-size: 16px;">📊 Test Execution Overview</h2>
                <p style="color: #666; font-size: 11px; margin-bottom: 12px;">API calls captured during UI tests are not API test results</p>
                
                ${
									aiInsights.length > 0
										? `
                <!-- Quick Health Status (Overview only) -->
                <div style="background: linear-gradient(135deg, ${primaryColor} 0%, ${primaryColorDark} 100%); padding: 12px 15px; border-radius: 8px; margin-bottom: 15px; box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);">
                    <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
                        <div style="display: flex; align-items: center;">
                            <span style="font-size: 18px; margin-right: 8px;">🤖</span>
                            <h3 style="color: white; margin: 0; font-size: 15px; font-weight: 600;">API Health Status</h3>
                        </div>
                        <button onclick="switchTab('insights')" style="
                            background: linear-gradient(135deg, #10b981 0%, #059669 50%, #047857 100%);
                            color: white;
                            border: 2px solid rgba(16, 185, 129, 0.5);
                            padding: 8px 16px;
                            border-radius: 8px;
                            font-size: 12px;
                            font-weight: 700;
                            cursor: pointer;
                            transition: all 0.3s ease;
                            box-shadow: 0 0 15px rgba(16, 185, 129, 0.4), 0 0 30px rgba(16, 185, 129, 0.2);
                            text-shadow: 0 0 10px rgba(16, 185, 129, 0.8);
                            animation: matrixPulse 2s infinite;
                            letter-spacing: 0.5px;
                        " onmouseover="this.style.transform='scale(1.05)'; this.style.boxShadow='0 0 25px rgba(16, 185, 129, 0.6), 0 0 50px rgba(16, 185, 129, 0.4)'" onmouseout="this.style.transform='scale(1)'; this.style.boxShadow='0 0 15px rgba(16, 185, 129, 0.4), 0 0 30px rgba(16, 185, 129, 0.2)'">
                            🤖 View All ${aiInsights.length} Insights →
                        </button>
                        <style>
                            @keyframes matrixPulse {
                                0%, 100% { opacity: 1; }
                                50% { opacity: 0.85; }
                            }
                        </style>
                    </div>
                    <div style="background: rgba(255, 255, 255, 0.1); backdrop-filter: blur(10px); border-radius: 6px; padding: 10px;">
                        ${(() => {
													// Show only the first insight (API Health Status) in Overview
													const firstInsight = aiInsights[0];
													let bgColor, borderColor, textColor;
													switch (firstInsight.type) {
														case "critical":
															bgColor = "rgba(239, 68, 68, 0.15)";
															borderColor = "#ef4444";
															textColor = "#fee2e2";
															break;
														case "warning":
															bgColor = "rgba(251, 191, 36, 0.15)";
															borderColor = "#fbbf24";
															textColor = "#fef3c7";
															break;
														case "success":
															bgColor = "rgba(34, 197, 94, 0.15)";
															borderColor = "#22c55e";
															textColor = "#dcfce7";
															break;
														default:
															bgColor = "rgba(59, 130, 246, 0.15)";
															borderColor = "#3b82f6";
															textColor = "#dbeafe";
													}

													return `
                        <div style="background: ${bgColor}; border-left: 2px solid ${borderColor}; padding: 8px 10px; border-radius: 4px;">
                            <div style="display: flex; align-items: start;">
                                <span style="font-size: 16px; margin-right: 8px;">${firstInsight.icon}</span>
                                <div style="flex: 1;">
                                    <div style="color: ${textColor}; font-weight: 600; font-size: 13px; margin-bottom: 2px;">${firstInsight.title}</div>
                                    <div style="color: ${textColor}; font-size: 12px; opacity: 0.95; line-height: 1.4;">${firstInsight.message}</div>
                                </div>
                            </div>
                        </div>
                    `;
												})()}
                    </div>
                </div>
                `
										: ""
								}
                
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; margin-bottom: 15px;">
                    <div style="background: linear-gradient(135deg, ${primaryColor} 0%, ${primaryColorDark} 100%); color: white; padding: 12px 15px; border-radius: 6px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
                        <div style="font-size: 10px; opacity: 0.9; margin-bottom: 4px;">Total Tests Executed</div>
                        <div style="font-size: 24px; font-weight: bold;">${stats.totalTests}</div>
                    </div>
                    
                    <div style="background: linear-gradient(135deg, #10b981 0%, #059669 100%); color: white; padding: 12px 15px; border-radius: 6px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
                        <div style="font-size: 10px; opacity: 0.9; margin-bottom: 4px;">✅ Successful API Calls</div>
                        <div style="font-size: 24px; font-weight: bold;">${stats.totalSuccessful}</div>
                        <div style="font-size: 9px; opacity: 0.8; margin-top: 2px;">${((stats.totalSuccessful / stats.totalApis) * 100).toFixed(1)}% success rate</div>
                    </div>
                    
                    <div style="background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%); color: white; padding: 12px 15px; border-radius: 6px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
                        <div style="font-size: 10px; opacity: 0.9; margin-bottom: 4px;">❌ Failed API Calls</div>
                        <div style="font-size: 24px; font-weight: bold;">${stats.totalFailed}</div>
                        <div style="font-size: 9px; opacity: 0.8; margin-top: 2px;">${((stats.totalFailed / stats.totalApis) * 100).toFixed(1)}% failure rate</div>
                    </div>
                    
                    <div style="background: linear-gradient(135deg, ${secondaryColor} 0%, ${secondaryColorDark} 100%); color: white; padding: 12px 15px; border-radius: 6px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
                        <div style="font-size: 10px; opacity: 0.9; margin-bottom: 4px;">⏱️ Average Duration</div>
                        <div style="font-size: 24px; font-weight: bold;">${formatDuration(stats.avgDuration)}</div>
                        <div style="font-size: 9px; opacity: 0.8; margin-top: 2px;">Max: ${formatDuration(stats.maxDuration)}</div>
                    </div>
                </div>
                
                ${
									stats.failedTests.length > 0
										? `
                <div style="background: #fef2f2; border-left: 3px solid #ef4444; padding: 12px 15px; border-radius: 6px; margin-bottom: 15px;">
                    <h3 style="color: #dc2626; margin-bottom: 8px; font-size: 13px;">⚠️ ${stats.failedTests.length} failed test${stats.failedTests.length > 1 ? "s" : ""}${stats.failedTests.length > 5 ? " (top 5 shown)" : ""}</h3>
                    <div style="display: flex; flex-direction: column; gap: 6px;">
                        ${stats.failedTests
													.sort((a, b) => b.failedCount - a.failedCount)
													.slice(0, 5)
													.map(
														(test) => `
                            <div style="background: white; padding: 8px 10px; border-radius: 4px;">
                                <div style="font-weight: 600; color: #374151; margin-bottom: 2px; font-size: 11px;">${test.testName}</div>
                                <div style="color: #dc2626; font-size: 10px;">${test.failedCount > 0 ? `${test.failedCount} API call${test.failedCount > 1 ? "s" : ""} failed` : "Test failed (assertion/timeout) - HTTP calls succeeded"}</div>
                            </div>
                        `
													)
													.join("")}
                        ${stats.failedTests.length > 5 ? `<div style="color: #6b7280; font-size: 10px; text-align: center; padding: 6px;">... and ${stats.failedTests.length - 5} more</div>` : ""}
                    </div>
                </div>
                `
										: `
                <div style="background: #f0fdf4; border-left: 3px solid #10b981; padding: 12px 15px; border-radius: 6px; margin-bottom: 15px;">
                    <h3 style="color: #16a34a; margin: 0; font-size: 13px;">✅ All Tests Passed!</h3>
                    <p style="color: #6b7280; margin-top: 6px; margin-bottom: 0; font-size: 11px;">No API or test failures detected in this test run.</p>
                </div>
                `
								}
                
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px;">
                    <div style="background: white; border: 1px solid #e5e7eb; padding: 12px 15px; border-radius: 6px;">
                        <div style="font-size: 10px; color: #6b7280; margin-bottom: 4px;">Total API Calls</div>
                        <div style="font-size: 20px; font-weight: bold; color: #374151;">${stats.totalApis}</div>
                    </div>
                    
                    <div style="background: white; border: 1px solid #e5e7eb; padding: 12px 15px; border-radius: 6px;">
                        <div style="font-size: 10px; color: #6b7280; margin-bottom: 4px;">🐌 Slow APIs (>2min)</div>
                        <div style="font-size: 20px; font-weight: bold; color: ${secondaryColor};">${stats.slowApis}</div>
                    </div>
                    
                    ${
											groupedFailedApis.length > 0
												? `
                    <div style="background: white; border: 1px solid #e5e7eb; padding: 12px 15px; border-radius: 6px;">
                        <div style="font-size: 10px; color: #6b7280; margin-bottom: 4px;">Unique Failed Endpoints</div>
                        <div style="font-size: 20px; font-weight: bold; color: #dc2626;">${groupedFailedApis.length}</div>
                    </div>
                    `
												: ""
										}
                </div>
            </div>
            
            <!-- Trends Tab -->
            ${
							history.length > 1
								? `
            <div id="trendsTab" class="tab-content">
                <h2 style="margin-top: 0;">📈 Performance Trends</h2>
                <p style="color: #666; font-size: 13px; margin-bottom: 20px;">Historical analysis of test execution metrics</p>
                
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 20px;">
                    <!-- API Calls Trend Chart -->
                    <div style="background: white; border: 1px solid #e5e7eb; padding: 20px; border-radius: 8px;">
                        <h3 style="font-size: 16px; margin-bottom: 15px; color: #374151;">📊 API Calls Over Time</h3>
                        <canvas id="apiCallsChart" style="max-height: 250px;"></canvas>
                    </div>
                    
                    <!-- Success vs Failed Chart -->
                    <div style="background: white; border: 1px solid #e5e7eb; padding: 20px; border-radius: 8px;">
                        <h3 style="font-size: 16px; margin-bottom: 15px; color: #374151;">✅❌ Success vs Failed APIs</h3>
                        <canvas id="successFailChart" style="max-height: 250px;"></canvas>
                    </div>
                    
                    <!-- Execution Time Trend -->
                    <div style="background: white; border: 1px solid #e5e7eb; padding: 20px; border-radius: 8px;">
                        <h3 style="font-size: 16px; margin-bottom: 15px; color: #374151;">⏱️ Average Execution Time</h3>
                        <canvas id="executionTimeChart" style="max-height: 250px;"></canvas>
                    </div>
                    
                    <!-- Slow APIs Trend -->
                    <div style="background: white; border: 1px solid #e5e7eb; padding: 20px; border-radius: 8px;">
                        <h3 style="font-size: 16px; margin-bottom: 15px; color: #374151;">🐌 Slow APIs Trend (>2min)</h3>
                        <canvas id="slowApisChart" style="max-height: 250px;"></canvas>
                    </div>
                </div>
            </div>
            `
								: ""
						}
            
            <!-- Quality Insights Tab -->
            <div id="insightsTab" class="tab-content">
                <h2 style="margin-top: 0;">🤖 Quality Trend Analysis & Predictive Insights</h2>
                <p style="color: #666; font-size: 13px; margin-bottom: 15px;">AI-powered analysis of API patterns, trends, and predictive failure insights</p>
                
                ${
									aiInsights.length > 0
										? `
                <div style="background: linear-gradient(135deg, ${primaryColor} 0%, ${primaryColorDark} 100%); padding: 15px; border-radius: 8px; box-shadow: 0 2px 6px rgba(0, 0, 0, 0.15);">
                    <div style="display: flex; align-items: center; margin-bottom: 12px;">
                        <span style="font-size: 20px; margin-right: 10px;">🤖</span>
                        <h3 style="color: white; margin: 0; font-size: 16px; font-weight: 700;">Insights & Recommendations</h3>
                        <span style="margin-left: auto; background: rgba(255, 255, 255, 0.2); color: white; padding: 4px 10px; border-radius: 12px; font-size: 11px; font-weight: 600;">${aiInsights.length} Insights</span>
                    </div>
                    
                    <div style="background: rgba(255, 255, 255, 0.1); backdrop-filter: blur(10px); border-radius: 6px; padding: 12px;">
                        ${aiInsights
													.map((insight, index) => {
														let bgColor, borderColor, textColor;
														switch (insight.type) {
															case "critical":
																bgColor = "rgba(239, 68, 68, 0.15)";
																borderColor = "#ef4444";
																textColor = "#fee2e2";
																break;
															case "warning":
																bgColor = "rgba(251, 191, 36, 0.15)";
																borderColor = "#fbbf24";
																textColor = "#fef3c7";
																break;
															case "success":
																bgColor = "rgba(34, 197, 94, 0.15)";
																borderColor = "#22c55e";
																textColor = "#dcfce7";
																break;
															default:
																bgColor = "rgba(59, 130, 246, 0.15)";
																borderColor = "#3b82f6";
																textColor = "#dbeafe";
														}

														return `
                        <div style="background: ${bgColor}; border-left: 3px solid ${borderColor}; padding: 12px 14px; border-radius: 6px; margin-bottom: 10px;">
                            <div style="display: flex; align-items: start;">
                                <span style="font-size: 18px; margin-right: 10px; flex-shrink: 0;">${insight.icon}</span>
                                <div style="flex: 1;">
                                    <div style="color: ${textColor}; font-weight: 700; font-size: 14px; margin-bottom: 4px;">
                                        ${index + 1}. ${insight.title}
                                    </div>
                                    <div style="color: ${textColor}; font-size: 13px; opacity: 0.95; line-height: 1.5;">
                                        ${insight.message}
                                    </div>
                                </div>
                            </div>
                        </div>
                    `;
													})
													.join("")}
                    </div>
                </div>
                `
										: `
                <div style="text-align: center; padding: 60px 20px; background: #f9fafb; border-radius: 8px; border: 2px dashed #d1d5db;">
                    <div style="font-size: 48px; margin-bottom: 16px;">📊</div>
                    <h3 style="color: #6b7280; font-size: 18px; margin-bottom: 8px;">No Insights Available</h3>
                    <p style="color: #9ca3af; font-size: 14px;">Run more tests to generate quality insights and predictions</p>
                </div>
                `
								}
            </div>
            
            <!-- Failed APIs Tab -->
            <div id="failedApisTab" class="tab-content">
                ${
									groupedFailedApis.length > 0
										? `
                <h2 style="margin-top: 0;">❌ Failed APIs <span class="badge error">${groupedFailedApis.length} unique endpoint${groupedFailedApis.length > 1 ? "s" : ""}</span></h2>
                <p style="color: #666; font-size: 13px; margin-bottom: 15px;">Failed APIs grouped by endpoint - Expandable rows show which tests failed</p>
            
            <div class="filter-container">
                <span class="filter-label">Search:</span>
                <input type="text" id="failedApiFilter" class="filter-input" placeholder="🔍 Filter by API endpoint, test name, or error...">
                <span class="filter-label">Method:</span>
                <select id="failedApiMethodFilter" class="filter-select">
                    <option value="all">All Methods</option>
                    <option value="get">GET</option>
                    <option value="post">POST</option>
                    <option value="put">PUT</option>
                    <option value="patch">PATCH</option>
                    <option value="delete">DELETE</option>
                </select>
                <button onclick="clearFailedApiFilter()" class="clear-filter-btn">Clear Filters</button>
            </div>
            
            <div class="table-container">
                <table class="data-table" id="failedApiTable">
                    <thead>
                        <tr>
                            <th>Method</th>
                            <th>API Endpoint</th>
                            <th>Total Failures</th>
                            <th>Tests Affected</th>
                            <th>Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${groupedFailedApis
													.map((api, apiIndex) => {
														const uniqueTests = new Set(api.failedInTests.map((t) => t.testName)).size;
														const searchText = (
															api.method +
															" " +
															api.url +
															" " +
															api.failedInTests.map((f) => f.testName + " " + f.errorText).join(" ")
														).toLowerCase();

														return `
                            <tr class="test-row-expandable" onclick="toggleApiDetails(this, ${apiIndex})" data-search-text="${searchText}">
                                <td><span class="api-method ${api.method.toLowerCase()}">${api.method}</span></td>
                                <td style="font-family: monospace; font-size: 12px; max-width: 500px; word-break: break-all;">${api.url}</td>
                                <td><span style="color: #dc2626; font-weight: 600;">${api.totalFailures}×</span></td>
                                <td>${uniqueTests} test${uniqueTests > 1 ? "s" : ""}</td>
                                <td><span class="expand-icon">▶</span> Expand</td>
                            </tr>
                            <tr id="apiDetails${apiIndex}" style="display: none;">
                                <td colspan="5" class="api-details-cell">
                                    <div class="api-details-container">
                                        <h4 style="margin-bottom: 10px; color: #374151;">Failed in ${uniqueTests} test${uniqueTests > 1 ? "s" : ""}:</h4>
                                        ${api.failedInTests
																					.map(
																						(failure) => `
                                            <div class="api-detail-item">
                                                <div class="api-detail-header">
                                                    <span style="font-weight: 600; color: #374151;">🧪 ${failure.testName}</span>
                                                    <span style="font-size: 11px; color: #9ca3af;">${new Date(failure.timestamp).toLocaleString()}</span>
                                                </div>
                                                <div style="color: #dc2626; margin-top: 5px; font-weight: 500;">
                                                    Error: ${failure.errorText}
                                                </div>
                                                <div style="color: #9ca3af; font-size: 11px; margin-top: 3px;">
                                                    Timestamp: ${failure.timestamp}
                                                </div>
                                            </div>
                                        `
																					)
																					.join("")}
                                    </div>
                                </td>
                            </tr>
                        `;
													})
													.join("")}
                    </tbody>
                </table>
            </div>
        `
										: `
            <div class="empty-state">
                <div style="font-size: 48px;">✅</div>
                <h3>No Failed APIs</h3>
                <p>All API calls passed successfully!</p>
            </div>
        `
								}
            </div>
            
            <!-- Slow APIs Tab -->
            <div id="slowApisTab" class="tab-content">
                ${
									groupedSlowApis.length > 0
										? `
                <h2 style="margin-top: 0;">🐌 Slow APIs (>2 minutes) <span class="badge warning">${groupedSlowApis.length} unique endpoint${groupedSlowApis.length > 1 ? "s" : ""}</span></h2>
                <p style="color: #666; font-size: 13px; margin-bottom: 15px;">APIs that took more than 2 minutes to respond - Expandable rows show in which tests they were slow</p>
                
                <div class="filter-container">
                    <span class="filter-label">Search:</span>
                    <input type="text" id="slowApiFilter" class="filter-input" placeholder="🔍 Filter by API endpoint or test name...">
                    <span class="filter-label">Method:</span>
                    <select id="slowApiMethodFilter" class="filter-select">
                        <option value="all">All Methods</option>
                        <option value="get">GET</option>
                        <option value="post">POST</option>
                        <option value="put">PUT</option>
                        <option value="patch">PATCH</option>
                        <option value="delete">DELETE</option>
                    </select>
                    <button onclick="clearSlowApiFilter()" class="clear-filter-btn">Clear Filters</button>
                </div>
                
                <div class="table-container">
                    <table class="data-table" id="slowApiTable">
                        <thead>
                            <tr>
                                <th>Method</th>
                                <th>API Endpoint</th>
                                <th>Avg Duration</th>
                                <th>Max Duration</th>
                                <th>Total Calls</th>
                                <th>Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${groupedSlowApis
															.map((api, apiIndex) => {
																const uniqueTests = new Set(api.slowInTests.map((t) => t.testName)).size;
																const searchText = (
																	api.method +
																	" " +
																	api.url +
																	" " +
																	api.slowInTests.map((t) => t.testName).join(" ")
																).toLowerCase();

																return `
                                <tr class="test-row-expandable" onclick="toggleSlowApiDetails(this, ${apiIndex})" data-search-text="${searchText}">
                                    <td><span class="api-method ${api.method.toLowerCase()}">${api.method}</span></td>
                                    <td style="font-family: monospace; font-size: 12px; max-width: 500px; word-break: break-all;">${api.url}</td>
                                    <td><span style="color: ${secondaryColor}; font-weight: 600;">${formatDuration(parseFloat(api.avgDuration))}</span></td>
                                    <td><span style="color: #dc2626; font-weight: 600;">${formatDuration(parseFloat(api.maxDuration))}</span></td>
                                    <td>${api.totalCalls}× in ${uniqueTests} test${uniqueTests > 1 ? "s" : ""}</td>
                                    <td><span class="expand-icon">▶</span> Expand</td>
                                </tr>
                                <tr id="slowApiDetails${apiIndex}" style="display: none;">
                                    <td colspan="6" class="api-details-cell">
                                        <div class="api-details-container">
                                            <h4 style="margin-bottom: 10px; color: #374151;">Slow in ${uniqueTests} test${uniqueTests > 1 ? "s" : ""}:</h4>
                                            ${api.slowInTests
																							.map(
																								(occurrence) => `
                                                <div class="api-detail-item" style="border-left-color: ${secondaryColor};">
                                                    <div class="api-detail-header">
                                                        <span style="font-weight: 600; color: #374151;">🧪 ${occurrence.testName}</span>
                                                        <span style="font-size: 11px; color: #9ca3af;">${new Date(occurrence.timestamp).toLocaleString()}</span>
                                                    </div>
                                                    <div style="color: ${secondaryColor}; margin-top: 5px; font-weight: 500;">
                                                        ⏱️ Duration: ${formatDuration(occurrence.duration)}
                                                    </div>
                                                    <div style="color: #9ca3af; font-size: 11px; margin-top: 3px;">
                                                        Timestamp: ${occurrence.timestamp}
                                                    </div>
                                                </div>
                                            `
																							)
																							.join("")}
                                        </div>
                                    </td>
                                </tr>
                            `;
															})
															.join("")}
                        </tbody>
                    </table>
                </div>
                `
										: `
                <div class="empty-state">
                    <div style="font-size: 48px;">🐌</div>
                    <h3>No Slow APIs Detected</h3>
                    <p>All API calls completed in under 2 minutes</p>
                </div>
                `
								}
            </div>
            
            <!-- Performance Tab -->
            <div id="performanceTab" class="tab-content">
                <h2 style="margin-top: 0;">⚡ Performance Analysis</h2>
                <p style="color: #666; font-size: 13px; margin-bottom: 20px;">Compare performance with previous runs and detect degraded APIs</p>
                
                ${
									degradedApis.length > 0
										? `
                <div style="margin-bottom: 30px;">
                    <h3 style="font-size: 18px; color: #dc2626; margin-bottom: 15px;">⚠️ API Performance Degradation <span class="badge error">${degradedApis.length}</span></h3>
                    <p style="color: #666; font-size: 13px; margin-bottom: 15px;">APIs that are 60+ seconds slower than previous run</p>
                    
                    <div class="filter-container">
                        <input type="text" id="performanceIssuesFilter" class="filter-input" placeholder="🔍 Filter by API endpoint or method...">
                        <button onclick="clearPerformanceFilter()" class="clear-filter-btn">Clear Filter</button>
                    </div>
                    
                    <div class="table-container">
                        <table class="data-table" id="performanceIssuesTable">
                            <thead>
                                <tr>
                                    <th>Method</th>
                                    <th>API Endpoint</th>
                                    <th>Previous Avg</th>
                                    <th>Current Avg</th>
                                    <th>Difference</th>
                                    <th>Calls</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${degradedApis
																	.map((api) => {
																		const searchText = (api.method + " " + api.url).toLowerCase();
																		return `
                                <tr data-search-text="${searchText}">
                                    <td><span class="api-method ${api.method.toLowerCase()}">${api.method}</span></td>
                                    <td style="font-size: 12px; font-family: monospace; max-width: 500px; word-break: break-all;">${api.url}</td>
                                    <td style="color: #16a34a; font-weight: 600;">${formatDuration(parseFloat(api.previousAvg))}</td>
                                    <td style="color: #dc2626; font-weight: 600;">${formatDuration(parseFloat(api.currentAvg))}</td>
                                    <td style="color: #dc2626; font-weight: 700; font-size: 14px;">
                                        +${formatDuration(parseFloat(api.diff))}
                                    </td>
                                    <td>${api.callCount}×</td>
                                </tr>
                                `;
																	})
																	.join("")}
                            </tbody>
                        </table>
                    </div>
                </div>
                `
										: ""
								}
                
                ${
									comparisons.length > 0
										? `
                <div>
                    <h3 style="font-size: 18px; color: ${secondaryColor}; margin-bottom: 15px;">📊 Test Performance Comparison <span class="badge warning">${comparisons.length}</span></h3>
                    <p style="color: #666; font-size: 13px; margin-bottom: 15px;">Tests with >1 minute average duration difference vs previous run</p>
                    
                    <div style="display: flex; flex-direction: column; gap: 10px;">
                        ${comparisons
													.map(
														(comp) => `
                        <div class="comparison-item ${comp.status}" style="display: flex; justify-content: space-between; align-items: center; padding: 15px; border: 1px solid ${comp.status === "slower" ? "#fecaca" : "#bbf7d0"}; border-radius: 6px; background: ${comp.status === "slower" ? "#fef2f2" : "#f0fdf4"};">
                            <div style="flex: 1;">
                                <div style="font-weight: 600; color: #374151; margin-bottom: 5px;">${comp.testName}</div>
                                <div style="display: flex; gap: 20px; font-size: 13px; color: #6b7280;">
                                    <span>Previous: ${formatDuration(parseFloat(comp.previousAvg))}</span>
                                    <span>Current: ${formatDuration(parseFloat(comp.currentAvg))}</span>
                                </div>
                            </div>
                            <div style="font-size: 20px; font-weight: bold; color: ${comp.status === "slower" ? "#dc2626" : "#16a34a"}; padding: 8px 16px; border-radius: 6px; background: ${comp.status === "slower" ? "#fee2e2" : "#dcfce7"};">
                                ${comp.status === "slower" ? "🐌" : "⚡"} ${comp.diffMinutes > 0 ? "+" : ""}${comp.diffMinutes} min
                            </div>
                        </div>
                    `
													)
													.join("")}
                    </div>
                </div>
                `
										: ""
								}
                
                ${
									degradedApis.length === 0 && comparisons.length === 0
										? `
                <div class="empty-state">
                    <div style="font-size: 48px;">⚡</div>
                    <h3>No Performance Issues Detected</h3>
                    <p>All APIs are performing well compared to previous runs</p>
                </div>
                `
										: ""
								}
            </div>
            
            <!-- History Tab -->
            ${
							history.length > 0
								? `
            <div id="historyTab" class="tab-content">
                <h2 style="margin-top: 0;">📚 History (Last ${CONFIG.history.maxAPIReportHistory} Runs) <span class="badge info">${history.length} run(s)</span></h2>
                <p style="color: #666; font-size: 13px; margin-bottom: 15px;">Trend analysis for last ${CONFIG.history.maxAPIReportHistory} runs within ${CONFIG.history.retentionDays} days - Current run highlighted</p>
                
                <div class="filter-container">
                    <input type="text" id="historyFilter" class="filter-input" placeholder="🔍 Filter by date or metrics...">
                    <button onclick="clearHistoryFilter()" class="clear-filter-btn">Clear Filter</button>
                </div>
            
            <div class="table-container">
                <table class="data-table" id="historyTable">
                <thead>
                    <tr>
                        <th>Run Date</th>
                        <th>Tests</th>
                        <th>Total APIs</th>
                        <th>✅ Success</th>
                        <th>❌ Failed</th>
                        <th>🐌 Slow</th>
                        <th>Avg Duration</th>
                        <th>Max Duration</th>
                    </tr>
                </thead>
                <tbody>
                    ${history
											.slice()
											.reverse()
											.map((run, index) => {
												const isCurrentRun = index === 0;
												const runDate = new Date(run.timestamp).toLocaleString();
												const slowCount = run.logs.reduce((count, log) => {
													return count + log.successfulApis.filter((api) => api.duration > 120000).length;
												}, 0);

												// Calculate trends (compare with previous run)
												const previousRun = history.slice().reverse()[index + 1];
												let failedTrend = "",
													slowTrend = "",
													avgDurationTrend = "";

												if (previousRun) {
													const prevSlowCount = previousRun.logs.reduce((count, log) => {
														return count + log.successfulApis.filter((api) => api.duration > 120000).length;
													}, 0);

													// Failed API trend
													if (run.stats.totalFailed > previousRun.stats.totalFailed) {
														failedTrend = '<span class="trend-indicator trend-up">↑</span>';
													} else if (run.stats.totalFailed < previousRun.stats.totalFailed) {
														failedTrend = '<span class="trend-indicator trend-down">↓</span>';
													} else {
														failedTrend = '<span class="trend-indicator trend-same">→</span>';
													}

													// Slow API trend
													if (slowCount > prevSlowCount) {
														slowTrend = '<span class="trend-indicator trend-up">↑</span>';
													} else if (slowCount < prevSlowCount) {
														slowTrend = '<span class="trend-indicator trend-down">↓</span>';
													} else {
														slowTrend = '<span class="trend-indicator trend-same">→</span>';
													}

													// Avg duration trend
													if (run.stats.avgDuration > previousRun.stats.avgDuration + 50) {
														avgDurationTrend = '<span class="trend-indicator trend-up">↑</span>';
													} else if (run.stats.avgDuration < previousRun.stats.avgDuration - 50) {
														avgDurationTrend = '<span class="trend-indicator trend-down">↓</span>';
													} else {
														avgDurationTrend = '<span class="trend-indicator trend-same">→</span>';
													}
												}

												const searchText = (
													runDate +
													" " +
													run.stats.totalTests +
													" " +
													run.stats.totalApis +
													" " +
													run.stats.totalSuccessful +
													" " +
													run.stats.totalFailed +
													" " +
													slowCount
												).toLowerCase();

												return `
                            <tr class="${isCurrentRun ? "current-run" : ""}" data-search-text="${searchText}">
                                <td>
                                    ${isCurrentRun ? "🟢 " : ""}${runDate}
                                    ${isCurrentRun ? '<span class="badge" style="background: #dbeafe; color: #1e40af; margin-left: 8px;">Current</span>' : ""}
                                </td>
                                <td>${run.stats.totalTests}</td>
                                <td>${run.stats.totalApis}</td>
                                <td style="color: #16a34a; font-weight: 600;">${run.stats.totalSuccessful}</td>
                                <td style="color: #dc2626; font-weight: 600;">${run.stats.totalFailed}${failedTrend}</td>
                                <td style="color: ${secondaryColorDark}; font-weight: 600;">${slowCount}${slowTrend}</td>
                                <td>${formatDuration(run.stats.avgDuration)}${avgDurationTrend}</td>
                                <td>${formatDuration(run.stats.maxDuration)}</td>
                            </tr>
                        `;
											})
											.join("")}
                </tbody>
            </table>
            </div>
            </div>
        `
								: ""
						}
            
            <!-- All Tests Tab -->
            <div id="allTestsTab" class="tab-content">
                <h2 style="margin-top: 0;">🧪 All Test Results</h2>
                <p style="color: #666; font-size: 13px; margin-bottom: 15px;">Click on any test to view all API calls with timestamps and details</p>
            
            <div class="filter-container">
                <span class="filter-label">Search:</span>
                <input type="text" id="allTestsFilter" class="filter-input" placeholder="🔍 Filter by test name or metrics...">
                <span class="filter-label">Status:</span>
                <select id="testStatusFilter" class="filter-select">
                    <option value="all">All Tests</option>
                    <option value="passed">✅ Passed Only</option>
                    <option value="failed">❌ Failed Only</option>
                    <option value="skipped">⏭️ Skipped Only</option>
                    <option value="flaky">🔄 Flaky/Retry Only</option>
                    <option value="timedOut">⏱️ Timed Out Only</option>
                    <option value="interrupted">⚠️ Interrupted Only</option>
                </select>
                <span class="filter-label">API Method:</span>
                <select id="testApiMethodFilter" class="filter-select">
                    <option value="all">All Methods</option>
                    <option value="get">GET</option>
                    <option value="post">POST</option>
                    <option value="put">PUT</option>
                    <option value="patch">PATCH</option>
                    <option value="delete">DELETE</option>
                </select>
                <button onclick="clearAllTestsFilter()" class="clear-filter-btn">Clear Filters</button>
            </div>
            
            <div class="table-container">
                <table class="data-table" id="allTestsTable">
                    <thead>
                        <tr>
                            <th>Test Name</th>
                            <th>Status</th>
                            <th>Total APIs</th>
                            <th>✅ Success</th>
                            <th>❌ Failed</th>
                            <th>⏱️ Avg Duration</th>
                            <th>⏱️ Max Duration</th>
                            <th>Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${logs
													.map((log, testIndex) => {
														const status = isFailedLog(log) ? "failed" : "passed";
														const searchText = (
															log.testName +
															" " +
															status +
															" " +
															log.summary.totalApis +
															" " +
															log.summary.totalSuccessful +
															" " +
															log.summary.totalFailed
														).toLowerCase();

														return `
                            <tr class="test-row-expandable" onclick="toggleTestDetails(this, ${testIndex})" data-search-text="${searchText}" data-status="${status}">
                                <td style="font-weight: 500;">${log.testName}</td>
                                <td>
                                    ${status === "failed" ? '<span class="badge error">Failed</span>' : '<span class="badge" style="background: #dcfce7; color: #16a34a;">Passed</span>'}
                                </td>
                                <td>${log.summary.totalApis}</td>
                                <td style="color: #16a34a; font-weight: 600;">${log.summary.totalSuccessful}</td>
                                <td style="color: #dc2626; font-weight: 600;">${log.summary.totalFailed}</td>
                                <td>${formatDuration(log.summary.avgDuration)}</td>
                                <td>${formatDuration(log.summary.maxDuration)}</td>
                                <td><span class="expand-icon">▶</span> Expand</td>
                            </tr>
                            <tr id="testDetails${testIndex}" style="display: none;">
                                <td colspan="8" class="api-details-cell">
                                    <div class="api-details-container">
                                        ${
																					log.testError
																						? `<div style="background:#fef2f2;border:1px solid #fecaca;border-radius:6px;padding:8px 10px;margin-bottom:10px;font-size:11px;"><strong style="color:#dc2626;">❌ Test ${log.testStatus || "failed"}:</strong><pre style="white-space:pre-wrap;margin:6px 0 0;color:#7f1d1d;">${String(log.testError).replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre></div>`
																						: ""
																				}
                                        ${
																					log.failedApis.length > 0
																						? `
                                        <h4 style="margin-bottom: 10px; color: #dc2626;">❌ Failed APIs (${log.failedApis.length}):</h4>
                                        ${log.failedApis
																					.map(
																						(api) => `
                                            <div class="api-detail-item">
                                                <div class="api-detail-header">
                                                    <div>
                                                        <span class="api-method ${api.method.toLowerCase()}">${api.method}</span>
                                                        <span style="font-family: monospace; font-size: 11px; margin-left: 8px; color: #6b7280;">${api.url}</span>
                                                    </div>
                                                    <span style="font-size: 11px; color: #9ca3af;">${new Date(api.timestamp).toLocaleString()}</span>
                                                </div>
                                                <div style="color: #dc2626; margin-top: 5px; font-weight: 500;">
                                                    ❌ Error: ${api.errorText}
                                                </div>
                                                <div style="color: #9ca3af; font-size: 11px; margin-top: 3px;">
                                                    Status: ${api.status || "Failed"} | Timestamp: ${api.timestamp}
                                                </div>
                                            </div>
                                        `
																					)
																					.join("")}
                                        <hr style="margin: 15px 0; border: none; border-top: 1px solid #e5e7eb;">
                                        `
																						: ""
																				}
                                        <h4 style="margin-bottom: 10px; color: #16a34a;">✅ Successful APIs (${log.successfulApis.length}):</h4>
                                        <div style="max-height: 400px; overflow-y: auto;">
                                            ${log.successfulApis
																							.map(
																								(api) => `
                                                <div class="api-detail-item success">
                                                    <div class="api-detail-header">
                                                        <div>
                                                            <span class="api-method ${api.method.toLowerCase()}">${api.method}</span>
                                                            <span style="font-family: monospace; font-size: 11px; margin-left: 8px; color: #6b7280;">${api.url}</span>
                                                        </div>
                                                        <span style="font-size: 11px; color: #9ca3af;">${new Date(api.timestamp).toLocaleString()}</span>
                                                    </div>
                                                    <div style="color: #6b7280; margin-top: 5px; font-size: 11px;">
                                                        Status: ${api.status} | Duration: ${formatDuration(api.duration)} | Timestamp: ${api.timestamp}
                                                    </div>
                                                </div>
                                            `
																							)
																							.join("")}
                                        </div>
                                    </div>
                                </td>
                            </tr>
                        `;
													})
													.join("")}
                    </tbody>
                </table>
            </div>
            </div>
        </div>
    </div>
    
    <!-- Chart.js CDN -->
    <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>
    
    <script>
        function toggleSidebar() {
            const sidebar = document.getElementById('sidebar');
            if (!sidebar) return;
            sidebar.classList.toggle('collapsed');
            try {
                localStorage.setItem('tracewave-sidebar-collapsed', sidebar.classList.contains('collapsed') ? '1' : '0');
            } catch (e) {}
        }
        (function initSidebar() {
            try {
                if (localStorage.getItem('tracewave-sidebar-collapsed') === '1') {
                    const sidebar = document.getElementById('sidebar');
                    if (sidebar) sidebar.classList.add('collapsed');
                }
            } catch (e) {}
        })();
        // Prepare data for charts
        const historyData = ${JSON.stringify(
					history.map((run) => {
						const stats = run.stats || run; // Support both old and new history format
						return {
							timestamp: run.timestamp,
							totalApis: stats.totalApis,
							totalSuccessful: stats.totalSuccessful,
							totalFailed: stats.totalFailed,
							avgDuration: stats.avgDuration,
							slowCount: run.logs.reduce((count, log) => {
								return count + log.successfulApis.filter((api) => api.duration > 120000).length;
							}, 0),
						};
					})
				)};
        
        // Initialize charts when trends tab is shown
        function initializeCharts() {
            if (historyData.length < 2) return;
            
            const labels = historyData.map(d => new Date(d.timestamp).toLocaleDateString());
            
            // API Calls Chart
            const apiCallsCtx = document.getElementById('apiCallsChart');
            if (apiCallsCtx && !apiCallsCtx.chartInstance) {
                apiCallsCtx.chartInstance = new Chart(apiCallsCtx, {
                    type: 'line',
                    data: {
                        labels: labels,
                        datasets: [{
                            label: 'Total API Calls',
                            data: historyData.map(d => d.totalApis),
                            borderColor: '${primaryColor}',
                            backgroundColor: '${hexToRgba(primaryColor, 0.1)}',
                            tension: 0.4,
                            fill: true
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: true,
                        plugins: {
                            legend: { display: false }
                        },
                        scales: {
                            y: { beginAtZero: true }
                        }
                    }
                });
            }
            
            // Success vs Failed Chart
            const successFailCtx = document.getElementById('successFailChart');
            if (successFailCtx && !successFailCtx.chartInstance) {
                successFailCtx.chartInstance = new Chart(successFailCtx, {
                    type: 'bar',
                    data: {
                        labels: labels,
                        datasets: [
                            {
                                label: 'Successful',
                                data: historyData.map(d => d.totalSuccessful),
                                backgroundColor: '#10b981'
                            },
                            {
                                label: 'Failed',
                                data: historyData.map(d => d.totalFailed),
                                backgroundColor: '#ef4444'
                            }
                        ]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: true,
                        scales: {
                            x: { stacked: true },
                            y: { stacked: true, beginAtZero: true }
                        }
                    }
                });
            }
            
            // Execution Time Chart
            const executionTimeCtx = document.getElementById('executionTimeChart');
            if (executionTimeCtx && !executionTimeCtx.chartInstance) {
                executionTimeCtx.chartInstance = new Chart(executionTimeCtx, {
                    type: 'line',
                    data: {
                        labels: labels,
                        datasets: [{
                            label: 'Avg Duration (ms)',
                            data: historyData.map(d => d.avgDuration),
                            borderColor: '${secondaryColor}',
                            backgroundColor: '${hexToRgba(secondaryColor, 0.1)}',
                            tension: 0.4,
                            fill: true
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: true,
                        plugins: {
                            legend: { display: false }
                        },
                        scales: {
                            y: { beginAtZero: true }
                        }
                    }
                });
            }
            
            // Slow APIs Chart
            const slowApisCtx = document.getElementById('slowApisChart');
            if (slowApisCtx && !slowApisCtx.chartInstance) {
                slowApisCtx.chartInstance = new Chart(slowApisCtx, {
                    type: 'bar',
                    data: {
                        labels: labels,
                        datasets: [{
                            label: 'Slow APIs (>2min)',
                            data: historyData.map(d => d.slowCount),
                            backgroundColor: '${secondaryColor}'
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: true,
                        plugins: {
                            legend: { display: false }
                        },
                        scales: {
                            y: { beginAtZero: true, ticks: { stepSize: 1 } }
                        }
                    }
                });
            }
        }
        
        // Tab Switching Function
        function switchTab(tabName) {
            // Hide all tabs
            const allTabs = document.querySelectorAll('.tab-content');
            allTabs.forEach(tab => tab.classList.remove('active'));
            
            // Remove active class from all buttons
            const allButtons = document.querySelectorAll('.tab-button');
            allButtons.forEach(btn => btn.classList.remove('active'));
            
            // Show selected tab
            const selectedTab = document.getElementById(tabName + 'Tab');
            if (selectedTab) {
                selectedTab.classList.add('active');
            }
            
            // Find and activate the button by matching tab name
            allButtons.forEach(btn => {
                const btnText = btn.textContent.toLowerCase();
                if ((tabName === 'overview' && btnText.includes('overview')) ||
                    (tabName === 'trends' && btnText.includes('trends')) ||
                    (tabName === 'failedApis' && btnText.includes('failed')) ||
                    (tabName === 'slowApis' && btnText.includes('slow')) ||
                    (tabName === 'performance' && btnText.includes('performance')) ||
                    (tabName === 'history' && btnText.includes('history')) ||
                    (tabName === 'allTests' && btnText.includes('all tests'))) {
                    btn.classList.add('active');
                }
            });
            
            // Initialize charts if trends tab is selected
            if (tabName === 'trends' && typeof historyData !== 'undefined' && historyData.length > 1) {
                setTimeout(initializeCharts, 100);
            }
        }
        
        // Initialize charts on page load if trends tab exists
        document.addEventListener('DOMContentLoaded', function() {
            if (historyData.length > 1) {
                // Charts will be initialized when trends tab is first clicked
            }
        });
        
        // Toggle API details in Failed APIs table
        function toggleApiDetails(row, index) {
            const detailsRow = document.getElementById('apiDetails' + index);
            const icon = row.querySelector('.expand-icon');
            
            if (detailsRow.style.display === 'none') {
                detailsRow.style.display = 'table-row';
                icon.classList.add('expanded');
                row.classList.add('expanded-row');
            } else {
                detailsRow.style.display = 'none';
                icon.classList.remove('expanded');
                row.classList.remove('expanded-row');
            }
        }
        
        // Toggle test details in All Test Results table
        function toggleTestDetails(row, index) {
            const detailsRow = document.getElementById('testDetails' + index);
            const icon = row.querySelector('.expand-icon');
            
            if (detailsRow.style.display === 'none') {
                detailsRow.style.display = 'table-row';
                icon.classList.add('expanded');
                row.classList.add('expanded-row');
            } else {
                detailsRow.style.display = 'none';
                icon.classList.remove('expanded');
                row.classList.remove('expanded-row');
            }
        }
        
        // Toggle slow API details in Slow APIs table
        function toggleSlowApiDetails(row, index) {
            const detailsRow = document.getElementById('slowApiDetails' + index);
            const icon = row.querySelector('.expand-icon');
            
            if (detailsRow.style.display === 'none') {
                detailsRow.style.display = 'table-row';
                icon.classList.add('expanded');
                row.classList.add('expanded-row');
            } else {
                detailsRow.style.display = 'none';
                icon.classList.remove('expanded');
                row.classList.remove('expanded-row');
            }
        }
        
        // Filter Failed APIs table
        document.getElementById('failedApiFilter')?.addEventListener('input', function(e) {
            filterFailedApis();
        });
        
        document.getElementById('failedApiMethodFilter')?.addEventListener('change', function(e) {
            filterFailedApis();
        });
        
        function filterFailedApis() {
            const filterValue = document.getElementById('failedApiFilter')?.value.toLowerCase() || '';
            const methodFilter = document.getElementById('failedApiMethodFilter')?.value || 'all';
            const table = document.getElementById('failedApiTable');
            const rows = table?.getElementsByTagName('tbody')[0]?.getElementsByTagName('tr') || [];
            
            for (let i = 0; i < rows.length; i += 2) {
                const row = rows[i];
                const detailsRow = rows[i + 1];
                const searchText = row.getAttribute('data-search-text') || '';
                
                // Get method from the row (first cell contains method badge)
                const methodCell = row.cells[0];
                const methodBadge = methodCell?.querySelector('.api-method');
                const rowMethod = methodBadge?.textContent.toLowerCase() || '';
                
                const matchesText = searchText.includes(filterValue);
                const matchesMethod = methodFilter === 'all' || methodFilter === rowMethod;
                
                if (matchesText && matchesMethod) {
                    row.style.display = '';
                    // Keep details row hidden unless it was expanded
                    if (!detailsRow.style.display || detailsRow.style.display === 'none') {
                        detailsRow.style.display = 'none';
                    }
                } else {
                    row.style.display = 'none';
                    detailsRow.style.display = 'none';
                }
            }
        }
        
        function clearFailedApiFilter() {
            const input = document.getElementById('failedApiFilter');
            const select = document.getElementById('failedApiMethodFilter');
            if (input) input.value = '';
            if (select) select.value = 'all';
            filterFailedApis();
        }
        
        // Filter Slow APIs table
        document.getElementById('slowApiFilter')?.addEventListener('input', function(e) {
            filterSlowApis();
        });
        
        document.getElementById('slowApiMethodFilter')?.addEventListener('change', function(e) {
            filterSlowApis();
        });
        
        function filterSlowApis() {
            const filterValue = document.getElementById('slowApiFilter')?.value.toLowerCase() || '';
            const methodFilter = document.getElementById('slowApiMethodFilter')?.value || 'all';
            const table = document.getElementById('slowApiTable');
            const rows = table?.getElementsByTagName('tbody')[0]?.getElementsByTagName('tr') || [];
            
            for (let i = 0; i < rows.length; i += 2) {
                const row = rows[i];
                const detailsRow = rows[i + 1];
                const searchText = row.getAttribute('data-search-text') || '';
                
                // Get method from the row (first cell contains method badge)
                const methodCell = row.cells[0];
                const methodBadge = methodCell?.querySelector('.api-method');
                const rowMethod = methodBadge?.textContent.toLowerCase() || '';
                
                const matchesText = searchText.includes(filterValue);
                const matchesMethod = methodFilter === 'all' || methodFilter === rowMethod;
                
                if (matchesText && matchesMethod) {
                    row.style.display = '';
                    // Keep details row hidden unless it was expanded
                    if (!detailsRow.style.display || detailsRow.style.display === 'none') {
                        detailsRow.style.display = 'none';
                    }
                } else {
                    row.style.display = 'none';
                    detailsRow.style.display = 'none';
                }
            }
        }
        
        function clearSlowApiFilter() {
            const input = document.getElementById('slowApiFilter');
            const select = document.getElementById('slowApiMethodFilter');
            if (input) input.value = '';
            if (select) select.value = 'all';
            filterSlowApis();
        }
        
        // Filter Performance Issues table
        document.getElementById('performanceIssuesFilter')?.addEventListener('input', function(e) {
            const filterValue = e.target.value.toLowerCase();
            const table = document.getElementById('performanceIssuesTable');
            const rows = table?.getElementsByTagName('tbody')[0]?.getElementsByTagName('tr') || [];
            
            for (let i = 0; i < rows.length; i++) {
                const row = rows[i];
                const searchText = row.getAttribute('data-search-text') || '';
                
                if (searchText.includes(filterValue)) {
                    row.style.display = '';
                } else {
                    row.style.display = 'none';
                }
            }
        });
        
        function clearPerformanceFilter() {
            const input = document.getElementById('performanceIssuesFilter');
            if (input) {
                input.value = '';
                input.dispatchEvent(new Event('input'));
            }
        }
        
        // Filter History table
        document.getElementById('historyFilter')?.addEventListener('input', function(e) {
            const filterValue = e.target.value.toLowerCase();
            const table = document.getElementById('historyTable');
            const rows = table?.getElementsByTagName('tbody')[0]?.getElementsByTagName('tr') || [];
            
            for (let i = 0; i < rows.length; i++) {
                const row = rows[i];
                const searchText = row.getAttribute('data-search-text') || '';
                
                if (searchText.includes(filterValue)) {
                    row.style.display = '';
                } else {
                    row.style.display = 'none';
                }
            }
        });
        
        function clearHistoryFilter() {
            const input = document.getElementById('historyFilter');
            if (input) {
                input.value = '';
                input.dispatchEvent(new Event('input'));
            }
        }
        
        // Filter All Tests table
        document.getElementById('allTestsFilter')?.addEventListener('input', function(e) {
            filterAllTests();
        });
        
        document.getElementById('testStatusFilter')?.addEventListener('change', function(e) {
            filterAllTests();
        });
        
        document.getElementById('testApiMethodFilter')?.addEventListener('change', function(e) {
            filterAllTests();
        });
        
        function filterAllTests() {
            const filterValue = document.getElementById('allTestsFilter')?.value.toLowerCase() || '';
            const statusFilter = document.getElementById('testStatusFilter')?.value || 'all';
            const methodFilter = document.getElementById('testApiMethodFilter')?.value || 'all';
            const table = document.getElementById('allTestsTable');
            const rows = table?.getElementsByTagName('tbody')[0]?.getElementsByTagName('tr') || [];
            
            for (let i = 0; i < rows.length; i += 2) {
                const row = rows[i];
                const detailsRow = rows[i + 1];
                const searchText = row.getAttribute('data-search-text') || '';
                const status = row.getAttribute('data-status') || '';
                
                // Check if test has APIs with the selected method
                let hasMethod = methodFilter === 'all';
                if (!hasMethod && detailsRow) {
                    const apiMethods = detailsRow.querySelectorAll('.api-method');
                    for (let method of apiMethods) {
                        if (method.textContent.toLowerCase() === methodFilter) {
                            hasMethod = true;
                            break;
                        }
                    }
                }
                
                const matchesText = searchText.includes(filterValue);
                const matchesStatus = statusFilter === 'all' || statusFilter === status;
                const matchesMethod = hasMethod;
                
                if (matchesText && matchesStatus && matchesMethod) {
                    row.style.display = '';
                    // Keep details row hidden unless it was expanded
                    if (!detailsRow.style.display || detailsRow.style.display === 'none') {
                        detailsRow.style.display = 'none';
                    }
                } else {
                    row.style.display = 'none';
                    detailsRow.style.display = 'none';
                }
            }
        }
        
        function clearAllTestsFilter() {
            const input = document.getElementById('allTestsFilter');
            const statusSelect = document.getElementById('testStatusFilter');
            const methodSelect = document.getElementById('testApiMethodFilter');
            if (input) input.value = '';
            if (statusSelect) statusSelect.value = 'all';
            if (methodSelect) methodSelect.value = 'all';
            filterAllTests();
        }
    </script>
</body>
</html>
	`;

	// Close content-area and main-content divs
	const footer = `
            </div>
        </div>
    </div>
    <footer style="text-align: center; padding: 10px; font-size: 9px; color: #9ca3af; margin-top: 20px;">
        <a href="mailto:frank.ungun@gmail.com" style="color: #9ca3af; text-decoration: none;">All rights reserved © 2025</a>
    </footer>
</body>`;
	const htmlWithClosingTags = html.replace("</body>", footer);
	return htmlWithClosingTags;
}

// Format duration with hours, minutes, seconds breakdown
function formatDuration(durationMs) {
	if (durationMs < 1000) {
		return `${Math.round(durationMs)}ms`;
	}

	const totalSeconds = Math.floor(durationMs / 1000);
	const hours = Math.floor(totalSeconds / 3600);
	const minutes = Math.floor((totalSeconds % 3600) / 60);
	const seconds = totalSeconds % 60;
	const milliseconds = Math.round(durationMs % 1000);

	const parts = [];
	if (hours > 0) parts.push(`${hours}h`);
	if (minutes > 0) parts.push(`${minutes}m`);
	if (seconds > 0 || parts.length === 0) {
		// Show decimal seconds only if < 1 minute and has milliseconds
		if (parts.length === 0 && milliseconds > 0) {
			parts.push(`${(durationMs / 1000).toFixed(1)}s`);
		} else {
			parts.push(`${seconds}s`);
		}
	}

	return parts.join(" ");
}

// Main function
function main() {
	// Create report directory
	if (!fs.existsSync(REPORT_DIR)) {
		fs.mkdirSync(REPORT_DIR, { recursive: true });
	}

	// Read logs
	const logs = readApiLogs();
	if (logs.length === 0) {
		console.error("❌ API Report: No logs found");
		process.exit(1);
	}

	// Calculate stats
	const stats = calculateStats(logs);

	// Read history and compare
	const history = readHistory();
	const comparisons = comparePerformance(logs, history);
	const degradedApis = detectApiPerformanceDegradation(logs, history);
	const groupedFailedApis = groupFailedApisByEndpoint(logs);
	const groupedSlowApis = groupSlowApisByEndpoint(logs);

	// Generate AI Insights
	const aiInsights = generateAPIInsights(stats, history, logs);

    // Build display/persisted history including current run so report tabs are not one-run behind.
    const timestamp = new Date().toISOString();
    const maxHistory = CONFIG.history.maxAPIReportHistory;
    const retentionDays = CONFIG.history.retentionDays;
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

    const filteredHistory = [...history, { timestamp, logs, stats }]
        .filter((run) => {
            const runDate = new Date(run.timestamp);
            return runDate >= cutoffDate;
        })
        .slice(-maxHistory);

	// Generate HTML
	let html = generateHtmlReport(
		logs,
		stats,
		comparisons,
		timestamp,
        filteredHistory,
		degradedApis,
		groupedFailedApis,
		groupedSlowApis,
		aiInsights
	);

	// Normalize emojis and ensure UTF-8 encoding before writing
	html = processHtmlForReport(html);

	// Save report with explicit error handling and verification
	const reportPath = path.join(REPORT_DIR, "index.html");
	try {
		// Write file
		fs.writeFileSync(reportPath, html, { encoding: "utf-8", flag: "w" });

		// Force OS buffer flush
		const fd = fs.openSync(reportPath, "r+");
		fs.fsyncSync(fd);
		fs.closeSync(fd);

		// Verify file was written correctly
		const fileStats = fs.statSync(reportPath);
		const expectedSize = Buffer.byteLength(html, "utf-8");

		if (fileStats.size !== expectedSize) {
			throw new Error(`File size mismatch: expected ${expectedSize}, got ${fileStats.size}`);
		}

		console.log(`✅ API Report: Generated successfully (${(fileStats.size / 1024).toFixed(1)} KB)`);
	} catch (error) {
		console.error("❌ Failed to write API report:", error.message);
		process.exit(1);
	}

	saveHistory(filteredHistory);
}

// Run
main();
