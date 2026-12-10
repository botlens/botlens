import { analyzeLines, type AnalyzeLinesOptions, type Report } from "./core/analyze.js";
import { parseRobots } from "./core/robots.js";
import { readLines } from "./io/files.js";
import { readRobotsSource } from "./io/robots.js";

export interface AnalyzeOptions extends Omit<AnalyzeLinesOptions, "robots"> {
  /** Log files; "-" reads standard input. .gz files are decompressed. */
  files: string[];
  /** robots.txt path or URL. */
  robots?: string;
  stdin?: NodeJS.ReadableStream;
}

/** Analyze log files (Node). The engine itself is analyzeLines() in core. */
export async function analyze(options: AnalyzeOptions): Promise<Report> {
  const { files, robots, stdin, ...rest } = options;
  if (!files.length) throw new Error("Give at least one log file, or - for standard input");
  let robotsInput: AnalyzeLinesOptions["robots"];
  if (robots) {
    const text = await readRobotsSource(robots, options.fetch ?? fetch, stdin);
    robotsInput = { source: robots, groups: text === undefined ? undefined : parseRobots(text) };
  }
  return analyzeLines(
    files.map((file) => ({ name: file, lines: readLines(file, stdin) })),
    { ...rest, robots: robotsInput },
  );
}
