import { fileConnector } from "./file.js";
import { parseSshLocation, sshConnector } from "./ssh.js";
import type { Connector } from "./types.js";

export type { Connector, LogFile } from "./types.js";
export { parseSshLocation } from "./ssh.js";

/** The kind of source a location names: "ssh" for ssh://… or user@host:/path, otherwise "file". */
export const sourceKind = (location: string): "ssh" | "file" => (parseSshLocation(location) ? "ssh" : "file");

/** The connector that reads a project's source. */
export function connectorFor(source: { kind: string; location: string }): Connector {
  switch (source.kind) {
    case "ssh":
      return sshConnector(source.location);
    case "file":
      return fileConnector(source.location);
    default:
      throw new Error(`Unknown source type "${source.kind}" for ${source.location}`);
  }
}
