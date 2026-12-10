# Contributing to BotLens

Thanks for helping. Small, focused pull requests are the easiest to review.

## Good first contributions

- **A log format BotLens can't read.** Add a few sample lines (with fake IPs) to the tests, then teach [src/core/parse.ts](src/core/parse.ts) to read them.
- **An AI product that sends visitors.** Add its referrer host or `utm_source` value to [src/core/referrals.ts](src/core/referrals.ts).
- **A new AI crawler.** The crawler list comes from [Known AI Bots](https://github.com/ckgiri/known-ai-bots); please suggest crawlers there.
- **A clearer finding or message** in the report.

## Project layout

| Folder | What it holds |
|---|---|
| `src/core/` | The engine: log parsing, bot detection, referrals, robots.txt, verification, `analyzeLines()` and per-day totals (`daily.ts`). It does not read files. |
| `src/io/` | Reading log files (including `.gz` and stdin), splitting streams into lines, and robots.txt files or URLs |
| `src/connectors/` | Where logs come from, one file per source: `file.ts` (this computer) and `ssh.ts` (servers). Each lists log files and reads new lines; see `types.ts` to add one. |
| `src/store/` | Projects and history: the SQLite database (`node:sqlite`), ingest, and reports from stored daily totals |
| `src/report/` | Output formats: terminal, Markdown, CSV, JSON and the HTML report |
| `src/app/` | The `botlens app` dashboard: a `node:http` server with a JSON API and live updates (`server.ts`), the password login (`auth.ts`), and the page itself (`ui.ts`: plain HTML, CSS and JavaScript) |
| `src/cli/` | The `botlens` command |
| `src/analyze.ts` | `analyze()`: reads files with `io/` and runs the engine |
| `test/` | Tests (Vitest) |

The plan for what comes next is in [ROADMAP.md](ROADMAP.md).

## Setup

```sh
git clone https://github.com/botlens/botlens.git
cd botlens
npm install
npm test
```

The package supports Node 20 and newer.

## Checks

Run `npm run typecheck` and `npm test` before opening a pull request. CI runs the tests on Windows, macOS and Linux with Node 20, 22 and 24.

## Releasing

1. Update the version in `package.json` and add a section to `CHANGELOG.md`.
2. Commit, then push a tag such as `v1.5.0`. The release workflow publishes to npm and creates the GitHub release from the changelog section.
