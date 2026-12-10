// Builds dist/ from data/: one bundle, flat files, a static JSON API, llms-full.txt and JSON-LD.
// Usage: tsx scripts/build.ts   (runs validation first; refuses to build invalid data)
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { validate, validateFindings } from "./validate.ts";
import type { Bundle, Rule, Finding } from "../src/types.ts";
import { rulesForPlace, explainFinding, cite, ATTRIBUTION, DISCLAIMER } from "../src/query.ts";

const ROOT = new URL("..", import.meta.url).pathname;
const DIST = join(ROOT, "dist");
const REPO = "https://github.com/lalunalalol/defensible-space-rules";
const read = (p: string) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));

const errors = [...validate([join(ROOT, "data/rules")]), ...validateFindings(join(ROOT, "data/findings.json"), [join(ROOT, "data/rules")])];
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}

const pkg = read("package.json");
const ruleFiles = readdirSync(join(ROOT, "data/rules/ca")).sort().map((f) => `data/rules/ca/${f}`);
const rules: Rule[] = ruleFiles.flatMap((f) => read(f));
const findings: Finding[] = read("data/findings.json");
const coverage = read("data/coverage.json");
const bundle: Bundle = {
  version: pkg.version,
  built_at: coverage.as_of,
  rules,
  findings,
  coverage,
  jurisdictions: read("data/jurisdictions.json"),
};

rmSync(DIST, { recursive: true, force: true });
const out = (p: string, data: unknown) => {
  const file = join(DIST, p);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, typeof data === "string" ? data : JSON.stringify(data, null, 2) + "\n");
};

// 1. Whole dataset.
out("bundle.json", bundle);
out("rules.json", rules);
out("findings.json", findings.map((f) => ({ ...f, legal_basis: (explainFinding(bundle, f.code) as { legal_basis: string }).legal_basis })));
out("coverage.json", coverage);

// 2. CSV (one row per rule; caveats joined with " | ").
const cols = ["id", "jurisdiction", "zone", "from_ft", "to_ft", "responsibility_area", "hazard_zone", "structures", "legal_force", "status",
  "effective_from", "requirement", "plain_english", "citation", "quote", "source_url", "caveats", "last_verified"];
const esc = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = [cols.join(",")].concat(rules.map((r) => [r.id, r.jurisdiction.name, r.zone, r.distance_ft.from, r.distance_ft.to,
  r.applies_to.responsibility_area.join(" "), r.applies_to.hazard_zone.join(" "), (r.applies_to.structures ?? ["new", "existing"]).join(" "),
  r.legal_force, r.status, r.effective_from, r.requirement, r.plain_english, r.source.citation, r.source.quote, r.source.url,
  (r.caveats ?? []).join(" | "), r.last_verified].map(esc).join(","))).join("\n") + "\n";
out("rules.csv", csv);

// 3. Static JSON API (same shapes as the MCP tools).
const places = coverage.jurisdictions.filter((j: { status: string }) => j.status !== "not_covered");
out("api/v1/index.json", {
  version: bundle.version,
  endpoints: {
    places: "/api/v1/places/{place_id}.json — all rules for a place (state + local), unfiltered",
    rules: "/api/v1/rules/{rule_id}.json — one rule with citation and quote",
    findings: "/api/v1/findings/{code}.json — what a finding means and which rules it relates to",
    coverage: "/api/v1/coverage.json",
  },
  places: places.map((p: { id: string; name: string; status: string }) => ({ id: p.id, name: p.name, coverage: p.status })),
  attribution: ATTRIBUTION,
});
for (const p of places) out(`api/v1/places/${p.id}.json`, rulesForPlace(bundle, p.id));
for (const r of rules) out(`api/v1/rules/${r.id}.json`, cite(bundle, r.id));
for (const f of findings) out(`api/v1/findings/${f.code}.json`, explainFinding(bundle, f.code));
out("api/v1/coverage.json", { ...coverage, attribution: ATTRIBUTION });

// 4. llms-full.txt: the whole dataset as plain text for models.
const lines: string[] = [
  `# defensible-space-rules v${bundle.version} — full text`,
  "",
  `> California defensible-space rules, each tied to the exact words of the law. ${DISCLAIMER}`,
  `> Credit: ${ATTRIBUTION}`,
  "",
  "How to read a rule: legal_force says whether it is law (statute, regulation, emergency_regulation, local_ordinance) or guidance (official_guideline).",
  "status says whether it applies now (in_effect) or later (adopted_not_effective). Always mention caveats.",
  "",
];
for (const j of coverage.jurisdictions) {
  lines.push(`## ${j.name} — coverage: ${j.status}${j.last_verified ? ` (verified ${j.last_verified})` : ""}`);
  if (j.notes) lines.push(j.notes);
  if (j.not_covered?.length) lines.push(`Not covered: ${j.not_covered.join("; ")}`);
  lines.push("");
  for (const r of rules.filter((x) => x.id.startsWith(j.id + "."))) {
    lines.push(`### ${r.id}`);
    lines.push(`Zone ${r.zone} (${r.distance_ft.from}–${r.distance_ft.to ?? "?"} ft) · ${r.legal_force} · ${r.status}${r.effective_from ? ` from ${r.effective_from}` : ""}`);
    lines.push(`Applies to: ${r.applies_to.responsibility_area.join("/")}, hazard ${r.applies_to.hazard_zone.join("/")}${r.applies_to.structures ? `, ${r.applies_to.structures.join("/")} buildings` : ""}`);
    lines.push(`Requirement: ${r.requirement}`);
    lines.push(`In plain English: ${r.plain_english}`);
    lines.push(`Source: ${r.source.citation} — "${r.source.quote}" <${r.source.url}>`);
    for (const c of r.caveats ?? []) lines.push(`Caveat: ${c}`);
    lines.push("");
  }
}
lines.push("## Findings (what an inspector or photo shows → rules)", "");
for (const f of findings) lines.push(`- ${f.code}${f.aliases.length ? ` (also: ${f.aliases.join(", ")})` : ""}: ${f.title}. Fix: ${f.how_to_fix} Rules: ${f.rule_ids.join(", ")}`);
out("llms-full.txt", lines.join("\n") + "\n");

// 5. schema.org Dataset (JSON-LD) for search engines and dataset crawlers.
out("dataset.jsonld", {
  "@context": "https://schema.org",
  "@type": "Dataset",
  name: "defensible-space-rules",
  description: "California defensible-space (wildfire vegetation clearance) rules as structured data, each tied to the exact words of the statute, regulation or local ordinance.",
  url: REPO,
  version: bundle.version,
  license: "https://creativecommons.org/licenses/by/4.0/",
  creator: { "@type": "Person", name: "Inga Nakhmanson", url: "https://github.com/lalunalalol" },
  keywords: ["defensible space", "wildfire", "California", "PRC 4291", "Zone 0", "fire hazard severity zone", "building code"],
  spatialCoverage: { "@type": "Place", name: "California, United States" },
  dateModified: coverage.as_of,
  distribution: [
    { "@type": "DataDownload", encodingFormat: "application/json", contentUrl: `${REPO}/releases/latest/download/rules.json` },
    { "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: `${REPO}/releases/latest/download/rules.csv` },
  ],
});

// 6. OpenAPI description of the static API (for GPT Actions and other tool callers).
out("openapi.json", {
  openapi: "3.1.0",
  info: { title: "defensible-space-rules static API", version: bundle.version, description: `${DISCLAIMER} ${ATTRIBUTION}` },
  paths: {
    "/api/v1/places/{place_id}.json": { get: { operationId: "rulesForPlace", summary: "All rules for a place (state + local)", parameters: [{ name: "place_id", in: "path", required: true, schema: { type: "string", enum: places.map((p: { id: string }) => p.id) } }], responses: { "200": { description: "Rules with citations, quotes, status and caveats" } } } },
    "/api/v1/rules/{rule_id}.json": { get: { operationId: "cite", summary: "One rule with its citation and verbatim quote", parameters: [{ name: "rule_id", in: "path", required: true, schema: { type: "string" } }], responses: { "200": { description: "Rule" } } } },
    "/api/v1/findings/{code}.json": { get: { operationId: "explainFinding", summary: "What a finding means and which rules apply", parameters: [{ name: "code", in: "path", required: true, schema: { type: "string", enum: findings.map((f) => f.code) } }], responses: { "200": { description: "Finding" } } } },
    "/api/v1/coverage.json": { get: { operationId: "coverage", summary: "Which places are covered and how completely", responses: { "200": { description: "Coverage" } } } },
  },
});

console.log(`dist/: ${rules.length} rules, ${findings.length} findings, ${places.length} places`);
