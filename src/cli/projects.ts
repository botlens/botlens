import { writeFileSync } from "node:fs";
import { formatReport, type OutputFormat } from "../report/index.js";
import type { DatabaseSync } from "node:sqlite";
import {
  addProject,
  addWebhook,
  historyReport,
  ingestProject,
  listProjects,
  listWebhooks,
  maskUrl,
  openDatabase,
  parseWebhookList,
  projectRange,
  removeProject,
  removeWebhook,
  requireProject,
  runAlerts,
  sendAlerts,
  type IngestResult,
} from "../store/index.js";
import { SPIKE_FACTOR } from "../store/alerts.js";

export const PROJECT_COMMANDS = ["project", "ingest", "report", "alerts"];

/** Webhooks saved with `botlens alerts add`, plus any in BOTLENS_WEBHOOKS. */
export function webhookUrls(db: DatabaseSync): string[] {
  return [...new Set([...listWebhooks(db), ...parseWebhookList(process.env.BOTLENS_WEBHOOKS)])];
}

export interface ProjectArgs {
  positionals: string[];
  since?: number;
  top?: number;
  costPerGb?: number;
  format: OutputFormat;
  output?: string;
  color: boolean;
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  fetch?: typeof fetch;
}

const num = (n: number) => n.toLocaleString("en-US");
const ago = (ms?: number) => {
  if (ms === undefined) return "never";
  const min = Math.round((Date.now() - ms) / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
};

function describeIngest(r: IngestResult): string {
  const parts = [`${r.project}: ${num(r.lines)} new line(s) from ${r.files} file(s)`];
  if (r.unparsed) parts.push(`${num(r.unparsed)} not access-log entries`);
  if (r.undated) parts.push(`${num(r.undated)} without a date, skipped`);
  return parts.join(", ");
}

function runAlertsCommand(db: DatabaseSync, args: ProjectArgs, sub: string | undefined, rest: string[]): Promise<number> | number {
  if (sub === "add") {
    const [url] = rest;
    if (!url) throw new Error("Usage: botlens alerts add <webhook URL>   (Slack, Discord, or any URL that takes JSON)");
    addWebhook(db, url);
    args.stdout(`Alerts will be sent to ${maskUrl(url)}. Try it with: botlens alerts test`);
    return 0;
  }
  if (sub === "remove") {
    const [which] = rest;
    if (!which) throw new Error("Usage: botlens alerts remove <webhook URL or number from botlens alerts>");
    if (!removeWebhook(db, which)) throw new Error(`No saved webhook "${which}". See them with: botlens alerts`);
    args.stdout("Removed the webhook.");
    return 0;
  }
  if (sub === "test") {
    const urls = webhookUrls(db);
    if (!urls.length) throw new Error("No webhooks yet. Add one with: botlens alerts add <webhook URL>");
    return sendAlerts(urls, [{ type: "test", text: "BotLens test alert: webhooks are working." }], args.fetch).then((failures) => {
      for (const f of failures) args.stderr(`botlens: ${f}`);
      args.stdout(`Sent a test alert to ${urls.length - failures.length} of ${urls.length} webhook(s).`);
      return failures.length ? 1 : 0;
    });
  }
  if (sub === "list" || sub === undefined) {
    const saved = listWebhooks(db);
    const env = parseWebhookList(process.env.BOTLENS_WEBHOOKS);
    if (!saved.length && !env.length) {
      args.stdout("No webhooks yet. Add one with: botlens alerts add https://hooks.slack.com/services/...");
      return 0;
    }
    const lines = saved.map((u, i) => `${i + 1}. ${maskUrl(u)}`);
    for (const u of env) lines.push(`-  ${maskUrl(u)} (from BOTLENS_WEBHOOKS)`);
    args.stdout(
      `Alerts go to:\n${lines.join("\n")}\n\nSent after each read of new log lines: a new AI crawler, or a day with ${SPIKE_FACTOR}× the usual AI crawling.`,
    );
    return 0;
  }
  throw new Error(`Unknown command "alerts ${sub}". Use: alerts, alerts add, alerts remove or alerts test`);
}

/** botlens project add|list|remove, botlens ingest, botlens report, botlens alerts. */
export async function runProjectCommand(args: ProjectArgs): Promise<number> {
  const [command, sub, ...rest] = args.positionals;
  const db = openDatabase();
  try {
    if (command === "alerts") return await runAlertsCommand(db, args, sub, rest);
    if (command === "project") {
      if (sub === "add") {
        const [name, location] = rest;
        if (!name || !location) throw new Error("Usage: botlens project add <name> <log file or folder>");
        const project = await addProject(db, name, location);
        args.stdout(`Added ${location} to project "${project.name}". Read it now with: botlens ingest ${project.name}`);
        return 0;
      }
      if (sub === "remove") {
        const [name] = rest;
        if (!name) throw new Error("Usage: botlens project remove <name>");
        removeProject(db, name);
        args.stdout(`Removed project "${name}" and its history.`);
        return 0;
      }
      if (sub === "list" || sub === undefined) {
        const projects = listProjects(db);
        if (!projects.length) {
          args.stdout("No projects yet. Add one with: botlens project add mysite /var/log/nginx/access.log");
          return 0;
        }
        const lines = projects.map((p) => {
          const range = projectRange(db, p.id);
          const history = range.days ? `${range.days} day(s), ${range.first} → ${range.last}` : "no data yet";
          return `${p.name}\n  ${p.sources.map((s) => s.location).join("\n  ")}\n  ${history} · last read ${ago(p.lastIngest)}`;
        });
        args.stdout(lines.join("\n\n"));
        return 0;
      }
      throw new Error(`Unknown command "project ${sub}". Use: project add, project list or project remove`);
    }

    if (command === "ingest") {
      const names = [sub, ...rest].filter((s): s is string => Boolean(s));
      const projects = names.length ? names.map((n) => requireProject(db, n)) : listProjects(db);
      if (!projects.length) throw new Error("No projects yet. Add one with: botlens project add <name> <log file or folder>");
      let failed = false;
      const urls = webhookUrls(db);
      for (const p of projects) {
        const r = await ingestProject(db, p);
        args.stdout(describeIngest(r));
        for (const e of r.errors) args.stderr(`  ${e}`);
        failed ||= r.errors.length > 0;
        const alerts = await runAlerts(db, p, urls, args.fetch);
        for (const e of alerts.events) args.stdout(`  ⚑ ${e.text}`);
        for (const f of alerts.failures) args.stderr(`  ${f}`);
      }
      return failed ? 1 : 0;
    }

    // report <name>: read new lines first, then report from history.
    if (!sub) throw new Error("Usage: botlens report <project> [--since 30d] [--format html --output report.html]");
    const project = requireProject(db, sub);
    const r = await ingestProject(db, project);
    for (const e of r.errors) args.stderr(`botlens: ${e}`);
    const report = historyReport(db, project, { since: args.since, top: args.top, costPerGb: args.costPerGb });
    const text = formatReport(report, args.format, args.format === "terminal" && args.color && !args.output);
    if (args.output) writeFileSync(args.output, `${text}\n`);
    else args.stdout(args.format === "terminal" ? text.replace(/^BotLens/, `BotLens · ${project.name}`) : text);
    return 0;
  } finally {
    db.close();
  }
}
