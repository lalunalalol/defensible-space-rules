// Fetches every source in sources/sources.json with a real (headless) browser,
// saves normalized text to sources/text/<id>.txt and records hashes in sources/manifest.json.
// leginfo sits behind a bot check that plain HTTP requests do not pass, so a browser is required.
//
// Usage: tsx scripts/fetch-sources.ts [--only <id>] [--check]
//   --check  fetch and compare only; write nothing; exit 3 if any source changed (for scheduled CI)
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { chromium } from "playwright";
import { normalize } from "./text.ts";

type Source = { id: string; citation: string; publisher: string; authority: string; kind: string; url: string };
type ManifestEntry = Omit<Source, "kind"> & {
  kind: string;
  retrieved_at: string;
  sha256: string;
  chars: number;
  last_amended: string | null;
  text_file: string;
};

const ROOT = new URL("..", import.meta.url).pathname;
const SOURCES = join(ROOT, "sources/sources.json");
const MANIFEST = join(ROOT, "sources/manifest.json");
const TEXT_DIR = join(ROOT, "sources/text");

// Where each publisher keeps the law text on the page.
const SELECTORS: Record<string, string> = {
  "California Legislative Information": "#codeLawSectionNoHead",
};

const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
const checkOnly = args.includes("--check");

const { sources } = JSON.parse(readFileSync(SOURCES, "utf8")) as { sources: Source[] };
const manifest: { sources: ManifestEntry[] } = existsSync(MANIFEST)
  ? JSON.parse(readFileSync(MANIFEST, "utf8"))
  : { sources: [] };
const previous = new Map(manifest.sources.map((s) => [s.id, s]));

mkdirSync(TEXT_DIR, { recursive: true });
// Installed Chrome passes the publisher's bot check where bundled headless Chromium does not.
// The user agent names this project so the publisher can see who is fetching.
const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) " +
  "Chrome/131.0.0.0 Safari/537.36 defensible-space-rules/0.1 (+https://github.com/lalunalalol/defensible-space-rules)";
const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch());
const page = await browser.newPage({ userAgent: UA, viewport: { width: 1440, height: 900 } });
const changed: string[] = [];
let failed = 0;

for (const src of sources.filter((s) => !only || s.id === only)) {
  const selector = SELECTORS[src.publisher];
  if (!selector) {
    console.error(`${src.id}: no selector for publisher "${src.publisher}"`);
    failed++;
    continue;
  }
  try {
    // The first request of a session can land on the bot check; one retry usually passes it.
    for (let attempt = 1; ; attempt++) {
      try {
        await page.goto(src.url, { waitUntil: "domcontentloaded", timeout: 60_000 });
        await page.waitForSelector(selector, { state: "attached", timeout: 30_000 });
        break;
      } catch (e) {
        if (attempt >= 3) throw e;
        console.error(`${src.id}: attempt ${attempt} failed, retrying`);
        await page.waitForTimeout(5000);
      }
    }
    const raw = await page.locator(selector).innerText();
    const text = normalize(raw);
    if (text.length < 200) throw new Error(`text too short (${text.length} chars), page may not be the law`);
    const sha256 = createHash("sha256").update(text).digest("hex");
    // The history note at the end, e.g. "(Amended by Stats. 2025, Ch. 731, Sec. 3. (AB 1455) Effective October 13, 2025.)"
    const amended = text.match(/\(((?:Amended|Added|Enacted|Repealed and added) by Stats\..*)\)$/);
    const prev = previous.get(src.id);
    const status = !prev ? "new" : prev.sha256 === sha256 ? "unchanged" : "CHANGED";
    console.log(`${src.id}: ${status} (${text.length} chars)`);
    if (status !== "unchanged") changed.push(src.id);
    if (checkOnly) continue;

    const textFile = `sources/text/${src.id}.txt`;
    writeFileSync(join(ROOT, textFile), text + "\n");
    previous.set(src.id, {
      ...src,
      retrieved_at: new Date().toISOString(),
      sha256,
      chars: text.length,
      last_amended: amended ? amended[1] : null,
      text_file: textFile,
    });
  } catch (e) {
    console.error(`${src.id}: FAILED ${(e as Error).message}`);
    failed++;
  }
  await page.waitForTimeout(1500); // be polite to the publisher
}

await browser.close();

if (!checkOnly) {
  const ordered = sources.map((s) => previous.get(s.id)).filter(Boolean);
  writeFileSync(MANIFEST, JSON.stringify({ sources: ordered }, null, 2) + "\n");
}

console.log(`\n${changed.length} changed/new, ${failed} failed`);
if (failed) process.exit(1);
if (checkOnly && changed.length) process.exit(3);
