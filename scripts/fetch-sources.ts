// Fetches every source in sources/sources.json, saves normalized text to sources/text/<id>.txt
// and records hashes in sources/manifest.json.
//
// method "pubinfo": California statutes from the Legislature's official bulk download (no bot check,
//   includes effective date, amendment history and an active flag). See scripts/pubinfo.ts.
// method "browser": any other page, read with installed Chrome (leginfo pages sit behind a bot check
//   that plain HTTP requests do not pass). Also used for statutes with --browser, as a fallback.
//
// Usage: tsx scripts/fetch-sources.ts [--only <id>] [--check] [--browser]
//   --check    fetch and compare only; write nothing; exit 3 if any source changed (for scheduled CI)
//   --browser  read every source from its web page instead of the bulk download
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { normalize } from "./text.ts";
import { fetchSections } from "./pubinfo.ts";

type Source = {
  id: string; citation: string; publisher: string; authority: string; kind: string; url: string;
  method: "pubinfo" | "browser"; section?: string;
};
type ManifestEntry = Source & {
  retrieved_at: string;
  retrieved_from: string;
  sha256: string;
  chars: number;
  last_amended: string | null;
  effective_date?: string;
  text_file: string;
};
type Fetched = { text: string; from: string; last_amended: string | null; effective_date?: string };

const ROOT = new URL("..", import.meta.url).pathname;
const SOURCES = join(ROOT, "sources/sources.json");
const MANIFEST = join(ROOT, "sources/manifest.json");
const TEXT_DIR = join(ROOT, "sources/text");

const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
const checkOnly = args.includes("--check");
const forceBrowser = args.includes("--browser");

const { sources } = JSON.parse(readFileSync(SOURCES, "utf8")) as { sources: Source[] };
const manifest: { sources: ManifestEntry[] } = existsSync(MANIFEST)
  ? JSON.parse(readFileSync(MANIFEST, "utf8"))
  : { sources: [] };
const previous = new Map(manifest.sources.map((s) => [s.id, s]));
const selected = sources.filter((s) => !only || s.id === only);
if (!selected.length) throw new Error(`no source with id ${only}`);

const fetched = new Map<string, Fetched>();
let failed = 0;

// 1. Statutes from the bulk download, all in one pass.
const bulk = forceBrowser ? [] : selected.filter((s) => s.method === "pubinfo");
if (bulk.length) {
  try {
    const { zipUrl, lastModified, sections } = await fetchSections(bulk.map((s) => s.section!));
    console.log(`bulk file: ${zipUrl} (last modified ${lastModified})`);
    for (const src of bulk) {
      const s = sections.get(src.section!.replace(/\.$/, ""));
      if (!s) { console.error(`${src.id}: FAILED ${src.section} not in bulk file`); failed++; continue; }
      if (!s.active) { console.error(`${src.id}: FAILED ${src.section} is not active (repealed or replaced?)`); failed++; continue; }
      fetched.set(src.id, { text: s.text, from: zipUrl, last_amended: s.history, effective_date: s.effective_date });
    }
  } catch (e) {
    console.error(`bulk download FAILED: ${(e as Error).message}`);
    failed += bulk.length;
  }
}

// 2. Everything else (or everything, with --browser) from its web page.
// Where each publisher keeps the law text on the page.
const SELECTORS: Record<string, string> = {
  "California Legislative Information": "#codeLawSectionNoHead",
};
const viaBrowser = selected.filter((s) => forceBrowser || s.method === "browser");
if (viaBrowser.length) {
  const { chromium } = await import("playwright");
  // Installed Chrome passes the publisher's bot check where bundled headless Chromium does not.
  // The user agent names this project so the publisher can see who is fetching.
  const UA =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) " +
    "Chrome/131.0.0.0 Safari/537.36 defensible-space-rules/0.1 (+https://github.com/lalunalalol/defensible-space-rules)";
  const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch());
  const page = await browser.newPage({ userAgent: UA, viewport: { width: 1440, height: 900 } });
  for (const src of viaBrowser) {
    const selector = SELECTORS[src.publisher];
    if (!selector) { console.error(`${src.id}: no selector for publisher "${src.publisher}"`); failed++; continue; }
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
      let text = normalize(await page.locator(selector).innerText());
      // leginfo puts the code/division headings first; keep the section itself so both methods give the same text.
      const num = src.section?.split(" ")[1];
      if (num && text.includes(`${num}. `)) text = text.slice(text.indexOf(`${num}. `));
      // The history note at the end, e.g. "(Amended by Stats. 2025, Ch. 731, Sec. 3. (AB 1455) Effective October 13, 2025.)"
      const amended = text.match(/\(((?:Amended|Added|Enacted|Repealed and added) by Stats\..*)\)$/);
      fetched.set(src.id, { text, from: src.url, last_amended: amended ? amended[1] : null });
    } catch (e) {
      console.error(`${src.id}: FAILED ${(e as Error).message}`);
      failed++;
    }
    await page.waitForTimeout(1500); // be polite to the publisher
  }
  await browser.close();
}

// 3. Compare, then write.
const changed: string[] = [];
for (const src of selected) {
  const f = fetched.get(src.id);
  if (!f) continue;
  if (f.text.length < 200) { console.error(`${src.id}: FAILED text too short (${f.text.length} chars)`); failed++; continue; }
  const sha256 = createHash("sha256").update(f.text).digest("hex");
  const prev = previous.get(src.id);
  const status = !prev ? "new" : prev.sha256 === sha256 ? "unchanged" : "CHANGED";
  console.log(`${src.id}: ${status} (${f.text.length} chars)`);
  if (status !== "unchanged") changed.push(src.id);
  if (checkOnly) continue;
  const textFile = `sources/text/${src.id}.txt`;
  mkdirSync(TEXT_DIR, { recursive: true });
  writeFileSync(join(ROOT, textFile), f.text + "\n");
  previous.set(src.id, {
    ...src,
    retrieved_at: new Date().toISOString(),
    retrieved_from: f.from,
    sha256,
    chars: f.text.length,
    last_amended: f.last_amended,
    ...(f.effective_date ? { effective_date: f.effective_date } : {}),
    text_file: textFile,
  });
}

if (!checkOnly) {
  const ordered = sources.map((s) => previous.get(s.id)).filter(Boolean);
  writeFileSync(MANIFEST, JSON.stringify({ sources: ordered }, null, 2) + "\n");
}

console.log(`\n${changed.length} changed/new, ${failed} failed`);
if (failed) process.exit(1);
if (checkOnly && changed.length) process.exit(3);
