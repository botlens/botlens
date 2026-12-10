import { readFile } from "node:fs/promises";

/**
 * Read a robots.txt from a file, a site URL or stdin ("-").
 * Returns undefined when the site has no robots.txt (HTTP 404).
 */
export async function readRobotsSource(source: string, fetchImpl: typeof fetch = fetch, stdin?: NodeJS.ReadableStream): Promise<string | undefined> {
  if (source === "-") {
    let text = "";
    for await (const chunk of stdin ?? process.stdin) text += typeof chunk === "string" ? chunk : (chunk as Buffer).toString("utf8");
    return text;
  }
  if (/^https?:\/\//i.test(source)) {
    const url = new URL(source);
    if (url.pathname === "/" || url.pathname === "") url.pathname = "/robots.txt";
    const res = await fetchImpl(url, { headers: { "user-agent": "botlens" }, signal: AbortSignal.timeout(15_000) });
    if (res.status === 404) return undefined;
    if (!res.ok) throw new Error(`Could not fetch ${url}: HTTP ${res.status}`);
    return res.text();
  }
  try {
    return await readFile(source, "utf8");
  } catch (error) {
    if ((error as { code?: string }).code === "ENOENT") throw new Error(`robots.txt not found: ${source}`);
    throw error;
  }
}
