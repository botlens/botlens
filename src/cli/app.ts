import { spawn } from "node:child_process";
import { parseProjectList, startApp, type App } from "../app/server.js";
import { parseWebhookList } from "../store/alerts.js";

export interface AppArgs {
  port?: string;
  host?: string;
  interval?: string;
  open: boolean;
  costPerGb?: number;
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  /** Tests stop the app themselves; the CLI keeps running until Ctrl+C. */
  onStart?: (app: App) => void;
}

function openBrowser(url: string): void {
  const [cmd, args] =
    process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : process.platform === "darwin" ? ["open", [url]] : ["xdg-open", [url]];
  try {
    spawn(cmd, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
  } catch {
    // No browser available (a server without a desktop): the URL is printed anyway.
  }
}

/** botlens app: the dashboard. */
export async function runApp(args: AppArgs): Promise<number> {
  const port = args.port === undefined ? undefined : Number(args.port);
  if (port !== undefined && !(Number.isInteger(port) && port >= 0 && port < 65536)) throw new Error(`--port must be a port number, got "${args.port}"`);
  const interval = args.interval === undefined ? undefined : Number(args.interval);
  if (interval !== undefined && !(Number.isFinite(interval) && interval >= 0)) throw new Error(`--interval must be a number of seconds, got "${args.interval}"`);

  const password = process.env.BOTLENS_PASSWORD || undefined;
  const app = await startApp({
    port,
    host: args.host,
    interval,
    costPerGb: args.costPerGb,
    password,
    projects: parseProjectList(process.env.BOTLENS_PROJECTS),
    webhooks: parseWebhookList(process.env.BOTLENS_WEBHOOKS),
    onWarning: args.stderr,
  });
  const loopback = ["127.0.0.1", "localhost", "::1", undefined].includes(args.host);
  args.stdout(`BotLens dashboard: ${app.url}${password ? " (password required)" : ""}`);
  if (!loopback) args.stdout("Reachable from other computers. Put it behind HTTPS (a reverse proxy) if it's on the internet.");
  args.stdout("Press Ctrl+C to stop.");
  if (args.open) openBrowser(app.url);
  if (args.onStart) {
    args.onStart(app);
    return 0;
  }
  await new Promise<void>((resolve) => {
    const stop = () => {
      void app.close().then(resolve);
    };
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
  });
  return 0;
}
