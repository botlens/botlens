import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { analyze, analyzeLines, formatReport, formatUsd } from "../src/index.js";
import { runCli } from "../src/cli/run.js";

const GPT = "Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)";
const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const GB = 1024 ** 3;

const line = (day: number, path: string, ua: string, bytes: number, referrer = "-") =>
  `20.15.240.10 - - [${String(day).padStart(2, "0")}/Nov/2026:10:00:00 +0000] "GET ${path} HTTP/1.1" 200 ${bytes} "${referrer}" "${ua}"`;

// 10 days (1–11 Nov): GPTBot downloads 1 GB a day; ChatGPT sends 2 visitors on day 5.
const LINES = [
  ...Array.from({ length: 11 }, (_, i) => line(i + 1, `/blog/${i}`, GPT, GB)),
  line(5, "/blog/4", CHROME, 1000, "https://chatgpt.com/"),
  line(5, "/blog/4", CHROME, 1000, "https://chatgpt.com/"),
];

describe("engine without files", () => {
  test("analyzeLines takes lines from any source", async () => {
    const report = await analyzeLines([{ name: "memory", lines: LINES }]);
    expect(report.files).toEqual(["memory"]);
    expect(report.bots.map((b) => [b.name, b.requests])).toEqual([["GPTBot", 11]]);
  });

  test("async sources work too, and robots groups are optional", async () => {
    async function* gen() {
      yield* LINES;
    }
    const report = await analyzeLines([{ name: "stream", lines: gen() }], { robots: { source: "https://example.com", groups: undefined } });
    expect(report.robots?.found).toBe(false);
    expect(report.ai.requests).toBe(11);
  });
});

describe("cost estimate", () => {
  test("total and monthly projection from the log's time span", async () => {
    const report = await analyzeLines([{ name: "m", lines: LINES }]);
    expect(report.cost.perGb).toBe(0.09);
    expect(report.cost.total).toBeCloseTo(11 * 0.09);
    // 11 GB over 10 days → 33 GB per 30 days.
    expect(report.cost.monthly).toBeCloseTo(33 * 0.09);
    expect(formatReport(report, "terminal")).toContain("Bandwidth cost of AI crawlers: about $2.97/month at $0.09/GB");
    expect(formatReport(report, "markdown")).toContain("**Bandwidth cost of AI crawlers:** about $2.97/month at $0.09/GB");
  });

  test("no monthly projection when the log covers less than a day", async () => {
    const report = await analyzeLines([{ name: "m", lines: [line(1, "/", GPT, GB)] }], { costPerGb: 0.5 });
    expect(report.cost).toEqual({ perGb: 0.5, total: 0.5 });
    expect(formatReport(report, "terminal")).toContain("$0.50 in this log at $0.50/GB");
  });

  test("formatUsd", () => {
    expect(formatUsd(0)).toBe("$0.00");
    expect(formatUsd(0.004)).toBe("<$0.01");
    expect(formatUsd(12.345)).toBe("$12.35");
    expect(formatUsd(1234.5)).toBe("$1,235");
  });
});

describe("daily series", () => {
  test("AI crawls and AI visits per day, oldest first", async () => {
    const report = await analyzeLines([{ name: "m", lines: LINES }]);
    expect(report.daily).toHaveLength(11);
    expect(report.daily[0]).toEqual({ day: "2026-11-01", crawls: 1, visits: 0 });
    expect(report.daily[4]).toEqual({ day: "2026-11-05", crawls: 1, visits: 2 });
  });
});

describe("HTML report", () => {
  let dir: string;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "botlens-html-"));
    writeFileSync(join(dir, "access.log"), `${LINES.join("\n")}\n${line(3, '/x"><script>alert(1)</script>', GPT, 10)}\n`);
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  test("a complete, self-contained page with charts", async () => {
    const report = await analyze({ files: [join(dir, "access.log")] });
    const html = formatReport(report, "html");
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(html).toContain("<h2>Crawlers</h2>");
    expect(html).toContain("<h2>Traffic sent back</h2>");
    expect(html).toContain("<h2>Over time</h2>");
    expect(html).toContain("<svg");
    expect(html).toContain("/mo</b>");
    // Self-contained: no scripts, no external styles or images.
    expect(html).not.toMatch(/<script|<link |src="http/);
  });

  test("log content is escaped", async () => {
    const report = await analyze({ files: [join(dir, "access.log")], top: 20 });
    const html = formatReport(report, "html");
    expect(html).not.toContain("<script>alert(1)</script>");
  });

  test("CLI writes it with --format html --output, with a custom price", async () => {
    const out = join(dir, "report.html");
    const code = await runCli([join(dir, "access.log"), "--format", "html", "--output", out, "--cost-per-gb", "$0.05"], { stdout: () => {}, stderr: () => {}, color: false });
    expect(code).toBe(0);
    const html = readFileSync(out, "utf8");
    expect(html).toContain("at $0.05/GB");
  });

  test("CLI rejects a bad price", async () => {
    const errors: string[] = [];
    const code = await runCli([join(dir, "access.log"), "--cost-per-gb", "cheap"], { stdout: () => {}, stderr: (t) => errors.push(t), color: false });
    expect(code).toBe(2);
    expect(errors[0]).toContain("--cost-per-gb");
  });
});
