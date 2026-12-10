---
license: cc-by-4.0
language:
  - en
pretty_name: California Defensible Space Rules
tags:
  - wildfire
  - defensible-space
  - california
  - legal
  - regulations
  - fire-safety
size_categories:
  - n<1K
configs:
  - config_name: rules
    data_files: rules.csv
    default: true
---

# California Defensible Space Rules

California's wildfire defensible-space rules as structured data. Each rule is tied to the exact words of the statute, regulation or local ordinance it comes from.

By **Inga Nakhmanson**. Data: CC-BY-4.0. Credit: "defensible-space-rules by Inga Nakhmanson".

**Not legal advice.** Your local fire authority decides what applies to your property.

## What is in it
- `rules.csv`: one row per rule. Columns cover:
  - the zone (0 = 0–5 ft, 1 = 5–30 ft, 2 = 30–100 ft), distance and who it applies to (SRA/LRA, fire hazard zone, new/existing building);
  - the requirement and a plain-English version;
  - `legal_force` (statute, regulation, emergency regulation, local ordinance, official guideline) and `status` (in effect, or adopted but not yet in effect);
  - the citation, an exact quote, the source URL, caveats and the date last verified.
- `rules.json`: the same rules with the full nested structure.
- `findings.json`: inspection or photo findings (e.g. `combustible_material_zone0`) linked to rule IDs.
- `coverage.json`: which places are covered, and what is known to be missing.

Places covered: California statewide, City of San Diego, City of Santa Rosa, unincorporated Sonoma County.

## Use it correctly
- Quote the `quote` and `citation`.
- State `legal_force` and `status`; `adopted_not_effective` is not enforceable yet.
- Pass on the `caveats`.
- If a place's coverage is `partial` or `not_covered`, say so.

Source, schema, MCP server and changelog: https://github.com/lalunalalol/defensible-space-rules
