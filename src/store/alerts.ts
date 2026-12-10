import type { DatabaseSync } from "node:sqlite";
import { BOTS, PURPOSE_LABEL } from "../core/bots.js";
import type { Project } from "./projects.js";

const DAY = 86_400_000;

/** A day's AI crawling counts as a spike at this many times the usual level... */
export const SPIKE_FACTOR = 3;
/** ...and at least this many requests above it, so small sites don't get an alert for 5 → 20. */
export const SPIKE_MIN_EXTRA = 500;

export type AlertEvent =
  | { type: "new-bot"; project: string; bot: string; operator: string; purpose: string; day: string; requests: number; text: string }
  | { type: "spike"; project: string; day: string; requests: number; usual: number; topBot?: string; text: string }
  | { type: "test"; text: string };

const num = (n: number) => Math.round(n).toLocaleString("en-US");

function sent(db: DatabaseSync, projectId: number, key: string): boolean {
  return Boolean(db.prepare("SELECT 1 FROM alerts_sent WHERE project_id = ? AND key = ?").get(projectId, key));
}
function markSent(db: DatabaseSync, projectId: number, key: string, now: number): void {
  db.prepare("INSERT OR IGNORE INTO alerts_sent (project_id, key, at) VALUES (?, ?, ?)").run(projectId, key, now);
}

/**
 * Looks at a project's history for things worth telling someone about: an AI crawler seen for the first time,
 * or a day with far more AI crawling than usual. Each alert is returned once. The first look at a project
 * only remembers what's there, so adding a site with years of logs doesn't send a flood of "new" bots.
 */
export function checkAlerts(db: DatabaseSync, project: Project, now = Date.now()): AlertEvent[] {
  const events: AlertEvent[] = [];
  const hasData = db.prepare("SELECT 1 FROM daily_totals WHERE project_id = ? LIMIT 1").get(project.id);
  if (!hasData) return events;
  const recent = (day: string) => Date.parse(day) >= now - 7 * DAY;

  // New AI crawlers.
  const seeded = sent(db, project.id, "seeded");
  const known = new Set((db.prepare("SELECT bot FROM known_bots WHERE project_id = ?").all(project.id) as Array<{ bot: string }>).map((r) => r.bot));
  const bots = db
    .prepare("SELECT bot, MIN(day) AS first, SUM(requests) AS requests FROM daily_bots WHERE project_id = ? GROUP BY bot ORDER BY first, bot")
    .all(project.id) as Array<{ bot: string; first: string; requests: number }>;
  const remember = db.prepare("INSERT OR IGNORE INTO known_bots (project_id, bot, first_day) VALUES (?, ?, ?)");
  for (const b of bots) {
    if (known.has(b.bot)) continue;
    remember.run(project.id, b.bot, b.first);
    // Old crawlers found in old rotated logs aren't news.
    if (!seeded || !recent(b.first)) continue;
    const info = BOTS.find((x) => x.name === b.bot);
    const operator = info?.operator ?? "unknown operator";
    const purpose = info ? PURPOSE_LABEL[info.purpose] : "AI";
    events.push({
      type: "new-bot",
      project: project.name,
      bot: b.bot,
      operator,
      purpose,
      day: b.first,
      requests: b.requests,
      text: `New AI crawler on ${project.name}: ${b.bot} (${operator}, ${purpose}), first seen ${b.first}, ${num(b.requests)} request(s) so far.`,
    });
  }
  if (!seeded) markSent(db, project.id, "seeded", now);

  // A spike in AI crawling on the latest day, compared with the 7 days before it.
  const days = db
    .prepare("SELECT day, ai_requests AS requests FROM daily_totals WHERE project_id = ? ORDER BY day DESC LIMIT 8")
    .all(project.id) as Array<{ day: string; requests: number }>;
  const [latest, ...before] = days;
  if (latest && before.length >= 3 && Date.parse(latest.day) >= now - 2 * DAY) {
    const usual = before.reduce((n, d) => n + d.requests, 0) / before.length;
    const key = `spike:${latest.day}`;
    if (latest.requests >= usual * SPIKE_FACTOR && latest.requests - usual >= SPIKE_MIN_EXTRA && !sent(db, project.id, key)) {
      markSent(db, project.id, key, now);
      const top = db
        .prepare("SELECT bot, requests FROM daily_bots WHERE project_id = ? AND day = ? ORDER BY requests DESC LIMIT 1")
        .get(project.id, latest.day) as { bot: string; requests: number } | undefined;
      const times = latest.requests / Math.max(usual, 1);
      events.push({
        type: "spike",
        project: project.name,
        day: latest.day,
        requests: latest.requests,
        usual: Math.round(usual),
        topBot: top?.bot,
        text:
          `AI crawling spike on ${project.name}: ${num(latest.requests)} requests on ${latest.day}, ${times >= 10 ? "over 10" : times.toFixed(1)}× the usual ${num(usual)} a day.` +
          (top ? ` Most came from ${top.bot} (${num(top.requests)}).` : ""),
      });
    }
  }
  return events;
}

// Webhooks

/** "https://hooks.slack.com/services/T0…" → shown with the secret part hidden. */
export function maskUrl(url: string): string {
  try {
    const u = new URL(url);
    const path = u.pathname.length > 12 ? `${u.pathname.slice(0, 12)}…` : u.pathname;
    return `${u.protocol}//${u.host}${path}`;
  } catch {
    return "(invalid URL)";
  }
}

function checkUrl(url: string): string {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    throw new Error(`Not a webhook URL: "${url}"`);
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error(`Webhook URLs start with https://, got "${url}"`);
  return u.toString();
}

/** "https://a, https://b" (commas or new lines), as in BOTLENS_WEBHOOKS. */
export function parseWebhookList(value: string | undefined): string[] {
  return (value ?? "")
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map(checkUrl);
}

export function addWebhook(db: DatabaseSync, url: string): string {
  const clean = checkUrl(url);
  db.prepare("INSERT OR IGNORE INTO webhooks (url, created_at) VALUES (?, ?)").run(clean, Date.now());
  return clean;
}

/** Removes by full URL or by its number in `botlens alerts` (1, 2…). Returns false if there was no such webhook. */
export function removeWebhook(db: DatabaseSync, which: string): boolean {
  const list = listWebhooks(db);
  const url = /^\d+$/.test(which) ? list[Number(which) - 1] : list.find((u) => u === which.trim() || u === safe(which));
  if (!url) return false;
  db.prepare("DELETE FROM webhooks WHERE url = ?").run(url);
  return true;
}
const safe = (url: string) => {
  try {
    return checkUrl(url);
  } catch {
    return url;
  }
};

export function listWebhooks(db: DatabaseSync): string[] {
  return (db.prepare("SELECT url FROM webhooks ORDER BY id").all() as Array<{ url: string }>).map((r) => r.url);
}

/** The message body each service expects: Slack and most chat tools read "text", Discord reads "content". */
export function webhookBody(url: string, event: AlertEvent): unknown {
  const host = new URL(url).hostname;
  if (host === "hooks.slack.com") return { text: event.text };
  if (/(^|\.)discord(app)?\.com$/.test(host)) return { content: event.text };
  return { source: "botlens", ...event };
}

/** Posts each event to each webhook. Returns one message per failure; never throws. */
export async function sendAlerts(urls: string[], events: AlertEvent[], fetchFn: typeof fetch = fetch): Promise<string[]> {
  const failures: string[] = [];
  for (const url of urls) {
    for (const event of events) {
      try {
        const res = await fetchFn(url, {
          method: "POST",
          headers: { "content-type": "application/json", "user-agent": "botlens" },
          body: JSON.stringify(webhookBody(url, event)),
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) failures.push(`Webhook ${maskUrl(url)} answered ${res.status}`);
      } catch (error) {
        failures.push(`Webhook ${maskUrl(url)}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }
  return failures;
}

/** After an ingest: finds new alerts for the project and sends them to every webhook. */
export async function runAlerts(
  db: DatabaseSync,
  project: Project,
  urls: string[],
  fetchFn: typeof fetch = fetch,
  now = Date.now(),
): Promise<{ events: AlertEvent[]; failures: string[] }> {
  const events = checkAlerts(db, project, now);
  const failures = urls.length && events.length ? await sendAlerts(urls, events, fetchFn) : [];
  return { events, failures };
}
