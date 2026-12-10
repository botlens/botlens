import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseProjectList, startApp, type App } from "../src/app/server.js";

const hasSqlite = (() => {
  try {
    return Boolean((process.getBuiltinModule?.("node:sqlite") as { DatabaseSync?: unknown } | undefined)?.DatabaseSync);
  } catch {
    return false;
  }
})();

const PASSWORD = "correct horse battery";

describe("BOTLENS_PROJECTS", () => {
  test("name=path entries, separated by commas or new lines", () => {
    expect(parseProjectList("blog=/logs/blog/access.log, shop=/logs/shop\napi=ssh://deploy@host/var/log/nginx")).toEqual([
      { name: "blog", location: "/logs/blog/access.log" },
      { name: "shop", location: "/logs/shop" },
      { name: "api", location: "ssh://deploy@host/var/log/nginx" },
    ]);
    expect(parseProjectList(undefined)).toEqual([]);
    expect(parseProjectList("  ")).toEqual([]);
    expect(() => parseProjectList("/logs/access.log")).toThrow(/name=\/path/);
  });
});

describe.skipIf(!hasSqlite)("dashboard login", () => {
  let dir: string;
  let app: App;
  const warnings: string[] = [];

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "botlens-auth-"));
    const log = join(dir, "access.log");
    writeFileSync(log, `20.15.240.10 - - [01/Nov/2026:10:00:00 +0000] "GET / HTTP/1.1" 200 500 "-" "GPTBot/1.2"\n`);
    app = await startApp({
      port: 0,
      interval: 0,
      home: join(dir, "home"),
      password: PASSWORD,
      projects: [
        { name: "preset", location: log },
        { name: "broken", location: join(dir, "missing.log") },
      ],
      onWarning: (m) => warnings.push(m),
    });
  });
  afterAll(async () => {
    await app?.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const get = (path: string, cookie?: string) => fetch(new URL(path, app.url), { redirect: "manual", headers: cookie ? { cookie } : {} });
  const login = (password: string) =>
    fetch(new URL("/login", app.url), { method: "POST", redirect: "manual", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ password }) });

  test("signed out: the page sends you to the login form, the API says 401", async () => {
    const page = await get("/");
    expect(page.status).toBe(303);
    expect(page.headers.get("location")).toBe("/login");
    expect((await get("/api/projects")).status).toBe(401);
    expect(await (await get("/login")).text()).toContain('type="password"');
    // A health check and the app icon stay public.
    expect((await get("/healthz")).status).toBe(200);
    expect((await get("/icon.svg")).status).toBe(200);
  });

  test("the right password gives a session cookie that opens everything", async () => {
    expect((await login("wrong password")).status).toBe(401);
    const ok = await login(PASSWORD);
    expect(ok.status).toBe(303);
    const setCookie = ok.headers.get("set-cookie")!;
    expect(setCookie).toMatch(/^botlens_session=[A-Za-z0-9_-]{40,}; HttpOnly; SameSite=Strict; Path=\//);
    const cookie = setCookie.split(";")[0]!;

    const page = await get("/", cookie);
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('action="/logout"');
    const projects = (await (await get("/api/projects", cookie)).json()) as Array<{ name: string }>;
    expect(projects.map((p) => p.name)).toEqual(["preset"]);

    const out = await fetch(new URL("/logout", app.url), { method: "POST", redirect: "manual", headers: { cookie } });
    expect(out.status).toBe(303);
    expect((await get("/api/projects", cookie)).status).toBe(401);
  });

  test("a bad preset project is reported, not fatal", () => {
    expect(warnings).toEqual([expect.stringMatching(/^Project broken: Log file or folder not found/)]);
  });

  test("five wrong passwords lock the client out", async () => {
    for (let i = 0; i < 5; i++) await login(`nope ${i}`);
    const locked = await login(PASSWORD);
    expect(locked.status).toBe(429);
    expect(await locked.text()).toContain("Too many wrong passwords");
  });
});

describe.skipIf(!hasSqlite)("network safety", () => {
  test("refuses to listen beyond this computer without a password", async () => {
    await expect(startApp({ port: 0, host: "0.0.0.0", interval: 0 })).rejects.toThrow(/Set BOTLENS_PASSWORD to listen on 0.0.0.0/);
  });

  test("passwords must be at least 8 characters", async () => {
    await expect(startApp({ port: 0, interval: 0, password: "short", home: mkdtempSync(join(tmpdir(), "botlens-pw-")) })).rejects.toThrow(/at least 8 characters/);
  });
});
