import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { checkQuotes } from "../scripts/check-quotes.ts";

const DATA = new URL("../data/rules/", import.meta.url).pathname;

function ruleFile(sourceId: string, quote: string): string {
  const dir = mkdtempSync(join(tmpdir(), "dsr-"));
  const file = join(dir, "rules.json");
  writeFileSync(file, JSON.stringify([{ id: "xx.test.z1.t", source: { source_id: sourceId, quote } }]));
  return file;
}

test("stored sources match their hashes and data/ quotes are found", () => {
  assert.deepEqual(checkQuotes([DATA]), []);
});

test("a real quote passes, even with different line breaks", () => {
  const quote = "Remove that portion of a tree that extends within 10 feet\n of the outlet of a chimney or stovepipe.";
  assert.deepEqual(checkQuotes([ruleFile("ca-prc-4291", quote)]), []);
});

test("an invented quote fails", () => {
  const errs = checkQuotes([ruleFile("ca-prc-4291", "Remove all trees within 50 feet of a chimney.")]);
  assert.equal(errs.length, 1);
});

test("an unknown source fails", () => {
  assert.equal(checkQuotes([ruleFile("ca-nope-1", "anything at all here")]).length, 1);
});
