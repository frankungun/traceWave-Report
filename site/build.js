#!/usr/bin/env node
// Static site generator for the traceWave product site. Output goes to ../public.
// No dependencies. Does not touch the reporting engine (../scripts).
const fs = require("fs");
const path = require("path");
const PUB = path.join(__dirname, "..", "public");
const SITE = "https://tracewave-report.pages.dev";
const REPO = "https://github.com/frankungun/traceWave-Report";
const INSTALL = "npm install git+https://github.com/frankungun/traceWave-Report.git";
const TODAY = "2026-12-23";

/* ---------- icons (Lucide-style, 24px stroke) ---------- */
const P = {
  video: '<path d="m16 13 5.2 3.1a.5.5 0 0 0 .8-.4V8.3a.5.5 0 0 0-.8-.4L16 11"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  terminal: '<polyline points="4 17 10 11 4 5"/><line x1="12" x2="20" y1="19" y2="19"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.7 8.9a1 1 0 0 1-.6 0C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.2-2.7a1.2 1.2 0 0 1 1.6 0C14.5 3.8 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  gauge: '<path d="m12 14 4-4"/><path d="M3.3 19a10 10 0 1 1 17.4 0"/>',
  rocket: '<path d="M4.5 16.5c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.7-.8.7-2.1-.1-2.9a2.2 2.2 0 0 0-2.9-.1"/><path d="m12 15-3-3a22 22 0 0 1 2-3.9A12.9 12.9 0 0 1 22 2c0 2.7-.8 7.5-6 11a22 22 0 0 1-4 2"/><path d="M9 12H4s.6-3 2-4c1.6-1.1 5 0 5 0"/><path d="M12 15v5s3-.6 4-2c1.1-1.6 0-5 0-5"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  copy: '<rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2m-7.1-17.1 1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4 1.4-1.4"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9"/>',
  menu: '<line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="18" y2="18"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  github: '<path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.1-1.4-.4-2.7-1.3-3.7.4-1.1.4-2.4 0-3.5 0 0-1.1-.3-3.5 1.3a12 12 0 0 0-6.4 0C6.4 2.2 5.3 2.5 5.3 2.5c-.4 1.1-.4 2.4 0 3.5A5.4 5.4 0 0 0 4 9.5c0 3.5 3 5.500 6 5.500-.4.4-.8 1.100-.9 2.100V22"/><path d="M9 18c-4.500 1.500-5-2.500-7-3"/>',
  layers: '<path d="m12.8 2.2 8.600 3.900a.6.6 0 0 1 0 1.100l-8.600 3.900a2 2 0 0 1-1.700 0L2.600 7.200a.6.6 0 0 1 0-1.100l8.600-3.900a2 2 0 0 1 1.700 0z"/><path d="m22 17.700-9.100 4.100a2 2 0 0 1-1.700 0L2 17.700"/><path d="m22 12.700-9.100 4.100a2 2 0 0 1-1.700 0L2 12.700"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8M16 13H8M16 17H8"/>',
  sliders: '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
  ext: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  bulb: '<path d="M15 14c.2-1 .7-1.700 1.500-2.500 1-.9 1.500-2.200 1.500-3.500A6 6 0 0 0 6 8c0 1 .2 2.200 1.500 3.500.7.700 1.300 1.500 1.500 2.500"/><path d="M9 18h6M10 22h4"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  tag: '<path d="M12.600 2.600A2 2 0 0 0 11.200 2H4a2 2 0 0 0-2 2v7.200a2 2 0 0 0 .6 1.400l8.700 8.700a2.400 2.400 0 0 0 3.400 0l6.600-6.600a2.400 2.400 0 0 0 0-3.400z"/><circle cx="7.500" cy="7.500" r=".5"/>',
  disk: '<line x1="22" x2="2" y1="12" y2="12"/><path d="M5.500 5.100 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.400-6.900A2 2 0 0 0 16.800 4H7.200a2 2 0 0 0-1.700 1.100z"/><line x1="6" x2="6.010" y1="16" y2="16"/><line x1="10" x2="10.010" y1="16" y2="16"/>',
  alert: '<path d="m21.700 18-8-14a2 2 0 0 0-3.500 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.700-3"/><path d="M12 9v4M12 17h.01"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  arrow: '<path d="M5 12h14M12 5l7 7-7 7"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.900M16 3.100a4 4 0 0 1 0 7.800"/>',
  play: '<polygon points="6 3 20 12 6 21 6 3"/>',
  bug: '<path d="m8 2 1.900 1.900M14.100 3.900 16 2M9 7.100v-1a3 3 0 0 1 6 0v1"/><path d="M12 20c-3.300 0-6-2.700-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.300-2.700 6-6 6M12 20v-9M6.500 13H2M6.500 17H3M17.500 13H22M17 17h4M6 8c-1.500-.5-3-2-3-4M18 8c1.500-.5 3-2 3-4"/>',
};
const icon = (n, c = "") => `<svg class="ic ${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${P[n] || ""}</svg>`;
const LOGO = `<svg class="logo-mark" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="15" fill="#2f5be6"/><path d="M12 33h7l6-14 9 26 6-17 4 5h8" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="33" r="3.2" fill="#fff"/><circle cx="52" cy="29" r="3.2" fill="#fff"/></svg>`;

/* ---------- layout ---------- */
const NAV = [
  ["/demo/", "Demo"], ["/features/", "Features"], ["/getting-started/", "Getting Started"],
  ["/docs/", "Docs"], ["/integrations/", "Integrations"], ["/compare/", "Compare"], ["/changelog/", "Changelog"], ["/community/", "Community"],
];
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function code(txt, lang = "bash", label = "") {
  return `<div class="code"><div class="code-bar"><span>${esc(label || lang)}</span><button class="copy" type="button" data-copy aria-label="Copy ${esc(label || lang)} to clipboard">${icon("copy")}<span class="copy-t">Copy</span></button></div><pre><code>${esc(txt)}</code></pre></div>`;
}
function shot(name, alt, cap) {
  return `<figure class="shot"><picture><img class="shot-img" data-shot="${name}" src="/assets/img/shots/${name}-dark.png" alt="${esc(alt)}" width="1440" height="900" loading="lazy" decoding="async"></picture><figcaption>${cap}</figcaption></figure>`;
}

function layout({ file, title, desc, body, cls = "", ld = [] }) {
  const url = SITE + file.replace(/index\.html$/, "");
  const nav = NAV.map(([h, t]) => `<a href="${h}"${file.startsWith(h) ? ' aria-current="page"' : ""}>${t}</a>`).join("");
  const crumbs = ld.length ? ld.map((o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`).join("\n") : "";
  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta name="color-scheme" content="dark light">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data:; media-src 'self' data:; style-src 'self'; script-src 'self'; frame-src 'self'; connect-src 'self'; base-uri 'self'; form-action 'none'">
<meta property="og:type" content="website"><meta property="og:site_name" content="traceWave">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}"><meta property="og:image" content="${SITE}/assets/img/og.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/css/site.css">
<script src="/assets/js/theme.js"></script>
${crumbs}
</head>
<body class="${cls}">
<a class="skip" href="#main">Skip to content</a>
<header class="hdr"><div class="wrap hdr-in">
<a class="brand" href="/" aria-label="traceWave home">${LOGO}<span>trace<b>Wave</b></span></a>
<nav id="nav" class="nav" aria-label="Main">${nav}</nav>
<div class="hdr-act">
<a class="btn btn-ghost btn-sm gh" href="${REPO}" rel="noopener">${icon("github")}<span>GitHub</span></a>
<button class="icon-btn" id="theme-toggle" type="button" aria-label="Switch color theme"><span class="i-moon">${icon("moon")}</span><span class="i-sun">${icon("sun")}</span></button>
<button class="icon-btn menu-btn" id="menu-btn" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="nav"><span class="i-open">${icon("menu")}</span><span class="i-close">${icon("x")}</span></button>
</div></div></header>
<main id="main">
${body}
</main>
<footer class="ftr"><div class="wrap">
<div class="ftr-grid">
<div><a class="brand" href="/">${LOGO}<span>trace<b>Wave</b></span></a><p class="muted">Beyond Test Reporting. Open-source quality intelligence for Playwright test results. MIT licensed.</p></div>
<div><h2 class="ftr-h">Product</h2><ul><li><a href="/demo/">Live demo</a></li><li><a href="/features/">Features</a></li><li><a href="/compare/">Compare</a></li><li><a href="/changelog/">Changelog</a></li></ul></div>
<div><h2 class="ftr-h">Learn</h2><ul><li><a href="/getting-started/">Getting started</a></li><li><a href="/docs/">Documentation</a></li><li><a href="/integrations/">Integrations</a></li></ul></div>
<div><h2 class="ftr-h">Project</h2><ul><li><a href="${REPO}" rel="noopener">GitHub repository</a></li><li><a href="${REPO}/issues" rel="noopener">Issues</a></li><li><a href="/community/">Community</a></li></ul></div>
</div>
<p class="muted small">All demo data on this site is synthetic or comes from public demo sites. No analytics, no cookies, no tracking. The theme choice is stored in your browser only.</p>
</div></footer>
<script src="/assets/js/site.js" defer></script>
</body></html>`;
}

const cta = (h, p, b1, b2) => `<section class="band cta"><div class="wrap center"><h2>${h}</h2><p class="lead">${p}</p><div class="btns">${b1}${b2 || ""}</div></div></section>`;
const btn = (href, txt, kind = "primary", ic = "") => `<a class="btn btn-${kind}" href="${href}"${href.startsWith("http") ? ' rel="noopener"' : ""}>${txt}${ic ? icon(ic) : ""}</a>`;

/* ---------- pages ---------- */
const pages = {};

pages["index.html"] = layout({
  file: "/index.html",
  title: "traceWave | Beyond Test Reporting",
  desc: "Turn automated test results into actionable quality intelligence. Open-source Playwright reporting with UI, API and security analytics, run history, retries and release readiness.",
  ld: [{ "@context": "https://schema.org", "@type": "SoftwareApplication", name: "traceWave Reports", applicationCategory: "DeveloperApplication", operatingSystem: "Node.js", license: "https://opensource.org/licenses/MIT", url: SITE, codeRepository: REPO, offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } }],
  body: `
<section class="hero"><div class="wrap hero-grid">
<div class="hero-copy">
<p class="eyebrow">${icon("activity")} Open-source quality intelligence</p>
<h1>Beyond Test Reporting.</h1>
<p class="lead">Turn automated test results into actionable quality intelligence.</p>
<p class="muted">traceWave reads your Playwright results and builds one portable report: UI tests, API calls, security checks, run history, retries and an advisory release-readiness view.</p>
<div class="btns">${btn("/demo/", "Explore the live demo", "primary", "arrow")}${btn("/getting-started/", "Get started", "ghost")}</div>
<div class="installbar">${code(INSTALL, "bash", "Install")}</div>
</div>
<div class="hero-art">${shot("overview", "traceWave unified report overview with release readiness, KPI cards and trend charts", "Unified overview from a real run against public demo sites.")}</div>
</div></section>

<section class="band"><div class="wrap">
<h2 class="sec-h">What a single report gives you</h2>
<p class="lead sec-p">Every number is computed by the engine from your own test data, and each one says what it is based on.</p>
<div class="grid g4">
${[
  ["video", "Video, screenshots, steps", "Failure video, screenshots and trace steps are embedded in the report, next to the error."],
  ["terminal", "Logs and API logs", "Application logs, Playwright actions and every API call your tests record, with status and duration."],
  ["repeat", "Retries that make sense", "A retried test counts once, by its final result. Earlier failed attempts stay visible as retry history."],
  ["alert", "Expected vs unexpected errors", "A deliberate 404 is not a failure. API error responses are labelled expected or unexpected, with counts."],
  ["rocket", "Release readiness", "Advisory signals for UI, API and security, each with its basis: planned or executed tests."],
  ["clock", "Run history", "Pass-rate, duration and API response trends across runs, from local history files."],
  ["bulb", "Rule-based insights", "Deterministic rules flag new failures, slowdowns, flaky tests and recurring skips. No LLM is involved."],
  ["disk", "Portable and offline", "One HTML file with embedded charts. Open it from disk, attach it to CI or send it by email."],
].map(([i, h, p]) => `<article class="card">${icon(i, "ic-lg")}<h3>${h}</h3><p>${p}</p></article>`).join("")}
</div></div></section>

<section class="band alt"><div class="wrap">
<h2 class="sec-h">How it works</h2>
<ol class="steps">
<li><span class="n">1</span><h3>Run your tests</h3><p>Playwright writes a CTRF JSON file using the CTRF reporter. Screenshots, video and traces are kept on failure.</p></li>
<li><span class="n">2</span><h3>Add logs (optional)</h3><p>Record API calls and security checks to two JSON files to unlock the API and Security views.</p></li>
<li><span class="n">3</span><h3>Generate</h3><p>One command builds the UI report, the API report and the unified overview. History is appended automatically.</p></li>
<li><span class="n">4</span><h3>Open or share</h3><p>Open <code>reports/unified-report/index.html</code> locally or upload it as a CI artifact.</p></li>
</ol></div></section>

<section class="band"><div class="wrap split">
<div><h2 class="sec-h left">See the failure, not just the status</h2>
<p class="lead">Open a failed test and the evidence is on the same card: the error, the screenshot, the video recording and the retry history.</p>
<ul class="ticks"><li>${icon("check")}Failure details with locator and call log</li><li>${icon("check")}View Screenshot and View Video buttons per test</li><li>${icon("check")}Retry history with the reason each attempt failed</li><li>${icon("check")}Works in dark and light themes</li></ul>
${btn("/features/#evidence", "See all evidence features", "ghost", "arrow")}</div>
<div>${shot("failed", "Failed test card with failure details, View Screenshot and View Video buttons", "A real failing test from the demo run.")}</div>
</div></section>

<section class="band alt"><div class="wrap">
<h2 class="sec-h">Why traceWave</h2>
<div class="grid g3">
<article class="card"><h3>Honest numbers</h3><p>Planned and executed pass rates are separated and labelled. Skipped tests never inflate a pass rate, and a retried test is never counted twice.</p></article>
<article class="card"><h3>Advisory, not a gate</h3><p>Release readiness is a summary to support a decision. It does not block anything and does not replace review.</p></article>
<article class="card"><h3>Yours to keep</h3><p>MIT licensed, no server, no database, no tracking. Reports are static files that you control.</p></article>
</div></div></section>
${cta("Try it on sample data", "Open the interactive demo and click through real reports, no install needed.", btn("/demo/", "Open the demo", "primary", "arrow"), btn(REPO, "View on GitHub", "ghost", "github"))}`,
});

/* ----- demo ----- */
const SCEN = [
  { id: "real-run", name: "Real Playwright Run", tag: "Real execution", file: "real-run.html", desc: "A real Playwright suite run against public demo sites (TodoMVC, JSONPlaceholder, the-internet). Contains one failing UI test, one failing API test, a flaky test with retries and one skipped test, plus failure video, screenshots, logs and API logs.", look: ["Failed Tests: open a card and use View Video / View Screenshot", "Retry History on the flaky test", "API Tests: expected 404 vs unexpected errors"] },
  { id: "healthy", name: "Healthy Release", tag: "Synthetic", file: "healthy.html", desc: "A fictional e-commerce app (NovaShop) with a stable history. Use it to see what a green release looks like, including trends over 20 runs.", look: ["Release Readiness signals", "Pass Rate Trend across 20 runs"] },
  { id: "regression", name: "Regression Failure", tag: "Synthetic", file: "regression.html", desc: "A release where failures appear in the latest run after a clean history. Shows new-failure detection and the failure details.", look: ["New failures in Insights", "Failed Tests with details"] },
  { id: "security", name: "Security Alert", tag: "Synthetic", file: "security.html", desc: "Security checks with findings of different severity in the Security tab. The per-test security score in this fixture follows a documented fixture rule; real projects supply their own score.", look: ["Security tab and severity breakdown", "Release Readiness security signal"] },
  { id: "performance", name: "Performance Degradation", tag: "Synthetic", file: "performance.html", desc: "API response times and execution time drift upward over several runs. Shows duration comparisons and performance insights.", look: ["API Response Time chart", "Performance insights"] },
  { id: "realistic", name: "Realistic Mixed Run", tag: "Synthetic", file: "realistic.html", desc: "A mixed outcome on NovaShop: a repeated failure, flaky tests with retries and skipped tests, across 12 runs. Closest to a normal busy week.", look: ["Retries overview and navigation", "Skipped tests"] },
  { id: "local", name: "Local Developer Report", tag: "Synthetic", file: "local-report.html", desc: "The lightweight single-file report for local runs, without history setup. Good for a quick look before pushing.", look: ["Compact layout", "Filters and export"] },
];
pages["demo/index.html"] = layout({
  file: "/demo/index.html", cls: "page-demo",
  title: "Live demo | traceWave",
  desc: "Open real traceWave reports in your browser: a real Playwright run against public demo sites and synthetic scenarios for healthy, regression, security and performance cases.",
  body: `
<section class="page-head"><div class="wrap"><h1>Live demo</h1><p class="lead">Pick a scenario and explore a complete report. Everything runs in your browser from static files.</p>
<p class="banner" role="note">${icon("alert")}<span><b>Synthetic demonstration data — not a real production execution.</b> Only the scenario tagged <em>Real execution</em> is an actual test run, and it targets public demo sites. No company data is used anywhere.</span></p></div></section>
<section class="wrap demo-layout">
<div class="demo-pick" role="tablist" aria-label="Demo scenarios">
${SCEN.map((s, i) => `<button class="scen" role="tab" type="button" id="tab-${s.id}" aria-selected="${i === 0}" aria-controls="demo-panel" data-id="${s.id}" data-file="/demo/reports/${s.file}"><span class="scen-n">${s.name}</span><span class="tagpill ${s.tag === "Synthetic" ? "syn" : "real"}">${s.tag}</span></button>`).join("")}
</div>
<div class="demo-main" id="demo-panel" role="tabpanel" aria-labelledby="tab-real-run">
<div class="demo-info">
<h2 id="demo-title">${SCEN[0].name}</h2>
<p id="demo-desc">${SCEN[0].desc}</p>
<ul id="demo-look" class="ticks">${SCEN[0].look.map((l) => `<li>${icon("check")}${l}</li>`).join("")}</ul>
<div class="btns"><a class="btn btn-primary" id="demo-open" href="/demo/reports/real-run.html" target="_blank" rel="noopener">Open Full Report${icon("ext")}</a><a class="btn btn-ghost" id="demo-dl" href="/demo/reports/real-run.html" download="traceWave-demo-real-run.html">Download Demo Report${icon("download")}</a></div>
<p class="muted small" id="demo-size"></p>
</div>
<div class="frame-wrap"><div class="frame-load" id="frame-load"><button class="btn btn-primary" id="frame-go" type="button">${icon("play")}Load preview</button><p class="muted small">The preview is loaded on request to keep this page light.</p></div>
<iframe id="demo-frame" title="traceWave report preview" loading="lazy" hidden></iframe></div>
</div></section>
<script type="application/json" id="scen-data">${JSON.stringify(SCEN)}</script>`,
});

/* ----- features ----- */
const FEATS = [
  ["evidence", "video", "Video recording, screenshots and trace steps", "Playwright can keep a screenshot, a video and a trace for failing tests. traceWave embeds them in the report as data, so the evidence travels with the file.", ["View Screenshot and View Video buttons on every failed test card", "Video playback inside the report, no external storage", "Trace steps are extracted into a step list when a trace is attached", "Nothing is uploaded anywhere: the media is part of the HTML file"], "failed"],
  ["logs", "terminal", "Application logs and Playwright actions", "Lines your tests print are split into Playwright actions (navigate, click, fill, wait) and application logs, so the order of events is readable next to the failure.", ["Actions and logs per test", "Filter by test, module and status", "Failure details with the locator and call log"], null],
  ["api", "globe", "API logs and API analytics", "Record your API calls to a JSON file and traceWave builds a dedicated API report: calls per test, status codes, durations, slow calls and endpoint instability.", ["Expected vs unexpected HTTP errors, with labels and counts", "API Calls: No Errors / Review Required shown beside UI results", "API response time trend across runs", "Failed assertions, failed attempts and HTTP errors are counted separately"], "api"],
  ["security", "shield", "Security checks", "Feed security check results into the Security tab: findings by category and severity, per snapshot. The score and grade come from your own checker.", ["Findings by severity and category", "Security signal in Release Readiness", "The score is an input, not computed by traceWave"], "security"],
  ["retries", "repeat", "Retries and flaky tests", "Each test has one final verdict. A test that failed and then passed is flaky, counted once, and its earlier attempts remain in the card as retry history.", ["Retry history with the reason each attempt failed", "Retries overview jumps to the retried tests", "No double counting in pass rates"], null],
  ["readiness", "rocket", "Release readiness (advisory)", "Separate UI, API and security signals, each showing whether the rate is based on all planned tests or only executed ones.", ["UI Tests and API Tests status with a short reason", "Planned vs executed pass rate, clearly labelled", "Shows Not Evaluated when nothing ran, instead of a false green"], "readiness"],
  ["history", "clock", "Run history and trends", "History files let the report compare runs: pass rate, execution time and API response time, plus new-failure and slowdown detection.", ["Configurable history size and retention", "Pass Rate Trend, UI Execution Time, API Response Time", "Persist history in CI with cache or S3"], "history"],
  ["intelligence", "bulb", "Quality Intelligence (rule-based)", "Insights come from fixed, inspectable rules: failure-rate change, performance change, new failures, tag-specific spikes, low retry success, time-of-day patterns, recurring skips.", ["Severity and filters on every insight", "Deterministic: the same data gives the same result", "Not an LLM and no data leaves your machine"], "analytics"],
  ["organize", "tag", "Modules, tags and analytics", "Tests are grouped by module from the file path and by tag, with their own tabs and analytics.", ["All Tests grouped by suite", "Tags and Skipped tabs", "Export from the report"], null],
  ["config", "sliders", "Config Manager", "A visual editor for report-config.json: title, logo, theme colors, history size and analysis toggles, with copy-ready CI steps.", ["npm run config:manager", "Or edit report-config.json directly", "Or use the reportConfig.js set command"], null],
  ["local", "file", "Local developer report", "A lightweight single report for quick local runs, without the unified overview.", ["generate-ui-report-local.js", "Same visual language as the full report"], null],
  ["portable", "disk", "Portable and offline", "Reports are static HTML with Chart.js inlined. They open from disk with no network and no server.", ["Share as a CI artifact or by email", "No tracking and no external requests"], null],
  ["themes", "sun", "Dark and light themes", "The report follows a theme toggle and uses one icon set. No emoji.", ["Both themes designed for contrast", "Theme switch in the report header"], null],
];
pages["features/index.html"] = layout({
  file: "/features/index.html",
  title: "Features | traceWave",
  desc: "Video recording, screenshots, logs, API logs, security checks, retries, run history, release readiness and rule-based quality intelligence in one portable report.",
  body: `
<section class="page-head"><div class="wrap"><h1>Features, end to end</h1><p class="lead">From a failing test to a release decision: everything traceWave shows, and where it comes from.</p>
<nav class="toc" aria-label="On this page">${FEATS.map((f) => `<a href="#${f[0]}">${f[2].split(" and ")[0].split(",")[0]}</a>`).join("")}</nav></div></section>
${FEATS.map((f, i) => `<section class="band${i % 2 ? " alt" : ""}" id="${f[0]}"><div class="wrap split${i % 2 ? " rev" : ""}">
<div>${icon(f[1], "ic-lg")}<h2 class="left">${f[2]}</h2><p class="lead">${f[3]}</p><ul class="ticks">${f[4].map((t) => `<li>${icon("check")}${t}</li>`).join("")}</ul></div>
<div>${f[5] ? shot(f[5], f[2] + " screenshot", "From the demo report.") : `<div class="card plain">${icon(f[1], "ic-xl")}<p class="muted">Available in every report. Try it in the <a href="/demo/">live demo</a>.</p></div>`}</div>
</div></section>`).join("")}
<section class="band"><div class="wrap"><h2 class="sec-h">End-to-end flow</h2>
<ol class="flow"><li>${icon("play")}<b>Test run</b><span>Playwright + CTRF reporter</span></li><li>${icon("file")}<b>Inputs</b><span>results.json, api-logs.json, security-logs.json</span></li><li>${icon("layers")}<b>Engine</b><span>UI report, API report, unified overview</span></li><li>${icon("clock")}<b>History</b><span>history.json per report</span></li><li>${icon("rocket")}<b>Decision</b><span>Readiness signals and insights</span></li></ol></div></section>
${cta("Seeing is believing", "Every feature above is visible in the interactive demo.", btn("/demo/", "Open the demo", "primary", "arrow"))}`,
});

/* ----- getting started ----- */
const GH_ACTIONS = `name: tests
on: [push]
jobs:
  e2e:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: npm ci
      - run: npx playwright install --with-deps chromium
      - run: npx playwright test
      - run: npm run reports:all
        if: always()
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: tracewave-report
          path: reports/unified-report/`;
pages["getting-started/index.html"] = layout({
  file: "/getting-started/index.html",
  title: "Getting started | traceWave",
  desc: "Install traceWave Reports in a Playwright project, add the CTRF reporter, run your tests and open the unified report.",
  body: `
<section class="page-head"><div class="wrap"><h1>Getting started</h1><p class="lead">Five minutes from a Playwright project to a unified report.</p>
<p class="note">${icon("alert")}<span>traceWave is not published to npm yet. Install it from GitHub.</span></p></div></section>
<section class="wrap prose steps-v">
<h2><span class="n">1</span>Install</h2>${code(INSTALL)}
<p class="muted">Requires a Playwright project. The README states Node.js 18+; the package metadata allows &gt;=14. Use Node 18 or newer to be safe.</p>
<h2><span class="n">2</span>Add the CTRF reporter</h2>${code("npm install -D playwright-ctrf-json-reporter")}
${code(`// playwright.config.ts
reporter: [
  ["list"],
  ["playwright-ctrf-json-reporter", { outputDir: "reports/playwright-report", outputFile: "results.json" }]
],
use: { screenshot: "only-on-failure", video: "retain-on-failure", trace: "retain-on-failure" }`, "ts", "playwright.config.ts")}
<h2><span class="n">3</span>Add npm scripts</h2>${code(`{
  "scripts": {
    "reports:all": "node node_modules/tracewave-reports/scripts/generate-ui-report.js && node node_modules/tracewave-reports/scripts/generate-api-report.js && node node_modules/tracewave-reports/scripts/generate-unified-report.js",
    "reports:open": "open reports/unified-report/index.html",
    "config:manager": "node node_modules/tracewave-reports/scripts/open-config-manager.js"
  }
}`, "json", "package.json")}
<p class="muted">On Windows use <code>start</code> instead of <code>open</code>; on Linux use <code>xdg-open</code>.</p>
<h2><span class="n">4</span>(Optional) Record API calls and security checks</h2>
<p>Write your API calls to <code>src/resources/api-logs.json</code> and security checks to <code>src/resources/security-logs.json</code>. Without them the API and Security views have no data. The record shape is shown in the Config Manager's <em>Get Started</em> tab. See also the <a href="/docs/#inputs">input reference</a>.</p>
<h2><span class="n">5</span>Run and open</h2>${code("npx playwright test\nnpm run reports:all\nnpm run reports:open")}
<h2><span class="n">6</span>Run it in CI</h2>
<p>Upload the report as an artifact. To get trends, persist the <code>history.json</code> files between runs with the GitHub Actions cache or S3 (see <a href="/integrations/">Integrations</a>).</p>${code(GH_ACTIONS, "yaml", ".github/workflows/tests.yml")}
<h2>Let an AI assistant set it up</h2>
<p>Paste this prompt into your coding assistant:</p>${code("Install traceWave Reports in this Playwright project from git+https://github.com/frankungun/traceWave-Report.git. Add the CTRF JSON reporter so results go to reports/playwright-report/results.json, add the npm scripts from the traceWave README, run the tests, then run npm run reports:all. Do not change my tests.", "text", "Prompt")}
</section>
${cta("Want to see the output first?", "Open a finished report in the demo.", btn("/demo/", "Open the demo", "primary", "arrow"))}`,
});

/* ----- docs ----- */
const DOCS = [
  ["overview", "Overview"], ["inputs", "Inputs and outputs"], ["metrics", "Metric definitions"], ["verdicts", "Final verdicts and retries"], ["errors", "Expected vs unexpected errors"], ["readiness", "Release readiness"], ["intelligence", "Quality Intelligence"], ["history", "History"], ["config", "Configuration"], ["privacy", "Privacy and data"], ["limits", "Known limitations"],
];
pages["docs/index.html"] = layout({
  file: "/docs/index.html", cls: "page-docs",
  title: "Documentation | traceWave",
  desc: "How traceWave computes pass rates, final verdicts, expected vs unexpected API errors, release readiness and rule-based quality intelligence.",
  body: `
<div class="wrap docs-layout">
<aside class="docs-side"><nav aria-label="Documentation">${DOCS.map(([id, t]) => `<a href="#${id}">${t}</a>`).join("")}</nav></aside>
<article class="prose docs">
<h1>Documentation</h1>
<section id="overview"><h2>Overview</h2><p>traceWave Reports is a Node.js reporting engine. It reads test results in the CTRF format (Playwright via <code>playwright-ctrf-json-reporter</code>) plus optional API and security logs, and writes static HTML reports and history files. There is no server, database or runtime AI.</p></section>
<section id="inputs"><h2>Inputs and outputs</h2>
<div class="table-wrap"><table><thead><tr><th>Path</th><th>Role</th></tr></thead><tbody>
<tr><td><code>reports/playwright-report/results.json</code></td><td>Input: test results (CTRF). Required.</td></tr>
<tr><td><code>src/resources/api-logs.json</code></td><td>Input, optional: API calls with method, URL, status, duration.</td></tr>
<tr><td><code>src/resources/security-logs.json</code></td><td>Input, optional: security check results, score and grade.</td></tr>
<tr><td><code>report-config.json</code></td><td>Input, optional: title, logo, history and analysis settings.</td></tr>
<tr><td><code>reports/ui-test-report/index.html</code></td><td>Output: UI report, with <code>history.json</code>.</td></tr>
<tr><td><code>reports/api-logs-report/index.html</code></td><td>Output: API report, with <code>history.json</code>.</td></tr>
<tr><td><code>reports/unified-report/index.html</code></td><td>Output: combined report with the overview.</td></tr>
</tbody></table></div>
<p>The unified report embeds the UI and API reports, including screenshots and videos, as data. It is a single self-contained file.</p></section>
<section id="metrics"><h2>Metric definitions</h2>
<dl>
<dt>Planned pass rate</dt><dd>Passed tests divided by all tests in the run, with skipped tests included in the denominator. Example: 13 passed of 16 planned, with 1 skipped, is 81.3%.</dd>
<dt>Executed pass rate</dt><dd>Passed tests divided by tests that actually ran (passed + failed). Skipped tests are excluded. In the same example 13 of 15 is 86.7%.</dd>
<dt>Basis label</dt><dd>The report states which of the two a rate uses, for example "of all 16 tests (1 skipped included) · 86.7% of executed".</dd>
<dt>Not Evaluated</dt><dd>Shown when no tests of that kind ran, instead of Ready or 100%.</dd>
</dl></section>
<section id="verdicts"><h2>Final verdicts and failed attempts</h2>
<p>Each test has exactly one final verdict: the result of its last attempt. A test that failed once and then passed is <b>flaky</b>: it counts as passed, and the earlier failed attempt is kept as retry history with its error. A test whose last attempt failed counts as failed once, however many retries it used.</p>
<p>Attempts come from the reporter. When the log lacks per-attempt data, the CTRF <code>retryAttempts</code> field is used.</p></section>
<section id="errors"><h2>Expected vs unexpected HTTP errors</h2>
<p>An API error response is not always a failure: negative tests assert 404 or 401 on purpose. The API report labels each error response <b>expected</b> or <b>unexpected</b> and counts them separately. API Calls: <em>No Errors</em> or <em>Review Required</em> reflects unexpected errors in calls made during UI tests. Failed assertions, failed attempts and HTTP errors are three different counts.</p></section>
<section id="readiness"><h2>Release readiness is advisory</h2>
<p>The readiness view summarises UI, API and security signals with their basis. It is decision support. It does not block a release, it is not a certification and it cannot see what you did not test.</p></section>
<section id="intelligence"><h2>Quality Intelligence is rule-based</h2>
<p>Insights are produced by fixed rules over your history, for example: failure-rate change versus the previous run, execution slowdown, new failures, tag-specific spikes, low retry success, time-of-day failure patterns and recurring skips. There is no LLM and no network call. The same data always gives the same insights.</p></section>
<section id="history"><h2>History</h2>
<p>Each report appends to its <code>history.json</code>. Locally this just works. In CI the file must persist between runs: use the GitHub Actions cache or S3. History size and retention are configurable.</p></section>
<section id="config"><h2>Configuration</h2>
<p>Settings live in <code>report-config.json</code> in the project root: title, logo, theme colors, history size, retention and analysis toggles.</p>${code("npm run config:manager\nnode node_modules/tracewave-reports/scripts/reportConfig.js set general.reportTitle \"My Reports\"")}</section>
<section id="privacy"><h2>Privacy and data</h2>
<p>Everything runs on your machine. Reports embed the data you give them, including screenshots, videos, URLs, logs and stack traces with absolute file paths. Review a report before publishing it, and run tests from a neutral directory when you publish demos. This site's demo reports were scanned for personal paths and internal names before publication.</p></section>
<section id="limits"><h2>Known limitations</h2><ul>
<li>Not published to npm; install from GitHub.</li>
<li>Playwright with CTRF is the documented path. Other frameworks may work through CTRF, but are not verified here.</li>
<li>Security scores are inputs from your checker. In the synthetic demos the score follows a fixture rule: deductions of Critical 30, High 20, Medium 10, Low 5 and warning 5.</li>
<li>Node version: README says 18+, package metadata says &gt;=14.</li>
<li>The package description still mentions AI-powered insights; the shipped insights are rule-based.</li>
</ul></section>
</article></div>`,
});

/* ----- integrations ----- */
pages["integrations/index.html"] = layout({
  file: "/integrations/index.html",
  title: "Integrations | traceWave",
  desc: "Use traceWave with Playwright and the CTRF reporter, GitHub Actions artifacts and history persistence with cache or S3.",
  body: `
<section class="page-head"><div class="wrap"><h1>Integrations</h1><p class="lead">traceWave plugs into what you already run.</p></div></section>
<section class="wrap prose">
<div class="grid g2">
<article class="card">${icon("play", "ic-lg")}<h3>Playwright + CTRF</h3><p>The documented input path. The CTRF reporter writes <code>results.json</code>; screenshots, video and traces from Playwright are embedded.</p></article>
<article class="card">${icon("github", "ic-lg")}<h3>GitHub Actions</h3><p>Run the generators after the tests with <code>if: always()</code> and upload <code>reports/unified-report/</code> as an artifact.</p></article>
<article class="card">${icon("clock", "ic-lg")}<h3>History persistence</h3><p>Keep <code>history.json</code> between CI runs using the Actions cache or S3. The Config Manager's History &amp; CI tab has copy-ready steps.</p></article>
<article class="card">${icon("sliders", "ic-lg")}<h3>Other runners</h3><p>The engine consumes CTRF. The repository mentions other frameworks, but this site documents only Playwright because that is what has been verified.</p></article>
</div>
<h2>GitHub Actions example</h2>${code(GH_ACTIONS, "yaml", ".github/workflows/tests.yml")}
<h2>Recording API calls</h2>
<p>Wrap your API client or Playwright's request context so each call is appended to <code>src/resources/api-logs.json</code> with method, URL, status, duration and the test name. The test name format is <code>relative/spec/path &gt; describe &gt; test title</code>. The demo's real run does this with a small fixture; its source lives in the repository under <code>site/demo/real-run/</code>.</p>
</section>`,
});

/* ----- compare ----- */
pages["compare/index.html"] = layout({
  file: "/compare/index.html",
  title: "Compare | traceWave",
  desc: "How traceWave differs from Allure Report, Playwright's HTML reporter, Monocart Reporter and ReportPortal, with sources.",
  body: `
<section class="page-head"><div class="wrap"><h1>Compare</h1><p class="lead">An honest look at where traceWave fits next to well-known reporting tools.</p>
<p class="note">${icon("alert")}<span>Checked on ${TODAY} against each project's own documentation. Tools change; follow the source links before deciding. traceWave is young and is not a replacement for mature platforms.</span></p></div></section>
<section class="wrap">
<div class="table-wrap"><table class="cmp"><thead><tr><th>Tool</th><th>What it is</th><th>Where it fits</th><th>Source</th></tr></thead><tbody>
<tr><td><b>Allure Report</b></td><td>Report generator with documented features such as test steps, attachments, categories, history and retries, quality gate and self-hosted storage, with guides for several languages.</td><td>Mature, broad ecosystem. Choose it for multi-language teams and its feature depth.</td><td><a href="https://allurereport.org/docs/" rel="noopener">allurereport.org/docs</a></td></tr>
<tr><td><b>Playwright HTML Reporter</b></td><td>Built-in Playwright reporter, alongside list, line, dot, JSON, JUnit and others. Supports custom reporters.</td><td>Zero setup for a single run. traceWave adds history, API and security views, readiness and insights.</td><td><a href="https://playwright.dev/docs/test-reporters" rel="noopener">playwright.dev/docs/test-reporters</a></td></tr>
<tr><td><b>Monocart Reporter</b></td><td>A Playwright test reporter for Node.js.</td><td>Playwright-focused reporter; see its repository for current features.</td><td><a href="https://github.com/cenfun/monocart-reporter" rel="noopener">github.com/cenfun/monocart-reporter</a></td></tr>
<tr><td><b>ReportPortal</b></td><td>A test reporting platform. Its documentation site blocked our automated fetch on ${TODAY}, so no feature claims are made here.</td><td>Check the official docs for deployment model and capabilities.</td><td><a href="https://reportportal.io/docs/" rel="noopener">reportportal.io/docs</a></td></tr>
</tbody></table></div>
<h2>Where traceWave aims to be different</h2>
<ul class="ticks"><li>${icon("check")}One portable file, no server to deploy.</li><li>${icon("check")}Final verdicts per test, with planned and executed rates labelled.</li><li>${icon("check")}Expected vs unexpected HTTP errors separated in the API view.</li><li>${icon("check")}Rule-based insights that are deterministic and need no external service.</li></ul>
<h2>Where it is not (yet)</h2>
<ul class="ticks"><li>${icon("alert")}Not published to npm; small community; Playwright-first.</li><li>${icon("alert")}No multi-project server, user accounts or long-term central storage.</li></ul>
</section>`,
});

/* ----- changelog (from git history) ----- */
const CH = [
  ["2026-12-23", "Reporting accuracy and Quality Intelligence", ["Expected vs unexpected API errors, with labels and counts", "One final verdict per test; retried tests count once", "Retry history with the reason for each failed attempt, falling back to CTRF retryAttempts", "Retries overview navigates to the retried tests", "Not Evaluated shown instead of Ready/100% when nothing ran", "Release Readiness split into UI and API buttons, with a labelled basis for pass rates", "Chart.js inlined so reports work offline", "Test names, URLs and log content escaped in generated HTML", "AI insights renamed to rule-based Quality Intelligence", "Dark-theme contrast fixes; all emoji replaced by one SVG icon set"]],
  ["2026-12-18", "Cockpit design for local reports", ["Cockpit design applied to the local report", "Shared branding favicon", "Fix: Test Health Status no longer shows Healthy when tests failed"]],
  ["2026-12-17", "Cockpit redesign", ["Cockpit-style redesign with Release Readiness, KPI cards, health card and Security tab", "Insights &amp; Recommendations as compact expandable rows with filters", "Failed retry attempts ignored in readiness"]],
  ["2026-11-17", "Patch folded into source", ["A downstream patch-package patch folded into the source", "API report marks tests failed from the Playwright status, not only HTTP failures"]],
  ["2026-04-23", "Config and hub improvements", ["Config manager uses the host project root when installed from npm or git", "Hub grouping from spec, chart layout, Tag column and CSV/Excel escaping"]],
  ["2026-01-07", "Initial releases", ["Initial commit and first uploads of the reporting scripts"]],
];
pages["changelog/index.html"] = layout({
  file: "/changelog/index.html",
  title: "Changelog | traceWave",
  desc: "What changed in traceWave Reports, summarised from the project's git history.",
  body: `
<section class="page-head"><div class="wrap"><h1>Changelog</h1><p class="lead">Summarised from the repository's git history. There are no tagged releases yet; the package version is 1.0.0.</p></div></section>
<section class="wrap prose"><ol class="timeline">${CH.map(([d, t, l]) => `<li><time datetime="${d}">${d}</time><h2>${t}</h2><ul>${l.map((x) => `<li>${x}</li>`).join("")}</ul></li>`).join("")}</ol>
<p class="muted">Full history: <a href="${REPO}/commits/main" rel="noopener">commits on GitHub</a>.</p></section>`,
});

/* ----- community ----- */
pages["community/index.html"] = layout({
  file: "/community/index.html",
  title: "Community | traceWave",
  desc: "Report issues, ask questions and contribute to traceWave, an open-source MIT-licensed project.",
  body: `
<section class="page-head"><div class="wrap"><h1>Community</h1><p class="lead">traceWave is open source under the MIT license. Contributions and feedback are welcome.</p></div></section>
<section class="wrap"><div class="grid g3">
<article class="card">${icon("bug", "ic-lg")}<h3>Report a bug</h3><p>Open an issue with the traceWave version, Node version and a small results file that reproduces it. Remove private data first.</p>${btn(REPO + "/issues", "Open issues", "ghost", "ext")}</article>
<article class="card">${icon("bulb", "ic-lg")}<h3>Suggest a feature</h3><p>Describe the decision you are trying to make from a report. That helps more than a feature name.</p>${btn(REPO + "/issues", "Start a discussion", "ghost", "ext")}</article>
<article class="card">${icon("github", "ic-lg")}<h3>Contribute</h3><p>Fork the repository and send a pull request. Keep reports free of personal data and test with the demo scripts.</p>${btn(REPO, "View repository", "ghost", "ext")}</article>
</div></section>`,
});

pages["404.html"] = layout({
  file: "/404.html",
  title: "Page not found | traceWave",
  desc: "This page does not exist.",
  body: `<section class="page-head"><div class="wrap center"><h1>404</h1><p class="lead">This page could not be found.</p><div class="btns">${btn("/", "Go home", "primary")}${btn("/demo/", "Open the demo", "ghost")}</div></div></section>`,
});

/* ---------- write ---------- */
for (const [f, html] of Object.entries(pages)) {
  const out = path.join(PUB, f);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
}
fs.writeFileSync(path.join(PUB, "favicon.svg"), LOGO.replace('<svg class="logo-mark" viewBox', '<svg xmlns="http://www.w3.org/2000/svg" viewBox').replace(' aria-hidden="true"', ""));
const urls = Object.keys(pages).filter((f) => f !== "404.html").map((f) => SITE + "/" + f.replace(/index\.html$/, ""));
fs.writeFileSync(path.join(PUB, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc><lastmod>${TODAY}</lastmod></url>`).join("\n")}\n</urlset>\n`);
fs.writeFileSync(path.join(PUB, "robots.txt"), `User-agent: *\nAllow: /\nDisallow: /demo/reports/\n\nSitemap: ${SITE}/sitemap.xml\n`);
fs.writeFileSync(path.join(PUB, "_headers"), `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: SAMEORIGIN\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n\n/demo/reports/*\n  Cache-Control: public, max-age=3600\n  X-Robots-Tag: noindex\n`);
console.log("built", Object.keys(pages).length, "pages");
