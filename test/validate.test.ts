import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { validate } from "../scripts/validate.ts";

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
