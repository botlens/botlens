import { section } from "./analyze.js";
import { classify, isOtherBot } from "./bots.js";
import { parseLine } from "./parse.js";
import { aiSource } from "./referrals.js";

export interface BotDay {
  requests: number;
  bytes: number;
  clientErrors: number;
  serverErrors: number;
}

/** Totals for one UTC day. Only counts: no IPs, no full paths. */
export interface DayBucket {
  requests: number;
  bytes: number;
  aiRequests: number;
  aiBytes: number;
  otherBotRequests: number;
  otherBotBytes: number;
  /** True when at least one line had a referrer field. */
  hasReferrers: boolean;
  bots: Map<string, BotDay>;
  /** AI product → visitors. */
  referrals: Map<string, number>;
  /** AI crawler traffic per top-level section. */
  sections: Map<string, { requests: number; bytes: number }>;
}

const newDay = (): DayBucket => ({
  requests: 0,
  bytes: 0,
  aiRequests: 0,
  aiBytes: 0,
  otherBotRequests: 0,
  otherBotBytes: 0,
  hasReferrers: false,
  bots: new Map(),
  referrals: new Map(),
  sections: new Map(),
});

/** Turns log lines into per-day totals, for keeping history. */
export class DailyAggregator {
  readonly days = new Map<string, DayBucket>();
  lines = 0;
  unparsed = 0;
  /** Lines without a timestamp; history needs a day, so they are skipped. */
  undated = 0;

  add(line: string): void {
    if (!line.trim()) return;
    this.lines++;
    const entry = parseLine(line);
    if (!entry) {
      this.unparsed++;
      return;
    }
    if (entry.time === undefined) {
      this.undated++;
      return;
    }
    const key = new Date(entry.time).toISOString().slice(0, 10);
    let d = this.days.get(key);
    if (!d) this.days.set(key, (d = newDay()));
    d.requests++;
    d.bytes += entry.bytes;
    if (entry.referrer !== undefined) d.hasReferrers = true;

    const bot = classify(entry.userAgent);
    if (!bot) {
      if (isOtherBot(entry.userAgent)) {
        d.otherBotRequests++;
        d.otherBotBytes += entry.bytes;
        return;
      }
      const source = aiSource(entry.referrer, entry.path);
      if (source) d.referrals.set(source.product, (d.referrals.get(source.product) ?? 0) + 1);
      return;
    }
    d.aiRequests++;
    d.aiBytes += entry.bytes;
    let b = d.bots.get(bot.name);
    if (!b) d.bots.set(bot.name, (b = { requests: 0, bytes: 0, clientErrors: 0, serverErrors: 0 }));
    b.requests++;
    b.bytes += entry.bytes;
    if (entry.status !== undefined && entry.status >= 400 && entry.status < 500) b.clientErrors++;
    if (entry.status !== undefined && entry.status >= 500) b.serverErrors++;
    const name = section(entry.path);
    const s = d.sections.get(name) ?? { requests: 0, bytes: 0 };
    s.requests++;
    s.bytes += entry.bytes;
    d.sections.set(name, s);
  }
}
