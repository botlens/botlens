import type { DatabaseSync } from "node:sqlite";
import { buildOperators, estimateCost, findings, type Report } from "../core/analyze.js";
import { BOTS } from "../core/bots.js";
import { AI_SOURCES } from "../core/referrals.js";
import type { Project } from "./projects.js";

const DAY = 86_400_000;

export interface HistoryOptions {
  /** Only include days on or after this time (epoch ms). */
  since?: number;
  /** Sections listed. Default 5. */
  top?: number;
  costPerGb?: number;
}

/** Builds a report from a project's stored daily totals. It has the same shape as a report from log files. */
export function historyReport(db: DatabaseSync, project: Project, options: HistoryOptions = {}): Report {
  const since = options.since === undefined ? "0000-00-00" : new Date(options.since).toISOString().slice(0, 10);
  const args = [project.id, since] as const;

  const t = db
    .prepare(
      `SELECT MIN(day) AS first, MAX(day) AS last, SUM(requests) AS requests, SUM(bytes) AS bytes, SUM(ai_requests) AS ai_requests, SUM(ai_bytes) AS ai_bytes,
        SUM(other_bot_requests) AS other_requests, SUM(other_bot_bytes) AS other_bytes, MAX(has_referrers) AS has_referrers
       FROM daily_totals WHERE project_id = ? AND day >= ?`,
    )
    .get(...args) as Record<string, number | string | null>;
  const n = (v: unknown) => Number(v ?? 0);

  const botRows = db
    .prepare(
      `SELECT bot, SUM(requests) AS requests, SUM(bytes) AS bytes, SUM(client_errors) AS client_errors, SUM(server_errors) AS server_errors, MIN(day) AS first, MAX(day) AS last
       FROM daily_bots WHERE project_id = ? AND day >= ? GROUP BY bot ORDER BY requests DESC, bot`,
    )
    .all(...args) as Array<{ bot: string; requests: number; bytes: number; client_errors: number; server_errors: number; first: string; last: string }>;
  const bots: Report["bots"] = botRows.map((r) => {
    const known = BOTS.find((b) => b.name === r.bot);
    return {
      name: r.bot,
      operator: known?.operator ?? "Unknown",
      purpose: known?.purpose ?? "other",
      requests: r.requests,
      bytes: r.bytes,
      clientErrors: r.client_errors,
      serverErrors: r.server_errors,
      uniquePaths: 0,
      uniqueIps: 0,
      topPaths: [],
      first: Date.parse(r.first),
      last: Date.parse(r.last) + DAY - 1,
      verification: { verified: 0, spoofed: 0, unverified: 0, unchecked: r.requests },
    };
  });

  const refRows = db
    .prepare("SELECT product, SUM(visits) AS visits FROM daily_referrals WHERE project_id = ? AND day >= ? GROUP BY product ORDER BY visits DESC, product")
    .all(...args) as Array<{ product: string; visits: number }>;
  const referrals: Report["referrals"] = refRows.map((r) => ({
    product: r.product,
    operator: AI_SOURCES.find((s) => s.product === r.product)?.operator ?? "Unknown",
    visits: r.visits,
    topPages: [],
  }));

  const aiBytes = n(t.ai_bytes);
  const sections = (
    db
      .prepare("SELECT section, SUM(requests) AS requests, SUM(bytes) AS bytes FROM daily_sections WHERE project_id = ? AND day >= ? GROUP BY section ORDER BY bytes DESC, requests DESC LIMIT ?")
      .all(project.id, since, options.top ?? 5) as Array<{ section: string; requests: number; bytes: number }>
  ).map((s) => ({ ...s, share: aiBytes ? s.bytes / aiBytes : 0 }));

  const crawlsByDay = new Map(
    (db.prepare("SELECT day, SUM(requests) AS n FROM daily_bots WHERE project_id = ? AND day >= ? GROUP BY day").all(...args) as Array<{ day: string; n: number }>).map((r) => [r.day, r.n]),
  );
  const visitsByDay = new Map(
    (db.prepare("SELECT day, SUM(visits) AS n FROM daily_referrals WHERE project_id = ? AND day >= ? GROUP BY day").all(...args) as Array<{ day: string; n: number }>).map((r) => [r.day, r.n]),
  );
  const days = (db.prepare("SELECT day FROM daily_totals WHERE project_id = ? AND day >= ? ORDER BY day").all(...args) as Array<{ day: string }>).map((r) => r.day);

  const from = t.first ? Date.parse(String(t.first)) : undefined;
  const to = t.last ? Date.parse(String(t.last)) + DAY - 1 : undefined;
  const report: Report = {
    files: project.sources.map((s) => s.location),
    lines: n(t.requests),
    unparsed: 0,
    requests: n(t.requests),
    bytes: n(t.bytes),
    from,
    to,
    ai: { requests: n(t.ai_requests), bytes: aiBytes },
    otherBots: { requests: n(t.other_requests), bytes: n(t.other_bytes) },
    bots,
    sections,
    verified: false,
    referrals,
    operators: buildOperators(bots, referrals),
    hasReferrers: n(t.has_referrers) > 0,
    cost: estimateCost(aiBytes, from, to, options.costPerGb),
    daily: days.map((day) => ({ day, crawls: crawlsByDay.get(day) ?? 0, visits: visitsByDay.get(day) ?? 0 })),
    findings: [],
  };
  // History keeps no IPs, so it can't verify bots; leave out the advice to run --verify.
  report.findings = findings(report, null).filter((f) => !f.message.includes("--verify"));
  return report;
}
