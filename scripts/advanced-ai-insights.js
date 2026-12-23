#!/usr/bin/env node

/**
 * Quality Intelligence: rule-based insights for test analysis
 *
 * Deterministic JavaScript analytics (retry effectiveness, historical comparison,
 * recurring failures, predictive indicators). It does not use an AI model and its
 * output is not an AI-verified root cause analysis.
 */

/**
 * Escapes text for safe use in HTML text and double-quoted attribute values.
 * Test names and log content are data, never markup.
 */
function escapeHtml(value) {
	return String(value ?? "")
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");
}

/**
 * 1. RETRY EFFECTIVENESS ANALYSIS
 * Analyzes how successful retries are and identifies tests that consistently need retries
 */
function analyzeRetryEffectiveness(tests, history) {
	const insights = [];

	// Current run retry analysis
	const testsWithRetries = tests.filter((t) => t.retries && t.retries > 0);
	const totalRetries = testsWithRetries.reduce((sum, t) => sum + t.retries, 0);

	if (testsWithRetries.length > 0) {
		const retrySuccessRate = (
			(testsWithRetries.filter((t) => t.status === "passed").length / testsWithRetries.length) *
			100
		).toFixed(1);
		const avgRetriesPerTest = (totalRetries / testsWithRetries.length).toFixed(1);

		// Historical retry pattern
		let historicalRetryCount = 0;
		if (history.length >= 3) {
			history.slice(-3).forEach((run) => {
				historicalRetryCount += run.stats?.totalRetries || 0;
			});
		}

		const retryTrend = totalRetries > (historicalRetryCount / 3) * 1.5 ? "increasing" : "stable";

		if (retrySuccessRate < 70) {
			// Create HTML list for each retry test (collapsible format)
			const testList = testsWithRetries
				.map((test) => {
					const escapedName = escapeHtml(test.name);
					const retryCount = test.retries || 0;
					const statusIcon = test.status === "passed" ? "✅" : "❌";
					return `<div style="margin: 6px 0; padding: 4px 0;"><a href="#" data-tw-goto="${escapedName}" style="color: white; text-decoration: underline; font-weight: 700;">${statusIcon} "${escapedName}"</a> <span style="color: #fee2e2; font-weight: 500;">(${retryCount} retry${retryCount > 1 ? "ies" : ""})</span></div>`;
				})
				.join("");

			insights.push({
				type: "critical",
				icon: "🔄",
				title: "Low Retry Success Rate",
				message: `Only ${retrySuccessRate}% of retried tests passed | ${testsWithRetries.length} tests needed ${totalRetries} retries (avg: ${avgRetriesPerTest}) | Consider test stability fixes:<br><style>.retry-summary{cursor:pointer;color:#fee2e2;font-weight:600;user-select:none;background:transparent;padding:6px 8px;border-radius:4px;transition:box-shadow 0.2s ease;list-style:none;display:block;}.retry-summary:hover{background:transparent !important;box-shadow:0 2px 8px rgba(0,0,0,0.2);}.retry-summary::-webkit-details-marker{display:none;}</style><details style="margin-top: 8px;"><summary class="retry-summary">📋 Click to view ${testsWithRetries.length} test(s) with retries</summary><div style="margin-top: 8px; padding-left: 10px; border-left: 2px solid rgba(255,255,255,0.3);">${testList}</div></details>`,
				category: "retry-analysis",
				isHtml: true,
			});
		} else if (retryTrend === "increasing") {
			// Create HTML list for each retry test (collapsible format)
			const testList = testsWithRetries
				.map((test) => {
					const escapedName = escapeHtml(test.name);
					const retryCount = test.retries || 0;
					const statusIcon = test.status === "passed" ? "✅" : "❌";
					return `<div style="margin: 6px 0; padding: 4px 0;"><a href="#" data-tw-goto="${escapedName}" style="color: white; text-decoration: underline; font-weight: 700;">${statusIcon} "${escapedName}"</a> <span style="color: #fef3c7; font-weight: 500;">(${retryCount} retry${retryCount > 1 ? "ies" : ""})</span></div>`;
				})
				.join("");

			insights.push({
				type: "warning",
				icon: "📈",
				title: "Increasing Retry Usage",
				message: `${testsWithRetries.length} tests required retries (${totalRetries} total, up from avg ${(historicalRetryCount / 3).toFixed(0)}) | Environment instability possible:<br><style>.retry-summary{cursor:pointer;color:#fef3c7;font-weight:600;user-select:none;background:transparent;padding:6px 8px;border-radius:4px;transition:box-shadow 0.2s ease;list-style:none;display:block;}.retry-summary:hover{background:transparent !important;box-shadow:0 2px 8px rgba(0,0,0,0.2);}.retry-summary::-webkit-details-marker{display:none;}</style><details style="margin-top: 8px;"><summary class="retry-summary">📋 Click to view ${testsWithRetries.length} test(s) with retries</summary><div style="margin-top: 8px; padding-left: 10px; border-left: 2px solid rgba(255,255,255,0.3);">${testList}</div></details>`,
				category: "retry-analysis",
				isHtml: true,
			});
		}

		// Identify "retry-dependent" tests (always need retries)
		const retryDependentTests = [];
		tests.forEach((test) => {
			if (test.retries && test.retries > 0 && history.length >= 3) {
				let retryCount = 0;
				history.slice(-3).forEach((run) => {
					const historicalTest = findTestInHistory(test.name, run);
					if (historicalTest && historicalTest.retries > 0) {
						retryCount++;
					}
				});

				if (retryCount >= 2) {
					// Retry in 2 out of last 3 runs
					retryDependentTests.push(test.name);
				}
			}
		});

		if (retryDependentTests.length > 0) {
			// Create HTML list for each retry-dependent test (collapsible format)
			const testList = retryDependentTests
				.map((testName) => {
					const escapedName = escapeHtml(testName);
					return `<div style="margin: 6px 0; padding: 4px 0;"><a href="#" data-tw-goto="${escapedName}" style="color: white; text-decoration: underline; font-weight: 700;">"${escapedName}"</a></div>`;
				})
				.join("");

			insights.push({
				type: "warning",
				icon: "🔁",
				title: "Retry-Dependent Tests Detected",
				message: `${retryDependentTests.length} test(s) consistently need retries - Investigate root cause:<br><style>.retry-summary{cursor:pointer;color:#fef3c7;font-weight:600;user-select:none;background:transparent;padding:6px 8px;border-radius:4px;transition:box-shadow 0.2s ease;list-style:none;display:block;}.retry-summary:hover{background:transparent !important;box-shadow:0 2px 8px rgba(0,0,0,0.2);}.retry-summary::-webkit-details-marker{display:none;}</style><details style="margin-top: 8px;"><summary class="retry-summary">📋 Click to view ${retryDependentTests.length} retry-dependent test(s)</summary><div style="margin-top: 8px; padding-left: 10px; border-left: 2px solid rgba(255,255,255,0.3);">${testList}</div></details>`,
				category: "retry-analysis",
				isHtml: true, // Flag to indicate this message contains HTML
			});
		}
	}

	return insights;
}

/**
 * 2. CHRONIC/PERSISTENT FAILURE DETECTION
 * Identifies tests failing for 5+ consecutive runs - likely broken, not flaky
 */
function detectChronicFailures(tests, history) {
	const insights = [];

	if (history.length < 5) return insights;

	const chronicFailures = [];

	tests
		.filter((t) => t.status === "failed")
		.forEach((test) => {
			let consecutiveFailures = 1; // Current run

			// Check last 5+ runs
			for (let i = history.length - 1; i >= Math.max(0, history.length - 5); i--) {
				const historicalTest = findTestInHistory(test.name, history[i]);
				if (historicalTest && historicalTest.status === "failed") {
					consecutiveFailures++;
				} else {
					break;
				}
			}

			if (consecutiveFailures >= 5) {
				chronicFailures.push({
					name: test.name,
					runs: consecutiveFailures,
					filePath: test.filePath,
				});
			}
		});

	if (chronicFailures.length > 0) {
		const longestFailure = Math.max(...chronicFailures.map((f) => f.runs));
		const sortedFailures = chronicFailures.sort((a, b) => b.runs - a.runs);

		// Create HTML list for each chronic failure test (collapsible format)
		const testList = sortedFailures
			.map((failure) => {
				const escapedName = escapeHtml(failure.name);
				return `<div style="margin: 6px 0; padding: 4px 0;"><a href="#" data-tw-goto="${escapedName}" style="color: white; text-decoration: underline; font-weight: 700;">❌ "${escapedName}"</a> <span style="color: #fee2e2; font-weight: 500;">(${failure.runs} consecutive failures)</span></div>`;
			})
			.join("");

		insights.push({
			type: "critical",
			icon: "🔥",
			title: "Chronic Failures Detected",
			message: `${chronicFailures.length} test(s) failing for ${longestFailure}+ consecutive runs | These are likely BROKEN, not flaky | Priority fix needed:<br><style>.chronic-summary{cursor:pointer;color:#fee2e2;font-weight:600;user-select:none;background:transparent;padding:6px 8px;border-radius:4px;transition:box-shadow 0.2s ease;list-style:none;display:block;}.chronic-summary:hover{background:transparent !important;box-shadow:0 2px 8px rgba(0,0,0,0.2);}.chronic-summary::-webkit-details-marker{display:none;}</style><details style="margin-top: 8px;"><summary class="chronic-summary">📋 Click to view ${chronicFailures.length} chronic failure test(s)</summary><div style="margin-top: 8px; padding-left: 10px; border-left: 2px solid rgba(255,255,255,0.3);">${testList}</div></details>`,
			category: "chronic-failures",
			isHtml: true, // Flag to indicate this message contains HTML
		});
	}

	return insights;
}

/**
 * 3. RECOVERY TIME ANALYSIS
 * Measures how long it takes for failed tests to recover
 */
function analyzeRecoveryTime(tests, history) {
	const insights = [];

	if (history.length < 3) return insights;

	const recoveredTests = [];
	const stillFailingTests = [];

	tests
		.filter((t) => t.status === "passed")
		.forEach((test) => {
			// Check if it was failing in previous runs
			let wasFailingCount = 0;
			let lastFailureIndex = -1;

			for (let i = history.length - 1; i >= 0; i--) {
				const historicalTest = findTestInHistory(test.name, history[i]);
				if (historicalTest && historicalTest.status === "failed") {
					wasFailingCount++;
					if (lastFailureIndex === -1) {
						lastFailureIndex = i;
					}
				}
			}

			if (wasFailingCount > 0 && lastFailureIndex === history.length - 1) {
				// Recovered in this run
				recoveredTests.push({
					name: test.name,
					failedRuns: wasFailingCount,
				});
			}
		});

	// Check tests still failing
	tests
		.filter((t) => t.status === "failed")
		.forEach((test) => {
			let failureStreak = 1;
			for (let i = history.length - 1; i >= 0; i--) {
				const historicalTest = findTestInHistory(test.name, history[i]);
				if (historicalTest && historicalTest.status === "failed") {
					failureStreak++;
				} else {
					break;
				}
			}

			if (failureStreak > 2) {
				stillFailingTests.push({
					name: test.name,
					streak: failureStreak,
				});
			}
		});

	if (recoveredTests.length > 0) {
		insights.push({
			type: "success",
			icon: "🎉",
			title: "Test Recovery",
			message: `${recoveredTests.length} test(s) recovered from failures | ${recoveredTests
				.slice(0, 3)
				.map((t) => escapeHtml(t.name))
				.join(", ")}${recoveredTests.length > 3 ? "..." : ""}`,
			category: "recovery",
		});
	}

	if (stillFailingTests.length > 0) {
		const longestStreak = Math.max(...stillFailingTests.map((t) => t.streak));
		insights.push({
			type: "warning",
			icon: "⏰",
			title: "Delayed Recovery",
			message: `${stillFailingTests.length} test(s) still failing after ${longestStreak} runs | Recovery time exceeding normal - requires immediate attention`,
			category: "recovery",
			details: stillFailingTests,
		});
	}

	return insights;
}

/**
 * 4. TEST INSTABILITY SCORE
 * Calculates a stability score based on pass/fail pattern volatility
 */
function calculateInstabilityScore(tests, history) {
	const insights = [];

	if (history.length < 7) return insights;

	const instabilityScores = [];

	tests.forEach((test) => {
		const last7Statuses = [];

		// Collect last 7 run statuses
		for (let i = history.length - 1; i >= Math.max(0, history.length - 7); i--) {
			const historicalTest = findTestInHistory(test.name, history[i]);
			if (historicalTest) {
				last7Statuses.push(historicalTest.status === "passed" ? 1 : 0);
			}
		}

		if (last7Statuses.length >= 5) {
			// Calculate volatility (status changes)
			let changes = 0;
			for (let i = 1; i < last7Statuses.length; i++) {
				if (last7Statuses[i] !== last7Statuses[i - 1]) {
					changes++;
				}
			}

			const instabilityScore = (changes / (last7Statuses.length - 1)) * 100;
			const passRate = (last7Statuses.reduce((a, b) => a + b, 0) / last7Statuses.length) * 100;

			// High instability: 40%+ status changes with 30-70% pass rate (true flakiness)
			if (instabilityScore >= 40 && passRate >= 30 && passRate <= 70) {
				instabilityScores.push({
					name: test.name,
					score: instabilityScore.toFixed(0),
					passRate: passRate.toFixed(0),
					changes,
				});
			}
		}
	});

	if (instabilityScores.length > 0) {
		instabilityScores.sort((a, b) => parseFloat(b.score) - parseFloat(a.score));
		const topUnstable = instabilityScores.slice(0, 3);

		insights.push({
			type: "critical",
			icon: "⚡",
			title: "High Test Instability Detected",
			message: `${instabilityScores.length} test(s) showing erratic behavior | Top unstable: ${topUnstable.map((t) => `${escapeHtml(t.name)} (${t.score}% volatility)`).join(", ")} | Non-deterministic failures`,
			category: "instability",
			details: instabilityScores,
		});
	}

	return insights;
}

/**
 * 5. DURATION ANOMALY DETECTION
 * Identifies tests with abnormal duration spikes (>2x standard deviation)
 */
function detectDurationAnomalies(tests, history) {
	const insights = [];

	if (history.length < 5) return insights;

	const anomalies = [];

	tests.forEach((test) => {
		const historicalDurations = [];

		// Collect last 5 run durations
		for (let i = history.length - 1; i >= Math.max(0, history.length - 5); i--) {
			const historicalTest = findTestInHistory(test.name, history[i]);
			if (historicalTest && historicalTest.duration) {
				historicalDurations.push(historicalTest.duration);
			}
		}

		if (historicalDurations.length >= 3) {
			const mean = historicalDurations.reduce((a, b) => a + b, 0) / historicalDurations.length;
			const variance =
				historicalDurations.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / historicalDurations.length;
			const stdDev = Math.sqrt(variance);

			const currentDuration = test.duration || 0;
			const zScore = stdDev > 0 ? (currentDuration - mean) / stdDev : 0;

			// Anomaly: >2 standard deviations from mean
			if (Math.abs(zScore) > 2) {
				const percentChange = (((currentDuration - mean) / mean) * 100).toFixed(0);
				anomalies.push({
					name: test.name,
					current: formatDuration(currentDuration),
					avg: formatDuration(mean),
					change: percentChange,
					type: zScore > 0 ? "slower" : "faster",
				});
			}
		}
	});

	const slowerTests = anomalies.filter((a) => a.type === "slower");
	const fasterTests = anomalies.filter((a) => a.type === "faster");

	if (slowerTests.length > 0) {
		insights.push({
			type: "warning",
			icon: "🐌",
			title: "Duration Anomalies - Slower Tests",
			message: `${slowerTests.length} test(s) running significantly slower than usual | ${slowerTests
				.slice(0, 2)
				.map((t) => `${escapeHtml(t.name)}: ${t.current} (avg: ${t.avg}, ${t.change}%)`)
				.join(", ")} | Performance issue or data problem?`,
			category: "duration-anomaly",
		});
	}

	if (fasterTests.length >= 3) {
		insights.push({
			type: "info",
			icon: "⚡",
			title: "Duration Anomalies - Faster Tests",
			message: `${fasterTests.length} test(s) completing much faster | ${fasterTests
				.slice(0, 2)
				.map((t) => `${escapeHtml(t.name)}: ${t.current} (was: ${t.avg})`)
				.join(", ")} | Performance optimization or skipped steps?`,
			category: "duration-anomaly",
		});
	}

	return insights;
}

/**
 * 6. TIME-OF-DAY PERFORMANCE PATTERN
 * Analyzes if failures/slowness occur at specific times
 */
function analyzeTimeOfDayPatterns(history) {
	const insights = [];

	if (history.length < 10) return insights;

	const timePatterns = {
		morning: { failures: 0, runs: 0, avgDuration: 0 }, // 6-12
		afternoon: { failures: 0, runs: 0, avgDuration: 0 }, // 12-18
		evening: { failures: 0, runs: 0, avgDuration: 0 }, // 18-24
		night: { failures: 0, runs: 0, avgDuration: 0 }, // 0-6
	};

	history.forEach((run) => {
		const hour = new Date(run.timestamp).getHours();
		const timeSlot =
			hour >= 6 && hour < 12 ? "morning" : hour >= 12 && hour < 18 ? "afternoon" : hour >= 18 ? "evening" : "night";

		const summary = run.stats?.summary || run;
		timePatterns[timeSlot].failures += summary.failed || 0;
		timePatterns[timeSlot].runs++;
		timePatterns[timeSlot].avgDuration += summary.duration || 0;
	});

	// Calculate averages
	Object.keys(timePatterns).forEach((slot) => {
		if (timePatterns[slot].runs > 0) {
			timePatterns[slot].avgDuration /= timePatterns[slot].runs;
			timePatterns[slot].failureRate = timePatterns[slot].failures / timePatterns[slot].runs;
		}
	});

	// Find worst time slot
	const sortedByFailures = Object.entries(timePatterns)
		.filter(([, data]) => data.runs >= 2)
		.sort((a, b) => b[1].failureRate - a[1].failureRate);

	if (sortedByFailures.length > 1) {
		const worst = sortedByFailures[0];
		const best = sortedByFailures[sortedByFailures.length - 1];

		if (worst[1].failureRate > best[1].failureRate * 1.5) {
			const timeLabels = {
				morning: "🌅 Morning (6AM-12PM)",
				afternoon: "☀️ Afternoon (12PM-6PM)",
				evening: "🌆 Evening (6PM-12AM)",
				night: "🌙 Night (12AM-6AM)",
			};

			insights.push({
				type: "warning",
				icon: "⏰",
				title: "Time-of-Day Failure Pattern",
				message: `Tests ${((worst[1].failureRate / best[1].failureRate) * 100 - 100).toFixed(0)}% more likely to fail during ${timeLabels[worst[0]]} | Avg ${worst[1].failureRate.toFixed(1)} failures vs ${best[1].failureRate.toFixed(1)} during ${timeLabels[best[0]]} | Deployment or load timing issue?`,
				category: "time-pattern",
			});
		}
	}

	return insights;
}

/**
 * 7. WEEKEND VS WEEKDAY ANALYSIS
 * Compares test stability between weekdays and weekends
 */
function analyzeWeekendVsWeekday(history) {
	const insights = [];

	if (history.length < 14) return insights;

	const weekdayStats = { runs: 0, failures: 0, totalTests: 0 };
	const weekendStats = { runs: 0, failures: 0, totalTests: 0 };

	history.forEach((run) => {
		const day = new Date(run.timestamp).getDay();
		const isWeekend = day === 0 || day === 6;
		const summary = run.stats?.summary || run;

		const stats = isWeekend ? weekendStats : weekdayStats;
		stats.runs++;
		stats.failures += summary.failed || 0;
		stats.totalTests += summary.tests || 0;
	});

	if (weekdayStats.runs >= 5 && weekendStats.runs >= 2) {
		const weekdayFailRate = weekdayStats.totalTests > 0 ? (weekdayStats.failures / weekdayStats.totalTests) * 100 : 0;
		const weekendFailRate = weekendStats.totalTests > 0 ? (weekendStats.failures / weekendStats.totalTests) * 100 : 0;

		const difference = Math.abs(weekendFailRate - weekdayFailRate);

		if (difference > 10) {
			const worse = weekendFailRate > weekdayFailRate ? "weekends" : "weekdays";
			const worseRate = Math.max(weekendFailRate, weekdayFailRate);
			const betterRate = Math.min(weekendFailRate, weekdayFailRate);

			insights.push({
				type: "info",
				icon: "📅",
				title: "Weekend vs Weekday Pattern",
				message: `Tests perform ${difference.toFixed(1)}% worse during ${worse} | ${worse}: ${worseRate.toFixed(1)}% fail rate vs ${betterRate.toFixed(1)}% | Deployment schedule or environment difference?`,
				category: "temporal-pattern",
			});
		}
	}

	return insights;
}

/**
 * 8. FAILURE CLUSTERING ANALYSIS
 * Detects if failures are concentrated in specific areas
 */
function analyzeFailureClustering(tests, currentStats) {
	const insights = [];

	const failedTests = tests.filter((t) => t.status === "failed");
	if (failedTests.length === 0) return insights;

	// Group by file/module
	const failuresByModule = {};
	failedTests.forEach((test) => {
		const module = extractModule(test.filePath);
		failuresByModule[module] = (failuresByModule[module] || 0) + 1;
	});

	const totalModules = Object.keys(currentStats.moduleStats || {}).length;
	const modulesWithFailures = Object.keys(failuresByModule).length;

	// Clustering: >50% failures in <30% of modules
	const clusteringRatio = modulesWithFailures / totalModules;
	const concentrationRatio = Math.max(...Object.values(failuresByModule)) / failedTests.length;

	if (clusteringRatio < 0.3 && concentrationRatio > 0.5) {
		const topModule = Object.entries(failuresByModule).sort((a, b) => b[1] - a[1])[0];

		insights.push({
			type: "warning",
			icon: "🎯",
			title: "Failure Clustering Detected",
			message: `${(concentrationRatio * 100).toFixed(0)}% of failures concentrated in ${modulesWithFailures}/${totalModules} modules | Hotspot: ${topModule[0]} (${topModule[1]} failures) | Shared dependency or integration issue?`,
			category: "clustering",
		});
	}

	return insights;
}

/**
 * 9. SUCCESS RATE VOLATILITY
 * Measures stability of success rates over time
 */
function analyzeSuccessRateVolatility(history) {
	const insights = [];

	if (history.length < 7) return insights;

	const last7Rates = history.slice(-7).map((run) => {
		const summary = run.stats?.summary || run;
		return summary.tests > 0 ? (summary.passed / summary.tests) * 100 : 0;
	});

	const mean = last7Rates.reduce((a, b) => a + b, 0) / last7Rates.length;
	const variance = last7Rates.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / last7Rates.length;
	const stdDev = Math.sqrt(variance);
	const coefficientOfVariation = mean > 0 ? (stdDev / mean) * 100 : 0;

	// High volatility: CV > 15%
	if (coefficientOfVariation > 15) {
		const range = `${Math.min(...last7Rates).toFixed(1)}%-${Math.max(...last7Rates).toFixed(1)}%`;

		insights.push({
			type: "warning",
			icon: "📊",
			title: "High Success Rate Volatility",
			message: `Success rate fluctuating significantly over last 7 runs (${range}, CV: ${coefficientOfVariation.toFixed(1)}%) | Unstable test environment or infrastructure issues`,
			category: "volatility",
		});
	} else if (coefficientOfVariation < 5 && mean > 90) {
		insights.push({
			type: "success",
			icon: "🎯",
			title: "Excellent Stability",
			message: `Consistent ${mean.toFixed(1)}% success rate over last 7 runs (CV: ${coefficientOfVariation.toFixed(1)}%) | Test suite is stable and reliable`,
			category: "volatility",
		});
	}

	return insights;
}

/**
 * 10. PREDICTIVE FAILURE RISK
 * Predicts likelihood of failures in next run based on patterns
 */
function predictFailureRisk(tests, history, currentStats) {
	const insights = [];

	if (history.length < 10) return insights;

	const riskFactors = [];

	// Factor 1: Declining trend in last 5 runs
	const last5Rates = history.slice(-5).map((run) => {
		const summary = run.stats?.summary || run;
		return summary.tests > 0 ? (summary.passed / summary.tests) * 100 : 100;
	});
	const trendSlope = (last5Rates[4] - last5Rates[0]) / 5;
	if (trendSlope < -2) {
		riskFactors.push(`Declining trend (-${Math.abs(trendSlope).toFixed(1)}% per run)`);
	}

	// Factor 2: Increasing retry dependency
	const currentRetries = currentStats.totalRetries || 0;
	const avgHistoricalRetries = history.slice(-5).reduce((sum, run) => sum + (run.stats?.totalRetries || 0), 0) / 5;
	if (currentRetries > avgHistoricalRetries * 1.5) {
		riskFactors.push(`Retry usage up ${((currentRetries / avgHistoricalRetries - 1) * 100).toFixed(0)}%`);
	}

	// Factor 3: High current failure rate
	const currentFailRate =
		currentStats.summary.tests > 0 ? (currentStats.summary.failed / currentStats.summary.tests) * 100 : 0;
	if (currentFailRate > 15) {
		riskFactors.push(`Current ${currentFailRate.toFixed(0)}% failure rate`);
	}

	// Factor 4: Multiple flaky tests
	const flakyCount = tests.filter((t) => t.retries && t.retries > 0).length;
	if (flakyCount > currentStats.summary.tests * 0.2) {
		riskFactors.push(`${flakyCount} flaky tests (${((flakyCount / currentStats.summary.tests) * 100).toFixed(0)}%)`);
	}

	// Calculate risk score
	const riskScore = riskFactors.length * 25; // Each factor = 25% risk

	if (riskScore >= 50) {
		insights.push({
			type: riskScore >= 75 ? "critical" : "warning",
			icon: "🔮",
			title: "High Failure Risk Predicted",
			message: `${riskScore}% risk of increased failures in next run | Risk factors: ${riskFactors.join(", ")} | Recommend: environment check, test review, or infrastructure scaling`,
			category: "predictive",
		});
	} else if (riskScore === 0 && currentFailRate < 5) {
		insights.push({
			type: "success",
			icon: "✨",
			title: "Low Failure Risk",
			message: `Excellent test health indicators | <5% failure rate, stable trends | System performing optimally`,
			category: "predictive",
		});
	}

	return insights;
}

/**
 * 11. TEST STATUS CHANGES (NEW FAILURES & RECOVERED TESTS)
 * Detects tests that changed status compared to the previous run:
 * - New Failures: Tests that passed in previous run but failed in current run
 * - Recovered Tests: Tests that failed in previous run but passed in current run
 */
function detectTestStatusChanges(tests, history) {
	const insights = [];

	if (history.length === 0) return insights;

	const lastRun = history[history.length - 1];
	const regressedTests = [];
	const recoveredTests = [];

	// Get all tests from last run
	const lastRunTests = [];
	if (lastRun.stats?.moduleStats) {
		Object.values(lastRun.stats.moduleStats).forEach((moduleStat) => {
			if (moduleStat.tests) {
				lastRunTests.push(...moduleStat.tests);
			}
		});
	}

	// Find regressed tests (passed → failed)
	tests
		.filter((t) => t.status === "failed")
		.forEach((test) => {
			const previousTest = lastRunTests.find((t) => t.name === test.name);
			if (previousTest && previousTest.status === "passed") {
				regressedTests.push(test.name);
			}
		});

	// Find recovered tests (failed → passed)
	tests
		.filter((t) => t.status === "passed")
		.forEach((test) => {
			const previousTest = lastRunTests.find((t) => t.name === test.name);
			if (previousTest && previousTest.status === "failed") {
				recoveredTests.push(test.name);
			}
		});

	// Only create insight if there are changes
	if (regressedTests.length > 0 || recoveredTests.length > 0) {
		let sections = [];
		
		// Add regressed tests section
		if (regressedTests.length > 0) {
			const regressedList = regressedTests
				.map((testName) => {
					const escapedName = escapeHtml(testName);
					return `<div style="margin: 6px 0; padding: 4px 0;"><a href="#" data-tw-goto="${escapedName}" style="color: white; text-decoration: underline; font-weight: 700;">❌ "${escapedName}"</a></div>`;
				})
				.join("");
			
			sections.push(`
				<div style="margin-bottom: 16px;">
					<div style="color: #fee2e2; font-weight: 600; font-size: 13px; margin-bottom: 8px; display: flex; align-items: center;">
						<span style="font-size: 16px; margin-right: 6px;">🆕</span>
						<span>New Failures (${regressedTests.length})</span>
					</div>
					<div style="color: #fee2e2; font-size: 12px; opacity: 0.9; margin-bottom: 8px;">
						These tests passed in the last run but failed now
					</div>
					<style>.regressed-summary{cursor:pointer;color:#fee2e2;font-weight:600;user-select:none;background:transparent;padding:6px 8px;border-radius:4px;transition:box-shadow 0.2s ease;list-style:none;display:block;}.regressed-summary:hover{background:transparent !important;box-shadow:0 2px 8px rgba(0,0,0,0.2);}.regressed-summary::-webkit-details-marker{display:none;}</style>
					<details style="margin-top: 4px;">
						<summary class="regressed-summary">📋 Click to view ${regressedTests.length} regressed test(s)</summary>
						<div style="margin-top: 8px; padding-left: 10px; border-left: 2px solid rgba(255,255,255,0.3);">${regressedList}</div>
					</details>
				</div>
			`);
		}

		// Add recovered tests section
		if (recoveredTests.length > 0) {
			const recoveredList = recoveredTests
				.map((testName) => {
					const escapedName = escapeHtml(testName);
					return `<div style="margin: 6px 0; padding: 4px 0;"><a href="#" data-tw-goto="${escapedName}" style="color: white; text-decoration: underline; font-weight: 700;">✅ "${escapedName}"</a></div>`;
				})
				.join("");
			
			sections.push(`
				<div style="margin-bottom: 8px;">
					<div style="color: #dcfce7; font-weight: 600; font-size: 13px; margin-bottom: 8px; display: flex; align-items: center;">
						<span style="font-size: 16px; margin-right: 6px;">💚</span>
						<span>Recovered Tests (${recoveredTests.length})</span>
					</div>
					<div style="color: #dcfce7; font-size: 12px; opacity: 0.9; margin-bottom: 8px;">
						These tests failed in the last run but passed now
					</div>
					<style>.recovered-summary{cursor:pointer;color:#dcfce7;font-weight:600;user-select:none;background:transparent;padding:6px 8px;border-radius:4px;transition:box-shadow 0.2s ease;list-style:none;display:block;}.recovered-summary:hover{background:transparent !important;box-shadow:0 2px 8px rgba(0,0,0,0.2);}.recovered-summary::-webkit-details-marker{display:none;}</style>
					<details style="margin-top: 4px;">
						<summary class="recovered-summary">📋 Click to view ${recoveredTests.length} recovered test(s)</summary>
						<div style="margin-top: 8px; padding-left: 10px; border-left: 2px solid rgba(255,255,255,0.3);">${recoveredList}</div>
					</details>
				</div>
			`);
		}

		// Determine insight type based on content
		const type = regressedTests.length > 0 ? (recoveredTests.length > 0 ? "warning" : "critical") : "success";
		const icon = regressedTests.length > 0 && recoveredTests.length > 0 ? "🔄" : (regressedTests.length > 0 ? "🆕" : "💚");
		
		let title = "Test Status Changes";
		let summary = [];
		if (regressedTests.length > 0) summary.push(`${regressedTests.length} new failure(s)`);
		if (recoveredTests.length > 0) summary.push(`${recoveredTests.length} recovered`);

		insights.push({
			type: type,
			icon: icon,
			title: title,
			message: `${summary.join(" | ")} | Tests changed status compared to last run:<br><br>${sections.join("")}`,
			category: "test-status-changes",
			isHtml: true,
		});
	}

	return insights;
}

// ============ HELPER FUNCTIONS ============

function findTestInHistory(testName, historyRun) {
	const allTests = [];
	if (historyRun.stats?.moduleStats) {
		Object.values(historyRun.stats.moduleStats).forEach((moduleStat) => {
			if (moduleStat.tests) {
				allTests.push(...moduleStat.tests);
			}
		});
	}
	return allTests.find((t) => t.name === testName);
}

function extractModule(filePath) {
	if (!filePath) return "unknown";
	const parts = filePath.split("/");
	return parts[parts.length - 2] || parts[parts.length - 1] || "unknown";
}

function formatDuration(ms) {
	if (ms < 1000) return `${ms}ms`;
	const seconds = (ms / 1000).toFixed(1);
	if (ms < 60000) return `${seconds}s`;
	const minutes = Math.floor(ms / 60000);
	const remainingSeconds = Math.floor((ms % 60000) / 1000);
	return `${minutes}m ${remainingSeconds}s`;
}

// ============ MAIN EXPORT ============

function generateAdvancedAIInsights(tests, history, currentStats) {
	const allInsights = [];

	// Run all analysis functions
	allInsights.push(...detectTestStatusChanges(tests, history)); // NEW: Detect test status changes (regressed & recovered tests in one insight)
	allInsights.push(...analyzeRetryEffectiveness(tests, history));
	allInsights.push(...detectChronicFailures(tests, history));
	allInsights.push(...analyzeRecoveryTime(tests, history));
	allInsights.push(...calculateInstabilityScore(tests, history));
	allInsights.push(...detectDurationAnomalies(tests, history));
	allInsights.push(...analyzeTimeOfDayPatterns(history));
	allInsights.push(...analyzeWeekendVsWeekday(history));
	allInsights.push(...analyzeFailureClustering(tests, currentStats));
	allInsights.push(...analyzeSuccessRateVolatility(history));
	allInsights.push(...predictFailureRisk(tests, history, currentStats));

	return allInsights;
}

module.exports = {
	generateAdvancedAIInsights,
	analyzeRetryEffectiveness,
	detectChronicFailures,
	analyzeRecoveryTime,
	calculateInstabilityScore,
	detectDurationAnomalies,
	analyzeTimeOfDayPatterns,
	analyzeWeekendVsWeekday,
	analyzeFailureClustering,
	analyzeSuccessRateVolatility,
	predictFailureRisk,
	detectTestStatusChanges,
};
