import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";

/** Where botlens keeps its data: BOTLENS_HOME, or ~/.botlens. */
export function botlensHome(): string {
  return process.env.BOTLENS_HOME || join(homedir(), ".botlens");
}

type SqliteModule = typeof import("node:sqlite");

/** Loads node:sqlite (built into Node 22.13+) without its "experimental" warning, or explains what's needed. */
function loadSqlite(): SqliteModule {
  const original = process.emitWarning;
  process.emitWarning = ((warning: string | Error, ...rest: unknown[]) => {
    const text = typeof warning === "string" ? warning : warning.message;
    if (/sqlite/i.test(text)) return;
    return (original as (...a: unknown[]) => void).call(process, warning, ...rest);
  }) as typeof process.emitWarning;
  try {
    const mod = typeof process.getBuiltinModule === "function" ? (process.getBuiltinModule("node:sqlite") as SqliteModule | undefined) : undefined;
    if (mod?.DatabaseSync) return mod;
  } catch {
    // fall through to the message below
  } finally {
    process.emitWarning = original;
  }
  throw new Error(`Projects and history need Node 22.13 or newer (this is Node ${process.versions.node}). Analyzing log files directly works on Node 20.`);
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  last_ingest INTEGER
);
CREATE TABLE IF NOT EXISTS sources (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  location TEXT NOT NULL,
  UNIQUE (project_id, location)
);
CREATE TABLE IF NOT EXISTS checkpoints (
  source_id INTEGER NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
  identity TEXT NOT NULL,
  offset INTEGER NOT NULL,
  complete INTEGER NOT NULL DEFAULT 0,
  file TEXT NOT NULL,
  PRIMARY KEY (source_id, identity)
);
CREATE TABLE IF NOT EXISTS daily_totals (
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  requests INTEGER NOT NULL,
  bytes INTEGER NOT NULL,
  ai_requests INTEGER NOT NULL,
  ai_bytes INTEGER NOT NULL,
  other_bot_requests INTEGER NOT NULL,
  other_bot_bytes INTEGER NOT NULL,
  has_referrers INTEGER NOT NULL,
  PRIMARY KEY (project_id, day)
);
CREATE TABLE IF NOT EXISTS daily_bots (
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  bot TEXT NOT NULL,
  requests INTEGER NOT NULL,
  bytes INTEGER NOT NULL,
  client_errors INTEGER NOT NULL,
  server_errors INTEGER NOT NULL,
  PRIMARY KEY (project_id, day, bot)
);
CREATE TABLE IF NOT EXISTS daily_referrals (
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  product TEXT NOT NULL,
  visits INTEGER NOT NULL,
  PRIMARY KEY (project_id, day, product)
);
CREATE TABLE IF NOT EXISTS daily_sections (
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  section TEXT NOT NULL,
  requests INTEGER NOT NULL,
  bytes INTEGER NOT NULL,
  PRIMARY KEY (project_id, day, section)
);
CREATE TABLE IF NOT EXISTS webhooks (
  id INTEGER PRIMARY KEY,
  url TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS known_bots (
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  bot TEXT NOT NULL,
  first_day TEXT NOT NULL,
  PRIMARY KEY (project_id, bot)
);
CREATE TABLE IF NOT EXISTS alerts_sent (
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (project_id, key)
);
`;

/** Opens (and creates, if needed) the botlens database. */
export function openDatabase(home = botlensHome()): DatabaseSync {
  const { DatabaseSync } = loadSqlite();
  mkdirSync(home, { recursive: true });
  const db = new DatabaseSync(join(home, "botlens.db"));
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  db.exec(SCHEMA);
  return db;
}

/** Runs fn in a transaction: all of its writes happen, or none do. */
export function transaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec("BEGIN");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
