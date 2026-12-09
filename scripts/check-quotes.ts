// Every rule's source.source_id must be in sources/manifest.json, its stored text must match the
// recorded hash, and source.quote must appear word for word in that text (after normalize()).
// Usage: tsx scripts/check-quotes.ts [file-or-dir ...]   (default: data/)
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { normalize } from "./text.ts";

const ROOT = new URL("..", import.meta.url).pathname;

type Entry = { id: string; sha256: string; text_file: string; url: string };

function jsonFiles(path: string): string[] {
  if (statSync(path).isFile()) return path.endsWith(".json") ? [path] : [];
  return readdirSync(path).flatMap((f) => jsonFiles(join(path, f)));
}

export function checkQuotes(paths: string[], manifestPath = join(ROOT, "sources/manifest.json")): string[] {
  const errors: string[] = [];
  const manifest: { sources: Entry[] } = JSON.parse(readFileSync(manifestPath, "utf8"));
  const texts = new Map<string, string>();

  for (const s of manifest.sources) {
    const file = join(ROOT, s.text_file);
    if (!existsSync(file)) {
      errors.push(`source ${s.id}: missing ${s.text_file}`);
      continue;
    }
    const text = normalize(readFileSync(file, "utf8"));
    const hash = createHash("sha256").update(text).digest("hex");
    if (hash !== s.sha256) errors.push(`source ${s.id}: text does not match recorded sha256 (edited by hand?)`);
    texts.set(s.id, text);
  }

  for (const file of paths.flatMap(jsonFiles)) {
    const rules = JSON.parse(readFileSync(file, "utf8")) as { id: string; source: { source_id: string; quote: string } }[];
    for (const r of rules) {
      const text = texts.get(r.source.source_id);
      if (text === undefined) {
        errors.push(`${file}: ${r.id} cites unknown source_id ${r.source.source_id}`);
        continue;
      }
      if (!text.includes(normalize(r.source.quote))) {
        errors.push(`${file}: ${r.id} quote not found in ${r.source.source_id}`);
      }
    }
  }
  return errors;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const targets = process.argv.slice(2);
  const errors = checkQuotes(targets.length ? targets : [join(ROOT, "data")]);
  if (errors.length) {
    console.error(errors.join("\n"));
    process.exit(1);
  }
  console.log("OK");
}
