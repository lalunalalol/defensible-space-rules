# Instructions for AI agents working in this repo

This repo is legal reference data. Accuracy beats coverage.

## Hard rules
- Every rule in `data/` must come from a source listed in `sources/manifest.json`. Never write a rule from memory, a blog, or another app.
- `source.quote` must be copied exactly from `sources/text/<source_id>.txt`. `npm test` checks this.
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
- IDs: `<state>.<jurisdiction>.z<zone>.<slug>`, lowercase, hyphens.
