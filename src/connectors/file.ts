import { createReadStream } from "node:fs";
import { open, readdir, stat } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { createGunzip } from "node:zlib";
import { splitLines, type Cursor } from "../io/lines.js";
import { identityOf, isRotatedCopy, LOG_NAME, type Connector, type LogFile } from "./types.js";

const isGz = (file: string) => file.endsWith(".gz");

/**
 * Log files for a source. A file also brings its rotated copies (access.log.1, access.log.2.gz),
 * so lines written just before a rotation aren't missed. A folder brings every log file in it.
 */
export async function listLogFiles(location: string): Promise<string[]> {
  const info = await stat(location);
  if (info.isDirectory()) {
    const files = (await readdir(location)).filter((n) => LOG_NAME.test(n)).map((n) => join(location, n));
    return (await Promise.all(files.map(async (f) => ((await stat(f)).isFile() ? f : undefined)))).filter((f): f is string => Boolean(f)).sort();
  }
  const base = basename(location);
  const rotated = (await readdir(dirname(location))).filter((n) => isRotatedCopy(base, n)).map((n) => join(dirname(location), n));
  return [location, ...rotated.sort()];
}

/** A file's identity: a hash of its first line (see LogFile.identity). */
export async function fileIdentity(file: string): Promise<string | undefined> {
  if (isGz(file)) {
    const chunks: Buffer[] = [];
    let size = 0;
    const stream = createReadStream(file).pipe(createGunzip());
    try {
      for await (const chunk of stream) {
        chunks.push(chunk as Buffer);
        size += (chunk as Buffer).length;
        if ((chunk as Buffer).includes(10) || size >= 65_536) break;
      }
    } catch {
      return undefined; // not a valid gzip file
    } finally {
      stream.destroy();
    }
    return identityOf(Buffer.concat(chunks), true);
  }
  const fh = await open(file, "r");
  try {
    const buf = Buffer.alloc(65_536);
    const { bytesRead } = await fh.read(buf, 0, buf.length, 0);
    return identityOf(buf.subarray(0, bytesRead));
  } finally {
    await fh.close();
  }
}

/**
 * Lines after `cursor.offset`. The cursor moves past each full line, so the next read starts where this one ended.
 * A last line without a newline is left for next time in a live log, but read in a .gz file (which is complete).
 */
export function readNewLines(file: string, cursor: Cursor): AsyncGenerator<string> {
  if (isGz(file)) return splitLines(createReadStream(file).pipe(createGunzip()), cursor, { skip: cursor.offset, complete: true });
  return splitLines(createReadStream(file, { start: cursor.offset }), cursor);
}

/** Logs on this computer: a file (with its rotated copies) or a folder. */
export function fileConnector(location: string): Connector {
  return {
    async list(): Promise<LogFile[]> {
      const files = await listLogFiles(location);
      return Promise.all(
        files.map(async (path) => ({ path, gz: isGz(path), identity: await fileIdentity(path), size: isGz(path) ? undefined : (await stat(path)).size })),
      );
    },
    read: (file, cursor) => readNewLines(file.path, cursor),
  };
}
