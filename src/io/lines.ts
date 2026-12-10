export interface Cursor {
  /** Bytes of (decompressed) content already read. */
  offset: number;
}

/**
 * Splits a byte stream into lines and moves `cursor.offset` past each full line, so the next read
 * starts where this one ended. `skip` drops that many bytes first (for streams that start at the beginning).
 * A last line without a newline is left for next time, unless `complete` (a finished file such as a .gz).
 */
export async function* splitLines(stream: AsyncIterable<unknown>, cursor: Cursor, options: { skip?: number; complete?: boolean } = {}): AsyncGenerator<string> {
  let skip = options.skip ?? 0;
  let pending: Buffer = Buffer.alloc(0);
  for await (const chunk of stream) {
    let buf = typeof chunk === "string" ? Buffer.from(chunk) : (chunk as Buffer);
    if (skip > 0) {
      if (buf.length <= skip) {
        skip -= buf.length;
        continue;
      }
      buf = buf.subarray(skip);
      skip = 0;
    }
    pending = pending.length ? Buffer.concat([pending, buf]) : buf;
    let start = 0;
    let nl: number;
    while ((nl = pending.indexOf(10, start)) !== -1) {
      const line = pending.toString("utf8", start, nl);
      cursor.offset += nl + 1 - start;
      start = nl + 1;
      yield line;
    }
    pending = pending.subarray(start);
  }
  if (options.complete && pending.length) {
    cursor.offset += pending.length;
    yield pending.toString("utf8");
  }
}
