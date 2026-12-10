import { createHash } from "node:crypto";
import type { Cursor } from "../io/lines.js";

/** One log file a connector can read. */
export interface LogFile {
  /** Path on its machine; shown in errors. */
  path: string;
  /** Hash of the first line. It survives renames and compression, so a rotated log is never read twice. Undefined while there's no full line yet. */
  identity?: string;
  /** Current size in bytes for plain files, so unchanged files can be skipped. Undefined for .gz files. */
  size?: number;
  gz: boolean;
}

/** Reads logs from one source: a local file or folder, a server over SSH, and later APIs such as Cloudflare or S3. */
export interface Connector {
  /** The log files at this source, rotated copies included. Throws a readable error when the source can't be reached. */
  list(): Promise<LogFile[]>;
  /** Lines after cursor.offset; the cursor moves past each full line read. */
  read(file: LogFile, cursor: Cursor): AsyncIterable<string>;
}

/** Names that look like web server logs inside a folder. */
export const LOG_NAME = /\.log(\.\d+)?(\.gz)?$|access[._-]?log/i;

/** "access.log.1" and "access.log.2.gz" are rotated copies of "access.log". */
export const isRotatedCopy = (base: string, name: string) => name.startsWith(`${base}.`) && /^\.\d+(\.gz)?$/.test(name.slice(base.length));

/** Identity of a file from its first bytes: a hash of the first line, or undefined when there's no full line yet (unless complete). */
export function identityOf(head: Buffer, complete = false): string | undefined {
  const nl = head.indexOf(10);
  if (nl === -1) return complete && head.length ? createHash("sha1").update(head).digest("hex") : undefined;
  return createHash("sha1").update(head.subarray(0, nl)).digest("hex");
}
