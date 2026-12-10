import type { Report } from "../core/analyze.js";
import { PURPOSE_LABEL } from "../core/bots.js";

export const num = (n: number) => n.toLocaleString("en-US");
export const pct = (part: number, whole: number) => (whole ? `${((part / whole) * 100).toFixed(1)}%` : "0%");

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${units[unit]}`;
}

/** US dollars, with cents below $100. */
export function formatUsd(amount: number): string {
  if (amount > 0 && amount < 0.01) return "<$0.01";
  return amount >= 100 ? `$${Math.round(amount).toLocaleString("en-US")}` : `$${amount.toFixed(2)}`;
}

export const day = (ms?: number) => (ms === undefined ? "" : new Date(ms).toISOString().slice(0, 10));
export type BotRow = Report["bots"][number];

function verifiedCell(b: BotRow, verified: boolean): string {
  const v = b.verification;
  if (!verified) return "–";
  const checked = v.verified + v.spoofed;
  if (!checked) return "can't verify";
  const parts = [`✓ ${pct(v.verified, checked)}`];
  if (v.spoofed) parts.push(`✗ ${num(v.spoofed)} fake`);
  return parts.join(" ");
}

function changeCell(report: Report, name: string): string {
  const c = report.compare?.bots.find((b) => b.name === name);
  if (!c) return "–";
  if (c.change === null) return c.current > 0 ? "new" : "–";
  const p = Math.round(c.change * 100);
  return `${p > 0 ? "+" : ""}${p}%`;
}

export interface Table {
  head: string[];
  rows: string[][];
  /** Right-aligned column indexes. */
  right: Set<number>;
}

export function botTable(report: Report): Table {
  const head = ["Bot", "Operator", "Purpose", "Requests", "Bandwidth", "Errors", "Verified"];
  const right = new Set([3, 4, 5]);
  if (report.compare) {
    right.add(head.length);
    head.push(`vs prev ${report.compare.days}d`);
  }
  if (report.robots) head.push("robots.txt");
  const rows = report.bots.map((b) => [
    b.name,
    b.operator,
    PURPOSE_LABEL[b.purpose],
    num(b.requests),
    formatBytes(b.bytes),
    pct(b.clientErrors + b.serverErrors, b.requests),
    verifiedCell(b, report.verified),
    ...(report.compare ? [changeCell(report, b.name)] : []),
    ...(report.robots ? [b.policy ?? ""] : []),
  ]);
  return { head, rows, right };
}

export const crawlsPerVisitCell = (o: Report["operators"][number]) =>
  o.crawlsPerVisit === null ? (o.crawled ? "no visits" : "–") : o.crawled ? num(Math.max(1, Math.round(o.crawlsPerVisit))) : "–";

export function returnTable(report: Report): Table {
  return {
    head: ["Operator", "AI crawls", "Visitors sent", "Crawls per visit"],
    right: new Set([1, 2, 3]),
    rows: report.operators.map((o) => [o.operator, num(o.crawled), num(o.visits), crawlsPerVisitCell(o)]),
  };
}

export function sectionTable(report: Report): Table {
  return {
    head: ["Section", "Requests", "Bandwidth", "Share"],
    right: new Set([1, 2, 3]),
    rows: report.sections.map((s) => [s.section, num(s.requests), formatBytes(s.bytes), pct(s.bytes, report.ai.bytes || 1)]),
  };
}

export const showReturn = (report: Report) => report.operators.length > 0 && (report.hasReferrers || report.referrals.length > 0);
export const showSections = (report: Report) => report.sections.length > 0 && report.ai.requests > 0;

export function summary(report: Report): string {
  const range = report.from !== undefined ? ` · ${day(report.from)} → ${day(report.to)}` : "";
  return `${num(report.lines)} lines${range}`;
}

/** "AI crawlers: 1,234 requests (12.0%) · 2.0 GB (30.0% of bandwidth)" without the label. */
export function aiLine(report: Report): string {
  return `${num(report.ai.requests)} requests (${pct(report.ai.requests, report.requests)}) · ${formatBytes(report.ai.bytes)} (${pct(report.ai.bytes, report.bytes)} of bandwidth)`;
}

/** "about $4.20/month at $0.09/GB", or the total for the period when the log covers less than a day. */
export function costLine(report: Report): string | undefined {
  const c = report.cost;
  if (!c || report.ai.bytes === 0) return undefined;
  const price = `at ${formatUsd(c.perGb)}/GB`;
  if (c.monthly === undefined) return `${c.total < 0.01 ? "under $0.01" : formatUsd(c.total)} in this log ${price}`;
  return `${c.monthly < 0.01 ? "under $0.01" : `about ${formatUsd(c.monthly)}`}/month ${price}`;
}

export const sources = (report: Report) => report.referrals.map((r) => `${r.product} ${num(r.visits)}`).join(" · ");
