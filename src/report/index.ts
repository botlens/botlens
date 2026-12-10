import type { Report } from "../core/analyze.js";
import { csv } from "./csv.js";
import { html } from "./html.js";
import { markdown } from "./markdown.js";
import { terminal } from "./terminal.js";

export { formatBytes, formatUsd } from "./shared.js";

export type OutputFormat = "terminal" | "markdown" | "json" | "csv" | "html";
export const OUTPUT_FORMATS: OutputFormat[] = ["terminal", "markdown", "json", "csv", "html"];

declare const __VERSION__: string;
const VERSION = typeof __VERSION__ !== "undefined" ? __VERSION__ : "dev";

export function formatReport(report: Report, format: OutputFormat = "terminal", color = false): string {
  switch (format) {
    case "json":
      return JSON.stringify(report, null, 2);
    case "csv":
      return csv(report);
    case "markdown":
      return markdown(report);
    case "html":
      return html(report, VERSION);
    default:
      return terminal(report, color);
  }
}
