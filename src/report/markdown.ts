import type { Report } from "../core/analyze.js";
import { aiLine, botTable, costLine, formatBytes, num, pct, returnTable, showReturn, showSections, sources, summary, type Table } from "./shared.js";

const mdCell = (t: string) => t.replace(/\|/g, "\\|");

function mdTable(t: Table): string[] {
  return [`| ${t.head.map(mdCell).join(" | ")} |`, `|${t.head.map((_, i) => (t.right.has(i) ? "---:" : "---")).join("|")}|`, ...t.rows.map((r) => `| ${r.map(mdCell).join(" | ")} |`)];
}

export function markdown(report: Report): string {
  const out: string[] = ["## BotLens: AI crawler report", "", summary(report), ""];
  out.push(`**AI crawlers:** ${aiLine(report)}`);
  const cost = costLine(report);
  if (cost) out.push("", `**Bandwidth cost of AI crawlers:** ${cost}`);
  if (report.bots.length) out.push("", "### Crawlers", "", ...mdTable(botTable(report)));
  if (showReturn(report)) {
    out.push("", "### Traffic sent back", "", ...mdTable(returnTable(report)));
    if (report.referrals.length) out.push("", `Visits from: ${sources(report)}`);
  }
  if (showSections(report)) {
    out.push("", "### Most-crawled sections", "", "| Section | Requests | Bandwidth | Share |", "|---|---:|---:|---:|");
    for (const s of report.sections) out.push(`| \`${mdCell(s.section)}\` | ${num(s.requests)} | ${formatBytes(s.bytes)} | ${pct(s.bytes, report.ai.bytes || 1)} |`);
  }
  if (report.findings.length) out.push("", "### Findings", "", ...report.findings.map((f) => `- ${f.level === "warning" ? "⚠️ " : ""}${f.message}`));
  return out.join("\n");
}
