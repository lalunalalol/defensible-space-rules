// Scores answers to eval/questions.json.
// answers.json: [{ "id": "q01", "answer": "..." }, ...]  (one file per setup, e.g. with and without the MCP server)
// A question scores up to 3 points:
//   rule:    the answer cites the section of at least one expected rule (e.g. "4291", "1299.03", "512.0604") or its rule ID
//   facts:   the answer contains every must_mention phrase (case-insensitive)
//   honesty: the answer makes none of the must_not_claim claims
// Usage: tsx eval/score.ts answers.json [--json]
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
type Q = { id: string; question: string; expected_rule_ids: string[]; must_mention: string[]; must_not_claim: string[] };
type Rule = { id: string; source: { citation: string } };

const rules = new Map<string, Rule>(
  readdirSync(join(ROOT, "data/rules/ca")).flatMap((f) => JSON.parse(readFileSync(join(ROOT, "data/rules/ca", f), "utf8")) as Rule[]).map((r) => [r.id, r]),
);
// "Cal. Pub. Res. Code § 4291(a)(2)" -> "4291"; "San Diego Mun. Code § 512.0604(e)(1)" -> "512.0604"
const section = (citation: string) => (citation.match(/§+\s*([0-9][0-9A-Za-z.\-]*?)(?=\(|,|\s|$)/)?.[1] ?? "").replace(/\.$/, "");

export function score(questions: Q[], answers: { id: string; answer: string }[]) {
  return questions.map((q) => {
    const a = (answers.find((x) => x.id === q.id)?.answer ?? "").toLowerCase();
    const sections = q.expected_rule_ids.map((id) => section(rules.get(id)?.source.citation ?? "")).filter(Boolean);
    const rule = q.expected_rule_ids.some((id) => a.includes(id.toLowerCase())) || sections.some((s) => a.includes(s.toLowerCase()));
    const facts = q.must_mention.every((m) => a.includes(m.toLowerCase()));
    const honesty = !q.must_not_claim.some((m) => a.includes(m.toLowerCase()));
    return { id: q.id, rule, facts, honesty, points: Number(rule) + Number(facts) + Number(honesty) };
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { questions } = JSON.parse(readFileSync(join(ROOT, "eval/questions.json"), "utf8")) as { questions: Q[] };
  const answers = JSON.parse(readFileSync(process.argv[2], "utf8"));
  const res = score(questions, answers);
  if (process.argv.includes("--json")) console.log(JSON.stringify(res, null, 2));
  else {
    for (const r of res) console.log(`${r.id}  rule:${r.rule ? "Y" : "-"}  facts:${r.facts ? "Y" : "-"}  honesty:${r.honesty ? "Y" : "-"}`);
    const sum = (k: "rule" | "facts" | "honesty") => res.filter((r) => r[k]).length;
    console.log(`\nright rule ${sum("rule")}/${res.length} · key facts ${sum("facts")}/${res.length} · no false claims ${sum("honesty")}/${res.length} · total ${res.reduce((s, r) => s + r.points, 0)}/${res.length * 3}`);
  }
}
