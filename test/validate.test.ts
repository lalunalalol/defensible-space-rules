import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { validate, validateFindings } from "../scripts/validate.ts";

const FIX = new URL("./fixtures/", import.meta.url).pathname;

test("valid example rules pass", () => {
  assert.deepEqual(validate([join(FIX, "valid")]), []);
});

for (const file of readdirSync(join(FIX, "invalid"))) {
  test(`invalid fixture fails: ${file}`, () => {
    assert.ok(validate([join(FIX, "invalid", file)]).length > 0);
  });
}

test("data/rules/ is valid", () => {
  assert.deepEqual(validate([new URL("../data/rules/", import.meta.url).pathname]), []);
});

test("data/findings.json is valid and points only to real rules", () => {
  const data = new URL("../data/", import.meta.url).pathname;
  assert.deepEqual(validateFindings(join(data, "findings.json"), [join(data, "rules")]), []);
});

test("every rule file has a coverage entry and every covered place has a rule file", () => {
  const data = new URL("../data/", import.meta.url).pathname;
  const cov = JSON.parse(readFileSync(join(data, "coverage.json"), "utf8")) as { jurisdictions: { status: string; rule_file: string | null }[] };
  const files = readdirSync(join(data, "rules/ca")).map((f) => `data/rules/ca/${f}`);
  for (const f of files) assert.ok(cov.jurisdictions.some((j) => j.rule_file === f), `no coverage entry for ${f}`);
  for (const j of cov.jurisdictions) {
    if (j.status !== "not_covered") assert.ok(j.rule_file && files.includes(j.rule_file), `missing rule file for covered place`);
  }
});
