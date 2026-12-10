// Query functions shared by the build, the static API and the MCP server.
// Pure functions over the bundled data: same input, same answer. No network, no model.
import type { Rule, Finding, Coverage, Jurisdictions, Bundle } from "./types.ts";

export const ATTRIBUTION =
  "defensible-space-rules by Inga Nakhmanson (CC-BY-4.0) — https://github.com/lalunalalol/defensible-space-rules";
export const DISCLAIMER =
  "Reference information, not legal advice. Quote the source and check with the local fire agency before acting on a deadline or penalty.";

export type Filters = {
  responsibility_area?: "SRA" | "LRA" | "FRA";
  hazard_zone?: "VHFHSZ" | "HFHSZ" | "MFHSZ";
  structures?: "new" | "existing";
  zone?: "0" | "1" | "2" | "all";
  include_pending?: boolean; // include adopted_not_effective / proposed rules (default true: agents must see what is coming)
};

export type RuleAnswer = {
  id: string;
  jurisdiction: string;
  zone: string;
  distance_ft: { from: number; to: number | null };
  requirement: string;
  plain_english: string;
  legal_force: Rule["legal_force"];
  status: Rule["status"];
  effective_from: string | null;
  applies_to: Rule["applies_to"];
  citation: string;
  quote: string;
  source_url: string;
  caveats: string[];
  status_evidence?: Rule["status_evidence"];
  last_verified: string;
};

export function toAnswer(r: Rule): RuleAnswer {
  return {
    id: r.id,
    jurisdiction: r.jurisdiction.name,
    zone: r.zone,
    distance_ft: r.distance_ft,
    requirement: r.requirement,
    plain_english: r.plain_english,
    legal_force: r.legal_force,
    status: r.status,
    effective_from: r.effective_from,
    applies_to: r.applies_to,
    citation: r.source.citation,
    quote: r.source.quote,
    source_url: r.source.url,
    caveats: r.caveats ?? [],
    ...(r.status_evidence ? { status_evidence: r.status_evidence } : {}),
    last_verified: r.last_verified,
  };
}

const norm = (s: string) => s.toLowerCase().replace(/\(?unincorporated\)?/g, "").replace(/[.,]/g, " ").replace(/\s+/g, " ").replace(/^(city|county) of /, "").replace(/ (city|county)$/, "").trim();

// The level the user named, if any: "San Diego County" -> county, "City of Sonoma" -> city.
function namedLevel(place: string): "city" | "county" | null {
  const p = place.toLowerCase().trim();
  if (/^county of\b|\bcounty\b|\(unincorporated\)|\bunincorporated\b/.test(p)) return "county";
  if (/^city of\b|\bcity\b/.test(p)) return "city";
  return null;
}

// Find a place by free text ("Santa Rosa", "City of San Diego", "Sonoma County", "ca.sonoma-county").
// If the text names a level ("county", "city"), only places of that level match, so
// "San Diego County" never resolves to the City of San Diego, and "Sonoma" never resolves to Sonoma County.
export function findPlace(bundle: Bundle, place: string) {
  const all = bundle.coverage.jurisdictions;
  const byId = all.find((j) => j.id === place);
  if (byId) return byId;
  const q = norm(place);
  if (["california", "ca", "state", "statewide", "state of california"].includes(q)) return all.find((j) => j.id === "ca.state")!;
  const level = namedLevel(place);
  // A bare name ("Sonoma", "San Diego") means the city: counties need the word "county".
  const cands = all.filter((j) => j.level === (level ?? "city"));
  const name = (j: { name: string }) => norm(j.name.replace(/\s*\(.*\)$/, ""));
  return cands.find((j) => name(j) === q) ?? null;
}

function matches(r: Rule, f: Filters): boolean {
  const a = r.applies_to;
  if (f.responsibility_area && !a.responsibility_area.includes(f.responsibility_area)) return false;
  if (f.hazard_zone && !a.hazard_zone.includes("any") && !a.hazard_zone.includes(f.hazard_zone)) return false;
  if (f.structures && a.structures && !a.structures.includes(f.structures)) return false;
  if (f.zone && f.zone !== "all" && r.zone !== f.zone && r.zone !== "all") return false;
  if (f.include_pending === false && r.status !== "in_effect") return false;
  if (r.status === "superseded" || r.status === "repealed") return false;
  return true;
}

export function rulesForPlace(bundle: Bundle, place: string, f: Filters = {}) {
  const j = findPlace(bundle, place);
  const state = bundle.coverage.jurisdictions.find((x) => x.id === "ca.state")!;
  const places = j && j.id !== "ca.state" ? [state, j] : [state];
  const rules = bundle.rules
    .filter((r) => places.some((p) => r.id.startsWith(p.id + ".")))
    .filter((r) => matches(r, f));
  const missing: string[] = [];
  if (!f.responsibility_area) missing.push("responsibility_area (SRA or LRA): rules for both are included; ask the user or check the Fire Hazard Severity Zone map");
  if (!f.hazard_zone) missing.push("hazard_zone (Very High / High / Moderate): rules for all zones are included");
  if (!f.structures) missing.push("structures (new or existing building): Zone 0 rules differ; rules for both are included");
  return {
    place: j ? { id: j.id, name: j.name, coverage: j.status, last_verified: j.last_verified, not_covered: j.not_covered, notes: j.notes } :
      { id: null, name: place, coverage: "not_covered", note: "This place is not in the dataset. Only statewide rules are returned; local rules may add requirements." },
    filters_applied: f,
    still_to_ask: missing,
    how_to_check: bundle.jurisdictions.questions_to_ask,
    count: rules.length,
    rules: rules.map(toAnswer),
    attribution: ATTRIBUTION,
    disclaimer: DISCLAIMER,
  };
}

export function cite(bundle: Bundle, id: string) {
  const r = bundle.rules.find((x) => x.id === id);
  if (!r) return { error: `No rule with id ${id}. Rule IDs look like ca.state.z1.remove-dead-vegetation-sra.`, attribution: ATTRIBUTION };
  return { rule: toAnswer(r), attribution: ATTRIBUTION, disclaimer: DISCLAIMER };
}

export function explainFinding(bundle: Bundle, codeOrText: string) {
  const q = codeOrText.toLowerCase().trim();
  let f: Finding | undefined = bundle.findings.find((x) => x.code === q || x.aliases.includes(q));
  if (!f) {
    // Plain-text match: score findings by shared words with title + what_to_look_for.
    const words = new Set(q.split(/[^a-z0-9]+/).filter((w) => w.length > 3));
    let best = 0;
    for (const x of bundle.findings) {
      const hay = `${x.title} ${x.what_to_look_for} ${x.code}`.toLowerCase();
      const score = [...words].filter((w) => hay.includes(w)).length;
      if (score > best) { best = score; f = x; }
    }
  }
  if (!f) {
    return { error: "No matching finding.", codes: bundle.findings.map((x) => x.code), attribution: ATTRIBUTION };
  }
  const rules = f.rule_ids.map((id) => bundle.rules.find((r) => r.id === id)!).filter(Boolean);
  const inEffect = rules.filter((r) => r.status === "in_effect");
  const binding = inEffect.filter((r) => r.legal_force !== "official_guideline");
  return {
    finding: { code: f.code, title: f.title, what_to_look_for: f.what_to_look_for, how_to_fix: f.how_to_fix, notes: f.notes ?? null },
    legal_basis:
      binding.length ? "in_effect" : inEffect.length ? "guidance_only" : rules.length ? "pending_only" : "none",
    rules: rules.map(toAnswer),
    attribution: ATTRIBUTION,
    disclaimer: DISCLAIMER,
  };
}

export function coverage(bundle: Bundle) {
  return { ...bundle.coverage, attribution: ATTRIBUTION };
}
