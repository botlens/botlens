import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { parseSshLocation } from "../src/connectors/index.js";
import { sshConnector } from "../src/connectors/ssh.js";
import { addProject, historyReport, ingestProject, openDatabase, requireProject } from "../src/store/index.js";

const hasSqlite = (() => {
  try {
    return Boolean((process.getBuiltinModule?.("node:sqlite") as { DatabaseSync?: unknown } | undefined)?.DatabaseSync);
  } catch {
    return false;
  }
})();
const hasSh = spawnSync("sh", ["-c", "echo ok"], { encoding: "utf8" }).stdout?.trim() === "ok";

const GPT = "Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)";
let n = 0;
const line = (day: number) => `20.15.240.10 - - [${String(day).padStart(2, "0")}/Nov/2026:10:00:${String(n++ % 60).padStart(2, "0")} +0000] "GET /p/${n} HTTP/1.1" 200 500 "-" "${GPT}"`;
const lines = (count: number, day = 1) => Array.from({ length: count }, () => line(day)).join("\n") + "\n";
/** Forward slashes, so paths work in sh on Windows too. */
const slash = (p: string) => p.replace(/\\/g, "/");

describe("SSH addresses", () => {
  test("long and short forms", () => {
    expect(parseSshLocation("ssh://deploy@example.com/var/log/nginx/access.log")).toEqual({ user: "deploy", host: "example.com", port: undefined, path: "/var/log/nginx/access.log" });
    expect(parseSshLocation("ssh://example.com:2222/var/log/nginx")).toEqual({ user: undefined, host: "example.com", port: 2222, path: "/var/log/nginx" });
    expect(parseSshLocation("ssh://deploy@example.com/~/logs/access.log")?.path).toBe("~/logs/access.log");
    expect(parseSshLocation("deploy@10.0.0.5:/var/log/nginx/access.log")).toEqual({ user: "deploy", host: "10.0.0.5", path: "/var/log/nginx/access.log" });
    expect(parseSshLocation("deploy@example.com:logs/access.log")?.path).toBe("logs/access.log");
  });

  test("local paths are not servers", () => {
    expect(parseSshLocation("/var/log/nginx/access.log")).toBeUndefined();
    expect(parseSshLocation("C:/logs/access.log")).toBeUndefined();
    expect(parseSshLocation("C:\\logs\\access.log")).toBeUndefined();
    expect(parseSshLocation("logs/access.log")).toBeUndefined();
  });

  test("nothing can be smuggled in as an ssh option", () => {
    expect(() => parseSshLocation("ssh://-oProxyCommand=evil@host/x")).toThrow(/Not a valid SSH address/);
    expect(() => parseSshLocation("ssh://user@-oProxyCommand=evil/x")).toThrow(/Not a valid SSH address/);
    expect(() => parseSshLocation("ssh://user@host:99999/x")).toThrow(/Not a valid SSH address/);
  });
});

// Each fake SSH call starts node and sh, which can take seconds on a busy Windows machine.
describe.skipIf(!hasSh)("SSH connector", { timeout: 60_000 }, () => {
  let dir: string;
  const old = process.env.BOTLENS_SSH_COMMAND;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "botlens-ssh-"));
    process.env.BOTLENS_SSH_COMMAND = JSON.stringify([process.execPath, fileURLToPath(new URL("./fixtures/fake-ssh.mjs", import.meta.url))]);
  });
  afterAll(() => {
    if (old === undefined) delete process.env.BOTLENS_SSH_COMMAND;
    else process.env.BOTLENS_SSH_COMMAND = old;
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });

  test("lists a file with its rotated copies, with sizes and identities", async () => {
    const logs = join(dir, "list");
    mkdirSync(logs);
    writeFileSync(join(logs, "access.log"), lines(3));
    writeFileSync(join(logs, "access.log.1"), lines(2));
    writeFileSync(join(logs, "access.log.2.gz"), gzipSync(lines(4)));
    writeFileSync(join(logs, "access.log.bak"), lines(1));
    writeFileSync(join(logs, "error.log"), "x\n");
    const files = await sshConnector(`me@server:${slash(join(logs, "access.log"))}`).list();
    expect(files.map((f) => [f.path.split("/").pop(), f.gz, typeof f.identity, f.size === undefined])).toEqual([
      ["access.log", false, "string", false],
      ["access.log.1", false, "string", false],
      ["access.log.2.gz", true, "string", true],
    ]);
    expect(files[0]!.size).toBe(readFileSync(join(logs, "access.log")).length);

    const folder = await sshConnector(`me@server:${slash(logs)}`).list();
    expect(folder.map((f) => f.path.split("/").pop())).toEqual(["access.log", "access.log.1", "access.log.2.gz", "access.log.bak", "error.log"]);
  });

  test("reads only new lines, plain and gzip", async () => {
    const logs = join(dir, "read");
    mkdirSync(logs);
    writeFileSync(join(logs, "access.log"), lines(5));
    const conn = sshConnector(`me@server:${slash(join(logs, "access.log"))}`);
    const [file] = await conn.list();
    const cursor = { offset: 0 };
    const first: string[] = [];
    for await (const l of conn.read(file!, cursor)) first.push(l);
    expect(first).toHaveLength(5);
    appendFileSync(join(logs, "access.log"), lines(2) + "half a line");
    const second: string[] = [];
    for await (const l of conn.read(file!, cursor)) second.push(l);
    expect(second).toHaveLength(2);
    expect(cursor.offset).toBe(readFileSync(join(logs, "access.log")).length - "half a line".length);

    writeFileSync(join(logs, "old.log.gz"), gzipSync(lines(3)));
    const gz = (await sshConnector(`me@server:${slash(join(logs, "old.log.gz"))}`).list())[0]!;
    const c = { offset: 0 };
    let count = 0;
    for await (const _ of sshConnector(`me@server:${slash(logs)}`).read(gz, c)) count++;
    expect(count).toBe(3);
  });

  test("clear errors for missing paths and refused keys", async () => {
    await expect(sshConnector(`me@server:${slash(join(dir, "nope.log"))}`).list()).rejects.toThrow(/me@server: no such file or folder/);
    await expect(sshConnector("bad@server:/var/log/x.log").list()).rejects.toThrow(/Couldn't connect to bad@server: .*Permission denied.*never passwords/);
  });

  test.skipIf(!hasSqlite)("a project over SSH keeps history like a local one, through rotation", async () => {
    process.env.BOTLENS_HOME = mkdtempSync(join(dir, "home-"));
    const logs = join(dir, "project");
    mkdirSync(logs);
    const file = join(logs, "access.log");
    writeFileSync(file, lines(10, 1));
    const db = openDatabase();
    try {
      // ssh://host/path needs an absolute Unix path; Windows test paths (C:/...) use the short form.
      await addProject(db, "remote", slash(file).startsWith("/") ? `ssh://me@server${slash(file)}` : `me@server:${slash(file)}`);
      const project = requireProject(db, "remote");
      expect(project.sources[0]!.kind).toBe("ssh");
      expect((await ingestProject(db, project)).lines).toBe(10);
      expect((await ingestProject(db, project)).lines).toBe(0);

      appendFileSync(file, lines(3, 2));
      renameSync(file, `${file}.1`);
      writeFileSync(file, lines(4, 3));
      expect((await ingestProject(db, project)).lines).toBe(7);

      writeFileSync(`${file}.2.gz`, gzipSync(readFileSync(`${file}.1`)));
      unlinkSync(`${file}.1`);
      expect((await ingestProject(db, project)).lines).toBe(0);
      expect(historyReport(db, project).ai.requests).toBe(17);

      await expect(addProject(db, "denied", "bad@server:/var/log/access.log")).rejects.toThrow(/Couldn't connect/);
    } finally {
      db.close();
      delete process.env.BOTLENS_HOME;
    }
  });
});
