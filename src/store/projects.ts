import { stat } from "node:fs/promises";
import { resolve } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { connectorFor, sourceKind } from "../connectors/index.js";

export interface Source {
  id: number;
  /** "file" or "ssh"; more connectors come later. */
  kind: string;
  location: string;
}

export interface Project {
  id: number;
  name: string;
  createdAt: number;
  lastIngest?: number;
  sources: Source[];
}

const NAME = /^[a-z0-9][a-z0-9._-]{0,62}$/i;

/** Adds a project, or a log source to an existing one. Returns the project. */
export async function addProject(db: DatabaseSync, name: string, location: string): Promise<Project> {
  if (!NAME.test(name)) throw new Error(`Project names use letters, numbers, dots, dashes and underscores, like "mysite" (got "${name}")`);
  const kind = sourceKind(location);
  let where = location;
  if (kind === "file") {
    where = resolve(location);
    try {
      await stat(where);
    } catch {
      throw new Error(`Log file or folder not found: ${where}`);
    }
  } else {
    // Connect once now, so a wrong address or a missing key shows up here and not on every read.
    await connectorFor({ kind, location }).list();
  }
  db.prepare("INSERT OR IGNORE INTO projects (name, created_at) VALUES (?, ?)").run(name, Date.now());
  const project = getProject(db, name)!;
  db.prepare("INSERT OR IGNORE INTO sources (project_id, kind, location) VALUES (?, ?, ?)").run(project.id, kind, where);
  return getProject(db, name)!;
}

export function getProject(db: DatabaseSync, name: string): Project | undefined {
  const row = db.prepare("SELECT id, name, created_at, last_ingest FROM projects WHERE name = ?").get(name) as
    | { id: number; name: string; created_at: number; last_ingest: number | null }
    | undefined;
  if (!row) return undefined;
  const sources = db.prepare("SELECT id, kind, location FROM sources WHERE project_id = ? ORDER BY id").all(row.id) as unknown as Source[];
  return { id: row.id, name: row.name, createdAt: row.created_at, lastIngest: row.last_ingest ?? undefined, sources };
}

/** Like getProject, but throws a helpful error when it doesn't exist. */
export function requireProject(db: DatabaseSync, name: string): Project {
  const project = getProject(db, name);
  if (!project) {
    const names = listProjects(db).map((p) => p.name);
    throw new Error(`No project named "${name}".${names.length ? ` Projects: ${names.join(", ")}` : " Add one with: botlens project add <name> <log file or folder>"}`);
  }
  return project;
}

export function listProjects(db: DatabaseSync): Project[] {
  const names = db.prepare("SELECT name FROM projects ORDER BY name").all() as Array<{ name: string }>;
  return names.map((n) => getProject(db, n.name)!);
}

export function removeProject(db: DatabaseSync, name: string): void {
  requireProject(db, name);
  db.prepare("DELETE FROM projects WHERE name = ?").run(name);
}

/** First and last day with data, and how many days are stored. */
export function projectRange(db: DatabaseSync, projectId: number): { first?: string; last?: string; days: number } {
  const row = db.prepare("SELECT MIN(day) AS first, MAX(day) AS last, COUNT(*) AS days FROM daily_totals WHERE project_id = ?").get(projectId) as {
    first: string | null;
    last: string | null;
    days: number;
  };
  return { first: row.first ?? undefined, last: row.last ?? undefined, days: row.days };
}
