// Fetches every source in sources/sources.json, saves normalized text and records hashes in
// sources/manifest.json.
//
// Methods:
//   pubinfo  California statutes from the Legislature's official bulk download (no bot check;
//            includes effective date, amendment history and an active flag). See scripts/pubinfo.ts.
//   browser  a web page read with installed Chrome (several publishers sit behind bot checks that plain
//            HTTP requests do not pass). `selector` picks the element holding the text.
//   http     a web page fetched with a plain request; tags are stripped.
//   pdf      a PDF. The file's sha256 is what is watched. Its text is extracted when the file is new or
//            changed: by tools/extract_rulefile.py (Python + pdfplumber; drops struck-through text) for
//            rulemaking files, or by pdftotext (poppler) when the source sets "extractor": "pdftotext".
// Optional on any source:
//   start / end    keep only the text from `start` up to (not including) `end`
//   redistribute   false = the publisher's terms do not clearly allow republishing the full text:
//                  the text is kept in sources/cache/ (not committed); only quotes and hashes are public.
//
// Usage: tsx scripts/fetch-sources.ts [--only <id>] [--check] [--browser]
//   --check    fetch and compare only; write nothing; exit 3 if any source changed (for scheduled CI)
//   --browser  read statutes from their web pages instead of the bulk download
//   --skip-browser  skip sources that need Chrome (CI runners have no Chrome, and some publishers block them); check those locally
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { normalize } from "./text.ts";
import { fetchSections } from "./pubinfo.ts";

type Source = {
  id: string; citation: string; publisher: string; authority: string; kind: string; url: string;
  method: "pubinfo" | "browser" | "http" | "pdf";
  section?: string; selector?: string; start?: string; end?: string;
  pages?: [number, number]; redistribute?: boolean; note?: string; extractor?: "pdftotext";
};
type ManifestEntry = Source & {
  retrieved_at: string;
  retrieved_from: string;
  sha256: string;
  file_sha256?: string;
  chars: number;
  last_amended: string | null;
  effective_date?: string;
  text_file: string;
};
type Fetched = { text: string; from: string; last_amended: string | null; effective_date?: string; file_sha256?: string };

const ROOT = new URL("..", import.meta.url).pathname;
const SOURCES = join(ROOT, "sources/sources.json");
const MANIFEST = join(ROOT, "sources/manifest.json");
const UA_TAG = "defensible-space-rules/0.1 (+https://github.com/lalunalalol/defensible-space-rules)";
// Some publishers refuse requests that do not look like a browser; the project tag stays in the string.
const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) " +
  `Chrome/131.0.0.0 Safari/537.36 ${UA_TAG}`;

const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
const checkOnly = args.includes("--check");
const forceBrowser = args.includes("--browser");
const skipBrowser = args.includes("--skip-browser");

const { sources } = JSON.parse(readFileSync(SOURCES, "utf8")) as { sources: Source[] };
const manifest: { sources: ManifestEntry[] } = existsSync(MANIFEST)
  ? JSON.parse(readFileSync(MANIFEST, "utf8"))
  : { sources: [] };
const previous = new Map(manifest.sources.map((s) => [s.id, s]));
const selected = sources.filter((s) => (!only || s.id === only) && !(skipBrowser && s.method === "browser"));
if (skipBrowser) console.log(`skipped (need Chrome, check locally): ${sources.filter((s) => s.method === "browser").map((s) => s.id).join(", ")}`);
if (!selected.length) throw new Error(`no source with id ${only}`);

const textFileFor = (s: Source) => `sources/${s.redistribute === false ? "cache" : "text"}/${s.id}.txt`;
const sha = (b: string | Buffer) => createHash("sha256").update(b).digest("hex");

function slice(src: Source, text: string): string {
  let t = text;
  if (src.start) {
    const i = t.indexOf(src.start);
    if (i < 0) throw new Error(`start marker not found: "${src.start}"`);
    t = t.slice(i);
  }
  if (src.end) {
    const j = t.indexOf(src.end);
    if (j < 0) throw new Error(`end marker not found: "${src.end}"`);
    t = t.slice(0, j);
  }
  return normalize(t);
}

function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&#8217;/g, "’").replace(/&#8211;/g, "–");
}

async function download(url: string): Promise<Buffer> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": BROWSER_UA, Accept: "*/*" } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (e) {
      if (attempt >= 3) throw e;
      await new Promise((r) => setTimeout(r, 4000 * attempt));
    }
  }
}

const fetched = new Map<string, Fetched>();
let failed = 0;
const fail = (id: string, msg: string) => { console.error(`${id}: FAILED ${msg}`); failed++; };

// 1. Statutes from the bulk download, all in one pass.
const bulk = forceBrowser ? [] : selected.filter((s) => s.method === "pubinfo");
if (bulk.length) {
  try {
    const { zipUrl, lastModified, sections } = await fetchSections(bulk.map((s) => s.section!));
    console.log(`bulk file: ${zipUrl} (last modified ${lastModified})`);
    for (const src of bulk) {
      const s = sections.get(src.section!.replace(/\.$/, ""));
      if (!s) { fail(src.id, `${src.section} not in bulk file`); continue; }
      if (!s.active) { fail(src.id, `${src.section} is not active (repealed or replaced?)`); continue; }
      fetched.set(src.id, { text: s.text, from: zipUrl, last_amended: s.history, effective_date: s.effective_date });
    }
  } catch (e) {
    console.error(`bulk download FAILED: ${(e as Error).message}`);
    failed += bulk.length;
  }
}

// 2. Plain HTTP pages and PDFs.
for (const src of selected.filter((s) => s.method === "http" || s.method === "pdf")) {
  try {
    const body = await download(src.url);
    if (src.method === "http") {
      fetched.set(src.id, { text: slice(src, htmlToText(body.toString("utf8"))), from: src.url, last_amended: null });
      continue;
    }
    // PDF: the file hash is the watch signal; text comes from the offline extractor.
    const fileSha = sha(body);
    const prev = previous.get(src.id);
    if (prev?.file_sha256 === fileSha && existsSync(join(ROOT, prev.text_file))) {
      fetched.set(src.id, { text: normalize(readFileSync(join(ROOT, prev.text_file), "utf8")), from: src.url, last_amended: null, file_sha256: fileSha });
      continue;
    }
    if (checkOnly) {
      fetched.set(src.id, { text: `file changed: ${fileSha}`, from: src.url, last_amended: null, file_sha256: fileSha });
      continue;
    }
    const tmp = join(ROOT, ".scratch", `${src.id}.pdf`);
    mkdirSync(join(ROOT, ".scratch"), { recursive: true });
    writeFileSync(tmp, body);
    const [first, last] = src.pages ?? [0, 9999];
    const python = existsSync(join(ROOT, ".venv/bin/python")) ? join(ROOT, ".venv/bin/python") : "python3";
    const out = src.extractor === "pdftotext"
      ? execFileSync("pdftotext", ["-enc", "UTF-8", tmp, "-"], { encoding: "utf8", maxBuffer: 64 << 20 })
      : execFileSync(python, [join(ROOT, "tools/extract_rulefile.py"), tmp, String(first), String(last), "adopted"], { encoding: "utf8", maxBuffer: 64 << 20 });
    fetched.set(src.id, { text: slice(src, out), from: src.url, last_amended: null, file_sha256: fileSha });
  } catch (e) {
    fail(src.id, (e as Error).message);
  }
}

// 3. Browser pages (and statutes, with --browser).
// Where each publisher keeps the law text on the page, unless the source sets `selector`.
const SELECTORS: Record<string, string> = {
  "California Legislative Information": "#codeLawSectionNoHead",
};
const viaBrowser = selected.filter((s) => s.method === "browser" || (forceBrowser && s.method === "pubinfo"));
if (viaBrowser.length) {
  const { chromium } = await import("playwright");
  // Installed Chrome passes bot checks where bundled headless Chromium does not.
  const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch());
  const page = await browser.newPage({ userAgent: BROWSER_UA, viewport: { width: 1440, height: 900 } });
  for (const src of viaBrowser) {
    const selector = src.selector ?? SELECTORS[src.publisher];
    if (!selector) { fail(src.id, `no selector for publisher "${src.publisher}"`); continue; }
    try {
      // The first request of a session can land on a bot check; a retry usually passes it.
      for (let attempt = 1; ; attempt++) {
        try {
          await page.goto(src.url, { waitUntil: "domcontentloaded", timeout: 60_000 });
          await page.waitForSelector(selector, { state: "attached", timeout: 30_000 });
          await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
          // Script-rendered pages: wait until the text we need is actually there.
          if (src.start) {
            await page.waitForFunction(
              ([sel, txt]) => (document.querySelector(sel) as HTMLElement | null)?.innerText.replace(/\s+/g, " ").includes(txt),
              [selector, src.start] as const,
              { timeout: 30_000 },
            );
          }
          break;
        } catch (e) {
          if (attempt >= 3) throw e;
          console.error(`${src.id}: attempt ${attempt} failed, retrying`);
          await page.waitForTimeout(5000);
        }
      }
      let text = normalize(await page.locator(selector).first().innerText());
      if (src.method === "pubinfo") {
        // leginfo puts the code/division headings first; keep the section itself so both methods give the same text.
        const num = src.section?.split(" ")[1];
        if (num && text.includes(`${num}. `)) text = text.slice(text.indexOf(`${num}. `));
      }
      text = slice(src, text);
      // The history note at the end, e.g. "(Amended by Stats. 2025, Ch. 731, Sec. 3. (AB 1455) Effective October 13, 2025.)"
      const amended = text.match(/\(((?:Amended|Added|Enacted|Repealed and added) by Stats\..*)\)$/);
      fetched.set(src.id, { text, from: src.url, last_amended: amended ? amended[1] : null });
    } catch (e) {
      fail(src.id, (e as Error).message);
    }
    await page.waitForTimeout(1500); // be polite to the publisher
  }
  await browser.close();
}

// 4. Compare, then write.
const changed: string[] = [];
for (const src of selected) {
  const f = fetched.get(src.id);
  if (!f) continue;
  const prev = previous.get(src.id);
  if (f.text.length < 100 && !f.text.startsWith("file changed")) { fail(src.id, `text too short (${f.text.length} chars)`); continue; }
  const sha256 = sha(f.text);
  const same = src.method === "pdf" ? prev?.file_sha256 === f.file_sha256 : prev?.sha256 === sha256;
  const status = !prev ? "new" : same ? "unchanged" : "CHANGED";
  console.log(`${src.id}: ${status} (${f.text.length} chars)`);
  if (status !== "unchanged") changed.push(src.id);
  if (checkOnly) continue;
  const textFile = textFileFor(src);
  mkdirSync(join(ROOT, textFile, ".."), { recursive: true });
  writeFileSync(join(ROOT, textFile), f.text + "\n");
  previous.set(src.id, {
    ...src,
    retrieved_at: new Date().toISOString(),
    retrieved_from: f.from,
    sha256,
    ...(f.file_sha256 ? { file_sha256: f.file_sha256 } : {}),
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
