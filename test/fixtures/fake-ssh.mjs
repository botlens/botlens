// Stands in for the ssh command in tests: skips ssh's options and runs the remote command locally with sh.
// "bad@" users get the error a server gives when the key is refused.
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
let i = 0;
while (i < args.length) {
  if (args[i] === "--") {
    i++;
    break;
  }
  if (args[i] === "-o" || args[i] === "-p") i += 2;
  else if (args[i].startsWith("-")) i++;
  else break;
}
const dest = args[i];
const command = args.slice(i + 1).join(" ");
if (dest.startsWith("bad@")) {
  process.stderr.write(`${dest}: Permission denied (publickey).\n`);
  process.exit(255);
}
const result = spawnSync("sh", ["-c", command], { stdio: "inherit" });
process.exit(result.status ?? 1);
