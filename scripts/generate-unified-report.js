#!/usr/bin/env node

/**
 * traceWave Unified Test Report
 * Combines UI Tests and API Tests in a single tabbed interface
 */

const fs = require("fs");
const path = require("path");
const { loadConfig } = require("./reportConfig");
const { processHtmlForReport } = require("./utils/emojiNormalizer");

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

	let uiReportBase64 = null;
	let apiReportBase64 = null;

	if (hasUIReport) {
		let uiHtml = fs.readFileSync(UI_REPORT, "utf-8");
		// Minify HTML before encoding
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

	let html = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${CONFIG.general.reportTitle}</title>
    <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 640 480'%3E%3Cellipse cx='80' cy='60' rx='55' ry='45' fill='%23e9b00f'/%3E%3Cellipse cx='350' cy='60' rx='50' ry='50' fill='%23e9b00f'/%3E%3Cellipse cx='135' cy='160' rx='45' ry='35' fill='%23e9b00f'/%3E%3Cellipse cx='243' cy='160' rx='40' ry='30' fill='%23e9b00f'/%3E%3Cellipse cx='353' cy='160' rx='40' ry='30' fill='%23e9b00f'/%3E%3Cellipse cx='570' cy='160' rx='50' ry='35' fill='%23e9b00f'/%3E%3Cellipse cx='260' cy='230' rx='35' ry='25' fill='%23e9b00f'/%3E%3Cellipse cx='365' cy='230' rx='35' ry='25' fill='%23e9b00f'/%3E%3Cellipse cx='445' cy='230' rx='35' ry='25' fill='%23e9b00f'/%3E%3Cellipse cx='535' cy='230' rx='35' ry='25' fill='%23e9b00f'/%3E%3Cellipse cx='195' cy='280' rx='30' ry='20' fill='%23e9b00f'/%3E%3Cellipse cx='273' cy='280' rx='25' ry='20' fill='%23e9b00f'/%3E%3Cellipse cx='355' cy='280' rx='25' ry='20' fill='%23e9b00f'/%3E%3Cellipse cx='505' cy='280' rx='30' ry='20' fill='%23e9b00f'/%3E%3Cellipse cx='215' cy='310' rx='25' ry='18' fill='%23e9b00f'/%3E%3Cellipse cx='285' cy='310' rx='20' ry='15' fill='%23e9b00f'/%3E%3Cellipse cx='420' cy='310' rx='25' ry='18' fill='%23e9b00f'/%3E%3Cellipse cx='485' cy='310' rx='25' ry='18' fill='%23e9b00f'/%3E%3Cellipse cx='230' cy='340' rx='20' ry='15' fill='%23e9b00f'/%3E%3Cellipse cx='350' cy='340' rx='20' ry='15' fill='%23e9b00f'/%3E%3Cellipse cx='415' cy='340' rx='20' ry='15' fill='%23e9b00f'/%3E%3Cellipse cx='350' cy='365' rx='18' ry='12' fill='%23e9b00f'/%3E%3C/svg%3E">
    <style>${minifyCss(`
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif;
            background: #f5f5f5;
            display: flex;
            flex-direction: column;
            height: 100vh;
            overflow: hidden;
        }
        
        .main-header {
            background: linear-gradient(135deg, ${secondaryColor} 0%, ${secondaryColorDark} 100%);
            color: white;
            padding: 12px 30px;
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
            z-index: 1000;
        }
        .main-header h1 {
            font-size: 22px;
            display: flex;
            align-items: center;
            gap: 12px;
            margin: 0;
        }
        .header-logo {
            width: 30px;
            height: 30px;
            flex-shrink: 0;
        }
        
        .main-tabs {
            background: white;
            border-bottom: 2px solid #e5e7eb;
            display: flex;
            gap: 5px;
            padding: 0 20px;
            box-shadow: 0 1px 3px rgba(0,0,0,0.05);
        }
        .main-tab {
            padding: 12px 24px;
            border: none;
            background: transparent;
            cursor: pointer;
            font-size: 15px;
            font-weight: 600;
            color: #6b7280;
            border-bottom: 3px solid transparent;
            transition: all 0.2s;
            display: flex;
            align-items: center;
            gap: 8px;
        }
        .main-tab:hover {
            color: #374151;
            background: #f9fafb;
        }
        .main-tab.active {
            color: ${primaryColor};
            border-bottom-color: ${primaryColor};
            background: white;
        }
        .main-tab-icon {
            font-size: 20px;
        }
        
        .iframe-container {
            flex: 1;
            overflow: hidden;
            background: white;
        }
        .iframe-content {
            display: none;
            width: 100%;
            height: 100%;
            border: none;
        }
        .iframe-content.active {
            display: block;
        }
        
        .no-report {
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            height: 100%;
            color: #9ca3af;
        }
        .no-report-icon {
            font-size: 64px;
            margin-bottom: 20px;
        }
        .no-report h2 {
            font-size: 24px;
            margin-bottom: 10px;
            color: #6b7280;
        }
        .no-report p {
            font-size: 14px;
        }
        
        @media (max-width: 768px) {
            .main-header h1 {
                font-size: 20px;
            }
            .main-tab {
                padding: 12px 20px;
                font-size: 14px;
            }
            .main-tab-text {
                display: none;
            }
        }
    `)}</style>
</head>
<body>
    <div class="main-header">
        <h1>
            ${
							CONFIG.branding?.logoUrl
								? `<img src="${CONFIG.branding.logoUrl}" alt="Logo" class="header-logo" style="width: 32px; height: 32px; object-fit: contain;">`
								: optimizeSvg(
										`<svg class="header-logo" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480"><ellipse cx="80" cy="60" rx="55" ry="45" fill="#ffffff"/><ellipse cx="350" cy="60" rx="50" ry="50" fill="#ffffff"/><ellipse cx="135" cy="160" rx="45" ry="35" fill="#ffffff"/><ellipse cx="243" cy="160" rx="40" ry="30" fill="#ffffff"/><ellipse cx="353" cy="160" rx="40" ry="30" fill="#ffffff"/><ellipse cx="570" cy="160" rx="50" ry="35" fill="#ffffff"/><ellipse cx="260" cy="230" rx="35" ry="25" fill="#ffffff"/><ellipse cx="365" cy="230" rx="35" ry="25" fill="#ffffff"/><ellipse cx="445" cy="230" rx="35" ry="25" fill="#ffffff"/><ellipse cx="535" cy="230" rx="35" ry="25" fill="#ffffff"/><ellipse cx="195" cy="280" rx="30" ry="20" fill="#ffffff"/><ellipse cx="273" cy="280" rx="25" ry="20" fill="#ffffff"/><ellipse cx="355" cy="280" rx="25" ry="20" fill="#ffffff"/><ellipse cx="505" cy="280" rx="30" ry="20" fill="#ffffff"/><ellipse cx="215" cy="310" rx="25" ry="18" fill="#ffffff"/><ellipse cx="285" cy="310" rx="20" ry="15" fill="#ffffff"/><ellipse cx="420" cy="310" rx="25" ry="18" fill="#ffffff"/><ellipse cx="485" cy="310" rx="25" ry="18" fill="#ffffff"/><ellipse cx="230" cy="340" rx="20" ry="15" fill="#ffffff"/><ellipse cx="350" cy="340" rx="20" ry="15" fill="#ffffff"/><ellipse cx="415" cy="340" rx="20" ry="15" fill="#ffffff"/><ellipse cx="350" cy="365" rx="18" ry="12" fill="#ffffff"/></svg>`
									)
						}
            ${CONFIG.general.reportTitle}
        </h1>
    </div>
    
    <div class="main-tabs">
        ${
					hasUIReport
						? `
        <button class="main-tab active" onclick="switchMainTab('ui')">
            <span class="main-tab-icon">🎨</span>
            <span class="main-tab-text">UI Tests</span>
        </button>
        `
						: ""
				}
        ${
					hasAPIReport
						? `
        <button class="main-tab ${!hasUIReport ? "active" : ""}" onclick="switchMainTab('api')">
            <span class="main-tab-icon">🔌</span>
            <span class="main-tab-text">API Tests</span>
        </button>
        `
						: ""
				}
    </div>
    
    <!-- Embedded report data (base64 encoded, lazy loaded) -->
    ${uiReportBase64 ? `<script type="text/plain" id="ui-report-data" data-lazy="true">${uiReportBase64}</script>` : ""}
    ${apiReportBase64 ? `<script type="text/plain" id="api-report-data" data-lazy="true">${apiReportBase64}</script>` : ""}
    
    <div class="iframe-container">
        ${
					uiReportBase64
						? `
        <iframe id="uiFrame" class="iframe-content active"></iframe>
        `
						: `
        <div id="uiFrame" class="iframe-content active">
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
        <div id="apiFrame" class="iframe-content">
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
                
                // Use srcdoc instead of blob URL for better compatibility and security
                // srcdoc directly sets the iframe content without needing blob URLs
                try {
                    frame.srcdoc = htmlContent;
                    loadedReports.add(tabName);
                    console.log('✅ ' + tabName.toUpperCase() + ' Report loaded via srcdoc');
                } catch (srcdocError) {
                    // Fallback to blob URL if srcdoc fails
                    try {
                        const blob = new Blob([htmlContent], { type: 'text/html; charset=utf-8' });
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
        
        function switchMainTab(tabName) {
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
            event.target.closest('.main-tab').classList.add('active');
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
