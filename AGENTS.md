# Instructions for AI agents working in this repo

This repo is legal reference data. Accuracy beats coverage.

## Hard rules
- Every rule in `data/` must come from a source listed in `sources/manifest.json`. Never write a rule from memory, a blog, or another app.
- `source.quote` must be copied exactly from the source's text file (`text_file` in `sources/manifest.json`; `sources/cache/` for sources marked `redistribute: false`). `npm test` checks this. Never quote across a page break or an extraction artifact (e.g. a hyphenated word joined at a line break).
- Never mark a rule `in_effect` unless the source says it is in effect. When unsure, use `adopted_not_effective` or `proposed` and explain in the PR.
- Never delete a rule. To change one: set `effective_to` and `superseded_by` on the old rule and add a new rule.
- Never change an existing rule ID.
- CAL FIRE how-to advice is `official_guideline`, not `statute` or `regulation`.
- Do not merge your own PR. A person reviews every data change.

## Workflow
1. `npm run fetch-sources` (or `--only <id>`) to get or refresh law text.
2. Edit `data/`.
3. Set `last_verified` to today on every row you checked.
4. `npm test` must pass.
5. Add a line to `CHANGELOG.md`.

## Style
- `plain_english`: one sentence a homeowner understands. No legal terms.
- IDs: `<state>.<jurisdiction>.z<zone>.<slug>`, lowercase, hyphens. `<jurisdiction>` is `state` or the place id in `data/coverage.json` (e.g. `san-diego-city`).
- Suffix `-sra` / `-lra` when the same requirement exists separately for the State and Local Responsibility Areas (different sources).
- Suffix `-new` / `-existing` only when new and existing buildings have different effective dates or phase-in; otherwise one row with `applies_to.structures: ["new","existing"]`.
- Put dates, phase-in and enforcement limits in `caveats`. If a status comes from outside the rule text (e.g. an OAL approval), add `status_evidence` with a quote.
