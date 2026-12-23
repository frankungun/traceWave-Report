import { test as base, expect, type APIRequestContext, type Page } from "@playwright/test";
import fs from "fs";
import path from "path";

// Records what a test did on the network and which security-relevant headers the page served, in the shapes
// traceWave reads (src/resources/api-logs.json and src/resources/security-logs.json).
const OWN_HOSTS = ["demo.playwright.dev", "jsonplaceholder.typicode.com", "the-internet.herokuapp.com"];
const RES = path.join(process.cwd(), "src", "resources");
const append = (file: string, entry: unknown) => {
  fs.mkdirSync(RES, { recursive: true });
  const p = path.join(RES, file);
  const all = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf-8")) : [];
  all.push(entry);
  fs.writeFileSync(p, JSON.stringify(all, null, 1));
};
type Call = { method: string; url: string; status: number; duration: number; timestamp: string; errorText?: string };

const CHECKS: Array<[string, string, string]> = [
  ["Headers", "Content-Security-Policy header present", "Medium"],
  ["Headers", "X-Content-Type-Options header present", "Low"],
  ["Headers", "Strict-Transport-Security header present", "High"],
  ["Storage", "No token-like keys in localStorage", "Critical"],
  ["Console", "No secret-like console output", "High"],
];
const DEDUCT: Record<string, number> = { Critical: 30, High: 20, Medium: 10, Low: 5 };

export const log = (m: string) => console.log(m);

export type Tracked = { get: (u: string) => Promise<ReturnType<APIRequestContext["get"]>>; post: (u: string, o?: object) => Promise<ReturnType<APIRequestContext["post"]>>; raw: APIRequestContext };

export const test = base.extend<{ observe: void; tracked: Tracked }>({
  tracked: async ({ request }, use, info) => {
    const calls: Call[] = ((info as any)._calls ||= []);
    const wrap = (method: string) => async (url: string, opts?: object) => {
      const t0 = Date.now();
      const res = await (request as any)[method.toLowerCase()](url, opts);
      console.log(`HTTP ${method} ${url} -> ${res.status()} in ${Date.now() - t0}ms`);
      calls.push({ method, url, status: res.status(), duration: Date.now() - t0, timestamp: new Date().toISOString(), ...(res.status() >= 400 ? { errorText: `HTTP ${res.status()}` } : {}) });
      return res;
    };
    await use({ get: wrap("GET"), post: wrap("POST"), raw: request } as any);
  },
  observe: [
    async ({ page }, use, info) => {
      const calls: Call[] = ((info as any)._calls ||= []);
      const ignored: Call[] = [];
      const started = new Map<any, number>();
      const mainHeaders: Record<string, string>[] = [];
      const consoleLines: string[] = [];
      page.on("console", (m) => consoleLines.push(m.text()));
      page.on("framenavigated", (f) => { if (f === page.mainFrame() && f.url() !== "about:blank") console.log(`Navigate to ${f.url()}`); });
      page.on("request", (r) => started.set(r, Date.now()));
      page.on("response", (r) => {
        const u = new URL(r.url());
        if (OWN_HOSTS.includes(u.host) && !["image", "font", "stylesheet", "script", "media"].includes(r.request().resourceType())) console.log(`HTTP ${r.request().method()} ${r.url()} -> ${r.status()}`);
        const call: Call = { method: r.request().method(), url: r.url(), status: r.status(), duration: Date.now() - (started.get(r.request()) || Date.now()), timestamp: new Date().toISOString() };
        if (r.request().resourceType() === "document" && OWN_HOSTS.includes(u.host)) mainHeaders.push(r.headers());
        if (!OWN_HOSTS.includes(u.host) || ["image", "font", "stylesheet", "script", "media"].includes(r.request().resourceType())) ignored.push(call);
        else calls.push(r.status() >= 400 ? { ...call, errorText: `HTTP ${r.status()}` } : call);
      });
      await use();
      const status = info.status === "passed" || info.status === "skipped" ? info.status : "failed";
      const ok = calls.filter((c) => c.status < 400);
      const bad = calls.filter((c) => c.status >= 400);
      const durs = calls.map((c) => c.duration);
      const name = info.titlePath.slice(2).join(" > ");
      append("api-logs.json", {
        testName: name,
        timestamp: new Date().toISOString(),
        summary: { totalApis: calls.length, totalIgnored: ignored.length, totalFailed: bad.length, totalSuccessful: ok.length, avgDuration: durs.length ? Math.round(durs.reduce((a, b) => a + b, 0) / durs.length) : 0, maxDuration: durs.length ? Math.max(...durs) : 0 },
        successfulApis: ok, failedApis: bad, ignoredApis: ignored,
        testStatus: status,
        ...(info.error ? { testError: String(info.error.message || info.error).split("\n").slice(0, 6).join("\n") } : {}),
        gateWaitMs: 0,
      });
      if (mainHeaders.length) {
        const h = mainHeaders[0];
        let ls: string[] = [];
        try { ls = await page.evaluate(() => Object.keys(localStorage)); } catch { /* page already closed */ }
        const tokenKey = ls.find((k) => /token|secret|password|session/i.test(k));
        const secret = consoleLines.find((l) => /(api[_-]?key|secret|password)\s*[:=]/i.test(l));
        const state = (cat: string, n: string): [string, string] => {
          if (n.startsWith("Content-Security")) return h["content-security-policy"] ? ["pass", "Header present."] : ["warn", "No Content-Security-Policy header on the document response."];
          if (n.startsWith("X-Content-Type")) return h["x-content-type-options"] ? ["pass", "Header present."] : ["warn", "No X-Content-Type-Options header on the document response."];
          if (n.startsWith("Strict-Transport")) return h["strict-transport-security"] ? ["pass", "Header present."] : ["warn", "No Strict-Transport-Security header on the document response."];
          if (n.includes("localStorage")) return tokenKey ? ["fail", `localStorage key "${tokenKey}" looks token-like.`] : ["pass", "No token-like keys found."];
          return secret ? ["fail", "Console output contains a secret-like assignment."] : ["pass", "No secret-like console output."];
        };
        const results = CHECKS.map(([category, n, severity]) => { const [s, details] = state(category, n); return { category, status: s, severity, name: n, details }; });
        const counts = { pass: 0, warn: 0, fail: 0 } as Record<string, number>;
        const cb: Record<string, any> = {};
        results.forEach((r) => { counts[r.status]++; const c = (cb[r.category] ||= { total: 0, pass: 0, warn: 0, fail: 0 }); c.total++; c[r.status]++; });
        const score = Math.max(0, 100 - results.reduce((s, r) => s + (r.status === "fail" ? DEDUCT[r.severity] : r.status === "warn" ? 5 : 0), 0));
        append("security-logs.json", { timestamp: new Date().toISOString(), testName: name, project: "traceWave demo run", environment: "public demo sites", baseUrl: new URL(page.url() === "about:blank" ? "https://demo.playwright.dev" : page.url()).origin, counts, score, grade: score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : "D", categoryBreakdown: cb, results });
      }
    },
    { auto: true },
  ],
});
export { expect };
export type { Page };
