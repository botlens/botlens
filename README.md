<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/botlens/botlens/main/docs/logo-dark.svg">
    <img src="https://raw.githubusercontent.com/botlens/botlens/main/docs/logo.svg" alt="BotLens" width="260">
  </picture>
</h1>

<p align="center">
  <a href="https://www.npmjs.com/package/botlens"><img src="https://img.shields.io/npm/v/botlens" alt="npm version"></a>
  <a href="https://www.npmjs.com/package/botlens"><img src="https://img.shields.io/npm/dm/botlens" alt="npm downloads per month"></a>
  <a href="https://bundlephobia.com/package/botlens"><img src="https://img.shields.io/badge/dependencies-0-brightgreen" alt="zero dependencies"></a>
  <a href="https://github.com/botlens/botlens/blob/main/LICENSE"><img src="https://img.shields.io/npm/l/botlens" alt="MIT license"></a>
</p>

<p align="center"><b>Find out which AI bots crawl your site, what they cost you, and which ones send visitors back.</b></p>

Point BotLens at your server logs. In a few seconds you see every AI crawler (GPTBot, ClaudeBot, PerplexityBot and 95 more), how much bandwidth each one uses, how many visitors each AI company sends you in return, which "bots" are fakes, and whether your robots.txt does what you think.

A free, open-source alternative to paid AI crawler analytics: it works with any server's logs, with no account and no tracking snippet.

<p align="center">
  <img src="https://raw.githubusercontent.com/botlens/botlens/main/docs/report.svg" alt="BotLens report: AI crawlers with requests, bandwidth and verification; traffic each AI company sends back (OpenAI 1 visit per 7 crawls, Perplexity 1 per 3, ByteDance none); most-crawled sections; findings such as 212 fake GPTBot requests" width="100%">
</p>
<p align="center"><sub>Report from a demo log. GPTBot, OAI-SearchBot and PerplexityBot were verified live against the operators' published IP ranges.</sub></p>

## Quick start

```bash
npx botlens access.log
```

No install, no account, and your logs never leave your machine.

## Three ways to use it

| | For | Start with |
|---|---|---|
| **One-off report** | A quick look at a log file, in the terminal or as an HTML file to share | `npx botlens access.log` |
| **Dashboard on your computer** | Several sites, with history and charts, read locally or over SSH | `npx botlens app` |
| **Dashboard on your server** | Always-on tracking next to your web server, behind a password | `docker run ... ghcr.io/botlens/botlens` ([see below](#run-it-on-a-server-with-docker)) |

All three use the same engine and the same crawler list. Nothing is ever uploaded.

## What you learn

- **Who's crawling:** every AI bot, what it's for (training, AI search, or fetching a page for a user), and how much bandwidth it uses.
- **Who sends traffic back:** visitors arriving from ChatGPT, Perplexity, Claude, Gemini and Copilot, compared with how much each company crawls you. Decide which bots are worth allowing.
- **Who's faking it:** scrapers pretending to be GPTBot or PerplexityBot, caught with each company's official IP list.
- **Whether robots.txt works:** blocked AI search bots you meant to allow, training bots you forgot, and bots ignoring your rules.
- **What it costs you:** an estimate of the bandwidth bill AI crawlers run up each month.

## Common tasks

| I want to… | Run |
|---|---|
| See which AI bots visit | `npx botlens access.log` |
| Catch fake bots | `npx botlens access.log --verify` |
| Check bots against my robots.txt | `npx botlens access.log --robots https://example.com` |
| See the last week only | `npx botlens access.log --since 7d` |
| See what changed this month | `npx botlens access.log --compare 30d` |
| Analyze rotated and zipped logs | `npx botlens /var/log/nginx/access.log*` |
| Share a report with charts | `npx botlens access.log --format html --output report.html` |
| Get a spreadsheet | `npx botlens access.log --format csv > bots.csv` |
| Post a report in a PR or issue | `npx botlens access.log --format markdown` |
| Check any site's robots.txt | `npx botlens robots check https://example.com` |
| Check a local robots.txt in CI | `npx botlens robots check public/robots.txt --format json` |
| Block AI training, keep AI search | `npx botlens robots --block training` |

## Where are my logs?

| Server or platform | Usually here |
|---|---|
| Nginx | `/var/log/nginx/access.log` |
| Apache | `/var/log/apache2/access.log` or `/var/log/httpd/access_log` |
| Cloudflare | Logpush JSON files |
| Vercel | Log drain output (JSON lines) |
| Anything else | Any combined-format or JSON-lines access log; pipe it in with `-` |

To see visitors from AI answers, the log needs the **referrer** field. Nginx's and Apache's default "combined" format includes it.

## Track your sites over time

Add each site once. BotLens then keeps a history, so you can see trends across weeks and months, even after old logs are deleted.

```bash
npx botlens project add blog /var/log/nginx/access.log
npx botlens project add shop /srv/shop/logs          # a folder works too
npx botlens project add api ssh://deploy@api.example.com/var/log/nginx/access.log   # a server
npx botlens ingest                                    # read new lines (run it daily, e.g. from cron)
npx botlens report blog --since 90d --format html --output blog.html
```

- **Servers over SSH:** use `ssh://user@host/path` (or `user@host:/path`). BotLens runs your computer's own `ssh` with your keys and `~/.ssh/config`, never a password, and installs nothing on the server. Each read lists the logs and fetches only the new bytes. If `ssh user@host` works without a password, BotLens works too.
- **Only new lines are read** each time. Rotated and compressed logs (`access.log.1`, `access.log.2.gz`) are recognized, so nothing is counted twice.
- **Only daily totals are stored**, per bot, AI product and site section, in `~/.botlens/botlens.db`. No IP addresses and no full URLs. Set `BOTLENS_HOME` to keep the data somewhere else.
- `botlens report` reads new lines first, so it's always up to date. `botlens project list` shows each site and how much history it has.
- Needs Node 22.13 or newer. Analyzing log files directly still works on Node 20.
- A report from history can't check for fake bots, because that needs IP addresses. Use `npx botlens access.log --verify` for that.

## Dashboard

```bash
npx botlens app
```

<p align="center">
  <img src="https://raw.githubusercontent.com/botlens/botlens/main/docs/dashboard.png" alt="BotLens dashboard: two projects in the sidebar; for example.com, 5,152 AI crawler requests, 99 MB of bandwidth, the monthly cost estimate and 488 visitors sent by AI products, a chart of AI crawls and AI visits per day, and tables of crawlers and traffic sent back" width="100%">
</p>

This opens a dashboard in your browser with all your projects. You can compare sites, open one for charts, crawlers, traffic sent back and findings, add or remove projects, and download a report. It reads new log lines every minute and updates by itself.

- It runs only on your computer (`127.0.0.1:4300`); nothing is uploaded.
- In Chrome or Edge, click **Install** in the address bar to get it as a desktop app with its own window.
- Options: `--port 4300`, `--interval 60` (seconds between reads; `0` turns it off), `--no-open` (don't open a browser).

## Run it on a server with Docker

Keep BotLens running next to your web server, with a password-protected dashboard:

```bash
docker run -d --name botlens --restart unless-stopped \
  -p 127.0.0.1:4300:4300 \
  -e BOTLENS_PASSWORD='choose-a-long-password' \
  -e BOTLENS_PROJECTS='mysite=/logs/access.log' \
  -v botlens-data:/data \
  -v /var/log/nginx:/logs:ro --group-add 4 \
  ghcr.io/botlens/botlens
```

Or use [docker-compose.yml](docker-compose.yml). Then open `http://127.0.0.1:4300` on the server, through an SSH tunnel (`ssh -L 4300:127.0.0.1:4300 you@server`), or through a reverse proxy with HTTPS.

- `BOTLENS_PASSWORD` (8+ characters) turns on the login. BotLens refuses to listen beyond `127.0.0.1` without one.
- `BOTLENS_PROJECTS` adds projects at start: `name=path`, separated by commas. Paths are inside the container; SSH addresses work too (mount your keys at `/home/node/.ssh`).
- History is kept in the `/data` volume. Logs are mounted read-only.
- `--group-add 4` (the `adm` group on Debian and Ubuntu) lets BotLens read logs that only that group can read.
- Any command works in the container too: `docker run --rm -v /var/log/nginx:/logs:ro ghcr.io/botlens/botlens /logs/access.log`.

The same login works without Docker: `BOTLENS_PASSWORD=... npx botlens app --host 0.0.0.0`.

## Alerts

Get a message when something changes, instead of checking the dashboard:

- **A new AI crawler** shows up on one of your sites.
- **A spike in AI crawling:** a day with 3× the usual requests (and at least 500 more), with the crawler behind it.

```bash
npx botlens alerts add https://hooks.slack.com/services/...   # Slack, Discord, or any URL that takes JSON
npx botlens alerts test                                        # send a test message
npx botlens alerts                                             # list webhooks; alerts remove <number> stops one
```

Alerts are checked after every `botlens ingest` and every read in the dashboard, and each one is sent once. In Docker, set `BOTLENS_WEBHOOKS=url1,url2`. Other webhooks receive JSON with `type` (`new-bot` or `spike`), `project`, the details and a ready-to-post `text`.

## robots.txt for AI bots

Check a site's policy. Here, The New York Times' public robots.txt:

<p align="center">
  <img src="https://raw.githubusercontent.com/botlens/botlens/main/docs/robots-check.svg" alt="BotLens robots check output: AI search bots such as OAI-SearchBot and PerplexityBot are blocked, with advice to block only training bots, and two training crawlers left uncovered" width="100%">
</p>

Create a policy that stops AI training but keeps you visible in AI answers:

```
$ npx botlens robots --block training
# AI crawler policy, generated by BotLens
# Blocked: training · Allowed: AI search, user fetch, other AI
User-agent: GPTBot
User-agent: ClaudeBot
...
User-agent: Google-Extended
User-agent: Applebot-Extended
Disallow: /
```

Paste it into your robots.txt. Use `--block training,search` to block more.

## Options

| Option | What it does |
|---|---|
| `--verify` | Checks bots against official IP lists (OpenAI, Perplexity) and reverse DNS (Google, Apple). Needs internet; lists are cached for a day. |
| `--robots <file or URL>` | Shows each bot's robots.txt policy and counts requests to blocked pages |
| `--since <7d, 24h or date>` | Only counts recent requests |
| `--compare <7d, 30d…>` | Compares the latest period with the one before, per bot |
| `--top <n>` | How many pages and sections to list (default 5) |
| `--format <terminal, markdown, json, csv or html>` | Output format. `html` is a single file with charts that you can open in a browser or send to someone. |
| `--output <file>` | Saves the report to a file |
| `--cost-per-gb <price>` | Bandwidth price in US dollars for the cost estimate (default 0.09, typical cloud egress). Use your host's price. |

## FAQ

**Should I block AI bots?**
It depends on what you get back. Training bots (GPTBot, ClaudeBot, CCBot) use your content to build models and send no visitors. AI search bots (OAI-SearchBot, PerplexityBot) are how your pages get cited in AI answers, and they bring traffic. The "Traffic sent back" table shows what each company actually sends you.

**Why does a bot say "can't verify"?**
Only some companies publish a way to check their crawlers. OpenAI and Perplexity publish IP lists; Google and Apple support reverse DNS. Others don't, so BotLens can't tell their real crawler from an impostor.

**Why does Google show 0 AI crawls?**
Google's AI answers are fed by the regular Googlebot, which BotLens counts as a search engine, not an AI crawler. Visits from Gemini are still counted.

**What does BotLens store?**
A one-off report stores nothing. Projects keep daily totals per bot, AI product and site section in a local SQLite file (`~/.botlens/botlens.db`, or `/data` in Docker). No IP addresses, no full URLs, no raw log lines.

**Do I need to install anything on my server to read logs over SSH?**
No. BotLens uses your own `ssh` and read-only shell commands (`head`, `tail`, `wc`, `gzip`) that every Linux server already has.

**Does BotLens upload my logs?**
No. Everything runs locally. With `--verify`, BotLens downloads the public IP lists and makes DNS lookups; nothing about your logs is sent anywhere.

## Supported crawlers

**98 AI crawlers and 10 AI products.** The crawler list comes from [Known AI Bots](https://github.com/ckgiri/known-ai-bots) through [aicrawlers](https://github.com/ckgiri/aicrawlers). It's checked every week, and each bot links to its operator's documentation or is marked as undocumented.

| Purpose | Crawlers |
|---|---|
| Training | QwenBot, AI2Bot, Ai2Bot-Dolma, Amazonbot, anthropic-ai, ClaudeBot, ERNIEBot, Bytespider, TikTokSpider, cohere-training-data-crawler, CCBot, DeepSeekBot, ElevenlabsCrawler, PanguBot, img2dataset, Kangaroo Bot, FacebookBot, Meta-ExternalAgent, MistralAI-Training, KimiBot, GPTBot, Reflectionbot, SBIntuitionsBot, Hunyuan, Timpibot, xAI-Grok |
| AI search | amazon-kendra, amazon-QBusiness, Amzn-SearchBot, Claude-SearchBot, Applebot, atlassian-bot, Bravebot, TerraCotta, Channel3Bot, Cloudflare-AI-Search, DuckAssistBot, ExaSearchBot, PetalBot, iaskspider, LinkupBot, Meta-WebIndexer, AzureAI-SearchBot, MistralAI-Index, Kimi-SearchBot, OAI-SearchBot, ShapBot, PerplexityBot, PhindBot, TavilyBot, YouBot |
| User fetch | TongyiBot, Amzn-User, NovaAct, Claude-Agent, Claude-User, YiyanBot, Diffbot-User, ElevenlabsBot, ExaUser, Gemini-Deep-Research, Google-Agent, Google-GeminiNotebook, Google-NotebookLM, GoogleAgent-Mariner, Haiku-SearchBot, kagi-fetcher, Liner-User, Manus-User, Meta-ExternalFetcher, MistralAI-User, Kimi-User, Mozilla-Tabstack, ChatGPT Agent, ChatGPT-User, Shap-User, Perplexity-User |
| Other AI | bedrockbot, Claude-Web, Brightbot, DoubaoBot, cohere-ai, Diffbot, FirecrawlAgent, Google-CloudVertexBot, GoogleOther, GoogleOther-Image, GoogleOther-Video, ImagesiftBot, KlaviyoAIBot, LinerBot, ICC-Crawler, OAI-AdsBot, Cotoyogi, SemrushBot-OCOB, omgili, GrokBot, YandexAdditional |

Visits are counted from ChatGPT, Perplexity, Claude, Gemini, Copilot, Meta AI, Le Chat, DeepSeek, Grok and You.com, by referrer or the `utm_source` tag some of them add to links.

robots.txt checks also cover `Applebot-Extended`, `Cloudflare-AutoRAG`, `Google-Extended`, `Webzio-Extended`: tokens that only work in robots.txt, such as opting out of Gemini and Apple Intelligence training without affecting Google Search, Siri or Spotlight.

New bots appear all the time. To add a crawler, open an issue on [Known AI Bots](https://github.com/ckgiri/known-ai-bots); AI products and verification sources are welcome here.

## Use it from code

```ts
import { analyze, formatReport } from "botlens";

const report = await analyze({ files: ["access.log"], verify: true });
report.bots;       // per-crawler requests, bandwidth, verification
report.operators;  // AI crawls vs visitors sent, per company
report.findings;   // plain-language advice
report.cost;       // { perGb, total, monthly } bandwidth cost estimate in USD
report.daily;      // AI crawls and AI visits per day
console.log(formatReport(report, "markdown"));
```

Lines from somewhere other than a file (a stream, an API, an array) go to the engine directly:

```ts
import { analyzeLines } from "botlens";

const report = await analyzeLines([{ name: "my-source", lines: ["20.15.240.10 - - [28/Nov/2026:10:00:00 +0000] \"GET / HTTP/1.1\" 200 512 \"-\" \"GPTBot/1.2\""] }]);
```

Check robots.txt text without fetching anything:

```ts
import { analyzeRobots } from "botlens";

const robots = analyzeRobots("User-agent: GPTBot\nDisallow: /\n");
robots.purposes; // { training: "mixed", search: "allowed", user: "allowed", other: "allowed" }
robots.bots;     // every AI bot: name, operator, purpose, policy (allowed, partial or blocked)
robots.findings; // the same advice as `botlens robots check`
```

## Sponsors

**Free and open source, MIT-licensed.** If this project saves you or your team time, sponsoring is the best way to give back. It funds maintenance, security fixes and new features across all my open-source packages, so they stay reliable, independent and free for everyone.

<p>
  <a href="https://github.com/sponsors/ckgiri"><img src="https://img.shields.io/badge/Sponsor-ckgiri-ea4aaa?logo=githubsponsors&logoColor=white" alt="Sponsor ckgiri on GitHub"></a>
</p>

| Sponsor as | You get |
|---|---|
| **A company** | Your logo here, with a link to your site, and early answers on issues that affect you |
| **An individual** | Your name here, and my thanks |

Thank you to everyone who supports this work. Your logo or name could be the first one here: [become a sponsor](https://github.com/sponsors/ckgiri).

## License

MIT
