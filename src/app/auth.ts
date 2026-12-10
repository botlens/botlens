import { THEME_CSS } from "./ui.js";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { IncomingMessage } from "node:http";

const SESSION_DAYS = 30;
const MAX_FAILURES = 5;
const LOCKOUT_MS = 15 * 60_000;

/** A single password for the dashboard, with cookie sessions and a lockout after repeated wrong passwords. */
export class Auth {
  private readonly salt = randomBytes(16);
  private readonly hash: Buffer;
  private readonly sessions = new Map<string, number>();
  private readonly failures = new Map<string, { count: number; since: number }>();

  constructor(password: string) {
    if (password.length < 8) throw new Error("BOTLENS_PASSWORD must be at least 8 characters.");
    // Kept only as a salted hash, so the password itself doesn't stay in memory as plain text longer than needed.
    this.hash = scryptSync(password, this.salt, 32);
  }

  /** Remaining lockout in ms for this client, or 0. */
  lockedFor(client: string): number {
    const f = this.failures.get(client);
    if (!f || f.count < MAX_FAILURES) return 0;
    const left = f.since + LOCKOUT_MS - Date.now();
    if (left <= 0) {
      this.failures.delete(client);
      return 0;
    }
    return left;
  }

  /** Checks a password; returns a new session token, or undefined. */
  login(client: string, password: string): string | undefined {
    if (this.lockedFor(client)) return undefined;
    const ok = timingSafeEqual(scryptSync(password, this.salt, 32), this.hash);
    if (!ok) {
      const f = this.failures.get(client);
      if (!f || Date.now() - f.since > LOCKOUT_MS) this.failures.set(client, { count: 1, since: Date.now() });
      else f.count++;
      return undefined;
    }
    this.failures.delete(client);
    const token = randomBytes(32).toString("base64url");
    this.sessions.set(token, Date.now() + SESSION_DAYS * 86_400_000);
    return token;
  }

  logout(token: string | undefined): void {
    if (token) this.sessions.delete(token);
  }

  /** The session token in a request's cookie, if it's valid. */
  session(req: IncomingMessage): string | undefined {
    const token = /(?:^|;\s*)botlens_session=([A-Za-z0-9_-]+)/.exec(req.headers.cookie ?? "")?.[1];
    if (!token) return undefined;
    const expires = this.sessions.get(token);
    if (!expires) return undefined;
    if (expires < Date.now()) {
      this.sessions.delete(token);
      return undefined;
    }
    return token;
  }

  /** Set-Cookie value for a session. Secure when the request came over HTTPS through a proxy. */
  cookie(req: IncomingMessage, token: string | undefined): string {
    const secure = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
    return token
      ? `botlens_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_DAYS * 86_400}${secure}`
      : `botlens_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure}`;
  }
}

/** The login page. */
export function loginPage(error?: string): string {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sign in · BotLens</title><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="manifest" href="/manifest.webmanifest">
<style>${THEME_CSS.trim()}
body{min-height:100vh;display:grid;place-items:center;background:radial-gradient(1200px 600px at 50% -10%,var(--cs),transparent),var(--bg)}
form{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:32px;width:min(380px,92vw);display:grid;gap:14px;box-shadow:0 20px 50px rgba(16,16,24,.10)}
h1{font-size:22px;margin:0 0 6px;display:flex;gap:10px;align-items:center;letter-spacing:-.02em}h1 img{width:32px}
label{font-size:13px;font-weight:600}
input{padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--panel)}input:focus{outline:0;border-color:var(--c);box-shadow:0 0 0 3px var(--cs)}
button{padding:10px;border:0;border-radius:10px;background:var(--c);color:#fff;font-weight:600;cursor:pointer}button:hover{background:var(--c2)}
.err{color:var(--bad);margin:0;font-size:13px}p{margin:0;color:var(--mute);font-size:13px}
</style></head><body>
<form method="post" action="/login"><h1><img src="/icon.svg" alt="">BotLens</h1>
<label for="pw">Password</label><input id="pw" name="password" type="password" autocomplete="current-password" autofocus required>
${error ? `<p class="err">${error.replace(/[<>&]/g, "")}</p>` : ""}<button type="submit">Sign in</button><p>The password is set with BOTLENS_PASSWORD.</p></form>
</body></html>`;
}
