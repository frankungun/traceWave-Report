/**
 * Cockpit theme: one shared design system (tokens + component rules) for the unified shell and
 * for the UI/API reports embedded in it. Presentation only - no data, metric or behaviour changes.
 *
 *  - shellCss():  rules for the unified shell (scoped to body[data-theme])
 *  - bridgeCss(): rules injected into the embedded UI/API reports (scoped to body[data-unified-theme])
 */

const TOKENS = {
	dark: {
		bg: "#0d1117",
		card: "#161b22",
		surface: "#1c2128",
		border: "#30363d",
		text: "#f0f6fc",
		muted: "#8b949e",
		accent: "#58a6ff",
		pass: "#3fb950",
		fail: "#f85149",
		warn: "#d29922",
		skip: "#8b949e",
	},
	light: {
		bg: "#f4f6f9",
		card: "#ffffff",
		surface: "#f1f5f9",
		border: "#d8dee6",
		text: "#1f2937",
		muted: "#64748b",
		accent: "#2563eb",
		pass: "#15803d",
		fail: "#dc2626",
		warn: "#b45309",
		skip: "#64748b",
	},
};

// Consistent 24x24 stroke icons, drawn once and applied as CSS masks so they follow currentColor.
const ICON_PATHS = {
	overview: "<path d='M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z'/>",
	insights:
		"<path d='M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z'/><path d='M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z'/><path d='M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0'/><path d='M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5'/>",
	tests: "<rect x='3' y='3' width='18' height='18' rx='2'/><path d='M8 12l3 3 5-6'/>",
	failed: "<circle cx='12' cy='12' r='10'/><path d='M15 9l-6 6M9 9l6 6'/>",
	skipped: "<path d='M5 4l10 8-10 8zM19 5v14'/>",
	tags: "<path d='M20 12l-8 8-9-9V3h8z'/><circle cx='7.5' cy='7.5' r='1'/>",
	security: "<path d='M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'/><path d='M9 12l2 2 4-4'/>",
	analytics: "<path d='M4 20V10M10 20V4M16 20v-8M22 20H2'/>",
	history: "<circle cx='12' cy='12' r='10'/><path d='M12 6v6l4 2'/>",
	trends: "<path d='M3 17l6-6 4 4 8-8M15 7h6v6'/>",
	slow: "<circle cx='12' cy='13' r='8'/><path d='M12 9v4l2 2M9 2h6'/>",
	performance: "<circle cx='12' cy='12' r='9'/><path d='M12 12l4-4M12 5.5v1.5M5.5 12H7M18.5 12H17'/>",
	list: "<path d='M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01'/>",
	ui: "<rect x='3' y='4' width='18' height='14' rx='2'/><path d='M8 22h8M12 18v4'/>",
	api: "<path d='M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16'/>",
	sun: "<circle cx='12' cy='12' r='4'/><path d='M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4'/>",
	moon: "<path d='M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z'/>",
};

function iconSvg(name, color = "currentColor") {
	return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' width='16' height='16' fill='none' stroke='${color}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'>${ICON_PATHS[name]}</svg>`;
}

// Inline markup for use in generated HTML (shell header, toggle).
function iconInline(name) {
	return iconSvg(name).replace(/'/g, '"');
}

function maskUrl(name) {
	const svg = iconSvg(name, "black");
	return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

function vars(theme) {
	const t = TOKENS[theme];
	return Object.entries({
		"--c-bg": t.bg,
		"--c-card": t.card,
		"--c-surface": t.surface,
		"--c-border": t.border,
		"--c-text": t.text,
		"--c-muted": t.muted,
		"--c-accent": t.accent,
		"--c-pass": t.pass,
		"--c-fail": t.fail,
		"--c-warn": t.warn,
		"--c-skip": t.skip,
	})
		.map(([k, v]) => `${k}:${v};`)
		.join("");
}

function shellCss() {
	return `
body[data-theme='dark']{${vars("dark")}}
body[data-theme='light']{${vars("light")}}
body[data-theme]{background:var(--c-bg) !important;color:var(--c-text) !important;}
body[data-theme] .main-header{background:var(--c-card) !important;border-bottom:1px solid var(--c-border);box-shadow:none !important;padding:8px 16px !important;}
body[data-theme] .header-title{color:var(--c-text) !important;font-size:14px !important;}
body[data-theme] .header-subtitle{color:var(--c-muted) !important;}
body[data-theme] .header-logo-badge{background:var(--c-accent) !important;border-radius:6px !important;}
body[data-theme] .main-tabs{margin-left:24px !important;gap:2px !important;align-self:stretch;}
body[data-theme] .main-tab{border-radius:6px !important;border-bottom:0 !important;padding:6px 12px !important;font-size:13px !important;font-weight:500 !important;color:var(--c-muted) !important;background:transparent !important;}
body[data-theme] .main-tab:hover{color:var(--c-text) !important;background:var(--c-surface) !important;}
body[data-theme] .main-tab.active{color:var(--c-text) !important;background:var(--c-surface) !important;box-shadow:inset 0 0 0 1px var(--c-border);}
body[data-theme] .main-tab-icon{display:inline-flex;width:16px;height:16px;font-size:0;}
body[data-theme] .main-tab-icon svg,body[data-theme] .theme-toggle-option svg{width:16px;height:16px;}
body[data-theme] .theme-toggle{border:1px solid var(--c-border) !important;background:var(--c-surface) !important;color:var(--c-muted) !important;border-radius:6px !important;padding:2px !important;}
body[data-theme] .theme-toggle:hover{box-shadow:none !important;border-color:var(--c-muted) !important;}
body[data-theme] .theme-toggle .theme-toggle-option{border-radius:4px !important;padding:4px 7px !important;}
body[data-theme] .theme-toggle .theme-toggle-option.is-active{background:var(--c-card) !important;color:var(--c-text) !important;box-shadow:inset 0 0 0 1px var(--c-border);}
body[data-theme] .iframe-container{background:var(--c-bg) !important;}
`;
}

function bridgeCss(theme) {
	const B = `body[data-unified-theme='${theme}']`;
	const t = TOKENS[theme];
	const icon = (sel, name) =>
		`${B} .tab-button${sel} .tab-icon{-webkit-mask:${maskUrl(name)} center/contain no-repeat;mask:${maskUrl(name)} center/contain no-repeat;}`;
	const ui = (tab, name) => icon(`[data-tab='${tab}']`, name);
	const api = (tab, name) => icon(`[onclick*="'${tab}'"]`, name);

	return `
:root:has(${B}){background:${t.bg} !important;}
${B}{${vars(theme)}background:var(--c-bg) !important;color:var(--c-text) !important;font-size:13px;}

/* Layout: sidebar becomes a compact horizontal navigation bar */
${B} .main-content{flex-direction:column !important;}
${B} .sidebar{width:auto !important;flex-direction:row !important;align-items:stretch;background:var(--c-card) !important;border:0 !important;border-bottom:1px solid var(--c-border) !important;box-shadow:none !important;}
${B} .sidebar-header,${B} .sidebar-footer{display:none !important;}
${B} .sidebar-nav{display:flex !important;flex-direction:row !important;gap:2px;padding:0 12px !important;overflow-x:auto;overflow-y:hidden !important;flex:1;}
${B} .tab-button{width:auto !important;margin:0 !important;padding:10px 12px !important;border-radius:0 !important;border:0 !important;background:transparent !important;color:var(--c-muted) !important;font-size:13px !important;font-weight:500 !important;gap:7px !important;white-space:nowrap;box-shadow:inset 0 -2px 0 transparent !important;}
${B} .tab-button span:not(.badge):not(.tab-badge){color:inherit !important;}
${B} .tab-button:hover{background:var(--c-surface) !important;color:var(--c-text) !important;}
${B} .tab-button.active{background:transparent !important;color:var(--c-text) !important;box-shadow:inset 0 -2px 0 var(--c-accent) !important;}
${B} .tab-button .tab-icon{font-size:0 !important;width:16px;height:16px;display:inline-block;flex-shrink:0;background:currentColor !important;}
${B} .tab-button .badge,${B} .tab-button .tab-badge{margin-left:2px !important;background:var(--c-surface) !important;color:var(--c-muted) !important;border:1px solid var(--c-border) !important;border-radius:999px !important;padding:0 7px !important;font-size:11px !important;font-weight:600 !important;min-width:20px;text-align:center;}
${B} .tab-button.active .badge,${B} .tab-button.active .tab-badge{color:var(--c-text) !important;}
${B} .tab-button .badge.error,${B} .tab-button .tab-badge.error{background:transparent !important;color:var(--c-fail) !important;border-color:var(--c-fail) !important;}
${ui("overview", "overview")}
${ui("insights", "insights")}
${ui("tests", "tests")}
${ui("failed", "failed")}
${ui("skipped", "skipped")}
${ui("tags", "tags")}
${ui("analytics", "analytics")}
${ui("security", "security")}
${ui("history", "history")}
${api("overview", "overview")}
${api("insights", "insights")}
${api("trends", "trends")}
${api("failedApis", "failed")}
${api("slowApis", "slow")}
${api("performance", "performance")}
${api("history", "history")}
${api("allTests", "list")}

/* Content */
${B} .container,${B} .main-content,${B} .content-area,${B} .tab-content{background:var(--c-bg) !important;border:0 !important;box-shadow:none !important;}
/* Fixed navigation: the page itself never scrolls, only the content area does (footer stays pinned at the bottom) */
:root:has(${B}){overflow:hidden !important;height:100%;}
${B}{display:flex !important;flex-direction:column;height:100vh;overflow:hidden !important;}
${B} .container{flex:1 1 auto;min-height:0;height:auto !important;}
${B} .main-content{min-height:0;}
${B} .content-area{min-height:0;}
${B} footer{flex-shrink:0;margin:0 !important;padding:6px 12px !important;}
${B} .tab-content{padding:16px 20px !important;animation:none !important;}
${B} .tab-content h2{font-size:16px !important;font-weight:600 !important;color:var(--c-text) !important;margin:0 0 2px !important;}
${B} .tab-content h3{color:var(--c-text) !important;}
${B} .tab-content > p{color:var(--c-muted) !important;font-size:12px !important;margin-bottom:12px !important;}

/* KPI cards */
${B} .stats-grid{grid-template-columns:repeat(auto-fit,minmax(130px,1fr)) !important;gap:8px !important;margin-bottom:12px !important;}
${B} .stat-card,${B} .module-card,${B} .tab-content [style*='background: white'],${B} .tab-content [style*='background:white']{background:var(--c-card) !important;border:1px solid var(--c-border) !important;border-radius:6px !important;box-shadow:none !important;}
${B} .stat-card{padding:10px 12px !important;border-left:1px solid var(--c-border) !important;border-left-width:1px !important;}
${B} .stat-card h3{font-size:11px !important;font-weight:500 !important;color:var(--c-muted) !important;text-transform:none !important;letter-spacing:0 !important;margin:0 0 4px !important;display:flex;align-items:center;gap:6px;}
${B} .stat-card h3::before{content:'';width:8px;height:8px;border-radius:50%;background:var(--c-skip);flex-shrink:0;}
${B} .stat-card.success h3::before{background:var(--c-pass);}
${B} .stat-card.error h3::before{background:var(--c-fail);}
${B} .stat-card.warning h3::before{background:var(--c-warn);}
${B} .stat-card.info h3::before{background:var(--c-accent);}
${B} .stat-card .value{font-size:22px !important;font-weight:600 !important;color:var(--c-text) !important;line-height:1.2;}
${B} .stat-card.success .value{color:var(--c-pass) !important;}
${B} .stat-card.error .value{color:var(--c-fail) !important;}
${B} .stat-card.warning .value{color:var(--c-warn) !important;}
${B} .stat-card.info .value{color:var(--c-accent) !important;}
${B} .tab-content [style*='background: white'],${B} .tab-content [style*='background:white']{padding:12px 14px !important;}
${B} .tab-content [style*='background: white'] [style*='font-size: 28px']{font-size:20px !important;font-weight:600 !important;color:var(--c-text) !important;}
${B} .tab-content [style*='background: white'] [style*='color: #6b7280'],${B} .tab-content [style*='color: #666']{color:var(--c-muted) !important;}

/* Health banner: flat, status-coloured card instead of a gradient */
${B} .tab-content.active > div[style*='linear-gradient']{background:var(--c-card) !important;border:1px solid var(--c-border) !important;border-radius:6px !important;box-shadow:none !important;padding:12px 14px !important;}
${B} .tab-content.active > div[style*='linear-gradient'] h3,${B} .tab-content.active > div[style*='linear-gradient'] [style*='color: white']{color:var(--c-text) !important;}
${B} .tab-content.active > div[style*='linear-gradient'] > div > div[style*='backdrop-filter']{background:transparent !important;padding:0 !important;backdrop-filter:none !important;}
${B} .tab-content.active > div[style*='linear-gradient'] button{background:var(--c-surface) !important;color:var(--c-text) !important;border:1px solid var(--c-border) !important;border-radius:6px !important;box-shadow:none !important;text-shadow:none !important;animation:none !important;font-size:12px !important;font-weight:500 !important;padding:5px 12px !important;letter-spacing:0 !important;}
${B} .tab-content.active > div[style*='linear-gradient'] button:hover{border-color:var(--c-accent) !important;}

/* Progress bars: status track, flat fill */
${B} .progress-bar{height:6px !important;border-radius:3px !important;background:var(--c-fail) !important;overflow:hidden;}
${B} .progress-fill{background:var(--c-pass) !important;border-radius:0 !important;}

/* Modules */
${B} .module-grid{gap:8px !important;}
${B} .module-card{padding:12px 14px !important;}
${B} .module-card h3{font-size:13px !important;font-weight:600 !important;}
${B} .module-stat-value{font-size:16px !important;font-weight:600 !important;}
${B} .module-stat-label{color:var(--c-muted) !important;font-size:11px !important;}

/* Tables */
${B} .data-table{background:var(--c-card) !important;border:1px solid var(--c-border) !important;border-radius:6px;border-collapse:separate;border-spacing:0;overflow:hidden;box-shadow:none !important;}
${B} .data-table th{background:var(--c-surface) !important;color:var(--c-muted) !important;font-size:11px !important;font-weight:600 !important;text-transform:none !important;padding:8px 12px !important;border-bottom:1px solid var(--c-border) !important;}
${B} .data-table td{padding:7px 12px !important;color:var(--c-text) !important;border-bottom:1px solid var(--c-border) !important;font-size:12px;}
${B} .data-table tbody tr{background:var(--c-card) !important;}
${B} .data-table tbody tr:hover{background:var(--c-surface) !important;}

/* Overview: compact, single-screen layout */
${B} #overviewTab{padding:10px 16px !important;}
${B} #overviewTab > h2{font-size:15px !important;margin:0 0 8px !important;}
${B} #overviewTab > div[style*='linear-gradient']{padding:8px 12px !important;margin-bottom:8px !important;}
${B} #overviewTab > div[style*='linear-gradient'] > div:first-child{margin-bottom:6px !important;}
${B} #overviewTab > div[style*='linear-gradient'] h3{font-size:13px !important;}
${B} #overviewTab > div[style*='linear-gradient'] [style*='font-size: 13px'],${B} #overviewTab > div[style*='linear-gradient'] [style*='font-size: 12px']{font-size:12px !important;}
${B} #overviewTab > div[style*='background: white']{padding:8px 12px !important;margin-bottom:8px !important;}
${B} #overviewTab > div[style*='background: white'] h3{font-size:13px !important;margin:0 0 6px !important;}
${B} #overviewTab > div[style*='background: white'] > div:last-child{margin-top:6px !important;}
${B} #overviewTab > div[style*='repeat(auto-fit']{gap:8px !important;}
${B} #overviewTab > div[style*='repeat(auto-fit'] > div{padding:8px 12px !important;}
${B} #overviewTab > div[style*='repeat(auto-fit'] > div > div:first-child{margin-bottom:2px !important;}
${B} #overviewTab > div[style*='repeat(auto-fit'] [style*='font-size: 28px']{font-size:16px !important;}
${B} #overviewTab > div[style*='margin-top: 30px']{margin-top:10px !important;}
${B} #overviewTab > div[style*='margin-top: 30px'] h3{font-size:13px !important;margin:0 0 6px !important;}
${B} #overviewTab > div[style*='margin-top: 30px'] > p{display:none !important;}
${B} #overviewTab .module-grid{grid-template-columns:repeat(auto-fill,minmax(300px,1fr)) !important;}
${B} #overviewTab .module-card{padding:8px 12px !important;}
${B} #overviewTab .module-card .progress-bar{margin:6px 0 !important;}
${B} #overviewTab .module-stat-value{font-size:14px !important;}

@media (max-height:780px) and (min-width:701px){
${B} #overviewTab{padding:8px 14px !important;}
${B} #overviewTab > h2{display:none !important;}
${B} #overviewTab > div[style*='linear-gradient']{padding:6px 10px !important;margin-bottom:6px !important;}
${B} #overviewTab > div[style*='linear-gradient'] > div:first-child{margin-bottom:4px !important;}
${B} #overviewTab > div[style*='linear-gradient'] > div[style*='backdrop-filter']{padding:0 !important;}
${B} #overviewTab > div[style*='background: white']{padding:6px 10px !important;margin-bottom:6px !important;}
${B} #overviewTab > div[style*='background: white'] > div:last-child{margin-top:3px !important;}
${B} #overviewTab > div[style*='repeat(auto-fit'] > div{padding:5px 10px !important;}
${B} #overviewTab > div[style*='margin-top: 30px']{margin-top:6px !important;}
${B} #overviewTab .module-card{padding:5px 10px !important;}
}
@media (max-width:700px){
${B} .tab-button{padding:9px 9px !important;}
${B} .sidebar-nav{padding:0 4px !important;}
${B} #overviewTab{padding:8px !important;}
${B} .tab-content{padding:10px !important;}
${B} #overviewTab .module-grid{grid-template-columns:1fr !important;}
${B} .data-table{display:block;overflow-x:auto;}
}

${theme === "light" ? `
/* Light theme: insight cards embed dark-theme colours (pale text, white tints); make their expandable details readable */
${B} .tab-content details > summary[class*='summary']{color:var(--c-text) !important;background:transparent !important;border:1px solid var(--c-border) !important;border-radius:4px !important;}
${B} .tab-content details > summary[class*='summary']:hover{background:var(--c-surface) !important;}
${B} .tab-content details > summary[class*='summary'] *{color:inherit !important;}
${B} .tab-content details > div,${B} .tab-content details > div *{color:var(--c-text) !important;}
${B} .tab-content details > div [style*='background: rgba(255,255,255'],${B} .tab-content details > div [style*='background:rgba(255,255,255']{background:var(--c-surface) !important;}
${B} .tab-content details > div [style*='color: #fca5a5'],${B} .tab-content details > div [style*='color:#fca5a5']{color:var(--c-fail) !important;}
${B} .tab-content details > div [style*='color: #fde047'],${B} .tab-content details > div [style*='color:#fde047']{color:var(--c-warn) !important;}
${B} .tab-content details > div{border-left-color:var(--c-border) !important;}
` : ""}
/* Controls */
${B} .filter-input,${B} .tab-content select,${B} .tab-content input[type='text'],${B} .tab-content input[type='search']{background:var(--c-bg) !important;color:var(--c-text) !important;border:1px solid var(--c-border) !important;border-radius:6px !important;padding:5px 10px !important;font-size:12px !important;}
${B} .filter-input:focus,${B} .tab-content select:focus{outline:2px solid var(--c-accent);outline-offset:-1px;}
${B} .filter-container{background:transparent !important;border:0 !important;}
`;
}

module.exports = { TOKENS, shellCss, bridgeCss, iconInline };
