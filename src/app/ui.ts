// The dashboard page. Plain HTML, CSS and JavaScript with SVG charts, served by server.ts:
// no framework and no build step, so botlens keeps zero dependencies.
// The script avoids template literals, because this file is itself one big template string.

export const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="10" y1="8" x2="54" y2="54" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#22D3EE"/><stop offset="1" stop-color="#A3E635"/></linearGradient></defs><rect width="64" height="64" rx="16" fill="#0B1020"/><path d="M27 12.5V8" stroke="url(#g)" stroke-width="4" stroke-linecap="round"/><circle cx="27" cy="7" r="3" fill="url(#g)"/><circle cx="27" cy="28" r="14.5" fill="none" stroke="url(#g)" stroke-width="6"/><circle cx="22" cy="28" r="2.8" fill="#F8FAFC"/><circle cx="32" cy="28" r="2.8" fill="#F8FAFC"/><path d="M38 39l12 12" stroke="url(#g)" stroke-width="7" stroke-linecap="round"/></svg>`;

export const MANIFEST = JSON.stringify({
  name: "BotLens",
  short_name: "BotLens",
  description: "See which AI bots crawl your sites, and which ones send visitors back.",
  start_url: "/",
  display: "standalone",
  background_color: "#0B1020",
  theme_color: "#0B1020",
  icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
});

/** Colours and type shared with the login page. */
export const THEME_CSS = String.raw`
:root{--bg:#f6f6f8;--panel:#fff;--fg:#18181b;--mute:#71717a;--faint:#a1a1aa;--line:#e7e7ea;--soft:#f4f4f6;--c:#5b5bd6;--c2:#7c7cf0;--cs:rgba(91,91,214,.10);--v:#0d9488;--vs:rgba(13,148,136,.12);--warn:#d97706;--ws:rgba(217,119,6,.10);--bad:#dc2626;--bs:rgba(220,38,38,.10);--good:#16a34a;--shadow:0 1px 2px rgba(16,16,24,.04),0 1px 3px rgba(16,16,24,.06)}
@media (prefers-color-scheme:dark){:root{--bg:#09090b;--panel:#121215;--fg:#f4f4f5;--mute:#a1a1aa;--faint:#71717a;--line:#26262b;--soft:#1b1b20;--c:#8b8bf5;--c2:#a5a5ff;--cs:rgba(139,139,245,.14);--v:#2dd4bf;--vs:rgba(45,212,191,.14);--warn:#fbbf24;--ws:rgba(251,191,36,.12);--bad:#f87171;--bs:rgba(248,113,113,.12);--good:#4ade80;--shadow:0 1px 2px rgba(0,0,0,.4)}}
*{box-sizing:border-box}html,body{margin:0}
body{background:var(--bg);color:var(--fg);font:14px/1.5 Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
button,input{font:inherit;color:inherit}
`;

const CSS = String.raw`
body{display:grid;grid-template-columns:256px minmax(0,1fr);min-height:100vh}
.i{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
aside{background:var(--panel);border-right:1px solid var(--line);display:flex;flex-direction:column;height:100vh;position:sticky;top:0}
.brand{display:flex;align-items:center;gap:10px;padding:18px 18px 14px;font-weight:700;font-size:17px;letter-spacing:-.02em}.brand img{width:28px;height:28px}
nav{flex:1;overflow:auto;padding:4px 10px}
.nav-label{display:flex;justify-content:space-between;font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--faint);padding:14px 10px 6px}
nav button{display:flex;align-items:center;gap:10px;width:100%;text-align:left;background:none;border:0;padding:7px 10px;border-radius:8px;cursor:pointer;color:var(--mute);font-weight:500;transition:background .12s,color .12s}
nav button:hover{background:var(--soft);color:var(--fg)}nav button.on{background:var(--cs);color:var(--c)}
nav button .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pill{font-size:11px;font-weight:600;padding:1px 7px;border-radius:99px;background:var(--soft);color:var(--mute);font-variant-numeric:tabular-nums}nav button.on .pill{background:var(--panel);color:var(--c)}
nav button.add{color:var(--faint);border:1px dashed var(--line);margin-top:8px;justify-content:center}nav button.add:hover{color:var(--c);border-color:var(--c);background:var(--cs)}
.av{--h:250;width:22px;height:22px;border-radius:6px;display:grid;place-items:center;font-size:11px;font-weight:700;flex:none;background:hsl(var(--h) 75% 93%);color:hsl(var(--h) 55% 38%)}
.av.lg{width:40px;height:40px;border-radius:10px;font-size:17px}
@media (prefers-color-scheme:dark){.av{background:hsl(var(--h) 35% 20%);color:hsl(var(--h) 80% 78%)}}
.side-foot{padding:14px 18px;border-top:1px solid var(--line);color:var(--faint);font-size:12px;display:grid;gap:10px}.side-foot .row{display:flex;gap:8px;align-items:flex-start}.side-foot .i{width:14px;height:14px;margin-top:2px}
.side-foot form .btn{width:100%;justify-content:center}
main{min-width:0}
.top{position:sticky;top:0;z-index:5;display:flex;align-items:center;gap:16px;flex-wrap:wrap;padding:18px 32px;background:color-mix(in srgb,var(--bg) 82%,transparent);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border-bottom:1px solid var(--line)}
.top-title{display:flex;align-items:center;gap:12px;flex:1;min-width:240px}.top h1{font-size:20px;line-height:1.25;margin:0;letter-spacing:-.02em}.top p{margin:2px 0 0;color:var(--mute);font-size:13px;word-break:break-all}
.top-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.content{padding:24px 32px 56px;max-width:1240px;display:grid;gap:20px}
.btn{display:inline-flex;align-items:center;gap:7px;background:var(--panel);border:1px solid var(--line);padding:7px 12px;border-radius:8px;cursor:pointer;font-weight:500;text-decoration:none;color:var(--fg);box-shadow:var(--shadow);transition:border-color .12s,background .12s,color .12s;white-space:nowrap}
.btn:hover{border-color:var(--c);color:var(--c)}.btn.primary{background:var(--c);border-color:var(--c);color:#fff}.btn.primary:hover{background:var(--c2);border-color:var(--c2);color:#fff}
.btn.icon{padding:7px 9px}.btn.danger:hover{border-color:var(--bad);color:var(--bad);background:var(--bs)}.btn.busy .i{animation:spin 1s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.seg{display:inline-flex;padding:3px;gap:2px;background:var(--soft);border:1px solid var(--line);border-radius:9px}.seg button{background:none;border:0;padding:4px 10px;border-radius:6px;cursor:pointer;color:var(--mute);font-weight:500;font-size:13px}
.seg button:hover{color:var(--fg)}.seg button.on{background:var(--panel);color:var(--fg);box-shadow:var(--shadow)}
.live{display:inline-flex;align-items:center;gap:7px;color:var(--mute);font-size:12px;font-weight:500;padding:5px 10px;border-radius:99px;background:var(--panel);border:1px solid var(--line)}
.live i{width:7px;height:7px;border-radius:50%;background:var(--good);box-shadow:0 0 0 0 var(--good);animation:pulse 2s infinite}.live.off i{background:var(--faint);animation:none}
@keyframes pulse{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--good) 55%,transparent)}70%{box-shadow:0 0 0 6px transparent}100%{box-shadow:0 0 0 0 transparent}}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px}
.card,.kpi{background:var(--panel);border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow)}
.kpi{padding:16px 18px;min-height:126px;display:grid;align-content:space-between;gap:10px}.kpi-row{display:flex;align-items:flex-end;justify-content:space-between;gap:10px}.kpi-row>div{min-width:0}
.kpi-top{display:flex;align-items:center;gap:8px;color:var(--mute);font-size:13px;font-weight:500}
.chip{width:28px;height:28px;border-radius:8px;display:grid;place-items:center;background:var(--cs);color:var(--c)}.chip.v{background:var(--vs);color:var(--v)}.chip.w{background:var(--ws);color:var(--warn)}
.kpi-val{font-size:28px;font-weight:650;letter-spacing:-.03em;font-variant-numeric:tabular-nums;line-height:1.15}
.kpi-sub{color:var(--mute);font-size:12px;margin-top:2px}
.kpi-spark{width:96px;height:36px;flex:none}.kpi-spark svg{width:100%;height:100%;display:block}
.card{padding:20px}.card-h{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:14px}
.card h2{font-size:15px;margin:0;letter-spacing:-.01em}.card-h p{margin:2px 0 0;color:var(--mute);font-size:13px}
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(380px,1fr));gap:20px}
.legend{display:flex;gap:14px;color:var(--mute);font-size:12px;align-items:center}.sw{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px}.sw.c{background:var(--c)}.sw.v{background:var(--v)}
.chart{position:relative}.chart svg{width:100%;height:auto;display:block;overflow:visible}
.chart text{fill:var(--faint);font-size:11px;font-family:inherit}.chart text.vt{fill:var(--v)}
.grid{stroke:var(--line);stroke-dasharray:3 4}.base{stroke:var(--line)}
rect.c{fill:url(#gc);pointer-events:none}.vline{fill:none;stroke:var(--v);stroke-width:2.2;stroke-linejoin:round;pointer-events:none}.varea{fill:var(--v);opacity:.08;pointer-events:none}
.hit{fill:transparent}.hit:hover{fill:var(--cs)}
.tip{position:absolute;pointer-events:none;opacity:0;transition:opacity .1s;background:var(--panel);border:1px solid var(--line);box-shadow:0 8px 24px rgba(0,0,0,.14);border-radius:10px;padding:9px 12px;font-size:12px;min-width:150px;z-index:3}
.tip b{display:block;margin-bottom:4px;font-size:12px}.tip div{display:flex;align-items:center;color:var(--mute)}.tip div span:last-child{margin-left:auto;color:var(--fg);font-weight:600;padding-left:14px;font-variant-numeric:tabular-nums}
.scroll{overflow-x:auto;margin:0 -20px -20px}table{width:100%;border-collapse:collapse}
th,td{padding:11px 20px;border-top:1px solid var(--line);text-align:left;white-space:nowrap}
th{color:var(--faint);font-weight:600;font-size:11px;letter-spacing:.05em;text-transform:uppercase;background:var(--soft);border-top:1px solid var(--line)}
tbody tr{transition:background .1s}tbody tr:hover{background:var(--soft)}.r{text-align:right;font-variant-numeric:tabular-nums}
.who b{display:block;font-weight:600}.who small{color:var(--mute);font-size:12px}
.meter{display:flex;align-items:center;gap:10px;justify-content:flex-end}.meter i{width:90px;height:6px;border-radius:99px;background:var(--soft);overflow:hidden;flex:none}.meter i b{display:block;height:100%;background:var(--c);border-radius:99px}
.badge{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:500;padding:2px 9px;border-radius:99px;background:var(--soft);color:var(--mute)}.badge::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
.p-training{background:rgba(245,158,11,.12);color:#b45309}.p-search{background:rgba(16,185,129,.12);color:#047857}.p-user{background:rgba(59,130,246,.12);color:#1d4ed8}.p-other{background:var(--soft);color:var(--mute)}
@media (prefers-color-scheme:dark){.p-training{color:#fbbf24}.p-search{color:#34d399}.p-user{color:#60a5fa}}
.good{color:var(--good)}.warnc{color:var(--warn)}.badc{color:var(--bad)}
.stack{display:flex;height:10px;border-radius:99px;overflow:hidden;gap:2px;margin:4px 0 10px}.stack span{display:block;height:100%}
.st-training{background:#f59e0b}.st-search{background:#10b981}.st-user{background:#3b82f6}.st-other{background:var(--faint)}
.stack-legend{display:flex;gap:16px;flex-wrap:wrap;color:var(--mute);font-size:12px;margin-bottom:16px}.stack-legend b{color:var(--fg);font-weight:600;margin-left:4px}
.findings{display:grid;gap:10px;margin:0;padding:0;list-style:none}.findings li{display:flex;gap:12px;padding:12px 14px;border-radius:10px;background:var(--soft);align-items:flex-start}
.findings li .i{margin-top:2px;color:var(--c)}.findings li.warning{background:var(--ws)}.findings li.warning .i{color:var(--warn)}
.pgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:16px}
.pcard{display:grid;gap:14px;padding:18px;text-decoration:none;color:inherit;transition:border-color .15s,transform .15s,box-shadow .15s}
.pcard:hover{border-color:var(--c);transform:translateY(-2px);box-shadow:0 10px 30px rgba(16,16,24,.08)}
.pcard-h{display:flex;gap:12px;align-items:center;min-width:0}.pcard-h div{min-width:0}.pcard-h b{display:block;font-size:15px}.pcard-h small{display:block;color:var(--mute);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pcard-main{display:flex;justify-content:space-between;align-items:flex-end;gap:12px}.pcard-val{font-size:26px;font-weight:650;letter-spacing:-.03em;font-variant-numeric:tabular-nums;line-height:1.1}
.pcard-main small{color:var(--mute);font-size:12px}.pcard-main svg{width:130px;height:44px}
.pstats{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:0;padding:12px 0 0;border-top:1px solid var(--line)}.pstats dt{color:var(--faint);font-size:11px}.pstats dd{margin:0;font-weight:600;font-variant-numeric:tabular-nums;font-size:13px}
.pcard-f{display:flex;justify-content:space-between;color:var(--mute);font-size:12px}
.sk{border-radius:14px;background:linear-gradient(90deg,var(--soft),var(--line),var(--soft));background-size:200% 100%;animation:sh 1.2s infinite}
@keyframes sh{to{background-position:-200% 0}}
.hero{text-align:center;padding:36px 20px 8px}.hero img{width:56px;height:56px}.hero h2{font-size:24px;margin:14px 0 6px;letter-spacing:-.02em}.hero p{color:var(--mute);max-width:560px;margin:0 auto}
form.add{display:grid;gap:14px}form.add label{font-size:13px;font-weight:600}form.add label small{display:block;font-weight:400;color:var(--mute)}
input{width:100%;padding:9px 12px;border:1px solid var(--line);border-radius:9px;background:var(--panel);transition:border-color .12s,box-shadow .12s}input:focus{outline:0;border-color:var(--c);box-shadow:0 0 0 3px var(--cs)}
.ex{display:flex;justify-content:space-between;gap:12px;align-items:center;width:100%;text-align:left;background:none;border:1px solid var(--line);border-radius:9px;padding:9px 12px;cursor:pointer;margin-bottom:8px}.ex:hover{border-color:var(--c);background:var(--cs)}.ex b{font-weight:600;font-size:13px}
code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;background:var(--soft);border:1px solid var(--line);border-radius:6px;padding:1px 6px}
.note{display:flex;gap:10px;align-items:flex-start;margin-top:14px;padding:10px 12px;border-radius:9px;background:var(--vs);color:var(--fg);font-size:13px}.note .i{color:var(--v);margin-top:2px}
code.block{display:block;margin-top:6px;padding:9px 12px;overflow-x:auto;white-space:nowrap}
.err{color:var(--bad);margin:0}.muted{color:var(--mute)}
#alerts{position:fixed;right:20px;bottom:20px;display:grid;gap:10px;width:min(400px,calc(100vw - 40px));z-index:20}
.toast{display:flex;gap:12px;align-items:flex-start;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px 14px;box-shadow:0 12px 32px rgba(0,0,0,.16);animation:in .25s ease-out}
.toast .chip{flex:none}.toast p{margin:0;flex:1;font-size:13px}.toast button{background:none;border:0;color:var(--faint);cursor:pointer;padding:0 2px;font-size:18px;line-height:1}.toast button:hover{color:var(--fg)}
@keyframes in{from{opacity:0;transform:translateY(8px)}}
@media (max-width:860px){body{display:block}aside{height:auto;position:static;border-right:0;border-bottom:1px solid var(--line)}nav{display:flex;gap:4px;overflow-x:auto;padding:0 10px 10px}.nav-label,.side-foot{display:none}nav button{width:auto;white-space:nowrap}nav button.add{margin-top:0}
.top{position:static;padding:16px}.content{padding:16px}.grid2{grid-template-columns:1fr}.pstats{grid-template-columns:repeat(2,1fr)}}
`;

const SCRIPT = String.raw`
var state = { view: "overview", period: "30d", projects: [], live: false, at: 0, chart: null };
var $ = function (id) { return document.getElementById(id); };
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function num(n) { return Number(n || 0).toLocaleString("en-US"); }
function short(n) { n = Number(n || 0); if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + "M"; if (n >= 1e4) return Math.round(n / 1e3) + "k"; if (n >= 1e3) return (n / 1e3).toFixed(1) + "k"; return String(Math.round(n)); }
function pct(a, b) { return b ? (a / b * 100).toFixed(1) + "%" : "0%"; }
function bytes(b) { if (b < 1024) return b + " B"; var u = ["KB", "MB", "GB", "TB"], v = b / 1024, i = 0; while (v >= 1024 && i < 3) { v /= 1024; i++; } return (v >= 100 ? v.toFixed(0) : v.toFixed(1)) + " " + u[i]; }
function usd(x) { if (x > 0 && x < 0.01) return "<$0.01"; return x >= 100 ? "$" + Math.round(x).toLocaleString("en-US") : "$" + x.toFixed(2); }
function ago(ms) { if (!ms) return "never"; var m = Math.round((Date.now() - ms) / 60000); if (m < 1) return "just now"; if (m < 60) return m + " min ago"; var h = Math.round(m / 60); return h < 48 ? h + " h ago" : Math.round(h / 24) + " days ago"; }
var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function fmtDay(d) { return MONTHS[Number(d.slice(5, 7)) - 1] + " " + Number(d.slice(8, 10)); }
function api(path, opts) {
  return fetch(path, opts).then(function (r) { if (r.status === 401) { location.href = "/login"; throw new Error("Sign in first."); } return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || r.statusText); return j; }); });
}
function costText(c) { return c.monthly != null ? usd(c.monthly) + "/mo" : usd(c.total); }
function perVisit(v, crawled) { if (v == null) return crawled ? '<span class="badc">no visits</span>' : "–"; var n = Math.max(1, Math.round(v)); return '<span class="' + (n <= 10 ? "good" : n <= 100 ? "warnc" : "badc") + '">' + num(n) + "</span>"; }

var ICONS = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 8V4"/><circle cx="12" cy="3" r="1"/><path d="M9 13v1M15 13v1"/>',
  wave: '<polyline points="3 12 7 12 10 4 14 20 17 12 21 12"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6v2M12 16v2"/>',
  enter: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="M10 17l5-5-5-5M15 12H3"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  down: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5M12 15V3"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  warn: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>'
};
function ic(name) { return '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[name] + "</svg>"; }
function avatar(name, big) {
  var h = 0; for (var i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return '<span class="av' + (big ? " lg" : "") + '" style="--h:' + h + '">' + esc(name.charAt(0).toUpperCase()) + "</span>";
}
var PURPOSES = { training: "Training", search: "AI search", user: "User fetch", other: "Other AI" };
function badge(p) { return '<span class="badge p-' + esc(p) + '">' + esc(PURPOSES[p] || p) + "</span>"; }
function meter(value, max, label) { return '<div class="meter"><span>' + label + '</span><i><b style="width:' + (max ? Math.max(2, value / max * 100) : 0).toFixed(1) + '%"></b></i></div>'; }

function table(head, rows, right) {
  var h = head.map(function (x, i) { return "<th" + (right.indexOf(i) >= 0 ? ' class="r"' : "") + ">" + esc(x) + "</th>"; }).join("");
  var b = rows.map(function (r) {
    return "<tr>" + r.map(function (c, i) { return "<td" + (right.indexOf(i) >= 0 ? ' class="r"' : "") + ">" + (c && c.html != null ? c.html : esc(c)) + "</td>"; }).join("") + "</tr>";
  }).join("");
  return '<div class="scroll"><table><thead><tr>' + h + "</tr></thead><tbody>" + b + "</tbody></table></div>";
}

function niceMax(v) {
  var t = v / 4; if (t <= 1) return 4;
  var p = Math.pow(10, Math.floor(Math.log10(t))), steps = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  for (var i = 0; i < steps.length; i++) { var s = steps[i] * p; if (s >= t && s === Math.round(s)) return s * 4; }
  return 40 * p;
}

function chart(data) {
  if (!data || data.length < 2) return '<p class="muted">The chart appears once there are two or more days of data.</p>';
  var W = 920, H = 270, L = 46, R = 46, T = 12, B = 30, iw = W - L - R, ih = H - T - B;
  var maxC = 0, maxV = 0;
  data.forEach(function (d) { if (d.crawls > maxC) maxC = d.crawls; if (d.visits > maxV) maxV = d.visits; });
  var hasV = maxV > 0; maxC = niceMax(maxC); maxV = niceMax(maxV);
  var step = iw / data.length, bw = Math.max(2, Math.min(28, step * 0.64)), out = "";
  out += '<defs><linearGradient id="gc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--c2)"/><stop offset="1" stop-color="var(--c)"/></linearGradient></defs>';
  for (var k = 0; k <= 4; k++) {
    var y = T + ih - k / 4 * ih;
    out += '<line class="' + (k ? "grid" : "base") + '" x1="' + L + '" x2="' + (W - R) + '" y1="' + y + '" y2="' + y + '"/>';
    out += '<text x="' + (L - 10) + '" y="' + (y + 4) + '" text-anchor="end">' + short(maxC * k / 4) + "</text>";
    if (hasV) out += '<text class="vt" x="' + (W - R + 10) + '" y="' + (y + 4) + '">' + short(maxV * k / 4) + "</text>";
  }
  data.forEach(function (d, i) { out += '<rect class="hit" data-i="' + i + '" x="' + (L + i * step).toFixed(1) + '" y="' + T + '" width="' + step.toFixed(1) + '" height="' + ih + '" rx="4"/>'; });
  data.forEach(function (d, i) {
    var h = d.crawls / maxC * ih, x = L + i * step + (step - bw) / 2;
    if (h > 0) out += '<rect class="c" x="' + x.toFixed(1) + '" y="' + (T + ih - h).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="' + Math.min(4, bw / 3).toFixed(1) + '"/>';
  });
  if (hasV) {
    var pts = data.map(function (d, i) { return (L + i * step + step / 2).toFixed(1) + "," + (T + ih - d.visits / maxV * ih).toFixed(1); });
    out += '<polygon class="varea" points="' + (L + step / 2).toFixed(1) + "," + (T + ih) + " " + pts.join(" ") + " " + (L + (data.length - 0.5) * step).toFixed(1) + "," + (T + ih) + '"/>';
    out += '<polyline class="vline" points="' + pts.join(" ") + '"/>';
  }
  var n = Math.min(7, data.length);
  for (var j = 0; j < n; j++) {
    var idx = Math.round(j * (data.length - 1) / (n - 1));
    out += '<text x="' + (L + idx * step + step / 2).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + fmtDay(data[idx].day) + "</text>";
  }
  state.chart = data;
  return '<div class="chart" id="chart"><svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="AI crawls and AI visits per day">' + out + '</svg><div class="tip" id="tip"></div></div>';
}

function spark(data, key, color) {
  if (!data || data.length < 2) return "";
  var max = 1; data.forEach(function (d) { if (d[key] > max) max = d[key]; });
  var pts = data.map(function (d, i) { return (i / (data.length - 1) * 128 + 1).toFixed(1) + "," + (42 - d[key] / max * 36).toFixed(1); });
  return '<svg viewBox="0 0 130 44" preserveAspectRatio="none"><polygon points="1,44 ' + pts.join(" ") + ' 129,44" fill="' + color + '" opacity=".12"/><polyline points="' + pts.join(" ") + '" fill="none" stroke="' + color + '" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>';
}

function kpi(icon, tone, label, value, sub, sp) {
  return '<div class="kpi"><div class="kpi-top"><span class="chip ' + tone + '">' + ic(icon) + "</span>" + label + '</div><div class="kpi-row"><div><div class="kpi-val">' + value + '</div><div class="kpi-sub">' + sub + "</div></div>" + (sp ? '<div class="kpi-spark">' + sp + "</div>" : "") + "</div></div>";
}

function periodPicker() {
  return '<div class="seg">' + ["7d", "30d", "90d", "all"].map(function (p) { return '<button data-period="' + p + '" class="' + (state.period === p ? "on" : "") + '">' + (p === "all" ? "All" : p) + "</button>"; }).join("") + "</div>";
}
function liveBadge() { return '<span class="live' + (state.live ? "" : " off") + '" title="New log lines are read automatically"><i></i>' + (state.live ? "Live" : "Offline") + (state.at ? " · " + ago(state.at) : "") + "</span>"; }
function top(title, sub, actions, av) { return '<header class="top"><div class="top-title">' + (av || "") + "<div><h1>" + title + "</h1>" + (sub ? "<p>" + sub + "</p>" : "") + '</div></div><div class="top-actions">' + actions + "</div></header>"; }
function periodText() { return state.period === "all" ? "all history" : "last " + state.period.replace("d", " days") + " of data"; }

function renderSide() {
  var items = '<div class="nav-label">Workspace</div><button data-view="overview" class="' + (state.view === "overview" ? "on" : "") + '">' + ic("grid") + '<span class="nm">All projects</span></button>';
  items += '<div class="nav-label">Projects<span>' + state.projects.length + "</span></div>";
  state.projects.forEach(function (p) {
    items += '<button data-view="p:' + esc(p.name) + '" class="' + (state.view === "p:" + p.name ? "on" : "") + '">' + avatar(p.name) + '<span class="nm">' + esc(p.name) + '</span><span class="pill">' + short(p.aiRequests) + "</span></button>";
  });
  items += '<button data-view="add" class="add' + (state.view === "add" ? " on" : "") + '">' + ic("plus") + "Add project</button>";
  $("nav").innerHTML = items;
}

function mergeDaily(projects) {
  var by = {};
  projects.forEach(function (p) { (p.daily || []).forEach(function (d) { var x = by[d.day] || (by[d.day] = { day: d.day, crawls: 0, visits: 0 }); x.crawls += d.crawls; x.visits += d.visits; }); });
  return Object.keys(by).sort().map(function (k) { return by[k]; });
}

function renderOverview() {
  if (!state.projects.length) return renderAdd(true);
  var tot = { ai: 0, bytes: 0, visits: 0, cost: 0, all: 0 };
  state.projects.forEach(function (p) { tot.ai += p.aiRequests; tot.all += p.requests; tot.bytes += p.aiBytes; tot.visits += p.visits; tot.cost += p.cost.monthly != null ? p.cost.monthly : p.cost.total; });
  var daily = mergeDaily(state.projects);
  var cards = state.projects.map(function (p) {
    return '<a class="card pcard" href="#p:' + esc(p.name) + '" data-go="p:' + esc(p.name) + '"><div class="pcard-h">' + avatar(p.name, true) + "<div><b>" + esc(p.name) + "</b><small>" + esc(p.sources.join(", ")) + "</small></div></div>" +
      '<div class="pcard-main"><div><div class="pcard-val">' + num(p.aiRequests) + "</div><small>AI crawler requests</small></div>" + spark(p.daily, "crawls", "var(--c)") + "</div>" +
      '<dl class="pstats"><div><dt>Bandwidth</dt><dd>' + bytes(p.aiBytes) + "</dd></div><div><dt>Cost</dt><dd>" + costText(p.cost) + "</dd></div><div><dt>AI visits</dt><dd>" + num(p.visits) + "</dd></div><div><dt>Crawls/visit</dt><dd>" + perVisit(p.crawlsPerVisit, p.aiRequests) + "</dd></div></dl>" +
      '<div class="pcard-f"><span>' + (p.topBot ? "Top: " + esc(p.topBot) : "No AI crawlers yet") + "</span><span>Read " + ago(p.lastIngest) + "</span></div></a>";
  }).join("");
  $("main").innerHTML = top("All projects", state.projects.length + " project(s) · " + periodText(), liveBadge() + periodPicker() + '<button class="btn primary" data-view="add">' + ic("plus") + "Add project</button>") +
    '<div class="content"><div class="kpis">' +
    kpi("bot", "", "AI crawler requests", num(tot.ai), pct(tot.ai, tot.all) + " of all requests", spark(daily, "crawls", "var(--c)")) +
    kpi("wave", "", "Bandwidth", bytes(tot.bytes), "used by AI crawlers") +
    kpi("coin", "w", "Estimated cost", usd(tot.cost), "bandwidth, per month") +
    kpi("enter", "v", "Visitors from AI", num(tot.visits), "sent by ChatGPT, Perplexity and others", spark(daily, "visits", "var(--v)")) +
    '</div><section class="card"><div class="card-h"><div><h2>Activity across all projects</h2><p>AI crawls and visits from AI products per day</p></div><div class="legend"><span><span class="sw c"></span>AI crawls</span><span><span class="sw v"></span>AI visits</span></div></div>' + chart(daily) + "</section>" +
    '<div class="pgrid">' + cards + "</div></div>";
}

function renderProject(name) {
  $("main").innerHTML = top(esc(name), "Loading…", "", avatar(name, true)) + '<div class="content"><div class="kpis"><div class="sk" style="height:126px"></div><div class="sk" style="height:126px"></div><div class="sk" style="height:126px"></div><div class="sk" style="height:126px"></div></div><div class="sk" style="height:320px"></div></div>';
  api("/api/projects/" + encodeURIComponent(name) + "/report?period=" + state.period).then(function (r) {
    if (state.view !== "p:" + name) return;
    var visits = r.referrals.reduce(function (n, x) { return n + x.visits; }, 0);
    var range = r.from ? fmtDay(new Date(r.from).toISOString().slice(0, 10)) + " – " + fmtDay(new Date(r.to).toISOString().slice(0, 10)) + ", " + new Date(r.to).getUTCFullYear() : "No data yet";
    var actions = liveBadge() + periodPicker() +
      '<button class="btn" data-act="ingest" title="Read new log lines now">' + ic("refresh") + "Refresh</button>" +
      '<a class="btn" href="/api/projects/' + encodeURIComponent(name) + "/report?format=html&period=" + state.period + '">' + ic("down") + "Report</a>" +
      '<button class="btn icon danger" data-act="remove" title="Remove project" aria-label="Remove project">' + ic("trash") + "</button>";
    var html = top(esc(name), esc(range) + " · " + r.sources.map(esc).join(", "), actions, avatar(name, true)) + '<div class="content">';
    if (!r.requests) {
      $("main").innerHTML = html + '<div class="card"><div class="hero">' + ic("info") + "<h2>No log lines yet</h2><p>BotLens reads new lines every minute. Check that the path above is right and that botlens can read it.</p></div></div></div>";
      return;
    }
    html += '<div class="kpis">' +
      kpi("bot", "", "AI crawler requests", num(r.ai.requests), pct(r.ai.requests, r.requests) + " of all requests", spark(r.daily, "crawls", "var(--c)")) +
      kpi("wave", "", "Bandwidth", bytes(r.ai.bytes), pct(r.ai.bytes, r.bytes) + " of all traffic") +
      kpi("coin", "w", "Estimated cost", costText(r.cost), "at " + usd(r.cost.perGb) + " per GB") +
      kpi("enter", "v", "Visitors from AI", num(visits), "sent by AI products", spark(r.daily, "visits", "var(--v)")) + "</div>";
    html += '<section class="card"><div class="card-h"><div><h2>Activity</h2><p>AI crawls and visits from AI products per day</p></div><div class="legend"><span><span class="sw c"></span>AI crawls</span><span><span class="sw v"></span>AI visits</span></div></div>' + chart(r.daily) + "</section>";
    if (r.bots.length) {
      var byP = {}, maxB = 0;
      r.bots.forEach(function (b) { byP[b.purpose] = (byP[b.purpose] || 0) + b.requests; if (b.requests > maxB) maxB = b.requests; });
      var order = ["training", "search", "user", "other"].filter(function (p) { return byP[p]; });
      var stack = '<div class="stack">' + order.map(function (p) { return '<span class="st-' + p + '" style="flex:' + byP[p] + '" title="' + PURPOSES[p] + ": " + num(byP[p]) + '"></span>'; }).join("") + '</div><div class="stack-legend">' +
        order.map(function (p) { return '<span><span class="sw st-' + p + '"></span>' + PURPOSES[p] + "<b>" + pct(byP[p], r.ai.requests) + "</b></span>"; }).join("") + "</div>";
      html += '<section class="card"><div class="card-h"><div><h2>Crawlers</h2><p>' + r.bots.length + " AI crawler(s), by what they crawl for</p></div></div>" + stack +
        table(["Crawler", "Purpose", "Requests", "Bandwidth", "Errors"], r.bots.map(function (b) {
          var errs = (b.clientErrors + b.serverErrors) / (b.requests || 1);
          return [{ html: '<div class="who"><b>' + esc(b.name) + "</b><small>" + esc(b.operator) + "</small></div>" }, { html: badge(b.purpose) }, { html: meter(b.requests, maxB, num(b.requests)) }, bytes(b.bytes), { html: '<span class="' + (errs > 0.05 ? "badc" : "") + '">' + pct(b.clientErrors + b.serverErrors, b.requests) + "</span>" }];
        }), [2, 3, 4]) + "</section>";
    }
    var two = "";
    if (r.operators.length && (r.hasReferrers || r.referrals.length)) {
      var maxO = 0; r.operators.forEach(function (o) { if (o.crawled > maxO) maxO = o.crawled; });
      two += '<section class="card"><div class="card-h"><div><h2>Traffic sent back</h2><p>Crawls per company, and the visitors its AI products sent you</p></div></div>' +
        table(["Company", "AI crawls", "Visitors", "Crawls/visit"], r.operators.map(function (o) { return [{ html: "<b>" + esc(o.operator) + "</b>" }, { html: meter(o.crawled, maxO, num(o.crawled)) }, num(o.visits), { html: o.crawled ? perVisit(o.crawlsPerVisit, o.crawled) : "–" }]; }), [1, 2, 3]) + "</section>";
    }
    if (r.sections.length && r.ai.requests) {
      var maxS = 0; r.sections.forEach(function (s) { if (s.bytes > maxS) maxS = s.bytes; });
      two += '<section class="card"><div class="card-h"><div><h2>Most-crawled sections</h2><p>Where AI crawlers spend your bandwidth</p></div></div>' +
        table(["Section", "Requests", "Bandwidth"], r.sections.map(function (s) { return [{ html: "<code>" + esc(s.section) + "</code>" }, num(s.requests), { html: meter(s.bytes, maxS, bytes(s.bytes)) }]; }), [1, 2]) + "</section>";
    }
    if (two) html += '<div class="grid2">' + two + "</div>";
    if (r.findings.length) html += '<section class="card"><div class="card-h"><div><h2>Findings</h2><p>What stands out, in plain words</p></div></div><ul class="findings">' + r.findings.map(function (f) { return '<li class="' + f.level + '">' + ic(f.level === "warning" ? "warn" : "info") + "<span>" + esc(f.message) + "</span></li>"; }).join("") + "</ul></section>";
    $("main").innerHTML = html + "</div>";
  }).catch(function (e) { $("main").innerHTML = '<div class="content"><p class="err">' + esc(e.message) + "</p></div>"; });
}

var EXAMPLES = [["Nginx", "/var/log/nginx/access.log"], ["Apache", "/var/log/apache2/access.log"], ["A folder of logs", "/var/log/nginx"], ["A server over SSH", "ssh://deploy@example.com/var/log/nginx/access.log"]];
function renderAdd(empty) {
  var form = '<section class="card"><div class="card-h"><div><h2>Project details</h2><p>Logs are read where BotLens runs, or on your servers over SSH with your own keys.</p></div></div>' +
    '<form class="add" id="add"><label for="f-name">Project name<small>Usually the site name</small></label><input id="f-name" placeholder="mysite" required pattern="[A-Za-z0-9][A-Za-z0-9._\-]*">' +
    '<label for="f-path">Log file or folder<small>On this computer, or ssh://user@host/path on a server</small></label><input id="f-path" placeholder="/var/log/nginx/access.log" required>' +
    '<div><button class="btn primary" type="submit">' + ic("plus") + 'Add and read logs</button></div><p class="err" id="f-err"></p></form></section>';
  var help = '<section class="card"><div class="card-h"><div><h2>Where are my logs?</h2><p>Click one to use it.</p></div></div>' +
    EXAMPLES.map(function (e) { return '<button type="button" class="ex" data-fill="' + esc(e[1]) + '"><b>' + esc(e[0]) + "</b><code>" + esc(e[1]) + "</code></button>"; }).join("") +
    '<div class="note">' + ic("lock") + "<span>Only daily totals are kept, never IP addresses or full URLs.</span></div>" +
    '<p class="muted" style="margin:12px 0 0;font-size:13px">From a terminal:</p><code class="block">botlens project add mysite /var/log/nginx/access.log</code></section>';
  $("main").innerHTML = (empty ? "" : top("Add a project", "Track a site's AI crawlers over time", "")) + '<div class="content">' +
    (empty ? '<div class="hero"><img src="/icon.svg" alt=""><h2>Welcome to BotLens</h2><p>Add a site to see which AI crawlers read it, what they cost you, and which AI products send visitors back.</p></div>' : "") +
    '<div class="grid2">' + form + help + "</div></div>";
  $("add").onsubmit = function (e) {
    e.preventDefault();
    var name = $("f-name").value.trim();
    $("f-err").textContent = "Reading logs…";
    api("/api/projects", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: name, path: $("f-path").value }) })
      .then(function () { state.view = "p:" + name; location.hash = state.view; return refresh(); })
      .catch(function (err) { $("f-err").textContent = err.message; });
  };
}

function render() {
  renderSide();
  if (state.view === "overview") renderOverview();
  else if (state.view === "add") renderAdd(false);
  else renderProject(state.view.slice(2));
}
function refresh() {
  return api("/api/projects?period=" + state.period).then(function (list) {
    state.projects = list;
    if (state.view.indexOf("p:") === 0 && !list.some(function (p) { return "p:" + p.name === state.view; })) state.view = "overview";
    render();
  });
}
function toast(text) {
  var box = document.createElement("div");
  box.className = "toast";
  box.innerHTML = '<span class="chip">' + ic("bell") + '</span><p></p><button aria-label="Close">×</button>';
  box.querySelector("p").textContent = text;
  box.querySelector("button").onclick = function () { box.remove(); };
  $("alerts").appendChild(box);
}

document.addEventListener("click", function (e) {
  var t = e.target.closest("[data-view],[data-period],[data-act],[data-go],[data-fill]");
  if (!t) return;
  if (t.dataset.view) { state.view = t.dataset.view; location.hash = t.dataset.view; render(); }
  else if (t.dataset.go) { e.preventDefault(); state.view = t.dataset.go; location.hash = t.dataset.go; render(); window.scrollTo(0, 0); }
  else if (t.dataset.fill) { $("f-path").value = t.dataset.fill; $("f-path").focus(); }
  else if (t.dataset.period) { state.period = t.dataset.period; refresh(); }
  else if (t.dataset.act === "ingest") { t.classList.add("busy"); api("/api/projects/" + encodeURIComponent(state.view.slice(2)) + "/ingest", { method: "POST" }).then(refresh); }
  else if (t.dataset.act === "remove") {
    var name = state.view.slice(2);
    if (confirm('Remove "' + name + '" and its history? The log files are not touched.')) api("/api/projects/" + encodeURIComponent(name), { method: "DELETE" }).then(function () { state.view = "overview"; location.hash = ""; return refresh(); });
  }
});

document.addEventListener("mousemove", function (e) {
  var tip = $("tip");
  if (!tip || !state.chart) return;
  var h = e.target.closest ? e.target.closest(".hit") : null;
  if (!h) { tip.style.opacity = 0; return; }
  var d = state.chart[Number(h.dataset.i)], box = $("chart").getBoundingClientRect();
  tip.innerHTML = "<b>" + fmtDay(d.day) + '</b><div><span><span class="sw c"></span>AI crawls</span><span>' + num(d.crawls) + '</span></div><div><span><span class="sw v"></span>AI visits</span><span>' + num(d.visits) + "</span></div>";
  var x = e.clientX - box.left + 14, y = e.clientY - box.top - 20;
  if (x + 170 > box.width) x = e.clientX - box.left - 170;
  tip.style.left = x + "px"; tip.style.top = Math.max(0, y) + "px"; tip.style.opacity = 1;
});

if (location.hash.length > 1) state.view = decodeURIComponent(location.hash.slice(1));
var events = new EventSource("/api/events");
events.onopen = function () { state.live = true; document.querySelectorAll(".live").forEach(function (el) { el.outerHTML = liveBadge(); }); };
events.onerror = function () { state.live = false; document.querySelectorAll(".live").forEach(function (el) { el.outerHTML = liveBadge(); }); };
events.onmessage = function (e) {
  var msg = JSON.parse(e.data);
  if (msg.type !== "ingest") return;
  state.at = msg.at;
  (msg.alerts || []).forEach(toast);
  // Redraw only when new lines arrived, so reading the page isn't interrupted for nothing.
  if (msg.changed.length) refresh(); else document.querySelectorAll(".live").forEach(function (el) { el.outerHTML = liveBadge(); });
};
refresh().catch(function (e) { $("main").innerHTML = '<div class="content"><p class="err">' + esc(e.message) + "</p></div>"; });
setInterval(function () { document.querySelectorAll(".live").forEach(function (el) { el.outerHTML = liveBadge(); }); }, 30000);
`;

export const APP_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>BotLens</title>
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<meta name="theme-color" content="#0B1020">
<style>${THEME_CSS.trim()}${CSS.trim()}</style>
</head>
<body>
<aside><div class="brand"><img src="/icon.svg" alt="">BotLens</div><nav id="nav"></nav><div class="side-foot"><!--signout--><div class="row"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg><span>Logs are read where BotLens runs. Nothing is uploaded.</span></div></div></aside>
<main id="main"><p class="muted" style="padding:32px">Loading…</p></main>
<div id="alerts" role="status"></div>
<script>${SCRIPT.trim()}</script>
</body>
</html>`;
