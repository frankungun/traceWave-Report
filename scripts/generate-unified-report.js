#!/usr/bin/env node

/**
 * traceWave Unified Test Report
 * Combines UI Tests and API Tests in a single tabbed interface
 */

const fs = require("fs");
const { emojiIconScript } = require("./theme/emoji-icons");
const path = require("path");
const { loadConfig } = require("./reportConfig");
const { processHtmlForReport } = require("./utils/emojiNormalizer");
const cockpit = require("./theme/cockpit-theme");
const { buildOverview, overviewCss } = require("./theme/overview-data");

// Load configuration
const CONFIG = loadConfig();

// Minification functions (revert-safe: can be disabled via config)
const ENABLE_MINIFICATION = CONFIG.optimization?.enableMinification !== false; // Default: true, can be disabled via config

// Minify HTML (removes whitespace, comments, but preserves functionality)
function minifyHtml(html) {
	if (!ENABLE_MINIFICATION) return html;

	// Protect script and style tags completely from minification
	const protectedBlocks = [];
	let blockIndex = 0;

	// Use a unique marker that won't appear in normal content
	const MARKER_PREFIX = "___PROTECTED_BLOCK_";
	const MARKER_SUFFIX = "___";

	// Replace entire script and style tags (including tags themselves) with placeholders
	const protectedHtml = html.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, (match) => {
		const placeholder = MARKER_PREFIX + blockIndex + MARKER_SUFFIX;
		protectedBlocks[blockIndex] = match;
		blockIndex++;
		return placeholder;
	});

	// Minify the protected HTML (only the parts outside script/style)
	let minified = protectedHtml
		// Remove HTML comments (but keep conditional comments)
		.replace(/<!--(?!\[if)[\s\S]*?-->/g, "")
		// Remove whitespace between tags
		.replace(/>\s+</g, "><")
		// Remove leading/trailing whitespace in lines
		.replace(/^\s+|\s+$/gm, "")
		// Collapse multiple spaces to single space
		.replace(/\s{2,}/g, " ")
		.trim();

	// Restore protected blocks (in reverse order to avoid conflicts)
	for (let i = protectedBlocks.length - 1; i >= 0; i--) {
		const placeholder = MARKER_PREFIX + i + MARKER_SUFFIX;
		minified = minified.replace(placeholder, protectedBlocks[i]);
	}

	return minified;
}

// Minify CSS (removes whitespace, comments)
function minifyCss(css) {
	if (!ENABLE_MINIFICATION) return css;

	return (
		css
			// Remove CSS comments
			.replace(/\/\*[\s\S]*?\*\//g, "")
			// Remove whitespace
			.replace(/\s+/g, " ")
			// Remove whitespace around specific characters
			.replace(/\s*([{}:;,])\s*/g, "$1")
			// Remove trailing semicolons before closing braces
			.replace(/;}/g, "}")
			.trim()
	);
}

// Minify JavaScript (removes whitespace, comments, but preserves functionality)
function minifyJs(js) {
	if (!ENABLE_MINIFICATION) return js;

	// Protect string literals before minification
	const stringPlaceholders = [];
	let placeholderIndex = 0;

	// Replace string literals with placeholders
	const protectedJs = js.replace(/(['"`])(?:(?=(\\?))\2.)*?\1/g, (match) => {
		const placeholder = `__STRING_${placeholderIndex}__`;
		stringPlaceholders[placeholderIndex] = match;
		placeholderIndex++;
		return placeholder;
	});

	// Minify the protected code
	let minified = protectedJs
		// Remove single-line comments (but preserve URLs and important patterns)
		.replace(/\/\/[^\n\r]*/g, "")
		// Remove multi-line comments
		.replace(/\/\*[\s\S]*?\*\//g, "")
		// Remove whitespace
		.replace(/\s+/g, " ")
		// Remove whitespace around operators (but be careful with regex)
		.replace(/\s*([=+\-*/%<>!&|?:;,{}()\[\]])\s*/g, "$1")
		// Remove trailing semicolons
		.replace(/;\s*}/g, "}")
		.trim();

	// Restore string literals
	stringPlaceholders.forEach((str, index) => {
		minified = minified.replace(`__STRING_${index}__`, str);
	});

	return minified;
}

// Optimize SVG (removes unnecessary whitespace)
function optimizeSvg(svg) {
	if (!ENABLE_MINIFICATION) return svg;

	return svg.replace(/\s+/g, " ").replace(/>\s+</g, "><").trim();
}

// Configuration
const UI_REPORT = "reports/ui-test-report/index.html";
const API_REPORT = "reports/api-logs-report/index.html";
const UNIFIED_REPORT_DIR = "reports/unified-report";

// Wait for a file to exist with retry and size stabilization check
function waitForFile(filePath, maxRetries = 120, delayMs = 500) {
	let lastSize = -1;
	let stableSizeCount = 0;
	const requiredStableChecks = 3; // File size must be stable for 3 checks (1.5 seconds)

	for (let i = 0; i < maxRetries; i++) {
		if (fs.existsSync(filePath)) {
			try {
				// Check file size
				const stats = fs.statSync(filePath);
				const currentSize = stats.size;

				if (currentSize > 1000) {
					// Check if file size is stable (not growing)
					if (currentSize === lastSize) {
						stableSizeCount++;
						if (stableSizeCount >= requiredStableChecks) {
							// File size stable - now validate content
							const content = fs.readFileSync(filePath, "utf-8");
							// Basic validation - check if it looks like HTML
							if (content.includes("<html") || content.includes("<!DOCTYPE")) {
								console.log(`   ✅ File stable and validated: ${(currentSize / 1024).toFixed(1)}KB`);
								return true;
							} else {
								console.log(`   Attempt ${i + 1}/${maxRetries}: File stable but invalid HTML`);
								stableSizeCount = 0; // Reset
							}
						} else {
							console.log(
								`   Attempt ${i + 1}/${maxRetries}: File size stable (${(currentSize / 1024).toFixed(1)}KB) - ${stableSizeCount}/${requiredStableChecks} checks`
							);
						}
					} else {
						// File is still growing
						if (lastSize > 0) {
							const growth = currentSize - lastSize;
							console.log(
								`   Attempt ${i + 1}/${maxRetries}: File growing: ${(currentSize / 1024).toFixed(1)}KB (+${(growth / 1024).toFixed(1)}KB)`
							);
						} else {
							console.log(`   Attempt ${i + 1}/${maxRetries}: File found: ${(currentSize / 1024).toFixed(1)}KB`);
						}
						stableSizeCount = 0;
						lastSize = currentSize;
					}
				} else {
					console.log(`   Attempt ${i + 1}/${maxRetries}: File too small (${currentSize} bytes)`);
					lastSize = currentSize;
					stableSizeCount = 0;
				}
			} catch (error) {
				console.log(`   Attempt ${i + 1}/${maxRetries}: Error reading file - ${error.message}`);
				stableSizeCount = 0;
			}
		} else {
			console.log(`   Attempt ${i + 1}/${maxRetries}: File not found`);
			lastSize = -1;
			stableSizeCount = 0;
		}
		// Synchronous sleep using busy-wait
		const start = Date.now();
		while (Date.now() - start < delayMs) {
			// Busy wait
		}
	}
	return false;
}

// Self-contained approach using data URIs for iframes
function encodeImageAsDataUri(imagePath) {
	try {
		if (!fs.existsSync(imagePath)) {
			return null;
		}
		const imageBuffer = fs.readFileSync(imagePath);
		const ext = path.extname(imagePath).toLowerCase();
		const mimeType = ext === ".png" ? "image/png" : ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : "image/png";
		return `data:${mimeType};base64,${imageBuffer.toString("base64")}`;
	} catch (error) {
		console.warn(`⚠️  Could not encode image: ${imagePath}`);
		return null;
	}
}

function embedScreenshots(html) {
	// Find all img tags with local file paths
	const imgRegex = /<img\s+([^>]*\s)?src=["']([^"']+)["']([^>]*)>/gi;

	return html.replace(imgRegex, (match, before, src, after) => {
		// Check if it's a local file path
		if (src.startsWith("C:\\") || src.startsWith("/") || src.startsWith(".")) {
			const dataUri = encodeImageAsDataUri(src);
			if (dataUri) {
				return `<img ${before || ""}src="${dataUri}"${after || ""}>`;
			}
		}
		return match;
	});
}

function encodeReportAsDataUri(htmlPath) {
	if (!fs.existsSync(htmlPath)) {
		return null;
	}
	let html = fs.readFileSync(htmlPath, "utf-8");

	// Embed screenshots as base64
	html = embedScreenshots(html);

	// Encode as base64 data URI
	const base64 = Buffer.from(html, "utf-8").toString("base64");
	return `data:text/html;base64,${base64}`;
}

function generateUnifiedReport() {
	// Create report directory
	if (!fs.existsSync(UNIFIED_REPORT_DIR)) {
		fs.mkdirSync(UNIFIED_REPORT_DIR, { recursive: true });
	}

	// Wait for UI report (up to 60 seconds for large files)
	console.log("⏳ Waiting for UI report...");
	if (!waitForFile(UI_REPORT)) {
		console.warn("⚠️  UI report not found or incomplete after 60 seconds");
	} else {
		console.log("✅ UI report found");
	}

	// Wait for API report (up to 60 seconds for large files 5MB+)
	console.log("⏳ Waiting for API report...");
	if (!waitForFile(API_REPORT)) {
		console.warn("⚠️  API report not found or incomplete after 60 seconds");
	} else {
		console.log("✅ API report found");
	}

	// Check if reports exist
	const hasUIReport = fs.existsSync(UI_REPORT);
	const hasAPIReport = fs.existsSync(API_REPORT);

	if (!hasUIReport && !hasAPIReport) {
		console.error("❌ No reports found to unify");
		process.exit(1);
	}

	// Read and embed reports as base64 (Blob URL approach - browser limit bypass)
	console.log("📦 Creating self-contained unified report using Base64 + Blob URLs...");

	const overview = buildOverview({
		hasUI: hasUIReport,
		hasAPI: hasAPIReport,
		uiHistoryPath: "reports/ui-test-report/history.json",
		apiHistoryPath: "reports/api-logs-report/history.json",
	});

	// Release Readiness + trends live on the UI report's own Overview (the page the report opens on).
	function injectReleaseReadiness(uiHtml) {
		const anchor = /(<div id="overviewTab"[^>]*>\s*<h2[^>]*>[^<]*<\/h2>)/;
		if (!anchor.test(uiHtml)) return uiHtml;
		return uiHtml.replace(anchor, (m) => `${m}<style>${overviewCss}</style>${overview.html}`);
	}

	let uiReportBase64 = null;
	let apiReportBase64 = null;

	if (hasUIReport) {
		let uiHtml = fs.readFileSync(UI_REPORT, "utf-8");
		// Minify HTML before encoding
		uiHtml = injectReleaseReadiness(uiHtml);
		uiHtml = minifyHtml(uiHtml);
		uiReportBase64 = Buffer.from(uiHtml, "utf-8").toString("base64");
		const originalSize = (fs.statSync(UI_REPORT).size / 1024).toFixed(0);
		const minifiedSize = (Buffer.byteLength(uiHtml, "utf-8") / 1024).toFixed(0);
		const base64Size = (uiReportBase64.length / 1024).toFixed(0);
		console.log(
			`   ✅ UI Report embedded: ${originalSize}KB → ${minifiedSize}KB (minified) → ${base64Size}KB (Base64)`
		);
	}

	if (hasAPIReport) {
		let apiHtml = fs.readFileSync(API_REPORT, "utf-8");
		// Minify HTML before encoding
		apiHtml = minifyHtml(apiHtml);
		apiReportBase64 = Buffer.from(apiHtml, "utf-8").toString("base64");
		const originalSize = (fs.statSync(API_REPORT).size / 1024).toFixed(0);
		const minifiedSize = (Buffer.byteLength(apiHtml, "utf-8") / 1024).toFixed(0);
		const base64Size = (apiReportBase64.length / 1024).toFixed(0);
		console.log(
			`   ✅ API Report embedded: ${originalSize}KB → ${minifiedSize}KB (minified) → ${base64Size}KB (Base64)`
		);
	}

	const timestamp = new Date().toLocaleString();

	// Get branding colors from config
	const primaryColor = CONFIG.branding?.primaryColor || "#667eea";
	const secondaryColor = CONFIG.branding?.secondaryColor || "#f59e0b";
	// Create darker shade for gradient end
	function darkenColor(hex, percent) {
		const num = parseInt(hex.replace("#", ""), 16);
		const amt = Math.round(2.55 * percent);
		const R = Math.max(0, Math.min(255, (num >> 16) - amt));
		const G = Math.max(0, Math.min(255, ((num >> 8) & 0x00ff) - amt));
		const B = Math.max(0, Math.min(255, (num & 0x0000ff) - amt));
		return "#" + (0x1000000 + R * 0x10000 + G * 0x100 + B).toString(16).slice(1);
	}
	const secondaryColorDark = darkenColor(secondaryColor, 15);
	function withOpacity(hex, alpha) {
		const value = String(hex || "").trim();
		const safeAlpha = Math.max(0, Math.min(1, alpha));
		const match = value.match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
		if (!match) {
			return `rgba(102, 126, 234, ${safeAlpha})`;
		}

		let color = match[1];
		if (color.length === 3) {
			color = color
				.split("")
				.map((ch) => ch + ch)
				.join("");
		}

		const r = parseInt(color.slice(0, 2), 16);
		const g = parseInt(color.slice(2, 4), 16);
		const b = parseInt(color.slice(4, 6), 16);
		return `rgba(${r}, ${g}, ${b}, ${safeAlpha})`;
	}

	const primaryColorDark = darkenColor(primaryColor, 12);
	const primaryColorSoft = withOpacity(primaryColor, 0.14);
	const secondaryColorSoft = withOpacity(secondaryColor, 0.16);
	const primaryColorGlow = withOpacity(primaryColor, 0.35);
	const reportTitleRaw = String(CONFIG.general.reportTitle || "traceWave Test Reports").trim();
	const reportTitleSplit = reportTitleRaw.match(/^(.*)\s+(Test Reports)$/i);
	const headerTitleMain = reportTitleSplit ? reportTitleSplit[1] : reportTitleRaw;
	const headerTitleSub = reportTitleSplit ? reportTitleSplit[2] : "";
	const headerAvatarInitials =
		headerTitleMain
			.split(/\s+/)
			.filter(Boolean)
			.map((word) => word[0])
			.slice(0, 2)
			.join("")
			.toUpperCase() || "TW";
	const DEFAULT_ICON_SVG = `<svg class="tw-default-logo" viewBox="0 0 64 64" width="32" height="32" role="img" aria-label="traceWave"><rect width="64" height="64" rx="15" fill="#2f5be6"/><path d="M12 33h7l6-14 9 26 6-17 4 5h8" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="33" r="3.2" fill="#fff"/><circle cx="52" cy="29" r="3.2" fill="#fff"/></svg>`;
	const DEFAULT_FAVICON = "data:image/svg+xml," + encodeURIComponent(DEFAULT_ICON_SVG.replace(' class="tw-default-logo"', "").replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ').replace(/ width="32" height="32"/, ""));
	const faviconHref = CONFIG.branding?.logoUrl || DEFAULT_FAVICON;
	const defaultHeaderLabel = /^tracewave$/i.test(headerTitleMain.trim()) ? headerTitleSub : reportTitleRaw;
	const faviconType = faviconHref.startsWith("data:image/webp") ? "image/webp" : "image/svg+xml";

	let html = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${CONFIG.general.reportTitle}</title>
    <link rel="icon" type="${faviconType}" href="${faviconHref}">
    <style>${minifyCss(`
        * { margin: 0; padding: 0; box-sizing: border-box; }
		:root {
			--bg-a: #0b1020;
			--bg-b: #121a2d;
			--bg-soft-1: ${withOpacity(primaryColor, 0.22)};
			--bg-soft-2: ${withOpacity(secondaryColor, 0.22)};
			--surface: rgba(15, 23, 42, 0.66);
			--surface-strong: rgba(15, 23, 42, 0.82);
			--surface-light: rgba(255, 255, 255, 0.92);
			--text-main: #f8fafc;
			--text-muted: #94a3b8;
			--tab-text: #cbd5e1;
			--tab-text-hover: #ffffff;
			--tab-active-text: #ffffff;
			--border: rgba(148, 163, 184, 0.28);
			--ring: ${withOpacity(primaryColor, 0.35)};
			--header-grad: #0f172a;
			--header-shadow: 0 10px 28px rgba(2, 6, 23, 0.45);
			--tab-hover-bg: linear-gradient(135deg, ${withOpacity(secondaryColor, 0.26)} 0%, ${withOpacity(primaryColor, 0.28)} 100%);
			--tab-active-bg: linear-gradient(180deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.06) 100%);
		}

		body[data-theme="light"] {
			--bg-a: #f4f8ff;
			--bg-b: #eaf3ff;
			--bg-soft-1: ${withOpacity(primaryColor, 0.18)};
			--bg-soft-2: ${withOpacity(secondaryColor, 0.16)};
			--surface: rgba(255, 255, 255, 0.94);
			--surface-strong: rgba(255, 255, 255, 0.98);
			--text-main: #0f172a;
			--text-muted: #475569;
			--tab-text: #475569;
			--tab-text-hover: ${primaryColorDark};
			--tab-active-text: ${primaryColor};
			--border: rgba(148, 163, 184, 0.34);
			--ring: ${withOpacity(primaryColor, 0.26)};
			--header-shadow: 0 10px 24px rgba(2, 6, 23, 0.32);
			--tab-hover-bg: linear-gradient(135deg, ${withOpacity(secondaryColor, 0.18)} 0%, ${withOpacity(primaryColor, 0.18)} 100%);
			--tab-active-bg: linear-gradient(180deg, rgba(255,255,255,1) 0%, ${withOpacity(primaryColor, 0.16)} 100%);
		}

        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif;
			background:
				radial-gradient(circle at 10% 12%, var(--bg-soft-1) 0%, rgba(0, 0, 0, 0) 42%),
				radial-gradient(circle at 88% 18%, var(--bg-soft-2) 0%, rgba(0, 0, 0, 0) 38%),
				linear-gradient(140deg, var(--bg-a) 0%, var(--bg-b) 100%);
            color: var(--text-main);
            display: flex;
            flex-direction: column;
            height: 100vh;
            overflow: hidden;
        }
        
        .main-header {
            background: var(--header-grad);
            color: white;
            padding: 10px 24px;
            box-shadow: var(--header-shadow);
            z-index: 1000;
            display: flex;
            align-items: center;
        }
        .main-header h1 {
            font-size: 15px;
            display: flex;
            align-items: center;
            gap: 12px;
            margin: 0;
        }
        .header-brand-text {
            display: flex;
            flex-direction: column;
            gap: 1px;
            line-height: 1.2;
        }
        .header-title {
            font-size: 15px;
            font-weight: 700;
            color: #f8fafc;
        }
        .header-subtitle {
            font-size: 11px;
            font-weight: 500;
            color: #94a3b8;
        }
		.header-controls {
			margin-left: auto;
			display: inline-flex;
			align-items: center;
			gap: 14px;
		}

		.theme-toggle {
			border: 1px solid rgba(255,255,255,0.14);
			background: rgba(255,255,255,0.06);
			color: #cbd5e1;
			border-radius: 999px;
			padding: 4px;
			font-size: 13px;
			font-weight: 600;
			letter-spacing: 0.2px;
			cursor: pointer;
			transition: all 0.2s ease;
			display: inline-flex;
			align-items: center;
			gap: 4px;
		}
		.theme-toggle .theme-toggle-option {
			padding: 4px 9px;
			border-radius: 999px;
			display: inline-flex;
			align-items: center;
			gap: 5px;
			transition: all 0.2s ease;
		}
		.theme-toggle .theme-toggle-option.is-active {
			background: rgba(255,255,255,0.14);
			color: #ffffff;
		}

		.theme-toggle:hover {
			box-shadow: 0 0 0 3px var(--ring);
		}

		body[data-theme="light"] .theme-toggle {
			background: rgba(255,255,255,0.06);
			color: #cbd5e1;
			border-color: rgba(255,255,255,0.14);
		}

        .header-logo {
            width: 30px;
            height: 30px;
            flex-shrink: 0;
        }
        .tw-default-logo{width:32px;height:32px;flex-shrink:0;}
        .tw-wordmark{font-weight:800;font-size:20px;letter-spacing:-.02em;color:var(--c-text,#f0f6fc);}
        .tw-wordmark b{color:#3b82f6;font-weight:800;}
        .tw-divider{width:1px;height:24px;background:var(--c-border,rgba(255,255,255,.2));margin:0 4px;flex-shrink:0;}
        .tw-report-name{font-size:14px;font-weight:600;color:var(--c-text,#f0f6fc);white-space:nowrap;}
        @media (max-width:560px){.tw-divider,.tw-report-name{display:none;}}
        .header-logo-badge {
            width: 32px;
            height: 32px;
            flex-shrink: 0;
            border-radius: 9px;
            background: linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%);
            display: flex;
            align-items: center;
            justify-content: center;
            color: #ffffff;
            font-weight: 800;
            font-size: 16px;
        }
        
        .main-tabs {
            margin-left: auto;
            display: flex;
            gap: 6px;
            padding: 0;
        }
        .main-tab {
            padding: 7px 16px;
            border: none;
            border-radius: 999px;
            background: transparent;
            cursor: pointer;
            font-size: 13px;
            font-weight: 600;
            color: #94a3b8;
            border-bottom: 2px solid transparent;
			transition: color 0.2s ease, background 0.2s ease, border-color 0.2s ease;
            display: flex;
            align-items: center;
            gap: 6px;
        }
        .main-tab:hover {
			color: #e2e8f0;
			background: rgba(255,255,255,0.06);
        }
        .main-tab.active {
            color: #ffffff;
            border-bottom-color: ${primaryColor};
			background: rgba(255,255,255,0.1);
        }
        .main-tab-icon {
            font-size: 15px;
        }
        
        .iframe-container {
            flex: 1;
            overflow: hidden;
            background: var(--surface);
			margin: 0;
			padding: 0;
        }
        .iframe-content {
            display: none;
            width: 100%;
            height: 100%;
            border: none;
			margin: 0;
			padding: 0;
        }
        .iframe-content.active {
            display: block;
        }
		iframe.iframe-content {
			display: none;
			vertical-align: top;
		}
		iframe.iframe-content.active {
			display: block;
		}
        
        .no-report {
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            height: 100%;
			color: var(--text-muted);
        }
        .no-report-icon {
            font-size: 64px;
            margin-bottom: 20px;
        }
        .no-report h2 {
            font-size: 24px;
            margin-bottom: 10px;
			color: var(--text-main);
        }
        .no-report p {
            font-size: 14px;
        }
        
        @media (max-width: 768px) {
            .header-title {
                font-size: 13px;
            }
            .header-subtitle {
                display: none;
            }
			.header-controls {
				gap: 6px;
			}
            .main-tab {
                padding: 7px 12px;
                font-size: 13px;
            }
            .main-tab-text {
                display: none;
            }
        }
    `)}${""}</style><style id="tw-cockpit-shell">${cockpit.shellCss()}</style>
</head>
<body data-theme="dark">
    <div class="main-header">
        <h1>
            ${
							CONFIG.branding?.logoUrl
								? `<img src="${CONFIG.branding.logoUrl}" alt="Logo" class="header-logo" style="width: 32px; height: 32px; object-fit: contain;">
            <span class="header-brand-text">
                <span class="header-title">${headerTitleMain}</span>
                ${headerTitleSub ? `<span class="header-subtitle">${headerTitleSub}</span>` : ""}
            </span>`
								: `${DEFAULT_ICON_SVG}
            <span class="tw-wordmark">trace<b>Wave</b></span>
            ${defaultHeaderLabel ? `<span class="tw-divider"></span><span class="tw-report-name">${defaultHeaderLabel}</span>` : ""}`
						}
        </h1>
        <div class="main-tabs">
            ${
							hasUIReport
								? `
			<button class="main-tab ${hasUIReport ? "active" : ""}" data-main="ui" onclick="switchMainTab('ui', this)">
	            <span class="main-tab-icon">${cockpit.iconInline("ui")}</span>
	            <span class="main-tab-text">UI Tests</span>
	        </button>
	        `
								: ""
						}
            ${
							hasAPIReport
								? `
			<button class="main-tab ${!hasUIReport ? "active" : ""}" data-main="api" onclick="switchMainTab('api', this)">
	            <span class="main-tab-icon">${cockpit.iconInline("api")}</span>
	            <span class="main-tab-text">API Tests</span>
	        </button>
	        `
								: ""
						}
        </div>
		<span class="header-controls">
			<button id="themeToggle" class="theme-toggle" onclick="toggleTheme()"><span class="theme-toggle-option is-active">${cockpit.iconInline("sun")}</span><span class="theme-toggle-option">${cockpit.iconInline("moon")}</span></button>
		</span>
    </div>
    
    <!-- Embedded report data (base64 encoded, lazy loaded) -->
    ${uiReportBase64 ? `<script type="text/plain" id="ui-report-data" data-lazy="true">${uiReportBase64}</script>` : ""}
    ${apiReportBase64 ? `<script type="text/plain" id="api-report-data" data-lazy="true">${apiReportBase64}</script>` : ""}
    
    <div class="iframe-container">
        ${
					uiReportBase64
						? `
		<iframe id="uiFrame" class="iframe-content ${hasUIReport ? "active" : ""}"></iframe>
        `
						: `
		<div id="uiFrame" class="iframe-content ${hasUIReport ? "active" : ""}">
            <div class="no-report">
                <div class="no-report-icon">🎨</div>
                <h2>No UI Test Report Available</h2>
                <p>Run UI tests and generate the report to view results here</p>
            </div>
        </div>
        `
				}
        
        ${
					apiReportBase64
						? `
		<iframe id="apiFrame" class="iframe-content ${!hasUIReport ? "active" : ""}"></iframe>
        `
						: `
		<div id="apiFrame" class="iframe-content ${!hasUIReport ? "active" : ""}">
            <div class="no-report">
                <div class="no-report-icon">🔌</div>
                <h2>No API Test Report Available</h2>
                <p>Run API tests and generate the report to view results here</p>
            </div>
        </div>
        `
				}
    </div>
    
    <script>
		const ICON_SUN = ${JSON.stringify(cockpit.iconInline("sun"))};
		const ICON_MOON = ${JSON.stringify(cockpit.iconInline("moon"))};
		const COCKPIT_BRIDGE_CSS = ${JSON.stringify({ dark: cockpit.bridgeCss("dark"), light: cockpit.bridgeCss("light") })};

		function applyTheme(theme) {
			const normalized = theme === 'light' ? 'light' : 'dark';
			document.body.setAttribute('data-theme', normalized);

			const btn = document.getElementById('themeToggle');
			if (btn) {
				btn.innerHTML = normalized === 'light'
					? '<span class="theme-toggle-option">' + ICON_SUN + '</span><span class="theme-toggle-option is-active">' + ICON_MOON + '</span>'
					: '<span class="theme-toggle-option is-active">' + ICON_SUN + '</span><span class="theme-toggle-option">' + ICON_MOON + '</span>';
			}

			applyThemeToEmbeddedFrames(normalized);
		}

		function toggleTheme() {
			const current = document.body.getAttribute('data-theme') || 'dark';
			const next = current === 'dark' ? 'light' : 'dark';
			applyTheme(next);
			try {
				localStorage.setItem('tracewave-unified-theme', next);
			} catch (e) {
				// noop
			}
		}

		(function initTheme() {
			let savedTheme = 'dark';
			try {
				savedTheme = localStorage.getItem('tracewave-unified-theme') || 'dark';
			} catch (e) {
				savedTheme = 'dark';
			}
			applyTheme(savedTheme);
		})();

		function getCurrentUnifiedTheme() {
			return document.body.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
		}

		function getUnifiedBridgeCss() {
			return getLegacyBridgeCss() + COCKPIT_BRIDGE_CSS.dark + COCKPIT_BRIDGE_CSS.light;
		}

		function getLegacyBridgeCss() {
			return "html, body { transition: background-color 240ms ease, color 240ms ease, border-color 240ms ease, box-shadow 240ms ease; }\\n" +
				"body[data-unified-theme='dark'] { background: #0b1020 !important; color: #f8fafc !important; }\\n" +
				"body[data-unified-theme='light'] { background: #f8fbff !important; color: #0f172a !important; }\\n" +
				"body[data-unified-theme] .header { display: none !important; }\\n" +
				"body[data-unified-theme] .main-content { margin-top: 0 !important; padding-top: 0 !important; }\\n" +
				"body[data-unified-theme] .sidebar-header { display: none !important; }\\n" +
				"body[data-unified-theme] .sidebar-nav { padding-top: 0 !important; }\\n" +
				"body[data-unified-theme='dark'] header, body[data-unified-theme='dark'] nav, body[data-unified-theme='dark'] aside, body[data-unified-theme='dark'] [class*='header'], body[data-unified-theme='dark'] [class*='menu'], body[data-unified-theme='dark'] [class*='tabs'], body[data-unified-theme='dark'] [class*='sidebar'] { background: rgba(15, 23, 42, 0.78) !important; color: #e2e8f0 !important; border-color: rgba(148, 163, 184, 0.32) !important; }\\n" +
				"body[data-unified-theme='light'] header, body[data-unified-theme='light'] nav, body[data-unified-theme='light'] aside, body[data-unified-theme='light'] [class*='header'], body[data-unified-theme='light'] [class*='menu'], body[data-unified-theme='light'] [class*='tabs'], body[data-unified-theme='light'] [class*='sidebar'] { background: rgba(255, 255, 255, 0.94) !important; color: #0f172a !important; border-color: rgba(148, 163, 184, 0.34) !important; }\\n" +
				"body[data-unified-theme='dark'] button, body[data-unified-theme='dark'] [class*='tab'], body[data-unified-theme='dark'] [role='tab'] { background: rgba(30, 41, 59, 0.72) !important; color: #f8fafc !important; border-color: rgba(148, 163, 184, 0.4) !important; }\\n" +
				"body[data-unified-theme='light'] button, body[data-unified-theme='light'] [class*='tab'], body[data-unified-theme='light'] [role='tab'] { background: rgba(255, 255, 255, 0.95) !important; color: #0f172a !important; border-color: rgba(148, 163, 184, 0.34) !important; }\\n" +
				"body[data-unified-theme='dark'] [class*='card'], body[data-unified-theme='dark'] [class*='panel'], body[data-unified-theme='dark'] [class*='container'] { background: rgba(15, 23, 42, 0.66) !important; border-color: rgba(148, 163, 184, 0.3) !important; box-shadow: 0 8px 20px rgba(2, 6, 23, 0.24) !important; }\\n" +
				"body[data-unified-theme='light'] [class*='card'], body[data-unified-theme='light'] [class*='panel'], body[data-unified-theme='light'] [class*='container'] { background: rgba(255, 255, 255, 0.96) !important; border-color: rgba(148, 163, 184, 0.28) !important; box-shadow: 0 8px 20px rgba(15, 23, 42, 0.08) !important; }\\n" +
				"body[data-unified-theme='dark'] .tab-button, body[data-unified-theme='dark'] .tab-button span:not(.badge), body[data-unified-theme='dark'] .data-table td, body[data-unified-theme='dark'] .data-table th, body[data-unified-theme='dark'] .module-card h3, body[data-unified-theme='dark'] .module-stat-label, body[data-unified-theme='dark'] .filter-container, body[data-unified-theme='dark'] .filter-input { color: #e2e8f0 !important; }\\n" +
				// Native select boxes (status filter, export dropdown, ...) only carry an inline background in the
				// embedded report's markup, no color - browsers do not inherit text color into form controls by default,
				// so without an explicit override they keep the OS default black option text on our dark background.
				"body[data-unified-theme='dark'] .tab-content select, body[data-unified-theme='dark'] .filter-container select { background: rgba(15, 23, 42, 0.82) !important; color: #e2e8f0 !important; border-color: rgba(148, 163, 184, 0.4) !important; }\\n" +
				"body[data-unified-theme='dark'] .tab-content select option, body[data-unified-theme='dark'] .filter-container select option { background: #1e293b !important; color: #e2e8f0 !important; }\\n" +
				"body[data-unified-theme='dark'] .tab-content .filter-container { background: rgba(30, 41, 59, 0.85) !important; border: 1px solid rgba(71, 85, 105, 0.7) !important; }\\n" +
				"body[data-unified-theme='dark'] .tab-content .filter-input { background: rgba(15, 23, 42, 0.82) !important; color: #e2e8f0 !important; border-color: rgba(148, 163, 184, 0.4) !important; }\\n" +
				"body[data-unified-theme='dark'] .tab-content .filter-input::placeholder { color: #94a3b8 !important; }\\n" +
				"body[data-unified-theme='dark'] .tab-button:hover { color: #ffffff !important; background: rgba(51, 65, 85, 0.72) !important; }\\n" +
				"body[data-unified-theme='dark'] .tab-button.active { color: #c7d2fe !important; background: rgba(79, 70, 229, 0.12) !important; border-left-color: #4f46e5 !important; }\\n" +
				"body[data-unified-theme='dark'] .badge.success { background: #14532d !important; color: #86efac !important; }\\n" +
				"body[data-unified-theme='dark'] .badge.info { background: #1e3a8a !important; color: #bfdbfe !important; }\\n" +
				"body[data-unified-theme='dark'] .badge.warning { background: #713f12 !important; color: #fde68a !important; }\\n" +
				"body[data-unified-theme='dark'] .badge.error { background: #7f1d1d !important; color: #fecaca !important; }\\n" +
				"body[data-unified-theme='dark'] .stat-card h3, body[data-unified-theme='dark'] [class*='stat'] h3, body[data-unified-theme='dark'] .test-meta { color: #94a3b8 !important; }\\n" +
				"body[data-unified-theme='dark'] .stat-card .value, body[data-unified-theme='dark'] [class*='stat'] .value { color: #f8fafc !important; }\\n" +
				"body[data-unified-theme='dark'] .data-table, body[data-unified-theme='dark'] .data-table tbody tr, body[data-unified-theme='dark'] .data-table thead tr { background: rgba(15, 23, 42, 0.72) !important; }\\n" +
				"body[data-unified-theme='dark'] .data-table th { color: #cbd5e1 !important; background: rgba(30, 41, 59, 0.9) !important; border-bottom-color: rgba(148, 163, 184, 0.3) !important; }\\n" +
				"body[data-unified-theme='dark'] .data-table td, body[data-unified-theme='dark'] .data-table td *, body[data-unified-theme='dark'] .data-table .test-name, body[data-unified-theme='dark'] .data-table .test-meta, body[data-unified-theme='dark'] .data-table .status-badge, body[data-unified-theme='dark'] .data-table a, body[data-unified-theme='dark'] .data-table button { color: #e2e8f0 !important; }\\n" +
				"body[data-unified-theme='dark'] .data-table tbody tr:hover { background: rgba(51, 65, 85, 0.68) !important; }\\n" +
				"body[data-unified-theme='dark'] .data-table td { border-bottom-color: rgba(148, 163, 184, 0.2) !important; }\\n" +
				"body[data-unified-theme='dark'] .status-badge.pass, body[data-unified-theme='dark'] .status-badge.passed, body[data-unified-theme='dark'] .status-badge.success { color: #86efac !important; }\\n" +
				"body[data-unified-theme='dark'] .status-badge.fail, body[data-unified-theme='dark'] .status-badge.failed, body[data-unified-theme='dark'] .status-badge.error { color: #fca5a5 !important; }\\n" +
				"body[data-unified-theme='light'] .tab-button, body[data-unified-theme='light'] .tab-button span:not(.badge), body[data-unified-theme='light'] .data-table td, body[data-unified-theme='light'] .data-table th, body[data-unified-theme='light'] .module-card h3, body[data-unified-theme='light'] .module-stat-label, body[data-unified-theme='light'] .filter-container, body[data-unified-theme='light'] .filter-input { color: #0f172a !important; }\\n" +
				"body[data-unified-theme='light'] .tab-button:hover { color: #111827 !important; background: rgba(226, 232, 240, 0.9) !important; }\\n" +
				"body[data-unified-theme='light'] .tab-button.active { color: #4f46e5 !important; background: rgba(79, 70, 229, 0.1) !important; border-left-color: #4f46e5 !important; }\\n" +
				"body[data-unified-theme='light'] .badge.success { background: #dcfce7 !important; color: #166534 !important; }\\n" +
				"body[data-unified-theme='light'] .badge.info { background: #dbeafe !important; color: #1e3a8a !important; }\\n" +
				"body[data-unified-theme='light'] .badge.warning { background: #fef3c7 !important; color: #854d0e !important; }\\n" +
				"body[data-unified-theme='light'] .badge.error { background: #fee2e2 !important; color: #991b1b !important; }\\n" +
				"body[data-unified-theme='light'] .stat-card h3, body[data-unified-theme='light'] [class*='stat'] h3, body[data-unified-theme='light'] .test-meta { color: #475569 !important; }\\n" +
				"body[data-unified-theme='light'] .data-table, body[data-unified-theme='light'] .data-table tbody tr, body[data-unified-theme='light'] .data-table thead tr { background: rgba(255, 255, 255, 0.98) !important; }\\n" +
				"body[data-unified-theme='light'] .data-table th { color: #334155 !important; background: rgba(241, 245, 249, 0.95) !important; border-bottom-color: rgba(148, 163, 184, 0.35) !important; }\\n" +
				"body[data-unified-theme='light'] .data-table td, body[data-unified-theme='light'] .data-table td *, body[data-unified-theme='light'] .data-table .test-name, body[data-unified-theme='light'] .data-table .test-meta, body[data-unified-theme='light'] .data-table .status-badge, body[data-unified-theme='light'] .data-table a, body[data-unified-theme='light'] .data-table button { color: #0f172a !important; }\\n" +
				"body[data-unified-theme='light'] .data-table tbody tr:hover { background: rgba(226, 232, 240, 0.65) !important; }\\n" +
				"body[data-unified-theme='light'] .data-table td { border-bottom-color: rgba(148, 163, 184, 0.25) !important; }\\n" +
				"body[data-unified-theme='light'] .stat-card .value, body[data-unified-theme='light'] [class*='stat'] .value { color: #0f172a !important; }\\n" +
				"body[data-unified-theme='dark'] .tab-content [style*='background: white'], body[data-unified-theme='dark'] .tab-content [style*='background:white'], body[data-unified-theme='dark'] .tab-content [style*='background: #fafafa'], body[data-unified-theme='dark'] .tab-content [style*='background:#fafafa'], body[data-unified-theme='dark'] .tab-content [style*='background: #f9fafb'], body[data-unified-theme='dark'] .tab-content [style*='background:#f9fafb'], body[data-unified-theme='dark'] .tab-content [style*='background: #eff6ff'], body[data-unified-theme='dark'] .tab-content [style*='background:#eff6ff'], body[data-unified-theme='dark'] .tab-content [style*='background: #f0fdf4'], body[data-unified-theme='dark'] .tab-content [style*='background:#f0fdf4'], body[data-unified-theme='dark'] .tab-content [style*='background: #dbeafe'], body[data-unified-theme='dark'] .tab-content [style*='background:#dbeafe'], body[data-unified-theme='dark'] .tab-content [style*='background: #bfdbfe'], body[data-unified-theme='dark'] .tab-content [style*='background:#bfdbfe'] { background: rgba(15, 23, 42, 0.82) !important; border-color: rgba(148, 163, 184, 0.3) !important; }\\n" +
				"body[data-unified-theme='dark'] .tab-content [style*='color: #1e40af'], body[data-unified-theme='dark'] .tab-content [style*='color:#1e40af'], body[data-unified-theme='dark'] .tab-content [style*='color: #1e3a8a'], body[data-unified-theme='dark'] .tab-content [style*='color:#1e3a8a'], body[data-unified-theme='dark'] .tab-content [style*='color: #1d4ed8'], body[data-unified-theme='dark'] .tab-content [style*='color:#1d4ed8'] { color: #bfdbfe !important; }\\n" +
				"body[data-unified-theme='dark'] .tab-content [style*='background: #dcfce7'], body[data-unified-theme='dark'] .tab-content [style*='background:#dcfce7'], body[data-unified-theme='dark'] .tab-content [style*='background: #fefce8'], body[data-unified-theme='dark'] .tab-content [style*='background:#fefce8'], body[data-unified-theme='dark'] .tab-content [style*='background: #fffbeb'], body[data-unified-theme='dark'] .tab-content [style*='background:#fffbeb'] { background: rgba(30, 41, 59, 0.9) !important; border-color: rgba(148, 163, 184, 0.38) !important; }\\n" +
				"body[data-unified-theme='dark'] .tab-content [style*='background: #fef2f2'], body[data-unified-theme='dark'] .tab-content [style*='background:#fef2f2'] { background: rgba(69, 10, 10, 0.72) !important; border-left-color: #ef4444 !important; }\\n" +
				"body[data-unified-theme='dark'] .tab-content [style*='background: #fee2e2'], body[data-unified-theme='dark'] .tab-content [style*='background:#fee2e2'], body[data-unified-theme='dark'] .tab-content [style*='background: #fecaca'], body[data-unified-theme='dark'] .tab-content [style*='background:#fecaca'] { background: rgba(127, 29, 29, 0.55) !important; border-color: rgba(148, 163, 184, 0.35) !important; }\\n" +
				"body[data-unified-theme='dark'] .tab-content [style*='background: #d1fae5'], body[data-unified-theme='dark'] .tab-content [style*='background:#d1fae5'] { background: rgba(6, 78, 59, 0.6) !important; border-color: rgba(148, 163, 184, 0.35) !important; }\\n" +
				"body[data-unified-theme='dark'] .tab-content [style*='background: #fef3c7'], body[data-unified-theme='dark'] .tab-content [style*='background:#fef3c7'] { background: rgba(113, 63, 18, 0.65) !important; border-color: rgba(148, 163, 184, 0.35) !important; }\\n" +
				"body[data-unified-theme='dark'] .tab-content [style*='background: #e5e7eb'], body[data-unified-theme='dark'] .tab-content [style*='background:#e5e7eb'], body[data-unified-theme='dark'] .tab-content [style*='background: #f3f4f6'], body[data-unified-theme='dark'] .tab-content [style*='background:#f3f4f6'] { background: rgba(51, 65, 85, 0.85) !important; border-color: rgba(148, 163, 184, 0.35) !important; }\\n" +
				"body[data-unified-theme='dark'] .data-table .tag-badge, body[data-unified-theme='dark'] .tab-content .tag-badge { background: rgba(30, 58, 138, 0.35) !important; color: #bfdbfe !important; border-color: rgba(96, 165, 250, 0.45) !important; }\\n" +
				"body[data-unified-theme='dark'] .security-findings-summary { color: #e2e8f0 !important; background: rgba(30, 41, 59, 0.78) !important; border: 1px solid rgba(148, 163, 184, 0.42) !important; border-radius: 6px !important; }\\n" +
				"body[data-unified-theme='dark'] .security-findings-summary:hover { background: rgba(51, 65, 85, 0.88) !important; box-shadow: 0 0 0 1px rgba(148, 163, 184, 0.35) !important; }\\n" +
				"body[data-unified-theme='dark'] .security-findings-summary + div, body[data-unified-theme='dark'] .security-findings-summary + div * { color: #e2e8f0 !important; }\\n" +
				"body[data-unified-theme='dark'] .security-findings-summary + div a { color: #cbd5e1 !important; text-decoration-color: rgba(203, 213, 225, 0.75) !important; }\\n" +
				"body[data-unified-theme='dark'] .security-failed-summary { color: #fca5a5 !important; background: rgba(30, 41, 59, 0.78) !important; border: 1px solid rgba(248, 113, 113, 0.46) !important; border-radius: 6px !important; }\\n" +
				"body[data-unified-theme='dark'] .security-failed-summary:hover { background: rgba(51, 65, 85, 0.88) !important; box-shadow: 0 0 0 1px rgba(248, 113, 113, 0.35) !important; }\\n" +
				"body[data-unified-theme='dark'] .security-failed-summary + div, body[data-unified-theme='dark'] .security-failed-summary + div * { color: #fee2e2 !important; }\\n" +
				"body[data-unified-theme='dark'] .security-failed-summary + div a { color: #fecaca !important; text-decoration-color: rgba(254, 202, 202, 0.75) !important; }\\n" +
				"body[data-unified-theme='dark'] .security-critical-summary, body[data-unified-theme='dark'] .security-regression-summary, body[data-unified-theme='dark'] .security-new-fail-summary { color: #fca5a5 !important; background: rgba(30, 41, 59, 0.78) !important; border: 1px solid rgba(248, 113, 113, 0.5) !important; border-radius: 6px !important; }\\n" +
				"body[data-unified-theme='dark'] .security-critical-summary:hover, body[data-unified-theme='dark'] .security-regression-summary:hover, body[data-unified-theme='dark'] .security-new-fail-summary:hover { background: rgba(51, 65, 85, 0.88) !important; box-shadow: 0 0 0 1px rgba(248, 113, 113, 0.35) !important; }\\n" +
				"body[data-unified-theme='dark'] .security-critical-summary + div, body[data-unified-theme='dark'] .security-critical-summary + div *, body[data-unified-theme='dark'] .security-regression-summary + div, body[data-unified-theme='dark'] .security-regression-summary + div *, body[data-unified-theme='dark'] .security-new-fail-summary + div, body[data-unified-theme='dark'] .security-new-fail-summary + div * { color: #fee2e2 !important; }\\n" +
				"body[data-unified-theme='dark'] .security-critical-summary + div a, body[data-unified-theme='dark'] .security-regression-summary + div a, body[data-unified-theme='dark'] .security-new-fail-summary + div a { color: #fecaca !important; text-decoration-color: rgba(254, 202, 202, 0.75) !important; }\\n" +
				"body[data-unified-theme='dark'] .security-improvement-summary { color: #86efac !important; background: rgba(30, 41, 59, 0.78) !important; border: 1px solid rgba(52, 211, 153, 0.48) !important; border-radius: 6px !important; }\\n" +
				"body[data-unified-theme='dark'] .security-improvement-summary:hover { background: rgba(51, 65, 85, 0.88) !important; box-shadow: 0 0 0 1px rgba(52, 211, 153, 0.35) !important; }\\n" +
				"body[data-unified-theme='dark'] .security-improvement-summary + div, body[data-unified-theme='dark'] .security-improvement-summary + div * { color: #d1fae5 !important; }\\n" +
				"body[data-unified-theme='dark'] .security-improvement-summary + div a { color: #6ee7b7 !important; text-decoration-color: rgba(110, 231, 183, 0.75) !important; }\\n" +
				"body[data-unified-theme='dark'] .security-resolved-summary { color: #86efac !important; background: rgba(30, 41, 59, 0.78) !important; border: 1px solid rgba(52, 211, 153, 0.48) !important; border-radius: 6px !important; }\\n" +
				"body[data-unified-theme='dark'] .security-resolved-summary:hover { background: rgba(51, 65, 85, 0.88) !important; box-shadow: 0 0 0 1px rgba(52, 211, 153, 0.35) !important; }\\n" +
				"body[data-unified-theme='dark'] .security-resolved-summary + div, body[data-unified-theme='dark'] .security-resolved-summary + div * { color: #d1fae5 !important; }\\n" +
				"body[data-unified-theme='dark'] .security-resolved-summary + div a { color: #6ee7b7 !important; text-decoration-color: rgba(110, 231, 183, 0.75) !important; }\\n" +
				"body[data-unified-theme='dark'] .api-details-container { background: rgba(15, 23, 42, 0.9) !important; border-top-color: rgba(248, 113, 113, 0.35) !important; }\\n" +
				"body[data-unified-theme='dark'] .api-detail-item { background: rgba(30, 41, 59, 0.92) !important; border-left-color: #ef4444 !important; }\\n" +
				"body[data-unified-theme='dark'] .api-detail-item.success { border-left-color: #10b981 !important; }\\n" +
				"body[data-unified-theme='dark'] .api-detail-item [style*='color: #374151'], body[data-unified-theme='dark'] .api-detail-item [style*='color:#374151'] { color: #e2e8f0 !important; }\\n" +
				"body[data-unified-theme='dark'] .api-detail-item [style*='color: #dc2626'], body[data-unified-theme='dark'] .api-detail-item [style*='color:#dc2626'] { color: #fca5a5 !important; }\\n" +
				"body[data-unified-theme='dark'] .api-detail-item [style*='color: #9ca3af'], body[data-unified-theme='dark'] .api-detail-item [style*='color:#9ca3af'] { color: #cbd5e1 !important; }\\n" +
				"body[data-unified-theme='dark'] [id^='testSteps'] [style*='background: #dcfce7'], body[data-unified-theme='dark'] [id^='testSteps'] [style*='background:#dcfce7'], body[data-unified-theme='dark'] [id^='testSteps'] [style*='background: #fefce8'], body[data-unified-theme='dark'] [id^='testSteps'] [style*='background:#fefce8'] { background: rgba(30, 41, 59, 0.92) !important; }\\n" +
				"body[data-unified-theme='dark'] [id^='testSteps'] summary, body[data-unified-theme='dark'] [id^='testSteps'] summary span, body[data-unified-theme='dark'] [id^='testSteps'] .expand-icon, body[data-unified-theme='dark'] [id^='testSteps'] [style*='font-weight: 600'] { color: #e2e8f0 !important; }\\n" +
				// The embedded report's own stylesheet has a global, non-theme-aware rule (details summary:hover, forcing
				// background #f3f4f6 with !important) that wins over any dark-mode text-color override on hover (near-white
				// text landing on a light-gray background) everywhere except the tabs that already carry their own more
				// specific #skippedTab/#failedTab hover rules, so give it a dark-mode counterpart with enough specificity to win.
				"body[data-unified-theme='dark'] .tab-content details summary:hover { background: rgba(51, 65, 85, 0.85) !important; color: #f8fafc !important; }\\n" +
				"body[data-unified-theme='dark'] .tab-content [style*='background: #fef2f2'] h3, body[data-unified-theme='dark'] .tab-content [style*='background:#fef2f2'] h3 { color: #fecaca !important; }\\n" +
				"body[data-unified-theme='dark'] .tab-content [style*='color: #'], body[data-unified-theme='dark'] .tab-content [style*='color:#'] { color: #e2e8f0 !important; }\\n" +
				"body[data-unified-theme='dark'] .tab-content [style*='font-family: monospace'] { color: #cbd5e1 !important; }\\n" +
				"body[data-unified-theme='dark'] #failedTab details, body[data-unified-theme='dark'] #failedTab [data-search-text], body[data-unified-theme='dark'] #failedTab .test-row { background: rgba(15, 23, 42, 0.86) !important; border-color: rgba(248, 113, 113, 0.38) !important; }\\n" +
				"body[data-unified-theme='dark'] #failedTab summary, body[data-unified-theme='dark'] #failedTab summary *, body[data-unified-theme='dark'] #failedTab [style*='color: #'], body[data-unified-theme='dark'] #failedTab [style*='color:#'] { color: #e2e8f0 !important; }\\n" +
				// A plain element selector (not dependent on matching the literal inline style text) is needed here for
				// the same reason as #skippedTab summary: the embedded report's onmouseover/onmouseout handlers rewrite
				// summary.style.background via JS, and browsers re-serialize that to rgb(...) instead of the original
				// hex color, which silently breaks the attribute-based style-text override the moment the mouse leaves.
				"body[data-unified-theme='dark'] #failedTab summary { background: rgba(127, 29, 29, 0.5) !important; }\\n" +
				"body[data-unified-theme='dark'] #failedTab summary:hover, body[data-unified-theme='dark'] #failedTab details:hover > summary, body[data-unified-theme='dark'] #failedTab [data-search-text]:hover { background: rgba(51, 65, 85, 0.78) !important; color: #f8fafc !important; }\\n" +
				"body[data-unified-theme='dark'] #failedTab [style*='background: #fef2f2'], body[data-unified-theme='dark'] #failedTab [style*='background:#fef2f2'], body[data-unified-theme='dark'] #failedTab [style*='background: #fee2e2'], body[data-unified-theme='dark'] #failedTab [style*='background:#fee2e2'] { background: rgba(69, 10, 10, 0.78) !important; }\\n" +
				"body[data-unified-theme='dark'] #skippedTab details, body[data-unified-theme='dark'] #skippedTab [data-search-text], body[data-unified-theme='dark'] #skippedTab .test-row { background: rgba(30, 58, 138, 0.45) !important; border-color: rgba(96, 165, 250, 0.35) !important; }\\n" +
				"body[data-unified-theme='dark'] #skippedTab summary, body[data-unified-theme='dark'] #skippedTab summary *, body[data-unified-theme='dark'] #skippedTab [style*='color: #'], body[data-unified-theme='dark'] #skippedTab [style*='color:#'] { color: #e2e8f0 !important; }\\n" +
				// A plain element selector (not dependent on matching the literal inline style text) is needed here because
				// the embedded report's onmouseover/onmouseout handlers rewrite summary.style.background via JS, and browsers
				// re-serialize that to rgb(...) instead of the original hex color, which silently breaks the
				// attribute-based style-text override the moment the mouse leaves.
				"body[data-unified-theme='dark'] #skippedTab summary { background: rgba(30, 58, 138, 0.5) !important; }\\n" +
				"body[data-unified-theme='dark'] #skippedTab summary:hover, body[data-unified-theme='dark'] #skippedTab details:hover > summary, body[data-unified-theme='dark'] #skippedTab [data-search-text]:hover { background: rgba(37, 99, 235, 0.4) !important; color: #f8fafc !important; }\\n" +
				"body[data-unified-theme='dark'] #skippedTab [style*='background: #dbeafe'], body[data-unified-theme='dark'] #skippedTab [style*='background:#dbeafe'], body[data-unified-theme='dark'] #skippedTab [style*='background: #bfdbfe'], body[data-unified-theme='dark'] #skippedTab [style*='background:#bfdbfe'], body[data-unified-theme='dark'] #skippedTab [style*='background: #eff6ff'], body[data-unified-theme='dark'] #skippedTab [style*='background:#eff6ff'] { background: rgba(30, 58, 138, 0.5) !important; }\\n" +
				"body[data-unified-theme='light'] #failedTab details, body[data-unified-theme='light'] #failedTab [data-search-text], body[data-unified-theme='light'] #failedTab .test-row { background: rgba(255, 255, 255, 0.96) !important; border-color: rgba(239, 68, 68, 0.35) !important; }\\n" +
				"body[data-unified-theme='light'] #failedTab summary, body[data-unified-theme='light'] #failedTab summary *, body[data-unified-theme='light'] #failedTab [style*='color: #e2e8f0'], body[data-unified-theme='light'] #failedTab [style*='color:#e2e8f0'], body[data-unified-theme='light'] #failedTab [style*='color: #f8fafc'], body[data-unified-theme='light'] #failedTab [style*='color:#f8fafc'], body[data-unified-theme='light'] #failedTab [style*='color: #cbd5e1'], body[data-unified-theme='light'] #failedTab [style*='color:#cbd5e1'] { color: #0f172a !important; }\\n" +
				"body[data-unified-theme='light'] #failedTab summary:hover, body[data-unified-theme='light'] #failedTab details:hover > summary, body[data-unified-theme='light'] #failedTab [data-search-text]:hover { background: rgba(254, 226, 226, 0.92) !important; color: #111827 !important; }\\n" +
				"body[data-unified-theme='light'] #failedTab [style*='background: #fef2f2'], body[data-unified-theme='light'] #failedTab [style*='background:#fef2f2'], body[data-unified-theme='light'] #failedTab [style*='background: #fee2e2'], body[data-unified-theme='light'] #failedTab [style*='background:#fee2e2'] { background: rgba(254, 242, 242, 0.96) !important; }\\n" +
				"body[data-unified-theme='light'] .tab-content [style*='background: linear-gradient(135deg, #4b4e86'], body[data-unified-theme='light'] .tab-content [style*='background:linear-gradient(135deg, #4b4e86'] { background: linear-gradient(135deg, #eaf2ff 0%, #dbeafe 100%) !important; border: 1px solid rgba(148, 163, 184, 0.35) !important; box-shadow: 0 8px 20px rgba(15, 23, 42, 0.08) !important; }\\n" +
				"body[data-unified-theme='light'] .tab-content [style*='background: linear-gradient(135deg, #4b4e86'] *, body[data-unified-theme='light'] .tab-content [style*='background:linear-gradient(135deg, #4b4e86'] * { color: #0f172a !important; text-shadow: none !important; }\\n" +
				"body[data-unified-theme='light'] .tab-content [style*='background: rgba(255, 255, 255, 0.1)'], body[data-unified-theme='light'] .tab-content [style*='background:rgba(255, 255, 255, 0.1)'] { background: rgba(255, 255, 255, 0.94) !important; border: 1px solid rgba(148, 163, 184, 0.3) !important; }\\n" +
				"body[data-unified-theme='light'] .tab-content [style*='background: rgba(34, 197, 94, 0.15)'], body[data-unified-theme='light'] .tab-content [style*='background:rgba(34, 197, 94, 0.15)'] { background: rgba(220, 252, 231, 0.72) !important; }\\n" +
				"body[data-unified-theme='light'] .tab-content [style*='background: rgba(59, 130, 246, 0.15)'], body[data-unified-theme='light'] .tab-content [style*='background:rgba(59, 130, 246, 0.15)'] { background: rgba(219, 234, 254, 0.78) !important; }\\n" +
				"body[data-unified-theme='light'] .tab-content h3[style*='color: white'], body[data-unified-theme='light'] .tab-content h3[style*='color:white'], body[data-unified-theme='light'] .tab-content span[style*='color: white'], body[data-unified-theme='light'] .tab-content span[style*='color:white'] { color: #0f172a !important; }\\n" +
				"body[data-unified-theme='light'] .tab-content [style*='background: #fef2f2'] h3, body[data-unified-theme='light'] .tab-content [style*='background:#fef2f2'] h3 { color: #b91c1c !important; }\\n" +
				"body[data-unified-theme='light'] .tab-content [style*='background: rgba(15, 23, 42'], body[data-unified-theme='light'] .tab-content [style*='background:rgba(15, 23, 42'], body[data-unified-theme='light'] .tab-content [style*='background: #0f172a'], body[data-unified-theme='light'] .tab-content [style*='background:#0f172a'] { background: rgba(255, 255, 255, 0.96) !important; border-color: rgba(148, 163, 184, 0.28) !important; }\\n" +
				"body[data-unified-theme='light'] .tab-content [style*='color: #'], body[data-unified-theme='light'] .tab-content [style*='color:#'] { color: #0f172a !important; }\\n" +
				"body[data-unified-theme='light'] .tab-content [style*='background: #000000'], body[data-unified-theme='light'] .tab-content [style*='background:#000000'], body[data-unified-theme='light'] .tab-content [style*='background: #111827'], body[data-unified-theme='light'] .tab-content [style*='background:#111827'] { color: #f8fafc !important; -webkit-text-fill-color: #f8fafc !important; }\\n" +
				"body[data-unified-theme='light'] .security-findings-summary { color: #0f172a !important; background: rgba(241, 245, 249, 0.9) !important; border: 1px solid rgba(148, 163, 184, 0.32) !important; border-radius: 6px !important; }\\n" +
				"body[data-unified-theme='light'] .security-findings-summary:hover { background: rgba(226, 232, 240, 0.95) !important; }\\n" +
				"body[data-unified-theme='light'] .security-findings-summary + div, body[data-unified-theme='light'] .security-findings-summary + div * { color: #334155 !important; }\\n" +
				"body[data-unified-theme='light'] .security-findings-summary + div a { color: #1e293b !important; text-decoration-color: rgba(30, 41, 59, 0.55) !important; }\\n" +
				"body[data-unified-theme='light'] .security-failed-summary { color: #b91c1c !important; background: rgba(241, 245, 249, 0.9) !important; border: 1px solid rgba(220, 38, 38, 0.3) !important; border-radius: 6px !important; }\\n" +
				"body[data-unified-theme='light'] .security-failed-summary:hover { background: rgba(226, 232, 240, 0.95) !important; }\\n" +
				"body[data-unified-theme='light'] .security-failed-summary + div, body[data-unified-theme='light'] .security-failed-summary + div * { color: #7f1d1d !important; }\\n" +
				"body[data-unified-theme='light'] .security-failed-summary + div a { color: #991b1b !important; text-decoration-color: rgba(153, 27, 27, 0.55) !important; }\\n" +
				"body[data-unified-theme='light'] .security-critical-summary, body[data-unified-theme='light'] .security-regression-summary, body[data-unified-theme='light'] .security-new-fail-summary { color: #b91c1c !important; background: rgba(241, 245, 249, 0.9) !important; border: 1px solid rgba(220, 38, 38, 0.3) !important; border-radius: 6px !important; }\\n" +
				"body[data-unified-theme='light'] .security-critical-summary:hover, body[data-unified-theme='light'] .security-regression-summary:hover, body[data-unified-theme='light'] .security-new-fail-summary:hover { background: rgba(226, 232, 240, 0.95) !important; }\\n" +
				"body[data-unified-theme='light'] .security-critical-summary + div, body[data-unified-theme='light'] .security-critical-summary + div *, body[data-unified-theme='light'] .security-regression-summary + div, body[data-unified-theme='light'] .security-regression-summary + div *, body[data-unified-theme='light'] .security-new-fail-summary + div, body[data-unified-theme='light'] .security-new-fail-summary + div * { color: #7f1d1d !important; }\\n" +
				"body[data-unified-theme='light'] .security-critical-summary + div a, body[data-unified-theme='light'] .security-regression-summary + div a, body[data-unified-theme='light'] .security-new-fail-summary + div a { color: #991b1b !important; text-decoration-color: rgba(153, 27, 27, 0.55) !important; }\\n" +
				"body[data-unified-theme='light'] .security-improvement-summary { color: #166534 !important; background: rgba(241, 245, 249, 0.9) !important; border: 1px solid rgba(22, 163, 74, 0.28) !important; border-radius: 6px !important; }\\n" +
				"body[data-unified-theme='light'] .security-improvement-summary:hover { background: rgba(226, 232, 240, 0.95) !important; }\\n" +
				"body[data-unified-theme='light'] .security-improvement-summary + div, body[data-unified-theme='light'] .security-improvement-summary + div * { color: #14532d !important; }\\n" +
				"body[data-unified-theme='light'] .security-improvement-summary + div a { color: #166534 !important; text-decoration-color: rgba(22, 101, 52, 0.55) !important; }\\n" +
				"body[data-unified-theme='light'] .security-resolved-summary { color: #166534 !important; background: rgba(241, 245, 249, 0.9) !important; border: 1px solid rgba(22, 163, 74, 0.28) !important; border-radius: 6px !important; }\\n" +
				"body[data-unified-theme='light'] .security-resolved-summary:hover { background: rgba(226, 232, 240, 0.95) !important; }\\n" +
				"body[data-unified-theme='light'] .security-resolved-summary + div, body[data-unified-theme='light'] .security-resolved-summary + div * { color: #14532d !important; }\\n" +
				"body[data-unified-theme='light'] .security-resolved-summary + div a { color: #166534 !important; text-decoration-color: rgba(22, 101, 52, 0.55) !important; }" +
				"body[data-unified-theme='light'] .tab-content .api-method.post, body[data-unified-theme='light'] .tab-content .method-badge.post { color: #f8fafc !important; -webkit-text-fill-color: #f8fafc !important; }";
		}

		function sanitizeEmbeddedHtml(htmlContent) {
			if (!htmlContent) return htmlContent;

			let sanitized = htmlContent;
			// Replace direct file:// references that trigger unique-origin frame navigation errors.
			sanitized = sanitized.split('file:///').join('about:blank#file-blocked/');
			return sanitized;
		}

		function injectUnifiedNeonBridge(htmlContent) {
			if (!htmlContent || htmlContent.indexOf('id="tw-unified-bridge-style"') !== -1) return htmlContent;

			const bridgeStyle = '<style id="tw-unified-bridge-style">' + getUnifiedBridgeCss() + '</style>';
			const lower = htmlContent.toLowerCase();
			const idx = lower.indexOf('</head>');
			if (idx !== -1) {
				return htmlContent.slice(0, idx) + bridgeStyle + htmlContent.slice(idx);
			}

			return bridgeStyle + htmlContent;
		}

		function applyThemeToFrame(frame, theme) {
			if (!frame || frame.tagName !== 'IFRAME') return;
			try {
				const doc = frame.contentDocument;
				if (doc && doc.body) {
					doc.body.setAttribute('data-unified-theme', theme);
				}
			} catch (e) {
				// Ignore cross-document timing issues.
			}
		}

		function applyThemeToEmbeddedFrames(theme) {
			document.querySelectorAll('iframe.iframe-content').forEach((frame) => {
				applyThemeToFrame(frame, theme);
				setTimeout(() => applyThemeToFrame(frame, theme), 120);
				setTimeout(() => applyThemeToFrame(frame, theme), 400);
			});
		}

        // Helper function to decode base64 with UTF-8 support
        function base64ToUtf8(base64) {
            const binaryString = atob(base64);
            const bytes = new Uint8Array(binaryString.length);
            for (let i = 0; i < binaryString.length; i++) {
                bytes[i] = binaryString.charCodeAt(i);
            }
            const decoder = new TextDecoder('utf-8');
            return decoder.decode(bytes);
        }
        
        // Lazy load report when tab becomes active
        const loadedReports = new Set();
        
        function loadReport(tabName) {
            if (loadedReports.has(tabName)) return;
            
            const dataElement = document.getElementById(tabName + '-report-data');
            if (!dataElement) return;
            
            const frame = document.getElementById(tabName + 'Frame');
            if (!frame || frame.tagName !== 'IFRAME') return;
			frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-downloads');
            
            try {
                const base64Data = dataElement.textContent;
                if (!base64Data || base64Data.trim().length === 0) {
                    console.warn('⚠️ No data found for ' + tabName.toUpperCase() + ' report');
                    return;
                }
                
                const htmlContent = base64ToUtf8(base64Data);
                if (!htmlContent || htmlContent.trim().length === 0) {
                    console.warn('⚠️ Decoded content is empty for ' + tabName.toUpperCase() + ' report');
                    return;
                }
                
				const safeHtmlContent = sanitizeEmbeddedHtml(htmlContent);
				const themedHtmlContent = injectUnifiedNeonBridge(safeHtmlContent);
				const applyOnLoad = function() {
					applyThemeToFrame(frame, getCurrentUnifiedTheme());
				};
				frame.addEventListener('load', applyOnLoad, { once: true });
                
                // Use srcdoc instead of blob URL for better compatibility and security
                // srcdoc directly sets the iframe content without needing blob URLs
                try {
					frame.srcdoc = themedHtmlContent;
                    loadedReports.add(tabName);
                    console.log('✅ ' + tabName.toUpperCase() + ' Report loaded via srcdoc');
                } catch (srcdocError) {
                    // Fallback to blob URL if srcdoc fails
                    try {
						const blob = new Blob([themedHtmlContent], { type: 'text/html; charset=utf-8' });
                        if (!blob || blob.size === 0) {
                            console.error('❌ Invalid blob created for ' + tabName.toUpperCase() + ' report');
                            return;
                        }
                        
                        const url = URL.createObjectURL(blob);
                        if (url && url.startsWith('blob:')) {
                            frame.src = url;
                            loadedReports.add(tabName);
                            console.log('✅ ' + tabName.toUpperCase() + ' Report loaded via Blob URL (fallback)');
                        } else {
                            console.error('❌ Invalid Blob URL created for ' + tabName.toUpperCase() + ' report:', url);
                        }
                    } catch (blobError) {
                        console.error('❌ Failed to load ' + tabName.toUpperCase() + ' Report (both srcdoc and blob failed):', blobError);
                    }
                }

				setTimeout(() => applyThemeToFrame(frame, getCurrentUnifiedTheme()), 120);
            } catch (error) {
                console.error('❌ Failed to load ' + tabName.toUpperCase() + ' Report:', error);
            }
        }
        
        // Load initial active tab on page load
        window.addEventListener('DOMContentLoaded', function() {
            // Find which tab is active
            const uiFrame = document.getElementById('uiFrame');
            const apiFrame = document.getElementById('apiFrame');
            
            if (uiFrame && uiFrame.classList.contains('active')) {
                loadReport('ui');
            } else if (apiFrame && apiFrame.classList.contains('active')) {
                loadReport('api');
            }
        });
        
        function openReportTab(tabName, key) {
            const button = document.querySelector('.main-tab[data-main="' + tabName + '"]');
            switchMainTab(tabName, button);
            const selector = tabName === 'ui'
                ? ".tab-button[data-tab='" + key + "']"
                : ".tab-button[onclick*=\\"'" + key + "'\\"]";
            let attempts = 0;
            const timer = setInterval(function() {
                attempts++;
                try {
                    const frame = document.getElementById(tabName + 'Frame');
                    const doc = frame && frame.contentDocument;
                    const target = doc && doc.readyState === 'complete' && doc.querySelector(selector);
                    if (target) {
                        clearInterval(timer);
                        setTimeout(function() { target.click(); }, 150);
                        return;
                    }
                } catch (e) {
                    // frame not ready yet
                }
                if (attempts > 60) clearInterval(timer);
            }, 100);
        }

        function openFailedTests(tabName) {
            openReportTab(tabName, tabName === 'ui' ? 'failed' : 'failedApis');
        }

        function switchMainTab(tabName, clickedButton) {
            // Hide all iframes
            const allFrames = document.querySelectorAll('.iframe-content');
            allFrames.forEach(frame => frame.classList.remove('active'));
            
            // Remove active class from all buttons
            const allButtons = document.querySelectorAll('.main-tab');
            allButtons.forEach(btn => btn.classList.remove('active'));
            
            // Show selected iframe
            const selectedFrame = document.getElementById(tabName + 'Frame');
            if (selectedFrame) {
                selectedFrame.classList.add('active');
                // Lazy load the report if not already loaded
                loadReport(tabName);
            }
            
            // Activate clicked button
            const activeButton = clickedButton || document.querySelector('.main-tab[data-main="' + tabName + '"]');
            if (activeButton) activeButton.classList.add('active');
        }
	</script>
${emojiIconScript}</body>
</html>
    `;

	// Normalize emojis and ensure UTF-8 encoding before writing
	html = processHtmlForReport(html);

	// Minify the final HTML (optional - can be disabled)
	if (ENABLE_MINIFICATION) {
		const originalSize = Buffer.byteLength(html, "utf-8");
		html = minifyHtml(html);
		const minifiedSize = Buffer.byteLength(html, "utf-8");
		const savings = ((1 - minifiedSize / originalSize) * 100).toFixed(1);
		console.log(
			`   📦 HTML minified: ${(originalSize / 1024).toFixed(0)}KB → ${(minifiedSize / 1024).toFixed(0)}KB (${savings}% reduction)`
		);
	}

	// Save unified report as single self-contained file
	const reportPath = path.join(UNIFIED_REPORT_DIR, "index.html");
	fs.writeFileSync(reportPath, html, { encoding: "utf-8" });

	const fileSize = (fs.statSync(reportPath).size / 1024 / 1024).toFixed(2);
	console.log(`✅ Unified Report: ${reportPath}`);
	console.log(`📊 File size: ${fileSize}MB (self-contained, optimized, works everywhere)`);
	console.log(`💡 Can be shared via Slack, email, or opened from zip - no dependencies!`);
	console.log(`⚙️  Optimizations: Minification ${ENABLE_MINIFICATION ? "enabled" : "disabled"}, Lazy loading enabled`);
}

// Run
generateUnifiedReport();
