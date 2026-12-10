# Changelog

## 1.5.0

- **Dashboard:** `botlens app` opens a local dashboard for all your projects: an overview to compare sites, and per site the charts, crawlers, traffic sent back, sections and findings. You can add and remove projects and download HTML reports. New log lines are read every minute and the page updates by itself. It can be installed as a desktop app from Chrome or Edge. It listens on 127.0.0.1 only, rejects requests for other host names, and has no dependencies or build step.
- **New dashboard design:** cards with sparklines, an interactive activity chart with hover details, crawlers split by purpose, colour-coded purposes and crawls-per-visit, project cards on the overview, a clearer add-project page with example log paths, alert pop-ups, and a matching sign-in page. Light and dark mode follow your system.
- **Alerts:** BotLens tells you when a new AI crawler shows up on a site, or when a day's AI crawling jumps to 3× the usual level (and at least 500 more requests), naming the crawler behind it. Alerts go to Slack, Discord or any webhook that takes JSON: `botlens alerts add <url>`, `botlens alerts test`, or `BOTLENS_WEBHOOKS=url1,url2` in Docker. They're checked after every `botlens ingest` and every read in the dashboard, which also shows them on screen. Each alert is sent once, and adding a site with old logs doesn't send a flood of "new" crawlers.
- **Projects and history:** `botlens project add <name> <log file or folder>`, `botlens ingest` and `botlens report <name>` keep per-day totals for each site in `~/.botlens/botlens.db`, so you can see trends after old logs are gone. Only new lines are read each time; rotated and `.gz` logs are never counted twice. No IPs or full URLs are stored. Needs Node 22.13+ (built-in SQLite); everything else still works on Node 20.
- **Logs on your servers over SSH:** `botlens project add api ssh://deploy@host/var/log/nginx/access.log` (or `deploy@host:/var/log/nginx`). It uses your own `ssh` command and keys (never passwords), installs nothing on the server, and fetches only new bytes, with the same rotation and `.gz` handling as local logs. The dashboard reads SSH projects every minute too.
- **Docker image and login:** `ghcr.io/botlens/botlens` runs the dashboard on a server (non-root, history in `/data`, logs mounted read-only, `ssh` client included), with a [docker-compose.yml](docker-compose.yml) example. `BOTLENS_PASSWORD` turns on a login (scrypt hash, `HttpOnly` cookie sessions, lockout after 5 wrong passwords) and is required to listen beyond `127.0.0.1`. `BOTLENS_PROJECTS=name=path,…` adds projects at start. `/healthz` for health checks.
- **HTML report:** `--format html --output report.html` writes a single file with charts (AI crawls and AI visits per day, crawlers, traffic sent back, sections, findings). It has no scripts and shows file names, not full paths.
- **Bandwidth cost estimate:** reports show what AI crawlers cost you per month, projected from the log's time span. Set your host's price with `--cost-per-gb` (default $0.09/GB). The report has new `cost` and `daily` fields.
- **`analyzeLines()`:** the engine now takes lines from any source, not only files, ready for log sources such as SSH in later versions. `analyze()` works as before.
- **New name and look:** BotLens, with a new logo and icon.
- The project moved to [github.com/botlens/botlens](https://github.com/botlens/botlens). The code is now in folders (`src/core`, `src/io`, `src/connectors`, `src/store`, `src/report`, `src/app`, `src/cli`), with CI on Windows, macOS and Linux.

## 1.4.0

- **98 AI crawlers** (was 84), from the [Known AI Bots](https://github.com/ckgiri/known-ai-bots) list via aicrawlers 1.2.0. New ones include ElevenlabsCrawler, Reflectionbot, SBIntuitionsBot, ExaSearchBot, ShapBot, LinkupBot, Cloudflare-AI-Search and Google-GeminiNotebook.
- More crawlers can be verified against official IP lists: OAI-AdsBot, CCBot, DuckAssistBot, Applebot, Google's crawlers and agents, Mistral and Kimi.
- Purposes corrected from the operators' documentation, for example Amazonbot now counts as training.
- Removed tokens no operator documents, including ExaBot, which also matched Exalead's unrelated search crawler.

## 1.3.0

- **84 AI crawlers** (was 28): the list now comes from [aicrawlers](https://github.com/ckgiri/aicrawlers), which is checked every week for new bots. New ones include ChatGPT Agent, Claude-Code, Gemini-Deep-Research, DeepSeekBot, GrokBot, xAI-Grok, MistralAI-Training, Amzn-SearchBot, TikTokSpider, QwenBot, KimiBot, Hunyuan, ERNIEBot and Bravebot. It is bundled in, so BotLens still has no dependencies.
- Matching is on whole tokens, so a User-Agent that only contains a crawler's name inside another word is no longer counted.
- More crawlers can be verified: GoogleOther-Image, GoogleOther-Video (reverse DNS) and Amazonbot (reverse DNS).
- robots.txt checks also cover `Webzio-Extended`.
- README: the supported-crawler list is shown in full.

## 1.2.0

- `botlens robots check --format json`: each AI bot's policy, a summary per purpose (training, AI search, user fetch, other AI) and the findings, for scripts and CI.
- `botlens robots check -` reads robots.txt from standard input. Local files already worked; a missing file now gives a clear error.
- `analyzeRobots(text)` in the API: the same structured result from robots.txt text.

## 1.1.0

- **Traffic sent back:** counts visitors arriving from ChatGPT, Perplexity, Claude, Gemini, Copilot, Meta AI, Le Chat, DeepSeek, Grok and You.com (by referrer or `utm_source`), and compares them with each company's AI crawling: crawls per visit, best return, and companies that crawl without sending anyone.
- `--compare <days>`: the latest period vs the one before, per crawler and per AI product, with big changes called out.
- `--format csv`: one row per crawler for spreadsheets.
- Reads the referrer field from combined logs and JSON (Cloudflare `ClientRequestReferer`, `referer`, `http_referer`…), and says when logs don't have one.
- Simpler README with common tasks, where to find logs, and an FAQ.

## 1.0.0

- First release.
- Reads Nginx/Apache combined and common logs and JSON lines (Cloudflare, Vercel, generic), including `.gz` files and stdin, streaming.
- 28 AI crawlers classified by purpose: training, AI search, user fetch, other.
- `--verify`: checks claimed bots against official IP ranges (OpenAI, Perplexity) and reverse DNS (Google, Apple) to flag fake bots. Range lists are cached for a day.
- `--robots`: per-bot robots.txt policy and requests to disallowed paths.
- `botlens robots check` and `botlens robots --block <purposes>` for AI crawler policies, including Google-Extended and Applebot-Extended.
- Findings: fake bots, blocked AI search bots, inconsistent training policies, rule-breaking bots, high error rates, bandwidth hotspots.
- Terminal, Markdown and JSON output.
