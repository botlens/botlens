import type { Report } from "../core/analyze.js";

const csvCell = (v: string | number | undefined) => {
  const s = v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** One row per crawler, raw numbers, for spreadsheets. */
export function csv(report: Report): string {
  const head = ["bot", "operator", "purpose", "requests", "bytes", "client_errors", "server_errors", "unique_paths", "unique_ips", "verified", "fake", "unverified", "unchecked", "robots_policy", "disallowed_requests", "first_seen", "last_seen"];
  if (report.compare) head.push(`previous_${report.compare.days}d`, `last_${report.compare.days}d`);
  const lines = [head.join(",")];
  for (const b of report.bots) {
    const c = report.compare?.bots.find((x) => x.name === b.name);
    const row = [b.name, b.operator, b.purpose, b.requests, b.bytes, b.clientErrors, b.serverErrors, b.uniquePaths, b.uniqueIps, b.verification.verified, b.verification.spoofed, b.verification.unverified, b.verification.unchecked, b.policy, b.disallowedRequests, b.first === undefined ? undefined : new Date(b.first).toISOString(), b.last === undefined ? undefined : new Date(b.last).toISOString()];
    if (report.compare) row.push(c?.previous ?? 0, c?.current ?? 0);
    lines.push(row.map(csvCell).join(","));
  }
  return lines.join("\n");
}
