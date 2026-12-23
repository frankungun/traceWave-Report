#!/usr/bin/env node
// Generates the public demo reports with the REAL traceWave engine (scripts/generate-*.js).
//
//   node site/demo/generate-demos.js            # all scenarios
//   node site/demo/generate-demos.js healthy    # one scenario
//
// For every scenario it builds deterministic synthetic inputs for N consecutive runs, runs the engine once per
// run (time frozen with fake-date.js so history is stable) and copies the final HTML into public/demo/reports/.
// Work happens in site/demo/.work/<scenario>/ (git-ignored); only the final reports are published.
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { buildRun, DAY } = require("./lib/build-run");
const { MODULES } = require("./lib/catalog");

const ROOT = path.resolve(__dirname, "../..");
const SCRIPTS = path.join(ROOT, "scripts");
const WORK = path.join(__dirname, ".work");
const OUT = path.join(ROOT, "public", "demo", "reports");

const SCENARIOS = {
	healthy: { title: "Healthy Release", runs: 20 },
	regression: { title: "Regression Failure", runs: 20 },
	security: { title: "Security Alert", runs: 20 },
	performance: { title: "Performance Degradation", runs: 20 },
	realistic: { title: "Realistic Daily Run", runs: 12 },
	local: { title: "Local Developer Report", runs: 6, modules: ["authentication", "shopping-cart", "checkout"], local: true },
};

function engine(script, cwd, fakeNow) {
	const r = spawnSync(process.execPath, ["-r", path.join(__dirname, "fake-date.js"), path.join(SCRIPTS, script)], {
		cwd,
		env: { ...process.env, TZ: "UTC", FAKE_NOW: String(fakeNow), FORCE_COLOR: "0" },
		encoding: "utf-8",
		maxBuffer: 256 * 1024 * 1024,
	});
	if (r.status !== 0) {
		console.error(`\n[${script}] exited with ${r.status}\n${r.stdout.slice(-1500)}\n${r.stderr.slice(-1500)}`);
		process.exit(1);
	}
	return r.stdout;
}

function runScenario(name) {
	const sc = SCENARIOS[name];
	const dir = path.join(WORK, name);
	fs.rmSync(dir, { recursive: true, force: true });
	fs.mkdirSync(dir, { recursive: true });

	const config = JSON.parse(fs.readFileSync(path.join(ROOT, "report-config.json"), "utf-8"));
	config.general = { ...config.general, reportTitle: `NovaShop QA - ${sc.title}`, organization: "NovaShop (fictional demo)", timezone: "UTC" };
	config.history = { ...config.history, maxUIReportHistory: 20, maxAPIReportHistory: 20, retentionDays: 90, allTestHistoryDays: 60 };
	fs.writeFileSync(path.join(dir, "report-config.json"), JSON.stringify(config, null, 2));

	const modules = sc.modules ? MODULES.filter((m) => sc.modules.includes(m.slug)) : MODULES;
	process.stdout.write(`${sc.title}: `);
	for (let i = 0; i < sc.runs; i++) {
		const run = buildRun({ scenario: name, i, N: sc.runs, outDir: dir, modules });
		const now = run.runStop + 120000;
		engine("generate-ui-report.js", dir, now);
		engine("generate-api-report.js", dir, now);
		if (i === sc.runs - 1) {
			engine("generate-unified-report.js", dir, now);
			if (sc.local) engine("generate-ui-report-local.js", dir, now);
		}
		process.stdout.write(".");
	}
	fs.mkdirSync(OUT, { recursive: true });
	const unified = path.join(dir, "reports", "unified-report", "index.html");
	fs.copyFileSync(unified, path.join(OUT, `${name}.html`));
	const outputs = [`${name}.html`];
	if (sc.local) {
		const local = path.join(dir, "reports", "ui-test-report", "index-local.html");
		fs.copyFileSync(local, path.join(OUT, "local-report.html"));
		outputs.push("local-report.html");
	}
	const sizes = outputs.map((f) => `${f} ${(fs.statSync(path.join(OUT, f)).size / 1048576).toFixed(1)} MiB`);
	console.log(` done  (${sizes.join(", ")})`);
}

const wanted = process.argv.slice(2);
const names = wanted.length ? wanted : Object.keys(SCENARIOS);
for (const n of names) {
	if (!SCENARIOS[n]) {
		console.error(`Unknown scenario "${n}". Available: ${Object.keys(SCENARIOS).join(", ")}`);
		process.exit(1);
	}
	runScenario(n);
}
void DAY;
