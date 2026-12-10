// Validates rule files: schema, unique IDs, overrides/superseded_by targets, date order.
// Usage: tsx scripts/validate.ts [file-or-dir ...]   (default: data/rules/)
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

type Rule = {
  id: string;
  overrides: string | null;
  superseded_by?: string | null;
  effective_from: string | null;
  effective_to: string | null;
  [k: string]: unknown;
};

const ROOT = new URL("..", import.meta.url).pathname;
const schema = JSON.parse(readFileSync(join(ROOT, "schema/rule.schema.json"), "utf8"));
const ajv = new Ajv2020({ allErrors: true, strict: true, allowUnionTypes: true });
addFormats(ajv);
const checkRule = ajv.compile(schema);
const checkFinding = ajv.compile(JSON.parse(readFileSync(join(ROOT, "schema/finding.schema.json"), "utf8")));

function jsonFiles(path: string): string[] {
  if (statSync(path).isFile()) return path.endsWith(".json") ? [path] : [];
  return readdirSync(path).flatMap((f) => jsonFiles(join(path, f)));
}

export function validate(paths: string[]): string[] {
  const errors: string[] = [];
  const rules: { rule: Rule; file: string }[] = [];

  for (const file of paths.flatMap(jsonFiles)) {
    let data: unknown;
    try {
      data = JSON.parse(readFileSync(file, "utf8"));
    } catch (e) {
      errors.push(`${file}: not valid JSON (${(e as Error).message})`);
      continue;
    }
    if (!Array.isArray(data)) {
      errors.push(`${file}: must be a JSON array of rules`);
      continue;
    }
    data.forEach((rule, i) => {
      if (!checkRule(rule)) {
        for (const err of checkRule.errors ?? []) {
          errors.push(`${file}[${i}]${err.instancePath}: ${err.message}`);
        }
        return;
      }
      rules.push({ rule: rule as Rule, file });
    });
  }

  const ids = new Map<string, string>();
  for (const { rule, file } of rules) {
    if (ids.has(rule.id)) errors.push(`${file}: duplicate id ${rule.id} (also in ${ids.get(rule.id)})`);
    ids.set(rule.id, file);
  }

  for (const { rule, file } of rules) {
    for (const field of ["overrides", "superseded_by"] as const) {
      const target = rule[field];
      if (target && !ids.has(target)) errors.push(`${file}: ${rule.id}.${field} points to unknown id ${target}`);
      if (target === rule.id) errors.push(`${file}: ${rule.id}.${field} points to itself`);
    }
    if (rule.effective_from && rule.effective_to && rule.effective_to < rule.effective_from) {
      errors.push(`${file}: ${rule.id} effective_to is before effective_from`);
    }
    if (rule.status === "superseded" && !rule.superseded_by) {
      errors.push(`${file}: ${rule.id} is superseded but has no superseded_by`);
    }
  }

  return errors;
}

// Findings: schema, unique codes and aliases, and every rule_id must exist in the rule files.
export function validateFindings(findingsPath: string, rulePaths: string[]): string[] {
  const errors: string[] = [];
  const ids = new Set(
    rulePaths.flatMap(jsonFiles).flatMap((f) => (JSON.parse(readFileSync(f, "utf8")) as Rule[]).map((r) => r.id)),
  );
  const findings = JSON.parse(readFileSync(findingsPath, "utf8")) as { code: string; aliases: string[]; rule_ids: string[] }[];
  const codes = new Set<string>();
  findings.forEach((f, i) => {
    if (!checkFinding(f)) {
      for (const err of checkFinding.errors ?? []) errors.push(`${findingsPath}[${i}]${err.instancePath}: ${err.message}`);
      return;
    }
    for (const c of [f.code, ...f.aliases]) {
      if (codes.has(c)) errors.push(`${findingsPath}: duplicate finding code ${c}`);
      codes.add(c);
    }
    for (const id of f.rule_ids) if (!ids.has(id)) errors.push(`${findingsPath}: ${f.code} points to unknown rule ${id}`);
  });
  return errors;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const targets = process.argv.slice(2);
  const errors = validate(targets.length ? targets : [join(ROOT, "data/rules")]);
  if (!targets.length) errors.push(...validateFindings(join(ROOT, "data/findings.json"), [join(ROOT, "data/rules")]));
  if (errors.length) {
    console.error(errors.join("\n"));
    console.error(`\n${errors.length} problem(s)`);
    process.exit(1);
  }
  console.log("OK");
}
