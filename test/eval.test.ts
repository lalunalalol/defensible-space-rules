import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { score } from "../eval/score.ts";

const { questions } = JSON.parse(readFileSync(new URL("../eval/questions.json", import.meta.url), "utf8"));

test("an answer built from the answer key scores full marks; an empty answer scores only honesty", () => {
  const perfect = questions.map((q: { id: string; expected_rule_ids: string[]; must_mention: string[] }) => ({ id: q.id, answer: `${q.expected_rule_ids[0]} ${q.must_mention.join(" ")}` }));
  assert.ok(score(questions, perfect).every((r) => r.points === 3));
  const empty = score(questions, []);
  assert.ok(empty.every((r) => !r.rule && r.honesty));
});
