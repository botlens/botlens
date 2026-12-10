import { createReadStream } from "node:fs";
import { createGunzip } from "node:zlib";

/** Read lines from a file (gzip-aware) or stdin ("-") without holding the whole log in memory. */
export async function* readLines(file: string, stdin?: NodeJS.ReadableStream): AsyncGenerator<string> {
  let stream: NodeJS.ReadableStream = file === "-" ? (stdin ?? process.stdin) : createReadStream(file);
  if (file.endsWith(".gz")) stream = stream.pipe(createGunzip());
  let buffer = "";
  for await (const chunk of stream) {
    buffer += typeof chunk === "string" ? chunk : (chunk as Buffer).toString("utf8");
    let start = 0;
    let nl: number;
    while ((nl = buffer.indexOf("\n", start)) !== -1) {
      yield buffer.slice(start, nl);
      start = nl + 1;
    }
    buffer = buffer.slice(start);
  }
  if (buffer) yield buffer;
}
