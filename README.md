# defensible-space-rules

**California's wildfire defensible-space rules as open data, every rule tied to the exact words of the law.**

By **Inga Nakhmanson** · Data: CC-BY-4.0 · Code: Apache-2.0

> **Status: v0.1 draft, in review.** Statewide rules plus three places (City of San Diego, City of Santa Rosa, unincorporated Sonoma County). Every quote is checked word for word against its source. Not yet reviewed by a fire official.

---

## For people

California law requires homeowners in fire-prone areas to keep "defensible space" around buildings: up to 100 feet of managed vegetation, with stricter rules closer to the house. The rules are spread across state statutes, Board of Forestry regulations, and city and county ordinances, and they change.

This dataset puts them in one place. For each rule it tells you:

| Question | Field |
|---|---|
| What do I have to do? | `requirement`, `plain_english` |
| How far from the house? | `zone` (0 = 0–5 ft, 1 = 5–30 ft, 2 = 30–100 ft), `distance_ft` |
| Does it apply to my parcel? | `applies_to`: SRA or LRA, fire hazard zone, new or existing building |
| Is it law or advice? | `legal_force`: statute, regulation, emergency regulation, local ordinance, or official guideline |
| Is it in force today? | `status`, `effective_from` |
| What else should I know? | `caveats` (phase-in dates, enforcement limits, renumbering) |
| Where does it say that? | `source.citation`, `source.url`, `source.quote` (the exact words) |
| How current is it? | `last_verified` |

### What is covered

| Place | Coverage | Main sources |
|---|---|---|
| California (statewide) | partial (no 14 CCR 1299.04–.05 yet) | PRC § 4291, Gov. Code § 51182, Civ. Code § 1102.19, 14 CCR § 1299.03, Zone 0 regulations (14 CCR §§ 1298.04, 1299.03(d)), Board of Forestry General Guidelines |
| City of San Diego | partial (no vacant-lot or Zone 3 rules yet) | SDMC § 512.0604 (Wildland-Urban Interface Code, Zones 0–2), SDMC § 142.0412 (brush management) |
| City of Santa Rosa | complete | City Code ch. 9-32, ch. 18-46 |
| Sonoma County (unincorporated) | partial | County Code ch. 13A |

Details and known gaps: [`data/coverage.json`](data/coverage.json).

### Zone 0 (0–5 feet) today

The Board of Forestry's Zone 0 regulations were approved by the Office of Administrative Law on **2026-11-30**. They take effect when filed with the Secretary of State; that date was not confirmed when this version was built, so the statewide Zone 0 rules are marked `adopted_not_effective`. Existing buildings get 0, 3, or 3–5 years depending on the provision (see each rule's `caveats`). The City of San Diego has its own Zone 0 ordinance, in effect for new buildings since 2026-02-28 and for existing buildings from 2027-02-28.

**This is not legal advice and not an inspection.** It helps you find and read the rules. Your local fire authority decides what applies to your property.

---

## For AI agents and developers

**Read this section before answering a user from this data.**

### Ways in

| Use | How |
|---|---|
| MCP server (4 tools) | `npx -y defensible-space-rules` (stdio; [npm](https://www.npmjs.com/package/defensible-space-rules), listed in the [MCP Registry](https://registry.modelcontextprotocol.io/v0/servers?search=io.github.lalunalalol/defensible-space-rules) as `io.github.lalunalalol/defensible-space-rules`). From a clone: `npm install && npm run package && node pkg/server.mjs`. Add `--http` for Streamable HTTP on `$PORT` at `/mcp`. Tools: `rules_for_place`, `explain_finding`, `cite`, `coverage` |
| Claude Skill | [`skill/SKILL.md`](skill/SKILL.md) |
| Static JSON API | `npm run build` → `dist/api/v1/` (`places/<id>.json`, `rules/<id>.json`, `findings/<code>.json`, `coverage.json`), described in `dist/openapi.json` |
| Hugging Face | [IngaNak/defensible-space-rules](https://huggingface.co/datasets/IngaNak/defensible-space-rules) (`rules.csv`, `rules.json`, `findings.json`, `coverage.json`) |
| Whole dataset | `dist/rules.json`, `dist/rules.csv`, `dist/bundle.json`, `dist/llms-full.txt` |
| Raw data | `data/rules/ca/*.json`, `data/findings.json`, `data/coverage.json`, `data/jurisdictions.json` |

### Where things are

| Path | What it is |
|---|---|
| `data/rules/ca/state.json` | Statewide rules |
| `data/rules/ca/<place>.json` | Local rules (`san-diego-city`, `santa-rosa`, `sonoma-county`) |
| `data/findings.json` | Things an inspector or a photo can show (e.g. `combustible_material_zone0`), linked to rule IDs |
| `data/coverage.json` | What each place covers, what it does not, when last verified |
| `data/jurisdictions.json` | How to pick rules for a parcel, and the three questions to ask |
| `schema/*.schema.json` | JSON Schemas; every field is described there |
| `sources/manifest.json` | Each source: citation, URL, retrieval time, SHA-256 |
| `sources/text/` | Full source text (public law and government documents) |
| `docs/no-legal-basis.md` | Common checklist numbers that are not in the law |
| `eval/` | 25 homeowner questions, answer key, scorer |
| `AGENTS.md` | Rules for agents that edit this repo |

### How to answer correctly

1. **Ask three things, or say what you assumed:** SRA or LRA; fire hazard severity zone; new or existing building. They change which rules apply.
2. **Quote, don't paraphrase the law.** Give `source.citation` and `source.quote`.
3. **Say how binding it is.** State `legal_force` and `status`. `official_guideline` is advice. `adopted_not_effective` is **not enforceable yet**.
4. **Pass on the caveats.** They hold phase-in dates and enforcement limits.
5. **Add local rules to state rules.** A local rule usually adds to the state rule; if numbers differ, give both.
6. **Admit gaps.** If coverage is `partial` or `not_covered`, say so. Do not say there are no local rules.
7. **Credit the source:** "defensible-space-rules by Inga Nakhmanson".

### Which state law applies

| Area | Law |
|---|---|
| State Responsibility Area (SRA, CAL FIRE protects it) | Pub. Res. Code § 4291; 14 CCR §§ 1299.01–1299.05 |
| Very High Fire Hazard Severity Zone in a Local Responsibility Area (LRA, mostly cities) | Gov. Code § 51182; Zone 0: 14 CCR §§ 1298.01–1298.04 |
| Selling a home in a high or very high hazard zone | Civ. Code § 1102.19 |

### Stable IDs

`<state>.<place>.z<zone>.<slug>`, e.g. `ca.state.z1.remove-dead-vegetation-sra`. Suffixes: `-sra` / `-lra` when the same rule exists for both areas; `-new` / `-existing` when new and existing buildings have different dates. IDs never change meaning: when the law changes, the old rule gets `effective_to` and `superseded_by`, and a new rule is added.

---

## How the data is kept honest

- **Every quote is checked** against the stored source text (`npm run check-quotes`). A rule cannot cite a source that is not in `sources/manifest.json`.
- **Statutes** come from the Legislature's official bulk download (`downloads.leginfo.legislature.ca.gov`), with effective dates and amendment history.
- **Regulation and local code text** hosted by commercial code publishers (Westlaw for the CCR, Municode, eCode360) is cached locally and not committed; only quotes and hashes are public. CI warns instead of checking those quotes.
- **Board of Forestry Zone 0 text** is extracted from the Board's rulemaking file with struck-through (deleted) text removed (`tools/extract_rulefile.py`).
- **A weekly check** re-fetches every source and opens a GitHub issue when anything changes.

```bash
npm install
npm test                   # schema, IDs, quotes, findings, coverage, MCP server, eval scorer
npm run build              # dist/
npm run fetch-sources      # re-download sources and update hashes (--only <id>)
npm run check-sources      # compare live sources to stored hashes; exit 3 if anything changed
```

## Contribute

See [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems privately: [SECURITY.md](SECURITY.md).

## Cite

> Nakhmanson, I. *defensible-space-rules: California defensible-space rules as open, cited data.* https://github.com/lalunalalol/defensible-space-rules

See [CITATION.cff](CITATION.cff).

## License

- Data (`data/`, `sources/`, `schema/`): [CC-BY-4.0](LICENSE). Credit "defensible-space-rules by Inga Nakhmanson". Law text in `sources/text/` is public law and is included for verification.
- Code (`scripts/`, `src/`, `mcp/`, `test/`, `tools/`): [Apache-2.0](LICENSE-CODE).
