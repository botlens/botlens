# BotLens roadmap

**BotLens: see which AI bots crawl your site, and which ones send visitors back.**
A free, self-hosted alternative to paid AI crawler analytics. It works with any server's logs, and your logs never leave your machine or server.

Total: about 8–10 weeks to the big launch.

## Phase 1: Foundation (about 1 week)

- [x] CI on Windows, macOS and Linux (Node 20, 22, 24)
- [x] Release workflow: pushing a `vX.Y.Z` tag publishes to npm and creates a GitHub Release (needs the `NPM_TOKEN` secret)
- [ ] Archive `ckgiri/botlens` with a "moved to botlens/botlens" notice
- [x] Code in folders: `src/core`, `src/io`, `src/report`, `src/cli` (no breaking changes)
- [x] `--format html`: a single-file report with charts that you can open or share
- [x] Bandwidth cost estimate: what AI bots cost you per month
- [ ] README positioning, GitHub description and topics
- [x] `CONTRIBUTING.md`, `SECURITY.md`, issue templates

## Phase 2: Dashboard and self-hosting (4–5 weeks)

- [x] Projects and history: several sites, trends over time (built-in `node:sqlite`, Node 22.13+). Only totals are stored, never raw IPs.
- [x] `botlens app`: a local dashboard with a project switcher and a live view, installable as a desktop window (PWA)
- [x] Connectors: local files and folders, and SSH (key-based; new lines fetched every minute in the dashboard)
- [x] Docker image with a login; listens on localhost by default
- [ ] Soft launch: r/selfhosted, r/webdev

## Phase 3: Connectors and alerts (2–3 weeks)

- [ ] Cloudflare, Vercel / Netlify log drains, AWS CloudFront / S3, SFTP, New Relic (order decided by feedback)
- [x] Alerts for a new AI crawler or a spike in AI crawling (Slack, Discord, any webhook)
- [ ] Email alerts, and alerts for fake-bot spikes (these need IP checks during ingest)

## Phase 4: Website and big launch (about 1 week)

- [ ] A static site with information only: features, screenshots, docs, supported bots, comparison page, FAQ, "where are my logs?" guides
- [ ] A data post, such as "OpenAI sends 1 visitor per X crawls"
- [ ] Show HN, Product Hunt, r/selfhosted, SEO communities

## Later, if users ask

WordPress plugin, more connectors (Datadog, Elastic, Grafana Loki, Docker logs), a native desktop app (Electron or Tauri), agency features.

## Principles

- **One engine.** Everything runs on `src/core`, so the CLI, reports and dashboard always show the same numbers.
- **Zero runtime dependencies.** The dashboard is compiled to static files inside the package; SSH and SFTP use the system tools.
- **Private by default.** No cloud, accounts or telemetry. Connectors only read.
- **Nothing breaks.** `npx botlens access.log` keeps working the same way.
- **Every phase ships** as a release with a changelog entry.

## Stack

TypeScript, tsup, Node 22.13+ (the plain CLI keeps working on Node 20), `node:sqlite`, `node:http` with Server-Sent Events, plain JavaScript and SVG charts for the dashboard (no build step), the system `ssh` and `sftp`, Docker, GitHub Actions.
