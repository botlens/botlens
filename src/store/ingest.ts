import type { DatabaseSync } from "node:sqlite";
import { DailyAggregator } from "../core/daily.js";
import { connectorFor, type Connector, type LogFile } from "../connectors/index.js";
import { transaction } from "./db.js";
import type { Project } from "./projects.js";

export interface IngestResult {
  project: string;
  files: number;
  /** New lines read in this run. */
  lines: number;
  unparsed: number;
  undated: number;
  /** Sources that couldn't be read, with the reason. */
  errors: string[];
}

/** Writes one file's new totals and its new position together, so a crash never counts lines twice. */
function save(db: DatabaseSync, projectId: number, agg: DailyAggregator, checkpoint: { sourceId: number; identity: string; offset: number; complete: boolean; file: string }): void {
  const totals = db.prepare(`INSERT INTO daily_totals (project_id, day, requests, bytes, ai_requests, ai_bytes, other_bot_requests, other_bot_bytes, has_referrers)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (project_id, day) DO UPDATE SET requests = requests + excluded.requests, bytes = bytes + excluded.bytes,
      ai_requests = ai_requests + excluded.ai_requests, ai_bytes = ai_bytes + excluded.ai_bytes,
      other_bot_requests = other_bot_requests + excluded.other_bot_requests, other_bot_bytes = other_bot_bytes + excluded.other_bot_bytes,
      has_referrers = MAX(has_referrers, excluded.has_referrers)`);
  const bots = db.prepare(`INSERT INTO daily_bots (project_id, day, bot, requests, bytes, client_errors, server_errors) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (project_id, day, bot) DO UPDATE SET requests = requests + excluded.requests, bytes = bytes + excluded.bytes,
      client_errors = client_errors + excluded.client_errors, server_errors = server_errors + excluded.server_errors`);
  const referrals = db.prepare(`INSERT INTO daily_referrals (project_id, day, product, visits) VALUES (?, ?, ?, ?)
    ON CONFLICT (project_id, day, product) DO UPDATE SET visits = visits + excluded.visits`);
  const sections = db.prepare(`INSERT INTO daily_sections (project_id, day, section, requests, bytes) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (project_id, day, section) DO UPDATE SET requests = requests + excluded.requests, bytes = bytes + excluded.bytes`);
  const cp = db.prepare(`INSERT INTO checkpoints (source_id, identity, offset, complete, file) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (source_id, identity) DO UPDATE SET offset = excluded.offset, complete = excluded.complete, file = excluded.file`);

  transaction(db, () => {
    for (const [day, d] of agg.days) {
      totals.run(projectId, day, d.requests, d.bytes, d.aiRequests, d.aiBytes, d.otherBotRequests, d.otherBotBytes, d.hasReferrers ? 1 : 0);
      for (const [bot, b] of d.bots) bots.run(projectId, day, bot, b.requests, b.bytes, b.clientErrors, b.serverErrors);
      for (const [product, visits] of d.referrals) referrals.run(projectId, day, product, visits);
      for (const [name, s] of d.sections) sections.run(projectId, day, name, s.requests, s.bytes);
    }
    cp.run(checkpoint.sourceId, checkpoint.identity, checkpoint.offset, checkpoint.complete ? 1 : 0, checkpoint.file);
  });
}

/** Reads the new lines of every log file in a project and adds them to its history. */
export async function ingestProject(db: DatabaseSync, project: Project): Promise<IngestResult> {
  const result: IngestResult = { project: project.name, files: 0, lines: 0, unparsed: 0, undated: 0, errors: [] };
  const getCp = db.prepare("SELECT offset, complete FROM checkpoints WHERE source_id = ? AND identity = ?");

  for (const source of project.sources) {
    let connector: Connector;
    let files: LogFile[];
    try {
      connector = connectorFor(source);
      files = await connector.list();
    } catch (error) {
      result.errors.push(`${source.location}: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    // Different files with the same first line are copies (access.log.1 and access.log.1.gz); read each once.
    const seen = new Set<string>();
    for (const file of files) {
      try {
        const { identity } = file;
        if (!identity || seen.has(identity)) continue;
        seen.add(identity);
        const saved = getCp.get(source.id, identity) as { offset: number; complete: number } | undefined;
        if (saved?.complete) continue;
        // Unchanged since last time: skip without opening it (saves an SSH call per file).
        if (saved && file.size !== undefined && file.size <= saved.offset) continue;
        const cursor = { offset: saved?.offset ?? 0 };
        const start = cursor.offset;
        const agg = new DailyAggregator();
        for await (const line of connector.read(file, cursor)) agg.add(line);
        if (cursor.offset === start && saved) continue;
        save(db, project.id, agg, { sourceId: source.id, identity, offset: cursor.offset, complete: file.gz, file: file.path });
        result.files++;
        result.lines += agg.lines;
        result.unparsed += agg.unparsed;
        result.undated += agg.undated;
      } catch (error) {
        result.errors.push(`${file.path}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }
  db.prepare("UPDATE projects SET last_ingest = ? WHERE id = ?").run(Date.now(), project.id);
  return result;
}
