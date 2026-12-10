import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runCli } from "../src/cli/run.js";
import {
  addProject,
  checkAlerts,
  ingestProject,
  maskUrl,
  openDatabase,
  parseWebhookList,
  sendAlerts,
  webhookBody,
  type AlertEvent,
} from "../src/store/index.js";

const hasSqlite = (() => {
  try {
    return Boolean((process.getBuiltinModule?.("node:sqlite") as { DatabaseSync?: unknown } | undefined)?.DatabaseSync);
  } catch {
    return false;
  }
})();

const GPT = "Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)";
const CLAUDE = "Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)";
const PERPLEXITY = "Mozilla/5.0 (compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)";
const NOW = Date.parse("2026-11-28T12:00:00Z");

let n = 0;
const line = (day: number, ua: string) =>
  `20.15.240.${n % 250} - - [${String(day).padStart(2, "0")}/Nov/2026:10:00:00 +0000] "GET /p?n=${n++} HTTP/1.1" 200 1000 "-" "${ua}"`;
const lines = (count: number, day: number, ua: string) => Array.from({ length: count }, () => line(day, ua)).join("\n") + "\n";

/** A fetch that records what was posted. */
function fakeFetch(status = 200) {
  const calls: Array<{ url: string; body: unknown }> = [];
  const fn = (async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), body: JSON.parse(String(init?.body)) });
    return new Response("ok", { status });
  }) as typeof fetch;
  return { fn, calls };
}

describe("webhooks", () => {
  test("each service gets the body it reads", () => {
    const event: AlertEvent = { type: "test", text: "hello" };
    expect(webhookBody("https://hooks.slack.com/services/T0/B0/xyz", event)).toEqual({ text: "hello" });
    expect(webhookBody("https://discord.com/api/webhooks/1/abc", event)).toEqual({ content: "hello" });
    expect(webhookBody("https://example.com/hook", event)).toEqual({ source: "botlens", type: "test", text: "hello" });
  });

  test("URLs are checked and secrets are hidden", () => {
    expect(parseWebhookList(" https://a.example/x , https://b.example/y\n")).toEqual(["https://a.example/x", "https://b.example/y"]);
    expect(parseWebhookList(undefined)).toEqual([]);
    expect(() => parseWebhookList("ftp://a.example")).toThrow(/https/);
    expect(maskUrl("https://hooks.slack.com/services/T000/B000/secretsecret")).toBe("https://hooks.slack.com/services/T0…");
  });

  test("failures are reported, not thrown", async () => {
    const bad = fakeFetch(500);
    const failures = await sendAlerts(["https://example.com/hook"], [{ type: "test", text: "x" }], bad.fn);
    expect(failures).toEqual(["Webhook https://example.com/hook answered 500"]);
    const offline = (async () => {
      throw new Error("getaddrinfo ENOTFOUND");
    }) as unknown as typeof fetch;
    expect(await sendAlerts(["https://example.com/hook"], [{ type: "test", text: "x" }], offline)).toEqual(["Webhook https://example.com/hook: getaddrinfo ENOTFOUND"]);
  });
});

describe.skipIf(!hasSqlite)("alerts", () => {
  let dir: string;
  let home: string;
  let log: string;
  const oldHome = process.env.BOTLENS_HOME;
  const oldHooks = process.env.BOTLENS_WEBHOOKS;

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "botlens-alerts-"));
  });
  beforeEach(() => {
    home = mkdtempSync(join(dir, "home-"));
    process.env.BOTLENS_HOME = home;
    delete process.env.BOTLENS_WEBHOOKS;
    log = join(mkdtempSync(join(dir, "logs-")), "access.log");
  });
  afterAll(() => {
    if (oldHome === undefined) delete process.env.BOTLENS_HOME;
    else process.env.BOTLENS_HOME = oldHome;
    if (oldHooks === undefined) delete process.env.BOTLENS_WEBHOOKS;
    else process.env.BOTLENS_WEBHOOKS = oldHooks;
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });

  async function setup(content: string) {
    writeFileSync(log, content);
    const db = openDatabase(home);
    const project = await addProject(db, "site", log);
    await ingestProject(db, project);
    return { db, project };
  }

  test("a new crawler is reported once; the first look only remembers what's there", async () => {
    const { db, project } = await setup(lines(5, 20, GPT) + lines(5, 21, CLAUDE));
    expect(checkAlerts(db, project, NOW)).toEqual([]);

    appendFileSync(log, lines(3, 27, PERPLEXITY) + lines(2, 27, GPT));
    await ingestProject(db, project);
    const events = checkAlerts(db, project, NOW);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: "new-bot", bot: "PerplexityBot", operator: "Perplexity", day: "2026-11-27", requests: 3 });
    expect(events[0]!.text).toContain("New AI crawler on site: PerplexityBot");
    expect(checkAlerts(db, project, NOW)).toEqual([]);
    db.close();
  });

  test("a crawler that first appears in old logs isn't news", async () => {
    const { db, project } = await setup(lines(5, 25, GPT));
    checkAlerts(db, project, NOW);
    appendFileSync(log, lines(3, 2, CLAUDE));
    await ingestProject(db, project);
    expect(checkAlerts(db, project, NOW)).toEqual([]);
    db.close();
  });

  test("a spike in AI crawling is reported once, naming the main crawler", async () => {
    let content = "";
    for (let day = 20; day <= 26; day++) content += lines(100, day, GPT);
    const { db, project } = await setup(content);
    checkAlerts(db, project, NOW);

    appendFileSync(log, lines(100, 27, GPT) + lines(800, 27, CLAUDE));
    await ingestProject(db, project);
    const events = checkAlerts(db, project, NOW).filter((e) => e.type === "spike");
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: "spike", day: "2026-11-27", requests: 900, usual: 100, topBot: "ClaudeBot" });
    expect(events[0]!.text).toBe("AI crawling spike on site: 900 requests on 2026-11-27, 9.0× the usual 100 a day. Most came from ClaudeBot (800).");
    expect(checkAlerts(db, project, NOW)).toEqual([]);
    db.close();
  });

  test("small changes and old spikes don't alert", async () => {
    let content = "";
    for (let day = 20; day <= 26; day++) content += lines(10, day, GPT);
    content += lines(100, 27, GPT); // 10× the usual, but only 90 more requests
    const { db, project } = await setup(content);
    checkAlerts(db, project, NOW);
    expect(checkAlerts(db, project, NOW)).toEqual([]);

    // The same jump, but weeks ago: reading old logs shouldn't alert.
    const later = NOW + 30 * 86_400_000;
    appendFileSync(log, lines(2000, 28, GPT));
    await ingestProject(db, project);
    expect(checkAlerts(db, project, later).filter((e) => e.type === "spike")).toEqual([]);
    db.close();
  });

  test("botlens alerts add, list, test, remove, and alerts after ingest", async () => {
    const out: string[] = [];
    const err: string[] = [];
    const hook = fakeFetch();
    const io = { stdout: (t: string) => out.push(t), stderr: (t: string) => err.push(t), color: false, fetch: hook.fn };

    expect(await runCli(["alerts"], io)).toBe(0);
    expect(out.pop()).toMatch(/No webhooks yet/);
    expect(await runCli(["alerts", "test"], io)).toBe(2);

    expect(await runCli(["alerts", "add", "https://hooks.slack.com/services/T000/B000/secret"], io)).toBe(0);
    process.env.BOTLENS_WEBHOOKS = "https://example.com/hook";
    expect(await runCli(["alerts"], io)).toBe(0);
    const listing = out.pop()!;
    expect(listing).toContain("1. https://hooks.slack.com/services/T0…");
    expect(listing).toContain("https://example.com/hook (from BOTLENS_WEBHOOKS)");
    expect(listing).not.toContain("secret");

    expect(await runCli(["alerts", "test"], io)).toBe(0);
    expect(hook.calls.map((c) => c.body)).toEqual([
      { text: "BotLens test alert: webhooks are working." },
      { source: "botlens", type: "test", text: "BotLens test alert: webhooks are working." },
    ]);
    hook.calls.length = 0;

    // Alerts after ingest: the first read only remembers, the next one reports the new crawler.
    writeFileSync(log, lines(5, 26, GPT));
    expect(await runCli(["project", "add", "site", log], io)).toBe(0);
    expect(await runCli(["ingest"], io)).toBe(0);
    expect(hook.calls).toEqual([]);
    appendFileSync(log, lines(3, new Date().getUTCDate(), CLAUDE).replace(/Nov\/2026/g, new Date().toLocaleString("en-US", { month: "short", timeZone: "UTC" }) + "/" + new Date().getUTCFullYear()));
    expect(await runCli(["ingest"], io)).toBe(0);
    expect(out.some((t) => t.includes("⚑ New AI crawler on site: ClaudeBot"))).toBe(true);
    expect(hook.calls).toHaveLength(2);
    expect(hook.calls[0]!.body).toMatchObject({ text: expect.stringContaining("ClaudeBot") });

    expect(await runCli(["alerts", "remove", "1"], io)).toBe(0);
    expect(await runCli(["alerts", "remove", "1"], io)).toBe(2);
    expect(err.join("\n")).toMatch(/No saved webhook "1"/);
  });
});

describe.skipIf(!hasSqlite)("dashboard alerts", () => {
  test("the dashboard sends alerts after reading new lines and shows them live", async () => {
    const { startApp } = await import("../src/app/server.js");
    const dir = mkdtempSync(join(tmpdir(), "botlens-app-alerts-"));
    const log = join(dir, "access.log");
    const stamp = (d: Date) => `${String(d.getUTCDate()).padStart(2, "0")}/${d.toLocaleString("en-US", { month: "short", timeZone: "UTC" })}/${d.getUTCFullYear()}:10:00:00 +0000`;
    const today = (count: number, ua: string) =>
      Array.from({ length: count }, () => `20.15.240.1 - - [${stamp(new Date())}] "GET /p?n=${n++} HTTP/1.1" 200 1000 "-" "${ua}"`).join("\n") + "\n";
    writeFileSync(log, today(5, GPT));
    const hook = fakeFetch();
    const warnings: string[] = [];
    const app = await startApp({
      port: 0,
      interval: 0,
      home: join(dir, "home"),
      projects: [{ name: "site", location: log }],
      webhooks: ["https://example.com/hook"],
      fetch: hook.fn,
      onWarning: (w) => warnings.push(w),
    });
    try {
      const ingest = () => fetch(new URL("/api/projects/site/ingest", app.url), { method: "POST" });
      await ingest();
      expect(hook.calls).toEqual([]); // the first read only remembers GPTBot

      const events = await fetch(new URL("/api/events", app.url));
      const reader = events.body!.getReader();
      appendFileSync(log, today(3, CLAUDE));
      await ingest();
      expect(hook.calls).toHaveLength(1);
      expect(hook.calls[0]!.body).toMatchObject({ source: "botlens", type: "new-bot", bot: "ClaudeBot", project: "site" });

      let text = "";
      while (!text.includes('"alerts":["New AI crawler')) text += new TextDecoder().decode((await reader.read()).value);
      await reader.cancel();
      expect(warnings).toEqual([]);
    } finally {
      await app.close();
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  });
});
