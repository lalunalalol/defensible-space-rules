# defensible-space-rules

**California's wildfire defensible-space rules as open data, every rule tied to the law it comes from.**

By **Inga Nakhmanson** · Data: CC-BY-4.0 · Code: Apache-2.0

> **Status: building toward v0.1.** The law sources are collected and hashed (`sources/`). Rules (`data/`) are being written now. Until v0.1, treat everything here as a draft.

---

## For people

California law requires homeowners in fire-prone areas to keep "defensible space" around buildings: up to 100 feet of managed vegetation, with stricter rules closer to the house. The rules are spread across state statutes, Board of Forestry regulations, and city and county ordinances, and they change.

This dataset puts them in one place. For each rule it tells you:

| Question | Field |
|---|---|
| What do I have to do? | `requirement`, `plain_english` |
| How far from the house? | `zone` (0 = 0–5 ft, 1 = 5–30 ft, 2 = 30–100 ft), `distance_ft` |
| Is it law or advice? | `legal_force`: statute, regulation, emergency regulation, local ordinance, or official guideline |
| Is it in force today? | `status`, `effective_from`, `effective_to` |
| Where does it say that? | `source.citation`, `source.url`, and `source.quote` (the exact words of the law) |
| Does my city or county change it? | local rules carry `overrides` pointing to the state rule they tighten |
| How current is it? | `last_verified` |

Example (format only):

```json
{
  "id": "ca.state.z1.dead-vegetation",
  "zone": "1",
  "requirement": "Remove dead plants, grass and weeds.",
  "legal_force": "statute",
  "status": "in_effect",
  "source": { "citation": "Cal. Pub. Res. Code § 4291(a)(1)", "quote": "…" },
  "plain_english": "Clear out anything dead within 30 feet of the house.",
  "last_verified": "2026-12-15"
}
```

**This is not legal advice and not an inspection.** It helps you find and read the rules. Your local fire authority decides what applies to your property.

---

## For AI agents and developers

**Read this section before answering a user from this data.**

### Where things are

| Path | What it is |
|---|---|
| `data/ca/state.json` | Statewide rules (JSON array of rule objects) |
| `data/ca/county/*.json`, `data/ca/city/*.json` | Local rules |
| `schema/rule.schema.json` | JSON Schema for a rule. Every field is described there |
| `sources/manifest.json` | Each legal source: citation, URL, retrieval time, SHA-256, last amendment |
| `sources/text/<source_id>.txt` | The full text of each statute, whitespace-normalized |
| `AGENTS.md` | Rules for agents that edit this repo |
| `llms.txt` | Short machine-readable summary |

Coming in v0.1: an MCP server, a static JSON API, and `llms-full.txt`.

### How to answer correctly

1. **Quote, don't paraphrase the law.** Give `source.citation` and `source.quote`. The quote is checked word for word against `sources/text/`.
2. **Say how binding it is.** Always state `legal_force` and `status`. `official_guideline` is advice, not law. `adopted_not_effective` and `proposed` are **not enforceable yet**.
3. **Apply local rules.** If a local rule has `overrides: <id>`, it replaces or tightens that state rule in that place.
4. **Admit gaps.** If a place has no local file, say "local rules for this place are not covered yet". Do not say there are none.
5. **Check dates.** Mention `last_verified`. Rules with `effective_to` in the past no longer apply.
6. **Credit the source:** "defensible-space-rules by Inga Nakhmanson".

### Which state law applies

| Area | Law |
|---|---|
| State Responsibility Area (SRA, mostly unincorporated) | Pub. Res. Code § 4291 |
| Very High Fire Hazard Severity Zone in a Local Responsibility Area (LRA, mostly cities) | Gov. Code § 51182 |
| 0–5 ft "ember-resistant zone" (Zone 0) | Gov. Code § 51182.4 directs the Board of Forestry to adopt it. **Check each Zone 0 rule's `status`** |
| Selling a home in a high or very high hazard zone | Civ. Code § 1102.19 |

### Stable IDs

Rule IDs (`ca.state.z1.dead-vegetation`) never change meaning. When the law changes, the old rule gets `effective_to` and `superseded_by`, and a new rule is added. Safe to store and link.

---

## Using and checking the data

```bash
npm install
npm test                   # schema, IDs, links, dates; plus fixture tests
npm run fetch-sources      # re-download the law text (official bulk download; --browser to read the web pages) and update hashes
npm run check-sources      # compare live law text to stored hashes; exit 3 if anything changed
```

## Cite

> Nakhmanson, I. *defensible-space-rules: California defensible-space rules as open, cited data.* https://github.com/lalunalalol/defensible-space-rules

See [CITATION.cff](CITATION.cff).

## License

- Data (`data/`, `sources/`, `schema/`): [CC-BY-4.0](LICENSE). Credit "defensible-space-rules by Inga Nakhmanson". Statute text in `sources/text/` is public law and is included for verification.
- Code (`scripts/`, `test/`): [Apache-2.0](LICENSE-CODE).
