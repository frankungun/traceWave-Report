#!/usr/bin/env node

const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const { processHtmlForReport } = require("./utils/emojiNormalizer");

/** Consumer project root (parent of node_modules), or cwd when run from repo clone */
function getProjectRoot() {
	let currentDir = __dirname;
	if (currentDir.includes("node_modules")) {
		const parts = currentDir.split(path.sep);
		const nodeModulesIndex = parts.lastIndexOf("node_modules");
		if (nodeModulesIndex !== -1) {
			return path.join(...parts.slice(0, nodeModulesIndex));
		}
	}
	return process.cwd();
}

const projectRoot = getProjectRoot();
const CONFIG_FILE = path.join(projectRoot, "report-config.json");
const HTML_TEMPLATE = path.join(__dirname, "..", "reports", "traceWave-Reports", "config-manager", "index.html");
const HTML_OUTPUT = path.join(projectRoot, "reports", "traceWave-Reports", "config-manager", "index-generated.html");

// Read current config
let currentConfig;
try {
	currentConfig = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
	console.log("✅ Loaded current configuration");
} catch (error) {
	console.log("⚠️  Using default configuration");
	currentConfig = {
		general: {
			reportTitle: "traceWave Test Reports",
			organization: "traceWave",
			timezone: "UTC",
		},
		history: {
			maxUIReportHistory: 10,
			maxAPIReportHistory: 5,
			retentionDays: 30,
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
}

// Read HTML template
let html = fs.readFileSync(HTML_TEMPLATE, "utf8");

// Inject current config into HTML before </head> tag
const configScript = `    <script>
        // Auto-loaded configuration from report-config.json
        window.PRELOADED_CONFIG = ${JSON.stringify(currentConfig, null, 2)};
        console.log('✅ Configuration preloaded from report-config.json');
    </script>
`;

// Insert before the closing </head> tag
html = html.replace("</head>", configScript + "</head>");

// Normalize emojis and ensure UTF-8 encoding before writing
html = processHtmlForReport(html);

// Write generated HTML (under consumer project so it is writable and stable across installs)
fs.mkdirSync(path.dirname(HTML_OUTPUT), { recursive: true });
fs.writeFileSync(HTML_OUTPUT, html, "utf8");
console.log("✅ Generated config manager with embedded configuration");

// Open the generated HTML
const isWindows = process.platform === "win32";
const isMac = process.platform === "darwin";

try {
	if (isWindows) {
		execSync(`start "" "${HTML_OUTPUT}"`, { stdio: "inherit" });
	} else if (isMac) {
		execSync(`open "${HTML_OUTPUT}"`, { stdio: "inherit" });
	} else {
		execSync(`xdg-open "${HTML_OUTPUT}"`, { stdio: "inherit" });
	}
	console.log("✅ Opened config manager");
} catch (error) {
	console.error("❌ Failed to open config manager:", error.message);
	console.log(`\n📂 Please open manually: ${HTML_OUTPUT}`);
}
