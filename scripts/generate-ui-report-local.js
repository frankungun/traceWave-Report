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
const { loadConfig } = require("./reportConfig");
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
	// Format: "chromium > financeHub\vendorSetup.spec.ts > Vendor Setup @financehub @vendor"
	const parts = suiteString.split(" > ");
	if (parts.length >= 3) {
		// Get the describe block name (last part before tags)
		const suiteName = parts[2].split("@")[0].trim();
		return suiteName;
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

	// Generate HTML
	let html = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0, user-scalable=yes">
    <title>${CONFIG.general.reportTitle} - Local & Light Mode</title>
    <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 640 480'%3E%3Cellipse cx='80' cy='60' rx='55' ry='45' fill='%23e9b00f'/%3E%3Cellipse cx='350' cy='60' rx='50' ry='50' fill='%23e9b00f'/%3E%3Cellipse cx='135' cy='160' rx='45' ry='35' fill='%23e9b00f'/%3E%3Cellipse cx='243' cy='160' rx='40' ry='30' fill='%23e9b00f'/%3E%3Cellipse cx='353' cy='160' rx='40' ry='30' fill='%23e9b00f'/%3E%3Cellipse cx='570' cy='160' rx='50' ry='35' fill='%23e9b00f'/%3E%3Cellipse cx='260' cy='230' rx='35' ry='25' fill='%23e9b00f'/%3E%3Cellipse cx='365' cy='230' rx='35' ry='25' fill='%23e9b00f'/%3E%3Cellipse cx='445' cy='230' rx='35' ry='25' fill='%23e9b00f'/%3E%3Cellipse cx='535' cy='230' rx='35' ry='25' fill='%23e9b00f'/%3E%3Cellipse cx='195' cy='280' rx='30' ry='20' fill='%23e9b00f'/%3E%3Cellipse cx='273' cy='280' rx='25' ry='20' fill='%23e9b00f'/%3E%3Cellipse cx='355' cy='280' rx='25' ry='20' fill='%23e9b00f'/%3E%3Cellipse cx='505' cy='280' rx='30' ry='20' fill='%23e9b00f'/%3E%3Cellipse cx='215' cy='310' rx='25' ry='18' fill='%23e9b00f'/%3E%3Cellipse cx='285' cy='310' rx='20' ry='15' fill='%23e9b00f'/%3E%3Cellipse cx='420' cy='310' rx='25' ry='18' fill='%23e9b00f'/%3E%3Cellipse cx='485' cy='310' rx='25' ry='18' fill='%23e9b00f'/%3E%3Cellipse cx='230' cy='340' rx='20' ry='15' fill='%23e9b00f'/%3E%3Cellipse cx='350' cy='340' rx='20' ry='15' fill='%23e9b00f'/%3E%3Cellipse cx='415' cy='340' rx='20' ry='15' fill='%23e9b00f'/%3E%3Cellipse cx='350' cy='365' rx='18' ry='12' fill='%23e9b00f'/%3E%3C/svg%3E">
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif;
            background: linear-gradient(135deg, ${primaryColor} 0%, ${primaryColorDark} 100%);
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
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>
                ${
									CONFIG.branding?.logoUrl
										? `<img src="${CONFIG.branding.logoUrl}" alt="Logo" class="header-logo" style="width: 32px; height: 32px; object-fit: contain;">`
										: `<svg class="header-logo" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480">
                        <ellipse cx="80" cy="60" rx="55" ry="45" fill="#e9b00f"/>
                        <ellipse cx="350" cy="60" rx="50" ry="50" fill="#e9b00f"/>
                        <ellipse cx="135" cy="160" rx="45" ry="35" fill="#e9b00f"/>
                        <ellipse cx="243" cy="160" rx="40" ry="30" fill="#e9b00f"/>
                        <ellipse cx="353" cy="160" rx="40" ry="30" fill="#e9b00f"/>
                        <ellipse cx="570" cy="160" rx="50" ry="35" fill="#e9b00f"/>
                        <ellipse cx="260" cy="230" rx="35" ry="25" fill="#e9b00f"/>
                        <ellipse cx="365" cy="230" rx="35" ry="25" fill="#e9b00f"/>
                        <ellipse cx="445" cy="230" rx="35" ry="25" fill="#e9b00f"/>
                        <ellipse cx="535" cy="230" rx="35" ry="25" fill="#e9b00f"/>
                        <ellipse cx="195" cy="280" rx="30" ry="20" fill="#e9b00f"/>
                        <ellipse cx="273" cy="280" rx="25" ry="20" fill="#e9b00f"/>
                        <ellipse cx="355" cy="280" rx="25" ry="20" fill="#e9b00f"/>
                        <ellipse cx="505" cy="280" rx="30" ry="20" fill="#e9b00f"/>
                        <ellipse cx="215" cy="310" rx="25" ry="18" fill="#e9b00f"/>
                        <ellipse cx="285" cy="310" rx="20" ry="15" fill="#e9b00f"/>
                        <ellipse cx="420" cy="310" rx="25" ry="18" fill="#e9b00f"/>
                        <ellipse cx="485" cy="310" rx="25" ry="18" fill="#e9b00f"/>
                        <ellipse cx="230" cy="340" rx="20" ry="15" fill="#e9b00f"/>
                        <ellipse cx="350" cy="340" rx="20" ry="15" fill="#e9b00f"/>
                        <ellipse cx="415" cy="340" rx="20" ry="15" fill="#e9b00f"/>
                        <ellipse cx="350" cy="365" rx="18" ry="12" fill="#e9b00f"/>
                    </svg>`
								}
                ${CONFIG.general.reportTitle}
                <span class="local-badge">🔧 Local & Light Mode</span>
            </h1>
            <p>Generated: ${timestamp} | Local & Lightweight mode for local development</p>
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
            <div class="stat-card" style="border-left-color: #3b82f6;">
                <h3>🔄 Retries</h3>
                <div class="value" style="color: #3b82f6;">${totalRetries}</div>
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
            <h2>🧪 All Tests</h2>
            
            <div class="filter-container">
                <input type="text" id="testFilter" class="filter-input" placeholder="🔍 Filter by test name, module, or tag...">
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

																				// Get custom test data (detailed steps from custom reporter)
																				const customData = Object.values(customTestData).find(
																					(data) => data.title === test.name
																				);
																				const detailedSteps = customData?.steps || [];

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
																				let retryAttempts = customData?.retryAttempts || [];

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
																				const testApiLog = apiLogs.find((log) => log.testName === test.name);
																				const failedApis = testApiLog?.failedApis || [];
																				const successfulApis = testApiLog?.successfulApis || [];

																				// Get console logs and separate Playwright actions from application logs
																				const consoleLogs = test.stdout || [];
																				const allSteps = consoleLogs.filter((log) => log.trim().length > 0);
																				const playwrightActions = [];
																				const applicationLogs = [];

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
															detailedSteps.length > 0
																? `
                                <details style="background: #f0fdf4; padding: 15px; border-radius: 8px; border: 1px solid #86efac; margin-top: 15px;">
                                    <summary style="cursor: pointer; font-weight: 600; color: #15803d; font-size: 14px; user-select: none; margin-bottom: 10px;">
                                        🎬 Playwright Actions (${detailedSteps.filter((s) => s.category === "pw:api" && !s.name.match(/Query count|Scroll into view|Bring to front/i)).length})
                                    </summary>
                                    <div style="max-height: 400px; overflow-y: auto;">
                                        ${detailedSteps
																					.filter((step) => {
																						if (step.category !== "pw:api") return false;
																						if (step.status === "failed") return true;
																						const isQueryCount = step.name.match(/Query count/i);
																						const isScroll = step.name.match(/Scroll into view/i);
																						const isBringToFront = step.name.match(/Bring to front/i);
																						const isShortWait =
																							step.name.match(/Wait for (selector|timeout)/i) && step.duration < 1000;
																						return !(isQueryCount || isScroll || isBringToFront || isShortWait);
																					})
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
                                </details>
                            `
																: ""
														}
                            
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
                                                        <span style="background: ${methodColor}; color: white; padding: 2px 8px; border-radius: 4px; font-size: 10px; font-weight: 600;">${api.method || "N/A"}</span>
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
                                                        <span style="background: ${methodColor}; color: white; padding: 2px 8px; border-radius: 4px; font-size: 10px; font-weight: 600;">${api.method || "N/A"}</span>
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
                        if (summary.textContent.includes('Why Test Failed')) {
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
</body>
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
