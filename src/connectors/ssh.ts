import { spawn } from "node:child_process";
import { splitLines, type Cursor } from "../io/lines.js";
import { identityOf, isRotatedCopy, LOG_NAME, type Connector, type LogFile } from "./types.js";

export interface SshLocation {
  user?: string;
  host: string;
  port?: number;
  /** Path on the server: absolute, or relative to the user's home. */
  path: string;
}

const USER = /^[A-Za-z0-9._][A-Za-z0-9._-]*$/;
const HOST = /^[A-Za-z0-9][A-Za-z0-9.-]*$/;

/**
 * Reads "ssh://user@host:2222/var/log/nginx/access.log" or "user@host:/var/log/nginx".
 * The short form needs the user@ part, so a Windows path like C:/logs is never taken for a server.
 */
export function parseSshLocation(location: string): SshLocation | undefined {
  let m = /^ssh:\/\/(?:([^@/]+)@)?([^/:]+)(?::(\d+))?(\/.*)$/.exec(location);
  let loc: SshLocation | undefined;
  if (m) loc = { user: m[1], host: m[2]!, port: m[3] ? Number(m[3]) : undefined, path: m[4]!.startsWith("/~/") ? m[4]!.slice(1) : m[4]! };
  else if ((m = /^([^@/\s]+)@([^:/\s]+):(.+)$/.exec(location))) loc = { user: m[1], host: m[2]!, path: m[3]! };
  if (!loc) return undefined;
  // Plain names only, so nothing can be passed to ssh as an option.
  if ((loc.user !== undefined && !USER.test(loc.user)) || !HOST.test(loc.host) || (loc.port !== undefined && !(loc.port > 0 && loc.port < 65536))) {
    throw new Error(`Not a valid SSH address: ${location}. Use ssh://user@host/path/to/access.log`);
  }
  return loc;
}

/** Quotes a value for the remote shell. A leading ~/ stays expandable. */
function q(value: string): string {
  const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
  return value.startsWith("~/") ? `"$HOME"/${quote(value.slice(2))}` : quote(value);
}

/** The ssh program and any fixed arguments. BOTLENS_SSH_COMMAND (a JSON array) replaces it, for tests. */
function sshProgram(): string[] {
  const custom = process.env.BOTLENS_SSH_COMMAND;
  return custom ? (JSON.parse(custom) as string[]) : ["ssh"];
}

function sshArgs(loc: SshLocation, command: string): [string, string[]] {
  const [program, ...base] = sshProgram();
  const dest = loc.user ? `${loc.user}@${loc.host}` : loc.host;
  // BatchMode: never ask for a password; botlens uses your SSH keys and ~/.ssh/config.
  return [program!, [...base, "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", ...(loc.port ? ["-p", String(loc.port)] : []), "--", dest, command]];
}

function explain(loc: SshLocation, code: number | null, stderr: string): Error {
  const where = loc.user ? `${loc.user}@${loc.host}` : loc.host;
  const detail = stderr.trim().split("\n").filter(Boolean).pop() ?? `ssh exited with code ${code}`;
  const tryIt = `ssh ${loc.port ? `-p ${loc.port} ` : ""}${where}`;
  if (code === 255) return new Error(`Couldn't connect to ${where}: ${detail}. botlens uses your SSH keys, never passwords: check that "${tryIt}" works without a password.`);
  return new Error(`${where}: ${detail.replace(/^botlens: /, "")}`);
}

function spawnSsh(loc: SshLocation, command: string) {
  const [program, args] = sshArgs(loc, command);
  const child = spawn(program, args, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  let stderr = "";
  child.stderr.on("data", (d: Buffer) => {
    if (stderr.length < 10_000) stderr += d.toString("utf8");
  });
  const done = new Promise<void>((resolve, reject) => {
    child.on("error", (error: NodeJS.ErrnoException) =>
      reject(error.code === "ENOENT" ? new Error("The ssh command wasn't found. Install the OpenSSH client (it's built into Windows 10+, macOS and Linux).") : error),
    );
    child.on("close", (code) => (code === 0 ? resolve() : reject(explain(loc, code, stderr))));
  });
  return { child, done };
}

/** Lists the log files with their size and first line, in one SSH call. */
function listScript(path: string): string {
  return [
    `P=${q(path)}`,
    `[ -e "$P" ] || { echo "botlens: no such file or folder: $P" >&2; exit 3; }`,
    `if [ -d "$P" ]; then echo D; set -- "$P"/*; else echo F; set -- "$P" "$P".[0-9]*; fi`,
    `for f in "$@"; do [ -f "$f" ] || continue`,
    `case "$f" in *.gz) s=-; h=$(gzip -dc -- "$f" 2>/dev/null | head -c 65536 | head -n 1 | od -An -tx1 | tr -d ' \\n');;`,
    `*) s=$(wc -c < "$f" | tr -d ' '); h=$(head -c 65536 -- "$f" | head -n 1 | od -An -tx1 | tr -d ' \\n');; esac`,
    `printf '%s\\t%s\\t%s\\n' "$s" "$h" "$f"; done`,
  ].join("\n");
}

/** Logs on a server, read over SSH with the computer's own ssh command. Read-only: it runs ls-like commands, head and tail. */
export function sshConnector(location: string): Connector {
  const loc = parseSshLocation(location);
  if (!loc) throw new Error(`Not an SSH address: ${location}`);
  return {
    async list(): Promise<LogFile[]> {
      const { child, done } = spawnSsh(loc, listScript(loc.path));
      let out = "";
      child.stdout.on("data", (d: Buffer) => (out += d.toString("utf8")));
      await done;
      const [kind, ...lines] = out.split("\n").filter(Boolean);
      const rows = lines.map((row) => {
        const [size, hex, ...rest] = row.split("\t");
        return { size: size!, hex: hex!, path: rest.join("\t") };
      });
      const base = loc.path.split("/").pop()!;
      return rows
        .filter((r) => {
          const name = r.path.split("/").pop()!;
          // In a folder keep log-like names; for a file keep it and its rotated copies (access.log.1, access.log.2.gz).
          return kind === "D" ? LOG_NAME.test(name) : name === base || isRotatedCopy(base, name);
        })
        .map((r) => {
          const gz = r.path.endsWith(".gz");
          return { path: r.path, gz, size: gz ? undefined : Number(r.size), identity: identityOf(Buffer.from(r.hex, "hex"), gz) };
        });
    },
    async *read(file: LogFile, cursor: Cursor): AsyncGenerator<string> {
      const from = cursor.offset + 1;
      const command = file.gz ? `gzip -dc -- ${q(file.path)} | tail -c +${from}` : `tail -c +${from} -- ${q(file.path)}`;
      const { child, done } = spawnSsh(loc, command);
      yield* splitLines(child.stdout, cursor, { complete: file.gz });
      await done;
    },
  };
}
