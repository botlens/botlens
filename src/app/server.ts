import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import type { DatabaseSync } from "node:sqlite";
import type { Report } from "../core/analyze.js";
import { formatReport } from "../report/index.js";
import { addProject, historyReport, ingestProject, listProjects, listWebhooks, openDatabase, projectRange, removeProject, requireProject, runAlerts, type IngestResult, type Project } from "../store/index.js";
import { Auth, loginPage } from "./auth.js";
import { APP_HTML, ICON_SVG, MANIFEST } from "./ui.js";

const DAY = 86_400_000;

export interface AppOptions {
  /** Default 4300. 0 picks a free port. */
  port?: number;
  /** Default 127.0.0.1, so only this computer can open the dashboard. */
  host?: string;
  /** Seconds between reads of new log lines. Default 60; 0 turns live updates off. */
  interval?: number;
  costPerGb?: number;
  /** Database folder; default BOTLENS_HOME or ~/.botlens. */
  home?: string;
  /** Require this password (BOTLENS_PASSWORD). Required when host isn't loopback. */
  password?: string;
  /** Projects to add at start if missing, e.g. from BOTLENS_PROJECTS: name → log file, folder or SSH address. */
  projects?: Array<{ name: string; location: string }>;
  /** Webhooks for alerts besides those saved with `botlens alerts add`, e.g. from BOTLENS_WEBHOOKS. */
  webhooks?: string[];
  /** Used to send alerts; default: the global fetch. */
  fetch?: typeof fetch;
  /** Problems adding those projects, and alerts that couldn't be sent, are reported here instead of stopping the app. */
  onWarning?: (message: string) => void;
}

const LOOPBACK = ["localhost", "127.0.0.1", "::1"];

/** "blog=/logs/blog/access.log, shop=/logs/shop" (commas or new lines) → projects. */
export function parseProjectList(value: string | undefined): Array<{ name: string; location: string }> {
  if (!value?.trim()) return [];
  return value
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((entry) => {
      const eq = entry.indexOf("=");
      if (eq < 1) throw new Error(`BOTLENS_PROJECTS entries look like name=/path/to/access.log, got "${entry}"`);
      return { name: entry.slice(0, eq).trim(), location: entry.slice(eq + 1).trim() };
    });
}

export interface App {
  url: string;
  server: Server;
  close(): Promise<void>;
}

/** "7d", "30d", "90d" or "all" → first day to include, counted back from the project's latest day of data. */
function sinceFor(period: string | null, lastDay: string | undefined): number | undefined {
  const m = /^(\d+)d$/.exec(period ?? "30d");
  if (!m || !lastDay) return undefined;
  return Date.parse(lastDay) - (Number(m[1]) - 1) * DAY;
}

/** One row of the all-projects overview. */
function overviewRow(db: DatabaseSync, p: Project, period: string | null, costPerGb?: number) {
  const range = projectRange(db, p.id);
  const r: Report = historyReport(db, p, { since: sinceFor(period, range.last), costPerGb });
  const visits = r.referrals.reduce((n, x) => n + x.visits, 0);
  const crawled = r.operators.reduce((n, o) => n + o.crawled, 0);
  return {
    name: p.name,
    sources: p.sources.map((s) => s.location),
    lastIngest: p.lastIngest,
    first: range.first,
    last: range.last,
    days: range.days,
    requests: r.requests,
    aiRequests: r.ai.requests,
    aiBytes: r.ai.bytes,
    cost: r.cost,
    visits,
    crawlsPerVisit: visits ? crawled / visits : null,
    topBot: r.bots[0]?.name,
    daily: r.daily,
  };
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 100_000) throw new Error("Request too large");
  }
  return body ? (JSON.parse(body) as Record<string, unknown>) : {};
}

const send = (res: ServerResponse, status: number, body: string, type = "application/json; charset=utf-8") => {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff" });
  res.end(body);
};
const json = (res: ServerResponse, status: number, data: unknown) => send(res, status, JSON.stringify(data));

/** Starts the dashboard. Data comes from the same history as `botlens report`. */
export async function startApp(options: AppOptions = {}): Promise<App> {
  const host = options.host ?? "127.0.0.1";
  if (!LOOPBACK.includes(host) && !options.password) {
    throw new Error(`Set BOTLENS_PASSWORD to listen on ${host}: without it, anyone who can reach this address would see your dashboard.`);
  }
  const auth = options.password ? new Auth(options.password) : undefined;
  const db = openDatabase(options.home);
  const clients = new Set<ServerResponse>();
  for (const p of options.projects ?? []) {
    try {
      await addProject(db, p.name, p.location);
    } catch (error) {
      options.onWarning?.(`Project ${p.name}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  // One ingest at a time, whether from the timer or a button.
  let queue: Promise<unknown> = Promise.resolve();
  const ingest = (projects: Project[]) => {
    const run = queue.then(async () => {
      const results: IngestResult[] = [];
      const urls = [...new Set([...listWebhooks(db), ...(options.webhooks ?? [])])];
      const alerts: string[] = [];
      for (const p of projects) {
        const r = await ingestProject(db, p);
        results.push(r);
        if (!r.lines) continue;
        const { events, failures } = await runAlerts(db, p, urls, options.fetch);
        for (const e of events) alerts.push(e.text);
        for (const f of failures) options.onWarning?.(f);
      }
      const changed = results.filter((r) => r.lines > 0).map((r) => r.project);
      const event = `data: ${JSON.stringify({ type: "ingest", changed, alerts, at: Date.now() })}\n\n`;
      for (const c of clients) c.write(event);
      return results;
    });
    queue = run.catch(() => undefined);
    return run;
  };

  const handle = async (req: IncomingMessage, res: ServerResponse) => {
    // Only answer requests addressed to this computer, which blocks DNS-rebinding attacks from web pages.
    const hostHeader = (req.headers.host ?? "").replace(/:\d+$/, "").replace(/^\[|\]$/g, "");
    if (LOOPBACK.includes(host) && !LOOPBACK.includes(hostHeader)) return send(res, 403, "Forbidden", "text/plain");
    // Changes must come from the dashboard itself, not from another site.
    if (req.method !== "GET" && req.headers.origin && new URL(req.headers.origin).hostname !== hostHeader) return send(res, 403, "Forbidden", "text/plain");

    const url = new URL(req.url ?? "/", "http://localhost");
    const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    const period = url.searchParams.get("period");

    // Pages anyone may load: the login form, its icon and manifest, and a health check for Docker.
    if (req.method === "GET" && url.pathname === "/manifest.webmanifest") return send(res, 200, MANIFEST, "application/manifest+json");
    if (req.method === "GET" && url.pathname === "/icon.svg") return send(res, 200, ICON_SVG, "image/svg+xml");
    if (req.method === "GET" && url.pathname === "/healthz") return json(res, 200, { ok: true });

    if (auth) {
      const client = req.socket.remoteAddress ?? "unknown";
      if (url.pathname === "/login" && req.method === "GET") return send(res, 200, loginPage(), "text/html; charset=utf-8");
      if (url.pathname === "/login" && req.method === "POST") {
        const locked = auth.lockedFor(client);
        if (locked) return send(res, 429, loginPage(`Too many wrong passwords. Try again in ${Math.ceil(locked / 60_000)} minutes.`), "text/html; charset=utf-8");
        let body = "";
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 10_000) return send(res, 413, "Too large", "text/plain");
        }
        const token = auth.login(client, new URLSearchParams(body).get("password") ?? "");
        if (!token) return send(res, 401, loginPage("Wrong password."), "text/html; charset=utf-8");
        res.writeHead(303, { location: "/", "set-cookie": auth.cookie(req, token), "cache-control": "no-store" });
        return res.end();
      }
      if (url.pathname === "/logout" && req.method === "POST") {
        auth.logout(auth.session(req));
        res.writeHead(303, { location: "/login", "set-cookie": auth.cookie(req, undefined) });
        return res.end();
      }
      if (!auth.session(req)) {
        if (url.pathname.startsWith("/api/")) return json(res, 401, { error: "Sign in first." });
        res.writeHead(303, { location: "/login" });
        return res.end();
      }
    }

    if (req.method === "GET" && url.pathname === "/") {
      const page = auth ? APP_HTML.replace("<!--signout-->", '<form method="post" action="/logout"><button class="btn" type="submit">Sign out</button></form>') : APP_HTML;
      return send(res, 200, page, "text/html; charset=utf-8");
    }

    if (req.method === "GET" && url.pathname === "/api/events") {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
      res.write(`data: ${JSON.stringify({ type: "hello", interval: options.interval ?? 60 })}\n\n`);
      clients.add(res);
      req.on("close", () => clients.delete(res));
      return;
    }

    if (parts[0] === "api" && parts[1] === "projects") {
      const name = parts[2];
      if (!name) {
        if (req.method === "GET") return json(res, 200, listProjects(db).map((p) => overviewRow(db, p, period, options.costPerGb)));
        if (req.method === "POST") {
          const body = await readJson(req);
          if (typeof body.name !== "string" || typeof body.path !== "string") return json(res, 400, { error: "Give a project name and a log file or folder." });
          const project = await addProject(db, body.name.trim(), body.path.trim());
          await ingest([project]);
          return json(res, 201, { name: project.name });
        }
      } else {
        const project = requireProject(db, name);
        if (req.method === "DELETE" && !parts[3]) {
          removeProject(db, name);
          return json(res, 200, { removed: name });
        }
        if (req.method === "POST" && parts[3] === "ingest") return json(res, 200, (await ingest([project]))[0]);
        if (req.method === "GET" && parts[3] === "report") {
          const since = sinceFor(period, projectRange(db, project.id).last);
          const report = historyReport(db, project, { since, costPerGb: options.costPerGb, top: 10 });
          if (url.searchParams.get("format") === "html") {
            res.setHeader("content-disposition", `attachment; filename="botlens-${project.name}.html"`);
            return send(res, 200, formatReport(report, "html"), "text/html; charset=utf-8");
          }
          return json(res, 200, { project: project.name, sources: project.sources.map((s) => s.location), ...report });
        }
      }
    }
    return json(res, 404, { error: "Not found" });
  };

  const server = createServer((req, res) => {
    handle(req, res).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      if (!res.headersSent) json(res, /No project named/.test(message) ? 404 : 400, { error: message });
      else res.end();
    });
  });

  const port = await new Promise<number>((resolve, reject) => {
    const tryPort = (p: number, attempts: number) => {
      server.once("error", (error: NodeJS.ErrnoException) => {
        // Port busy: try the next one, so a second dashboard or another app doesn't stop us.
        if (error.code === "EADDRINUSE" && attempts > 0 && p !== 0) tryPort(p + 1, attempts - 1);
        else reject(error);
      });
      server.listen(p, host, () => resolve((server.address() as AddressInfo).port));
    };
    tryPort(options.port ?? 4300, 10);
  });

  const interval = options.interval ?? 60;
  void ingest(listProjects(db));
  const timer = interval > 0 ? setInterval(() => void ingest(listProjects(db)), interval * 1000) : undefined;
  timer?.unref();

  const shownHost = host === "0.0.0.0" || host === "::" ? "localhost" : host.includes(":") ? `[${host}]` : host;
  return {
    url: `http://${shownHost}:${port}/`,
    server,
    async close() {
      if (timer) clearInterval(timer);
      for (const c of clients) c.end();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await queue;
      db.close();
    },
  };
}
