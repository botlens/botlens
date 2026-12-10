import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { analyze } from "../src/index.js";
import { runCli } from "../src/cli/run.js";
import { addProject, historyReport, ingestProject, listProjects, openDatabase, removeProject, requireProject } from "../src/store/index.js";

const hasSqlite = (() => {
  try {
    return Boolean((process.getBuiltinModule?.("node:sqlite") as { DatabaseSync?: unknown } | undefined)?.DatabaseSync);
  } catch {
    return false;
  }
})();

const GPT = "Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)";
const CLAUDE = "Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)";
const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

let n = 0;
/** Unique lines (a counter in the path), so first-line identities never collide by accident. */
const line = (day: number, ua: string, path = "/blog/a", referrer = "-", status = 200) =>
  `20.15.240.${n % 250} - - [${String(day).padStart(2, "0")}/Nov/2026:10:${String(n++ % 60).padStart(2, "0")}:00 +0000] "GET ${path}?n=${n} HTTP/1.1" ${status} 1000 "${referrer}" "${ua}"`;
const lines = (count: number, make: () => string) => Array.from({ length: count }, make).join("\n") + "\n";

describe.skipIf(!hasSqlite)("projects and history", () => {
  let dir: string;
  let logs: string;
  const oldHome = process.env.BOTLENS_HOME;

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "botlens-history-"));
  });
  beforeEach(() => {
    // A fresh database and log folder for each test.
    process.env.BOTLENS_HOME = mkdtempSync(join(dir, "home-"));
    logs = mkdtempSync(join(dir, "logs-"));
  });
  afterAll(() => {
    process.env.BOTLENS_HOME = oldHome;
    rmSync(dir, { recursive: true, force: true });
  });

  const ingest = async (name = "site") => {
    const db = openDatabase();
    try {
      return await ingestProject(db, requireProject(db, name));
    } finally {
      db.close();
    }
  };
  const report = (name = "site", since?: number) => {
    const db = openDatabase();
    try {
      return historyReport(db, requireProject(db, name), { since });
    } finally {
      db.close();
    }
  };

  test("history gives the same totals as analyzing the file directly", async () => {
    const file = join(logs, "access.log");
    writeFileSync(file, lines(30, () => line(1 + (n % 5), GPT)) + lines(10, () => line(3, CLAUDE, "/docs/x", "-", 404)) + lines(6, () => line(4, CHROME, "/blog/a", "https://chatgpt.com/")) + lines(20, () => line(2, CHROME)));
    const db = openDatabase();
    await addProject(db, "site", file);
    db.close();

    expect((await ingest()).lines).toBe(66);
    const fromHistory = report();
    const direct = await analyze({ files: [file] });
    expect(fromHistory.requests).toBe(direct.requests);
    expect(fromHistory.ai).toEqual(direct.ai);
    expect(fromHistory.bots.map((b) => [b.name, b.requests, b.bytes, b.clientErrors])).toEqual(direct.bots.map((b) => [b.name, b.requests, b.bytes, b.clientErrors]));
    expect(fromHistory.referrals.map((r) => [r.product, r.visits])).toEqual([["ChatGPT", 6]]);
    expect(fromHistory.operators).toEqual(direct.operators);
    expect(fromHistory.sections.map((s) => s.section)).toEqual(direct.sections.map((s) => s.section));
    expect(fromHistory.daily).toEqual(direct.daily);
    expect(fromHistory.findings.some((f) => f.message.includes("--verify"))).toBe(false);
  });

  test("only new lines are read; a half-written line waits for its newline", async () => {
    const file = join(logs, "access.log");
    writeFileSync(file, lines(5, () => line(1, GPT)));
    const db = openDatabase();
    await addProject(db, "site", file);
    db.close();

    expect((await ingest()).lines).toBe(5);
    expect((await ingest()).lines).toBe(0);

    const next = line(2, GPT);
    appendFileSync(file, next.slice(0, 20)); // the server is still writing this line
    expect((await ingest()).lines).toBe(0);
    appendFileSync(file, `${next.slice(20)}\n${line(2, GPT)}\n`);
    expect((await ingest()).lines).toBe(2);
    expect(report().ai.requests).toBe(7);
  });

  test("rotation and compression never count a line twice", async () => {
    const file = join(logs, "access.log");
    writeFileSync(file, lines(10, () => line(1, GPT)));
    const db = openDatabase();
    await addProject(db, "site", file);
    db.close();
    expect((await ingest()).lines).toBe(10);

    // More lines, then logrotate renames the file and starts a new one before botlens runs again.
    appendFileSync(file, lines(3, () => line(2, GPT)));
    renameSync(file, `${file}.1`);
    writeFileSync(file, lines(4, () => line(3, GPT)));
    expect((await ingest()).lines).toBe(7);

    // Next rotation: .1 is compressed to .2.gz, the current file becomes .1.
    writeFileSync(`${file}.2.gz`, gzipSync(readFileSync(`${file}.1`)));
    unlinkSync(`${file}.1`);
    renameSync(file, `${file}.1`);
    writeFileSync(file, lines(2, () => line(4, GPT)));
    expect((await ingest()).lines).toBe(2);
    expect((await ingest()).lines).toBe(0);
    expect(report().ai.requests).toBe(19);
  });

  test("a folder source reads every log in it, and old .gz files once", async () => {
    mkdirSync(join(logs, "nginx"));
    writeFileSync(join(logs, "nginx", "access.log"), lines(3, () => line(5, GPT)));
    writeFileSync(join(logs, "nginx", "access.log.3.gz"), gzipSync(lines(4, () => line(1, CLAUDE))));
    writeFileSync(join(logs, "nginx", "notes.txt"), "not a log\n");
    const db = openDatabase();
    await addProject(db, "site", join(logs, "nginx"));
    db.close();
    const first = await ingest();
    expect([first.files, first.lines]).toEqual([2, 7]);
    expect((await ingest()).lines).toBe(0);
    expect(report().bots.map((b) => [b.name, b.requests])).toEqual([
      ["ClaudeBot", 4],
      ["GPTBot", 3],
    ]);
  });

  test("--since limits the days in the report", async () => {
    const file = join(logs, "access.log");
    writeFileSync(file, lines(5, () => line(1, GPT)) + lines(3, () => line(20, GPT)));
    const db = openDatabase();
    await addProject(db, "site", file);
    db.close();
    await ingest();
    expect(report("site", Date.parse("2026-11-10")).ai.requests).toBe(3);
    expect(report().ai.requests).toBe(8);
  });

  test("projects can be listed and removed; names and paths are checked", async () => {
    const file = join(logs, "access.log");
    writeFileSync(file, lines(1, () => line(1, GPT)));
    const db = openDatabase();
    try {
      await addProject(db, "one", file);
      await addProject(db, "two", file);
      await addProject(db, "two", file); // adding the same source again changes nothing
      expect(listProjects(db).map((p) => [p.name, p.sources.length])).toEqual([
        ["one", 1],
        ["two", 1],
      ]);
      removeProject(db, "one");
      expect(listProjects(db).map((p) => p.name)).toEqual(["two"]);
      await expect(addProject(db, "bad name!", file)).rejects.toThrow(/Project names/);
      await expect(addProject(db, "three", join(logs, "missing.log"))).rejects.toThrow(/not found/);
      expect(() => requireProject(db, "nope")).toThrow(/No project named "nope". Projects: two/);
    } finally {
      db.close();
    }
  });

  test("CLI: project add, ingest, list and report", async () => {
    const file = join(logs, "access.log");
    writeFileSync(file, lines(12, () => line(1 + (n % 3), GPT)));
    const out: string[] = [];
    const io = { stdout: (t: string) => out.push(t), stderr: (t: string) => out.push(`ERR ${t}`), color: false };

    expect(await runCli(["project", "add", "blog", file], io)).toBe(0);
    expect(await runCli(["ingest"], io)).toBe(0);
    expect(out.at(-1)).toBe("blog: 12 new line(s) from 1 file(s)");
    expect(await runCli(["project", "list"], io)).toBe(0);
    expect(out.at(-1)).toMatch(/^blog\n.*access\.log\n {2}3 day\(s\), 2026-11-01 → 2026-11-03 · last read just now$/s);

    appendFileSync(file, lines(3, () => line(4, GPT)));
    expect(await runCli(["report", "blog"], io)).toBe(0); // reads the 3 new lines first
    expect(out.at(-1)).toContain("BotLens · blog");
    expect(out.at(-1)).toContain("AI crawlers: 15 requests");

    const html = join(logs, "report.html");
    expect(await runCli(["report", "blog", "--format", "html", "--output", html], io)).toBe(0);
    expect(readFileSync(html, "utf8")).toContain("<h2>Over time</h2>");

    expect(await runCli(["report", "nope"], io)).toBe(2);
    expect(out.at(-1)).toContain('No project named "nope"');
  });
});
