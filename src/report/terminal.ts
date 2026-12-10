import type { Report } from "../core/analyze.js";
import { botTable, costLine, formatBytes, num, pct, returnTable, sectionTable, showReturn, showSections, sources, summary, type Table } from "./shared.js";

function align(t: Table): string[] {
  const all = [t.head, ...t.rows];
  const widths = t.head.map((_, c) => Math.max(...all.map((r) => [...(r[c] ?? "")].length)));
  return all.map((r) => r.map((cell, c) => (t.right.has(c) ? cell.padStart(widths[c]!) : cell.padEnd(widths[c]!))).join("  ").trimEnd());
}

export function terminal(report: Report, color: boolean): string {
  const paint = (code: number) => (t: string) => (color ? `\x1b[${code}m${t}\x1b[0m` : t);
  const bold = paint(1);
  const dim = paint(2);
  const yellow = paint(33);
  const out: string[] = [];
  const section = (title: string, t: Table) => {
    const [head, ...body] = align(t);
    out.push("", bold(title), `  ${dim(head!)}`, ...body.map((l) => `  ${l}`));
  };

  out.push(`${bold("BotLens")} ${dim("·")} ${summary(report)}`, "");
  out.push(`AI crawlers: ${bold(num(report.ai.requests))} requests (${pct(report.ai.requests, report.requests)}) · ${bold(formatBytes(report.ai.bytes))} (${pct(report.ai.bytes, report.bytes)} of bandwidth)`);
  const cost = costLine(report);
  if (cost) out.push(dim(`Bandwidth cost of AI crawlers: ${cost}`));
  if (report.bots.length) section("Crawlers", botTable(report));
  if (showReturn(report)) {
    section("Traffic sent back", returnTable(report));
    if (report.referrals.length) out.push(dim(`  Visits from: ${sources(report)}`));
  }
  if (showSections(report)) section("Most-crawled sections", sectionTable(report));
  if (report.findings.length) {
    out.push("", bold("Findings"));
    for (const f of report.findings) out.push(`  ${f.level === "warning" ? yellow("⚠") : dim("•")} ${f.message}`);
  }
  if (report.unparsed) out.push("", dim(`${num(report.unparsed)} line(s) weren't access-log entries and were skipped.`));
  return out.join("\n");
}
