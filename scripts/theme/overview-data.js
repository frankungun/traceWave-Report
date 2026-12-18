/**
 * Unified "Overview" (cockpit home) - built only from data the reports already use:
 * results.json (UI + API tests), api-logs.json, security-logs.json and the two history.json files.
 * Static HTML + inline SVG: no extra libraries, works offline.
 */
const fs = require("fs");
const path = require("path");

const FAILED_STATUSES = new Set(["failed", "timedOut", "interrupted"]);

function readJson(relPath, fallback) {
	try {
		const p = path.join(process.cwd(), relPath);
		if (!fs.existsSync(p)) return fallback;
		return JSON.parse(fs.readFileSync(p, "utf-8"));
	} catch {
		return fallback;
	}
}

const esc = (v) =>
	String(v ?? "")
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;");

// Same definition as the API report: assertion/timeout failures count, not only HTTP failures.
function isFailedLog(log) {
	if (FAILED_STATUSES.has(log?.testStatus)) return true;
	return Boolean(log?.failedApis && log.failedApis.length > 0);
}

const pct = (num, den) => (den > 0 ? (num / den) * 100 : null);
const fmtPct = (v) => (v === null ? "n/a" : `${v % 1 === 0 ? v.toFixed(0) : v.toFixed(1)}%`);
const fmtSec = (ms) => {
	const s = Math.round(ms / 1000);
	if (s >= 3600) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
	if (s >= 60) return `${Math.floor(s / 60)}m ${s % 60}s`;
	return `${s}s`;
};

function icon(kind) {
	const paths = {
		ok: "<circle cx='12' cy='12' r='10'/><path d='M8 12l3 3 5-6'/>",
		warn: "<circle cx='12' cy='12' r='10'/><path d='M12 8v5M12 16h.01'/>",
		fail: "<circle cx='12' cy='12' r='10'/><path d='M15 9l-6 6M9 9l6 6'/>",
		na: "<circle cx='12' cy='12' r='10'/><path d='M8 12h8'/>",
		alert: "<path d='M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z'/><path d='M12 9v4M12 17h.01'/>",
		check: "<path d='M20 6L9 17l-5-5'/>",
	};
	return `<svg class="ov-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths[kind]}</svg>`;
}

function lineChart({ labels, series, unit, yMin, yMax, fmt }) {
	const W = 560;
	const H = 120;
	const padL = 44;
	const padR = 14;
	const padT = 12;
	const padB = 26;
	const all = series.flatMap((s) => s.values.filter((v) => v !== null));
	if (all.length === 0) return `<div class="ov-empty">No history yet</div>`;
	let lo = yMin ?? Math.min(...all);
	let hi = yMax ?? Math.max(...all);
	if (hi === lo) {
		hi += 1;
		lo = Math.max(0, lo - 1);
	}
	const span = hi - lo;
	const n = Math.max(labels.length, 1);
	const x = (i) => padL + (n === 1 ? (W - padL - padR) / 2 : (i / (n - 1)) * (W - padL - padR));
	const y = (v) => padT + (1 - (v - lo) / span) * (H - padT - padB);
	let svg = `<svg class="ov-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img">`;
	for (let g = 0; g <= 3; g++) {
		const val = lo + (span * g) / 3;
		const gy = y(val);
		svg += `<line x1="${padL}" x2="${W - padR}" y1="${gy}" y2="${gy}" class="ov-grid"/><text x="${padL - 6}" y="${gy + 3}" class="ov-axis" text-anchor="end">${esc(fmt(val))}</text>`;
	}
	labels.forEach((l, i) => {
		if (n <= 6 || i % Math.ceil(n / 6) === 0 || i === n - 1) {
			svg += `<text x="${x(i)}" y="${H - 8}" class="ov-axis" text-anchor="middle">${esc(l)}</text>`;
		}
	});
	series.forEach((s) => {
		const pts = s.values.map((v, i) => (v === null ? null : [x(i), y(v), v]));
		const valid = pts.filter(Boolean);
		if (valid.length > 1) {
			svg += `<polyline fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" points="${valid.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ")}"/>`;
		}
		valid.forEach((p) => {
			svg += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.5" fill="${s.color}"><title>${esc(s.name)}: ${esc(fmt(p[2]))}${esc(unit || "")}</title></circle>`;
		});
	});
	svg += "</svg>";
	const legend = series
		.map((s) => `<span class="ov-legend-item"><i style="background:${s.color}"></i>${esc(s.name)}</span>`)
		.join("");
	return `${svg}<div class="ov-legend">${legend}</div>`;
}

const shortDate = (iso) => {
	const d = new Date(iso);
	return Number.isNaN(d.getTime()) ? "" : `${d.getMonth() + 1}/${d.getDate()}`;
};

function delta(curr, prev, lowerIsBetter) {
	if (curr === null || prev === null || prev === 0) return "";
	const diff = ((curr - prev) / prev) * 100;
	if (Math.abs(diff) < 0.5) return `<span class="ov-delta">no change vs previous run</span>`;
	const good = lowerIsBetter ? diff < 0 : diff > 0;
	return `<span class="ov-delta ${good ? "good" : "bad"}">${diff > 0 ? "▲" : "▼"} ${Math.abs(diff).toFixed(0)}% vs previous run</span>`;
}

function buildOverviewUnsafe({ hasUI, hasAPI, uiHistoryPath, apiHistoryPath, historyLimit = 10 }) {
	const results = readJson("reports/playwright-report/results.json", null)?.results;
	const apiLogs = readJson("src/resources/api-logs.json", []);
	const securityLogs = readJson("src/resources/security-logs.json", []);
	const uiHistory = readJson(uiHistoryPath, []);
	const apiHistory = readJson(apiHistoryPath, []);

	const tests = Array.isArray(results?.tests) ? results.tests : [];
	const summary = results?.summary || {};
	const isApiTest = (t) =>
		/[\\/]api[\\/]/.test(t.filePath || "") || (t.tags || []).some((g) => /^@(btp)?api$/i.test(g));
	const executedPass = (list) => {
		const passed = list.filter((t) => t.status === "passed").length;
		const failed = list.filter((t) => FAILED_STATUSES.has(t.status) || t.status === "failed").length;
		return { passed, failed, executed: passed + failed, total: list.length };
	};

	const apiTests = tests.filter(isApiTest);
	const uiTests = tests.filter((t) => !isApiTest(t));
	const uiStats = executedPass(uiTests);
	const apiStats = apiTests.length ? executedPass(apiTests) : null;

	// API logs failing for functional/HTTP reasons that are not already counted as failed UI/API tests.
	const failedTests = tests.filter((t) => t.status === "failed");
	// Readiness counts tests, so Playwright's verdict wins; HTTP failures only count when no verdict was logged
	// (an expected 409/401 in a passing negative test is not a release blocker).
	const isFailedTestLog = (log) => (log?.testStatus ? FAILED_STATUSES.has(log.testStatus) : isFailedLog(log));
	// api-logs.json also records the network calls of UI tests; only API tests count as "API tests" here.
	const isApiLog = (log) => /[\\/]api[\\/]|@(btp)?api\b/i.test(log?.testName || "");
	const apiOnlyLogs = Array.isArray(apiLogs) ? apiLogs.filter(isApiLog) : [];
	const failedLogs = apiOnlyLogs.filter(isFailedTestLog);
	// A log can record a failed first attempt of a test that passed on retry (flaky). When the test exists in
	// results.json its final status decides; only logs without a matching test fall back to the log verdict.
	const extraFailedLogs = failedLogs.filter(
		(log) => !tests.some((t) => t.name && String(log.testName || "").endsWith(t.name))
	);
	const failedUiCount = uiTests.filter((t) => t.status === "failed").length;
	const failedApiCount = apiTests.filter((t) => t.status === "failed").length + extraFailedLogs.length;

	// Security: only entries recorded during the current run window.
	const winStart = (summary.start || 0) - 60_000;
	const winStop = (summary.stop || 0) + 60_000;
	const inWindow = Array.isArray(securityLogs)
		? securityLogs.filter((e) => {
				const ts = new Date(e.timestamp).getTime();
				return summary.start ? ts >= winStart && ts <= winStop : true;
			})
		: [];
	const secFail = inWindow.reduce((a, e) => a + (e.counts?.fail || 0), 0);
	const secWarn = inWindow.reduce((a, e) => a + (e.counts?.warn || 0), 0);

	const totalRetries = tests.reduce((a, t) => a + (t.retries || 0), 0);
	const flaky = tests.filter((t) => t.flaky).length;

	// Focus: failing UI tests first, then API; green only when nothing failed.
	const needsReview = failedUiCount > 0 || failedApiCount > 0 || secFail > 0;
	const target = failedUiCount > 0 ? "ui" : failedApiCount > 0 ? "api" : secFail > 0 ? "security" : null;
	const reviewText =
		failedUiCount > 0
			? `${failedUiCount} failed UI test${failedUiCount > 1 ? "s need" : " needs"} attention before release.`
			: failedApiCount > 0
				? `${failedApiCount} failed API test${failedApiCount > 1 ? "s need" : " needs"} attention before release.`
				: `${secFail} security finding${secFail > 1 ? "s" : ""} need${secFail > 1 ? "" : "s"} attention before release.`;

	const rows = [];
	rows.push({
		link: failedUiCount > 0 ? "ui-failed" : "ui-all",
		linkHint: failedUiCount > 0 ? "Open the failed UI tests" : "Open all UI tests",
		label: "UI Tests",
		value: uiStats.executed ? fmtPct(pct(uiStats.passed, uiStats.executed)) : "n/a",
		kind: !uiStats.executed ? "na" : uiStats.failed > 0 ? "fail" : "ok",
		hint: uiStats.executed ? `${uiStats.passed}/${uiStats.executed} executed passed` : "No UI tests in this run",
	});
	const apiRate = apiStats
		? pct(apiStats.passed, apiStats.executed)
		: pct(apiOnlyLogs.length - failedLogs.length, apiOnlyLogs.length);
	rows.push({
		link: hasAPI && apiRate !== null ? (failedApiCount > 0 ? "api-failed" : "api-all") : null,
		linkHint: failedApiCount > 0 ? "Open the failed API tests" : "Open all API tests",
		label: "API Tests",
		value: fmtPct(apiRate),
		kind: apiRate === null ? "na" : (apiStats ? apiStats.failed : failedLogs.length) > 0 ? "fail" : "ok",
		hint: apiStats ? `${apiStats.passed}/${apiStats.executed} executed passed` : apiOnlyLogs.length ? `${apiOnlyLogs.length - failedLogs.length}/${apiOnlyLogs.length} API tests passed` : "No API tests in this run",
	});
	rows.push({
		link: "security",
		linkHint: "Open the Security findings",
		label: "Security",
		value: secFail > 0 ? `${secFail} failed${secWarn ? `, ${secWarn} warn` : ""}` : secWarn > 0 ? `${secWarn} warning${secWarn > 1 ? "s" : ""}` : inWindow.length ? "No Findings" : "n/a",
		kind: secFail > 0 ? "fail" : secWarn > 0 ? "warn" : inWindow.length ? "ok" : "na",
		hint: inWindow.length ? `${inWindow.length} security checks recorded in this run` : "No security data in this run",
	});
	rows.push({
		link: totalRetries > 0 ? "flaky" : "ui-all",
		linkHint: totalRetries > 0 ? "Open the tests that needed retries" : "Open all tests",
		label: "Retries",
		value: totalRetries > 0 ? `${totalRetries}${flaky ? ` (${flaky} flaky)` : ""}` : "0",
		kind: totalRetries > 0 ? "warn" : "ok",
		hint: totalRetries > 0 ? "Tests needed retries" : "No retries needed",
	});

	// Trends
	// History is optional (first run, CI without persisted reports, disabled retention): ignore anything malformed.
	const cleanRuns = (h) => (Array.isArray(h) ? h : []).filter((r) => r && typeof r === "object").slice(-historyLimit);
	const uiRuns = cleanRuns(uiHistory);
	const apiRuns = cleanRuns(apiHistory);
	const uiRate = uiRuns.map((r) => pct(r.stats?.summary?.passed || 0, r.stats?.summary?.tests || 0));
	const uiDur = uiRuns.map((r) => (r.stats?.summary?.duration ?? null));
	const apiRate2 = apiRuns.map((r) => {
		const logs = (Array.isArray(r.logs) ? r.logs : []).filter(isApiLog);
		return pct(logs.filter((l) => !isFailedTestLog(l)).length, logs.length);
	});
	const apiAvg = apiRuns.map((r) => {
		const logs = (Array.isArray(r.logs) ? r.logs : []).filter((l) => l.summary?.avgDuration);
		return logs.length ? logs.reduce((a, l) => a + l.summary.avgDuration, 0) / logs.length : null;
	});
	const labelsFor = (runs) => runs.map((r) => shortDate(r.timestamp));
	const trendLabels = labelsFor(uiRuns.length >= apiRuns.length ? uiRuns : apiRuns);
	const align = (vals, len) => (vals.length >= len ? vals : [...Array(len - vals.length).fill(null), ...vals]);
	const len = trendLabels.length;
	const last = (a) => a[a.length - 1] ?? null;
	const prev = (a) => (a.length > 1 ? a[a.length - 2] : null);

	const passTrend = lineChart({
		labels: trendLabels,
		unit: "%",
		yMin: 0,
		yMax: 100,
		fmt: (v) => `${Math.round(v)}`,
		series: [
			...(hasUI ? [{ name: "UI", color: "var(--c-accent)", values: align(uiRate, len) }] : []),
			...(hasAPI && apiRate2.some((v) => v !== null)
				? [{ name: "API", color: "var(--c-pass)", values: align(apiRate2, len) }]
				: []),
		],
	});
	const uiTime = lineChart({
		labels: labelsFor(uiRuns),
		unit: "s",
		yMin: 0,
		fmt: (v) => `${Math.round(v / 1000)}`,
		series: [{ name: "UI execution time", color: "var(--c-accent)", values: uiDur }],
	});
	const apiTime = lineChart({
		labels: labelsFor(apiRuns),
		unit: "ms",
		yMin: 0,
		fmt: (v) => `${Math.round(v)}`,
		series: [{ name: "API avg response time", color: "var(--c-pass)", values: apiAvg }],
	});

	const html = `
<div class="ov">
	<div class="ov-grid-top">
		<section class="ov-card ov-readiness">
			<h2>Release Readiness</h2>
			<div class="ov-readiness-body">
				<div class="ov-readiness-main">
					${
						needsReview
							? `<button type="button" class="ov-status review" ${target ? `onclick="twGo('${target === "ui" ? "ui-failed" : target === "api" ? "api-failed" : "security"}')"` : ""} title="${target ? "Open the failed tests" : ""}">${icon("alert")}<span>Review Required</span></button>
					<p class="ov-sub">${reviewText}</p>`
							: `<div class="ov-status ready">${icon("check")}<span>Ready for Release</span></div>
					<p class="ov-sub">All executed tests passed.</p>`
					}
				</div>
				<ul class="ov-checks">
					${rows.map((r) => `<li ${r.link ? `class="ov-link" role="link" tabindex="0" onclick="twGo('${r.link}')" onkeydown="if(event.key==='Enter')twGo('${r.link}')"` : ""} title="${esc(r.link ? `${r.linkHint} - ${r.hint}` : r.hint)}"><span class="ov-check ${r.kind}">${icon(r.kind)}</span><span class="ov-check-label">${esc(r.label)}</span><span class="ov-check-value">${esc(r.value)}</span></li>`).join("")}
				</ul>
			</div>
		</section>
		<div id="kpSlot" class="ov-kp-slot"></div>
	</div>
	<div class="ov-grid-charts">
		<section class="ov-card">
			<h3>Pass Rate Trend${Math.max(uiRuns.length, apiRuns.length) ? ` <span class="ov-note">last ${Math.max(uiRuns.length, apiRuns.length)} run${Math.max(uiRuns.length, apiRuns.length) > 1 ? "s" : ""}</span>` : ""}</h3>
			${passTrend}
		</section>
		<section class="ov-card">
			<h3>UI Execution Time <span class="ov-note">vs previous run</span></h3>
			${hasUI ? `${delta(last(uiDur), prev(uiDur), true)}${uiTime}` : `<div class="ov-empty">No UI report</div>`}
		</section>
		<section class="ov-card">
			<h3>API Response Time <span class="ov-note">avg per run, vs previous run</span></h3>
			${hasAPI ? `${delta(last(apiAvg), prev(apiAvg), true)}${apiTime}` : `<div class="ov-empty">No API report</div>`}
		</section>
	</div>
</div>
<script>function twMoveKpi(){var k=document.getElementById('kpBlock'),t=document.getElementById('kpSlot');if(k&&t){t.appendChild(k);}}if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',twMoveKpi);}else{twMoveKpi();}function twTab(n){var b=document.querySelector(".tab-button[data-tab='"+n+"']");if(b)b.click();}function twGo(t){if(t==='api-failed'||t==='api-all'){if(window.parent&&window.parent.openReportTab){window.parent.openReportTab('api',t==='api-failed'?'failedApis':'allTests');}return;}if(t==='ui-failed'){twTab('failed');return;}if(t==='security'){twTab('security');return;}if(t==='flaky'){twTab('tests');var f=document.getElementById('testsStatusFilter');if(f){f.value='flaky';f.dispatchEvent(new Event('change'));}return;}twTab('tests');}</script>`;

	return { html, target, needsReview };
}

const overviewCss = `
.ov{margin:0 0 8px;}
.ov h2{font-size:14px;font-weight:600;margin:0 0 8px;color:var(--c-text);}
.ov h3{font-size:13px;font-weight:600;margin:0 0 8px;color:var(--c-text);display:flex;align-items:baseline;gap:8px;}
.ov-note{font-size:11px;font-weight:400;color:var(--c-muted);}
.ov-card{background:var(--c-card);border:1px solid var(--c-border);border-radius:6px;padding:10px 14px;min-width:0;}
.ov-grid-top{display:grid;grid-template-columns:minmax(340px,0.9fr) 1.6fr;gap:8px;margin-bottom:8px;align-items:stretch;}
.ov-kp-slot .kp-card{padding:10px 12px;gap:10px;}
.ov-kp-slot .kp-icon{width:36px;height:36px;}
.ov-kp-slot .kp-icon svg{width:18px;height:18px;}
.ov-kp-slot .kp-value{font-size:20px;}
.ov-kp-slot .kp-three{margin-bottom:0;}
.ov-grid-charts{display:grid;grid-template-columns:1.3fr 1fr 1fr;gap:8px;}
.ov-readiness-body{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:center;}
.ov-readiness-main{border-right:1px solid var(--c-border);padding-right:16px;}
.ov-status{display:inline-flex;align-items:center;gap:8px;font-size:15px;font-weight:600;padding:9px 16px;border-radius:6px;border:1px solid transparent;font-family:inherit;}
button.ov-status.review{background:var(--c-warn) !important;color:#0d1117 !important;border:1px solid transparent !important;cursor:pointer;}
button.ov-status.review span{color:#0d1117 !important;}
button.ov-status.review:hover{filter:brightness(1.1);}
.ov-status.ready{background:transparent;color:var(--c-pass);border-color:var(--c-pass);}
.ov-ico{width:16px;height:16px;flex-shrink:0;}
.ov-status .ov-ico{width:18px;height:18px;}
.ov-sub{margin:8px 0 0;font-size:12px;color:var(--c-muted);line-height:1.4;}
.ov-checks{list-style:none;margin:0;padding:0;display:grid;gap:7px;}
.ov-checks li{display:grid;grid-template-columns:20px 1fr auto;gap:8px;align-items:center;font-size:13px;}
.ov-check.ok{color:var(--c-pass);} .ov-check.fail{color:var(--c-fail);} .ov-check.warn{color:var(--c-warn);} .ov-check.na{color:var(--c-skip);}
.ov-link{cursor:pointer;border-radius:4px;} .ov-link:hover .ov-check-label{text-decoration:underline;} .ov-link:focus-visible{outline:2px solid var(--c-accent);outline-offset:2px;} .ov-link .ov-check-value::after{content:' ›';color:var(--c-muted);font-weight:400;}
.ov-check-value{font-weight:600;color:var(--c-text);}
.ov-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;align-content:start;}
.ov-kpi{background:var(--c-card);border:1px solid var(--c-border);border-radius:6px;padding:10px 12px;}
.ov-kpi-label{font-size:11px;color:var(--c-muted);display:flex;align-items:center;gap:6px;margin-bottom:4px;}
.ov-kpi-value{font-size:22px;font-weight:600;line-height:1.2;color:var(--c-text);}
.ov-kpi-value.pass{color:var(--c-pass);} .ov-kpi-value.fail{color:var(--c-fail);} .ov-kpi-value.warn{color:var(--c-warn);} .ov-kpi-value.accent{color:var(--c-accent);} .ov-kpi-value.skip{color:var(--c-skip);}
.ov-dot{width:8px;height:8px;border-radius:50%;background:var(--c-skip);flex-shrink:0;}
.ov-dot.pass{background:var(--c-pass);} .ov-dot.fail{background:var(--c-fail);} .ov-dot.warn{background:var(--c-warn);} .ov-dot.accent{background:var(--c-accent);}
.ov-chart{width:100%;height:120px;display:block;}
.ov-grid{stroke:var(--c-border);stroke-width:1;}
.ov-axis{fill:var(--c-muted);font-size:10px;}
.ov-legend{display:flex;gap:14px;font-size:11px;color:var(--c-muted);margin-top:4px;}
.ov-legend-item{display:inline-flex;align-items:center;gap:6px;} .ov-legend-item i{width:10px;height:3px;border-radius:2px;display:inline-block;}
.ov-delta{display:inline-block;font-size:11px;color:var(--c-muted);margin-bottom:4px;}
.ov-delta.good{color:var(--c-pass);} .ov-delta.bad{color:var(--c-fail);}
.ov-empty{padding:32px 0;text-align:center;font-size:12px;color:var(--c-muted);}
@media (max-height:780px) and (min-width:1101px){.ov-chart{height:58px;}.ov-grid-charts .ov-card:not(:first-child) .ov-legend{display:none;}.ov-delta{margin-bottom:0;}.ov-card{padding:8px 12px;}.ov-readiness-body{gap:10px;}.ov-sub{margin-top:6px;}.ov-kp-slot .kp-card{padding:7px 10px;}}
@media (max-width:1100px){.ov-grid-top,.ov-grid-charts{grid-template-columns:1fr;}.ov-chart{height:110px;}.ov-kpis{grid-template-columns:repeat(2,minmax(0,1fr));}.ov-readiness-body{grid-template-columns:1fr;}.ov-readiness-main{border-right:0;padding-right:0;}}
`;


const KPI_ICONS = {
	flask: "<path d='M9 3h6M10 3v6L4.5 19a2 2 0 0 0 1.7 3h11.6a2 2 0 0 0 1.7-3L14 9V3'/><path d='M7 15h10'/>",
	pass: "<circle cx='12' cy='12' r='10'/><path d='M8 12l3 3 5-6'/>",
	fail: "<circle cx='12' cy='12' r='10'/><path d='M15 9l-6 6M9 9l6 6'/>",
	skip: "<circle cx='12' cy='12' r='10'/><path d='M8 8l4 4-4 4M13 8l4 4-4 4'/>",
	globe: "<circle cx='12' cy='12' r='10'/><path d='M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20'/>",
	shield: "<path d='M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'/><path d='M9 12l2 2 4-4'/>",
	shieldAlert: "<path d='M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'/><path d='M12 8v4M12 16h.01'/>",
	clock: "<circle cx='12' cy='12' r='10'/><path d='M12 6v6l4 2'/>",
};
const kpiIcon = (name) =>
	`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${KPI_ICONS[name]}</svg>`;

function securityInRun(securityLogs, summary) {
	if (!Array.isArray(securityLogs)) return [];
	return securityLogs.filter((e) => {
		if (!summary?.start) return true;
		const ts = new Date(e.timestamp).getTime();
		return ts >= summary.start - 60_000 && ts <= (summary.stop || summary.start) + 60_000;
	});
}

// KPI block for the UI Overview: counts, HTTP success, security findings and run duration.
function kpiBlockUnsafe({ summary, apiLogs, securityLogs, durationText }) {
	const card = (icon, tone, value, label, sub) =>
		`<div class="kp-card"><span class="kp-icon ${tone}">${kpiIcon(icon)}</span><div class="kp-body"><div class="kp-value ${tone}">${esc(value)}</div><div class="kp-label">${esc(label)}</div>${sub ? `<div class="kp-sub">${esc(sub)}</div>` : ""}</div></div>`;
	const calls = (Array.isArray(apiLogs) ? apiLogs : []).reduce(
		(a, l) => ({ ok: a.ok + (l.summary?.totalSuccessful || 0), all: a.all + (l.summary?.totalApis || 0) }),
		{ ok: 0, all: 0 }
	);
	const httpRate = pct(calls.ok, calls.all);
	const sec = securityInRun(securityLogs, summary);
	const secFail = sec.reduce((a, e) => a + (e.counts?.fail || 0), 0);
	const secWarn = sec.reduce((a, e) => a + (e.counts?.warn || 0), 0);
	return `<div id="kpBlock"><div class="kp-grid kp-four">
${card("flask", "", summary.tests ?? 0, "Total Tests")}
${card("pass", "pass", summary.passed ?? 0, "Passed")}
${card("fail", (summary.failed || 0) > 0 ? "fail" : "", summary.failed ?? 0, "Failed")}
${card("skip", "skip", summary.skipped ?? 0, "Skipped")}
</div>
<div class="kp-grid kp-three">
${card("globe", calls.all && calls.ok === calls.all ? "pass" : calls.all ? "warn" : "", calls.all ? fmtPct(httpRate) : "n/a", "HTTP Success", calls.all ? `${calls.ok.toLocaleString("en-US")} / ${calls.all.toLocaleString("en-US")}` : "No API calls recorded")}
${card(secFail > 0 ? "shieldAlert" : "shield", secFail > 0 ? "fail" : secWarn > 0 ? "warn" : sec.length ? "pass" : "", sec.length ? secFail + secWarn : "n/a", "Security Findings", !sec.length ? "No security data in this run" : secFail > 0 ? `${secFail} failed${secWarn ? `, ${secWarn} warning${secWarn > 1 ? "s" : ""}` : ""}` : secWarn > 0 ? `${secWarn} warning${secWarn > 1 ? "s" : ""}` : "No issues detected")}
${card("clock", "", durationText, "Duration", "Total run time")}
</div></div>`;
}

const SEV_ORDER = { Critical: 0, High: 1, Medium: 2, Low: 3 };

// Dedicated Security tab: findings (fail + warn) recorded during the current run.
function securityTabUnsafe({ securityLogs, summary }) {
	const entries = securityInRun(securityLogs, summary);
	const findings = [];
	let passChecks = 0;
	entries.forEach((e) => {
		(Array.isArray(e.results) ? e.results : []).forEach((r) => {
			if (r.status === "pass") passChecks++;
			else findings.push({ ...r, testName: e.testName, grade: e.grade, score: e.score });
		});
	});
	const fails = findings.filter((f) => f.status === "fail");
	const warns = findings.filter((f) => f.status === "warn");
	findings.sort(
		(a, b) =>
			(a.status === "fail" ? 0 : 1) - (b.status === "fail" ? 0 : 1) ||
			(SEV_ORDER[a.severity] ?? 9) - (SEV_ORDER[b.severity] ?? 9)
	);
	const avgScore = entries.length ? Math.round(entries.reduce((a, e) => a + (e.score || 0), 0) / entries.length) : null;
	const shortName = (n) => String(n || "").split(" > ").slice(-1)[0];
	const MAX_ROWS = 300;
	const rows = findings
		.slice(0, MAX_ROWS)
		.map(
			(f) => `<tr>
<td><span class="sec-badge ${f.status}">${f.status === "fail" ? "Fail" : "Warn"}</span></td>
<td><span class="sec-sev ${esc((f.severity || "").toLowerCase())}">${esc(f.severity || "-")}</span></td>
<td>${esc(f.category || "-")}</td>
<td>${esc(f.name || "-")}</td>
<td class="sec-details">${esc(f.details || "")}</td>
<td class="sec-test" title="${esc(f.testName)}">${esc(shortName(f.testName))}</td>
</tr>`
		)
		.join("");
	const stat = (label, value, tone) =>
		`<div class="kp-card"><div class="kp-body"><div class="kp-value ${tone || ""}">${esc(value)}</div><div class="kp-label">${esc(label)}</div></div></div>`;
	const body = entries.length
		? `<div class="kp-grid kp-four">
${stat("Tests scanned", entries.length)}
${stat("Failed checks", fails.length, fails.length ? "fail" : "pass")}
${stat("Warnings", warns.length, warns.length ? "warn" : "pass")}
${stat("Average score", avgScore === null ? "n/a" : `${avgScore}/100`)}
</div>
${
	findings.length
		? `<div class="sec-wrap"><table class="data-table sec-table"><thead><tr><th>Status</th><th>Severity</th><th>Category</th><th>Check</th><th>Details</th><th>Test</th></tr></thead><tbody>${rows}</tbody></table></div>${findings.length > MAX_ROWS ? `<p class="sec-note">Showing the first ${MAX_ROWS} of ${findings.length} findings.</p>` : ""}`
		: `<div class="sec-empty">No security findings in this run (${passChecks} checks passed).</div>`
}`
		: `<div class="sec-empty">No security data was recorded for this run.</div>`;
	const html = `<h2 style="margin-top: 0;">Security</h2>${body}`;
	return { html, fail: fails.length, warn: warns.length, total: findings.length, scanned: entries.length };
}

const securityCss = `
.sec-wrap{overflow-x:auto;border-radius:6px;}
.sec-table{width:100%;}
.sec-table td,.sec-table th{text-align:left;vertical-align:top;}
.sec-details{max-width:420px;overflow-wrap:anywhere;}
.sec-test{max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.sec-badge,.sec-sev{display:inline-block;padding:1px 8px;border-radius:999px;font-size:11px;font-weight:600;border:1px solid transparent;}
.sec-badge.fail{color:var(--c-fail,#dc2626);border-color:var(--c-fail,#dc2626);}
.sec-badge.warn{color:var(--c-warn,#b45309);border-color:var(--c-warn,#b45309);}
.sec-sev.critical,.sec-sev.high{color:var(--c-fail,#dc2626);}
.sec-sev.medium{color:var(--c-warn,#b45309);}
.sec-sev.low{color:var(--c-muted,#64748b);}
.sec-empty{padding:28px;text-align:center;font-size:13px;color:var(--c-muted,#64748b);border:1px solid var(--c-border,#d8dee6);border-radius:6px;background:var(--c-card,#fff);}
.sec-note{font-size:11px;color:var(--c-muted,#64748b);margin-top:6px;}
`;

// Test Health Status card: status on the left, three run-over-run metrics on the right.
function healthCardUnsafe(insight, total) {
	const button = `<button type="button" class="th-btn" onclick="window.switchTab('insights', document.querySelector('.tab-button[data-tab=\\'insights\\']'))">View All ${total} Insights →</button>`;
	const m = insight?.metrics;
	if (!m) {
		return `<section class="th-card"><div class="th-head"><h3>Test Health Status</h3>${button}</div><div class="th-fallback"><strong>${esc(insight?.title || "")}</strong> ${insight?.message || ""}</div></section>`;
	}
	const tone = m.passRate >= 90 ? "pass" : m.passRate >= 70 ? "warn" : "fail";
	const label = m.passRate >= 90 ? "Healthy" : "Needs Attention";
	const icon = m.passRate >= 90 ? "pass" : "warn";
	const c = m.compare;
	const arrow = (v) => (v > 0 ? "↑" : v < 0 ? "↓" : "→");
	// Lower is better for failures and durations: an increase is red, a decrease is green.
	const toneOf = (v) => (v > 0 ? "fail" : v < 0 ? "pass" : "muted");
	const pctText = (v) => `${v > 0 ? "+" : ""}${v}%`;
	const trendSvg = (v) =>
		v === 0
			? ""
			: `<svg class="th-trend" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${v > 0 ? "M3 17l6-6 4 4 8-8M15 7h6v6" : "M3 7l6 6 4-4 8 8M15 17h6v-6"}"/></svg>`;
	const delta = (v) => (c ? `<span class="th-delta ${toneOf(v)}">${arrow(v)} ${Math.abs(v)}%</span>` : "");
	const failedValue = c
		? `<span class="th-big ${toneOf(c.fail)}">${esc(pctText(c.fail))}${trendSvg(c.fail)}</span>`
		: `<span class="th-big ${m.failed > 0 ? "fail" : ""}">${m.failed}</span>`;
	const sub = c ? "vs. previous run" : "this run";
	return `<section class="th-card">
<div class="th-head"><h3>Test Health Status</h3>${button}</div>
<div class="th-body">
	<div class="th-status">
		<div class="th-state ${tone}">${KPI_SVG(icon)}<span>${label}</span></div>
		<div class="th-text">${m.passed} of ${m.tests} tests passed (${m.passRate.toFixed(1)}%)</div>
	</div>
	<div class="th-metrics">
		<div class="th-metric"><div class="th-label">Failed Tests</div>${failedValue}<div class="th-sub">${sub}</div></div>
		<div class="th-metric"><div class="th-label">Total Duration</div><div><span class="th-big">${esc(fmtSec(m.totalDurationMs))}</span> ${delta(c ? c.duration : 0)}</div><div class="th-sub">${sub}</div></div>
		<div class="th-metric"><div class="th-label">Avg. Test Duration</div><div><span class="th-big">${esc((m.avgDurationMs / 1000).toFixed(1))}s</span> ${delta(c ? c.avg : 0)}</div><div class="th-sub">${sub}</div></div>
	</div>
</div>
</section>`;
}

const KPI_SVG = (name) => {
	const paths = {
		pass: "<circle cx='12' cy='12' r='10'/><path d='M8 12l3 3 5-6'/>",
		warn: "<circle cx='12' cy='12' r='10'/><path d='M12 8v5M12 16h.01'/>",
	};
	return `<svg class="th-state-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
};

const healthCss = `
.th-card{background:var(--c-card,#fff);border:1px solid var(--c-border,#d8dee6);border-radius:6px;padding:10px 16px 12px;margin-bottom:8px;}
.th-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-bottom:8px;border-bottom:1px solid var(--c-border,#d8dee6);}
.th-head h3{margin:0;font-size:13px;font-weight:600;color:var(--c-text,#1f2937);}
button.th-btn{background:var(--c-surface,#f1f5f9) !important;color:var(--c-text,#1f2937) !important;border:1px solid var(--c-border,#d8dee6) !important;border-radius:6px !important;padding:4px 12px !important;font-size:12px !important;font-weight:500 !important;cursor:pointer;box-shadow:none !important;}
button.th-btn:hover{border-color:var(--c-accent,#2563eb) !important;}
.th-body{display:flex;align-items:center;justify-content:space-between;gap:24px;padding-top:12px;flex-wrap:wrap;}
.th-state{display:flex;align-items:center;gap:8px;font-size:17px;font-weight:600;}
.th-state.pass{color:var(--c-pass,#15803d);} .th-state.warn{color:var(--c-warn,#b45309);} .th-state.fail{color:var(--c-fail,#dc2626);}
.th-state-ico{width:20px;height:20px;flex-shrink:0;}
.th-text{margin-top:4px;font-size:13px;color:var(--c-text,#1f2937);}
.th-metrics{display:flex;gap:40px;flex-wrap:wrap;}
.th-label{font-size:12px;color:var(--c-muted,#64748b);margin-bottom:2px;}
.th-big{display:inline-flex;align-items:center;gap:6px;font-size:20px;font-weight:600;color:var(--c-text,#1f2937);}
.th-big.fail{color:var(--c-fail,#dc2626);} .th-big.pass{color:var(--c-pass,#15803d);}
.th-trend{width:16px;height:16px;}
.th-delta{font-size:12px;font-weight:500;} .th-delta.pass{color:var(--c-pass,#15803d);} .th-delta.fail{color:var(--c-fail,#dc2626);} .th-delta.muted{color:var(--c-muted,#64748b);}
.th-sub{font-size:12px;color:var(--c-muted,#64748b);margin-top:2px;}
.th-fallback{padding-top:10px;font-size:13px;color:var(--c-text,#1f2937);}
@media (max-width:700px){.th-metrics{gap:20px;}}
@media (max-height:780px) and (min-width:701px){.th-card{padding:6px 14px 8px;}.th-body{padding-top:6px;}.th-big{font-size:17px;}}
`;

const kpiCss = `
.kp-grid{display:grid;gap:8px;margin-bottom:8px;}
.kp-four{grid-template-columns:repeat(4,minmax(0,1fr));}
.kp-three{grid-template-columns:repeat(3,minmax(0,1fr));margin-bottom:16px;}
.kp-card{display:flex;align-items:center;gap:14px;padding:12px 16px;border:1px solid var(--c-border,#d8dee6);border-radius:6px;background:var(--c-card,#fff);}
.kp-icon{width:44px;height:44px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;color:var(--c-muted,#64748b);background:var(--c-surface,#f1f5f9);}
.kp-icon svg{width:22px;height:22px;}
.kp-icon.pass{color:var(--c-pass,#15803d);background:rgba(63,185,80,.14);}
.kp-icon.fail{color:var(--c-fail,#dc2626);background:rgba(248,81,73,.14);}
.kp-icon.warn{color:var(--c-warn,#b45309);background:rgba(210,153,34,.16);}
.kp-icon.skip{color:var(--c-skip,#64748b);background:var(--c-surface,#f1f5f9);}
.kp-body{min-width:0;}
.kp-value{font-size:24px;font-weight:600;line-height:1.15;color:var(--c-text,#1f2937);}
.kp-value.pass{color:var(--c-pass,#15803d);} .kp-value.fail{color:var(--c-fail,#dc2626);} .kp-value.warn{color:var(--c-warn,#b45309);}
.kp-label{font-size:12px;color:var(--c-text,#1f2937);margin-top:1px;}
.kp-sub{font-size:11px;color:var(--c-muted,#64748b);margin-top:1px;}
@media (max-width:900px){.kp-four{grid-template-columns:repeat(2,minmax(0,1fr));}.kp-three{grid-template-columns:1fr;}}
`;

// The cockpit sections are additive: if their data is missing or malformed, the report must still be generated.
function safely(fn, fallback, label) {
	return (...args) => {
		try {
			return fn(...args);
		} catch (error) {
			console.warn(`⚠️  ${label} skipped: ${error.message}`);
			return fallback(...args);
		}
	};
}

// ---------- Insights & Recommendations (presentation only) ----------
const INS_ICONS = {
	heart: '<path d="M3 12h4l2-5 4 10 2-5h6"/><path d="M12 21s-8-5-8-11a5 5 0 0 1 8-3 5 5 0 0 1 8 3c0 6-8 11-8 11z" fill="none"/>',
	bars: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
	shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
	timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
	trendUp: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>',
	trendDown: '<path d="M3 7l6 6 4-4 8 8M15 17h6v-6"/>',
	refresh: '<path d="M21 12a9 9 0 0 1-15.5 6.2M3 12A9 9 0 0 1 18.5 5.8M18 2v4h-4M6 22v-4h4"/>',
	tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.2"/>',
	box: '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
	alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',
	check: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
	skip: '<path d="M5 4l10 8-10 8zM19 5v14"/>',
	info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
	chevron: '<path d="M6 9l6 6 6-6"/>',
	clipboard: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4h6v3H9zM9 12h6M9 16h4"/>',
};
function insIcon(name, size = 18) {
	return `<svg class="ins-svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${INS_ICONS[name] || INS_ICONS.info}</svg>`;
}
function insIconFor(insight) {
	const t = String(insight.title || "").toLowerCase();
	if (/overall|health/.test(t)) return "heart";
	if (/module|performance analysis/.test(t)) return "bars";
	if (/secur/.test(t)) return "shield";
	if (/duration|slow|performance|speed/.test(t)) return "timer";
	if (/flaky|retry/.test(t)) return "refresh";
	if (/tag/.test(t)) return "tag";
	if (/skip/.test(t)) return "skip";
	if (/regression|declining|failure rate|new failures/.test(t)) return "trendUp";
	if (/improv|fewer failures|positive trend/.test(t)) return "trendDown";
	if (/module issues/.test(t)) return "box";
	if (insight.type === "critical" || insight.type === "warning") return "alert";
	if (insight.type === "success") return "check";
	return "info";
}
const INS_CATEGORY = { success: "Positive", warning: "Warning", info: "Information", critical: "Critical" };
const INS_KEY = { success: "positive", warning: "warning", info: "information", critical: "critical" };

function insStrip(html) {
	return String(html || "")
		.replace(/<style[\s\S]*?<\/style>/gi, "")
		.replace(/<[^>]+>/g, " ")
		.replace(/&nbsp;/g, " ")
		.replace(/\s+/g, " ")
		.trim();
}

function insightsPanelUnsafe(insights) {
	const list = Array.isArray(insights) ? insights : [];
	if (list.length === 0) return "";
	const catOf = (i) => INS_KEY[i.type] || "information";
	const counts = {};
	list.forEach((i) => {
		counts[catOf(i)] = (counts[catOf(i)] || 0) + 1;
	});
	const order = ["positive", "warning", "information", "critical"].filter((k) => counts[k]);
	const label = (k) => INS_CATEGORY[Object.keys(INS_KEY).find((x) => INS_KEY[x] === k)] || k;
	const cardIcon = { positive: "check", warning: "alert", information: "info", critical: "alert" };

	const rows = list
		.map((insight, idx) => {
			const cat = catOf(insight);
			const msg = String(insight.message || "");
			const cut = msg.search(/<(br|style|details|div|ul|ol|table|span|p)[\s>/]/i);
			const head = cut < 0 ? msg : msg.slice(0, cut);
			const tail = cut < 0 ? "" : msg.slice(cut).replace(/^(\s*<br\s*\/?>\s*)+/i, "");
			const segs = head.split(" | ").map((x) => x.trim()).filter(Boolean);
			const summary = insStrip(segs[0] || insStrip(msg)).replace(/\s*[:\-]\s*$/, "").slice(0, 140);
			const rest = segs.slice(1);
			let metric = "";
			if (insight.metrics && Number.isFinite(insight.metrics.passRate)) metric = `${insight.metrics.passRate}%`;
			else {
				const m = summary.match(/^(\d[\d,.]*\s*%|\d[\d,.]*\s+(?:tests?|failures?|endpoints?|modules?|errors?|calls?|findings?|tags?|runs?))(?![\w])/i);
				if (m) metric = m[1];
			}
			const bodyId = `insBody${idx}`;
			const bodyHtml =
				(rest.length ? rest.map((r) => `<div class="ins-line">${r}</div>`).join("") : "") +
				(tail ? `<div class="ins-tail">${tail}</div>` : "") +
				(!rest.length && !tail ? `<div class="ins-line">${segs[0] || msg}</div>` : "");
			return `
			<div class="ins-row ins-${cat}" data-cat="${cat}">
				<button type="button" class="ins-head" aria-expanded="false" aria-controls="${bodyId}" onclick="twToggleInsight(this)">
					<span class="ins-ico">${insIcon(insIconFor(insight))}</span>
					<span class="ins-main">
						<span class="ins-title">${esc(insight.title)}</span>
						<span class="ins-sum">${esc(summary)}</span>
					</span>
					<span class="ins-side">
						${metric ? `<span class="ins-metric">${esc(metric)}</span>` : ""}
						<span class="ins-cat">${INS_CATEGORY[insight.type] || "Information"}</span>
					</span>
					<span class="ins-chev">${insIcon("chevron", 16)}</span>
				</button>
				<div class="ins-body" id="${bodyId}" hidden>${bodyHtml}</div>
			</div>`;
		})
		.join("");

	return `
	<section class="ins-panel" aria-label="Insights and Recommendations">
		<div class="ins-top">
			<span class="ins-top-ico">${insIcon("clipboard", 20)}</span>
			<div><h3>Insights &amp; Recommendations</h3><p>Quality trends, failure patterns and predictive signals</p></div>
			<span class="ins-count">${list.length} insights</span>
		</div>
		<div class="ins-stats">${order
			.map(
				(k) => `<div class="ins-stat ins-${k}"><span class="ins-stat-n">${insIcon(cardIcon[k], 18)}${counts[k]}</span><span class="ins-stat-t">${label(k)}</span></div>`,
			)
			.join("")}</div>
		<div class="ins-filters" role="group" aria-label="Filter insights">
			<button type="button" class="ins-pill active" data-filter="all" aria-pressed="true" onclick="twFilterInsights('all',this)">All</button>
			${["warning", "positive", "information", "critical"]
				.filter((k) => counts[k])
				.map((k) => `<button type="button" class="ins-pill" data-filter="${k}" aria-pressed="false" onclick="twFilterInsights('${k}',this)">${label(k)}</button>`)
				.join("")}
		</div>
		<div class="ins-list">${rows}</div>
	</section>
	<script>
	function twToggleInsight(b){var o=b.getAttribute('aria-expanded')==='true';b.setAttribute('aria-expanded',o?'false':'true');var p=document.getElementById(b.getAttribute('aria-controls'));if(p)p.hidden=o;b.parentNode.classList.toggle('open',!o);}
	function twFilterInsights(c,btn){document.querySelectorAll('.ins-pill').forEach(function(x){var a=x===btn;x.classList.toggle('active',a);x.setAttribute('aria-pressed',a?'true':'false');});document.querySelectorAll('.ins-row').forEach(function(r){r.style.display=(c==='all'||r.getAttribute('data-cat')===c)?'':'none';});}
	</script>`;
}

const insightsCss = `
.ins-panel{color:var(--c-text,#1f2937);}
.ins-top{display:flex;align-items:center;gap:10px;margin-bottom:12px;}
.ins-top h3{margin:0;font-size:16px;font-weight:700;color:var(--c-text,#1f2937);}
.ins-top p{margin:2px 0 0;font-size:12px;color:var(--c-muted,#64748b);}
.ins-top-ico{color:var(--c-accent,#2563eb);display:inline-flex;}
.ins-count{margin-left:auto;font-size:12px;color:var(--c-muted,#64748b);}
.ins-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-bottom:12px;}
.ins-stat{background:var(--c-card,#fff);border:1px solid var(--c-border,#d8dee6);border-radius:8px;padding:10px 12px;display:flex;flex-direction:column;gap:2px;}
.ins-stat-n{display:flex;align-items:center;gap:8px;font-size:20px;font-weight:700;}
.ins-stat-t{font-size:12px;color:var(--c-muted,#64748b);}
.ins-positive .ins-stat-n,.ins-row.ins-positive .ins-metric,.ins-row.ins-positive .ins-cat{color:var(--c-pass,#15803d);}
.ins-warning .ins-stat-n,.ins-row.ins-warning .ins-metric,.ins-row.ins-warning .ins-cat{color:var(--c-warn,#b45309);}
.ins-information .ins-stat-n,.ins-row.ins-information .ins-metric,.ins-row.ins-information .ins-cat{color:var(--c-accent,#2563eb);}
.ins-critical .ins-stat-n,.ins-row.ins-critical .ins-metric,.ins-row.ins-critical .ins-cat{color:var(--c-fail,#dc2626);}
.ins-filters{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;}
.ins-pill{background:var(--c-card,#fff);color:var(--c-text,#1f2937);border:1px solid var(--c-border,#d8dee6);border-radius:999px;padding:4px 14px;font-size:12px;cursor:pointer;}
.ins-pill.active{border-color:var(--c-accent,#2563eb);box-shadow:0 0 0 1px var(--c-accent,#2563eb);}
.ins-pill:focus-visible,.ins-head:focus-visible{outline:2px solid var(--c-accent,#2563eb);outline-offset:2px;}
.ins-list{background:var(--c-card,#fff);border:1px solid var(--c-border,#d8dee6);border-radius:8px;overflow:hidden;}
.ins-row+.ins-row{border-top:1px solid var(--c-border,#d8dee6);}
.ins-head{all:unset;box-sizing:border-box;width:100%;display:flex;align-items:center;gap:12px;padding:10px 14px;cursor:pointer;}
.ins-head:hover{background:var(--c-surface,#f3f4f6);}
.ins-ico{flex:0 0 34px;height:34px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;background:var(--c-surface,#f3f4f6);}
.ins-row.ins-positive .ins-ico{color:var(--c-pass,#15803d);}.ins-row.ins-warning .ins-ico{color:var(--c-warn,#b45309);}
.ins-row.ins-information .ins-ico{color:var(--c-accent,#2563eb);}.ins-row.ins-critical .ins-ico{color:var(--c-fail,#dc2626);}
.ins-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;}
.ins-title{font-size:13px;font-weight:600;color:var(--c-text,#1f2937);}
.ins-sum{font-size:12px;color:var(--c-muted,#64748b);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.ins-side{display:flex;flex-direction:column;align-items:flex-end;gap:2px;font-size:12px;}
.ins-metric{font-weight:700;font-size:13px;}
.ins-cat{color:var(--c-muted,#64748b) !important;}
.ins-chev{color:var(--c-muted,#64748b);display:inline-flex;transition:transform .15s;}
.ins-row.open .ins-chev{transform:rotate(180deg);}
.ins-body{padding:8px 14px 8px 60px;background:var(--c-surface,#f3f4f6);font-size:12px;line-height:1.55;color:var(--c-text,#1f2937);border-top:1px solid var(--c-border,#d8dee6);overflow-wrap:anywhere;}
.ins-line{margin:2px 0;}
.ins-tail{margin-top:4px;}.ins-tail br{display:none;}.ins-tail>details,.ins-tail>div,.ins-tail>p{margin-top:0 !important;margin-bottom:6px;}.ins-body>:first-child{margin-top:0;}.ins-body>:last-child{margin-bottom:0;}
@media (max-width:700px){.ins-body{padding-left:14px}.ins-sum{white-space:normal}.ins-side{min-width:70px}}
`;
const insightsPanel = safely(insightsPanelUnsafe, () => "", "Insights panel");

const buildOverview = safely(buildOverviewUnsafe, () => ({ html: "", target: null, needsReview: false }), "Release Readiness overview");
const kpiBlock = safely(kpiBlockUnsafe, () => "", "KPI block");
const healthCard = safely(healthCardUnsafe, () => "", "Health card");
const securityTab = safely(
	securityTabUnsafe,
	() => ({ html: `<h2 style="margin-top: 0;">Security</h2><div class="sec-empty">No security data was recorded for this run.</div>`, fail: 0, warn: 0, total: 0, scanned: 0 }),
	"Security tab"
);

module.exports = { insightsPanel, insightsCss, buildOverview, overviewCss, kpiBlock, kpiCss, securityTab, securityCss, healthCard, healthCss };
