#!/usr/bin/env node

/**
 * traceWave UI Test Report Generator - LOCAL MODE
 * Lightweight version for local development
 * - No history tracking
 * - No AI insights
 * - Only "All Tests" tab open
 * - Fast and simple
 */

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { loadConfig } = require("./reportConfig");
const { faviconLink } = require("./theme/branding");
const { emojiIconScript, testDetailCss } = require("./theme/emoji-icons");
const { TOKENS } = require("./theme/cockpit-theme");
const { processHtmlForReport } = require("./utils/emojiNormalizer");

// Load configuration
const CONFIG = loadConfig();

// Helper functions (reused from main report)
function getScreenshotDataUrl(screenshotPath) {
	try {
		if (!screenshotPath || !fs.existsSync(screenshotPath)) {
			return null;
		}
		const imageBuffer = fs.readFileSync(screenshotPath);
		const base64Image = imageBuffer.toString("base64");
		const ext = path.extname(screenshotPath).toLowerCase();
		const mimeType = ext === ".png" ? "image/png" : "image/jpeg";
		return `data:${mimeType};base64,${base64Image}`;
	} catch (error) {
		console.warn(`⚠️  Failed to read screenshot: ${screenshotPath}`, error.message);
		return null;
	}
}

// Helper function to find video path for a test
// testStartTime: Test start time in milliseconds (from customTestData.startTime)
// testDuration: Test duration in milliseconds (from customTestData.duration)
function getVideoDataUrl(
	testId,
	testAttachments,
	testNameForSearch = null,
	moduleForSearch = null,
	testStartTime = null,
	testDuration = null
) {
	// Check if video recording is enabled
	if (!CONFIG.features?.enableVideoRecording) {
		return null;
	}

	// PRIORITY 1: Check if video is in attachments (Playwright already matched it correctly)
	// Playwright stores both video.webm (before-hook) and video-1.webm (test execution)
	// We want video-1.webm (test execution), not video.webm (before-hook)

	// Find all video attachments
	const allVideoAttachments =
		testAttachments?.filter((a) => a.contentType === "video/webm" || a.name === "video" || a.path?.endsWith(".webm")) ||
		[];

	// Prefer numbered videos (video-1.webm, video-2.webm) over video.webm
	// These are test execution videos, not before-hook
	let videoAttachment = null;
	let largestVideoAttachment = null;
	let largestSize = 0;

	for (const attachment of allVideoAttachments) {
		// Skip before-hook videos by name/path
		if (
			attachment.name?.toLowerCase().includes("before") ||
			attachment.name?.toLowerCase().includes("hook") ||
			attachment.path?.toLowerCase().includes("before") ||
			attachment.path?.toLowerCase().includes("hook")
		) {
			continue;
		}

		// Prefer numbered videos (video-1.webm, video-2.webm) - these are test execution
		if (attachment.path?.includes("video-") && attachment.path.match(/video-\d+\.webm/)) {
			// Get file size if path exists
			let fileSize = 0;
			if (attachment.path && fs.existsSync(attachment.path)) {
				fileSize = fs.statSync(attachment.path).size;
			} else {
				// Try relative path
				const relPath = path.join(process.cwd(), attachment.path);
				if (fs.existsSync(relPath)) {
					fileSize = fs.statSync(relPath).size;
				}
			}

			if (fileSize > largestSize) {
				largestSize = fileSize;
				largestVideoAttachment = attachment;
			}
		}
	}

	// Use largest numbered video if found, otherwise use any video (but check size)
	if (largestVideoAttachment) {
		videoAttachment = largestVideoAttachment;
	} else {
		// Fallback: use largest video attachment (but skip small ones - likely before-hook)
		for (const attachment of allVideoAttachments) {
			if (attachment.path) {
				let fileSize = 0;
				if (fs.existsSync(attachment.path)) {
					fileSize = fs.statSync(attachment.path).size;
				} else {
					const relPath = path.join(process.cwd(), attachment.path);
					if (fs.existsSync(relPath)) {
						fileSize = fs.statSync(relPath).size;
					}
				}

				// Skip small videos (likely before-hook)
				if (fileSize > 100000 && fileSize > largestSize) {
					// At least 100KB
					largestSize = fileSize;
					largestVideoAttachment = attachment;
				}
			}
		}

		if (largestVideoAttachment) {
			videoAttachment = largestVideoAttachment;
		}
	}

	// If found in attachments, use it (Playwright already matched it correctly)
	if (videoAttachment?.path) {
		let actualPath = videoAttachment.path;
		if (!fs.existsSync(actualPath)) {
			// Try relative path from project root
			const relativePath = path.join(process.cwd(), videoAttachment.path);
			if (fs.existsSync(relativePath)) {
				actualPath = relativePath;
			} else {
				// Try absolute path
				const absolutePath = path.isAbsolute(videoAttachment.path)
					? videoAttachment.path
					: path.resolve(process.cwd(), videoAttachment.path);
				if (fs.existsSync(absolutePath)) {
					actualPath = absolutePath;
				} else {
					return null;
				}
			}
		}

		// Convert video to base64 data URL (like screenshot)
		try {
			const videoBuffer = fs.readFileSync(actualPath);
			const base64Video = videoBuffer.toString("base64");
			return `data:video/webm;base64,${base64Video}`;
		} catch (error) {
			console.warn(`⚠️  Failed to read video: ${actualPath}`, error.message);
			return null;
		}
	}

	// PRIORITY 2: Try exact test.id match directory (most reliable)
	const testResultsDir = path.join(process.cwd(), "test-results");
	if (fs.existsSync(testResultsDir) && testId) {
		try {
			const exactDir = path.join(testResultsDir, testId);
			if (fs.existsSync(exactDir) && fs.statSync(exactDir).isDirectory()) {
				// Prefer numbered videos (test execution) over video.webm (before-hook)
				for (let i = 1; i <= 5; i++) {
					const numberedVideoPath = path.join(exactDir, `video-${i}.webm`);
					if (fs.existsSync(numberedVideoPath)) {
						// If we have test start time, verify video modification time matches
						if (testStartTime) {
							const videoStats = fs.statSync(numberedVideoPath);
							const videoModTime = videoStats.mtime.getTime();
							const testEndTime = testStartTime + (testDuration || 0);
							// Video should be modified during or shortly after test execution
							// Allow 5 second tolerance for file system delays
							const timeDiff = Math.abs(videoModTime - testEndTime);
							if (timeDiff > 5000 && videoModTime < testStartTime - 1000) {
								// Video was modified before test started or too long after - likely wrong video
								continue;
							}
						}

						const stats = fs.statSync(numberedVideoPath);
						console.log(`📹 Found test execution video: video-${i}.webm (${(stats.size / 1024).toFixed(2)} KB)`);
						try {
							const videoBuffer = fs.readFileSync(numberedVideoPath);
							const base64Video = videoBuffer.toString("base64");
							return `data:video/webm;base64,${base64Video}`;
						} catch (error) {
							console.warn(`⚠️  Failed to read video: ${numberedVideoPath}`, error.message);
							return null;
						}
					}
				}
			}
		} catch (error) {
			// Continue to next method
		}
	}

	// PRIORITY 3: If we have test start time, try to match by timestamp
	// This is more reliable than name matching
	if (testStartTime && fs.existsSync(testResultsDir)) {
		try {
			const dirs = fs
				.readdirSync(testResultsDir, { withFileTypes: true })
				.filter((dirent) => dirent.isDirectory())
				.map((dirent) => dirent.name);

			let bestMatch = null;
			let bestTimeDiff = Infinity;

			for (const dir of dirs) {
				// Skip before-hook directories
				if (dir.toLowerCase().includes("before") || dir.toLowerCase().includes("hook")) {
					continue;
				}

				// Check all numbered videos in this directory
				for (let i = 1; i <= 5; i++) {
					const numberedVideoPath = path.join(testResultsDir, dir, `video-${i}.webm`);
					if (fs.existsSync(numberedVideoPath)) {
						const videoStats = fs.statSync(numberedVideoPath);
						const videoModTime = videoStats.mtime.getTime();
						const testEndTime = testStartTime + (testDuration || 0);

						// Calculate time difference - prefer videos modified during test execution
						const timeDiff = Math.abs(videoModTime - testEndTime);

						// Only consider videos modified during or shortly after test (within 10 seconds)
						if (timeDiff < 10000 && videoModTime >= testStartTime - 2000) {
							if (timeDiff < bestTimeDiff) {
								bestTimeDiff = timeDiff;
								bestMatch = numberedVideoPath;
							}
						}
					}
				}
			}

			if (bestMatch) {
				try {
					const videoBuffer = fs.readFileSync(bestMatch);
					const base64Video = videoBuffer.toString("base64");
					console.log(`📹 Found video by timestamp match: ${path.basename(bestMatch)} (time diff: ${bestTimeDiff}ms)`);
					return `data:video/webm;base64,${base64Video}`;
				} catch (error) {
					console.warn(`⚠️  Failed to read video: ${bestMatch}`, error.message);
					// Continue to next method
				}
			}
		} catch (error) {
			// Continue to next method
		}
	}

	// NOTE: Removed test name/module-based search as it was causing incorrect matches
	// If we can't find video by test ID or timestamp, return null rather than guessing
	return null;
}

function normalizeFilePath(filePath) {
	if (!filePath) return "";
	const testsMatch = filePath.match(/tests[\\/].+$/);
	if (testsMatch) return testsMatch[0].replace(/\\/g, "/");
	const qaMatch = filePath.match(/qa-automation[\\/]tests[\\/].+$/);
	if (qaMatch) return qaMatch[0].replace(/.*qa-automation[\\/]/, "").replace(/\\/g, "/");
	return filePath.replace(/\\/g, "/");
}

function cleanErrorMessage(errorMessage) {
	if (!errorMessage) return "";
	let cleaned = errorMessage
		.replace(/\u001b\[\d+m/g, "")
		.replace(/\u001b\[[\d;]+m/g, "")
		.replace(/\[\d+m/g, "")
		.replace(/\[[\d;]+m/g, "");
	cleaned = cleaned
		.replace(/Error: /g, "❌ Error: ")
		.replace(/Locator:/g, " 🎯 Locator:")
		.replace(/Expected:/g, " ✅ Expected:")
		.replace(/Received:/g, " ❌ Received:")
		.replace(/Timeout:/g, " ⏱️ Timeout:")
		.replace(/\s+/g, " ")
		.replace(/\n\s+/g, "\n")
		.trim();
	return cleaned;
}

const traceStepsCache = new Map();

function resolveExistingPath(filePath) {
	if (!filePath) return null;
	if (fs.existsSync(filePath)) return filePath;

	const relativePath = path.join(process.cwd(), filePath);
	if (fs.existsSync(relativePath)) return relativePath;

	const absolutePath = path.isAbsolute(filePath) ? filePath : path.resolve(process.cwd(), filePath);
	if (fs.existsSync(absolutePath)) return absolutePath;

	return null;
}

function extractTraceStepsFromAttachment(traceAttachment) {
	const tracePath = resolveExistingPath(traceAttachment?.path);
	if (!tracePath) return [];
	if (traceStepsCache.has(tracePath)) return traceStepsCache.get(tracePath);

	let traceContent = "";
	try {
		traceContent = execFileSync("unzip", ["-p", tracePath, "test.trace"], {
			encoding: "utf-8",
			maxBuffer: 25 * 1024 * 1024,
			stdio: ["ignore", "pipe", "ignore"],
		});
	} catch {
		traceStepsCache.set(tracePath, []);
		return [];
	}

	const interestingAction =
		/Navigate|Click|Fill|Type|Press|Wait|Select|Hover|Check|Uncheck|locator|Expect|toBe|toHave|Create|Launch|Close|Reload|Go back/i;
	const actionStart = new Map();
	const extracted = [];

	for (const line of traceContent.split("\n")) {
		if (!line.trim()) continue;
		let event;
		try {
			event = JSON.parse(line);
		} catch {
			continue;
		}

		if (event.type === "before" && (event.method === "pw:api" || event.method === "expect")) {
			actionStart.set(event.callId, event);
			continue;
		}

		if (event.type === "after" && actionStart.has(event.callId)) {
			const start = actionStart.get(event.callId);
			actionStart.delete(event.callId);

			const name = start?.title || "";
			if (!interestingAction.test(name)) continue;

			const duration =
				typeof start?.startTime === "number" && typeof event?.endTime === "number"
					? Math.max(0, event.endTime - start.startTime)
					: undefined;

			extracted.push({
				name,
				status: "passed",
				duration,
				category: "pw:api",
			});
		}
	}

	const limited = extracted.slice(0, 200);
	traceStepsCache.set(tracePath, limited);
	return limited;
}

function extractModule(filePath) {
	if (!filePath) return "Unknown";
	const normalized = normalizeFilePath(filePath);
	const parts = normalized.split("/");
	if (parts.length > 1 && parts[0] === "tests") {
		return parts[1];
	}
	return parts[0] || "Unknown";
}

// Extract suite/describe from suite string
function extractSuite(suiteString) {
	if (!suiteString) return "Other";
	// Format: "chromium > path/to/spec.ts > @tag1 @tag2 Suite Name"
	const parts = suiteString.split(" > ");
	if (parts.length >= 3) {
		// Strip tags regardless of whether they appear at the beginning or end.
		const describeText = parts.slice(2).join(" > ").trim();
		const suiteName = describeText
			.replace(/@[\w-]+/g, "")
			.replace(/\s+/g, " ")
			.trim();

		return suiteName || describeText || "Other";
	}
	return "Other";
}

// Cache for spec file path -> hub (avoid re-reading same file)
const hubFromSpecCache = {};

/**
 * Extract hub from a spec file by reading the describe block config (e.g. hub: "opshub").
 * No hardcoded hubs - any hub value in the describe config is used.
 */
function getHubFromSpecFile(specFilePath) {
	if (!specFilePath) return "other";
	const normalized = normalizeFilePath(specFilePath);
	if (hubFromSpecCache[normalized] !== undefined) {
		return hubFromSpecCache[normalized];
	}
	let hub = "other";
	try {
		const absolutePath = path.isAbsolute(specFilePath)
			? specFilePath
			: path.join(process.cwd(), specFilePath.replace(/\\/g, path.sep));
		if (fs.existsSync(absolutePath)) {
			const content = fs.readFileSync(absolutePath, "utf-8");
			// Match hub: "xxx" or hub: 'xxx' from describe config (describeWithXxxConfig({ ... hub: "opshub" ... }))
			const match = content.match(/hub\s*:\s*["']([^"']+)["']/);
			if (match && match[1]) {
				hub = match[1].trim().toLowerCase();
			}
		}
	} catch (e) {
		// ignore
	}
	hubFromSpecCache[normalized] = hub;
	return hub;
}

function extractTags(suiteName) {
	if (!suiteName) return [];
	const tagMatches = suiteName.match(/@[\w-]+/g);
	return tagMatches ? tagMatches.map((tag) => tag.substring(1)) : [];
}

function formatDuration(ms) {
	if (ms < 1000) return `${ms}ms`;
	if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
	return `${(ms / 60000).toFixed(1)}m`;
}

function getPassRateGradient(passRate, secondaryColor, secondaryColorDark) {
	if (passRate >= 90) return "linear-gradient(90deg, #10b981 0%, #059669 100%)";
	if (passRate >= 70) return `linear-gradient(90deg, ${secondaryColor} 0%, ${secondaryColorDark} 100%)`;
	return "linear-gradient(90deg, #ef4444 0%, #dc2626 100%)";
}

// Configuration
const RESULTS_FILE = "reports/playwright-report/results.json";
const CUSTOM_TEST_DATA_DIR = "reports/custom-test-data";

// Retry attempts of a test, in the shape the Retry History card renders. The custom reporter's data
// (reports/custom-test-data) wins when present; otherwise the CTRF results.json `retryAttempts`
// (one entry per earlier attempt: status, duration, message, trace) is used, so the card also works
// for repos that only run the CTRF reporter. attemptNumber is the position of the earlier attempt.
function getRetryAttempts(test, customData) {
	if (customData?.retryAttempts?.length > 0) return customData.retryAttempts;
	const ctrf = Array.isArray(test?.retryAttempts) ? test.retryAttempts : [];
	return ctrf.map((attempt, index) => {
		const message = attempt?.message || attempt?.trace || "";
		return {
			attemptNumber: attempt?.attemptNumber ?? index + 1,
			status: attempt?.status || "failed",
			duration: attempt?.duration || 0,
			error: message ? { message, stack: attempt?.trace } : undefined,
		};
	});
}

const REPORT_DIR = "reports/ui-test-report";

// Read custom test data
function readCustomTestData() {
	const customTestData = {};
	if (!fs.existsSync(CUSTOM_TEST_DATA_DIR)) {
		return customTestData;
	}
	const files = fs.readdirSync(CUSTOM_TEST_DATA_DIR).filter((f) => f.endsWith(".json"));
	files.forEach((file) => {
		try {
			const filePath = path.join(CUSTOM_TEST_DATA_DIR, file);
			const data = JSON.parse(fs.readFileSync(filePath, "utf-8"));
			customTestData[data.id] = data;
		} catch (error) {
			console.warn(`⚠️  Failed to read custom test data: ${file}`);
		}
	});
	return customTestData;
}

// Read API logs
function readApiLogs() {
	const apiLogsPath = "src/resources/api-logs.json";
	try {
		if (fs.existsSync(apiLogsPath)) {
			const data = fs.readFileSync(apiLogsPath, "utf-8");
			return JSON.parse(data);
		}
	} catch (error) {
		console.warn("⚠️  Could not read API logs");
	}
	return [];
}

function readSecurityLogs() {
	const securityLogsPath = "src/resources/security-logs.json";
	try {
		if (fs.existsSync(securityLogsPath)) {
			const data = fs.readFileSync(securityLogsPath, "utf-8");
			const parsed = JSON.parse(data);
			return Array.isArray(parsed) ? parsed : [];
		}
	} catch {
		// ignore
	}
	return [];
}

function normalizeTestIdentity(value) {
	if (!value) return "";
	return String(value)
		.toLowerCase()
		.replace(/\s+/g, " ")
		.trim();
}

function compactTestIdentity(value) {
	if (!value) return "";
	return String(value)
		.toLowerCase()
		.replace(/\s+/g, "")
		.trim();
}

function findMatchingApiLog(apiLogs, test) {
	if (!Array.isArray(apiLogs) || !test) return null;

	const testNameNormalized = normalizeTestIdentity(test.name);
	const testNameCompact = compactTestIdentity(test.name);
	const suiteNormalized = normalizeTestIdentity(test.suite || "");
	const fullTestNormalized = normalizeTestIdentity(test.suite ? `${test.suite} > ${test.name}` : test.name);

	const matches = apiLogs.filter((log) => {
		const raw = log?.testName || "";
		if (!raw) return false;

		const logNormalized = normalizeTestIdentity(raw);
		const logCompact = compactTestIdentity(raw);

		if (logNormalized === testNameNormalized || logNormalized === fullTestNormalized) return true;
		if (logCompact === testNameCompact) return true;
		if (testNameNormalized && logNormalized.endsWith(`> ${testNameNormalized}`)) return true;
		if (testNameNormalized && logNormalized.endsWith(testNameNormalized)) return true;
		if (testNameCompact && logCompact.endsWith(testNameCompact)) return true;

		return Boolean(
			suiteNormalized &&
				testNameNormalized &&
				logNormalized.includes(suiteNormalized) &&
				logNormalized.endsWith(testNameNormalized)
		);
	});

	if (matches.length === 0) return null;

	matches.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));
	return matches[0];
}

function findMatchingSecurityLog(securityLogs, test) {
	if (!Array.isArray(securityLogs) || !test) return null;

	const testNameNormalized = normalizeTestIdentity(test.name);
	const testNameCompact = compactTestIdentity(test.name);
	const suiteNormalized = normalizeTestIdentity(test.suite || "");
	const fullTestNormalized = normalizeTestIdentity(test.suite ? `${test.suite} > ${test.name}` : test.name);

	const matches = securityLogs.filter((log) => {
		const raw = log?.testName || "";
		if (!raw) return false;

		const logNormalized = normalizeTestIdentity(raw);
		const logCompact = compactTestIdentity(raw);

		if (logNormalized === testNameNormalized || logNormalized === fullTestNormalized) return true;
		if (logCompact === testNameCompact) return true;
		if (testNameNormalized && logNormalized.endsWith(`> ${testNameNormalized}`)) return true;
		if (testNameNormalized && logNormalized.endsWith(testNameNormalized)) return true;
		if (testNameCompact && logCompact.endsWith(testNameCompact)) return true;

		return Boolean(
			suiteNormalized &&
				testNameNormalized &&
				logNormalized.includes(suiteNormalized) &&
				logNormalized.endsWith(testNameNormalized)
		);
	});

	if (matches.length === 0) return null;

	matches.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));
	return matches[0];
}

function escapeHtml(value) {
	return String(value || "")
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;");
}

function renderSecurityPanel(securityLog) {
	if (!securityLog) return "";

	const score = Number(securityLog.score || 0);
	const grade = securityLog.grade || "n/a";
	const counts = securityLog.counts || { pass: 0, warn: 0, fail: 0 };
	const results = Array.isArray(securityLog.results) ? securityLog.results : [];
	const failed = results.filter((result) => result?.status === "fail").slice(0, 6);
	const warnings = results.filter((result) => result?.status === "warn").slice(0, 6);
	const categoryBreakdown = securityLog.categoryBreakdown || {};

	const categoryRows = Object.entries(categoryBreakdown)
		.filter(([, row]) => Number(row?.total || 0) > 0)
		.map(([category, row]) => {
			const total = Number(row.total || 0);
			const pass = Number(row.pass || 0);
			const warn = Number(row.warn || 0);
			const fail = Number(row.fail || 0);
			return `<div style="font-size: 12px; color: var(--c-text,#1f2937) !important; -webkit-text-fill-color: var(--c-text,#1f2937) !important; font-weight: 700; margin-bottom: 4px; opacity: 1 !important; text-shadow: none !important;">${escapeHtml(category)}: PASS ${pass}/${total} | WARN ${warn}/${total} | FAIL ${fail}/${total}</div>`;
		})
		.join("");

	const failedRows =
		failed.length > 0
			? failed
					.map(
						(result) =>
							`<div style="font-size: 12px; color: var(--c-fail,#dc2626) !important; -webkit-text-fill-color: var(--c-fail,#dc2626) !important; font-weight: 700; margin-bottom: 4px; opacity: 1 !important; text-shadow: none !important;">❌ [${escapeHtml(result.severity || "Unknown")}/${escapeHtml(result.category || "Unknown")}] ${escapeHtml(result.name || "Unnamed")}: ${escapeHtml(result.details || "")}</div>`
					)
					.join("")
			: "<div style=\"font-size:12px;color:var(--c-pass,#15803d) !important;-webkit-text-fill-color:var(--c-pass,#15803d) !important;font-weight:700;opacity:1 !important;text-shadow:none !important;\">No failed security checks.</div>";

	const warningRows =
		warnings.length > 0
			? warnings
					.map(
						(result) =>
							`<div style="font-size: 12px; color: var(--c-warn,#b45309) !important; -webkit-text-fill-color: var(--c-warn,#b45309) !important; font-weight: 700; margin-bottom: 4px; opacity: 1 !important; text-shadow: none !important;">⚠️ [${escapeHtml(result.severity || "Unknown")}/${escapeHtml(result.category || "Unknown")}] ${escapeHtml(result.name || "Unnamed")}: ${escapeHtml(result.details || "")}</div>`
					)
					.join("")
			: "<div style=\"font-size:12px;color:var(--c-pass,#15803d) !important;-webkit-text-fill-color:var(--c-pass,#15803d) !important;font-weight:700;opacity:1 !important;text-shadow:none !important;\">No security warnings.</div>";

	return `
<details open style="background: var(--c-card,#fff) !important; padding: 12px; border-radius: 6px; border: 1px solid var(--c-border,#d8dee6) !important; margin-bottom: 6px; opacity: 1 !important;">
	<summary style="cursor: pointer; font-weight: 800; color: var(--c-text,#1f2937) !important; -webkit-text-fill-color: var(--c-text,#1f2937) !important; font-size: 13px; user-select: none; list-style: none; display: block; opacity: 1 !important; text-shadow: none !important;">
        🛡️ Security Summary | Score ${score}/100 (${grade}) | PASS ${counts.pass || 0} • WARN ${counts.warn || 0} • FAIL ${counts.fail || 0}
    </summary>
	<div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--c-border,#d8dee6) !important; opacity: 1 !important;">
        <div style="margin-bottom: 8px;">${categoryRows || "<div style='font-size:10px;color:var(--c-muted,#64748b);'>No category data.</div>"}</div>
		<div style="background: var(--c-surface,#f1f5f9) !important; border: 1px solid var(--c-border,#d8dee6) !important; border-radius: 4px; padding: 8px; margin-bottom: 6px; opacity: 1 !important; forced-color-adjust: none !important;">
			<div style="font-size: 12px; font-weight: 800; color: var(--c-text,#1f2937) !important; -webkit-text-fill-color: var(--c-text,#1f2937) !important; margin-bottom: 4px; opacity: 1 !important; text-shadow: none !important;">Failed Checks</div>
            ${failedRows}
        </div>
		<div style="background: var(--c-surface,#f1f5f9) !important; border: 1px solid var(--c-border,#d8dee6) !important; border-radius: 4px; padding: 8px; opacity: 1 !important; forced-color-adjust: none !important;">
			<div style="font-size: 12px; font-weight: 800; color: var(--c-warn,#b45309) !important; -webkit-text-fill-color: var(--c-warn,#b45309) !important; margin-bottom: 4px; opacity: 1 !important; text-shadow: none !important;">Warnings</div>
            ${warningRows}
        </div>
    </div>
</details>`;
}

function renderThirdPartyApiPanel(apis) {
	if (!Array.isArray(apis) || apis.length === 0) return "";

	const hostCounts = apis.reduce((acc, api) => {
		let host = "invalid-url";
		try {
			host = new URL(api.url || "").host;
		} catch {
			// keep invalid-url
		}
		acc[host] = (acc[host] || 0) + 1;
		return acc;
	}, {});

	const hostSummary = Object.entries(hostCounts)
		.sort((a, b) => b[1] - a[1])
		.map(([host, count]) => `<span style="display:inline-block;padding:2px 6px;margin:0 4px 4px 0;background:#e5e7eb;color:#374151;border-radius:3px;font-size:9px;font-weight:600;">${escapeHtml(host)} (${count})</span>`)
		.join("");

	const rows = apis
		.map((api) => {
			const url = api.url || "";
			const endpoint = url.split("/").slice(-2).join("/");
			const status = Number(api.status || 0);
			const isError = !status || status >= 400;

			let timeStr = "";
			if (api.timestamp) {
				const date = new Date(api.timestamp);
				timeStr = date.toLocaleTimeString("en-US", {
					hour12: false,
					hour: "2-digit",
					minute: "2-digit",
					second: "2-digit",
				});
			}

			return `
				<div style="padding: 8px 10px; margin-bottom: 6px; background: white; border-left: 3px solid ${isError ? "#f59e0b" : "#9ca3af"}; border-radius: 4px; font-size: 10px;">
					<div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
						<div style="flex: 1; min-width: 0;">
							<span style="font-weight: 600; color: #4b5563;">${escapeHtml(api.method || "GET")}</span>
							<span style="color: #6b7280; font-family: monospace; font-size: 9px; margin-left: 6px;">/${escapeHtml(endpoint)}</span>
						</div>
						<div style="display: flex; gap: 6px; align-items: center;">
							${timeStr ? `<span style="color: #9ca3af; font-size: 8px; font-family: monospace;">🕐 ${timeStr}</span>` : ""}
							<span style="padding: 2px 6px; background: ${isError ? "#fef3c7" : "#e5e7eb"}; color: ${isError ? "#92400e" : "#374151"}; border-radius: 3px; font-weight: 600; font-size: 9px;">${status || "ERR"}</span>
							<span style="color: #6b7280; font-size: 9px;">${formatDuration(api.duration || 0)}</span>
						</div>
					</div>
					<div style="font-size: 9px; color: #9ca3af; font-family: monospace; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${escapeHtml(url)}">${escapeHtml(url)}</div>
					${api.errorText ? `<div style="font-size: 9px; color: #b45309; margin-top: 4px; font-family: monospace;">${escapeHtml(api.errorText)}</div>` : ""}
				</div>
			`;
		})
		.join("");

	return `
	<details style="background: #f9fafb; padding: 12px; border-radius: 6px; border: 1px solid #d1d5db; margin-bottom: 6px;">
		<summary style="cursor: pointer; font-weight: 600; color: #374151; font-size: 12px; user-select: none; list-style: none; display: block; writing-mode: horizontal-tb !important; transform: none !important; text-orientation: mixed !important;">
			<span style="display: inline-block; vertical-align: middle; writing-mode: horizontal-tb !important; transform: none !important;">🌐 Third-Party API Calls (${apis.length})</span>
		</summary>
		<div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid #e5e7eb;">
			<div style="margin-bottom: 8px;">${hostSummary}</div>
			<div style="max-height: 400px; overflow-y: auto;">${rows}</div>
		</div>
	</details>`;
}

// Calculate statistics
function calculateStats(tests) {
	const stats = {
		tests: tests.length,
		passed: 0,
		failed: 0,
		skipped: 0,
		duration: 0,
		moduleStats: {},
		suiteStats: {},
		tagStats: {},
		browserStats: {},
	};

	tests.forEach((test) => {
		stats.duration += test.duration || 0;

		if (test.status === "passed") {
			stats.passed++;
		} else if (test.status === "skipped") {
			stats.skipped++;
		} else {
			stats.failed++;
		}

		const module = extractModule(test.filePath);
		const suite = test.suite || "Unknown Suite";
		const tags = extractTags(test.suite);
		const browser = test.suite?.split(" > ")[0] || "unknown";

		// Module stats
		if (!stats.moduleStats[module]) {
			stats.moduleStats[module] = { total: 0, passed: 0, failed: 0, skipped: 0, tests: [] };
		}
		stats.moduleStats[module].total++;
		if (test.status === "passed") stats.moduleStats[module].passed++;
		else if (test.status === "skipped") stats.moduleStats[module].skipped++;
		else stats.moduleStats[module].failed++;
		stats.moduleStats[module].tests.push(test);

		// Suite stats
		if (!stats.suiteStats[suite]) {
			stats.suiteStats[suite] = { total: 0, passed: 0, failed: 0, skipped: 0, tests: [], module };
		}
		stats.suiteStats[suite].total++;
		if (test.status === "passed") stats.suiteStats[suite].passed++;
		else if (test.status === "skipped") stats.suiteStats[suite].skipped++;
		else stats.suiteStats[suite].failed++;
		stats.suiteStats[suite].tests.push(test);

		// Tag stats
		tags.forEach((tag) => {
			if (!stats.tagStats[tag]) {
				stats.tagStats[tag] = { total: 0, passed: 0, failed: 0, skipped: 0 };
			}
			stats.tagStats[tag].total++;
			if (test.status === "passed") stats.tagStats[tag].passed++;
			else if (test.status === "skipped") stats.tagStats[tag].skipped++;
			else stats.tagStats[tag].failed++;
		});

		// Browser stats
		if (!stats.browserStats[browser]) {
			stats.browserStats[browser] = { total: 0, passed: 0, failed: 0, skipped: 0 };
		}
		stats.browserStats[browser].total++;
		if (test.status === "passed") stats.browserStats[browser].passed++;
		else if (test.status === "skipped") stats.browserStats[browser].skipped++;
		else stats.browserStats[browser].failed++;
	});

	return stats;
}

// Generate LOCAL report (simplified)
function generateLocalReport() {
	console.log("🔨 Generating LOCAL UI Report (Lightweight Mode)...");

	// Ensure output directory exists
	if (!fs.existsSync(REPORT_DIR)) {
		fs.mkdirSync(REPORT_DIR, { recursive: true });
	}

	// Read test results
	if (!fs.existsSync(RESULTS_FILE)) {
		console.error(`❌ Results file not found: ${RESULTS_FILE}`);
		console.log("💡 Run tests first: npm run test");
		process.exit(1);
	}

	const resultsData = JSON.parse(fs.readFileSync(RESULTS_FILE, "utf-8"));
	const tests = resultsData.results?.tests || [];

	if (tests.length === 0) {
		console.error("❌ No test results found");
		process.exit(1);
	}

	// Normalize file paths and enrich each test with hub from describe block (no hardcoded hubs)
	tests.forEach((test) => {
		test.filePath = normalizeFilePath(test.filePath || test.file || "");
		test.hub = getHubFromSpecFile(path.join(process.cwd(), test.filePath));
	});

	// Read additional data
	const customTestData = readCustomTestData();
	const apiLogs = readApiLogs();
	const securityLogs = readSecurityLogs();

	// Calculate statistics
	const stats = calculateStats(tests);
	const summary = {
		tests: stats.tests,
		passed: stats.passed,
		failed: stats.failed,
		skipped: stats.skipped,
		duration: stats.duration,
		passRate: stats.tests > 0 ? ((stats.passed / stats.tests) * 100).toFixed(1) : 0,
	};

	const { moduleStats, suiteStats, tagStats, browserStats } = stats;

	// Count total retries
	const totalRetries = tests.reduce((sum, test) => sum + (test.retries || 0), 0);

	const timestamp = new Date().toLocaleString();

	// Get branding colors from config
	// Local report uses secondaryColor (orange) as primary color to match traceWave_Report
	const primaryColor = CONFIG.branding?.secondaryColor || "#f59e0b"; // Orange color from config
	const secondaryColor = CONFIG.branding?.secondaryColor || "#f59e0b"; // Keep secondaryColor for consistency
	// Create darker shade for gradient end
	function darkenColor(hex, percent) {
		const num = parseInt(hex.replace("#", ""), 16);
		const amt = Math.round(2.55 * percent);
		const R = Math.max(0, Math.min(255, (num >> 16) - amt));
		const G = Math.max(0, Math.min(255, ((num >> 8) & 0x00ff) - amt));
		const B = Math.max(0, Math.min(255, (num & 0x0000ff) - amt));
		return "#" + (0x1000000 + R * 0x10000 + G * 0x100 + B).toString(16).slice(1);
	}
	const primaryColorDark = darkenColor(primaryColor, 15);
	const secondaryColorDark = darkenColor(secondaryColor, 15);
	const faviconHref =
		CONFIG.branding?.logoUrl ||
		"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 640 480'%3E%3Cellipse cx='80' cy='60' rx='55' ry='45' fill='%23e9b00f'/%3E%3Cellipse cx='350' cy='60' rx='50' ry='50' fill='%23e9b00f'/%3E%3Cellipse cx='135' cy='160' rx='45' ry='35' fill='%23e9b00f'/%3E%3Cellipse cx='243' cy='160' rx='40' ry='30' fill='%23e9b00f'/%3E%3Cellipse cx='353' cy='160' rx='40' ry='30' fill='%23e9b00f'/%3E%3Cellipse cx='570' cy='160' rx='50' ry='35' fill='%23e9b00f'/%3E%3Cellipse cx='260' cy='230' rx='35' ry='25' fill='%23e9b00f'/%3E%3Cellipse cx='365' cy='230' rx='35' ry='25' fill='%23e9b00f'/%3E%3Cellipse cx='445' cy='230' rx='35' ry='25' fill='%23e9b00f'/%3E%3Cellipse cx='535' cy='230' rx='35' ry='25' fill='%23e9b00f'/%3E%3Cellipse cx='195' cy='280' rx='30' ry='20' fill='%23e9b00f'/%3E%3Cellipse cx='273' cy='280' rx='25' ry='20' fill='%23e9b00f'/%3E%3Cellipse cx='355' cy='280' rx='25' ry='20' fill='%23e9b00f'/%3E%3Cellipse cx='505' cy='280' rx='30' ry='20' fill='%23e9b00f'/%3E%3Cellipse cx='215' cy='310' rx='25' ry='18' fill='%23e9b00f'/%3E%3Cellipse cx='285' cy='310' rx='20' ry='15' fill='%23e9b00f'/%3E%3Cellipse cx='420' cy='310' rx='25' ry='18' fill='%23e9b00f'/%3E%3Cellipse cx='485' cy='310' rx='25' ry='18' fill='%23e9b00f'/%3E%3Cellipse cx='230' cy='340' rx='20' ry='15' fill='%23e9b00f'/%3E%3Cellipse cx='350' cy='340' rx='20' ry='15' fill='%23e9b00f'/%3E%3Cellipse cx='415' cy='340' rx='20' ry='15' fill='%23e9b00f'/%3E%3Cellipse cx='350' cy='365' rx='18' ry='12' fill='%23e9b00f'/%3E%3C/svg%3E";
	const faviconType = (() => {
		const lower = String(faviconHref || "").toLowerCase();
		if (lower.startsWith("data:image/")) {
			const prefix = lower.split(";")[0];
			return prefix.replace("data:", "") || "image/svg+xml";
		}
		if (lower.endsWith(".png")) return "image/png";
		if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
		if (lower.endsWith(".webp")) return "image/webp";
		if (lower.endsWith(".gif")) return "image/gif";
		if (lower.endsWith(".ico")) return "image/x-icon";
		if (lower.endsWith(".svg")) return "image/svg+xml";
		return "image/svg+xml";
	})();

	// Generate HTML
	let html = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0, user-scalable=yes">
    <title>${CONFIG.general.reportTitle} - Local & Light Mode</title>
	${faviconLink(CONFIG)}
	<style>
		@import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700&family=Space+Grotesk:wght@400;600;700&display=swap');

		:root {
			--bg-primary: #0b0f19;
			--bg-secondary: #121a2c;
			--card-bg: rgba(17, 25, 40, 0.72);
			--card-border: rgba(148, 163, 184, 0.28);
			--text-primary: #f8fafc;
			--text-muted: #94a3b8;
			--pass: #4ade80;
			--fail: #ff3366;
			--info: #38bdf8;
			--warn: #f59e0b;
			--ring: rgba(56, 189, 248, 0.35);
			--hero-a: rgba(56, 189, 248, 0.22);
			--hero-b: rgba(255, 51, 102, 0.22);
			--header-grad-a: rgba(17, 25, 40, 0.84);
			--header-grad-b: rgba(17, 25, 40, 0.68);
			--surface: rgba(15, 23, 42, 0.64);
			--surface-strong: rgba(15, 23, 42, 0.74);
			--terminal-bg: #0f172a;
		}

		body[data-theme="light"] {
			--bg-primary: #f4f9ff;
			--bg-secondary: #eaf5ff;
			--card-bg: rgba(255, 255, 255, 0.88);
			--card-border: rgba(148, 163, 184, 0.35);
			--text-primary: #0f172a;
			--text-muted: #475569;
			--pass: #10b981;
			--fail: #f43f5e;
			--info: #0284c7;
			--warn: #d97706;
			--ring: rgba(14, 116, 144, 0.24);
			--hero-a: rgba(56, 189, 248, 0.2);
			--hero-b: rgba(244, 63, 94, 0.17);
			--header-grad-a: rgba(255, 255, 255, 0.96);
			--header-grad-b: rgba(241, 245, 249, 0.9);
			--surface: rgba(255, 255, 255, 0.84);
			--surface-strong: rgba(248, 250, 252, 0.95);
			--terminal-bg: #111827;
		}

        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
			font-family: 'Space Grotesk', 'Segoe UI', sans-serif;
			color: var(--text-primary);
			background:
				radial-gradient(circle at 8% 12%, var(--hero-a) 0%, rgba(56, 189, 248, 0) 40%),
				radial-gradient(circle at 92% 18%, var(--hero-b) 0%, rgba(255, 51, 102, 0) 40%),
				linear-gradient(140deg, var(--bg-primary) 0%, var(--bg-secondary) 100%);
            min-height: 100vh;
            padding: 10px;
        }
        
        .container {
            max-width: 1400px;
            margin: 0 auto;
        }
        
        @media (max-width: 768px) {
            body {
                padding: 8px;
            }
            
            .header {
                padding: 20px 15px;
            }
            
            .header h1 {
                font-size: 24px;
                flex-wrap: wrap;
                gap: 10px;
            }
            
            .local-badge {
                font-size: 11px;
                padding: 4px 12px;
            }
            
            .header p {
                font-size: 12px;
            }
            
            .stats-grid {
                grid-template-columns: repeat(2, 1fr);
                gap: 8px;
            }
            
            .stat-card {
                padding: 10px 12px;
            }
            
            .stat-card h3 {
                font-size: 10px;
                margin-bottom: 4px;
            }
            
            .stat-card .value {
                font-size: 20px;
            }
            
            .content {
                padding: 15px;
            }
            
            .content h2 {
                font-size: 20px;
                margin-bottom: 15px;
            }
            
            .filter-container {
                flex-direction: column;
                gap: 8px;
            }
            
            .filter-input {
                min-width: 100%;
            }
            
            .test-header {
                flex-wrap: wrap;
                gap: 8px;
                padding: 12px;
            }
            
            .test-name {
                width: 100%;
                order: 2;
            }
            
            .test-status {
                order: 1;
            }
            
            .test-meta {
                order: 3;
                width: 100%;
                flex-wrap: wrap;
                font-size: 11px;
            }
            
            .test-details {
                padding: 15px;
            }
        }
        
        @media (max-width: 480px) {
            .stats-grid {
                grid-template-columns: 1fr;
            }
            
            .header h1 {
                font-size: 20px;
            }
            
            .stat-card .value {
                font-size: 18px;
            }
        }
        
        .header {
            background: white;
            border-radius: 12px;
            padding: 30px;
            margin-bottom: 20px;
            box-shadow: 0 10px 30px rgba(0,0,0,0.2);
        }
        
        .header h1 {
            color: #1a202c;
            font-size: 32px;
            margin-bottom: 10px;
            display: flex;
            align-items: center;
            gap: 15px;
        }
        
        .header-logo {
            width: 40px;
            height: 40px;
            flex-shrink: 0;
        }
        
        .local-badge {
            background: linear-gradient(135deg, ${primaryColor} 0%, ${primaryColorDark} 100%);
            color: white;
            padding: 6px 16px;
            border-radius: 20px;
            font-size: 14px;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 1px;
        }
        
        .header p {
            color: #718096;
            font-size: 14px;
        }
        
        .stats-grid {
            display: grid;
            grid-template-columns: repeat(7, 1fr);
            gap: 10px;
            margin-bottom: 20px;
        }
        
        .stat-card {
            background: white;
            border-radius: 8px;
            padding: 12px 15px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.15);
            border-left: 3px solid ${primaryColor};
        }
        
        .stat-card.success { border-left-color: #10b981; }
        .stat-card.error { border-left-color: #ef4444; }
        .stat-card.warning { border-left-color: ${secondaryColor}; }
        
        .stat-card h3 {
            color: #718096;
            font-size: 11px;
            margin-bottom: 6px;
            font-weight: 500;
        }
        
        .stat-card .value {
            font-size: 24px;
            font-weight: 700;
            color: #1a202c;
        }
        
        .stat-card.success .value { color: #10b981; }
        .stat-card.error .value { color: #ef4444; }
        .stat-card.warning .value { color: ${secondaryColor}; }
        
        .progress-bar {
            height: 6px;
            background: #e5e7eb;
            border-radius: 3px;
            overflow: hidden;
            margin-top: 6px;
        }
        
        .progress-fill {
            height: 100%;
            transition: width 0.3s;
        }
        
        .content {
            background: white;
            border-radius: 12px;
            padding: 30px;
            box-shadow: 0 10px 30px rgba(0,0,0,0.2);
        }
        
        .content h2 {
            color: #1a202c;
            font-size: 24px;
            margin-bottom: 20px;
        }
        
        .filter-container {
            display: flex;
            gap: 10px;
            margin-bottom: 20px;
            flex-wrap: wrap;
        }
        
        .filter-input {
            flex: 1;
            min-width: 200px;
            padding: 10px 12px;
            border: 2px solid #e5e7eb;
            border-radius: 8px;
            font-size: 14px;
            transition: border-color 0.2s;
        }
        
        .filter-input:focus {
            outline: none;
            border-color: ${primaryColor};
        }
        
        .clear-filter-btn {
            padding: 12px 24px;
            background: #f3f4f6;
            border: none;
            border-radius: 8px;
            font-size: 14px;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.2s;
        }
        
        .clear-filter-btn:hover {
            background: #e5e7eb;
        }
        
        .test-row {
            border: 1px solid #e5e7eb;
            border-radius: 8px;
            margin-bottom: 10px;
            overflow: hidden;
            transition: all 0.2s;
        }
        
        .test-row:hover {
            box-shadow: 0 4px 12px rgba(0,0,0,0.1);
        }
        
        .test-header {
            padding: 15px;
            display: flex;
            align-items: center;
            gap: 15px;
            background: #f9fafb;
            cursor: pointer;
            transition: background 0.2s;
        }
        
        .test-header:hover {
            background: #f3f4f6;
        }
        
        @media (hover: none) {
            .test-header:active {
                background: #f3f4f6;
            }
        }
        
        .test-status {
            padding: 6px 12px;
            border-radius: 6px;
            font-size: 11px;
            font-weight: 600;
            text-transform: uppercase;
            white-space: nowrap;
            flex-shrink: 0;
        }
        
        .test-status.success {
            background: #d1fae5;
            color: #065f46;
        }
        
        .test-status.error {
            background: #fee2e2;
            color: #991b1b;
        }
        
        .test-status.info {
            background: #dbeafe;
            color: #1e40af;
        }
        
        .test-status.warning {
            background: #fef3c7;
            color: #92400e;
        }
        
        .test-name {
            flex: 1;
            font-weight: 600;
            color: #1a202c;
            word-break: break-word;
            min-width: 0;
        }
        
        .test-meta {
            display: flex;
            gap: 12px;
            font-size: 11px;
            color: #718096;
            flex-wrap: wrap;
            flex-shrink: 0;
        }
        
        .test-details {
            padding: 20px;
            border-top: 1px solid #e5e7eb;
            display: none;
            cursor: default;
        }
        
        .test-details.active {
            display: block;
        }
        
        .test-details * {
            cursor: auto;
        }
        
        .test-details details summary {
            cursor: pointer;
        }
        
        .error-box {
            background: #fee2e2;
            border: 1px solid #fca5a5;
            border-radius: 8px;
            padding: 15px;
            margin-bottom: 15px;
        }
        
        .error-box h4 {
            color: #991b1b;
            margin-bottom: 10px;
            font-size: 14px;
        }
        
        .error-message {
            color: #7f1d1d;
            font-family: 'Courier New', monospace;
            font-size: 12px;
            white-space: pre-wrap;
            word-break: break-word;
        }
        
        .screenshot {
            max-width: 100%;
            border-radius: 8px;
            margin-top: 15px;
        }
        
        select {
            padding: 12px;
            border: 2px solid #e5e7eb;
            border-radius: 8px;
            font-size: 14px;
            cursor: pointer;
        }
        
        .empty-state {
            text-align: center;
            padding: 60px 20px;
            color: #9ca3af;
        }
        
        .empty-state h3 {
            font-size: 20px;
            margin-bottom: 10px;
        }

		.header {
			background: linear-gradient(145deg, var(--header-grad-a), var(--header-grad-b));
			border-radius: 16px;
			border: 1px solid var(--card-border);
			backdrop-filter: blur(12px);
			box-shadow: 0 26px 55px rgba(2, 6, 23, 0.34);
		}

		.header h1, .content h2, .test-name {
			color: var(--text-primary);
		}

		.header p, .test-meta, .stat-card h3 {
			color: var(--text-muted);
		}

		.header-controls {
			margin-left: auto;
			display: inline-flex;
			align-items: center;
			gap: 10px;
		}

		.theme-toggle {
			border: 1px solid var(--card-border);
			background: var(--surface);
			color: var(--text-primary);
			border-radius: 999px;
			padding: 7px 12px;
			font-size: 12px;
			font-weight: 700;
			letter-spacing: 0.2px;
			cursor: pointer;
			transition: all 0.2s ease;
		}

		.theme-toggle:hover {
			border-color: var(--info);
			box-shadow: 0 0 0 3px var(--ring);
		}

		.local-badge {
			background: linear-gradient(135deg, rgba(56, 189, 248, 0.22), rgba(74, 222, 128, 0.22));
			color: #dbeafe;
			border: 1px solid rgba(56, 189, 248, 0.5);
		}

		body[data-theme="light"] .local-badge {
			color: #0f172a;
			border-color: rgba(14, 116, 144, 0.34);
		}

		.content {
			background: linear-gradient(160deg, var(--header-grad-a), var(--header-grad-b));
			border-radius: 16px;
			border: 1px solid var(--card-border);
			backdrop-filter: blur(12px);
		}

		.stat-card {
			background: var(--card-bg);
			border-radius: 14px;
			box-shadow: 0 14px 24px rgba(2, 6, 23, 0.24);
			border: 1px solid var(--card-border);
			border-left: none;
			position: relative;
			overflow: hidden;
			backdrop-filter: blur(8px);
		}

		.stat-card::before {
			content: '';
			position: absolute;
			top: 0;
			left: 0;
			right: 0;
			height: 3px;
			background: linear-gradient(90deg, rgba(148, 163, 184, 0.8), rgba(148, 163, 184, 0.2));
		}

		.stat-card.success::before { background: linear-gradient(90deg, var(--pass), #22d3ee); }
		.stat-card.error::before { background: linear-gradient(90deg, var(--fail), #f43f5e); }
		.stat-card.warning::before { background: linear-gradient(90deg, var(--warn), #f97316); }
		.stat-card.success .value { color: var(--pass); }
		.stat-card.error .value { color: var(--fail); }
		.stat-card.warning .value { color: var(--warn); }
		.stat-card .value, .test-meta {
			font-family: 'JetBrains Mono', 'Courier New', monospace;
			color: var(--text-primary);
		}

		.filter-input,
		.clear-filter-btn,
		select {
			background: var(--surface);
			color: var(--text-primary);
			border: 1px solid var(--card-border);
		}

		.filter-input:focus {
			border-color: var(--info);
			box-shadow: 0 0 0 3px var(--ring);
		}

		.clear-filter-btn:hover {
			background: rgba(56, 189, 248, 0.14);
			border-color: rgba(56, 189, 248, 0.6);
		}

		.test-row {
			background: var(--surface);
			border: 1px solid var(--card-border);
			border-radius: 12px;
			transition: transform 0.22s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.22s ease, border-color 0.22s ease;
		}

		.test-row:hover {
			transform: translateY(-2px);
			box-shadow: 0 14px 24px rgba(2, 6, 23, 0.36);
			border-color: rgba(56, 189, 248, 0.48);
		}

		.test-row[data-status="failed"] {
			border-color: rgba(255, 51, 102, 0.5);
			box-shadow: 0 0 0 1px rgba(255, 51, 102, 0.14), 0 0 28px rgba(255, 51, 102, 0.1);
		}

		.test-header { background: var(--surface-strong); }
		.test-header:hover { background: rgba(30, 41, 59, 0.82); }

		body[data-theme="light"] .test-header:hover { background: rgba(226, 232, 240, 0.88); }

		.test-status.success {
			background: rgba(74, 222, 128, 0.2);
			color: var(--pass);
			border: 1px solid rgba(74, 222, 128, 0.35);
		}

		.test-status.error {
			background: rgba(255, 51, 102, 0.2);
			color: #ff8db0;
			border: 1px solid rgba(255, 51, 102, 0.4);
			box-shadow: 0 0 14px rgba(255, 51, 102, 0.2);
		}

		.test-status.info {
			background: rgba(56, 189, 248, 0.2);
			color: #7dd3fc;
			border: 1px solid rgba(56, 189, 248, 0.4);
		}

		.test-status.warning {
			background: rgba(245, 158, 11, 0.2);
			color: #fbbf24;
			border: 1px solid rgba(245, 158, 11, 0.4);
		}

		.test-details {
			max-height: 0;
			padding: 0 20px;
			border-top: 0;
			overflow: hidden;
			transition: max-height 0.34s ease, padding 0.3s ease, border-top 0.25s ease;
		}

		.test-details.active {
			max-height: 2200px;
			padding: 20px;
			border-top: 1px solid rgba(148, 163, 184, 0.2);
		}

		.test-details > img,
		.screenshot {
			border: 1px solid rgba(148, 163, 184, 0.38);
			border-radius: 12px;
			transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.3s ease;
			cursor: zoom-in;
		}

		.test-details > img:hover,
		.screenshot:hover {
			transform: scale(1.02);
			box-shadow: 0 18px 26px rgba(2, 6, 23, 0.48);
		}

		.terminal-header {
			display: flex;
			align-items: center;
			gap: 10px;
			padding: 7px 10px;
			border-radius: 8px;
			background: rgba(30, 41, 59, 0.72);
			border: 1px solid rgba(148, 163, 184, 0.35);
			margin-bottom: 10px;
		}

		.terminal-dots {
			display: inline-flex;
			gap: 6px;
		}

		.terminal-dot {
			width: 9px;
			height: 9px;
			border-radius: 999px;
			display: inline-block;
		}

		.terminal-dot.red { background: #ff5f57; }
		.terminal-dot.yellow { background: #febc2e; }
		.terminal-dot.green { background: #28c840; }

		.terminal-title {
			color: #e2e8f0;
			font-size: 11px;
			letter-spacing: 0.3px;
			font-family: 'JetBrains Mono', 'Courier New', monospace;
			font-weight: 700;
		}

		body[data-theme="light"] .terminal-title {
			color: #f8fafc;
		}

		.terminal-error {
			background: var(--terminal-bg);
			border: 1px solid rgba(255, 51, 102, 0.35);
			box-shadow: 0 0 30px rgba(255, 51, 102, 0.12);
		}

		.terminal-error-content {
			color: #fda4af;
			font-family: 'JetBrains Mono', 'Courier New', monospace;
			font-size: 11px;
			white-space: normal;
			word-break: break-word;
			line-height: 1.7;
		}

/* ===== traceWave unified look (overrides legacy neon) ===== */
body[data-theme="light"]{--c-bg:${TOKENS.light.bg};--c-card:${TOKENS.light.card};--c-surface:${TOKENS.light.surface};--c-border:${TOKENS.light.border};--c-text:${TOKENS.light.text};--c-muted:${TOKENS.light.muted};--c-accent:${TOKENS.light.accent};--c-pass:${TOKENS.light.pass};--c-fail:${TOKENS.light.fail};--c-warn:${TOKENS.light.warn};}
body[data-theme="dark"]{--c-bg:${TOKENS.dark.bg};--c-card:${TOKENS.dark.card};--c-surface:${TOKENS.dark.surface};--c-border:${TOKENS.dark.border};--c-text:${TOKENS.dark.text};--c-muted:${TOKENS.dark.muted};--c-accent:${TOKENS.dark.accent};--c-pass:${TOKENS.dark.pass};--c-fail:${TOKENS.dark.fail};--c-warn:${TOKENS.dark.warn};}
body{background:var(--c-bg) !important;color:var(--c-text) !important;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,sans-serif !important;}
body::before,body::after{display:none !important;}
.container{max-width:1200px;margin:0 auto;padding:16px !important;}
.lc-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 16px;background:var(--c-card);border:1px solid var(--c-border);border-radius:10px;padding:14px 16px;margin-bottom:12px;}
.lc-brand{display:flex;align-items:center;gap:12px;} .lc-logo{width:36px;height:36px;object-fit:contain;flex:none;}
.lc-title{font-size:20px;font-weight:700;line-height:1.1;} .lc-title b{color:var(--c-accent);} .lc-sub{font-size:13px;color:var(--c-muted);margin-top:2px;}
.lc-ctl{display:flex;align-items:center;gap:8px;}
.lc-badge{font-size:11px;font-weight:600;letter-spacing:.06em;padding:4px 10px;border-radius:8px;border:1px solid var(--c-border);color:var(--c-text);background:var(--c-surface);}
.lc-theme{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:8px;border:1px solid var(--c-border);background:var(--c-card);color:var(--c-text);cursor:pointer;}
.lc-meta{flex-basis:100%;display:flex;justify-content:space-between;border-top:1px solid var(--c-border);padding-top:10px;font-size:12px;color:var(--c-muted);}
.stats-grid{display:grid !important;grid-template-columns:repeat(auto-fit,minmax(150px,1fr)) !important;gap:10px !important;margin-bottom:12px !important;}
.stat-card{background:var(--c-card) !important;border:1px solid var(--c-border) !important;border-radius:10px !important;box-shadow:none !important;padding:12px 14px !important;transform:none !important;border-left:1px solid var(--c-border) !important;}
.stat-card::before,.stat-card::after{display:none !important;}
.stat-card h3{font-size:13px !important;font-weight:500 !important;color:var(--c-muted) !important;text-transform:none !important;letter-spacing:0 !important;margin:0 0 6px !important;}
.stat-card .value{font-size:24px !important;font-weight:600 !important;color:var(--c-text) !important;font-family:inherit !important;font-variant-numeric:tabular-nums;text-shadow:none !important;}
.stat-card.success .value{color:var(--c-pass) !important;} .stat-card.error .value{color:var(--c-fail) !important;} .stat-card.warning .value{color:var(--c-warn) !important;}
.progress-bar{height:4px !important;background:var(--c-fail) !important;border-radius:2px !important;margin-top:8px !important;overflow:hidden;box-shadow:none !important;} .progress-fill{background:var(--c-pass) !important;height:100% !important;box-shadow:none !important;}
.content{background:var(--c-card) !important;border:1px solid var(--c-border) !important;border-radius:10px !important;box-shadow:none !important;padding:16px !important;}
.lc-h2{display:flex;align-items:center;gap:8px;font-size:18px !important;font-weight:600 !important;color:var(--c-text) !important;margin:0 0 12px !important;text-shadow:none !important;} .lc-count{margin-left:auto;font-size:13px;font-weight:400;color:var(--c-muted);}
.filter-container{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;}
.filter-input,#statusFilter{background:var(--c-card) !important;color:var(--c-text) !important;border:1px solid var(--c-border) !important;border-radius:999px !important;padding:8px 14px !important;font-size:13px !important;box-shadow:none !important;}
.filter-input{flex:1;min-width:200px;} .clear-filter-btn{background:var(--c-card) !important;color:var(--c-text) !important;border:1px solid var(--c-border) !important;border-radius:999px !important;padding:8px 14px !important;font-size:13px !important;box-shadow:none !important;cursor:pointer;}
#testList>details,#testList details[style*="margin-bottom: 20px"]{background:var(--c-card) !important;border:1px solid var(--c-border) !important;border-radius:8px !important;margin-bottom:10px !important;overflow:hidden;}
#testList details[style*="margin-bottom: 20px"]>summary{background:var(--c-surface) !important;color:var(--c-text) !important;font-size:14px !important;font-weight:600 !important;padding:10px 14px !important;border-radius:0 !important;}
#testList details[style*="margin-bottom: 20px"]>summary span[style*="font-size: 12px"]{color:var(--c-muted) !important;font-size:11px !important;}
#testList details[style*="margin-bottom: 20px"]>summary span[style*="font-size: 12px"] span{font-weight:500 !important;}
#testList details[style*="margin-bottom: 20px"]>div{padding:0 !important;background:transparent !important;}
.test-row{background:transparent !important;border:0 !important;border-top:1px solid var(--c-border) !important;border-radius:0 !important;box-shadow:none !important;margin:0 !important;}
.test-header{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;padding:12px 14px !important;background:transparent !important;cursor:pointer;border:0 !important;box-shadow:none !important;transform:none !important;}
.test-header:hover{background:var(--c-surface) !important;}
.test-name{flex:1;min-width:220px;font-size:13px !important;font-weight:500 !important;color:var(--c-text) !important;text-shadow:none !important;overflow-wrap:anywhere;}
.test-meta{display:flex;gap:12px;font-size:11px !important;color:var(--c-muted) !important;font-family:inherit !important;} .test-meta span{color:var(--c-muted) !important;background:transparent !important;border:0 !important;padding:0 !important;display:inline-flex;align-items:center;gap:4px;}
.test-status{order:2;margin-left:auto;font-size:12px !important;font-weight:500 !important;background:transparent !important;border:0 !important;box-shadow:none !important;padding:0 !important;display:inline-flex;align-items:center;gap:6px;text-shadow:none !important;color:var(--c-muted) !important;}
.test-status.success{color:var(--c-pass) !important;} .test-status.error{color:var(--c-fail) !important;} .test-status.warning{color:var(--c-warn) !important;}
.test-details{background:var(--c-surface) !important;border-top:1px solid var(--c-border) !important;padding:12px 14px !important;color:var(--c-text) !important;}
.test-details *{text-shadow:none !important;}
.terminal-error{background:var(--c-card) !important;border:1px solid var(--c-border) !important;border-radius:8px !important;padding:0 !important;box-shadow:none !important;}
.terminal-error>summary{padding:12px 14px !important;}
.terminal-error>div{margin:0 !important;padding:12px 14px !important;border-top:1px solid var(--c-border) !important;}
.terminal-dots{display:none !important;} .terminal-header{background:transparent !important;border:0 !important;padding:0 !important;}
.terminal-title{color:var(--c-text) !important;font-size:13px !important;font-weight:600 !important;} .terminal-error-content{color:var(--c-text) !important;background:transparent !important;font-size:12px !important;}
.test-details img{border:1px solid var(--c-border) !important;border-radius:8px !important;}
.test-details button{background:var(--c-card) !important;color:var(--c-text) !important;border:1px solid var(--c-border) !important;border-radius:8px !important;box-shadow:none !important;}
.test-details details{margin-bottom:8px !important;} .test-details details>summary{list-style:none;}
.tag-badge,.test-tag{background:var(--c-surface) !important;color:var(--c-muted) !important;border:1px solid var(--c-border) !important;border-radius:999px !important;box-shadow:none !important;}
.footer,.container>div:last-child{color:var(--c-muted) !important;}
.test-details details{background:var(--c-card) !important;border:1px solid var(--c-border) !important;border-radius:8px !important;padding:0 !important;}
.test-details details>summary{display:flex !important;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px !important;font-size:13px !important;font-weight:600 !important;color:var(--c-text) !important;background:transparent !important;}
.test-details details>summary::-webkit-details-marker{display:none;}
.test-details details>summary span{color:inherit !important;-webkit-text-fill-color:currentColor !important;}
.test-details details>div{margin:0 !important;padding:12px 14px !important;border-top:1px solid var(--c-border) !important;}

.api-method{--m:var(--c-muted);display:inline-flex;align-items:center;font-size:11px;font-weight:600;line-height:1.5;letter-spacing:.02em;padding:0 8px;border-radius:999px;background:color-mix(in srgb,var(--m) 14%,transparent) !important;color:var(--m) !important;border:1px solid color-mix(in srgb,var(--m) 35%,transparent) !important;}
.api-method.get{--m:var(--c-pass);}.api-method.post{--m:var(--c-accent);}.api-method.put,.api-method.patch{--m:var(--c-warn);}.api-method.delete{--m:var(--c-fail);}
.test-details [style*="background"]:not(img):not(video){background:var(--c-card) !important;border-color:var(--c-border) !important;}
.test-details div[style*="Video Recording"],.test-details div:has(>video){background:var(--c-card) !important;border:1px solid var(--c-border) !important;border-radius:8px !important;}
body[data-theme="dark"] .test-details details div *:not(.twi):not(.twi *):not(.api-method):not(svg):not(path){color:var(--c-text) !important;-webkit-text-fill-color:currentColor !important;}
body[data-theme="dark"] #testList details[style*="margin-bottom: 20px"]>summary span[style*="font-size: 12px"] span:last-child{color:var(--c-text) !important;}
body[data-theme="dark"] .test-details div:has(>video) *:not(video){color:var(--c-text) !important;-webkit-text-fill-color:currentColor !important;}
body[data-theme="dark"] .test-details video{background:#000;}
${testDetailCss}
    </style>
</head>
<body data-theme="light">
    <div class="container">
        <div class="lc-head">
            <div class="lc-brand">
                ${
									CONFIG.branding?.logoUrl
										? `<img src="${CONFIG.branding.logoUrl}" alt="Logo" class="lc-logo"><div><div class="lc-title">${CONFIG.general.reportTitle}</div><div class="lc-sub">Local Test Report</div></div>`
										: `<svg class="lc-logo" viewBox="0 0 64 64" role="img" aria-label="traceWave"><rect width="64" height="64" rx="15" fill="#2f5be6"/><path d="M12 33h7l6-14 9 26 6-17 4 5h8" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="33" r="3.2" fill="#fff"/><circle cx="52" cy="29" r="3.2" fill="#fff"/></svg><div><div class="lc-title">trace<b>Wave</b></div><div class="lc-sub">${CONFIG.general.reportTitle} · Local Test Report</div></div>`
								}
            </div>
            <div class="lc-ctl"><span class="lc-badge">LOCAL</span><button id="themeToggle" class="lc-theme" type="button" aria-label="Toggle theme" onclick="toggleTheme()"></button></div>
            <div class="lc-meta"><span>${timestamp}</span><span>Lightweight report</span></div>
        </div>
        
        <div class="stats-grid">
            <div class="stat-card">
                <h3>📊 Total Tests</h3>
                <div class="value">${summary.tests}</div>
            </div>
            <div class="stat-card success">
                <h3>✅ Passed</h3>
                <div class="value">${summary.passed}</div>
            </div>
            <div class="stat-card error">
                <h3>❌ Failed</h3>
                <div class="value">${summary.failed}</div>
            </div>
            <div class="stat-card warning">
                <h3>⏭️ Skipped</h3>
                <div class="value">${summary.skipped}</div>
            </div>
            <div class="stat-card">
                <h3>🔄 Retries</h3>
                <div class="value">${totalRetries}</div>
            </div>
            <div class="stat-card">
                <h3>⏱️ Duration</h3>
                <div class="value">${formatDuration(summary.duration)}</div>
            </div>
            <div class="stat-card">
                <h3>📈 Pass Rate</h3>
                <div class="value">${summary.passRate}%</div>
                <div class="progress-bar">
                    <div class="progress-fill" style="width: ${summary.passRate}%; background: ${getPassRateGradient(summary.passRate, secondaryColor, secondaryColorDark)};"></div>
                </div>
            </div>
        </div>
        
        <div class="content">
            ${(() => {
									const groupedByHubTop = {};
									tests.forEach((t) => {
										const hub = t.hub || "other";
										const suite = extractSuite(t.suite);
										if (!groupedByHubTop[hub]) groupedByHubTop[hub] = {};
										if (!groupedByHubTop[hub][suite]) groupedByHubTop[hub][suite] = [];
										groupedByHubTop[hub][suite].push(t);
									});
									const hubNamesTop = Object.keys(groupedByHubTop).sort();
									if (hubNamesTop.length <= 1) return "";
									const itemsTop = hubNamesTop.map((hub) => {
										const suitesMap = groupedByHubTop[hub];
										const hubTests = Object.keys(suitesMap).flatMap((s) => suitesMap[s]);
										const total = hubTests.length;
										const passed = hubTests.filter((x) => x.status === "passed").length;
										const passRate = total > 0 ? Math.round((passed / total) * 100) : 0;
										return { label: hub.charAt(0).toUpperCase() + hub.slice(1), passRate };
									});
									const trendBarsTop = itemsTop
										.map((item, i) => {
											const barColor = item.passRate >= 90 ? "#10b981" : item.passRate >= 70 ? "#f59e0b" : "#ef4444";
											const arrow = i < itemsTop.length - 1 ? '<span style="margin: 0 6px; color: #9ca3af; font-weight: bold;">→</span>' : "";
											return `<span style="display: inline-flex; align-items: center; flex: 1; min-width: 0;"><span style="font-weight: 600; color: #1a202c; font-size: 12px; white-space: nowrap; margin-right: 8px;">${item.label}</span><span style="flex: 1; max-width: 80px; height: 8px; background: #e5e7eb; border-radius: 4px; overflow: hidden;"><span style="display: block; height: 100%; width: ${item.passRate}%; background: ${barColor}; border-radius: 4px;"></span></span><span style="font-size: 11px; font-weight: 700; color: ${barColor}; margin-left: 6px;">${item.passRate}%</span>${arrow}</span>`;
										})
										.join("");
									return `<div style="margin-bottom: 20px; padding: 14px 16px; background: #fff7ed; border: 1px solid ${primaryColor}; border-radius: 8px;"><div style="font-size: 11px; font-weight: 600; color: #6b7280; margin-bottom: 10px; text-transform: uppercase; letter-spacing: 0.5px;">📈 Hub success trend</div><div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px 4px;">${trendBarsTop}</div></div>`;
								})()}
            <h2 class="lc-h2">🧪 Test Results <span class="lc-count">${summary.tests} test${summary.tests === 1 ? "" : "s"}</span></h2>
            
            <div class="filter-container">
                <input type="text" id="testFilter" class="filter-input" placeholder="🔍 Search by test name, module or tag...">
                <select id="statusFilter" onchange="filterByStatus(this.value)">
                    <option value="all">All Status</option>
                    <option value="passed">✅ Passed</option>
                    <option value="failed">❌ Failed</option>
                    <option value="skipped">⏭️ Skipped</option>
                </select>
                <button onclick="clearFilter()" class="clear-filter-btn">Clear Filter</button>
            </div>
            
            <div id="testList">
                ${(() => {
									// Group tests by hub (from describe block), then by suite
									const groupedByHub = {};
									tests.forEach((test) => {
										const hub = test.hub || "other";
										const suite = extractSuite(test.suite);
										if (!groupedByHub[hub]) groupedByHub[hub] = {};
										if (!groupedByHub[hub][suite]) groupedByHub[hub][suite] = [];
										groupedByHub[hub][suite].push(test);
									});
									const hubNames = Object.keys(groupedByHub).sort();
									const singleHub = hubNames.length === 1;

									function renderSuitesSection(suitesMap) {
										const sortedSuites = Object.keys(suitesMap).sort();
										return sortedSuites
											.map((suite) => {
												const suiteTests = suitesMap[suite];
												const suiteStats = {
													total: suiteTests.length,
													passed: suiteTests.filter((t) => t.status === "passed").length,
													failed: suiteTests.filter((t) => t.status === "failed").length,
													skipped: suiteTests.filter((t) => t.status === "skipped").length,
												};
												const suitePassRate =
													suiteStats.total > 0 ? ((suiteStats.passed / suiteStats.total) * 100).toFixed(1) : 0;

												return `
                            <details style="margin-bottom: 20px; border: 1px solid #e5e7eb; border-radius: 8px; background: #f9fafb;">
                                <summary style="padding: 15px; cursor: pointer; font-weight: 600; font-size: 16px; color: #1a202c; background: white; border-radius: 8px 8px 0 0; user-select: none; list-style: none; display: flex; justify-content: space-between; align-items: center;">
                                    <span>📋 ${suite}</span>
                                    <span style="font-size: 12px; font-weight: 500; color: #6b7280;">
                                        <span style="color: #10b981; font-weight: 600;">✅ ${suiteStats.passed} passed</span>, <span style="color: #ef4444; font-weight: 600;">❌ ${suiteStats.failed} failed</span>, <span style="color: #f59e0b; font-weight: 600;">⏭️ ${suiteStats.skipped} skipped</span> <span style="color: #1f2937; font-weight: 700; font-size: 13px;">(${suitePassRate}%)</span>
                                    </span>
                                </summary>
                                <div style="padding: 10px;">
                                    ${suiteTests
																			.map((test, testIndex) => {
																				const module = extractModule(test.filePath);
																				const browser = test.suite?.split(" > ")[0] || "unknown";
																				const tags = extractTags(test.suite);
																				// Create unique test ID based on suite and test index
																				const testId = `test-${suite.replace(/[^a-zA-Z0-9]/g, "-")}-${testIndex}`;

																				let statusClass = "error";
																				let statusDisplay = "❌ Failed";
																				if (test.status === "passed") {
																					statusClass = "success";
																					statusDisplay = "✅ Passed";
																				} else if (test.status === "skipped") {
																					statusClass = "info";
																					statusDisplay = "⏭️ Skipped";
																				}

																				const searchText = `${test.name} ${module} ${tags.join(" ")}`.toLowerCase();

																				// Get error message
																				let errorMessage = "";
																				if (test.message) {
																					errorMessage = cleanErrorMessage(test.message);
																				} else if (test.trace) {
																					errorMessage = cleanErrorMessage(test.trace);
																				}

																				// Get screenshot
																				const screenshotAttachment = test.attachments?.find(
																					(a) => a.name === "screenshot"
																				);
																				const screenshot = screenshotAttachment
																					? getScreenshotDataUrl(screenshotAttachment.path)
																					: null;
																				const traceAttachment = test.attachments?.find((a) => a.name === "trace");

																				// Get custom test data (detailed steps from custom reporter)
																				const customData = Object.values(customTestData).find(
																					(data) => data.title === test.name
																				);
																				const detailedSteps = customData?.steps || [];
																				const traceSteps = extractTraceStepsFromAttachment(traceAttachment);

																				// Get test ID from custom data (has real Playwright test.id) or fallback to test.id or test name
																				const testIdForVideo = customData?.id || test.id || test.testId || test.name;

																				// Get test start time and duration from custom data for accurate video matching
																				const testStartTime = customData?.startTime || null;
																				const testDuration = customData?.duration || null;

																				// Only show video for failed tests (not retries, not passed tests)
																				const hasRetryAttempts = (customData?.retryAttempts?.length || 0) > 0;
																				const isRetry = hasRetryAttempts && test.status === "passed";
																				const videoDataUrl =
																					!isRetry && test.status !== "passed" && test.status !== "skipped"
																						? getVideoDataUrl(
																								testIdForVideo,
																								test.attachments,
																								null,
																								null,
																								testStartTime,
																								testDuration
																							)
																						: null;

																				// Get retry attempts from customTestData first
																				let retryAttempts = getRetryAttempts(test, customData);

																				// If no retryAttempts in customData, check if test has retries
																				// Playwright results.json format: test.retries (number) or test.results (array)
																				if (retryAttempts.length === 0) {
																					// Check if test has retries count
																					const retriesCount = test.retries || customData?.retries || 0;

																					// If test.results array exists (from Playwright TestCase), extract retry attempts
																					if (test.results && Array.isArray(test.results) && test.results.length > 1) {
																						retryAttempts = test.results.slice(0, -1).map((attemptResult, index) => ({
																							attemptNumber: index + 1,
																							status: attemptResult.status,
																							duration: attemptResult.duration,
																							error: attemptResult.error
																								? {
																										message: attemptResult.error.message || attemptResult.error,
																										stack: attemptResult.error.stack || null,
																									}
																								: null,
																						}));
																					}
																					// If retries count > 0 but no results array, create placeholder retry attempts
																					else if (retriesCount > 0) {
																						retryAttempts = Array.from({ length: retriesCount }, (_, index) => ({
																							attemptNumber: index + 1,
																							status: "failed",
																							duration: 0,
																							error: {
																								message: "Retry attempt failed (details not available)",
																								stack: null,
																							},
																						}));
																					}
																				}

																				// Override status display if test has retry attempts
																				if (retryAttempts.length > 0 && test.status === "passed") {
																					statusClass = "warning";
																					statusDisplay = "🔄 Retried-Pass";
																				}

																				// Get API calls for this test
																				const testApiLog = findMatchingApiLog(apiLogs, test);
																				const failedApis = testApiLog?.failedApis || [];
																				const successfulApis = testApiLog?.successfulApis || [];
																				const testSecurityLog = findMatchingSecurityLog(securityLogs, test);
																				const testIgnoredApis = testApiLog?.ignoredApis || [];

																				// Get console logs and separate Playwright actions from application logs
																				const consoleLogs = test.stdout || [];
																				const errorLogs = test.stderr || [];
																				const allSteps = consoleLogs.filter((log) => log.trim().length > 0);
																				const playwrightActions = [];
																				const applicationLogs = [];
																				const consoleOutputLines = [...consoleLogs, ...errorLogs]
																					.map((line) => cleanErrorMessage(String(line || "").replace(/\n/g, "").trim()))
																					.filter((line) => line.length > 0)
																					.filter((line) => !/^API (Passed|Failed|Summary)\b/i.test(line));

																				allSteps.forEach((step) => {
																					const trimmed = step.trim();
																					const lowerTrimmed = trimmed.toLowerCase();

																					// Filter out sensitive data (password/username/email) actions
																					if (
																						lowerTrimmed.includes("fill") &&
																						(lowerTrimmed.includes("password") ||
																							lowerTrimmed.includes("loginpassword") ||
																							lowerTrimmed.includes("pwd") ||
																							lowerTrimmed.includes("pass") ||
																							(lowerTrimmed.includes("username") && lowerTrimmed.includes("login")) ||
																							(lowerTrimmed.includes("user") && lowerTrimmed.includes("login")) ||
																							lowerTrimmed.includes("emailaddress") ||
																							lowerTrimmed.includes("email"))
																					) {
																						// Skip sensitive field actions entirely
																						return;
																					}

																					// Playwright actions: Navigate, Click, Type, Wait, Scroll, Select, etc.
																					if (
																						trimmed.match(
																							/Navigat|Click|Type|Fill|Enter|Input|Wait|waiting|Scroll|Select|Query|load state|timeout|selector|locator|visible|hidden/i
																						)
																					) {
																						playwrightActions.push(step);
																					} else {
																						// Everything else: API, Database, Environment, Success/Error, etc.
																						applicationLogs.push(step);
																					}
																				});

																				const customPlaywrightActions = detailedSteps.filter((step) => {
																					if (step.category !== "pw:api") return false;
																					if (step.status === "failed") return true;
																					const stepName = step.name || "";
																					const isQueryCount = stepName.match(/Query count/i);
																					const isScroll = stepName.match(/Scroll into view/i);
																					const isBringToFront = stepName.match(/Bring to front/i);
																					const isShortWait = stepName.match(/Wait for (selector|timeout)/i) && step.duration < 1000;
																					return !(isQueryCount || isScroll || isBringToFront || isShortWait);
																				});

																				const tracePlaywrightActions = traceSteps.filter((step) => {
																					const stepName = step.name || "";
																					const isQueryCount = stepName.match(/Query count/i);
																					const isScroll = stepName.match(/Scroll into view/i);
																					const isBringToFront = stepName.match(/Bring to front/i);
																					return !(isQueryCount || isScroll || isBringToFront);
																				});

																				const stdoutPlaywrightActions = playwrightActions.map((action) => ({
																					name: action,
																					status: "passed",
																					duration: undefined,
																					category: "pw:stdout",
																				}));

																				const playwrightActionSteps =
																					customPlaywrightActions.length > 0
																						? customPlaywrightActions
																						: tracePlaywrightActions.length > 0
																							? tracePlaywrightActions
																							: stdoutPlaywrightActions;

																				return `
                    <div class="test-row" data-search-text="${searchText}" data-status="${test.status}">
                        <div class="test-header" onclick="toggleTest('${testId}')">
                            <span class="test-status ${statusClass}">${statusDisplay}</span>
                            <div class="test-name">${test.name}</div>
                            <div class="test-meta">
                                <span>📁 ${module}</span>
                                <span>⏱️ ${formatDuration(test.duration || 0)}</span>
                                <span>🌐 ${browser}</span>
                            </div>
                        </div>
                            <div class="test-details" id="${testId}" onclick="event.stopPropagation()">
                            ${
															errorMessage && test.status !== "passed"
																? `
                                        <!-- Error Message (Open by Default for Failed Tests) -->
										<details open class="terminal-error" style="padding: 12px; border-radius: 8px; margin-bottom: 8px;">
											<summary style="cursor: pointer; font-weight: 600; font-size: 12px; user-select: none; list-style: none; display: block;">
												<div class="terminal-header">
													<span class="terminal-dots">
														<span class="terminal-dot red"></span>
														<span class="terminal-dot yellow"></span>
														<span class="terminal-dot green"></span>
													</span>
													<span class="terminal-title">Failure Details</span>
												</div>
											</summary>
											<div style="margin-top: 8px; padding-top: 10px; border-top: 1px solid rgba(255, 51, 102, 0.25);">
												<div class="terminal-error-content">${errorMessage.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</div>
											</div>
                                        </details>
                            `
																: ""
														}
                                        
                                        ${
																					retryAttempts.length > 0
																						? `
                                        <!-- Retry History (Collapsible - Closed by Default) -->
                                        <details style="background: #fef3c7; padding: 12px; border-radius: 6px; border: 1px solid #fbbf24; margin-bottom: 6px;">
                                            <summary style="cursor: pointer; font-weight: 600; color: #92400e; font-size: 12px; user-select: none; list-style: none; display: block; writing-mode: horizontal-tb !important; transform: none !important; text-orientation: mixed !important;">
                                                <span style="display: inline-block; vertical-align: middle; writing-mode: horizontal-tb !important; transform: none !important;">🔄 Retry History (${retryAttempts.length} Previous Attempt${retryAttempts.length > 1 ? "s" : ""})</span>
                                            </summary>
                                            <div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid #fde68a;">
                                                ${retryAttempts
																									.map((attempt) => {
																										const cleanedAttemptError = attempt.error?.message
																											? cleanErrorMessage(attempt.error.message)
																											: "";
																										return `
                                                <div style="margin-bottom: 8px; padding: 10px; background: #fef2f2; border-radius: 6px; border: 1px solid #fca5a5;">
                                                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                                                        <div style="font-size: 10px; font-weight: 600; color: #991b1b;">
                                                            Attempt #${attempt.attemptNumber} - ${attempt.status === "failed" ? "❌ Failed" : attempt.status === "timedOut" ? "⏱️ Timeout" : "⚠️ " + attempt.status}
                                                        </div>
                                                        <div style="font-size: 9px; color: #6b7280;">
                                                            ${formatDuration(attempt.duration || 0)}
                                                        </div>
                                                    </div>
                                                    ${cleanedAttemptError ? `<div style="font-size: 11px; color: #7f1d1d; font-family: 'Courier New', monospace; white-space: normal; word-break: break-word; line-height: 1.6; margin-top: 8px; padding-top: 8px; border-top: 1px solid #fecaca;">${cleanedAttemptError.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</div>` : ""}
                                                </div>
                                                `;
																									})
																									.join("")}
                                            </div>
                                        </details>
                                        `
																						: ""
																				}
                            
                            ${screenshot ? `<img src="${screenshot}" alt="Screenshot" class="screenshot">` : ""}
                            
                            ${
															videoDataUrl
																? `
                            <div style="background: #f3e8ff; padding: 12px; border-radius: 8px; border: 1px solid #a78bfa; margin-top: 15px;">
                                <div style="font-weight: 600; margin-bottom: 8px; font-size: 11px; color: #6b21a8;">🎥 Video Recording:</div>
                                <video controls style="max-width: 100%; border-radius: 4px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); background: #000;">
                                    <source src="${videoDataUrl}" type="video/webm">
                                    Your browser does not support the video tag.
                                </video>
                            </div>
                            `
																: ""
														}
                            
                            ${
															playwrightActionSteps.length > 0
																? `
                                <details style="background: #f0fdf4; padding: 15px; border-radius: 8px; border: 1px solid #86efac; margin-top: 15px;">
                                    <summary style="cursor: pointer; font-weight: 600; color: #15803d; font-size: 14px; user-select: none; margin-bottom: 10px;">
																	🎬 Playwright Actions (${playwrightActionSteps.length})
                                    </summary>
                                    <div style="max-height: 400px; overflow-y: auto;">
																	${playwrightActionSteps
																					.map((step) => {
																						const durationText =
																							step.duration != null
																								? ` • ${step.duration >= 1000 ? (step.duration / 1000).toFixed(2) + "s" : step.duration.toFixed(0) + "ms"}`
																								: "";
																						const statusColor =
																							step.status === "passed"
																								? "#10b981"
																								: step.status === "failed"
																									? "#ef4444"
																									: "#6b7280";
																						const statusIcon =
																							step.status === "passed" ? "✅" : step.status === "failed" ? "❌" : "⏳";

																						let categoryIcon = "🎭";
																						let categoryColor = "#1e40af";

																						if (step.name.includes("Navigate") || step.name.includes("goto")) {
																							categoryIcon = "🌐";
																							categoryColor = "#0ea5e9";
																						} else if (step.name.includes("Click")) {
																							categoryIcon = "👆";
																							categoryColor = "#8b5cf6";
																						} else if (step.name.includes("Fill") || step.name.includes("Type")) {
																							categoryIcon = "⌨️";
																							categoryColor = "#06b6d4";
																						} else if (step.name.includes("Wait")) {
																							categoryIcon = "⏱️";
																							categoryColor = "${secondaryColor}";
																						} else if (step.name.includes("Expect") || step.name.includes("assert")) {
																							categoryIcon = "📝";
																							categoryColor = "#059669";
																						}

																						const cleanedStepName = cleanErrorMessage(step.name || "").replace(
																							/"/g,
																							"&quot;"
																						);
																						const cleanedStepError = step.error ? cleanErrorMessage(step.error) : "";

																						return `
                                            <div style="margin-bottom: 6px; padding: 10px; background: #eff6ff; border-left: 3px solid #93c5fd; border-radius: 6px;">
                                                <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 10px;">
                                                    <div style="flex: 1; min-width: 0;">
                                                        <div style="font-size: 12px; color: ${categoryColor}; word-break: break-word; line-height: 1.6;">
                                                            ${categoryIcon} ${cleanedStepName.replace(/</g, "&lt;").replace(/>/g, "&gt;")}
                                                        </div>
                                                        ${
																													cleanedStepError
																														? `<div style="font-size: 11px; color: #dc2626; margin-top: 4px; font-family: monospace; white-space: normal; line-height: 1.6; word-break: break-word;">${cleanedStepError.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</div>`
																														: ""
																												}
                                                    </div>
                                                    <div style="display: flex; align-items: center; gap: 6px; white-space: nowrap;">
                                                        <span style="font-size: 10px; color: ${statusColor};">${statusIcon}</span>
                                                        ${step.duration != null ? `<span style="font-size: 10px; color: #9ca3af; font-family: monospace;">${durationText.trim()}</span>` : ""}
                                                    </div>
                                                </div>
                                            </div>
                                        `;
																					})
																					.join("")}
                                    </div>
                                </details>
                            `
																: ""
														}
                            
                            ${
															applicationLogs.length > 0
																? `
                                <details style="background: #fefce8; padding: 15px; border-radius: 8px; border: 1px solid #fde047; margin-top: 15px;">
                                    <summary style="cursor: pointer; font-weight: 600; color: #854d0e; font-size: 14px; user-select: none; margin-bottom: 10px;">
                                        📋 Test Steps (${applicationLogs.length})
                                    </summary>
                                    <div style="max-height: 400px; overflow-y: auto;">
                                        ${applicationLogs
																					.map((step) => {
																						const trimmed = cleanErrorMessage(step.replace(/\n/g, "").trim());
																						if (!trimmed) return "";

																						let icon = "📝";
																						let color = "#6b7280";
																						let bgColor = "white";
																						let borderColor = "#e5e7eb";
																						let fontWeight = "400";

																						if (
																							trimmed.includes("API") ||
																							trimmed.includes("request") ||
																							trimmed.includes("response")
																						) {
																							icon = "🌐";
																							color = "#10b981";
																							borderColor = "#10b981";
																							fontWeight = "500";
																						} else if (
																							trimmed.includes("database") ||
																							trimmed.includes("Connecting") ||
																							trimmed.includes("query")
																						) {
																							icon = "🗄️";
																							color = "#14b8a6";
																							borderColor = "#14b8a6";
																						} else if (trimmed.startsWith("✅") || trimmed.includes("success")) {
																							icon = "✅";
																							color = "#059669";
																							bgColor = "#f0fdf4";
																							borderColor = "#10b981";
																							fontWeight = "500";
																						} else if (
																							trimmed.startsWith("❌") ||
																							trimmed.startsWith("⚠️") ||
																							trimmed.includes("error")
																						) {
																							icon = "❌";
																							color = "#dc2626";
																							bgColor = "#fef2f2";
																							borderColor = "#dc2626";
																							fontWeight = "600";
																						} else if (trimmed.includes("cache hit") || trimmed.includes("selected")) {
																							icon = "ℹ️";
																							color = "#6b7280";
																							borderColor = "#e5e7eb";
																						}

																						return `
                                            <div style="margin-bottom: 4px; padding: 8px 10px; background: ${bgColor}; border-left: 3px solid ${borderColor}; border-radius: 6px;">
                                                <div style="font-size: 11px; color: ${color}; font-weight: ${fontWeight}; line-height: 1.6; word-break: break-word;">
                                                    ${icon} ${trimmed.replace(/</g, "&lt;").replace(/>/g, "&gt;")}
                                                </div>
                                            </div>
                                        `;
																					})
																					.join("")}
                                    </div>
									${
											consoleOutputLines.length > 0
												? `
									<details style="background: #f8fafc; padding: 12px; border-radius: 8px; border: 1px solid #cbd5e1; margin-top: 12px;">
										<summary style="cursor: pointer; font-weight: 600; color: #334155; font-size: 13px; user-select: none; margin-bottom: 8px;">
											🖥️ Console Logs (${consoleOutputLines.length})
										</summary>
										<div style="max-height: 260px; overflow-y: auto; border-top: 1px solid #e2e8f0; padding-top: 8px;">
											${consoleOutputLines
															.map((line) => {
																const lower = line.toLowerCase();
																const isError = /\berror\b|\bfailed\b|\bfatal\b|\bexception\b|^❌/.test(lower);
																const isWarn = !isError && /\bwarn\b|\bwarning\b|^⚠️/.test(lower);
																const isDebug = !isError && !isWarn && /\bdebug\b|\btrace\b/.test(lower);
																const level = isError ? "ERROR" : isWarn ? "WARN" : isDebug ? "DEBUG" : "INFO";
																const badgeBg = isError ? "#fee2e2" : isWarn ? "#fef3c7" : isDebug ? "#e0e7ff" : "#dbeafe";
																const badgeColor = isError ? "#991b1b" : isWarn ? "#92400e" : isDebug ? "#3730a3" : "#1e40af";
																const borderColor = isError ? "#ef4444" : isWarn ? "#f59e0b" : isDebug ? "#6366f1" : "#3b82f6";

																return `
															<div style="margin-bottom: 4px; padding: 8px 10px; background: white; border-left: 3px solid ${borderColor}; border-radius: 6px;">
																<div style="display: flex; align-items: flex-start; gap: 8px;">
																	<span style="flex-shrink: 0; padding: 2px 6px; border-radius: 999px; background: ${badgeBg}; color: ${badgeColor}; font-size: 9px; font-weight: 700; letter-spacing: 0.2px;">${level}</span>
																	<div style="font-size: 11px; color: #334155; font-family: 'Courier New', monospace; line-height: 1.6; word-break: break-word; white-space: normal;">${line
																			.replace(/</g, "&lt;")
																			.replace(/>/g, "&gt;")}</div>
																</div>
															</div>`;
															})
													.join("")}
										</div>
									</details>
									`
												: ""
										}
                                </details>
                            `
																: ""
														}
                            
                            ${testSecurityLog ? renderSecurityPanel(testSecurityLog) : ""}

                            ${
															failedApis.length > 0
																? `
                                <details style="background: #fef2f2; padding: 15px; border-radius: 8px; border: 1px solid #fca5a5; margin-top: 15px;">
                                    <summary style="cursor: pointer; font-weight: 600; color: #991b1b; font-size: 14px; user-select: none; margin-bottom: 10px;">
                                        ❌ Failed API Calls (${failedApis.length})
                                    </summary>
                                    <div style="max-height: 300px; overflow-y: auto;">
                                        ${failedApis
																					.map((api) => {
																						const methodColor =
																							api.method === "GET"
																								? "#10b981"
																								: api.method === "POST"
																									? "${secondaryColor}"
																									: api.method === "PUT"
																										? "#3b82f6"
																										: api.method === "DELETE"
																											? "#ef4444"
																											: "#8b5cf6";
																						return `
                                            <div style="margin-bottom: 8px; padding: 12px; background: white; border-radius: 6px; border: 1px solid #fca5a5;">
                                                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                                                    <div style="display: flex; align-items: center; gap: 8px;">
                                                        <span class="api-method ${String(api.method || "").toLowerCase()}">${api.method || "N/A"}</span>
                                                        <span style="font-size: 11px; color: #991b1b; font-weight: 600;">Status: ${(() => {
																													// Try to extract status from errorText if statusCode is not available
																													if (api.statusCode) return api.statusCode;
																													if (api.status) return api.status;
																													if (api.errorText) {
																														const statusMatch = api.errorText.match(/HTTP (\d+)/);
																														if (statusMatch) return statusMatch[1];
																													}
																													return "N/A";
																												})()}</span>
                                                    </div>
                                                    <span style="font-size: 10px; color: #6b7280;">${api.duration ? api.duration.toFixed(0) + "ms" : ""}</span>
                                                </div>
                                                <div style="font-size: 11px; color: #4b5563; font-family: monospace; word-break: break-all; margin-bottom: 4px;">
                                                    ${api.url || "N/A"}
                                                </div>
                                                ${api.error || api.errorText ? `<div style="font-size: 10px; color: #7f1d1d; margin-top: 6px; padding: 6px; background: #fef2f2; border-radius: 4px;">${(api.error || api.errorText || "").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</div>` : ""}
                                            </div>
                                        `;
																					})
																					.join("")}
                                    </div>
                                </details>
                            `
																: ""
														}
                            
                            ${
															successfulApis.length > 0
																? `
                                <details style="background: #f0fdf4; padding: 15px; border-radius: 8px; border: 1px solid #86efac; margin-top: 15px;">
                                    <summary style="cursor: pointer; font-weight: 600; color: #15803d; font-size: 14px; user-select: none; margin-bottom: 10px;">
                                        ✅ Successful API Calls (${successfulApis.length})
                                    </summary>
                                    <div style="max-height: 300px; overflow-y: auto;">
                                        ${successfulApis
																					.map((api) => {
																						const methodColor =
																							api.method === "GET"
																								? "#10b981"
																								: api.method === "POST"
																									? "${secondaryColor}"
																									: api.method === "PUT"
																										? "#3b82f6"
																										: api.method === "DELETE"
																											? "#ef4444"
																											: "#8b5cf6";
																						return `
                                            <div style="margin-bottom: 8px; padding: 12px; background: white; border-radius: 6px; border: 1px solid #86efac;">
                                                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                                                    <div style="display: flex; align-items: center; gap: 8px;">
                                                        <span class="api-method ${String(api.method || "").toLowerCase()}">${api.method || "N/A"}</span>
                                                        <span style="font-size: 11px; color: #15803d; font-weight: 600;">Status: ${api.status || api.statusCode || "N/A"}</span>
                                                    </div>
                                                    <span style="font-size: 10px; color: #6b7280;">${api.duration ? api.duration.toFixed(0) + "ms" : ""}</span>
                                                </div>
                                                <div style="font-size: 11px; color: #4b5563; font-family: monospace; word-break: break-all;">
                                                    ${api.url || "N/A"}
                                                </div>
                                            </div>
                                        `;
																					})
																					.join("")}
                                    </div>
                                </details>
                            `
																: ""
														}

                            ${renderThirdPartyApiPanel(testIgnoredApis)}
                                        </div>
                                    </div>
                                `;
																			})
																			.join("")}
                                </div>
                            </details>
                        `;
											})
											.join("");
									}

									if (singleHub) return renderSuitesSection(groupedByHub[hubNames[0]]);

									const hubLabel = (h) => h.charAt(0).toUpperCase() + h.slice(1);
									return hubNames
										.map((hub) => {
											const suitesMap = groupedByHub[hub];
											const hubTests = Object.keys(suitesMap).flatMap((s) => suitesMap[s]);
											const hubStats = {
												total: hubTests.length,
												passed: hubTests.filter((t) => t.status === "passed").length,
												failed: hubTests.filter((t) => t.status === "failed").length,
												skipped: hubTests.filter((t) => t.status === "skipped").length,
											};
											const hubPassRate =
												hubStats.total > 0 ? ((hubStats.passed / hubStats.total) * 100).toFixed(1) : 0;
											return `
                            <details style="margin-bottom: 20px; border: 1px solid ${primaryColor}; border-radius: 8px; background: #fff7ed;">
                                <summary style="padding: 15px; cursor: pointer; font-weight: 600; font-size: 16px; color: #1a202c; background: linear-gradient(135deg, #ffedd5 0%, #fed7aa 100%); border-radius: 8px 8px 0 0; user-select: none; list-style: none; display: flex; justify-content: space-between; align-items: center;">
                                    <span>🔀 ${hubLabel(hub)}</span>
                                    <span style="font-size: 12px; font-weight: 500; color: #6b7280;">
                                        <span style="color: #10b981; font-weight: 600;">✅ ${hubStats.passed} passed</span>, <span style="color: #ef4444; font-weight: 600;">❌ ${hubStats.failed} failed</span>, <span style="color: #f59e0b; font-weight: 600;">⏭️ ${hubStats.skipped} skipped</span> <span style="color: #1f2937; font-weight: 700; font-size: 13px;">(${hubPassRate}%)</span>
                                    </span>
                                </summary>
                                <div style="padding: 10px;">
                                    ${renderSuitesSection(suitesMap)}
                                </div>
                            </details>
                        `;
										})
										.join("");
								})()}
            </div>
        </div>
    </div>
    
    <script>
		function applyTheme(theme) {
			const normalized = theme === 'light' ? 'light' : 'dark';
			document.body.setAttribute('data-theme', normalized);

			const btn = document.getElementById('themeToggle');
			if (btn) { btn.innerHTML = normalized === 'light' ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>' : '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'; }
		}

		function toggleTheme() {
			const current = document.body.getAttribute('data-theme') || 'dark';
			const next = current === 'dark' ? 'light' : 'dark';
			applyTheme(next);
			try {
				localStorage.setItem('tracewave-local-theme', next);
			} catch (e) {
				// noop
			}
		}

		(function initTheme() {
			let savedTheme = 'light';
			try {
				savedTheme = localStorage.getItem('tracewave-local-theme') || 'light';
			} catch (e) {
				savedTheme = 'light';
			}
			applyTheme(savedTheme);
		})();

        function toggleTest(testId) {
            const details = document.getElementById(testId);
            if (details) {
                details.classList.toggle('active');
            }
        }
        
        // Function to restore test details state after filtering
        // "Why Test Failed" → open, Others → closed
        // All details elements must remain in DOM with display: block
        function restoreTestDetails() {
            const allRows = document.querySelectorAll('.test-row');
            
            allRows.forEach(row => {
                // Skip hidden test rows
                if (row.style.display === 'none' || window.getComputedStyle(row).display === 'none') {
                    return;
                }
                
                const testDetails = row.querySelector('.test-details');
                if (!testDetails) return;
                
                // Keep test details container visible
                testDetails.classList.add('active');
                
                // Her <details> elementini kontrol et
                const detailsElements = testDetails.querySelectorAll('details');
                detailsElements.forEach(detail => {
                    const summary = detail.querySelector('summary');
                    if (!summary) return;
                    
                    // Ensure detail element is visible in DOM (important for Chrome/Firefox)
                    detail.style.display = 'block';
                    
                    // Wait for browser to complete DOM render after display: none → display: ''
                    setTimeout(() => {
						if ((summary.textContent || '').toLowerCase().includes('why test failed')) {
                            // "Why Test Failed" → open
                            detail.setAttribute('open', '');
                            detail.open = true;
                        } else {
                            // Others → closed (but still in DOM)
                            detail.removeAttribute('open');
                            detail.open = false;
                        }
                    }, 50); // Increased timeout for DOM render completion
                });
            });
        }
        
        // Filter tests (works with suite grouping)
        document.getElementById('testFilter').addEventListener('input', function(e) {
            const filterValue = e.target.value.toLowerCase();
            const statusFilter = document.getElementById('statusFilter').value;
            
            // Get all suite details
            const allSuites = document.querySelectorAll('#testList details');
            
            allSuites.forEach(suite => {
                // Get all test rows in this suite
                const testRows = suite.querySelectorAll('.test-row');
                let hasVisibleTests = false;
                
                testRows.forEach(row => {
                    // Check text match (test name, module, tag)
                    const searchText = row.getAttribute('data-search-text') || '';
                    const testMatches = filterValue === '' || searchText.includes(filterValue);
                    
                    // Check status match
                    const testStatus = row.getAttribute('data-status');
                    const statusMatches = statusFilter === 'all' || statusFilter === testStatus;
                    
                    // Show test ONLY if BOTH text AND status match (suite name doesn't affect individual test visibility)
                    const matches = testMatches && statusMatches;
                    row.style.display = matches ? '' : 'none';
                    
                    if (matches) {
                        hasVisibleTests = true;
                    }
                });
                
                // Show/hide entire suite based on if any tests match
                suite.style.display = hasVisibleTests || (filterValue === '' && statusFilter === 'all') ? '' : 'none';
            });
            
            // Restore test details state after filtering (wait for DOM update)
            setTimeout(() => {
                restoreTestDetails();
            }, 60);
        });
        
        function filterByStatus(status) {
            const filterValue = document.getElementById('testFilter').value.toLowerCase();
            
            // Get all suite details
            const allSuites = document.querySelectorAll('#testList details');
            
            allSuites.forEach(suite => {
                // Get all test rows in this suite
                const testRows = suite.querySelectorAll('.test-row');
                let hasVisibleTests = false;
                
                testRows.forEach(row => {
                    // Check text match (test name, module, tag)
                    const searchText = row.getAttribute('data-search-text') || '';
                    const testMatches = filterValue === '' || searchText.includes(filterValue);
                    
                    // Check status match
                    const testStatus = row.getAttribute('data-status');
                    const statusMatches = status === 'all' || status === testStatus;
                    
                    // Show test ONLY if BOTH text AND status match (suite name doesn't affect individual test visibility)
                    const matches = testMatches && statusMatches;
                    row.style.display = matches ? '' : 'none';
                    
                    if (matches) {
                        hasVisibleTests = true;
                    }
                });
                
                // Show/hide entire suite based on if any tests match
                suite.style.display = hasVisibleTests || (filterValue === '' && status === 'all') ? '' : 'none';
            });
            
            // Restore test details state after filtering (wait for DOM update)
            setTimeout(() => {
                restoreTestDetails();
            }, 60);
        }
        
        function clearFilter() {
            document.getElementById('testFilter').value = '';
            document.getElementById('statusFilter').value = 'all';
            
            // Show all suites and tests
            const allSuites = document.querySelectorAll('#testList details');
            allSuites.forEach(suite => {
                suite.style.display = '';
                const testRows = suite.querySelectorAll('.test-row');
                testRows.forEach(row => row.style.display = '');
            });
            
            // Restore test details state after filtering (wait for DOM update)
            setTimeout(() => {
                restoreTestDetails();
            }, 60);
        }
    </script>
    <footer style="text-align: center; padding: 10px; font-size: 9px; color: #9ca3af; margin-top: 20px;">
        <a href="mailto:frank.ungun@gmail.com" style="color: #9ca3af; text-decoration: none;">All rights reserved © 2025</a>
    </footer>
${emojiIconScript}</body>
</html>
    `;

	// Normalize emojis and ensure UTF-8 encoding before writing
	html = processHtmlForReport(html);

	// Save report
	const reportPath = path.join(REPORT_DIR, "index-local.html");
	fs.writeFileSync(reportPath, html, { encoding: "utf-8" });

	const fileSize = (fs.statSync(reportPath).size / 1024).toFixed(1);
	console.log(`✅ Local UI Report: ${reportPath}`);
	console.log(`📊 File size: ${fileSize}KB (lightweight)`);
	console.log(`🚀 Open in browser to view results`);
}

// Run
try {
	generateLocalReport();
} catch (error) {
	console.error("❌ Failed to generate local report:", error.message);
	process.exit(1);
}
