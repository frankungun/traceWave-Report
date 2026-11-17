#!/usr/bin/env node

/**
 * traceWave UI Test Report Generator
 * Combines best features from Allure + Playwright reports
 * Reads from Playwright's results.json (CTRF format)
 */

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { generateAdvancedAIInsights } = require("./advanced-ai-insights");
const { loadConfig } = require("./reportConfig");
const { processHtmlForReport } = require("./utils/emojiNormalizer");

// Load configuration
const CONFIG = loadConfig();

// Helper function to convert screenshot to base64 data URL
function getScreenshotDataUrl(screenshotPath) {
	try {
		if (!screenshotPath) {
			return null;
		}

		// Try original path first
		let actualPath = screenshotPath;
		if (!fs.existsSync(actualPath)) {
			// Try relative path from project root
			const relativePath = path.join(process.cwd(), screenshotPath);
			if (fs.existsSync(relativePath)) {
				actualPath = relativePath;
			} else {
				// Try absolute path if it's a relative path
				const absolutePath = path.isAbsolute(screenshotPath)
					? screenshotPath
					: path.resolve(process.cwd(), screenshotPath);
				if (fs.existsSync(absolutePath)) {
					actualPath = absolutePath;
				} else {
					console.warn(`⚠️  Screenshot not found: ${screenshotPath}`);
					return null;
				}
			}
		}

		const imageBuffer = fs.readFileSync(actualPath);
		const base64Image = imageBuffer.toString("base64");
		const ext = path.extname(actualPath).toLowerCase();
		const mimeType = ext === ".png" ? "image/png" : ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : "image/png";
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

	// PRIORITY 4: Last resort - try with testId directly (no timestamp verification)
	// First try numbered videos (test execution), then fallback to video.webm
	if (testId) {
		for (let i = 1; i <= 5; i++) {
			const numberedPath = path.join("test-results", testId, `video-${i}.webm`);
			if (fs.existsSync(numberedPath)) {
				try {
					const videoBuffer = fs.readFileSync(numberedPath);
					const base64Video = videoBuffer.toString("base64");
					return `data:video/webm;base64,${base64Video}`;
				} catch (error) {
					console.warn(`⚠️  Failed to read video: ${numberedPath}`, error.message);
					return null;
				}
			}

			const numberedPathAbsolute = path.join(process.cwd(), "test-results", testId, `video-${i}.webm`);
			if (fs.existsSync(numberedPathAbsolute)) {
				try {
					const videoBuffer = fs.readFileSync(numberedPathAbsolute);
					const base64Video = videoBuffer.toString("base64");
					return `data:video/webm;base64,${base64Video}`;
				} catch (error) {
					console.warn(`⚠️  Failed to read video: ${numberedPathAbsolute}`, error.message);
					return null;
				}
			}
		}

		// Last resort: try video.webm (but check size to avoid before-hook videos)
		const testResultsPath = path.join("test-results", testId, "video.webm");
		if (fs.existsSync(testResultsPath)) {
			const stats = fs.statSync(testResultsPath);
			if (stats.size > 50000) {
				// Only use if larger than 50KB
				try {
					const videoBuffer = fs.readFileSync(testResultsPath);
					const base64Video = videoBuffer.toString("base64");
					return `data:video/webm;base64,${base64Video}`;
				} catch (error) {
					console.warn(`⚠️  Failed to read video: ${testResultsPath}`, error.message);
					return null;
				}
			}
		}

		const testResultsPathAbsolute = path.join(process.cwd(), "test-results", testId, "video.webm");
		if (fs.existsSync(testResultsPathAbsolute)) {
			const stats = fs.statSync(testResultsPathAbsolute);
			if (stats.size > 50000) {
				// Only use if larger than 50KB
				try {
					const videoBuffer = fs.readFileSync(testResultsPathAbsolute);
					const base64Video = videoBuffer.toString("base64");
					return `data:video/webm;base64,${base64Video}`;
				} catch (error) {
					console.warn(`⚠️  Failed to read video: ${testResultsPathAbsolute}`, error.message);
					return null;
				}
			}
		}
	}

	// NOTE: Removed test name/module-based search as it was causing incorrect matches
	// If we can't find video by test ID or timestamp, return null rather than guessing
	return null;
}

// Helper function to normalize file path to relative (remove absolute path prefix)
function normalizeFilePath(filePath) {
	if (!filePath) return "";
	// Remove everything before "tests/" or "qa-automation/"
	const testsMatch = filePath.match(/tests[\\/].+$/);
	if (testsMatch) return testsMatch[0].replace(/\\/g, "/");

	const qaMatch = filePath.match(/qa-automation[\\/]tests[\\/].+$/);
	if (qaMatch) return qaMatch[0].replace(/.*qa-automation[\\/]/, "").replace(/\\/g, "/");

	// If already relative, just normalize slashes
	return filePath.replace(/\\/g, "/");
}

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

// Helper function to clean ANSI color codes and format error messages for better readability
function cleanErrorMessage(errorMessage) {
	if (!errorMessage) return "";

	// Remove all ANSI escape sequences (including color codes, bold, underline, etc.)
	let cleaned = errorMessage
		.replace(/\u001b\[\d+m/g, "") // Basic ANSI codes like \u001b[31m
		.replace(/\u001b\[[\d;]+m/g, "") // Complex ANSI codes like \u001b[1;31m
		.replace(/\[\d+m/g, "") // Bracket codes without escape like [31m
		.replace(/\[[\d;]+m/g, ""); // Complex bracket codes like [1;31m

	// Format common Playwright error patterns for better readability (inline, no extra newlines)
	cleaned = cleaned
		.replace(/Error: /g, "❌ Error: ")
		.replace(/Locator:/g, " 🎯 Locator:")
		.replace(/Expected:/g, " ✅ Expected:")
		.replace(/Received:/g, " ❌ Received:")
		.replace(/Timeout:/g, " ⏱️ Timeout:")
		.replace(/Call log:/g, " 📋 Call log:")
		.replace(/waiting for locator/g, "⏳ waiting for locator")
		.replace(/locator resolved to/g, "✓ resolved to")
		.replace(/unexpected value/g, "⚠️ unexpected value");

	// Clean up excessive whitespace
	cleaned = cleaned
		.replace(/\s+/g, " ") // Multiple spaces to single space
		.replace(/\n\s+/g, "\n") // Remove leading spaces after newlines
		.trim();

	return cleaned;
}

// Helper function to parse Playwright trace file and extract meaningful Playwright actions.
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

// Configuration
const RESULTS_FILE = "reports/playwright-report/results.json";
const CUSTOM_TEST_DATA_DIR = "reports/custom-test-data";
const REPORT_DIR = "reports/ui-test-report";
const HISTORY_FILE = path.join(REPORT_DIR, "history.json");

// Read custom test data (from custom reporter)
function readCustomTestData() {
	const customTestData = {};

	if (!fs.existsSync(CUSTOM_TEST_DATA_DIR)) {
		console.log(`ℹ️  Custom test data directory not found: ${CUSTOM_TEST_DATA_DIR}`);
		return customTestData;
	}

	const files = fs.readdirSync(CUSTOM_TEST_DATA_DIR).filter((f) => f.endsWith(".json"));

	files.forEach((file) => {
		try {
			const filePath = path.join(CUSTOM_TEST_DATA_DIR, file);
			const data = JSON.parse(fs.readFileSync(filePath, "utf-8"));
			customTestData[data.id] = data;
		} catch (error) {
			console.warn(`⚠️  Failed to read custom test data: ${file}`, error.message);
		}
	});

	// Custom test data loaded silently
	return customTestData;
}

// Read test results
function readTestResults() {
	try {
		const data = fs.readFileSync(RESULTS_FILE, "utf-8");
		return JSON.parse(data);
	} catch (error) {
		console.error("❌ Error reading results.json:", error.message);
		return null;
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
		// No history found, starting fresh
	}
	return [];
}

// Read API logs
function readApiLogs() {
	const candidatePaths = [
		path.join(process.cwd(), "src", "resources", "api-logs.json"),
		path.join(__dirname, "../src/resources/api-logs.json"),
	];
	try {
		for (const apiLogsPath of candidatePaths) {
			if (fs.existsSync(apiLogsPath)) {
				const data = fs.readFileSync(apiLogsPath, "utf-8");
				const parsed = JSON.parse(data);
				if (Array.isArray(parsed)) {
					return parsed;
				}
			}
		}
	} catch (error) {
		// No API logs found
	}
	return [];
}

function readSecurityLogs() {
	const candidatePaths = [
		path.join(process.cwd(), "src", "resources", "security-logs.json"),
		path.join(__dirname, "../src/resources/security-logs.json"),
	];
	try {
		for (const securityLogsPath of candidatePaths) {
			if (fs.existsSync(securityLogsPath)) {
				const data = fs.readFileSync(securityLogsPath, "utf-8");
				const parsed = JSON.parse(data);
				if (Array.isArray(parsed)) {
					return parsed;
				}
			}
		}
	} catch {
		// No security logs found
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
	const fullTestNormalized = normalizeTestIdentity(
		test.suite ? `${test.suite} > ${test.name}` : test.name
	);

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
			return `<div style="font-size: 12px; color: #020617 !important; -webkit-text-fill-color: #020617 !important; font-weight: 700; margin-bottom: 4px; opacity: 1 !important; text-shadow: none !important;">${escapeHtml(category)}: PASS ${pass}/${total} | WARN ${warn}/${total} | FAIL ${fail}/${total}</div>`;
		})
		.join("");

	const failedRows =
		failed.length > 0
			? failed
					.map(
						(result) =>
							`<div style="font-size: 12px; color: #7f1d1d !important; -webkit-text-fill-color: #7f1d1d !important; font-weight: 700; margin-bottom: 4px; opacity: 1 !important; text-shadow: none !important;">❌ [${escapeHtml(result.severity || "Unknown")}/${escapeHtml(result.category || "Unknown")}] ${escapeHtml(result.name || "Unnamed")}: ${escapeHtml(result.details || "")}</div>`
					)
					.join("")
			: "<div style=\"font-size:12px;color:#14532d !important;-webkit-text-fill-color:#14532d !important;font-weight:700;opacity:1 !important;text-shadow:none !important;\">No failed security checks.</div>";

	const warningRows =
		warnings.length > 0
			? warnings
					.map(
						(result) =>
							`<div style="font-size: 12px; color: #78350f !important; -webkit-text-fill-color: #78350f !important; font-weight: 700; margin-bottom: 4px; opacity: 1 !important; text-shadow: none !important;">⚠️ [${escapeHtml(result.severity || "Unknown")}/${escapeHtml(result.category || "Unknown")}] ${escapeHtml(result.name || "Unnamed")}: ${escapeHtml(result.details || "")}</div>`
					)
					.join("")
			: "<div style=\"font-size:12px;color:#14532d !important;-webkit-text-fill-color:#14532d !important;font-weight:700;opacity:1 !important;text-shadow:none !important;\">No security warnings.</div>";

	return `
<details style="background: #ffffff !important; color-scheme: light !important; forced-color-adjust: none !important; padding: 12px; border-radius: 6px; border: 1px solid #94a3b8 !important; margin-bottom: 6px; opacity: 1 !important;">
	<summary style="cursor: pointer; font-weight: 800; color: #020617 !important; -webkit-text-fill-color: #020617 !important; font-size: 13px; user-select: none; list-style: none; display: block; writing-mode: horizontal-tb !important; transform: none !important; text-orientation: mixed !important; opacity: 1 !important; text-shadow: none !important;">
        <span style="display: inline-block; vertical-align: middle; writing-mode: horizontal-tb !important; transform: none !important; color: #020617 !important; -webkit-text-fill-color: #020617 !important; text-shadow: none !important;">🛡️ Security Summary | Score ${score}/100 (${grade}) | PASS ${counts.pass || 0} • WARN ${counts.warn || 0} • FAIL ${counts.fail || 0}</span>
    </summary>
	<div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid #cbd5e1 !important; opacity: 1 !important;">
        <div style="margin-bottom: 8px;">${categoryRows || "<div style='font-size:10px;color:#475569;'>No category data.</div>"}</div>
		<div style="background: #fff7ed !important; border: 1px solid #fdba74 !important; border-radius: 4px; padding: 8px; margin-bottom: 6px; opacity: 1 !important; color-scheme: light !important; forced-color-adjust: none !important;">
			<div style="font-size: 12px; font-weight: 800; color: #7c2d12 !important; -webkit-text-fill-color: #7c2d12 !important; margin-bottom: 4px; opacity: 1 !important; text-shadow: none !important;">Failed Checks</div>
            ${failedRows}
        </div>
		<div style="background: #fffbeb !important; border: 1px solid #facc15 !important; border-radius: 4px; padding: 8px; opacity: 1 !important; color-scheme: light !important; forced-color-adjust: none !important;">
			<div style="font-size: 12px; font-weight: 800; color: #78350f !important; -webkit-text-fill-color: #78350f !important; margin-bottom: 4px; opacity: 1 !important; text-shadow: none !important;">Warnings</div>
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

// Save history
function saveHistory(history) {
	fs.writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2));
}

// Format duration consistently: < 1000ms = "80ms", >= 1000ms = "1.25s"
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

// Extract module/hub from file path
function extractModule(filePath) {
	if (!filePath) return "Other";
	const match = filePath.match(/tests[\\/]([^\\/]+)[\\/]/);
	if (match) {
		const module = match[1];
		// Capitalize first letter and format
		return module
			.split(/(?=[A-Z])/)
			.map((word) => word.charAt(0).toUpperCase() + word.slice(1))
			.join(" ");
	}
	return "Other";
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

// Extract tags from test suite name
function extractTags(suiteName) {
	if (!suiteName) return [];
	const tagMatches = suiteName.match(/@[\w-]+/g);
	return tagMatches || [];
}

function parseSecurityTimestamp(value) {
	if (!value) return 0;
	const ts = Date.parse(value);
	return Number.isFinite(ts) ? ts : 0;
}

function getSecurityCount(log, status) {
	if (!log) return 0;
	const normalizedStatus = String(status || "").toLowerCase();
	if (log.counts && typeof log.counts[normalizedStatus] === "number") {
		return Number(log.counts[normalizedStatus] || 0);
	}
	const results = Array.isArray(log.results) ? log.results : [];
	return results.filter((result) => String(result?.status || "").toLowerCase() === normalizedStatus).length;
}

function getSecurityScore(log) {
	if (!log) return 0;
	if (Number.isFinite(Number(log.score))) return Number(log.score);
	const pass = getSecurityCount(log, "pass");
	const warn = getSecurityCount(log, "warn");
	const fail = getSecurityCount(log, "fail");
	const total = pass + warn + fail;
	if (total === 0) return 0;
	return Math.round((pass / total) * 100);
}

function isCriticalSecurityIssue(result) {
	if (!result) return false;
	if (String(result.status || "").toLowerCase() !== "fail") return false;

	const severity = String(result.severity || "").toLowerCase();
	const category = String(result.category || "").toLowerCase();
	const name = String(result.name || "").toLowerCase();

	if (severity === "critical" || severity === "high") return true;
	if (["authentication", "authorization", "headers", "network", "console", "runtime"].includes(category)) return true;
	return /content-security-policy|strict-transport-security|auth|token|secret|password|cookie/i.test(name);
}

function getCriticalSecurityCount(log) {
	const results = Array.isArray(log?.results) ? log.results : [];
	return results.filter((result) => isCriticalSecurityIssue(result)).length;
}

function shortenSecurityTestName(testName) {
	if (!testName) return "Unknown test";
	const parts = String(testName).split(" > ");
	if (parts.length >= 2) return parts[parts.length - 1];
	return parts[0];
}

function escapeForJsSingleQuote(value) {
	return String(value || "")
		.replace(/\\/g, "\\\\")
		.replace(/'/g, "\\'");
}

function buildSecurityInsightAccordion(summaryClass, summaryTextColor, title, items, emptyText) {
	if (!Array.isArray(items) || items.length === 0) {
		return emptyText || "";
	}

	const itemRows = items
		.slice(0, 12)
		.map((item) => {
			const label = item?.label || "Unknown security finding";
			const escapedName = item?.testName ? escapeForJsSingleQuote(item.testName) : "";
			const linkedTest = item?.testName
				? `<a href=\"#\" onclick=\"window.goToTestInAllTests('${escapedName}'); return false;\" style=\"color:#ffffff;text-decoration:underline;font-weight:700;\">${item.testName}</a>`
				: "Unknown test";
			return `<div style=\"margin: 6px 0; padding: 4px 0;\">• ${linkedTest}: <span style=\"color:#e2e8f0;\">${label}</span></div>`;
		})
		.join("");

	const extra = items.length > 12 ? `<div style=\"margin-top:6px;color:#cbd5e1;\">• ...and ${items.length - 12} more</div>` : "";

	return `<br><style>.${summaryClass}{cursor:pointer;color:${summaryTextColor};font-weight:600;user-select:none;background:transparent;padding:6px 8px;border-radius:4px;transition:box-shadow 0.2s ease;list-style:none;display:block;}.${summaryClass}:hover{background:transparent !important;box-shadow:0 2px 8px rgba(0,0,0,0.2);}.${summaryClass}::-webkit-details-marker{display:none;}</style><details style=\"margin-top: 8px;\"><summary class=\"${summaryClass}\">${title}</summary><div style=\"margin-top: 8px; padding-left: 10px; border-left: 2px solid rgba(255,255,255,0.3);\">${itemRows}${extra}</div></details>`;
}

function collectCurrentSecurityLogsForTests(securityLogs, tests) {
	if (!Array.isArray(securityLogs) || !Array.isArray(tests)) return [];
	const seen = new Set();
	const currentLogs = [];

	for (const test of tests) {
		const matched = findMatchingSecurityLog(securityLogs, test);
		if (!matched) continue;
		const key = `${matched.testName || test.name || "unknown"}|${matched.timestamp || "no-ts"}`;
		if (seen.has(key)) continue;
		seen.add(key);
		currentLogs.push({
			log: matched,
			testName: test?.name || shortenSecurityTestName(matched.testName),
			testPathName: matched.testName || "",
		});
	}

	return currentLogs;
}

function findPreviousSecurityLog(securityLogs, currentLog) {
	if (!Array.isArray(securityLogs) || !currentLog) return null;
	const currentTs = parseSecurityTimestamp(currentLog.timestamp);
	const currentName = String(currentLog.testName || "").toLowerCase().trim();
	if (!currentName || !currentTs) return null;

	return securityLogs
		.filter((log) => {
			const logName = String(log?.testName || "").toLowerCase().trim();
			const logTs = parseSecurityTimestamp(log?.timestamp);
			return logName === currentName && logTs > 0 && logTs < currentTs;
		})
		.sort((a, b) => parseSecurityTimestamp(b.timestamp) - parseSecurityTimestamp(a.timestamp))[0] || null;
}

// Generate AI Insights (Quality Trend Analysis & Predictive Insights)
function generateAIInsights(currentStats, history, tests = [], isHistoryWithCurrent = false, securityLogs = []) {
	const insights = [];
	const current = currentStats.summary;

	// If history includes current run, remove it for comparison
	let historyForComparison = history;
	if (isHistoryWithCurrent && history.length > 0) {
		historyForComparison = history.slice(0, -1);

		// ADDITIONAL CHECK: After removing last run, check if the new last run still matches current stats
		// This handles cases where history was already updated with current run before being passed here
		if (historyForComparison.length > 0) {
			const lastRun =
				historyForComparison[historyForComparison.length - 1]?.stats?.summary ||
				historyForComparison[historyForComparison.length - 1];
			if (
				lastRun &&
				lastRun.tests === current.tests &&
				lastRun.passed === current.passed &&
				lastRun.failed === current.failed
			) {
				console.log(
					"⚠️  Detected current run already in history (after first removal) - removing again for comparison"
				);
				historyForComparison = historyForComparison.slice(0, -1);
			}
		}
	}

	// ADDITIONAL CHECK: Even if isHistoryWithCurrent is false, check if last run in history matches current stats
	// This handles cases where history was already updated with current run (e.g., manual history file usage)
	if (!isHistoryWithCurrent && history.length > 0) {
		const lastRun = history[history.length - 1]?.stats?.summary || history[history.length - 1];
		if (
			lastRun &&
			lastRun.tests === current.tests &&
			lastRun.passed === current.passed &&
			lastRun.failed === current.failed
		) {
			console.log("⚠️  Detected current run already in history - removing for comparison");
			historyForComparison = history.slice(0, -1);
		}
	}

	// Get analysis metrics config
	const analysisConfig = CONFIG.analysis || {};
	const shouldShow = (metric) => analysisConfig[metric] !== false; // Default true if not specified

	// Always show: Current run summary
	const passRate = current.tests > 0 ? ((current.passed / current.tests) * 100).toFixed(1) : 0;
	const totalDurationMs = current.duration || 0;
	const avgDuration =
		current.tests > 0 && totalDurationMs > 0 ? (totalDurationMs / current.tests / 1000).toFixed(1) : 0;

	// Yesterday vs Today comparison
	let comparison = "";
	if (historyForComparison.length > 0) {
		const lastRun =
			historyForComparison[historyForComparison.length - 1]?.stats?.summary ||
			historyForComparison[historyForComparison.length - 1];

		if (lastRun && lastRun.tests > 0) {
			// 1. Failed tests change
			const currentFailed = current.failed || 0;
			const lastFailed = lastRun.failed || 0;
			const failChange =
				lastFailed > 0
					? (((currentFailed - lastFailed) / lastFailed) * 100).toFixed(0)
					: currentFailed > 0
						? "+100"
						: "0";
			const failIcon = failChange > 0 ? "📈" : failChange < 0 ? "📉" : "➡️";
			const failColor = failChange > 0 ? "🔴" : failChange < 0 ? "🟢" : "⚪";
			const failText = failChange > 0 ? "increased" : failChange < 0 ? "decreased" : "unchanged";

			// 2. Total duration change
			const lastDuration = lastRun.duration || 0;
			const durationChange =
				lastDuration > 0 ? (((totalDurationMs - lastDuration) / lastDuration) * 100).toFixed(0) : "0";
			const durationIcon = durationChange > 0 ? "📈" : durationChange < 0 ? "📉" : "➡️";
			const durationColor = durationChange > 0 ? "🔴" : durationChange < 0 ? "🟢" : "⚪";
			const durationText = durationChange > 0 ? "increased" : durationChange < 0 ? "decreased" : "unchanged";

			// 3. Average duration change
			const lastAvgDuration = lastRun.tests > 0 && lastRun.duration ? lastRun.duration / lastRun.tests : 0;
			const currentAvgDurationMs = current.tests > 0 && totalDurationMs ? totalDurationMs / current.tests : 0;
			const avgDurationChange =
				lastAvgDuration > 0 ? (((currentAvgDurationMs - lastAvgDuration) / lastAvgDuration) * 100).toFixed(0) : "0";
			const avgDurationIcon = avgDurationChange > 0 ? "📈" : avgDurationChange < 0 ? "📉" : "➡️";
			const avgDurationColor = avgDurationChange > 0 ? "🔴" : avgDurationChange < 0 ? "🟢" : "⚪";
			const avgDurationText = avgDurationChange > 0 ? "increased" : avgDurationChange < 0 ? "decreased" : "unchanged";

			comparison = ` | 📅 vs <strong>Previous Run:</strong> ${failColor} Fails ${failIcon}${failChange > 0 ? "+" : ""}${failChange}% ${failText} | ${durationColor} Duration ${durationIcon}${durationChange > 0 ? "+" : ""}${durationChange}% ${durationText} | ${avgDurationColor} Avg ${avgDurationIcon}${avgDurationChange > 0 ? "+" : ""}${avgDurationChange}% ${avgDurationText}`;
		}
	}

	if (shouldShow("enableOverallHealth")) {
		insights.push({
			type: passRate >= 90 ? "success" : passRate >= 70 ? "warning" : "critical",
			icon: passRate >= 90 ? "✅" : passRate >= 70 ? "⚠️" : "🚨",
			title: "Overall Test Health",
			message: `${current.passed}/${current.tests} tests passed (${passRate}% success rate) | Average: ${avgDuration}s per test | Total duration: ${formatDuration(totalDurationMs)}${comparison}`,
		});
	}

	// Module Performance Analysis
	if (
		shouldShow("enableModulePerformance") &&
		currentStats.moduleStats &&
		Object.keys(currentStats.moduleStats).length > 0
	) {
		const modules = Object.entries(currentStats.moduleStats);

		// Best performing module
		const bestModule = modules
			.filter(([, stats]) => stats.total > 0)
			.sort((a, b) => {
				const aRate = a[1].passed / a[1].total;
				const bRate = b[1].passed / b[1].total;
				return bRate - aRate;
			})[0];

		// Worst performing module
		const worstModule = modules
			.filter(([, stats]) => stats.total > 0)
			.sort((a, b) => {
				const aRate = a[1].passed / a[1].total;
				const bRate = b[1].passed / b[1].total;
				return aRate - bRate;
			})[0];

		if (bestModule && worstModule && modules.length > 1) {
			const bestRate = ((bestModule[1].passed / bestModule[1].total) * 100).toFixed(1);
			const worstRate = ((worstModule[1].passed / worstModule[1].total) * 100).toFixed(1);

			insights.push({
				type: "info",
				icon: "📊",
				title: "Module Performance",
				message: `Best: ${bestModule[0]} (${bestRate}%) | Worst: ${worstModule[0]} (${worstRate}%) | Coverage: ${modules.length} module(s) tested`,
			});
		}
	}

	// Security Analysis Metrics
	if (shouldShow("enableSecurityAnalysis")) {
		const currentSecurityLogs = collectCurrentSecurityLogsForTests(securityLogs, tests);

		if (currentSecurityLogs.length > 0) {
			let totalPass = 0;
			let totalWarn = 0;
			let totalFail = 0;
			let totalCriticalFail = 0;
			const failedChecks = [];
			const warningChecks = [];
			const criticalChecks = [];

			currentSecurityLogs.forEach((snapshot) => {
				const log = snapshot.log;
				const linkedTestName = snapshot.testName || shortenSecurityTestName(log.testName);
				totalPass += getSecurityCount(log, "pass");
				totalWarn += getSecurityCount(log, "warn");
				totalFail += getSecurityCount(log, "fail");
				totalCriticalFail += getCriticalSecurityCount(log);

				const failedResults = Array.isArray(log.results)
					? log.results.filter((result) => String(result?.status || "").toLowerCase() === "fail")
					: [];
				const warningResults = Array.isArray(log.results)
					? log.results.filter((result) => String(result?.status || "").toLowerCase() === "warn")
					: [];

				failedResults.forEach((result) => {
					const detail = `[${result.severity || "Unknown"}/${result.category || "Unknown"}] ${result.name || "Unnamed check"} -> ${result.details || "No details"}`;
					failedChecks.push({ testName: linkedTestName, label: detail });
					if (isCriticalSecurityIssue(result)) {
						criticalChecks.push({ testName: linkedTestName, label: detail });
					}
				});

				warningResults.forEach((result) => {
					warningChecks.push({
						testName: linkedTestName,
						label: `[${result.severity || "Unknown"}/${result.category || "Unknown"}] ${result.name || "Unnamed check"} -> ${result.details || "No details"}`,
					});
				});
			});

			if (totalFail > 0 || totalWarn > 0) {
				const findingsAccordion = buildSecurityInsightAccordion(
					"security-findings-summary",
					"#fde68a",
					`📋 Click to view ${failedChecks.length + warningChecks.length} warn/fail finding(s)`,
					[...failedChecks, ...warningChecks],
					""
				);
				insights.push({
					type: totalCriticalFail > 0 ? "critical" : "warning",
					icon: totalCriticalFail > 0 ? "🛡️" : "⚠️",
					title: "Security Findings (Current Run)",
					message: `Snapshots: ${currentSecurityLogs.length} | FAIL ${totalFail} | WARN ${totalWarn} | PASS ${totalPass}${totalCriticalFail > 0 ? ` | Critical FAIL ${totalCriticalFail}` : ""}${findingsAccordion}`,
					isHtml: true,
				});
			} else {
				insights.push({
					type: "success",
					icon: "🛡️",
					title: "Security Findings (Current Run)",
					message: `All security checks are clean in current snapshots (${currentSecurityLogs.length} snapshot(s), FAIL 0, WARN 0).`,
				});
			}

			if (criticalChecks.length > 0) {
				const criticalAccordion = buildSecurityInsightAccordion(
					"security-critical-summary",
					"#fecaca",
					`📋 Click to view ${criticalChecks.length} critical finding(s)`,
					criticalChecks,
					""
				);
				insights.push({
					type: "critical",
					icon: "🚨",
					title: "Critical Security Alerts",
					message: `${criticalChecks.length} critical fail finding(s) detected.${criticalAccordion}`,
					isHtml: true,
				});
			} else if (failedChecks.length > 0) {
				const failedAccordion = buildSecurityInsightAccordion(
					"security-failed-summary",
					"#fde68a",
					`📋 Click to view ${failedChecks.length} failed check(s)`,
					failedChecks,
					""
				);
				insights.push({
					type: "warning",
					icon: "🧪",
					title: "Failed Security Checks",
					message: `${failedChecks.length} failed security check(s) detected.${failedAccordion}`,
					isHtml: true,
				});
			}

			const improvements = [];
			const regressions = [];
			const resolvedChecks = [];
			const newFailChecks = [];
			let comparedSnapshots = 0;

			currentSecurityLogs.forEach((snapshot) => {
				const log = snapshot.log;
				const linkedTestName = snapshot.testName || shortenSecurityTestName(log.testName);
				const previousLog = findPreviousSecurityLog(securityLogs, log);
				if (!previousLog) return;

				comparedSnapshots++;
				const currentFail = getSecurityCount(log, "fail");
				const previousFail = getSecurityCount(previousLog, "fail");
				const currentCritical = getCriticalSecurityCount(log);
				const previousCritical = getCriticalSecurityCount(previousLog);
				const currentScore = getSecurityScore(log);
				const previousScore = getSecurityScore(previousLog);
				const name = shortenSecurityTestName(log.testName);

				const failDelta = currentFail - previousFail;
				const criticalDelta = currentCritical - previousCritical;
				const scoreDelta = currentScore - previousScore;

				if (failDelta < 0 || criticalDelta < 0 || scoreDelta >= 5) {
					improvements.push(
						`${name}: FAIL ${previousFail}→${currentFail}, Critical ${previousCritical}→${currentCritical}, Score ${previousScore}→${currentScore}`
					);
				}

				if (failDelta > 0 || criticalDelta > 0 || scoreDelta <= -5) {
					regressions.push(
						`${name}: FAIL ${previousFail}→${currentFail}, Critical ${previousCritical}→${currentCritical}, Score ${previousScore}→${currentScore}`
					);
				}

				const prevFailedByKey = new Map();
				const currentFailedByKey = new Map();
				const prevFailedResults = Array.isArray(previousLog.results)
					? previousLog.results.filter((result) => String(result?.status || "").toLowerCase() === "fail")
					: [];
				const currentFailedResults = Array.isArray(log.results)
					? log.results.filter((result) => String(result?.status || "").toLowerCase() === "fail")
					: [];

				prevFailedResults.forEach((result) => {
					const key = `${result.category || "Unknown"}|${result.name || "Unnamed check"}`;
					prevFailedByKey.set(key, result);
				});
				currentFailedResults.forEach((result) => {
					const key = `${result.category || "Unknown"}|${result.name || "Unnamed check"}`;
					currentFailedByKey.set(key, result);
				});

				for (const [key, result] of prevFailedByKey.entries()) {
					if (!currentFailedByKey.has(key)) {
						resolvedChecks.push({
							testName: linkedTestName,
							label: `[${result.severity || "Unknown"}/${result.category || "Unknown"}] ${result.name || "Unnamed check"}`,
						});
					}
				}

				for (const [key, result] of currentFailedByKey.entries()) {
					if (!prevFailedByKey.has(key)) {
						newFailChecks.push({
							testName: linkedTestName,
							label: `[${result.severity || "Unknown"}/${result.category || "Unknown"}] ${result.name || "Unnamed check"}`,
						});
					}
				}
			});

			if (comparedSnapshots > 0 && improvements.length > 0) {
				const improvementsAccordion = buildSecurityInsightAccordion(
					"security-improvement-summary",
					"#bbf7d0",
					`📋 Click to view improved snapshot(s)`,
					improvements.map((line) => ({ testName: line.split(":")[0] || "Unknown test", label: line })),
					""
				);
				const resolvedAccordion = buildSecurityInsightAccordion(
					"security-resolved-summary",
					"#bbf7d0",
					`✅ Click to view ${resolvedChecks.length} fail→pass resolution(s)`,
					resolvedChecks,
					""
				);
				insights.push({
					type: "success",
					icon: "📉",
					title: "Security Improvements",
					message: `${improvements.length}/${comparedSnapshots} snapshot(s) improved vs previous run.${improvementsAccordion}${resolvedChecks.length > 0 ? resolvedAccordion : ""}`,
					isHtml: true,
				});
			}

			if (comparedSnapshots > 0 && regressions.length > 0) {
				const regressionsAccordion = buildSecurityInsightAccordion(
					"security-regression-summary",
					"#fecaca",
					`📋 Click to view regressed snapshot(s)`,
					regressions.map((line) => ({ testName: line.split(":")[0] || "Unknown test", label: line })),
					""
				);
				const newFailsAccordion = buildSecurityInsightAccordion(
					"security-new-fail-summary",
					"#fecaca",
					`🚨 Click to view ${newFailChecks.length} new fail check(s)`,
					newFailChecks,
					""
				);
				insights.push({
					type: "critical",
					icon: "📈",
					title: "Security Regression Warning",
					message: `${regressions.length}/${comparedSnapshots} snapshot(s) regressed vs previous run.${regressionsAccordion}${newFailChecks.length > 0 ? newFailsAccordion : ""}`,
					isHtml: true,
				});
			}
		}
	}

	// If no history, show baseline message and return
	if (historyForComparison.length === 0) {
		if (shouldShow("enableOverallHealth")) {
			insights.push({
				type: "info",
				icon: "ℹ️",
				title: "Baseline Established",
				message: "This is the first test run. Future runs will show comparisons and trends.",
			});
		}
		return insights;
	}

	const lastRun =
		historyForComparison[historyForComparison.length - 1]?.stats?.summary ||
		historyForComparison[historyForComparison.length - 1]; // Support both old and new format (get most recent previous run)

	// 1. Failure Rate Analysis
	if (shouldShow("enableFailureRateAnalysis")) {
		const currentFailRate = current.tests > 0 ? (current.failed / current.tests) * 100 : 0;
		const lastFailRate = lastRun.tests > 0 ? (lastRun.failed / lastRun.tests) * 100 : 0;
		const failRateChange = currentFailRate - lastFailRate;

		if (Math.abs(failRateChange) > 5) {
			insights.push({
				type: failRateChange > 0 ? "warning" : "success",
				icon: failRateChange > 0 ? "📈" : "📉",
				title: "Failure Rate Trend",
				message: `Failure rate ${failRateChange > 0 ? "increased" : "decreased"} by ${Math.abs(failRateChange).toFixed(1)}% (${currentFailRate.toFixed(1)}% vs ${lastFailRate.toFixed(1)}%)`,
			});
		}
	}

	// 2. Test Duration Analysis
	if (shouldShow("enableDurationAnalysis")) {
		const currentAvgDuration = current.tests > 0 ? current.duration / current.tests : 0;
		const lastAvgDuration = lastRun.tests > 0 ? lastRun.duration / lastRun.tests : 0;

		if (lastAvgDuration > 0) {
			const durationChange = ((currentAvgDuration - lastAvgDuration) / lastAvgDuration) * 100;
			if (Math.abs(durationChange) > 15) {
				insights.push({
					type: durationChange < 0 ? "success" : "warning",
					icon: durationChange < 0 ? "⚡" : "🐌",
					title: "Performance Change",
					message: `Test execution ${durationChange < 0 ? "improved" : "slowed down"} by ${Math.abs(durationChange).toFixed(1)}%`,
				});
			}
		}
	}

	// 3. New Failures Detection (NOT including skipped tests)
	if (shouldShow("enableNewFailuresDetection")) {
		const newFailures = current.failed - lastRun.failed;
		if (newFailures > 0) {
			insights.push({
				type: "critical",
				icon: "🚨",
				title: "New Failures Detected",
				message: `${newFailures} more test(s) failing compared to last run (excluding skipped tests)`,
			});
		} else if (newFailures < 0) {
			insights.push({
				type: "success",
				icon: "✅",
				title: "Fewer Failures",
				message: `${Math.abs(newFailures)} fewer test(s) failing compared to last run`,
			});
		}
	}

	// 3b. Skipped Tests Analysis (separate from failures - NOT a failure!)
	if (shouldShow("enableSkippedTestsAnalysis")) {
		const currentSkipped = current.skipped || 0;
		const lastSkipped = lastRun.skipped || 0;
		const skippedChange = currentSkipped - lastSkipped;

		if (skippedChange > 0) {
			if (lastSkipped === 0) {
				// First time seeing skips
				insights.push({
					type: "info",
					icon: "⏭️",
					title: "Tests Skipped (First Time)",
					message: `${currentSkipped} test(s) skipped - likely due to unmet conditions or missing data dependencies`,
				});
			} else {
				// Skip count increased
				insights.push({
					type: "info",
					icon: "⏭️",
					title: "More Tests Skipped",
					message: `${skippedChange} more test(s) skipped (${lastSkipped} → ${currentSkipped}) - check data setup or test conditions`,
				});
			}
		} else if (skippedChange < 0) {
			// Fewer skips (good - conditions are now met)
			insights.push({
				type: "success",
				icon: "▶️",
				title: "Fewer Tests Skipped",
				message: `${Math.abs(skippedChange)} fewer test(s) skipped (${lastSkipped} → ${currentSkipped}) - conditions now met or data available`,
			});
		}
	}

	// 4. Flaky Tests Detection
	if (shouldShow("enableFlakyTestsDetection") && current.flaky && current.flaky > 0) {
		const flakyPercentage = ((current.flaky / current.tests) * 100).toFixed(1);
		insights.push({
			type: "warning",
			icon: "🔄",
			title: "Flaky Tests Detected",
			message: `${current.flaky} test(s) (${flakyPercentage}%) passed after retry - investigate stability`,
		});
	}

	// 5. Trend Analysis (last 3 runs)
	if (shouldShow("enableTrendAnalysis") && historyForComparison.length >= 3) {
		const last3Rates = historyForComparison.slice(-3).map((h) => {
			const summary = h?.stats?.summary || h;
			return summary.tests > 0 ? (summary.passed / summary.tests) * 100 : 0;
		});
		const isImproving = last3Rates[0] < last3Rates[1] && last3Rates[1] < last3Rates[2];
		const isDeclining = last3Rates[0] > last3Rates[1] && last3Rates[1] > last3Rates[2];

		if (isImproving) {
			insights.push({
				type: "success",
				icon: "📊",
				title: "Positive Trend",
				message: `Success rate improving over last 3 runs (${last3Rates[0].toFixed(1)}% → ${last3Rates[2].toFixed(1)}%)`,
			});
		} else if (isDeclining) {
			insights.push({
				type: "warning",
				icon: "📊",
				title: "Declining Trend",
				message: `Success rate declining over last 3 runs (${last3Rates[0].toFixed(1)}% → ${last3Rates[2].toFixed(1)}%)`,
			});
		}
	}

	// 6. Tag-based Failure Analysis (compare with last run)
	if (shouldShow("enableTagBasedAnalysis") && historyForComparison.length > 0 && currentStats.tagStats) {
		const lastRun = historyForComparison[historyForComparison.length - 1];
		const lastTagStats = lastRun.stats?.tagStats || {};
		const currentTagStats = currentStats.tagStats;

		const tagSpikes = [];

		Object.keys(currentTagStats).forEach((tag) => {
			const currentTag = currentTagStats[tag];
			const lastTag = lastTagStats[tag];
			const currentFailCount = currentTag.failed || 0;

			if (currentFailCount > 0) {
				if (lastTag) {
					const lastFailCount = lastTag.failed || 0;

					if (lastFailCount === 0 && currentFailCount > 0) {
						// New failures (was 0, now > 0)
						tagSpikes.push({
							tag,
							type: "new",
							message: `New failures detected (0 → ${currentFailCount})`,
							severity: "critical",
							currentFailCount,
							lastFailCount: 0,
							increase: "∞",
						});
					} else if (lastFailCount > 0) {
						// Calculate failure increase percentage
						const failureIncrease = ((currentFailCount - lastFailCount) / lastFailCount) * 100;

						// Alert if failures increased by more than 20%
						if (failureIncrease > 20) {
							tagSpikes.push({
								tag,
								type: "spike",
								message: `${failureIncrease.toFixed(1)}% increase in failures (${lastFailCount} → ${currentFailCount})`,
								severity: "critical",
								currentFailCount,
								lastFailCount,
								increase: failureIncrease.toFixed(1),
							});
						}
					}
				} else {
					// New tag with failures
					tagSpikes.push({
						tag,
						type: "new-tag",
						message: `${currentFailCount} failure(s) detected (new tag in current run)`,
						severity: "warning",
						currentFailCount,
						lastFailCount: 0,
						increase: "New",
					});
				}
			}
		});

		// If there are tag spikes, create a single consolidated insight with dropdown
		if (tagSpikes.length > 0) {
			const criticalCount = tagSpikes.filter((s) => s.severity === "critical").length;
			const warningCount = tagSpikes.filter((s) => s.severity === "warning").length;

			const tagList = tagSpikes
				.map((spike) => {
					const icon = spike.severity === "critical" ? "🔴" : "🟡";
					return `<div style="margin: 6px 0; padding: 8px; background: rgba(255,255,255,0.05); border-radius: 4px;">
						<div style="display: flex; align-items: center; justify-content: space-between;">
							<span style="font-weight: 700;">${icon} ${spike.tag}</span>
							<span style="color: ${spike.severity === "critical" ? "#fca5a5" : "#fde047"}; font-weight: 600;">+${spike.increase}%</span>
						</div>
						<div style="font-size: 12px; opacity: 0.9; margin-top: 4px;">${spike.message}</div>
					</div>`;
				})
				.join("");

			insights.push({
				type: criticalCount > 0 ? "critical" : "warning",
				icon: "🏷️",
				title: "Tag-Specific Failure Spikes",
				message: `${tagSpikes.length} tag(s) with significant failure increase | ${criticalCount > 0 ? `${criticalCount} critical, ` : ""}${warningCount} warning(s):<br><style>.tag-spikes-summary{cursor:pointer;color:#fee2e2;font-weight:600;user-select:none;background:transparent;padding:6px 8px;border-radius:4px;transition:box-shadow 0.2s ease;list-style:none;display:block;}.tag-spikes-summary:hover{background:transparent !important;box-shadow:0 2px 8px rgba(0,0,0,0.2);}.tag-spikes-summary::-webkit-details-marker{display:none;}</style><details style="margin-top: 8px;"><summary class="tag-spikes-summary">📋 Click to view ${tagSpikes.length} affected tag(s)</summary><div style="margin-top: 8px; padding-left: 10px; border-left: 2px solid rgba(255,255,255,0.3);">${tagList}</div></details>`,
				category: "tag-failures",
				isHtml: true,
			});
		}
	}

	// 7. Module-specific insights
	if (shouldShow("enableModuleSpecificInsights") && currentStats.moduleStats) {
		const modules = Object.entries(currentStats.moduleStats);
		const problematicModules = modules.filter(([name, stats]) => {
			const failRate = stats.total > 0 ? (stats.failed / stats.total) * 100 : 0;
			return failRate > 30 && stats.failed > 0;
		});

		if (problematicModules.length > 0) {
			const moduleNames = problematicModules.map(([name]) => name).join(", ");
			insights.push({
				type: "warning",
				icon: "📦",
				title: "Module Issues",
				message: `High failure rate in: ${moduleNames}`,
			});
		}
	}

	// 8. ADVANCED AI-POWERED INSIGHTS
	// Add advanced proactive failure detection and predictive analytics
	if (shouldShow("enableAdvancedAIInsights")) {
		try {
			const advancedInsights = generateAdvancedAIInsights(tests, historyForComparison, currentStats);
			insights.push(...advancedInsights);
		} catch (error) {
			console.warn("⚠️ Advanced AI insights generation failed:", error.message);
			console.warn("⚠️ Error stack:", error.stack);
		}
	}

	// 8. Time-Based Failure Patterns (detect patterns by hour/day)
	if (shouldShow("enableTimeBasedPatterns") && tests && tests.length > 0) {
		const failedTests = tests.filter((test) => test.status !== "passed");
		const hourlyFailures = new Map();

		failedTests.forEach((test) => {
			if (test.start) {
				const hour = new Date(test.start * 1000).getHours();
				hourlyFailures.set(hour, (hourlyFailures.get(hour) || 0) + 1);
			}
		});

		// Find peak failure hours (>30% of total failures)
		const totalFailures = failedTests.length;
		const peakHours = Array.from(hourlyFailures.entries())
			.filter(([hour, count]) => count / totalFailures > 0.3)
			.sort((a, b) => b[1] - a[1]);

		if (peakHours.length > 0 && totalFailures >= 3) {
			const hourRanges = peakHours
				.map(([hour, count]) => {
					const percentage = ((count / totalFailures) * 100).toFixed(0);
					return `${hour}:00-${hour + 1}:00 (${percentage}%)`;
				})
				.join(", ");

			insights.push({
				type: "warning",
				icon: "⏰",
				title: "Time-Based Failure Pattern",
				message: `${peakHours.reduce((sum, [, count]) => sum + count, 0)} failures concentrated in specific hours: ${hourRanges} - Consider deployment timing`,
			});
		}
	}

	// 9. Recurring Test Instability (tests with consistent failures)
	if (shouldShow("enableRecurringInstability") && tests && tests.length > 0 && history.length >= 3) {
		const unstableTests = [];

		tests.forEach((test) => {
			const testName = test.name;
			const historicalRuns = [];

			// Get last 10 runs for this test
			history.slice(0, 10).forEach((run) => {
				const allHistoricalTests = [];
				if (run.stats?.moduleStats) {
					Object.values(run.stats.moduleStats).forEach((moduleStat) => {
						if (moduleStat.tests) {
							allHistoricalTests.push(...moduleStat.tests);
						}
					});
				}

				const historicalTest = allHistoricalTests.find((t) => t.name === testName);
				if (historicalTest) {
					historicalRuns.push(historicalTest.status);
				}
			});

			// Check failure rate (exclude skipped tests - only count actual failures)
			if (historicalRuns.length >= 5) {
				// Only count actual failures, exclude skipped tests
				const failures = historicalRuns.filter((status) => status === "failed").length;
				// Calculate failure rate based on non-skipped runs only
				const nonSkippedRuns = historicalRuns.filter((status) => status !== "skipped");
				const failureRate = nonSkippedRuns.length > 0 ? (failures / nonSkippedRuns.length) * 100 : 0;

				// High failure rate (>50%) = unstable test
				if (failureRate > 50) {
					unstableTests.push({
						name: testName,
						failureRate: failureRate.toFixed(0),
						runs: historicalRuns.length,
						failures: failures,
					});
				}
			}
		});

		if (unstableTests.length > 0) {
			const topUnstable = unstableTests.sort((a, b) => b.failureRate - a.failureRate).slice(0, 3);

			// Create HTML list for each unstable test (dropdown format)
			const testList = topUnstable
				.map((t) => {
					const escapedName = t.name.replace(/'/g, "\\'");
					return `<div style="margin: 6px 0; padding: 4px 0;"><a href="#" onclick="window.goToTestInAllTests('${escapedName}'); return false;" style="color: white; text-decoration: underline; font-weight: 700;">"${t.name}"</a> <span style="color: #fef3c7; font-weight: 500;">(${t.failureRate}% fail rate)</span></div>`;
				})
				.join("");

			insights.push({
				type: "critical",
				icon: "🔄",
				title: "Recurring Test Instability Detected",
				message: `${unstableTests.length} test(s) with >50% failure rate in last runs - High maintenance priority:<br><style>.unstable-summary{cursor:pointer;color:#fef3c7;font-weight:600;user-select:none;background:transparent;padding:6px 8px;border-radius:4px;transition:box-shadow 0.2s ease;list-style:none;display:block;}.unstable-summary:hover{background:transparent !important;box-shadow:0 2px 8px rgba(0,0,0,0.2);}.unstable-summary::-webkit-details-marker{display:none;}</style><details style="margin-top: 8px;"><summary class="unstable-summary">📋 Click to view ${unstableTests.length} unstable test(s)</summary><div style="margin-top: 8px; padding-left: 10px; border-left: 2px solid rgba(255,255,255,0.3);">${testList}</div></details>`,
				isHtml: true, // Flag to indicate this message contains HTML
			});
		}
	}

	// 9b. Recurring Skipped Tests Analysis (tests consistently being skipped)
	if (shouldShow("enableSkippedTestsAnalysis") && tests && tests.length > 0 && history.length >= 3) {
		const recurringSkippedTests = [];

		tests.forEach((test) => {
			const testName = test.name;
			const historicalRuns = [];

			// Get last 10 runs for this test
			history.slice(0, 10).forEach((run) => {
				const allHistoricalTests = [];
				if (run.stats?.moduleStats) {
					Object.values(run.stats.moduleStats).forEach((moduleStat) => {
						if (moduleStat.tests) {
							allHistoricalTests.push(...moduleStat.tests);
						}
					});
				}

				const historicalTest = allHistoricalTests.find((t) => t.name === testName);
				if (historicalTest) {
					historicalRuns.push(historicalTest.status);
				}
			});

			// Check skip rate (only if we have enough historical data)
			if (historicalRuns.length >= 5) {
				const skipped = historicalRuns.filter((status) => status === "skipped").length;
				const skipRate = (skipped / historicalRuns.length) * 100;

				// High skip rate (>50%) = recurring skipped test
				if (skipRate > 50) {
					recurringSkippedTests.push({
						name: testName,
						skipRate: skipRate.toFixed(0),
						runs: historicalRuns.length,
						skipped: skipped,
					});
				}
			}
		});

		if (recurringSkippedTests.length > 0) {
			const topSkipped = recurringSkippedTests.sort((a, b) => b.skipRate - a.skipRate).slice(0, 5);

			// Create HTML list for each recurring skipped test (dropdown format)
			const testList = topSkipped
				.map((t) => {
					const escapedName = t.name.replace(/'/g, "\\'");
					return `<div style="margin: 6px 0; padding: 4px 0;"><a href="#" onclick="window.goToTestInAllTests('${escapedName}'); return false;" style="color: white; text-decoration: underline; font-weight: 700;">"${t.name}"</a> <span style="color: #bfdbfe; font-weight: 500;">(${t.skipRate}% skip rate, ${t.skipped}/${t.runs} runs)</span></div>`;
				})
				.join("");

			insights.push({
				type: "info",
				icon: "⏭️",
				title: "Recurring Skipped Tests Detected",
				message: `${recurringSkippedTests.length} test(s) with >50% skip rate in last runs - Check test conditions or data dependencies:<br><style>.skipped-summary{cursor:pointer;color:#bfdbfe;font-weight:600;user-select:none;background:transparent;padding:6px 8px;border-radius:4px;transition:box-shadow 0.2s ease;list-style:none;display:block;}.skipped-summary:hover{background:transparent !important;box-shadow:0 2px 8px rgba(0,0,0,0.2);}.skipped-summary::-webkit-details-marker{display:none;}</style><details style="margin-top: 8px;"><summary class="skipped-summary">📋 Click to view ${recurringSkippedTests.length} recurring skipped test(s)</summary><div style="margin-top: 8px; padding-left: 10px; border-left: 2px solid rgba(255,255,255,0.3);">${testList}</div></details>`,
				isHtml: true, // Flag to indicate this message contains HTML
			});
		}
	}

	// 10. Performance Degradation Trends (execution time increase)
	if (shouldShow("enablePerformanceDegradation") && tests && tests.length > 0 && history.length >= 3) {
		const currentAvgDuration = tests.reduce((sum, t) => sum + (t.duration || 0), 0) / tests.length;

		// Get average duration from 3 runs ago (baseline)
		const baselineRun = history[Math.min(2, history.length - 1)];
		if (baselineRun?.stats?.summary?.duration && baselineRun.stats.summary.tests > 0) {
			const baselineAvgDuration = baselineRun.stats.summary.duration / baselineRun.stats.summary.tests;
			const degradation = ((currentAvgDuration - baselineAvgDuration) / baselineAvgDuration) * 100;

			// Alert if performance degraded by >30%
			if (degradation > 30) {
				const slowTests = tests
					.filter((t) => t.duration > currentAvgDuration * 1.5)
					.sort((a, b) => b.duration - a.duration)
					.slice(0, 10); // Show top 10 slow tests

				if (slowTests.length > 0) {
					// Create HTML list for each slow test (dropdown format)
					const testList = slowTests
						.map((t) => {
							const escapedName = t.name.replace(/'/g, "\\'");
							const testDuration = (t.duration / 1000).toFixed(1);
							const avgDurationSec = (currentAvgDuration / 1000).toFixed(1);
							const slowdown = ((t.duration / currentAvgDuration - 1) * 100).toFixed(0);
							return `<div style="margin: 6px 0; padding: 4px 0;"><a href="#" onclick="window.goToTestInAllTests('${escapedName}'); return false;" style="color: white; text-decoration: underline; font-weight: 700;">"${t.name}"</a> <span style="color: #fef3c7; font-weight: 500;">(${testDuration}s, +${slowdown}% vs avg ${avgDurationSec}s)</span></div>`;
						})
						.join("");

					insights.push({
						type: "warning",
						icon: "⚡",
						title: "Performance Degradation Trend",
						message: `Test execution ${degradation.toFixed(0)}% slower than 3 runs ago (${(currentAvgDuration / 1000).toFixed(1)}s vs ${(baselineAvgDuration / 1000).toFixed(1)}s avg) - ${slowTests.length} slow test(s) detected:<br><style>.slow-summary{cursor:pointer;color:#fef3c7;font-weight:600;user-select:none;background:transparent;padding:6px 8px;border-radius:4px;transition:box-shadow 0.2s ease;list-style:none;display:block;}.slow-summary:hover{background:transparent !important;box-shadow:0 2px 8px rgba(0,0,0,0.2);}.slow-summary::-webkit-details-marker{display:none;}</style><details style="margin-top: 8px;"><summary class="slow-summary">📋 Click to view ${slowTests.length} slow test(s)</summary><div style="margin-top: 8px; padding-left: 10px; border-left: 2px solid rgba(255,255,255,0.3);">${testList}</div></details>`,
						isHtml: true, // Flag to indicate this message contains HTML
					});
				}
			} else if (degradation < -20) {
				// Performance improvement
				insights.push({
					type: "success",
					icon: "⚡",
					title: "Performance Improvement",
					message: `Test execution ${Math.abs(degradation).toFixed(0)}% faster than 3 runs ago - Optimization working!`,
				});
			}
		}
	}

	// 11. Browser-Specific Patterns (cross-browser compatibility)
	if (shouldShow("enableBrowserSpecificPatterns") && tests && tests.length > 0 && currentStats.browserStats) {
		const browsers = Object.entries(currentStats.browserStats);

		if (browsers.length > 1) {
			const browserPerformance = browsers
				.map(([browser, stats]) => {
					const passRate = stats.total > 0 ? (stats.passed / stats.total) * 100 : 0;
					return { browser, passRate: passRate.toFixed(1), total: stats.total, failed: stats.failed };
				})
				.sort((a, b) => a.passRate - b.passRate);

			const worst = browserPerformance[0];
			const best = browserPerformance[browserPerformance.length - 1];
			const gap = parseFloat(best.passRate) - parseFloat(worst.passRate);

			// Alert if gap is >15%
			if (gap > 15 && worst.total > 0) {
				insights.push({
					type: "warning",
					icon: "🌐",
					title: "Browser-Specific Issues",
					message: `Cross-browser gap: ${gap.toFixed(1)}% | ${best.browser}: ${best.passRate}% vs ${worst.browser}: ${worst.passRate}% | ${worst.failed} failure(s) in ${worst.browser} - Focus testing needed`,
				});
			} else if (
				browsers.every(([, stats]) => {
					const passRate = stats.total > 0 ? (stats.passed / stats.total) * 100 : 0;
					return passRate >= 90;
				})
			) {
				insights.push({
					type: "success",
					icon: "🌐",
					title: "Cross-Browser Compatibility",
					message: `Excellent cross-browser support | All browsers >90% pass rate | ${browsers.length} browser(s) tested`,
				});
			}
		}
	}

	// 12. Locator-based Failure Analysis (same day, same locator, 3+ failures)
	if (shouldShow("enableLocatorBasedAnalysis") && tests && tests.length > 0) {
		const failedTests = tests.filter((test) => test.status !== "passed");
		const locatorFailures = new Map();

		failedTests.forEach((test) => {
			// Extract error message
			let errorMessage = "";
			if (test.message) {
				errorMessage = test.message;
			} else if (test.trace) {
				errorMessage = test.trace;
			} else if (test.error) {
				errorMessage = typeof test.error === "string" ? test.error : test.error.message || "";
			}

			// Extract locators from error message
			const locatorPatterns = [
				/locator\(['"](.+?)['"]\)/gi,
				/getByRole\(['"](.+?)['"]/gi,
				/getByText\(['"](.+?)['"]/gi,
				/getByTestId\(['"](.+?)['"]/gi,
				/getByPlaceholder\(['"](.+?)['"]/gi,
				/getByLabel\(['"](.+?)['"]/gi,
				/getByAltText\(['"](.+?)['"]/gi,
				/getByTitle\(['"](.+?)['"]/gi,
				/page\.click\(['"](.+?)['"]/gi,
				/page\.fill\(['"](.+?)['"]/gi,
				/page\.type\(['"](.+?)['"]/gi,
				/page\.waitForSelector\(['"](.+?)['"]/gi,
				/xpath=\((.+?)\)/gi,
				/xpath=['"](.+?)['"]/gi,
			];

			locatorPatterns.forEach((pattern) => {
				let match;
				while ((match = pattern.exec(errorMessage)) !== null) {
					const locator = match[1];
					if (locator && locator.length > 0) {
						// Remove duplicates for same test
						if (!locatorFailures.has(locator)) {
							locatorFailures.set(locator, []);
						}
						if (!locatorFailures.get(locator).includes(test.name)) {
							locatorFailures.get(locator).push(test.name);
						}
					}
				}
			});
		});

		// Find locators with 3+ failures
		const problematicLocators = Array.from(locatorFailures.entries())
			.filter(([locator, testNames]) => testNames.length >= 3)
			.sort((a, b) => b[1].length - a[1].length);

		if (problematicLocators.length > 0) {
			// Group all locator failures into a single insight with collapsible structure
			const totalAffectedTests = new Set();
			problematicLocators.forEach(([locator, testNames]) => {
				testNames.forEach((testName) => totalAffectedTests.add(testName));
			});

			// Create HTML structure for each locator with its tests
			const locatorList = problematicLocators
				.map(([locator, testNames]) => {
					const escapedLocator = locator.replace(/'/g, "\\'").replace(/"/g, "&quot;");
					const truncatedLocator = locator.length > 80 ? locator.substring(0, 80) + "..." : locator;

					// Create test links for this locator
					const testList = testNames
						.map((testName) => {
							const escapedName = testName.replace(/'/g, "\\'");
							return `<div style="margin: 6px 0; padding: 4px 0;"><a href="#" onclick="window.goToTestInAllTests('${escapedName}'); return false;" style="color: white; text-decoration: underline; font-weight: 700;">"${testName}"</a></div>`;
						})
						.join("");

					return `
						<details style="margin-top: 8px; margin-bottom: 12px;">
							<summary class="locator-item-summary" style="cursor: pointer; color: #fca5a5; font-weight: 600; user-select: none; background: transparent; padding: 6px 8px; border-radius: 4px; transition: box-shadow 0.2s ease; list-style: none; display: block;">
								<span style="display: inline;">🎯 Locator: "${truncatedLocator}"</span> <span style="color: #fee2e2; font-weight: 500; display: inline; margin-left: 8px;">(${testNames.length} test(s) affected)</span>
							</summary>
							<div style="margin-top: 8px; padding-left: 10px; border-left: 2px solid rgba(255,255,255,0.3);">
								${testList}
							</div>
						</details>
					`;
				})
				.join("");

			insights.push({
				type: "critical",
				icon: "🎯",
				title: "Locator Failure Pattern Detected",
				message: `${problematicLocators.length} problematic locator(s) detected affecting ${totalAffectedTests.size} test(s):<br><style>.locator-summary{cursor:pointer;color:#fca5a5;font-weight:600;user-select:none;background:transparent;padding:6px 8px;border-radius:4px;transition:box-shadow 0.2s ease;list-style:none;display:block;}.locator-summary:hover{background:transparent !important;box-shadow:0 2px 8px rgba(0,0,0,0.2);}.locator-summary::-webkit-details-marker{display:none;}.locator-item-summary{cursor:pointer;color:#fca5a5;font-weight:600;user-select:none;background:transparent;padding:6px 8px;border-radius:4px;transition:box-shadow 0.2s ease;list-style:none;display:block;}.locator-item-summary:hover{background:transparent !important;box-shadow:0 2px 8px rgba(0,0,0,0.2);}.locator-item-summary::-webkit-details-marker{display:none;}</style><details style="margin-top: 8px;"><summary class="locator-summary">📋 Click to view ${problematicLocators.length} problematic locator(s)</summary><div style="margin-top: 8px; padding-left: 10px; border-left: 2px solid rgba(255,255,255,0.3);">${locatorList}</div></details>`,
				isHtml: true, // Flag to indicate this message contains HTML
			});
		}
	}

	// 10. Hub-specific analysis (when multiple hubs present)
	if (tests && tests.length > 0) {
		const hubGroups = {};
		tests.forEach((t) => {
			const h = t.hub || "other";
			if (!hubGroups[h]) hubGroups[h] = [];
			hubGroups[h].push(t);
		});
		const hubNames = Object.keys(hubGroups).sort();
		if (hubNames.length > 1) {
			const hubStats = hubNames.map((hub) => {
				const list = hubGroups[hub];
				const total = list.length;
				const passed = list.filter((t) => t.status === "passed").length;
				const failed = list.filter((t) => t.status === "failed").length;
				const passRate = total > 0 ? parseFloat((((passed / total) * 100).toFixed(1))) : 0;
				return { hub, total, passed, failed, passRate };
			});

			// Hub performance breakdown
			const breakdown = hubStats
				.map((s) => {
					const label = s.hub.charAt(0).toUpperCase() + s.hub.slice(1);
					return `${label}: ${s.passed}/${s.total} (${s.passRate}%)`;
				})
				.join(" | ");
			insights.push({
				type: "success",
				icon: "🔀",
				title: "Hub Performance Breakdown",
				message: `Multi-hub run detected. ${breakdown}`,
			});

			// Best performing hub
			const sortedByRate = [...hubStats].sort((a, b) => b.passRate - a.passRate);
			const best = sortedByRate[0];
			const worst = sortedByRate[sortedByRate.length - 1];
			if (best) {
				insights.push({
					type: best.passRate >= 90 ? "success" : best.passRate >= 70 ? "warning" : "critical",
					icon: "🏆",
					title: "Best Performing Hub",
					message: `${best.hub.charAt(0).toUpperCase() + best.hub.slice(1)}: ${best.passed}/${best.total} passed (${best.passRate}%) — highest pass rate in this run`,
				});
			}
			if (worst && worst.hub !== best?.hub && worst.failed > 0) {
				insights.push({
					type: worst.passRate >= 90 ? "success" : worst.passRate >= 70 ? "warning" : "critical",
					icon: "⚠️",
					title: "Hub Needing Attention",
					message: `${worst.hub.charAt(0).toUpperCase() + worst.hub.slice(1)}: ${worst.passed}/${worst.total} passed (${worst.passRate}%) — ${worst.failed} failed test(s). Consider prioritizing fixes here.`,
				});
			}
		}
	}

	console.log(
		`📊 Generated ${insights.length} AI insights (historyForComparison: ${historyForComparison.length} runs)`
	);
	return insights;
}

// Calculate statistics
function calculateStats(results) {
	const summary = results.summary || {};
	const tests = results.tests || [];

	// Group tests by module, suite, tag, browser
	const moduleStats = {};
	const suiteStats = {};
	const tagStats = {};
	const browserStats = {};

	let totalRetries = 0;

	// Calculate wall-clock time from summary start/stop (handles parallel execution correctly)
	// For parallel tests, summing individual durations is incorrect - use actual elapsed time
	let totalDuration = 0;
	if (summary.start && summary.stop) {
		totalDuration = summary.stop - summary.start;
	} else {
		// Fallback: sum individual test durations (less accurate for parallel tests)
		totalDuration = tests.reduce((sum, test) => sum + (test.duration || 0), 0);
	}

	tests.forEach((test) => {
		// Normalize file path to relative
		test.filePath = normalizeFilePath(test.filePath || test.file || "");
		test.hub = getHubFromSpecFile(path.join(process.cwd(), test.filePath));

		const module = extractModule(test.filePath);
		const suite = extractSuite(test.suite);
		const tags = extractTags(test.suite);
		const browser = test.suite?.split(" > ")[0] || "unknown";

		// Module stats
		if (!moduleStats[module]) {
			moduleStats[module] = { total: 0, passed: 0, failed: 0, skipped: 0, tests: [] };
		}
		moduleStats[module].total++;
		if (test.status === "passed") {
			moduleStats[module].passed++;
		} else if (test.status === "skipped") {
			moduleStats[module].skipped++;
		} else {
			moduleStats[module].failed++;
		}
		moduleStats[module].tests.push(test);

		// Suite stats
		if (!suiteStats[suite]) {
			suiteStats[suite] = { total: 0, passed: 0, failed: 0, skipped: 0, tests: [], module };
		}
		suiteStats[suite].total++;
		if (test.status === "passed") {
			suiteStats[suite].passed++;
		} else if (test.status === "skipped") {
			suiteStats[suite].skipped++;
		} else {
			suiteStats[suite].failed++;
		}
		suiteStats[suite].tests.push(test);

		// Tag stats
		tags.forEach((tag) => {
			if (!tagStats[tag]) {
				tagStats[tag] = { total: 0, passed: 0, failed: 0, skipped: 0 };
			}
			tagStats[tag].total++;
			// Determine final status: if test has results array, check last result
			// Otherwise use test.status directly
			let finalStatus = test.status;
			if (test.results && Array.isArray(test.results) && test.results.length > 0) {
				// Last result is the final outcome
				const lastResult = test.results[test.results.length - 1];
				finalStatus = lastResult.status || test.status;
			}
			// If test passed (even after retry), count as passed
			if (finalStatus === "passed") {
				tagStats[tag].passed++;
			} else if (finalStatus === "skipped") {
				tagStats[tag].skipped++;
			} else {
				tagStats[tag].failed++;
			}
		});

		// Browser stats
		if (!browserStats[browser]) {
			browserStats[browser] = { total: 0, passed: 0, failed: 0, skipped: 0 };
		}
		browserStats[browser].total++;
		if (test.status === "passed") {
			browserStats[browser].passed++;
		} else if (test.status === "skipped") {
			browserStats[browser].skipped++;
		} else {
			browserStats[browser].failed++;
		}

		// Count retries
		if (test.retries) {
			totalRetries += test.retries;
		}
	});

	// Calculate wall-clock duration for each module (earliest start to latest stop)
	Object.keys(moduleStats).forEach((module) => {
		const tests = moduleStats[module].tests;
		const starts = tests.map((t) => t.start).filter((s) => s);
		const stops = tests.map((t) => t.stop).filter((s) => s);

		if (starts.length > 0 && stops.length > 0) {
			const earliestStart = Math.min(...starts);
			const latestStop = Math.max(...stops);
			moduleStats[module].duration = (latestStop - earliestStart) * 1000; // Convert to ms
		} else {
			// Fallback: sum durations (less accurate for parallel tests)
			moduleStats[module].duration = tests.reduce((sum, t) => sum + (t.duration || 0), 0);
		}
	});

	// Calculate wall-clock duration for each suite (earliest start to latest stop)
	Object.keys(suiteStats).forEach((suite) => {
		const tests = suiteStats[suite].tests;
		const starts = tests.map((t) => t.start).filter((s) => s);
		const stops = tests.map((t) => t.stop).filter((s) => s);

		if (starts.length > 0 && stops.length > 0) {
			const earliestStart = Math.min(...starts);
			const latestStop = Math.max(...stops);
			suiteStats[suite].duration = (latestStop - earliestStart) * 1000; // Convert to ms
		} else {
			// Fallback: sum durations (less accurate for parallel tests)
			suiteStats[suite].duration = tests.reduce((sum, t) => sum + (t.duration || 0), 0);
		}
	});

	// Add total duration to summary
	summary.duration = totalDuration;

	return {
		summary,
		moduleStats,
		suiteStats,
		tagStats,
		browserStats,
		tests,
		totalRetries,
	};
}

// Calculate test analytics from history
function calculateTestAnalytics(tests, history) {
	const analytics = [];

	tests.forEach((test) => {
		const testName = test.name;

		// Get historical data for this test
		const historicalRuns = [];
		history.forEach((run) => {
			// Get all tests from moduleStats
			const allHistoricalTests = [];
			if (run.stats?.moduleStats) {
				Object.values(run.stats.moduleStats).forEach((moduleStat) => {
					if (moduleStat.tests) {
						allHistoricalTests.push(...moduleStat.tests);
					}
				});
			}

			const historicalTest = allHistoricalTests.find((t) => t.name === testName);
			if (historicalTest) {
				historicalRuns.push({
					timestamp: run.timestamp,
					status: historicalTest.status,
					duration: historicalTest.duration || 0,
				});
			}
		});

		// Sort by timestamp (newest first)
		historicalRuns.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

		// Calculate metrics
		const lastRun = historicalRuns[0] || { status: test.status, duration: test.duration };
		const totalDuration = historicalRuns.reduce((sum, run) => sum + run.duration, 0);
		const avgDuration = historicalRuns.length > 0 ? totalDuration / historicalRuns.length : test.duration || 0;

		// Determine test stability
		let stability = "stable";
		let stabilityNote = "";

		// Check if broken (last 3 consecutive runs failed - NOT skipped)
		if (historicalRuns.length >= 3) {
			const last3 = historicalRuns.slice(0, 3);
			if (last3.every((run) => run.status === "failed")) {
				stability = "broken";
				stabilityNote = "Failed last 3 runs";
			}
		}

		// Check if flaky (passed/failed alternating in last 5 runs - ignore skipped)
		if (stability === "stable" && historicalRuns.length >= 5) {
			const last5 = historicalRuns.slice(0, 5).filter((run) => run.status !== "skipped");
			if (last5.length >= 5) {
				const statusChanges = last5.filter((run, idx) => idx > 0 && run.status !== last5[idx - 1].status).length;
				if (statusChanges >= 2) {
					stability = "flaky";
					stabilityNote = `${statusChanges} status changes in 5 runs`;
				}
			}
		}

		// Check if recovered (previous run failed, last run passed - ignore skipped)
		if (stability === "stable" && historicalRuns.length >= 2) {
			if (historicalRuns[0].status === "passed" && historicalRuns[1].status === "failed") {
				stability = "recovered";
				stabilityNote = "Previous: Failed → Last: Passed";
			}
		}

		// Check if regressed (previous run passed, last run failed - ignore skipped)
		if (stability === "stable" && historicalRuns.length >= 2) {
			if (historicalRuns[0].status === "failed" && historicalRuns[1].status === "passed") {
				stability = "regressed";
				stabilityNote = "Previous: Passed → Last: Failed";
			}
		}

		analytics.push({
			name: testName,
			filePath: test.filePath, // Already normalized in calculateStats
			suite: test.suite,
			lastStatus: lastRun.status,
			lastDuration: lastRun.duration,
			avgDuration,
			minDuration: historicalRuns.length > 0 ? Math.min(...historicalRuns.map((r) => r.duration)) : lastRun.duration,
			maxDuration: historicalRuns.length > 0 ? Math.max(...historicalRuns.map((r) => r.duration)) : lastRun.duration,
			totalRuns: historicalRuns.length,
			stability,
			stabilityNote,
		});
	});

	return analytics;
}

// Group tests by module
function groupTestsByModule(tests) {
	const grouped = {};
	tests.forEach((test) => {
		const module = extractModule(test.filePath);
		if (!grouped[module]) {
			grouped[module] = [];
		}
		grouped[module].push(test);
	});
	return grouped;
}

// Generate HTML report
function generateHtmlReport(stats, history, timestamp, apiLogs = [], securityLogs = [], customTestData = {}) {
	const { summary, moduleStats, suiteStats, tagStats, browserStats, tests } = stats;
	const groupedTests = groupTestsByModule(tests);

	// Get parallel workers count from results (if available)
	// Try multiple paths: CTRF format, Playwright format, or calculate from concurrent tests
	let workersCount = null;
	try {
		const results = readTestResults();
		workersCount = results?.results?.config?.workers || results?.config?.workers || null;

		// If not in config, estimate from concurrent test starts
		if (!workersCount && tests.length > 0) {
			// Group tests by start time (within 1 second window = likely parallel)
			const startTimes = tests
				.map((t) => t.start)
				.filter((s) => s)
				.sort((a, b) => a - b);
			if (startTimes.length > 0) {
				const timeWindows = new Map();
				startTimes.forEach((start) => {
					const window = Math.floor(start / 1000); // 1 second windows
					timeWindows.set(window, (timeWindows.get(window) || 0) + 1);
				});
				// Max concurrent tests in any 1-second window
				const maxConcurrent = Math.max(...Array.from(timeWindows.values()));
				if (maxConcurrent > 1) {
					workersCount = maxConcurrent;
				}
			}
		}
	} catch (error) {
		// Ignore errors, workersCount stays null
	}

	// Calculate pass rate
	const passRate = summary.tests > 0 ? ((summary.passed / summary.tests) * 100).toFixed(1) : 0;

	// Function to generate gradient color based on pass rate
	function getPassRateGradient(rate) {
		const percentage = parseFloat(rate);
		// Red at 0%, Yellow at 50%, Green at 100%
		// Using HSL color space for smooth transition
		// Red: hsl(0, 70%, 50%) → Yellow: hsl(60, 70%, 50%) → Green: hsl(120, 70%, 45%)

		let startHue, endHue;
		if (percentage <= 50) {
			// 0-50%: Red to Yellow (gradient goes from red to current color)
			startHue = 0;
			endHue = 60 * (percentage / 50);
		} else {
			// 50-100%: Yellow to Green (gradient goes from red to current color)
			startHue = 0;
			endHue = 60 + 60 * ((percentage - 50) / 50);
		}

		// Gradient always starts from red (left) and goes to current color (right)
		return `linear-gradient(90deg, hsl(0, 70%, 50%) 0%, hsl(${endHue}, 70%, ${endHue > 90 ? 45 : 50}%) 100%)`;
	}

	// Calculate test analytics
	const testAnalytics = calculateTestAnalytics(tests, history);

	// Use wall-clock duration from summary (already calculated correctly in calculateStats)
	const totalDuration = summary.duration || 0;
	const avgDuration = tests.length > 0 ? totalDuration / tests.length : 0;

	// Calculate total retries
	const totalRetries = tests.reduce((sum, test) => sum + (test.retries || 0), 0);

	// Generate AI Insights
	// NOTE: history here is historyWithCurrent (includes current run), so we need to tell generateAIInsights to exclude it
	const aiInsights = generateAIInsights(stats, history, tests, true, securityLogs);

	// Get branding colors from config
	const primaryColor = CONFIG.branding?.primaryColor || "#667eea";
	const secondaryColor = CONFIG.branding?.secondaryColor || "#f59e0b";
	// Create darker shade for gradient end
	const primaryColorDark = darkenColor(primaryColor, 15);
	const secondaryColorDark = darkenColor(secondaryColor, 15);

	// Get display settings from config
	const dateFormat = CONFIG.display?.dateFormat || "locale";
	const showTimestamps = CONFIG.display?.showTimestamps !== false; // Default true
	const defaultTab = CONFIG.display?.defaultTab || "overview";

	// Get features settings from config
	const enableCharts = CONFIG.features?.enableCharts !== false; // Default true
	const enableExport = CONFIG.features?.enableExport !== false; // Default true
	const enableFilters = CONFIG.features?.enableFilters !== false; // Default true

	// Format date based on config
	function formatDateByConfig(dateObj, includeTime = false) {
		if (!dateObj) return "";
		const date = new Date(dateObj);
		const timezone = CONFIG.general?.timezone || "UTC";

		let options = { timeZone: timezone };

		if (includeTime && showTimestamps) {
			options = {
				...options,
				year: "numeric",
				month: "2-digit",
				day: "2-digit",
				hour: "2-digit",
				minute: "2-digit",
				second: "2-digit",
			};
		} else {
			switch (dateFormat) {
				case "iso":
					options = { ...options, year: "numeric", month: "2-digit", day: "2-digit" };
					return date.toLocaleDateString("en-CA", options); // ISO format: YYYY-MM-DD
				case "us":
					options = { ...options, year: "numeric", month: "2-digit", day: "2-digit" };
					return date.toLocaleDateString("en-US", options); // US format: MM/DD/YYYY
				case "eu":
					options = { ...options, year: "numeric", month: "2-digit", day: "2-digit" };
					return date.toLocaleDateString("en-GB", options); // EU format: DD/MM/YYYY
				default: // locale
					options = { ...options, month: "short", day: "numeric" };
					return date.toLocaleDateString("en-US", options); // Locale format: Nov 11
			}
		}

		return date.toLocaleString("en-US", options);
	}

	const html = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${CONFIG.general.reportTitle} - UI Tests</title>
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
        .stat-card.info .value { color: #3b82f6; }
        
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
        
        .badge {
            display: inline-block;
            padding: 4px 8px;
            border-radius: 4px;
            font-size: 12px;
            font-weight: 600;
            margin-left: 10px;
        }
        .badge.success { background: #dcfce7; color: #16a34a; }
        .badge.error { background: #fee2e2; color: #dc2626; }
        .badge.warning { background: #fef3c7; color: ${secondaryColorDark}; }
        .badge.info { background: #dbeafe; color: #1e40af; }
        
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
            display: flex;
            align-items: center;
        }
        .sidebar-header h3 {
			font-size: 11px;
            font-weight: 700;
			color: #94a3b8;
            margin: 0;
            text-transform: uppercase;
            letter-spacing: 0.8px;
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
		.tab-button span:not(.tab-icon):not(.badge) {
			font-size: 13px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
		.sidebar-nav .badge {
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
		.tab-button.active .badge {
			background: rgba(79, 70, 229, 0.16);
			color: #4f46e5;
		}
        .content-area {
            flex: 1;
            overflow-y: auto;
            background: #f5f5f5;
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
        
        /* Tables */
        .data-table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 15px;
            background: white;
        }
        .data-table tr[onclick]:hover {
            background: #f0f9ff !important;
        }
        .data-table th {
            background: #f9fafb;
            padding: 12px;
            text-align: left;
            font-size: 13px;
            font-weight: 600;
            color: #374151;
            border-bottom: 2px solid #e5e7eb;
        }
        .data-table td {
            padding: 12px;
            border-bottom: 1px solid #e5e7eb;
            font-size: 13px;
            color: #6b7280;
        }
        .data-table tbody tr:hover {
            background: #f9fafb;
        }
        
        .test-row-expandable {
            cursor: pointer;
        }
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
        .expanded-row {
            background: #fef2f2 !important;
        }
        
        /* Details/Summary styling for suite grouping */
        details summary::-webkit-details-marker {
            display: none;
        }
        details[open] summary > span:first-child {
            transform: rotate(90deg);
            display: inline-block;
            transition: transform 0.2s;
        }
        details summary:hover {
            background: #f3f4f6 !important;
        }
        
        /* Module cards */
        .module-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
            gap: 15px;
            margin-top: 15px;
        }
        .module-card {
            background: white;
            border: 1px solid #e5e7eb;
            border-radius: 8px;
            padding: 20px;
            transition: all 0.2s;
        }
        .module-card:hover {
            box-shadow: 0 4px 6px rgba(0,0,0,0.1);
            transform: translateY(-2px);
        }
        .module-card h3 {
            font-size: 16px;
            color: #374151;
            margin-bottom: 10px;
        }
        .module-stats {
            display: flex;
            gap: 15px;
            margin-top: 10px;
        }
        .module-stat {
            flex: 1;
            text-align: center;
        }
        .module-stat-value {
            font-size: 24px;
            font-weight: bold;
        }
        .module-stat-label {
            font-size: 11px;
            color: #6b7280;
            margin-top: 5px;
        }
        
        .empty-state {
            text-align: center;
            padding: 40px;
            color: #9ca3af;
        }
        
        .progress-bar {
            width: 100%;
            height: 8px;
            background: #e5e7eb;
            border-radius: 4px;
            overflow: hidden;
            margin: 10px 0;
        }
        .progress-fill {
            height: 100%;
            transition: width 0.3s ease;
        }
        
        /* Filter */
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
        
        .status-badge {
            padding: 4px 12px;
            border-radius: 12px;
            font-size: 11px;
            font-weight: 600;
        }
        
        .tag-badge {
            display: inline-block;
            padding: 2px 8px;
            border-radius: 3px;
            font-size: 11px;
            background: #e0e7ff;
            color: #4338ca;
            margin-right: 4px;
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

                    <button class="tab-button ${defaultTab === "overview" ? "active" : ""}" data-tab="overview">
                        <span class="tab-icon">📊</span>
                        <span>Overview</span>
                    </button>
                    <button class="tab-button" data-tab="insights">
                        <span class="tab-icon">🤖</span>
                        <span>Analysis</span>
                        <span class="badge info" style="margin-left: auto;">${aiInsights.length}</span>
                    </button>
                    <button class="tab-button ${defaultTab === "tests" ? "active" : ""}" data-tab="tests">
                        <span class="tab-icon">🧪</span>
                        <span>All Tests</span>
                        <span class="badge success" style="margin-left: auto;">${summary.tests || 0}</span>
                    </button>
                    ${
											summary.failed > 0
												? `<button class="tab-button ${defaultTab === "failed" ? "active" : ""}" data-tab="failed">
                        <span class="tab-icon">❌</span>
                        <span>Failed Tests</span>
                        <span class="badge error" style="margin-left: auto;">${summary.failed}</span>
                    </button>`
												: ""
										}
                    ${
											summary.skipped > 0
												? `<button class="tab-button" data-tab="skipped">
                        <span class="tab-icon">⏭️</span>
                        <span>Skipped</span>
                        <span class="badge info" style="margin-left: auto; background: #3b82f6;">${summary.skipped}</span>
                    </button>`
												: ""
										}
                    <button class="tab-button" data-tab="tags">
                        <span class="tab-icon">🏷️</span>
                        <span>Tags</span>
                        <span class="badge info" style="margin-left: auto;">${Object.keys(tagStats).length}</span>
                    </button>
                      <button class="tab-button ${defaultTab === "analytics" ? "active" : ""}" data-tab="analytics">
                        <span class="tab-icon">📊</span>
                        <span>Analytics</span>
                        <span class="badge info" style="margin-left: auto;">${testAnalytics.length}</span>
                    </button>
                      ${
												history.length > 0
													? `<button class="tab-button" data-tab="history">
                        <span class="tab-icon">📚</span>
                        <span>History</span>
                        <span class="badge info" style="margin-left: auto;">${history.length}</span>
                    </button>`
													: ""
											}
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
            <div id="overviewTab" class="tab-content ${defaultTab === "overview" ? "active" : ""}">
                <h2 style="margin-top: 0;">📊 Test Execution Overview</h2>
                <p style="color: #666; font-size: 13px; margin-bottom: 15px;">Summary of the current test run</p>
                
                ${
									aiInsights.length > 0
										? `
                <!-- Quick Health Status (Overview only) -->
                <div style="background: linear-gradient(135deg, ${primaryColor} 0%, ${primaryColorDark} 100%); padding: 12px 15px; border-radius: 8px; margin-bottom: 15px; box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);">
                    <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
                        <div style="display: flex; align-items: center;">
                            <span style="font-size: 18px; margin-right: 8px;">🤖</span>
                            <h3 style="color: white; margin: 0; font-size: 15px; font-weight: 600;">Test Health Status</h3>
                        </div>
                        <button onclick="window.switchTab('insights', document.querySelector('.tab-button[data-tab=\\'insights\\']'))" style="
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
													// Show only the first insight (Overall Test Health) in Overview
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
                
                <div class="stats-grid" style="margin-bottom: 20px;">
                    <div class="stat-card">
                        <h3>Total Tests</h3>
                        <div class="value">${summary.tests || 0}</div>
                    </div>
                    <div class="stat-card success">
                        <h3>✅ Passed</h3>
                        <div class="value">${summary.passed || 0}</div>
                    </div>
                    <div class="stat-card error">
                        <h3>❌ Failed</h3>
                        <div class="value">${summary.failed || 0}</div>
                    </div>
                    <div class="stat-card warning">
                        <h3>⏭️ Skipped</h3>
                        <div class="value">${summary.skipped || 0}</div>
                    </div>
                    <div class="stat-card" style="border-left: 3px solid #8b5cf6;">
                        <h3>🔄 Retries</h3>
                        <div class="value" style="color: #8b5cf6;">${totalRetries}</div>
                    </div>
                    <div class="stat-card info">
                        <h3>Pass Rate</h3>
                        <div class="value">${passRate}%</div>
                    </div>
                    <div class="stat-card">
                        <h3>Total Duration</h3>
                        <div class="value">${formatDuration(totalDuration)}</div>
                    </div>
                </div>
                
                <div style="background: white; border: 1px solid #e5e7eb; padding: 20px; border-radius: 8px; margin-bottom: 20px;">
                    <h3 style="font-size: 16px; margin-bottom: 10px;">Pass Rate</h3>
                    <div class="progress-bar">
                        <div class="progress-fill" style="width: ${passRate}%; background: ${getPassRateGradient(passRate)};"></div>
                    </div>
                    <div style="display: flex; justify-content: space-between; margin-top: 10px; font-size: 13px; color: #6b7280;">
                        <span>✅ ${summary.passed || 0} passed</span>
                        <span>❌ ${summary.failed || 0} failed</span>
                        <span>⏭️ ${summary.skipped || 0} skipped</span>
                    </div>
                </div>
                
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 15px;">
                    <div style="background: white; border: 1px solid #e5e7eb; padding: 20px; border-radius: 8px;">
                        <div style="font-size: 13px; color: #6b7280; margin-bottom: 8px;">Average Test Duration</div>
                        <div style="font-size: 28px; font-weight: bold; color: #374151;">${formatDuration(avgDuration)}</div>
                    </div>
                    
                    <div style="background: white; border: 1px solid #e5e7eb; padding: 20px; border-radius: 8px;">
                        <div style="font-size: 13px; color: #6b7280; margin-bottom: 8px;">Modules Tested</div>
                        <div style="font-size: 28px; font-weight: bold; color: #374151;">${Object.keys(moduleStats).length}</div>
                    </div>
                    
                    <div style="background: white; border: 1px solid #e5e7eb; padding: 20px; border-radius: 8px;">
                        <div style="font-size: 13px; color: #6b7280; margin-bottom: 8px;">Browsers${workersCount ? ` (${workersCount} parallel)` : ""}</div>
                        <div style="font-size: 28px; font-weight: bold; color: #374151;">${Object.keys(browserStats).length}</div>
                    </div>
                </div>
                
                <!-- Test Results by Module -->
                <div style="margin-top: 30px;">
                    <h3 style="font-size: 18px; margin-bottom: 10px;">📦 Test Results by Module</h3>
                    <p style="color: #666; font-size: 13px; margin-bottom: 15px;">Tests grouped by feature modules</p>
                    
                    <div class="module-grid">
                        ${Object.entries(moduleStats)
													.sort((a, b) => b[1].total - a[1].total)
													.map(([module, stats]) => {
														const modulePassRate =
															stats.total > 0 ? ((stats.passed / stats.total) * 100).toFixed(1) : 0;
														return `
                            <div class="module-card">
                                <h3>${module}</h3>
                                <div class="progress-bar" style="margin: 10px 0;">
                                    <div class="progress-fill" style="width: ${modulePassRate}%; background: ${getPassRateGradient(modulePassRate)};"></div>
                                </div>
                                <div class="module-stats">
                                    <div class="module-stat">
                                        <div class="module-stat-value">${stats.total}</div>
                                        <div class="module-stat-label">Total</div>
                                    </div>
                                    <div class="module-stat">
                                        <div class="module-stat-value" style="color: #10b981;">${stats.passed}</div>
                                        <div class="module-stat-label">Passed</div>
                                    </div>
                                    <div class="module-stat">
                                        <div class="module-stat-value" style="color: #ef4444;">${stats.failed}</div>
                                        <div class="module-stat-label">Failed</div>
                                    </div>
                                    <div class="module-stat">
                                        <div class="module-stat-value" style="color: #6b7280; font-size: 16px;">${formatDuration(stats.duration)}</div>
                                        <div class="module-stat-label">Duration</div>
                                    </div>
                                </div>
                            </div>
                        `;
													})
													.join("")}
                    </div>
                </div>
            </div>
            
            <!-- All Tests Tab -->
            <div id="testsTab" class="tab-content ${defaultTab === "tests" ? "active" : ""}">
                <h2 style="margin: 0 0 15px 0;">🧪 All Test Results</h2>
                <p style="color: #666; font-size: 12px; margin-bottom: 15px;">Tests grouped by suite - Click to expand</p>
                
                ${
									enableFilters || enableExport
										? `
                <div class="filter-container" style="display: ${enableFilters ? "flex" : "none"}; gap: 10px; align-items: center; flex-wrap: wrap;">
                    ${
											enableFilters
												? `
                    <input type="text" id="testsFilter" class="filter-input" placeholder="🔍 Filter by suite, test name..." style="flex: 1; min-width: 250px;">
                    <select id="testsStatusFilter" onchange="filterTestsByStatus(this.value)" style="padding: 8px 12px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 12px; cursor: pointer; background: white;">
                        <option value="all">All Status</option>
                        <option value="passed">✅ Passed</option>
                        <option value="failed">❌ Failed</option>
                        <option value="skipped">⏭️ Skipped</option>
                        <option value="flaky">🔄 Flaky</option>
                    </select>
                    <button onclick="window.clearTestsFilter()" class="clear-filter-btn">Clear</button>
                    `
												: ""
										}
                    ${
											enableExport
												? `
                    <select id="exportTestsDropdown" onchange="window.exportTests(this.value); this.value='';" style="padding: 8px 12px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 12px; cursor: pointer; background: white;">
                        <option value="">📥 Export</option>
                        <option value="csv">CSV</option>
                        <option value="excel">Excel</option>
                    </select>
                    `
												: ""
										}
                </div>
                `
										: ""
								}
                
                ${(() => {
									const entries = Object.entries(suiteStats).sort((a, b) => b[1].total - a[1].total);
									const hubGroups = {};
									entries.forEach(([sn, sd]) => {
										const hub = sd.tests?.[0]?.hub || "other";
										if (!hubGroups[hub]) hubGroups[hub] = [];
										hubGroups[hub].push([sn, sd]);
									});
									const hubNames = Object.keys(hubGroups).sort();
									const renderSuite = (suiteName, suiteData, suiteIndex) => {
										const suitePassRate =
											suiteData.total > 0 ? ((suiteData.passed / suiteData.total) * 100).toFixed(1) : 0;
										const suiteTests = suiteData.tests;

										return `
                <details data-suite-name="${suiteName}" style="margin-bottom: 10px; background: white; border-radius: 6px; border: 1px solid #e5e7eb; overflow: hidden;">
                    <summary style="padding: 10px 15px; cursor: pointer; list-style: none; background: #fafafa; border-bottom: 1px solid #e5e7eb; display: flex; align-items: center; gap: 12px; user-select: none;">
                        <span style="color: ${primaryColor}; font-size: 14px;">▶</span>
                        <div style="flex: 1;">
                            <div style="font-weight: 600; font-size: 13px; color: #374151; margin-bottom: 2px;">
                                📋 ${suiteName}
                            </div>
                            <div style="font-size: 10px; color: #6b7280;">
                                ${suiteData.module} • ${suiteData.total} test${suiteData.total > 1 ? "s" : ""} • ${formatDuration(suiteData.duration)}
                            </div>
                        </div>
                        <div style="display: flex; gap: 8px; align-items: center;">
                            <span class="badge success" style="font-size: 9px; padding: 3px 8px;">${suiteData.passed} passed</span>
                            ${suiteData.failed > 0 ? `<span class="badge error" style="font-size: 9px; padding: 3px 8px;">${suiteData.failed} failed</span>` : ""}
                            <div style="min-width: 50px; text-align: right; font-weight: 600; font-size: 12px; color: ${suitePassRate >= 90 ? "#10b981" : suitePassRate >= 70 ? secondaryColor : "#ef4444"};">
                                ${suitePassRate}%
                            </div>
                        </div>
                    </summary>
                    
                    <div style="padding: 0;">
                        <table class="data-table" style="margin: 0; font-size: 11px;">
                            <thead>
                                <tr style="font-size: 11px;">
                                    <th style="padding: 8px 12px;">Test Name</th>
                                    <th style="padding: 8px 12px;">Status</th>
                                    <th style="padding: 8px 12px;">Duration</th>
                                    <th style="padding: 8px 12px;">Browser</th>
                                    <th style="padding: 8px 12px;">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${suiteTests
																	.map((test, testIndex) => {
																		const globalTestIndex = tests.findIndex((t) => t === test);
																		const module = extractModule(test.filePath);
																		const suite = extractSuite(test.suite);
																		const tags = extractTags(test.suite);
																		const browser = test.suite?.split(" > ")[0] || "unknown";
																		let statusClass = "error";
																		let statusDisplay = "❌ Fail";
																		let statusType = "failed";

																		if (test.status === "passed") {
																			// Check if it's flaky (has retries)
																			if (test.retries && test.retries > 0) {
																				statusClass = "warning";
																				statusDisplay = "🔄 Flaky";
																				statusType = "flaky";
																			} else {
																				statusClass = "success";
																				statusDisplay = "✅ Pass";
																				statusType = "passed";
																			}
																		} else if (test.status === "skipped") {
																			statusClass = "info";
																			statusDisplay = "⏭️ Skip";
																			statusType = "skipped";
																		} else if (test.status === "timedOut") {
																			statusClass = "warning";
																			statusDisplay = "⏱️ Timeout";
																			statusType = "timedOut";
																		} else if (test.status === "interrupted") {
																			statusClass = "warning";
																			statusDisplay = "⚠️ Interrupted";
																			statusType = "interrupted";
																		} else {
																			statusClass = "error";
																			statusDisplay = "❌ Fail";
																			statusType = "failed";
																		}

																		const searchText = (
																			test.name +
																			" " +
																			suite +
																			" " +
																			test.status +
																			" " +
																			browser
																		).toLowerCase();
																		// Get console logs and categorize them
																		const allTestSteps = test.stdout || [];

																		// Separate into Playwright Actions and Application Logs
																		const testPlaywrightActions = [];
																		const testApplicationLogs = [];

																		allTestSteps.forEach((step) => {
																			const trimmed = step.trim();
																			const lowerTrimmed = trimmed.toLowerCase();

																			if (/^API (Passed|Failed|Summary)\b/i.test(trimmed)) {
																				return;
																			}
																			// Playwright actions: Navigate, Click, Type, Wait, Scroll, Select, etc.
																			if (
																				trimmed.match(
																					/Navigat|Click|Type|Fill|Enter|Input|Wait|waiting|Scroll|Select|Query|load state|timeout|selector|locator|visible|hidden/i
																				)
																			) {
																				testPlaywrightActions.push(step);
																			} else if (lowerTrimmed.includes("api ") && lowerTrimmed.includes("|")) {
																				return;
																			} else {
																				// Everything else: API, Database, Environment, Success/Error, etc.
																				testApplicationLogs.push(step);
																			}
																		});

																		const hasSteps = testPlaywrightActions.length > 0 || testApplicationLogs.length > 0;

																		// Extract file path and line numbers from suite string
																		const filePathMatch = test.suite?.match(/@([^ ]+)\s+\((\d+-\d+)\)/);
																		const filePath = filePathMatch ? filePathMatch[1] : "";
																		const lineNumbers = filePathMatch ? filePathMatch[2] : "";

																		// Get error message and screenshot for failed tests
																		const screenshotAttachment = test.attachments?.find((a) => a.name === "screenshot");
																		const screenshot = screenshotAttachment
																			? {
																					...screenshotAttachment,
																					path: normalizeFilePath(screenshotAttachment.path), // Normalize for display
																					dataUrl: getScreenshotDataUrl(screenshotAttachment.path), // Use original for reading
																				}
																			: null;
																		const traceAttachment = test.attachments?.find((a) => a.name === "trace");

																		// Get video path (only for failed tests, not retries)
																		const customDataForAllTests = Object.values(customTestData).find(
																			(data) => data.title === test.name
																		);
																		const hasRetryAttemptsAllTests = customDataForAllTests?.retryAttempts?.length > 0;
																		const isRetryAllTests = hasRetryAttemptsAllTests && test.status === "passed";
																		const testIdForVideoAllTests =
																			customDataForAllTests?.id || test.id || test.testId || test.name;

																		// Get test start time and duration from custom data for accurate video matching
																		const testStartTimeAllTests = customDataForAllTests?.startTime || null;
																		const testDurationAllTests = customDataForAllTests?.duration || null;

																		// Only show video for failed tests (not retries, not passed tests)
																		const videoDataUrlAllTests =
																			!isRetryAllTests && test.status !== "passed" && test.status !== "skipped"
																				? getVideoDataUrl(
																						testIdForVideoAllTests,
																						test.attachments,
																						null,
																						null,
																						testStartTimeAllTests,
																						testDurationAllTests
																					)
																				: null;

																		let errorMessage = "";
																		if (test.status !== "passed") {
																			if (test.message) {
																				errorMessage = test.message;
																				if (test.trace && test.trace !== test.message) {
																					errorMessage = test.trace;
																				}
																			} else if (test.error) {
																				const errorObj = test.error;
																				if (typeof errorObj === "string") {
																					errorMessage = errorObj;
																				} else if (errorObj.message) {
																					errorMessage = errorObj.message;
																					if (errorObj.stack) {
																						errorMessage += "\n\n" + errorObj.stack;
																					}
																				}
																			}
																			// Clean ANSI color codes and format for readability
																			errorMessage = cleanErrorMessage(errorMessage);
																		}

																		// Get custom test data (detailed steps from custom reporter)
																		const customData = Object.values(customTestData).find(
																			(data) => data.title === test.name
																		);
																		const detailedSteps =
																			customData?.steps?.length > 0
																				? customData.steps
																				: extractTraceStepsFromAttachment(traceAttachment);
																		const retryAttempts = customData?.retryAttempts || [];

																		// Override status display if test has retry attempts
																		if (retryAttempts.length > 0 && test.status === "passed") {
																			statusClass = "warning";
																			statusDisplay = "🔄 Retried";
																			statusType = "flaky";
																		}

																		// Get API calls for this test using normalized matching across title formats
																		const testApiLog = findMatchingApiLog(apiLogs, test);
																		const testFailedApis = testApiLog?.failedApis || [];
																		const testSuccessfulApis = testApiLog?.successfulApis || [];
																		const testAllApis = [...testFailedApis, ...testSuccessfulApis].sort(
																			(a, b) => new Date(a.timestamp) - new Date(b.timestamp)
																		);
																		const testSecurityLog = findMatchingSecurityLog(securityLogs, test);
																		const testIgnoredApis = testApiLog?.ignoredApis || [];

																		return `
                            <tr class="test-row-expandable" onclick="window.toggleTestSteps(this, ${globalTestIndex})" data-search-text="${searchText}" data-status-type="${statusType}" style="font-size: 11px;">
                                <td style="font-weight: 500; padding: 8px 12px; font-size: 11px; line-height: 1.3;">
                                    <div style="margin-bottom: 2px;">${test.name}</div>
                                    ${tags.map((tag) => `<span class="tag-badge" style="font-size: 9px; padding: 2px 6px;">${tag}</span>`).join("")}
                                    ${filePath ? `<div style="color: #9ca3af; font-size: 9px; margin-top: 3px; font-family: monospace;">@${filePath} (${lineNumbers})</div>` : ""}
                                </td>
                                <td style="padding: 8px 12px;"><span class="status-badge badge ${statusClass}" style="font-size: 9px; padding: 3px 8px;" data-status-type="${statusType}">${statusDisplay}</span></td>
                                <td style="padding: 8px 12px; font-size: 11px;">${formatDuration(test.duration || 0)}</td>
                                <td style="padding: 8px 12px; font-size: 10px;">${browser}</td>
                                <td style="padding: 8px 12px; font-size: 10px;">
															${hasSteps ? `<span class="expand-icon" style="font-size: 10px;">▶</span> <span style="font-size: 10px;">Steps (${testPlaywrightActions.length + testApplicationLogs.length})</span>` : "—"}
                                </td>
                            </tr>
                            ${
															hasSteps
																? `
                            <tr id="testSteps${globalTestIndex}" style="display: none;">
                                <td colspan="5" style="padding: 0; writing-mode: horizontal-tb !important; transform: none !important; text-orientation: mixed !important;">
                                    <div style="padding: 15px 20px; background: #fafafa; border-top: 1px solid #e5e7eb; writing-mode: horizontal-tb !important; transform: none !important;">
                                        ${(() => {
																					// Get last 5 days history for this test
																					const testName = test.name;
																					const last5Runs = history.slice(-5);
																					const testHistory = last5Runs
																						.map((run) => {
																							// Get all tests from moduleStats
																							const allHistoricalTests = [];
																							if (run.stats?.moduleStats) {
																								Object.values(run.stats.moduleStats).forEach((moduleStat) => {
																									if (moduleStat.tests) {
																										allHistoricalTests.push(...moduleStat.tests);
																									}
																								});
																							}

																							const historicalTest = allHistoricalTests.find(
																								(t) => t.name === testName
																							);
																							if (historicalTest) {
																								return {
																									date: formatDateByConfig(run.timestamp, false),
																									status: historicalTest.status,
																									duration: historicalTest.duration || 0,
																								};
																							}
																							return null;
																						})
																						.filter((h) => h !== null);

																					if (testHistory.length > 0) {
																						return `
                                        <div style="margin-bottom: 6px; padding: 10px; background: white; border-radius: 6px; border: 1px solid #e5e7eb; writing-mode: horizontal-tb !important; transform: none !important;">
                                            <div style="font-size: 10px; color: #6b7280; margin-bottom: 6px; font-weight: 600; writing-mode: horizontal-tb !important; transform: none !important;">📅 Last ${testHistory.length} Run${testHistory.length > 1 ? "s" : ""}</div>
                                            <div style="font-size: 0; writing-mode: horizontal-tb !important; transform: none !important;">
                                                ${testHistory
																									.map((h) => {
																										// Determine background, border, and icon based on status
																										let bgColor, borderColor, icon;
																										if (h.status === "passed") {
																											bgColor = "#dcfce7";
																											borderColor = "#86efac";
																											icon = "✅";
																										} else if (h.status === "skipped") {
																											bgColor = "#dbeafe";
																											borderColor = "#93c5fd";
																											icon = "⏭️";
																										} else {
																											bgColor = "#fee2e2";
																											borderColor = "#fca5a5";
																											icon = "❌";
																										}
																										return `
                                                    <div style="padding: 4px 8px; background: ${bgColor}; border-radius: 4px; font-size: 9px; display: inline-block; border: 1px solid ${borderColor}; margin-right: 6px; margin-bottom: 6px; white-space: nowrap; vertical-align: top; writing-mode: horizontal-tb !important; transform: none !important; text-orientation: mixed !important;">
                                                        <span style="font-weight: 600; writing-mode: horizontal-tb !important; transform: none !important;">${h.date}</span>
                                                        <span style="margin: 0 2px; writing-mode: horizontal-tb !important; transform: none !important;">${icon}</span>
                                                        <span style="color: #6b7280; writing-mode: horizontal-tb !important; transform: none !important;">${formatDuration(h.duration)}</span>
                                                    </div>
                                                `;
																									})
																									.join("")}
                                            </div>
                                        </div>
                                        `;
																					}
																					return "";
																				})()}
                                        
                                        ${
																					errorMessage
																						? `
                                        <!-- Error Message (Open by Default for Failed Tests) -->
                                        <details open style="background: #fef2f2; padding: 12px; border-radius: 6px; border: 1px solid #fca5a5; margin-bottom: 6px;">
                                            <summary style="cursor: pointer; font-weight: 600; color: #991b1b; font-size: 12px; user-select: none; list-style: none; display: block;">
                                                ❌ Why Test Failed
                                            </summary>
                                            <div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid #fecaca;">
                                                <div style="font-size: 11px; color: #7f1d1d; font-family: 'Courier New', monospace; white-space: normal; word-break: break-word; line-height: 1.6;">${errorMessage.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</div>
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
                                        
                                        <!-- Playwright Trace Steps (from Custom Reporter) -->
                                        ${
																					detailedSteps.length > 0
																						? `
                                        <details style="background: #f0fdf4; padding: 12px; border-radius: 6px; border: 1px solid #86efac; margin-bottom: 6px;">
                                            <summary style="cursor: pointer; font-weight: 600; color: #15803d; font-size: 12px; user-select: none; list-style: none; display: block; writing-mode: horizontal-tb !important; transform: none !important; text-orientation: mixed !important;">
                                                <span style="display: inline-block; vertical-align: middle; writing-mode: horizontal-tb !important; transform: none !important;">🎬 Playwright Actions (${
																									detailedSteps.filter((s) => {
																										if (s.category !== "pw:api") return false;
																										if (s.status === "failed") return true;
																										const isQueryCount = s.name.match(/Query count/i);
																										const isScroll = s.name.match(/Scroll into view/i);
																										const isBringToFront = s.name.match(/Bring to front/i);
																										const isShortWait =
																											s.name.match(/Wait for (selector|timeout)/i) && s.duration < 1000;
																										return !(isQueryCount || isScroll || isBringToFront || isShortWait);
																									}).length
																								})</span>
                                            </summary>
                                            <div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid #bbf7d0;">
                                                <div style="max-height: 500px; overflow-y: auto;">
                                                    ${detailedSteps
																											.filter((step) => {
																												// Keep only pw:api actions
																												if (step.category !== "pw:api") return false;

																												// Always keep failed steps (important for debugging)
																												if (step.status === "failed") return true;

																												// Filter out only the most redundant technical steps
																												const isQueryCount = step.name.match(/Query count/i);
																												const isScroll = step.name.match(/Scroll into view/i);
																												const isBringToFront = step.name.match(/Bring to front/i);

																												// Keep important waits, remove only short technical waits
																												const isShortWait =
																													step.name.match(/Wait for (selector|timeout)/i) &&
																													step.duration < 1000;

																												// Remove only: query counts, scrolls, bring to front, and very short waits (<1s)
																												if (isQueryCount || isScroll || isBringToFront || isShortWait) {
																													return false;
																												}

																												return true;
																											})
																											.map((step, stepIndex) => {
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
																													step.status === "passed"
																														? "✅"
																														: step.status === "failed"
																															? "❌"
																															: "⏳";

																												// Categorize by step category (only pw:api actions shown)
																												let categoryIcon = "🎭";
																												let categoryColor = "#1e40af";

																												if (
																													step.name.includes("Navigate") ||
																													step.name.includes("goto")
																												) {
																													categoryIcon = "🌐";
																													categoryColor = "#0ea5e9";
																												} else if (step.name.includes("Click")) {
																													categoryIcon = "👆";
																													categoryColor = "#8b5cf6";
																												} else if (
																													step.name.includes("Fill") ||
																													step.name.includes("Type")
																												) {
																													categoryIcon = "⌨️";
																													categoryColor = "#06b6d4";
																												} else if (step.name.includes("Wait")) {
																													categoryIcon = "⏱️";
																													categoryColor = "${secondaryColor}";
																												} else if (step.name.includes("Scroll")) {
																													categoryIcon = "📜";
																													categoryColor = "#10b981";
																												} else if (
																													step.name.includes("Expect") ||
																													step.name.includes("assert")
																												) {
																													categoryIcon = "📝";
																													categoryColor = "#059669";
																												}

																												const bgColor = "#eff6ff";
																												const borderColor = "#93c5fd";

																												const cleanedStepName = cleanErrorMessage(
																													step.name || ""
																												).replace(/"/g, "&quot;");
																												const cleanedStepError = step.error
																													? cleanErrorMessage(step.error)
																													: "";

																												return `
                                                    <div style="margin-bottom: 4px; padding: 8px 10px; background: ${bgColor}; border-left: 3px solid ${borderColor}; border-radius: 4px;">
                                                        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 10px;">
                                                            <div style="flex: 1; min-width: 0;">
                                                                <div style="font-size: 11px; color: ${categoryColor}; word-break: break-word; line-height: 1.6; white-space: normal;">
                                                                    ${categoryIcon} ${cleanedStepName.replace(/</g, "&lt;").replace(/>/g, "&gt;")}
                                                                </div>
                                                                ${cleanedStepError ? `<div style="font-size: 10px; color: #dc2626; margin-top: 4px; font-family: monospace; white-space: normal; line-height: 1.6; word-break: break-word;">${cleanedStepError.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</div>` : ""}
                                                            </div>
                                                            <div style="display: flex; align-items: center; gap: 6px; white-space: nowrap;">
                                                                <span style="font-size: 9px; color: ${statusColor};">${statusIcon}</span>
                                                                ${step.duration != null ? `<span style="font-size: 9px; color: #9ca3af; font-family: monospace;">${durationText.trim()}</span>` : ""}
                                                            </div>
                                                        </div>
                                                    </div>
                                `;
																											})
																											.join("")}
                                                </div>
                                            </div>
                                        </details>
                                        `
																						: ""
																				}
                                        
                                        <!-- Test Steps -->
                                        ${
																					testApplicationLogs.length > 0
																						? `
                                        <details style="background: #fefce8; padding: 12px; border-radius: 6px; border: 1px solid #fde047; margin-bottom: 6px;">
                                            <summary style="cursor: pointer; font-weight: 600; color: #854d0e; font-size: 12px; user-select: none; list-style: none; display: block; writing-mode: horizontal-tb !important; transform: none !important; text-orientation: mixed !important;">
                                                <span style="display: inline-block; vertical-align: middle; writing-mode: horizontal-tb !important; transform: none !important;">📋 Test Steps (${testApplicationLogs.length})</span>
                                            </summary>
                                            <div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid #fef08a;">
                                                <div style="max-height: 400px; overflow-y: auto; line-height: 1.5;">
                                                    ${testApplicationLogs
																											.map((step) => {
																												const trimmed = cleanErrorMessage(
																													step.replace(/\n/g, "").trim()
																												);
																												if (!trimmed) return "";

																												// Determine step type and style for application logs (same as Failed Tests)
																												let icon = "📝";
																												let color = "#6b7280";
																												let bgColor = "white";
																												let borderColor = "#e5e7eb";
																												let fontWeight = "400";

																												// API/Network calls
																												if (
																													trimmed.includes("API") ||
																													trimmed.includes("request") ||
																													trimmed.includes("response")
																												) {
																													icon = "🌐";
																													color = "#10b981";
																													borderColor = "#10b981";
																													fontWeight = "500";
																												}
																												// Database operations
																												else if (
																													trimmed.includes("database") ||
																													trimmed.includes("Connecting") ||
																													trimmed.includes("query") ||
																													trimmed.includes("SQL")
																												) {
																													icon = "🗄️";
																													color = "#14b8a6";
																													borderColor = "#14b8a6";
																												}
																												// Success indicators
																												else if (
																													trimmed.startsWith("✅") ||
																													trimmed.includes("success")
																												) {
																													icon = "✅";
																													color = "#059669";
																													bgColor = "#f0fdf4";
																													borderColor = "#10b981";
																													fontWeight = "500";
																												}
																												// Error/Warning indicators
																												else if (
																													trimmed.startsWith("❌") ||
																													trimmed.startsWith("⚠️") ||
																													trimmed.includes("error") ||
																													trimmed.includes("failed")
																												) {
																													icon = "❌";
																													color = "#dc2626";
																													bgColor = "#fef2f2";
																													borderColor = "#dc2626";
																													fontWeight = "600";
																												}
																												// Info/Log indicators
																												else if (
																													trimmed.includes("cache hit") ||
																													trimmed.includes("selected") ||
																													trimmed.includes("Code selected")
																												) {
																													icon = "ℹ️";
																													color = "#6b7280";
																													borderColor = "#e5e7eb";
																												}
																												// Environment/Setup
																												else if (
																													trimmed.includes("Environment") ||
																													trimmed.includes("City") ||
																													trimmed.includes("Secret") ||
																													trimmed.includes("Running test")
																												) {
																													icon = "⚙️";
																													color = "#64748b";
																													borderColor = "#cbd5e1";
																												}
																												// Hub/Module navigation
																												else if (
																													trimmed.includes("Hub") ||
																													trimmed.includes("enabled") ||
																													trimmed.includes("already enabled")
																												) {
																													icon = "🏢";
																													color = "#7c3aed";
																													borderColor = "#c4b5fd";
																												}

																												return `
                                                        <div style="
                                                            display: flex;
                                                            align-items: flex-start;
                                                            padding: 6px 10px;
                                                            margin-bottom: 3px;
                                                            background: ${bgColor};
                                                            border-left: 3px solid ${borderColor};
                                                            border-radius: 4px;
                                                            transition: all 0.2s;
                                                        " onmouseover="this.style.background='#fffbeb'" onmouseout="this.style.background='${bgColor}'">
                                                            <span style="font-size: 14px; margin-right: 8px; flex-shrink: 0;">${icon}</span>
                                                            <span style="
                                                                font-size: 10px;
                                                                color: ${color};
                                                                font-family: 'Segoe UI', system-ui, sans-serif;
                                                                font-weight: ${fontWeight};
                                                                line-height: 1.5;
                                                                word-break: break-word;
                                                            ">${trimmed.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</span>
                                                        </div>
                                                    `;
																											})
																											.filter((s) => s)
																											.join("")}
                                                </div>
                                            </div>
                                        </details>
                                        `
																						: ""
																				}
                                        
                                        ${testSecurityLog ? renderSecurityPanel(testSecurityLog) : ""}

                                        <!-- Successful API Calls -->
                                        ${
																					testSuccessfulApis.length > 0
																						? `
																						<details style="background: #f0fdf4; padding: 12px; border-radius: 6px; border: 1px solid #86efac; margin-bottom: 6px;">
                                            <summary style="cursor: pointer; font-weight: 600; color: #166534; font-size: 12px; user-select: none; list-style: none; display: block; writing-mode: horizontal-tb !important; transform: none !important; text-orientation: mixed !important;">
                                                <span style="display: inline-block; vertical-align: middle; writing-mode: horizontal-tb !important; transform: none !important;">✅ Successful API Calls (${testSuccessfulApis.length})</span>
                                            </summary>
                                            <div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid #bbf7d0;">
                                                <div style="max-height: 400px; overflow-y: auto;">
                                                    ${testSuccessfulApis
																											.map((api, i) => {
																												const isFailed = api.status >= 400 || !api.status;
																												const url = api.url || "";
																												const endpoint = url.split("/").slice(-2).join("/");

																												// Format timestamp (HH:MM:SS)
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
                                                        <div style="padding: 8px 10px; margin-bottom: 6px; background: ${isFailed ? "#fee2e2" : "white"}; border-left: 3px solid ${isFailed ? "#dc2626" : "#10b981"}; border-radius: 4px; font-size: 10px;">
                                                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
                                                                <div style="flex: 1; min-width: 0;">
                                                                    <span style="font-weight: 600; color: ${isFailed ? "#991b1b" : "#065f46"};">${api.method || "GET"}</span>
                                                                    <span style="color: #6b7280; font-family: monospace; font-size: 9px; margin-left: 6px;">/${endpoint}</span>
                                                                </div>
                                                                <div style="display: flex; gap: 6px; align-items: center;">
                                                                    ${timeStr ? `<span style="color: #9ca3af; font-size: 8px; font-family: monospace;">🕐 ${timeStr}</span>` : ""}
                                                                    <span style="padding: 2px 6px; background: ${isFailed ? "#fecaca" : "#d1fae5"}; color: ${isFailed ? "#991b1b" : "#065f46"}; border-radius: 3px; font-weight: 600; font-size: 9px;">
                                                                        ${api.status || "ERR"}
                                                                    </span>
                                                                    <span style="color: ${api.duration > 2000 ? "#dc2626" : "#6b7280"}; font-weight: ${api.duration > 2000 ? "600" : "400"}; font-size: 9px;">
                                                                        ${formatDuration(api.duration || 0)}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                            <div style="font-size: 9px; color: #9ca3af; font-family: monospace; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${url}">
                                                                ${url}
                                                            </div>
                                                        </div>
                                                    `;
																											})
																											.join("")}
                                                </div>
                                            </div>
                                        </details>
                                        `
																						: ""
																				}
                                        
                                        <!-- Failed API Calls -->
                                        ${
																					testFailedApis.length > 0
																						? `
										<details style="background: #fef2f2; padding: 12px; border-radius: 6px; border: 1px solid #fca5a5; margin-bottom: 6px;">
                                            <summary style="cursor: pointer; font-weight: 600; color: #991b1b; font-size: 12px; user-select: none; list-style: none; display: block; writing-mode: horizontal-tb !important; transform: none !important; text-orientation: mixed !important;">
                                                <span style="display: inline-block; vertical-align: middle; writing-mode: horizontal-tb !important; transform: none !important;">❌ Failed API Calls (${testFailedApis.length})</span>
                                            </summary>
                                            <div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid #fecaca;">
                                                <div style="max-height: 400px; overflow-y: auto;">
                                                    ${testFailedApis
																											.map((api, i) => {
																												const url = api.url || "";
																												const endpoint = url.split("/").slice(-2).join("/");

																												// Format timestamp (HH:MM:SS)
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
                                                        <div style="padding: 8px 10px; margin-bottom: 6px; background: #fee2e2; border-left: 3px solid #dc2626; border-radius: 4px; font-size: 10px;">
                                                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
                                                                <div style="flex: 1; min-width: 0;">
                                                                    <span style="font-weight: 600; color: #991b1b;">${api.method || "GET"}</span>
                                                                    <span style="color: #6b7280; font-family: monospace; font-size: 9px; margin-left: 6px;">/${endpoint}</span>
                                                                </div>
                                                                <div style="display: flex; gap: 6px; align-items: center;">
                                                                    ${timeStr ? `<span style="color: #9ca3af; font-size: 8px; font-family: monospace;">🕐 ${timeStr}</span>` : ""}
                                                                    <span style="padding: 2px 6px; background: #fecaca; color: #991b1b; border-radius: 3px; font-weight: 600; font-size: 9px;">
                                                                        ${api.status || "ERR"}
                                                                    </span>
                                                                    <span style="color: #dc2626; font-weight: 600; font-size: 9px;">
                                                                        ${formatDuration(api.duration || 0)}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                            <div style="font-size: 9px; color: #9ca3af; font-family: monospace; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${url}">
                                                                ${url}
                                                            </div>
                                                        </div>
                                                    `;
																											})
																											.join("")}
                                                </div>
                                            </div>
                                        </details>
                                        `
																						: ""
																				}
                                        
                                        <!-- Third-Party API Calls -->
                                        ${renderThirdPartyApiPanel(testIgnoredApis)}

                                        <!-- Screenshot and Video Buttons (at the bottom) -->
                                        ${
																					(screenshot && screenshot.dataUrl) || videoDataUrlAllTests
																						? `
                                        <div style="display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; margin-bottom: 6px;">
                                            ${
																							screenshot && screenshot.dataUrl
																								? `
                                            <button onclick="window.showScreenshot('allTestScreenshot${suiteIndex}_${testIndex}');" style="padding: 8px 14px; background: ${secondaryColor}; color: white; border: none; border-radius: 6px; font-size: 11px; font-weight: 600; cursor: pointer; transition: all 0.2s;" onmouseover="this.style.background='${secondaryColorDark}'" onmouseout="this.style.background='${secondaryColor}'">
                                                📸 View Screenshot
                                            </button>
                                            `
																								: ""
																						}
                                            ${
																							videoDataUrlAllTests
																								? `
																							<button onclick="window.showVideo('allTestVideo${suiteIndex}_${testIndex}');" style="padding: 8px 14px; background: #8b5cf6; color: white; border: none; border-radius: 6px; font-size: 11px; font-weight: 600; cursor: pointer; transition: all 0.2s;" onmouseover="this.style.background='#7c3aed'" onmouseout="this.style.background='#8b5cf6'">
																								🎥 View Video
																							</button>
																							`
																								: ""
																						}
																				</div>
																				
																				${
																					screenshot && screenshot.dataUrl
																						? `
																				<!-- Screenshot (hidden by default) -->
																				<div id="allTestScreenshot${suiteIndex}_${testIndex}" style="display: none; margin-bottom: 6px;">
																					<div style="background: #fef3c7; padding: 12px; border-radius: 6px; border: 1px solid #fbbf24;">
																						<div style="font-weight: 600; margin-bottom: 8px; font-size: 11px; color: #92400e;">📸 Screenshot:</div>
																						<img src="${screenshot.dataUrl}" alt="Test screenshot" style="max-width: 100%; border-radius: 4px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);" onerror="this.style.display='none'; this.parentElement.innerHTML='<div style=\\'color: #ef4444; padding: 8px;\\'>⚠️ Screenshot could not be loaded</div>';">
																					</div>
																				</div>
																				`
																						: ""
																				}
																				
																				${
																					videoDataUrlAllTests
																						? `
																				<!-- Video (hidden by default) -->
																				<div id="allTestVideo${suiteIndex}_${testIndex}" style="display: none; margin-bottom: 6px;">
																					<div style="background: #f3e8ff; padding: 12px; border-radius: 6px; border: 1px solid #a78bfa;">
																						<div style="font-weight: 600; margin-bottom: 8px; font-size: 11px; color: #6b21a8;">🎥 Video Recording:</div>
																						<video controls style="max-width: 100%; border-radius: 4px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); background: #000;">
																							<source src="${videoDataUrlAllTests}" type="video/webm">
																							Your browser does not support the video tag.
																						</video>
																					</div>
																				</div>
																				`
																						: ""
																				}
                                        `
																						: ""
																				}
                                    </div>
                                </td>
                            </tr>
                            `
																: ""
														}
                        `;
																	})
																	.join("")}
                            </tbody>
                        </table>
                    </div>
                </details>
                        `;
									};
									if (hubNames.length <= 1) return entries.map((e, i) => renderSuite(e[0], e[1], i)).join("");
									return hubNames
										.map((hub) => {
											const label = hub.charAt(0).toUpperCase() + hub.slice(1);
											const suiteEntries = hubGroups[hub];
											const hubTotal = suiteEntries.reduce((s, [_, d]) => s + d.total, 0);
											const hubPassed = suiteEntries.reduce((s, [_, d]) => s + d.passed, 0);
											const hubPassRate = hubTotal > 0 ? ((hubPassed / hubTotal) * 100).toFixed(1) : 0;
											return `<details class="hub-group-details" style="margin-bottom: 20px; border: 1px solid rgba(245, 158, 11, 0.35); border-radius: 12px; background: #fffbf7; box-shadow: 0 2px 8px rgba(0,0,0,0.06); overflow: hidden;"><summary style="padding: 14px 18px; cursor: pointer; font-weight: 600; list-style: none; display: flex; align-items: center; gap: 12px; background: linear-gradient(135deg, #ffedd5 0%, #fed7aa 100%); border-bottom: 1px solid rgba(251, 191, 36, 0.3); user-select: none; transition: background 0.2s ease;"><span style="display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; background: rgba(245, 158, 11, 0.25); border-radius: 8px; font-size: 16px;">🔀</span><span style="font-size: 15px; color: #1f2937;">${label}</span><span style="margin-left: auto; font-size: 12px; font-weight: 500; color: #6b7280;">${hubPassed}/${hubTotal} passed</span><span style="font-size: 13px; font-weight: 700; color: ${hubPassRate >= 90 ? "#059669" : hubPassRate >= 70 ? "#d97706" : "#dc2626"};">(${hubPassRate}%)</span></summary><div style="padding: 12px; background: #ffffff;">${suiteEntries.map((e, i) => renderSuite(e[0], e[1], i)).join("")}</div></details>`;
										})
										.join("");
								})()}
            </div>
            
            <!-- All Tests List Tab -->
            <div id="allTestsListTab" class="tab-content">
                <h2 style="margin-top: 0;">📋 All Tests</h2>
                <p style="color: #666; font-size: 13px; margin-bottom: 15px;">Complete list of all executed tests</p>
                
                <div class="filter-container" style="margin-bottom: 20px;">
                    <label style="font-size: 14px; font-weight: 600; margin-bottom: 8px; display: block;">🎯 Filter by Status:</label>
                    <select id="statusFilter" class="filter-input" onchange="filterTestsByStatus(this.value)" style="width: 250px;">
                        <option value="all">All Tests (${tests.length})</option>
                        <option value="passed">✅ Passed (${summary.passed})</option>
                        <option value="failed">❌ Failed (${summary.failed})</option>
                        <option value="skipped">⏭️ Skipped (${summary.skipped || 0})</option>
                        <option value="flaky">🔄 Flaky/Retry (${tests.filter((t) => t.retries > 0).length})</option>
                        <option value="timedOut">⏱️ Timed Out (${tests.filter((t) => t.status === "timedOut").length})</option>
                        <option value="interrupted">⚠️ Interrupted (${tests.filter((t) => t.status === "interrupted").length})</option>
                    </select>
                </div>
                
                <div style="overflow-x: auto;">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width: 50px;">Status</th>
                                <th>Test Name</th>
                                <th style="width: 150px;">Module</th>
                                <th style="width: 120px;">Duration</th>
                                <th style="width: 80px;">Retries</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${tests
															.map((test) => {
																// Determine status class and display
																let statusClass = "";
																let statusDisplay = "";
																let statusType = "";

																if (test.retries > 0) {
																	statusClass = "flaky";
																	statusDisplay = "🔄 Flaky";
																	statusType = "flaky";
																} else if (test.status === "passed") {
																	statusClass = "passed";
																	statusDisplay = "✅ Passed";
																	statusType = "passed";
																} else if (test.status === "failed") {
																	statusClass = "failed";
																	statusDisplay = "❌ Failed";
																	statusType = "failed";
																} else if (test.status === "skipped") {
																	statusClass = "skipped";
																	statusDisplay = "⏭️ Skipped";
																	statusType = "skipped";
																} else if (test.status === "timedOut") {
																	statusClass = "timeout";
																	statusDisplay = "⏱️ Timeout";
																	statusType = "timedOut";
																} else if (test.status === "interrupted") {
																	statusClass = "interrupted";
																	statusDisplay = "⚠️ Interrupted";
																	statusType = "interrupted";
																} else {
																	statusClass = "other";
																	statusDisplay = test.status || "Unknown";
																	statusType = "other";
																}

																const module = extractModule(test.filePath);

																return `
                            <tr class="test-row" data-status-type="${statusType}">
                                <td><span class="badge ${statusClass}">${statusDisplay}</span></td>
                                <td style="font-weight: 500;">${test.name}</td>
                                <td>${module}</td>
                                <td>${formatDuration(test.duration)}</td>
                                <td style="text-align: center;">${test.retries || 0}</td>
                            </tr>
                            `;
															})
															.join("")}
                        </tbody>
                    </table>
                </div>
            </div>
            
            <!-- Quality Insights Tab -->
            <div id="insightsTab" class="tab-content">
                <h2 style="margin-top: 0;">🤖 Quality Trend Analysis & Predictive Insights</h2>
                <p style="color: #666; font-size: 13px; margin-bottom: 15px;">AI-powered analysis of test patterns, trends, and predictive failure insights</p>
                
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
            
            <!-- Failed Tests Tab -->
            ${
							summary.failed > 0
								? `
            <div id="failedTab" class="tab-content ${defaultTab === "failed" ? "active" : ""}">
                <h2 style="margin-top: 0; font-size: 18px;">❌ Failed Tests</h2>
                <p style="color: #666; font-size: 11px; margin-bottom: 12px;">Tests that failed in this run</p>
                
                ${
									enableFilters
										? `
                <div class="filter-container">
                    <input type="text" id="failedFilter" class="filter-input" placeholder="🔍 Filter by test name or module...">
                    <button onclick="window.clearFailedFilter()" class="clear-filter-btn">Clear Filter</button>
                </div>
                `
										: ""
								}
                
                ${(() => {
									const failedTests = tests.filter((t) => t.status !== "passed" && t.status !== "skipped");
									const failedByHub = {};
									failedTests.forEach((t) => {
										const h = t.hub || "other";
										if (!failedByHub[h]) failedByHub[h] = [];
										failedByHub[h].push(t);
									});
									const failedHubNames = Object.keys(failedByHub).sort();
									const renderFailedTest = (test, index) => {
										const module = extractModule(test.filePath);
										const browser = test.suite?.split(" > ")[0] || "unknown";
										const screenshotAttachment = test.attachments?.find((a) => a.name === "screenshot");
										const screenshot = screenshotAttachment
											? {
													...screenshotAttachment,
													path: normalizeFilePath(screenshotAttachment.path), // Normalize for display
													dataUrl: getScreenshotDataUrl(screenshotAttachment.path), // Use original for reading
												}
											: null;
										const traceAttachment = test.attachments?.find((a) => a.name === "trace");

										// Get video path (only for failed tests, not retries)
										// Check if this is a retry - if test has retry attempts and passed, skip video
										const customData = Object.values(customTestData).find((data) => data.title === test.name);
										const hasRetryAttempts = customData?.retryAttempts?.length > 0;
										const isRetry = hasRetryAttempts && test.status === "passed";

										// Get test ID from custom data (has real Playwright test.id) or fallback to test.id or test name
										const testIdForVideo = customData?.id || test.id || test.testId || test.name;

										// Get test start time and duration from custom data for accurate video matching
										const testStartTime = customData?.startTime || null;
										const testDuration = customData?.duration || null;

										// Only show video for failed tests (not retries, not passed tests)
										const videoDataUrl =
											!isRetry && test.status !== "passed" && test.status !== "skipped"
												? getVideoDataUrl(testIdForVideo, test.attachments, null, null, testStartTime, testDuration)
												: null;

										// Get detailed steps from custom test data (already loaded above)
										const detailedSteps =
											customData?.steps?.length > 0
												? customData.steps
												: extractTraceStepsFromAttachment(traceAttachment);

										// Get error message from CTRF format
										let errorMessage = "No error message available";

										// CTRF format has error info directly on test object
										if (test.message) {
											errorMessage = test.message;
											// Add trace if available and different from message
											if (test.trace && test.trace !== test.message) {
												errorMessage = test.trace;
											}
										} else if (test.error) {
											// Fallback to error object
											const errorObj = test.error;
											if (typeof errorObj === "string") {
												errorMessage = errorObj;
											} else if (errorObj.message) {
												errorMessage = errorObj.message;
												if (errorObj.stack) {
													errorMessage += "\n\n" + errorObj.stack;
												}
											}
										}

										// Clean ANSI color codes and format for readability
										errorMessage = cleanErrorMessage(errorMessage);

										const searchText = (test.name + " " + module).toLowerCase();

										// Get console logs and categorize them
										const consoleLogs = test.stdout || [];
										const allSteps = consoleLogs.filter((log) => log.trim().length > 0);

										// Separate into Playwright Actions and Application Logs
										const playwrightActions = [];
										const applicationLogs = [];

										allSteps.forEach((step) => {
											const trimmed = step.trim();
											const lowerTrimmed = trimmed.toLowerCase();

											if (/^API (Passed|Failed|Summary)\b/i.test(trimmed)) {
												return;
											}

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
											} else if (lowerTrimmed.includes("api ") && lowerTrimmed.includes("|")) {
												return;
											} else {
												// Everything else: API, Database, Environment, Success/Error, etc.
												applicationLogs.push(step);
											}
										});

										// Get API calls for this test
										const testApiLog = findMatchingApiLog(apiLogs, test);
										const failedApis = testApiLog?.failedApis || [];
										const successfulApis = testApiLog?.successfulApis || [];
										const allApis = [...failedApis, ...successfulApis].sort(
											(a, b) => new Date(a.timestamp) - new Date(b.timestamp)
										);

										return `
                <details data-search-text="${searchText}" style="background: white; border: 1px solid #fecaca; border-radius: 8px; margin-bottom: 12px; overflow: hidden;">
                    <summary style="cursor: pointer; padding: 12px 15px; background: #fef2f2; user-select: none; list-style: none; transition: background 0.2s;" onmouseover="this.style.background='#fee2e2'" onmouseout="this.style.background='#fef2f2'">
                        <div style="display: flex; align-items: center; gap: 8px;">
                            <span style="font-size: 14px;">▶</span>
                            <div style="flex: 1; min-width: 0;">
                                <div style="font-weight: 600; color: #dc2626; font-size: 13px; margin-bottom: 4px; word-break: break-word;">${test.name}</div>
                                <div style="font-size: 10px; color: #9ca3af;">
                                    <span>📁 ${module}</span> • 
                                    <span>⏱️ ${formatDuration(test.duration || 0)}</span> • 
                                    <span>🌐 ${browser}</span>
                                </div>
                            </div>
                        </div>
                    </summary>
                    
                    <div style="padding: 15px;">
                        <!-- Error Message (Open by Default for Failed Tests) -->
                        <details open style="background: #fee2e2; padding: 12px; border-radius: 6px; border: 1px solid #fca5a5; margin-bottom: 6px;">
                            <summary style="cursor: pointer; font-weight: 700; color: #991b1b; font-size: 12px; user-select: none;">
                                ❌ Why Test Failed
                            </summary>
                            <div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid #fecaca;">
                                <div style="color: #7f1d1d; font-size: 11px; font-family: 'Courier New', monospace; white-space: normal; word-break: break-word; line-height: 1.6;">${errorMessage.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</div>
                            </div>
                        </details>
                        
                        <!-- Quick Actions -->
                        <div style="display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px;">
                            <button onclick="window.goToTestInAllTests('${test.name.replace(/'/g, "\\'")}');" style="padding: 8px 14px; background: ${primaryColor}; color: white; border: none; border-radius: 6px; font-size: 11px; font-weight: 600; cursor: pointer; transition: all 0.2s;" onmouseover="this.style.background='${primaryColorDark}'" onmouseout="this.style.background='${primaryColor}'">
                                🧪 Go to Test Details
                            </button>
                            ${
															screenshot && screenshot.dataUrl
																? `
                            <button onclick="window.showScreenshot('failedScreenshot${index}');" style="padding: 8px 14px; background: ${secondaryColor}; color: white; border: none; border-radius: 6px; font-size: 11px; font-weight: 600; cursor: pointer; transition: all 0.2s;" onmouseover="this.style.background='${secondaryColorDark}'" onmouseout="this.style.background='${secondaryColor}'">
                                📸 View Screenshot
                            </button>
                            `
																: ""
														}
                            ${
															videoDataUrl
																? `
															<button onclick="window.showVideo('failedVideo${index}');" style="padding: 8px 14px; background: #8b5cf6; color: white; border: none; border-radius: 6px; font-size: 11px; font-weight: 600; cursor: pointer; transition: all 0.2s;" onmouseover="this.style.background='#7c3aed'" onmouseout="this.style.background='#8b5cf6'">
																🎥 View Video
															</button>
															`
																: ""
														}
													</div>
													
													${
														screenshot && screenshot.dataUrl
															? `
													<!-- Screenshot (hidden by default) -->
													<div id="failedScreenshot${index}" style="display: none; margin-bottom: 12px;">
														<div style="background: #fef3c7; padding: 10px; border-radius: 6px; border: 1px solid #fbbf24;">
															<div style="font-weight: 600; margin-bottom: 8px; font-size: 11px; color: #92400e;">📸 Screenshot:</div>
															<img src="${screenshot.dataUrl}" alt="Test screenshot" style="max-width: 100%; border-radius: 4px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);" onerror="this.style.display='none'; this.parentElement.innerHTML='<div style=\\'color: #ef4444; padding: 8px;\\'>⚠️ Screenshot could not be loaded</div>';">
														</div>
													</div>
													`
															: ""
													}
													
													${
														videoDataUrl
															? `
													<!-- Video (hidden by default) -->
													<div id="failedVideo${index}" style="display: none; margin-bottom: 12px;">
														<div style="background: #f3e8ff; padding: 10px; border-radius: 6px; border: 1px solid #a78bfa;">
															<div style="font-weight: 600; margin-bottom: 8px; font-size: 11px; color: #6b21a8;">🎥 Video Recording:</div>
															<video controls style="max-width: 100%; border-radius: 4px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); background: #000;">
																<source src="${videoDataUrl}" type="video/webm">
																Your browser does not support the video tag.
															</video>
														</div>
													</div>
													`
															: ""
													}
                    </div>
                </details>
                `;
									};
									if (failedHubNames.length <= 1) return failedTests.map((t, i) => renderFailedTest(t, i)).join("");
									return failedHubNames
										.map((hub) => {
											const label = hub.charAt(0).toUpperCase() + hub.slice(1);
											const hubFailed = failedByHub[hub];
											return `<details class="hub-group-details" style="margin-bottom: 20px; border: 1px solid rgba(245, 158, 11, 0.35); border-radius: 12px; background: #fffbf7; box-shadow: 0 2px 8px rgba(0,0,0,0.06); overflow: hidden;"><summary style="padding: 14px 18px; cursor: pointer; font-weight: 600; list-style: none; display: flex; align-items: center; gap: 12px; background: linear-gradient(135deg, #ffedd5 0%, #fed7aa 100%); border-bottom: 1px solid rgba(251, 191, 36, 0.3); user-select: none; transition: background 0.2s ease;"><span style="display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; background: rgba(245, 158, 11, 0.25); border-radius: 8px; font-size: 16px;">🔀</span><span style="font-size: 15px; color: #1f2937;">${label}</span><span style="margin-left: auto; font-size: 12px; font-weight: 500; color: #dc2626;">${hubFailed.length} failed</span></summary><div style="padding: 12px; background: #ffffff;">${hubFailed.map((t, i) => renderFailedTest(t, i)).join("")}</div></details>`;
										})
										.join("");
								})()}
            </div>
            `
								: ""
						}
            
            <!-- Skipped Tests Tab -->
            ${
							summary.skipped > 0
								? `
            <div id="skippedTab" class="tab-content">
                <h2 style="margin-top: 0; font-size: 18px;">⏭️ Skipped</h2>
                <p style="color: #666; font-size: 11px; margin-bottom: 12px;">Tests that were skipped in this run</p>
                
                <div class="filter-container">
                    <input type="text" id="skippedFilter" class="filter-input" placeholder="🔍 Filter by test name or module...">
                    <button onclick="window.clearSkippedFilter()" class="clear-filter-btn">Clear Filter</button>
                </div>
                
                ${tests
									.filter((test) => test.status === "skipped")
									.map((test, index) => {
										const module = extractModule(test.filePath);
										const browser = test.suite?.split(" > ")[0] || "unknown";
										const screenshotAttachment = test.attachments?.find((a) => a.name === "screenshot");
										const screenshot = screenshotAttachment
											? {
													...screenshotAttachment,
													path: normalizeFilePath(screenshotAttachment.path), // Normalize for display
													dataUrl: getScreenshotDataUrl(screenshotAttachment.path), // Use original for reading
												}
											: null;
										const traceAttachment = test.attachments?.find((a) => a.name === "trace");

										// Get video path (only for failed tests, not retries)
										const customData = Object.values(customTestData).find((data) => data.title === test.name);
										const hasRetryAttempts = customData?.retryAttempts?.length > 0;
										const isRetry = hasRetryAttempts && test.status === "passed";

										// Get test ID from custom data (has real Playwright test.id) or fallback to test.id or test name
										const testIdForVideo = customData?.id || test.id || test.testId || test.name;

										// Get test start time and duration from custom data for accurate video matching
										const testStartTime = customData?.startTime || null;
										const testDuration = customData?.duration || null;

										// Only show video for failed tests (not retries, not passed tests)
										const videoDataUrl =
											!isRetry && test.status !== "passed" && test.status !== "skipped"
												? getVideoDataUrl(testIdForVideo, test.attachments, null, null, testStartTime, testDuration)
												: null;

										// Get custom test data (detailed steps from custom reporter)
										const detailedSteps =
											customData?.steps?.length > 0
												? customData.steps
												: extractTraceStepsFromAttachment(traceAttachment);

										// Get error message from CTRF format
										let errorMessage = "Test was skipped";

										// CTRF format has error info directly on test object
										if (test.message) {
											errorMessage = test.message;
											// Add trace if available and different from message
											if (test.trace && test.trace !== test.message) {
												errorMessage = test.trace;
											}
										} else if (test.error) {
											// Fallback to error object
											const errorObj = test.error;
											if (typeof errorObj === "string") {
												errorMessage = errorObj;
											} else if (errorObj.message) {
												errorMessage = errorObj.message;
												if (errorObj.stack) {
													errorMessage += "\n\n" + errorObj.stack;
												}
											}
										}

										// Clean ANSI color codes and format for readability
										errorMessage = cleanErrorMessage(errorMessage);

										const searchText = (test.name + " " + module).toLowerCase();

										// Get console logs and categorize them
										const consoleLogs = test.stdout || [];
										const allSteps = consoleLogs.filter((log) => log.trim().length > 0);

										// Separate into Playwright Actions and Application Logs
										const playwrightActions = [];
										const applicationLogs = [];

										allSteps.forEach((step) => {
											const trimmed = step.trim();
											const lowerTrimmed = trimmed.toLowerCase();

											if (/^API (Passed|Failed|Summary)\b/i.test(trimmed)) {
												return;
											}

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
											} else if (lowerTrimmed.includes("api ") && lowerTrimmed.includes("|")) {
												return;
											} else {
												// Everything else: API, Database, Environment, Success/Error, etc.
												applicationLogs.push(step);
											}
										});

										// Get API calls for this test
										const testApiLog = findMatchingApiLog(apiLogs, test);
										const failedApis = testApiLog?.failedApis || [];
										const successfulApis = testApiLog?.successfulApis || [];
										const allApis = [...failedApis, ...successfulApis].sort(
											(a, b) => new Date(a.timestamp) - new Date(b.timestamp)
										);

										return `
                <details data-search-text="${searchText}" style="background: white; border: 1px solid #93c5fd; border-radius: 8px; margin-bottom: 12px; overflow: hidden;">
                    <summary style="cursor: pointer; padding: 12px 15px; background: #dbeafe; user-select: none; list-style: none; transition: background 0.2s;" onmouseover="this.style.background='#bfdbfe'" onmouseout="this.style.background='#dbeafe'">
                        <div style="display: flex; align-items: center; gap: 8px;">
                            <span style="font-size: 14px;">▶</span>
                            <div style="flex: 1; min-width: 0;">
                                <div style="font-weight: 600; color: #1d4ed8; font-size: 13px; margin-bottom: 4px; word-break: break-word;">${test.name}</div>
                                <div style="font-size: 10px; color: #9ca3af;">
                                    <span>📁 ${module}</span> • 
                                    <span>⏱️ ${formatDuration(test.duration || 0)}</span> • 
                                    <span>🌐 ${browser}</span>
                                </div>
                            </div>
                        </div>
                    </summary>
                    
                    <div style="padding: 15px;">
                        <!-- Skip Reason (Collapsible - Closed by Default) -->
                        <details style="background: #dbeafe; padding: 12px; border-radius: 6px; border: 1px solid #93c5fd; margin-bottom: 6px;">
                            <summary style="cursor: pointer; font-weight: 700; color: #1e40af; font-size: 12px; user-select: none;">
                                ⏭️ Skip Reason
                            </summary>
                            <div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid #bfdbfe;">
                                <div style="color: #1e3a8a; font-size: 11px; font-family: 'Courier New', monospace; white-space: normal; word-break: break-word; line-height: 1.6;">${errorMessage.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</div>
                            </div>
                        </details>
                        
                        <!-- Quick Actions -->
                        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                            <button onclick="window.goToTestInAllTests('${test.name.replace(/'/g, "\\'")}');" style="padding: 8px 14px; background: ${primaryColor}; color: white; border: none; border-radius: 6px; font-size: 11px; font-weight: 600; cursor: pointer; transition: all 0.2s;" onmouseover="this.style.background='${primaryColorDark}'" onmouseout="this.style.background='${primaryColor}'">
                                🧪 Go to Test Details
                            </button>
                        </div>
                    </div>
                </details>
                `;
									})
									.join("")}
            </div>
            `
								: ""
						}
            
            <!-- Tags Tab -->
            <div id="tagsTab" class="tab-content">
                <h2 style="margin-top: 0;">🏷️ Tests by Tags</h2>
                <p style="color: #666; font-size: 13px; margin-bottom: 15px;">Test categorization by tags</p>
                
                ${
									Object.keys(tagStats).length > 0
										? `
                <div class="module-grid">
                    ${Object.entries(tagStats)
											.sort((a, b) => b[1].total - a[1].total)
											.map(([tag, stats]) => {
												const tagPassRate = stats.total > 0 ? ((stats.passed / stats.total) * 100).toFixed(1) : 0;

												// Calculate 5-day trend from history
												// Get current tests with this tag to track their history
												const currentTagTests = tests.filter((test) => {
													const testTags = extractTags(test.suite);
													return testTags.includes(tag);
												});

												const last5Days = history.slice(-5);
												const tagHistory = last5Days.map((run) => {
													let tagPassed = 0;
													let tagFailed = 0;
													let tagDuration = 0;

													// Get all tests from moduleStats in this run
													const allHistoricalTests = [];
													if (run.stats?.moduleStats) {
														Object.values(run.stats.moduleStats).forEach((moduleStat) => {
															if (moduleStat.tests) {
																allHistoricalTests.push(...moduleStat.tests);
															}
														});
													}

													// Find each current tag test in this historical run
													currentTagTests.forEach((currentTest) => {
														const historicalTest = allHistoricalTests.find((t) => t.name === currentTest.name);
														if (historicalTest) {
															// Determine final status: if test has results array, check last result
															let finalStatus = historicalTest.status;
															if (
																historicalTest.results &&
																Array.isArray(historicalTest.results) &&
																historicalTest.results.length > 0
															) {
																// Last result is the final outcome
																const lastResult = historicalTest.results[historicalTest.results.length - 1];
																finalStatus = lastResult.status || historicalTest.status;
															}
															// If test passed (even after retry), count as passed
															if (finalStatus === "passed") {
																tagPassed++;
															} else if (finalStatus === "skipped") {
																// Skip skipped tests in history count
															} else {
																tagFailed++;
															}
															tagDuration += historicalTest.duration || 0;
														}
													});

													// Use formatDateByConfig for consistent date formatting
													const date = formatDateByConfig(run.timestamp, false);

													return { date, passed: tagPassed, failed: tagFailed, duration: tagDuration };
												});

												return `
                        <div class="module-card">
                            <h3>${tag}</h3>
                            <div class="progress-bar" style="margin: 10px 0;">
                                <div class="progress-fill" style="width: ${tagPassRate}%; background: ${getPassRateGradient(tagPassRate)};"></div>
                            </div>
                            <div class="module-stats">
                                <div class="module-stat">
                                    <div class="module-stat-value">${stats.total}</div>
                                    <div class="module-stat-label">Total</div>
                                </div>
                                <div class="module-stat">
                                    <div class="module-stat-value" style="color: #10b981;">${stats.passed}</div>
                                    <div class="module-stat-label">Passed</div>
                                </div>
                                <div class="module-stat">
                                    <div class="module-stat-value" style="color: #ef4444;">${stats.failed}</div>
                                    <div class="module-stat-label">Failed</div>
                                </div>
                            </div>
                            ${
															tagHistory.length > 0
																? `
                            <div style="margin-top: 12px; padding-top: 12px; border-top: 1px solid #e5e7eb;">
                                <div style="font-size: 10px; color: #6b7280; margin-bottom: 6px; font-weight: 600;">📅 Last ${tagHistory.length} Day${tagHistory.length > 1 ? "s" : ""}</div>
                                <div style="display: flex; flex-direction: column; gap: 4px;">
                                    ${tagHistory
																			.map(
																				(day) => `
                                        <div style="display: flex; gap: 6px; font-size: 9px; padding: 4px 6px; background: #f9fafb; border-radius: 4px; align-items: center;">
                                            <div style="min-width: 45px; font-weight: 600; color: #374151;">${day.date}</div>
                                            <div style="display: flex; gap: 8px; flex: 1; align-items: center;">
                                                <span style="color: #10b981; font-weight: 600;">✅ ${day.passed}</span>
                                                <span style="color: #ef4444; font-weight: 600;">❌ ${day.failed}</span>
                                                <span style="color: ${primaryColor}; font-weight: 600;">⏱️ ${formatDuration(day.duration)}</span>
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
                        </div>
                    `;
											})
											.join("")}
                </div>
                `
										: `
                <div class="empty-state">
                    <div style="font-size: 48px;">🏷️</div>
                    <h3>No Tags Found</h3>
                    <p>Add tags to your tests using @tagName syntax</p>
                </div>
                `
								}
            </div>
            
            <!-- Analytics Tab -->
            <div id="analyticsTab" class="tab-content ${defaultTab === "analytics" ? "active" : ""}">
                <h2 style="margin-top: 0;">📈 Test Analytics & Performance</h2>
                <p style="color: #666; font-size: 12px; margin-bottom: 15px;">Analyze test stability, performance trends, and execution patterns</p>
                
                <!-- Filter Dropdown -->
                <div style="margin-bottom: 15px; display: flex; gap: 10px; align-items: center;">
                    <label style="font-size: 12px; font-weight: 600; color: #374151;">Filter:</label>
                    <select id="analyticsFilter" onchange="window.filterAnalytics()" style="padding: 8px 12px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 12px; cursor: pointer;">
                        <option value="all">All Tests</option>
                        <option value="broken">🔴 Broken (Last 3 runs failed)</option>
                        <option value="flaky">⚠️ Flaky (Unstable in last 5 runs)</option>
                        <option value="regressed">📉 Regressed (Previous run passed, last run failed)</option>
                        <option value="recovered">✅ Recovered (Previous run failed, last run passed)</option>
                        <option value="slowest">🐢 Slowest Tests (by avg duration)</option>
                        <option value="fastest">⚡ Fastest Tests (by avg duration)</option>
                    </select>
                    <button onclick="document.getElementById('analyticsFilter').value='all'; window.filterAnalytics();" style="padding: 8px 12px; background: #f3f4f6; border: 1px solid #d1d5db; border-radius: 6px; font-size: 12px; cursor: pointer;">Clear</button>
                </div>
                
                <!-- Analytics Table -->
                <table class="data-table" id="analyticsTable" style="font-size: 11px;">
                    <thead>
                        <tr>
                            <th style="width: 35%;">Test Name</th>
                            <th>Status</th>
                            <th>Stability</th>
                            <th>Last Run</th>
                            <th>Avg Duration</th>
                            <th>Min / Max</th>
                            <th>Total Runs</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${testAnalytics
													.sort((a, b) => b.avgDuration - a.avgDuration) // Default: slowest first
													.map((test) => {
														let statusClass = "error";
														let statusDisplay = "❌ Fail";

														if (test.lastStatus === "passed") {
															statusClass = "success";
															statusDisplay = "✅ Pass";
														} else if (test.lastStatus === "skipped") {
															statusClass = "info";
															statusDisplay = "⏭️ Skip";
														}

														let stabilityBadge = "";
														let stabilityClass = "info";

														switch (test.stability) {
															case "broken":
																stabilityBadge = "🔴 Broken";
																stabilityClass = "error";
																break;
															case "flaky":
																stabilityBadge = "⚠️ Flaky";
																stabilityClass = "warning";
																break;
															case "regressed":
																stabilityBadge = "📉 Regressed";
																stabilityClass = "error";
																break;
															case "recovered":
																stabilityBadge = "✅ Recovered";
																stabilityClass = "success";
																break;
															default:
																stabilityBadge = "✓ Stable";
																stabilityClass = "info";
														}

														const module = extractModule(test.filePath);

														return `
                        <tr data-stability="${test.stability}" onclick="window.goToTestInAllTests('${test.name.replace(/'/g, "\\'")}')" style="cursor: pointer;" title="Click to view test details">
                            <td style="font-size: 11px;">
                                <div style="font-weight: 500; margin-bottom: 2px;">${test.name}</div>
                                <div style="color: #9ca3af; font-size: 10px;">${module}</div>
                            </td>
                            <td><span class="badge ${statusClass}" style="font-size: 10px;">${statusDisplay}</span></td>
                            <td>
                                <span class="badge ${stabilityClass}" style="font-size: 10px;">${stabilityBadge}</span>
                                ${test.stabilityNote ? `<div style="color: #9ca3af; font-size: 9px; margin-top: 2px;">${test.stabilityNote}</div>` : ""}
                            </td>
                            <td style="font-size: 11px;">${formatDuration(test.lastDuration)}</td>
                            <td style="font-size: 11px; font-weight: 600; color: ${primaryColor};">${formatDuration(test.avgDuration)}</td>
                            <td style="font-size: 10px; color: #6b7280;">${formatDuration(test.minDuration)} / ${formatDuration(test.maxDuration)}</td>
                            <td style="font-size: 11px; text-align: center;">${test.totalRuns || 1}</td>
                        </tr>
                        `;
													})
													.join("")}
                    </tbody>
                </table>
            </div>
            
            <!-- History Tab -->
            ${
							history.length > 0
								? `
            <div id="historyTab" class="tab-content">
                <h2 style="margin-top: 0;">📚 Test Execution History & Trends</h2>
                <p style="color: #666; font-size: 13px; margin-bottom: 20px;">Last ${CONFIG.history.maxUIReportHistory} test runs with trend analysis</p>
                
                ${
									enableCharts
										? `
                <div style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; margin-bottom: 30px;">
                    <!-- Pass Rate Trend Chart -->
                    <div style="background: white; border: 1px solid #e5e7eb; padding: 16px; border-radius: 8px; min-width: 0;">
                        <h3 style="font-size: 14px; margin-bottom: 10px; color: #374151;">📊 Pass Rate Trend</h3>
                        <canvas id="passRateChart" style="max-height: 220px; width: 100% !important;"></canvas>
                    </div>
                    <!-- Execution Time Trend Chart -->
                    <div style="background: white; border: 1px solid #e5e7eb; padding: 16px; border-radius: 8px; min-width: 0;">
                        <h3 style="font-size: 14px; margin-bottom: 10px; color: #374151;">⏱️ Execution Time Trend</h3>
                        <canvas id="executionTimeChart" style="max-height: 220px; width: 100% !important;"></canvas>
                    </div>
                    <!-- Failures Trend Chart -->
                    <div style="background: white; border: 1px solid #e5e7eb; padding: 16px; border-radius: 8px; min-width: 0;">
                        <h3 style="font-size: 14px; margin-bottom: 10px; color: #374151;">❌ Failures Trend</h3>
                        <canvas id="failuresChart" style="max-height: 220px; width: 100% !important;"></canvas>
                    </div>
                    <!-- Retries Trend Chart -->
                    <div style="background: white; border: 1px solid #e5e7eb; padding: 16px; border-radius: 8px; min-width: 0;">
                        <h3 style="font-size: 14px; margin-bottom: 10px; color: #374151;">🔄 Retries Trend</h3>
                        <canvas id="retriesChart" style="max-height: 220px; width: 100% !important;"></canvas>
                    </div>
                </div>
                `
										: ""
								}
                
                <h3 style="font-size: 18px; margin-bottom: 15px; color: #374151;">📋 Execution History Table</h3>
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>Run Date</th>
                            <th>Tests</th>
                            <th>Passed</th>
                            <th>Failed</th>
                            <th>Skipped</th>
                            <th>Pass Rate</th>
                            <th>Duration</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${history
													.slice()
													.reverse()
													.slice(0, 10)
													.map((run, index) => {
														const isCurrentRun = index === 0;
														// Use formatDateByConfig for consistent date formatting
														const runDate = formatDateByConfig(run.timestamp, showTimestamps);
														const runPassRate =
															run.stats.summary.tests > 0
																? ((run.stats.summary.passed / run.stats.summary.tests) * 100).toFixed(1)
																: 0;
														const runDuration = run.stats.summary.duration || 0;

														return `
                            <tr class="${isCurrentRun ? "current-run" : ""}" style="${isCurrentRun ? "background: #eff6ff;" : ""}">
                                <td>
                                    ${isCurrentRun ? "🟢 " : ""}${runDate}
                                    ${isCurrentRun ? '<span class="badge info">Current</span>' : ""}
                                </td>
                                <td>${run.stats.summary.tests || 0}</td>
                                <td style="color: #16a34a; font-weight: 600;">${run.stats.summary.passed || 0}</td>
                                <td style="color: #dc2626; font-weight: 600;">${run.stats.summary.failed || 0}</td>
                                <td style="color: ${secondaryColor}; font-weight: 600;">${run.stats.summary.skipped || 0}</td>
                                <td><strong>${runPassRate}%</strong></td>
                                <td>${formatDuration(runDuration)}</td>
                            </tr>
                        `;
													})
													.join("")}
                    </tbody>
                </table>
            </div>
            `
								: ""
						}
        </div>
    </div>
    
    <!-- Chart.js CDN -->
    ${enableCharts ? `<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>` : ""}
    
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
        // Prepare history data for charts
        const historyData = ${JSON.stringify(
					history
						.slice()
						.reverse()
						.slice(0, 10)
						.map((run) => {
							const runDuration = run.stats.summary.duration || 0;
							const passRate =
								run.stats.summary.tests > 0
									? ((run.stats.summary.passed / run.stats.summary.tests) * 100).toFixed(1)
									: 0;
							return {
								timestamp: run.timestamp,
								tests: run.stats.summary.tests || 0,
								passed: run.stats.summary.passed || 0,
								failed: run.stats.summary.failed || 0,
								skipped: run.stats.summary.skipped || 0,
								passRate: parseFloat(passRate),
								duration: runDuration,
								retries: run.stats.totalRetries || 0,
							};
						})
				)};
        
        // Initialize charts when history tab is shown
        // Theme-aware Chart.js colors. document.body carries 'data-unified-theme'
        // when this report is embedded (via iframe) inside the unified report;
        // Chart.js renders to a <canvas>, so CSS alone cannot re-tint its pixels.
        function getChartThemeColors() {
            const isDark = document.body.getAttribute('data-unified-theme') === 'dark';
            return isDark
                ? { tick: '#cbd5e1', grid: 'rgba(148, 163, 184, 0.18)', legend: '#e2e8f0' }
                : { tick: '#6b7280', grid: 'rgba(107, 114, 128, 0.1)', legend: '#374151' };
        }

        function applyChartThemeColors(chart) {
            if (!chart || !chart.options) return;
            const colors = getChartThemeColors();
            if (chart.options.plugins && chart.options.plugins.legend && chart.options.plugins.legend.labels) {
                chart.options.plugins.legend.labels.color = colors.legend;
            }
            ['x', 'y'].forEach(function (axis) {
                if (chart.options.scales && chart.options.scales[axis]) {
                    chart.options.scales[axis].ticks = Object.assign({}, chart.options.scales[axis].ticks, { color: colors.tick });
                    chart.options.scales[axis].grid = Object.assign({}, chart.options.scales[axis].grid, { color: colors.grid });
                }
            });
            chart.update('none');
        }

        function refreshAllChartThemes() {
            ['passRateChart', 'executionTimeChart', 'failuresChart', 'retriesChart'].forEach(function (id) {
                const ctx = document.getElementById(id);
                if (ctx && ctx.chartInstance) {
                    applyChartThemeColors(ctx.chartInstance);
                }
            });
        }

        (function observeUnifiedThemeForCharts() {
            try {
                new MutationObserver(function (mutations) {
                    if (mutations.some(function (m) { return m.attributeName === 'data-unified-theme'; })) {
                        refreshAllChartThemes();
                    }
                }).observe(document.body, { attributes: true, attributeFilter: ['data-unified-theme'] });
            } catch (e) {
                // noop - MutationObserver unavailable in some sandboxed contexts
            }
        })();

        function initializeCharts() {
            const enableCharts = ${enableCharts};
            if (!enableCharts || historyData.length < 2) return;
            const chartThemeColors = getChartThemeColors();
            
            // Use formatDateByConfig for consistent date formatting
            const formatDateByConfig = (dateObj) => {
				if (!dateObj) return "";
				const date = new Date(dateObj);
				const timezone = ${JSON.stringify(CONFIG.general?.timezone || "UTC")};
				const dateFormat = ${JSON.stringify(dateFormat)};
				
				let options = { timeZone: timezone };
				
				switch (dateFormat) {
					case "iso":
						options = { ...options, year: "numeric", month: "2-digit", day: "2-digit" };
						return date.toLocaleDateString("en-CA", options);
					case "us":
						options = { ...options, year: "numeric", month: "2-digit", day: "2-digit" };
						return date.toLocaleDateString("en-US", options);
					case "eu":
						options = { ...options, year: "numeric", month: "2-digit", day: "2-digit" };
						return date.toLocaleDateString("en-GB", options);
					default: // locale
						options = { ...options, month: "short", day: "numeric" };
						return date.toLocaleDateString("en-US", options);
				}
			};
            const labels = historyData.map(d => formatDateByConfig(d.timestamp));
            
            // Pass Rate Chart
            const passRateCtx = document.getElementById('passRateChart');
            if (passRateCtx && !passRateCtx.chartInstance) {
                passRateCtx.chartInstance = new Chart(passRateCtx, {
                    type: 'line',
                    data: {
                        labels: labels,
                        datasets: [{
                            label: 'Pass Rate (%)',
                            data: historyData.map(d => d.passRate),
                            borderColor: '#10b981',
                            backgroundColor: 'rgba(16, 185, 129, 0.1)',
                            tension: 0.4,
                            fill: true
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: true,
                        plugins: {
                            legend: { display: false, labels: { color: chartThemeColors.legend } }
                        },
                        scales: {
                            x: {
                                ticks: { color: chartThemeColors.tick },
                                grid: { color: chartThemeColors.grid }
                            },
                            y: { 
                                beginAtZero: true,
                                max: 100,
                                ticks: {
                                    color: chartThemeColors.tick,
                                    callback: function(value) {
                                        return value + '%';
                                    }
                                },
                                grid: { color: chartThemeColors.grid }
                            }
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
                            label: 'Duration (ms)',
                            data: historyData.map(d => d.duration),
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
                            legend: { display: false, labels: { color: chartThemeColors.legend } }
                        },
                        scales: {
                            x: {
                                ticks: { color: chartThemeColors.tick },
                                grid: { color: chartThemeColors.grid }
                            },
                            y: {
                                beginAtZero: true,
                                ticks: { color: chartThemeColors.tick },
                                grid: { color: chartThemeColors.grid }
                            }
                        }
                    }
                });
            }
            
            // Failures Chart
            const failuresCtx = document.getElementById('failuresChart');
            if (failuresCtx && !failuresCtx.chartInstance) {
                failuresCtx.chartInstance = new Chart(failuresCtx, {
                    type: 'bar',
                    data: {
                        labels: labels,
                        datasets: [{
                            label: 'Failed Tests',
                            data: historyData.map(d => d.failed),
                            backgroundColor: '#ef4444'
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: true,
                        plugins: {
                            legend: { display: false, labels: { color: chartThemeColors.legend } }
                        },
                        scales: {
                            x: {
                                ticks: { color: chartThemeColors.tick },
                                grid: { color: chartThemeColors.grid }
                            },
                            y: { 
                                beginAtZero: true,
                                ticks: { stepSize: 1, color: chartThemeColors.tick },
                                grid: { color: chartThemeColors.grid }
                            }
                        }
                    }
                });
            }
            
            // Retries Chart
            const retriesCtx = document.getElementById('retriesChart');
            if (retriesCtx && !retriesCtx.chartInstance) {
                retriesCtx.chartInstance = new Chart(retriesCtx, {
                    type: 'bar',
                    data: {
                        labels: labels,
                        datasets: [{
                            label: 'Test Retries',
                            data: historyData.map(d => d.retries),
                            backgroundColor: '#3b82f6'
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: true,
                        plugins: {
                            legend: { display: false, labels: { color: chartThemeColors.legend } }
                        },
                        scales: {
                            x: {
                                ticks: { color: chartThemeColors.tick },
                                grid: { color: chartThemeColors.grid }
                            },
                            y: { 
                                beginAtZero: true,
                                ticks: { stepSize: 1, color: chartThemeColors.tick },
                                grid: { color: chartThemeColors.grid }
                            }
                        }
                    }
                });
            }
        }
        
        // Tab Switching
        window.switchTab = function(tabName, clickedButton) {
            const allTabs = document.querySelectorAll('.tab-content');
            allTabs.forEach(tab => tab.classList.remove('active'));
            
            const allButtons = document.querySelectorAll('.tab-button');
            allButtons.forEach(btn => btn.classList.remove('active'));
            
            const selectedTab = document.getElementById(tabName + 'Tab');
            if (selectedTab) {
                selectedTab.classList.add('active');
            }
            
            // Activate the clicked button
            if (clickedButton) {
                clickedButton.classList.add('active');
            } else {
                // If no button provided, find it by data-tab
                const btn = document.querySelector('.tab-button[data-tab="' + tabName + '"]');
                if (btn) {
                    btn.classList.add('active');
                }
            }
            
            // Initialize charts if history tab is selected
            if (tabName === 'history' && typeof historyData !== 'undefined' && historyData.length > 1) {
                setTimeout(initializeCharts, 100);
            }
        };
        
        // Attach click listeners to all tab buttons (runs immediately since script is at end of body)
        document.querySelectorAll('.tab-button').forEach(button => {
            button.addEventListener('click', function(e) {
                e.preventDefault();
                const tabName = this.getAttribute('data-tab');
                if (tabName) {
                    window.switchTab(tabName, this);
                }
            });
        });
        
        // Toggle Test Steps
        window.toggleTestSteps = function(row, index) {
            const detailsRow = document.getElementById('testSteps' + index);
            const icon = row.querySelector('.expand-icon');
            
            if (detailsRow && detailsRow.style.display === 'none') {
                detailsRow.style.display = 'table-row';
                detailsRow.classList.add('user-expanded'); // Mark as expanded
                if (icon) {
                    icon.classList.add('expanded');
                }
                row.classList.add('expanded-row');
            } else if (detailsRow) {
                detailsRow.style.display = 'none';
                detailsRow.classList.remove('user-expanded'); // Mark as collapsed
                if (icon) {
                    icon.classList.remove('expanded');
                }
                row.classList.remove('expanded-row');
            }
        };
        
        // Filter Tests (works with suite grouping)
        document.getElementById('testsFilter')?.addEventListener('input', function(e) {
            const filterValue = e.target.value.toLowerCase();
            const testsTab = document.getElementById('testsTab');
            if (!testsTab) return;
            
            // Get status filter
            const statusFilter = document.getElementById('testsStatusFilter');
            const selectedStatus = statusFilter ? statusFilter.value : 'all';
            
            // Get all details (suites)
            const allDetails = testsTab.querySelectorAll('details');
            
            allDetails.forEach(details => {
                // Get suite name from summary
                const summary = details.querySelector('summary');
                const suiteName = summary ? summary.textContent.toLowerCase() : '';
                const suiteMatches = filterValue === '' || suiteName.includes(filterValue);
                
                // Get all test rows in this suite
                const testRows = details.querySelectorAll('tr.test-row-expandable');
                let hasVisibleTests = false;
                
                testRows.forEach(row => {
                    // Check text match
                    const searchText = row.getAttribute('data-search-text') || '';
                    const testMatches = filterValue === '' || searchText.includes(filterValue);
                    
                    // Check status match
                    const rowStatus = row.getAttribute('data-status-type');
                    const statusMatches = selectedStatus === 'all' || selectedStatus === rowStatus;
                    
                    // Show test if BOTH text AND status match
                    const textMatch = suiteMatches || testMatches;
                    const matches = textMatch && statusMatches;
                    
                    // Show/hide test row
                    row.style.display = matches ? '' : 'none';
                    
                    if (matches) {
                        hasVisibleTests = true;
                    }
                    
                    // Also hide/show corresponding detail row (test steps)
                    const rowIndex = Array.from(row.parentElement.children).indexOf(row);
                    const nextRow = row.parentElement.children[rowIndex + 1];
                    if (nextRow && nextRow.id && nextRow.id.startsWith('testSteps')) {
                        nextRow.style.display = 'none'; // Keep hidden unless clicked
                    }
                });
                
                // Show/hide entire suite based on if any tests match
                details.style.display = hasVisibleTests || filterValue === '' ? '' : 'none';
            });
        });
        
        // Navigate to test in All Tests tab
        window.goToTestInAllTests = function(testName) {
            // Switch to All Tests tab
            const testsButton = document.querySelector('.tab-button[data-tab="tests"]');
            if (testsButton) {
                window.switchTab('tests', testsButton);
            }
            
            // Wait a bit for tab to render
            setTimeout(() => {
                const testsTab = document.getElementById('testsTab');
                if (!testsTab) return;
                
                // Find all test rows
                const allTestRows = testsTab.querySelectorAll('tr.test-row-expandable');
                
                allTestRows.forEach(row => {
                    const rowTestName = row.querySelector('td:first-child div:first-child')?.textContent?.trim();
                    
                    if (rowTestName === testName) {
                        // Find the parent details element (suite)
                        const parentDetails = row.closest('details');
                        if (parentDetails && !parentDetails.open) {
                            // Open the suite
                            parentDetails.open = true;
                        }
                        
                        // Scroll to the test row
                        row.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        
                        // Highlight the row briefly
                        row.style.backgroundColor = '#eff6ff';
                        setTimeout(() => {
                            row.style.backgroundColor = '';
                        }, 2000);
                        
                        // Click to open test steps
                        setTimeout(() => {
                            row.click();
                        }, 500);
                    }
                });
            }, 100);
        };
        
        window.clearTestsFilter = function() {
            const input = document.getElementById('testsFilter');
            if (input) {
                input.value = '';
                // Reset status filter too
                const statusFilter = document.getElementById('testsStatusFilter');
                if (statusFilter) {
                    statusFilter.value = 'all';
                }
                // Show all suites and tests
                const testsTab = document.getElementById('testsTab');
                if (testsTab) {
                    testsTab.querySelectorAll('details').forEach(details => {
                        details.style.display = '';
                    });
                    testsTab.querySelectorAll('tr.test-row-expandable').forEach(row => {
                        row.style.display = '';
                    });
                }
            }
        };
        
        // Filter tests by status (passed/failed)
        // Status filter removed (duplicate - see below for the working version)
        
        // Export tests to CSV or Excel
        window.exportTests = function(format) {
            if (!format) return;
            
            const testsTab = document.getElementById('testsTab');
            if (!testsTab) return;
            
            // Collect test data
            const exportData = [];
            
            testsTab.querySelectorAll('details').forEach(details => {
                // Get suite name from data attribute
                const suiteName = details.getAttribute('data-suite-name') || 'Unknown Suite';
                
                const testRows = details.querySelectorAll('tr.test-row-expandable');
                
                testRows.forEach(row => {
                    if (row.style.display === 'none') return; // Skip hidden rows
                    
                    const testNameDiv = row.querySelector('td:first-child > div:first-child');
                    const filePathDiv = row.querySelector('td:first-child > div[style*="monospace"]');
                    const tagBadges = row.querySelectorAll('td:first-child .tag-badge');
                    const tagsStr = Array.from(tagBadges).map((s) => s.textContent.trim()).filter(Boolean).join(', ');
                    
                    const testName = testNameDiv?.textContent.trim() || '';
                    const filePath = filePathDiv?.textContent.trim() || '';
                    
                    exportData.push({
                        description: suiteName,
                        test: testName + (filePath ? ' ' + filePath : ''),
                        tag: tagsStr || ''
                    });
                });
            });
            
            if (exportData.length === 0) {
                alert('No tests to export');
                return;
            }
            
            if (format === 'csv') {
                exportToCSV(exportData);
            } else if (format === 'excel') {
                exportToExcel(exportData);
            }
        };
        
        function exportToCSV(data) {
            const headers = ['Description', 'Test', 'Tag'];
            const rows = [headers.join(',')];
            
            data.forEach(row => {
                const esc = (v) => (v || '').replace(/"/g, '""');
                rows.push('"' + esc(row.description) + '","' + esc(row.test) + '","' + esc(row.tag) + '"');
            });
            
            const csvContent = rows.join('\\n');
            
            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = 'test-results-' + new Date().toISOString().split('T')[0] + '.csv';
            link.click();
        }
        
        function exportToExcel(data) {
            // Simple HTML table with UTF-8 BOM
            let excelContent = '\\uFEFF';
            excelContent += '<html><head><meta charset="UTF-8"><' + '/head><body>';
            excelContent += '<table border="1"><thead><tr>';
            excelContent += '<th>Description<' + '/th><th>Test<' + '/th><th>Tag<' + '/th>';
            excelContent += '<' + '/tr><' + '/thead><tbody>';
            
            data.forEach(row => {
                const tagEsc = (v) => (v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
                excelContent += '<tr>';
                excelContent += '<td>' + tagEsc(row.description) + '<' + '/td>';
                excelContent += '<td>' + tagEsc(row.test) + '<' + '/td>';
                excelContent += '<td>' + tagEsc(row.tag) + '<' + '/td>';
                excelContent += '<' + '/tr>';
            });
            
            excelContent += '<' + '/tbody><' + '/table><' + '/body><' + '/html>';
            
            const blob = new Blob([excelContent], { type: 'application/vnd.ms-excel;charset=utf-8' });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = 'test-results-' + new Date().toISOString().split('T')[0] + '.xls';
            link.click();
        }
        
        // Filter analytics table
        window.filterAnalytics = function() {
            const filterValue = document.getElementById('analyticsFilter').value;
            const table = document.getElementById('analyticsTable');
            const rows = table.querySelectorAll('tbody tr');
            
            // Store all test data for sorting
            const testData = Array.from(rows).map(row => {
                const stability = row.getAttribute('data-stability');
                const avgDurationText = row.cells[4].textContent.trim();
                const avgDuration = parseFloat(avgDurationText.replace('ms', '').replace('s', '')) * (avgDurationText.includes('s') && !avgDurationText.includes('ms') ? 1000 : 1);
                return { row, stability, avgDuration };
            });
            
            let filteredData = testData;
            
            // Filter based on selection
            if (filterValue === 'broken') {
                filteredData = testData.filter(item => item.stability === 'broken');
            } else if (filterValue === 'flaky') {
                filteredData = testData.filter(item => item.stability === 'flaky');
            } else if (filterValue === 'regressed') {
                filteredData = testData.filter(item => item.stability === 'regressed');
            } else if (filterValue === 'recovered') {
                filteredData = testData.filter(item => item.stability === 'recovered');
            } else if (filterValue === 'slowest') {
                filteredData = testData.sort((a, b) => b.avgDuration - a.avgDuration);
            } else if (filterValue === 'fastest') {
                filteredData = testData.sort((a, b) => a.avgDuration - b.avgDuration);
            }
            
            // Hide all rows first
            rows.forEach(row => row.style.display = 'none');
            
            // Show filtered rows
            filteredData.forEach(item => item.row.style.display = '');
        };
        
        // Show/Hide Video
        window.showVideo = function(elementId) {
            const element = document.getElementById(elementId);
            if (element) {
                if (element.style.display === 'none' || element.style.display === '') {
                    element.style.display = 'block';
                    // Scroll to video after a brief delay to allow rendering
                    setTimeout(() => {
                        element.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    }, 100);
                } else {
                    element.style.display = 'none';
                }
            }
        };
        
        // Show/Hide Screenshot
        window.showScreenshot = function(elementId) {
            const element = document.getElementById(elementId);
            if (element) {
                const isHidden = element.style.display === 'none';
                element.style.display = isHidden ? 'block' : 'none';
                
                // If showing screenshot, scroll to it after a brief delay to allow rendering
                if (isHidden) {
                    setTimeout(() => {
                        element.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        // Add extra scroll margin to ensure full visibility
                        window.scrollBy({ top: -20, behavior: 'smooth' });
                    }, 150);
                }
            }
        };
        
        window.showTraceInfo = function(elementId) {
            const element = document.getElementById(elementId);
            if (element) {
                const isHidden = element.style.display === 'none';
                element.style.display = isHidden ? 'block' : 'none';
                
                // If showing trace info, scroll to it after a brief delay to allow rendering
                if (isHidden) {
                    setTimeout(() => {
                        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }, 100);
                }
            }
        };
        
        // Filter Failed Tests
        document.getElementById('failedFilter')?.addEventListener('input', function(e) {
            const filterValue = e.target.value.toLowerCase();
            const failedTab = document.getElementById('failedTab');
            if (!failedTab) return;
            
            const allTests = failedTab.querySelectorAll('[data-search-text]');
            allTests.forEach(testDiv => {
                const searchText = testDiv.getAttribute('data-search-text') || '';
                testDiv.style.display = searchText.includes(filterValue) ? '' : 'none';
            });
        });
        
        window.clearFailedFilter = function() {
            const input = document.getElementById('failedFilter');
            if (input) {
                input.value = '';
                input.dispatchEvent(new Event('input'));
            }
        };
        
        // Filter Skipped Tests
        document.getElementById('skippedFilter')?.addEventListener('input', function(e) {
            const filterValue = e.target.value.toLowerCase();
            const skippedTab = document.getElementById('skippedTab');
            if (!skippedTab) return;
            
            const allTests = skippedTab.querySelectorAll('[data-search-text]');
            allTests.forEach(testDiv => {
                const searchText = testDiv.getAttribute('data-search-text') || '';
                testDiv.style.display = searchText.includes(filterValue) ? '' : 'none';
            });
        });
        
        window.clearSkippedFilter = function() {
            const input = document.getElementById('skippedFilter');
            if (input) {
                input.value = '';
                input.dispatchEvent(new Event('input'));
            }
        };
        
        // Filter Tests by Status
        window.filterTestsByStatus = function(status) {
            const testsTab = document.getElementById('testsTab');
            if (!testsTab) return;
            
            // Get ALL test rows
            const allTestRows = testsTab.querySelectorAll('tr.test-row-expandable');
            
            allTestRows.forEach((row, index) => {
                const rowStatus = row.getAttribute('data-status-type');
                const shouldShow = (status === 'all' || status === rowStatus);
                
                // Show/hide the test row
                row.style.display = shouldShow ? '' : 'none';
                
                // Find and hide/show the corresponding details row by ID
                const detailsRow = document.getElementById('testSteps' + index);
                if (detailsRow) {
                    if (!shouldShow) {
                        // Test is hidden - hide details too
                        detailsRow.style.display = 'none';
                    }
                    // If test is shown, leave details as is (user controls expand/collapse)
                }
            });
        };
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

// Main function
function main() {
	// Create report directory
	if (!fs.existsSync(REPORT_DIR)) {
		fs.mkdirSync(REPORT_DIR, { recursive: true });
	}

	// Read test results
	const results = readTestResults();
	if (!results || !results.results) {
		console.error("❌ UI Report: No test results found");
		process.exit(1);
	}

	// Read custom test data (detailed steps from custom reporter)
	const customTestData = readCustomTestData();

	// Calculate stats
	const stats = calculateStats(results.results);

	// Read history
	const history = readHistory();

	// Read API logs
	const apiLogs = readApiLogs();
	const securityLogs = readSecurityLogs();

	// Generate HTML - include current run in history for display purposes
	const timestamp = new Date().toISOString();
	// Temporarily add current run to history so it appears in the report
	// NOTE: generateHtmlReport will use historyWithCurrent for display, but generateAIInsights will use history (without current) for comparison
	const historyWithCurrent = [...history, { timestamp, stats, totalRetries: stats.totalRetries || 0 }];
	let html = generateHtmlReport(stats, historyWithCurrent, timestamp, apiLogs, securityLogs, customTestData);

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

		console.log(`✅ UI Report: Generated successfully (${(fileStats.size / 1024).toFixed(1)} KB)`);
	} catch (error) {
		console.error("❌ Failed to write UI report:", error.message);
		process.exit(1);
	}

	// Update history
	history.push({
		timestamp,
		stats,
		totalRetries: stats.totalRetries || 0,
	});

	// Keep only last N runs or within retention days (configurable)
	const maxHistory = CONFIG.history.maxUIReportHistory;
	const retentionDays = CONFIG.history.retentionDays;
	const cutoffDate = new Date();
	cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

	const filteredHistory = history
		.filter((run) => {
			const runDate = new Date(run.timestamp);
			return runDate >= cutoffDate;
		})
		.slice(-maxHistory);

	saveHistory(filteredHistory);
}

// Run
main();
