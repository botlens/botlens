import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startApp, type App } from "../src/app/server.js";
import { runCli } from "../src/cli/run.js";

const hasSqlite = (() => {
  try {
    return Boolean((process.getBuiltinModule?.("node:sqlite") as { DatabaseSync?: unknown } | undefined)?.DatabaseSync);
  } catch {
    return false;
  }
})();

const GPT = "Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)";
const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
let n = 0;
const line = (day: number, ua: string, referrer = "-") =>
  `20.15.240.10 - - [${String(day).padStart(2, "0")}/Nov/2026:10:00:${String(n++ % 60).padStart(2, "0")} +0000] "GET /blog/${n} HTTP/1.1" 200 1000 "${referrer}" "${ua}"`;
const lines = (count: number, make: () => string) => Array.from({ length: count }, make).join("\n") + "\n";

/** A raw request, so tests can send Host and Origin headers that fetch() won't let us set. */
function raw(app: App, method: string, path: string, headers: Record<string, string>): Promise<number> {
  const { port } = new URL(app.url);
  return new Promise((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, method, path, headers }, (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.on("error", reject);
    req.end();
  });
}

describe.skipIf(!hasSqlite)("dashboard", () => {
  let dir: string;
  let log: string;
  let app: App;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "botlens-app-"));
    log = join(dir, "access.log");
    writeFileSync(log, lines(20, () => line(1 + (n % 4), GPT)) + lines(4, () => line(2, CHROME, "https://chatgpt.com/")));
    app = await startApp({ port: 0, interval: 0, home: join(dir, "home") });
  });
  afterAll(async () => {
    await app?.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const api = async (path: string, init?: RequestInit) => {
    const res = await fetch(new URL(path, app.url), init);
    return { status: res.status, body: (await res.json()) as Record<string, any> };
  };

  test("serves the page, manifest and icon", async () => {
    const page = await fetch(app.url);
    expect(page.headers.get("content-type")).toContain("text/html");
    const html = await page.text();
    expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest">');
    expect(html).toContain("<script>");
    const manifest = (await (await fetch(new URL("/manifest.webmanifest", app.url))).json()) as { display: string };
    expect(manifest.display).toBe("standalone");
    expect((await fetch(new URL("/icon.svg", app.url))).headers.get("content-type")).toBe("image/svg+xml");
  });

  test("add a project, then see it in the overview and its report", async () => {
    expect((await api("/api/projects")).body).toEqual([]);
    const added = await api("/api/projects", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "blog", path: log }) });
    expect(added).toEqual({ status: 201, body: { name: "blog" } });

    const list = (await api("/api/projects?period=all")).body as unknown as Array<Record<string, any>>;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: "blog", aiRequests: 20, visits: 4, topBot: "GPTBot", days: 4, crawlsPerVisit: 5 });

    const report = (await api("/api/projects/blog/report?period=all")).body;
    expect(report.project).toBe("blog");
    expect(report.bots.map((b: { name: string }) => b.name)).toEqual(["GPTBot"]);
    expect(report.daily).toHaveLength(4);

    // Periods count back from the latest day of data: 2 days → Nov 3 and 4.
    expect((await api("/api/projects/blog/report?period=2d")).body.ai.requests).toBe(10);
  });

  test("read new lines on request; the HTML report downloads", async () => {
    appendFileSync(log, lines(5, () => line(4, GPT)));
    const res = await api("/api/projects/blog/ingest", { method: "POST" });
    expect(res.body).toMatchObject({ project: "blog", lines: 5 });

    const dl = await fetch(new URL("/api/projects/blog/report?format=html&period=all", app.url));
    expect(dl.headers.get("content-disposition")).toBe('attachment; filename="botlens-blog.html"');
    expect(await dl.text()).toContain("AI crawler report");
  });

  test("errors are explained", async () => {
    expect(await api("/api/projects/nope/report")).toMatchObject({ status: 404, body: { error: expect.stringContaining('No project named "nope"') } });
    const bad = await api("/api/projects", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "x", path: join(dir, "missing.log") }) });
    expect(bad).toMatchObject({ status: 400, body: { error: expect.stringContaining("not found") } });
    expect((await api("/api/nothing")).status).toBe(404);
  });

  test("blocks other hosts and cross-site changes", async () => {
    expect(await raw(app, "GET", "/api/projects", { host: "evil.example" })).toBe(403);
    expect(await raw(app, "POST", "/api/projects/blog/ingest", { host: "127.0.0.1", origin: "https://evil.example" })).toBe(403);
    expect(await raw(app, "GET", "/api/projects", { host: "localhost:4300" })).toBe(200);
  });

  test("live events: a hello, then an event after each read", async () => {
    const controller = new AbortController();
    const res = await fetch(new URL("/api/events", app.url), { signal: controller.signal });
    const reader = res.body!.getReader();
    const next = async () => new TextDecoder().decode((await reader.read()).value);
    expect(await next()).toContain('"type":"hello"');
    appendFileSync(log, lines(2, () => line(4, GPT)));
    await api("/api/projects/blog/ingest", { method: "POST" });
    expect(await next()).toContain('"changed":["blog"]');
    controller.abort();
  });

  test("remove a project", async () => {
    expect((await api("/api/projects/blog", { method: "DELETE" })).body).toEqual({ removed: "blog" });
    expect((await api("/api/projects")).body).toEqual([]);
  });

  test("CLI: botlens app prints the address", async () => {
    const out: string[] = [];
    let started: App | undefined;
    process.env.BOTLENS_HOME = join(dir, "cli-home");
    try {
      const code = await runCli(["app", "--port", "0", "--no-open", "--interval", "0"], { stdout: (t) => out.push(t), stderr: (t) => out.push(t), color: false, onAppStart: (a) => (started = a) });
      expect(code).toBe(0);
      expect(out[0]).toMatch(/^BotLens dashboard: http:\/\/127\.0\.0\.1:\d+\/$/);
      expect((await fetch(started!.url)).status).toBe(200);
    } finally {
      await started?.close();
      delete process.env.BOTLENS_HOME;
    }
    expect(await runCli(["app", "--port", "nope"], { stdout: () => {}, stderr: (t) => out.push(t), color: false })).toBe(2);
    expect(out.at(-1)).toContain("--port must be a port number");
  });
});
