# Security

BotLens has no runtime dependencies and analyzes logs on your own machine. Nothing from your logs is sent anywhere.

It makes network requests only when you ask for them:

- `--verify` downloads the official IP range lists of AI operators and makes reverse DNS lookups. The lists are cached for a day in your temp folder.
- `--robots <URL>` and `botlens robots check <URL>` download that robots.txt.

## What BotLens does and does not promise

- It identifies crawlers by their User-Agent. A scraper that pretends to be a normal browser is counted as a visitor.
- `--verify` catches requests that claim to be a crawler whose operator publishes IP ranges or supports reverse DNS. Other crawlers are shown as "can't verify".
- The HTML report contains numbers, paths and bot names from your logs, but not IP addresses. Check it before sharing if your URLs contain private information.

## The dashboard (`botlens app`)

- By default it listens on `127.0.0.1` only and answers only requests addressed to `localhost` or `127.0.0.1`, which blocks DNS-rebinding attacks from web pages. Changes (add, remove, read) are refused when they come from another website.
- To listen on the network (`--host`, or the Docker image) it requires `BOTLENS_PASSWORD`. The password is kept as a salted scrypt hash; sessions are random tokens in an `HttpOnly`, `SameSite=Strict` cookie (marked `Secure` behind an HTTPS proxy that sends `X-Forwarded-Proto: https`). Five wrong passwords lock that address out for 15 minutes.
- It has no HTTPS of its own. On the internet, put it behind a reverse proxy with HTTPS, or reach it through an SSH tunnel.
- SSH projects use your system `ssh` with `BatchMode=yes` (keys only, never passwords) and run only read commands on the server (`ls`-style listing, `head`, `tail`, `gzip -dc`). User and host names are checked so they can't be passed to `ssh` as options.

## Reporting a vulnerability

Please report security problems privately through [GitHub's private vulnerability reporting](https://github.com/botlens/botlens/security/advisories/new), not in a public issue. You will get a reply within a few days.

## Supported versions

| Version | Supported |
| ------- | --------- |
| 1.x     | ✅        |
