#!/usr/bin/env node
// Runs the real suite N times (earlier runs healthy, the last ones with the intentional failures) and, after every
// run, calls the real traceWave engine so run history builds up from genuine executions.
//   node run-real.js [runs=6]
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const os = require("os");
const src = __dirname;
// Run from a neutral directory so no personal or company file path ends up in the generated report.
const here = path.join(os.tmpdir(), "tracewave-demo-real-run");
const root = path.resolve(src, "../../..");
const runs = Number(process.argv[2] || 6);
fs.rmSync(here, { recursive: true, force: true });
fs.mkdirSync(here, { recursive: true });
for (const f of ["package.json", "playwright.config.ts", "fixtures.ts", "tests"]) fs.cpSync(path.join(src, f), path.join(here, f), { recursive: true });
fs.symlinkSync(path.join(src, "node_modules"), path.join(here, "node_modules"), "dir");
fs.rmSync(path.join(here, "reports"), { recursive: true, force: true });
fs.rmSync(path.join(here, "src"), { recursive: true, force: true });
fs.rmSync(path.join(here, "test-results"), { recursive: true, force: true });
fs.copyFileSync(path.join(root, "report-config.json"), path.join(here, "report-config.json"));
const cfg = JSON.parse(fs.readFileSync(path.join(here, "report-config.json"), "utf-8"));
cfg.general = { ...cfg.general, reportTitle: "traceWave Demo - Real Playwright Run", organization: "traceWave demo (public demo sites)" };
cfg.history = { ...cfg.history, maxUIReportHistory: 20, maxAPIReportHistory: 20, retentionDays: 90 };
fs.writeFileSync(path.join(here, "report-config.json"), JSON.stringify(cfg, null, 2));
const sh = (cmd, args, env = {}) => spawnSync(cmd, args, { cwd: here, env: { ...process.env, ...env }, stdio: "inherit" });
for (let i = 0; i < runs; i++) {
  const last = runs - 1;
  const env = { DEMO_FLAKY: i >= last - 1 ? "1" : "0", DEMO_BREAK: i >= last - 1 ? "1" : "0" };
  console.log(`\n=== run ${i + 1}/${runs} (flaky=${env.DEMO_FLAKY}, break=${env.DEMO_BREAK}) ===`);
  fs.rmSync(path.join(here, "src/resources"), { recursive: true, force: true });
  sh("npx", ["playwright", "test"], env); // exit code 1 on the intentional failures is expected
  for (const s of ["generate-ui-report.js", "generate-api-report.js"]) sh("node", [path.join(root, "scripts", s)]);
  if (i === last) sh("node", [path.join(root, "scripts", "generate-unified-report.js")]);
}

const out = path.join(root, "public", "demo", "reports");
fs.mkdirSync(out, { recursive: true });
fs.copyFileSync(path.join(here, "reports", "unified-report", "index.html"), path.join(out, "real-run.html"));
console.log("published public/demo/reports/real-run.html");
