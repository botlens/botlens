import type { Report } from "../core/analyze.js";
import { botTable, costLine, crawlsPerVisitCell, formatBytes, formatUsd, num, pct, sectionTable, showReturn, showSections, summary, type Table } from "./shared.js";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function table(t: Table, bar?: { column: number; values: number[] }): string {
  const max = bar ? Math.max(1, ...bar.values) : 1;
  const head = t.head.map((h, i) => `<th${t.right.has(i) ? ' class="r"' : ""}>${esc(h)}</th>`).join("");
  const rows = t.rows
    .map((r, ri) => {
      const cells = r.map((c, i) => {
        const cls = t.right.has(i) ? ' class="r"' : "";
        if (bar && i === bar.column) {
          const w = ((bar.values[ri] ?? 0) / max) * 100;
          return `<td${cls}><span class="bar" style="--w:${w.toFixed(1)}%"></span>${esc(c)}</td>`;
        }
        return `<td${cls}>${esc(c)}</td>`;
      });
      return `<tr>${cells.join("")}</tr>`;
    })
    .join("\n");
  return `<div class="scroll"><table><thead><tr>${head}</tr></thead><tbody>\n${rows}\n</tbody></table></div>`;
}

/** Bars for AI crawls per day, with a line for visits from AI products. */
function dailyChart(report: Report): string {
  const data = report.daily;
  if (data.length < 2) return "";
  const W = 720;
  const H = 180;
  const pad = { l: 44, r: 44, t: 10, b: 24 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const maxC = Math.max(1, ...data.map((d) => d.crawls));
  const maxV = Math.max(1, ...data.map((d) => d.visits));
  const hasVisits = data.some((d) => d.visits > 0);
  const step = iw / data.length;
  const bw = Math.max(1, step * 0.7);
  const bars = data
    .map((d, i) => {
      const h = (d.crawls / maxC) * ih;
      const x = pad.l + i * step + (step - bw) / 2;
      return `<rect x="${x.toFixed(1)}" y="${(pad.t + ih - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" class="c"><title>${d.day}: ${num(d.crawls)} AI crawls, ${num(d.visits)} visits</title></rect>`;
    })
    .join("");
  const line = hasVisits
    ? `<polyline class="v" points="${data.map((d, i) => `${(pad.l + i * step + step / 2).toFixed(1)},${(pad.t + ih - (d.visits / maxV) * ih).toFixed(1)}`).join(" ")}"/>`
    : "";
  const labels = [0, Math.floor((data.length - 1) / 2), data.length - 1]
    .filter((v, i, a) => a.indexOf(v) === i)
    .map((i) => `<text x="${(pad.l + i * step + step / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle">${data[i]!.day}</text>`)
    .join("");
  const axes = `<text x="${pad.l - 6}" y="${pad.t + 10}" text-anchor="end">${num(maxC)}</text><text x="${pad.l - 6}" y="${pad.t + ih}" text-anchor="end">0</text>${
    hasVisits ? `<text x="${W - pad.r + 6}" y="${pad.t + 10}" class="vt">${num(maxV)}</text>` : ""
  }`;
  const legend = `<p class="legend"><span class="sw c"></span>AI crawls per day${hasVisits ? ' <span class="sw v"></span>Visits from AI products (right axis)' : ""}</p>`;
  return `<section><h2>Over time</h2><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="AI crawls per day">${bars}${line}${labels}${axes}</svg>${legend}</section>`;
}

const CSS = `
:root{--bg:#fff;--fg:#1a1a1a;--mute:#666;--line:#e5e5e5;--card:#f7f7f8;--c:#5b5bd6;--v:#12a594;--warn:#b45309}
@media (prefers-color-scheme:dark){:root{--bg:#111113;--fg:#ededed;--mute:#9a9a9a;--line:#2a2a2e;--card:#18181b;--c:#8b8bf5;--v:#3dd6bf;--warn:#f59e0b}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:960px;margin:0 auto;padding:32px 20px 48px}h1{font-size:24px;margin:0}h2{font-size:17px;margin:32px 0 10px}
.sub{color:var(--mute);margin:4px 0 20px}.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}
.tile{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px 16px}.tile b{display:block;font-size:22px}.tile span{color:var(--mute);font-size:13px}
.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:14px}th,td{padding:7px 10px;border-bottom:1px solid var(--line);text-align:left;white-space:nowrap}
th{color:var(--mute);font-weight:600;font-size:13px}.r{text-align:right;font-variant-numeric:tabular-nums}
td{position:relative}.bar{position:absolute;inset:4px auto 4px 0;width:var(--w);background:var(--c);opacity:.15;border-radius:3px}
svg{width:100%;height:auto}svg text{fill:var(--mute);font-size:11px}rect.c{fill:var(--c)}polyline.v{fill:none;stroke:var(--v);stroke-width:2}svg text.vt{fill:var(--v)}
.legend{color:var(--mute);font-size:13px;margin:4px 0}.sw{display:inline-block;width:10px;height:10px;border-radius:2px;margin:0 4px 0 10px;vertical-align:-1px}.sw.c{background:var(--c)}.sw.v{background:var(--v)}
ul.findings{padding-left:0;list-style:none}ul.findings li{padding:8px 12px;border-left:3px solid var(--line);margin:6px 0;background:var(--card);border-radius:0 6px 6px 0}
ul.findings li.warning{border-left-color:var(--warn)}footer{color:var(--mute);font-size:13px;margin-top:40px}a{color:var(--c)}
`;

export function html(report: Report, version = "dev"): string {
  const visits = report.referrals.reduce((n, r) => n + r.visits, 0);
  const tiles = [
    [num(report.ai.requests), `AI crawler requests (${pct(report.ai.requests, report.requests)} of all)`],
    [formatBytes(report.ai.bytes), `bandwidth used by AI crawlers (${pct(report.ai.bytes, report.bytes)})`],
    report.cost.monthly !== undefined
      ? [`${formatUsd(report.cost.monthly)}/mo`, `estimated cost at ${formatUsd(report.cost.perGb)}/GB`]
      : [formatUsd(report.cost.total), `bandwidth cost in this log at ${formatUsd(report.cost.perGb)}/GB`],
    [num(visits), "visitors sent by AI products"],
  ];
  const out: string[] = [];
  // File names only: full paths can reveal folder or user names when the report is shared.
  const names = report.files.map((f) => (f === "-" ? "stdin" : (f.split(/[\\/]/).pop() ?? f)));
  out.push(`<h1>AI crawler report</h1><p class="sub">${esc(summary(report))}${names.length ? ` · ${esc(names.join(", "))}` : ""}</p>`);
  out.push(`<div class="tiles">${tiles.map(([b, s]) => `<div class="tile"><b>${esc(b!)}</b><span>${esc(s!)}</span></div>`).join("")}</div>`);
  out.push(dailyChart(report));
  if (report.bots.length) {
    out.push(`<section><h2>Crawlers</h2>${table(botTable(report), { column: 3, values: report.bots.map((b) => b.requests) })}</section>`);
  }
  if (showReturn(report)) {
    const t: Table = {
      head: ["Operator", "AI crawls", "Visitors sent", "Crawls per visit"],
      right: new Set([1, 2, 3]),
      rows: report.operators.map((o) => [o.operator, num(o.crawled), num(o.visits), crawlsPerVisitCell(o)]),
    };
    out.push(`<section><h2>Traffic sent back</h2>${table(t, { column: 1, values: report.operators.map((o) => o.crawled) })}</section>`);
  }
  if (showSections(report)) {
    out.push(`<section><h2>Most-crawled sections</h2>${table(sectionTable(report), { column: 2, values: report.sections.map((s) => s.bytes) })}</section>`);
  }
  if (report.findings.length) {
    out.push(`<section><h2>Findings</h2><ul class="findings">${report.findings.map((f) => `<li class="${f.level}">${f.level === "warning" ? "⚠ " : ""}${esc(f.message)}</li>`).join("")}</ul></section>`);
  }
  const cost = costLine(report);
  const note = cost ? ` Cost is an estimate (${esc(cost)}); change the price with --cost-per-gb.` : "";
  out.push(`<footer>Generated by <a href="https://github.com/botlens/botlens">botlens</a> ${esc(version)} on ${new Date().toISOString().slice(0, 10)}. Your logs were analyzed locally.${note}</footer>`);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>BotLens: AI crawler report</title>
<style>${CSS.trim()}</style>
</head>
<body><main>
${out.filter(Boolean).join("\n")}
</main></body>
</html>`;
}
