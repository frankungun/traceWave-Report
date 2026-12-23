// Builds the synthetic INPUT files traceWave reads for one run of one demo scenario:
//   reports/playwright-report/results.json   (CTRF)
//   src/resources/api-logs.json
//   src/resources/security-logs.json
// Nothing here computes a report metric: pass rates, trends, readiness and insights are calculated by the
// real traceWave engine from these inputs. The only derived numbers written here are the per-test security
// score/grade, which in a real project are produced by the project's own security checker (see SECURITY_RULE).
const fs = require("fs");
const path = require("path");
const { BASE_URL, API_BASE, MODULES } = require("./catalog");
const { mulberry32, hashString, failureScreenshot } = require("./util");

const DAY = 86400000;
// Last (latest) run of every scenario. Earlier runs are one day apart.
const LAST_RUN_START = Date.UTC(2026, 11, 18, 2, 0, 0);

// Simple, documented rule used ONLY by the demo fixtures (a real security checker records its own score).
const SECURITY_RULE = { fail: { Critical: 30, High: 20, Medium: 10, Low: 5 }, warn: 5 };
const gradeOf = (s) => (s >= 90 ? "A" : s >= 80 ? "B" : s >= 70 ? "C" : s >= 60 ? "D" : "F");

const SECURITY_CHECKS = [
	["Headers", "Content-Security-Policy header present", "Medium"],
	["Headers", "X-Content-Type-Options header present", "Low"],
	["Headers", "Strict-Transport-Security header present", "High"],
	["Cookies", "Session cookie has the Secure flag", "High"],
	["Cookies", "Session cookie has HttpOnly", "High"],
	["Cookies", "SameSite attribute is set", "Medium"],
	["Storage", "No token-like values in localStorage", "Critical"],
	["Storage", "No token-like values in sessionStorage", "Critical"],
	["Console", "No secret-like console output", "High"],
	["Console", "No stack traces leaked to the console", "Medium"],
	["Network", "No secret-like request payloads", "High"],
	["Network", "No mixed-content requests", "Medium"],
	["Runtime", "Runtime guardrail baseline", "Low"],
];

// Planned failures of the final runs. Keyed by the catalog `opts.key` or by a title fragment.
const FAILURE_COPY = {
	"checkout-saved-card": {
		message: 'Error: expect(received).toHaveText(expected)\n\nExpected: "Order confirmed"\nReceived: "Payment could not be processed"\n\nCall log:\n  - expect.toHaveText with timeout 10000ms\n  - waiting for getByTestId("order-status")',
		line: 41,
		api: ["POST", "/payments/authorize", 502, "HTTP 502 Bad Gateway"],
	},
	"discount-code": {
		message: 'TimeoutError: locator.click: Timeout 10000ms exceeded.\nCall log:\n  - waiting for getByRole("button", { name: "Apply code" })\n  - locator resolved to <button disabled>Apply code</button>\n  - element is not enabled',
		line: 27,
	},
	"order-history-sort": {
		message: 'Error: expect(received).toEqual(expected)\n\nExpected: ["o-5003", "o-5002", "o-5001"]\nReceived: ["o-5001", "o-5002", "o-5003"]',
		line: 18,
	},
	"search-suggestions": {
		message: 'TimeoutError: locator.waitFor: Timeout 8000ms exceeded.\nCall log:\n  - waiting for getByRole("listbox", { name: "Suggestions" }) to be visible',
		line: 22,
	},
	"cart-quantity": {
		message: 'Error: expect(received).toHaveText(expected)\n\nExpected: "$89.00"\nReceived: "$44.50"\n\nCall log:\n  - expect.toHaveText with timeout 10000ms\n  - waiting for getByTestId("cart-total")',
		line: 33,
	},
	generic: {
		message: 'TimeoutError: page.waitForLoadState: Timeout 15000ms exceeded.\nCall log:\n  - waiting for navigation until "load"',
		line: 12,
	},
};

const keyOf = (title, opts) =>
	opts.key ||
	(title.includes("search suggestions") ? "search-suggestions" : title.includes("changing quantity") ? "cart-quantity" : null);

const SLOW_GROUPS = new Set(["catalog", "search", "checkout", "payments"]);

// What happens to one test in run `i` of `N`. Returns the attempt sequence: ["passed"], ["failed","passed"], ["failed","failed"].
function planTest({ scenario, i, N, key, title, rng, slug }) {
	const last = i === N - 1;
	const prev = i === N - 2;
	let attempts = ["passed"];
	let skipped = false;
	const flakyNoise = rng() < 0.025; // occasional history noise: a first attempt that passes on retry

	if (scenario === "healthy" || scenario === "security" || scenario === "performance") {
		if (!last && flakyNoise && key !== "checkout-saved-card") attempts = ["failed", "passed"];
	}
	// "Realistic" run: what a normal busy day looks like - mostly green, one real failure, a couple of flaky
	// tests that pass on retry, a few skipped tests, expected 4xx responses in passing negative tests.
	if (scenario === "realistic") {
		if (last) {
			if (key === "cart-quantity") attempts = ["failed", "failed"];
			else if (key === "discount-code" || key === "search-suggestions") attempts = ["failed", "passed"];
			else if (title.includes("daily sales dashboard") || title.includes("wallet payment") || title.includes("tracking link")) skipped = true;
		} else if (flakyNoise) attempts = ["failed", "passed"];
	}
	if (scenario === "regression" || scenario === "local") {
		if (last) {
			if (key === "checkout-saved-card") attempts = ["failed", "failed"];
			else if (key === "discount-code") attempts = ["failed", "passed"];
			else if (key === "order-history-sort") attempts = ["failed", "failed"];
			else if (key === "search-suggestions") attempts = ["failed", "passed"];
			else if (key === "cart-quantity") attempts = ["failed", "failed"];
			else if (scenario === "regression" && (title.includes("daily sales dashboard") || title.includes("wallet payment"))) skipped = true;
		} else if (prev && key === "discount-code") attempts = ["failed", "passed"];
		else if (!last && flakyNoise) attempts = ["failed", "passed"];
	}
	return { attempts, skipped };
}

function multipliers({ scenario, i, N, group }) {
	if (scenario !== "performance") return { api: 1, ui: 1 };
	const ramp = Math.max(0, i - (N - 9)); // the last 8 runs degrade progressively
	const m = 1 + ramp * 0.24;
	return SLOW_GROUPS.has(group) ? { api: m, ui: 1 + (m - 1) * 0.55 } : { api: 1 + ramp * 0.02, ui: 1 + ramp * 0.03 };
}

function securityFindings({ scenario, i, N, slug, title }) {
	const out = {};
	const last = i === N - 1;
	const prev = i === N - 2;
	if (scenario !== "security") return out;
	if (prev && slug === "authentication" && title.includes("log in with valid")) out["Headers|Content-Security-Policy header present"] = ["warn", "Header not set on the /account response (synthetic fixture)."];
	if (!last) return out;
	if (["authentication", "user-accounts", "checkout", "payments"].includes(slug)) out["Headers|Content-Security-Policy header present"] = ["warn", "No Content-Security-Policy header on the document response (synthetic fixture)."];
	if (slug === "authentication") {
		out["Cookies|SameSite attribute is set"] = ["fail", "Session cookie 'nova_sid' is set without a SameSite attribute (synthetic fixture)."];
		if (title.includes("log in with valid") || title.includes("register")) out["Storage|No token-like values in localStorage"] = ["fail", "Key 'nova_session_token' holds a token-like value in localStorage (synthetic example, not a real credential)."];
	}
	if (slug === "user-accounts" && title.includes("profile")) out["Console|No secret-like console output"] = ["warn", "Console output includes an email-like string (synthetic fixture)."];
	if (slug === "payments" && title.includes("card payment")) out["Network|No mixed-content requests"] = ["warn", "One image requested over http:// on the payment page (synthetic fixture)."];
	return out;
}

function buildRun({ scenario, i, N, outDir, modules = MODULES }) {
	const rng = mulberry32(hashString(`${scenario}:${i}`));
	const runStart = LAST_RUN_START - (N - 1 - i) * DAY;
	let cursor = runStart + 30000;
	const tests = [];
	const apiLogs = [];
	const securityLogs = [];
	const shotsDir = path.join(outDir, "reports", "synthetic-evidence");
	fs.mkdirSync(shotsDir, { recursive: true });
	let shotIndex = 0;
	const iso = (t) => new Date(t).toISOString();
	const tcount = { passed: 0, failed: 0, skipped: 0 };

	for (const mod of modules) {
		const file = `tests/${mod.slug}/${mod.slug}.spec.ts`;
		const relFile = `${mod.slug}/${mod.slug}.spec.ts`;
		const describe = `${mod.tag} ${mod.title}`;
		mod.tests.forEach(([title, calls, opts], tIndex) => {
			const key = keyOf(title, opts);
			const tags = ["@regression", "@e2e", mod.tag];
			if (opts.smoke) tags.unshift("@smoke");
			const name = `${tags.join(" ")} ${title}`;
			const suite = `chromium > ${file} > ${describe}`;
			const apiLogName = `${relFile} > ${describe} > ${name}`;
			const { attempts, skipped } = planTest({ scenario, i, N, key, title, rng, slug: mod.slug });
			const group = calls.find((c) => c[4])?.[4] || "general";
			const mult = multipliers({ scenario, i, N, group });
			const copy = FAILURE_COPY[key] || FAILURE_COPY.generic;
			const sec = securityFindings({ scenario, i, N, slug: mod.slug, title });

			if (skipped) {
				tcount.skipped++;
				tests.push({ name, status: "skipped", duration: 0, start: Math.floor(cursor / 1000), stop: Math.floor(cursor / 1000), rawStatus: "skipped", tags, type: "e2e", filePath: file, retries: 0, flaky: false, steps: [], suite, attachments: [], stdout: [], stderr: [], extra: { annotations: [{ type: "skip", description: "Behind feature flag nova.wallet.v2 (synthetic)" }] } });
				return;
			}

			const attemptRecords = attempts.map((status, a) => {
				const aStart = cursor;
				let t = aStart + 600;
				const success = [];
				const failed = [];
				const ignored = [];
				const stdout = [`Navigate to ${BASE_URL}/${mod.slug}\n`];
				calls.forEach(([method, p, base, status0 = 200]) => {
					const dur = Math.max(30, Math.round(base * mult.api * (0.85 + rng() * 0.3)));
					const entry = { method, url: API_BASE + p, status: status0, duration: dur, timestamp: iso(t) };
					const planned = status === "failed" && copy.api && p === copy.api[1] && method === copy.api[0];
					if (planned) {
						failed.push({ ...entry, status: copy.api[2], errorText: copy.api[3] });
						stdout.push(`HTTP ${method} ${entry.url} -> ${copy.api[2]} in ${dur}ms\n`);
					} else if (status0 >= 400) {
						failed.push({ ...entry, errorText: `HTTP ${status0}` });
						stdout.push(`HTTP ${method} ${entry.url} -> ${status0} in ${dur}ms (expected by this test)\n`);
					} else {
						success.push(entry);
						stdout.push(`HTTP ${method} ${entry.url} -> ${status0} in ${dur}ms\n`);
					}
					t += dur + 180;
				});
				// page-level calls every test makes
				for (const [method, p, base] of [["GET", "/config", 70], ["GET", "/session", 60]]) {
					const dur = Math.round(base * mult.api * (0.85 + rng() * 0.3));
					success.push({ method, url: API_BASE + p, status: 200, duration: dur, timestamp: iso(t) });
					t += dur + 90;
				}
				for (const u of ["https://cdn.novashop.example/app.js", "https://fonts.novashop.example/inter.woff2", "https://metrics.novashop.example/collect"]) {
					ignored.push({ method: "GET", url: u, status: 200, duration: Math.round(40 + rng() * 120), timestamp: iso(t) });
				}
				stdout.push(`Click the primary action on the ${mod.title} page\n`, `Wait for the result to be visible\n`);
				if (status === "failed") stdout.push(`Error: ${copy.message.split("\n")[0]}\n`);
				const all = [...success, ...failed];
				const durs = all.map((x) => x.duration);
				const dur = Math.round((3800 + rng() * 2600 + calls.length * 900) * mult.ui) + (status === "failed" ? 9000 : 0);
				cursor = aStart + dur + 800;
				const entryFor = (st) => ({
					testName: apiLogName,
					timestamp: iso(aStart + dur),
					summary: { totalApis: all.length, totalIgnored: ignored.length, totalFailed: failed.length, totalSuccessful: success.length, avgDuration: durs.length ? Math.round(durs.reduce((x, y) => x + y, 0) / durs.length) : 0, maxDuration: durs.length ? Math.max(...durs) : 0 },
					successfulApis: success,
					failedApis: failed,
					ignoredApis: ignored,
					testStatus: st,
					...(st === "failed" ? { testError: copy.message } : {}),
					gateWaitMs: 0,
				});
				apiLogs.push(entryFor(status));
				// security record per attempt
				const results = SECURITY_CHECKS.map(([category, checkName, severity]) => {
					const f = sec[`${category}|${checkName}`];
					return { category, status: f ? f[0] : "pass", severity, name: checkName, details: f ? f[1] : "No issue detected (synthetic fixture)." };
				});
				const counts = { pass: 0, warn: 0, fail: 0 };
				results.forEach((r) => counts[r.status]++);
				const score = Math.max(0, 100 - results.reduce((s, r) => s + (r.status === "fail" ? SECURITY_RULE.fail[r.severity] : r.status === "warn" ? SECURITY_RULE.warn : 0), 0));
				const categoryBreakdown = {};
				results.forEach((r) => {
					const c = (categoryBreakdown[r.category] ||= { total: 0, pass: 0, warn: 0, fail: 0 });
					c.total++;
					c[r.status]++;
				});
				securityLogs.push({ timestamp: iso(aStart + dur), testName: apiLogName, project: "NovaShop Web", environment: "staging", baseUrl: BASE_URL, counts, score, grade: gradeOf(score), categoryBreakdown, results });
				return { status, dur, aStart, stdout };
			});

			const final = attemptRecords[attemptRecords.length - 1];
			const earlier = attemptRecords.slice(0, -1);
			const stack = (line) => `${copy.message}\n    at ${`/workspace/novashop-e2e/${file}`}:${line}:${12 + (hashString(title) % 20)}`;
			const test = {
				name,
				status: final.status,
				duration: final.dur,
				start: Math.floor(final.aStart / 1000),
				stop: Math.floor((final.aStart + final.dur) / 1000),
				rawStatus: final.status,
				tags,
				type: "e2e",
				filePath: file,
				retries: attempts.length - 1,
				flaky: final.status === "passed" && attempts.length > 1,
				steps: [],
				suite,
				attachments: [],
				stdout: final.stdout,
				stderr: [],
				extra: { annotations: [] },
			};
			if (final.status === "failed") {
				test.message = copy.message;
				test.trace = stack(copy.line);
				test.snippet = `   at ../${file}:${copy.line}`;
				const shot = path.join(shotsDir, `failure-${++shotIndex}.png`);
				fs.writeFileSync(shot, failureScreenshot({ accent: [220, 38, 38] }));
				test.attachments.push({ name: "screenshot", contentType: "image/png", path: shot });
			}
			if (earlier.length) {
				test.retryAttempts = earlier.map((e) => ({ status: e.status, duration: e.dur, message: copy.message, trace: stack(copy.line), snippet: `   at ../${file}:${copy.line}` }));
			}
			tcount[final.status === "passed" ? "passed" : "failed"]++;
			tests.push(test);
		});
	}

	const results = {
		results: {
			tool: { name: "playwright" },
			summary: { tests: tests.length, passed: tcount.passed, failed: tcount.failed, pending: 0, skipped: tcount.skipped, other: 0, start: runStart, stop: cursor + 4000, suites: 0 },
			tests,
		},
	};
	const write = (rel, data) => {
		const p = path.join(outDir, rel);
		fs.mkdirSync(path.dirname(p), { recursive: true });
		fs.writeFileSync(p, JSON.stringify(data, null, 1));
	};
	write("reports/playwright-report/results.json", results);
	write("src/resources/api-logs.json", apiLogs);
	write("src/resources/security-logs.json", securityLogs);
	return { runStart, runStop: cursor + 4000, tests: tests.length };
}

module.exports = { buildRun, LAST_RUN_START, DAY };
