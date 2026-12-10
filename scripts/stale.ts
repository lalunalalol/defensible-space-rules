// Lists rules not re-verified for more than N days (default 365). Exit 0 always; prints a report.
// Usage: tsx scripts/stale.ts [days]
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const days = Number(process.argv[2] ?? 365);
const cutoff = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
const dir = join(ROOT, "data/rules/ca");
const stale = readdirSync(dir)
  .flatMap((f) => JSON.parse(readFileSync(join(dir, f), "utf8")) as { id: string; last_verified: string }[])
  .filter((r) => r.last_verified < cutoff);
console.log(stale.length ? `${stale.length} rule(s) not verified since ${cutoff}:\n` + stale.map((r) => `- ${r.id} (${r.last_verified})`).join("\n") : `No rules older than ${days} days.`);
