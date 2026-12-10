# Contributing

Thanks for helping. This is legal reference data, so accuracy comes before coverage.

## Report a wrong rule or a missing place
Open an issue with the "Rule is wrong" or "Add my city or county" form. Give the official source (a link to the statute, regulation or ordinance) and the exact words. Do not cite blogs, apps or summaries.

## Change the data
1. Fork the repo and create a branch.
2. Add the source to `sources/sources.json` and run `npm run fetch-sources -- --only <id>`.
3. Edit `data/rules/ca/<place>.json`. Copy each `source.quote` exactly from the source text. Set `last_verified` to today.
4. Run `npm test`. It must pass.
5. Add a line to `CHANGELOG.md`.
6. Open a pull request. Say which sources you read.

The rules for data edits are in [AGENTS.md](AGENTS.md); they apply to people too. In short: no rule without a quoted official source, never mark a rule `in_effect` unless the source says so, never delete or renumber a rule.

## Review
The maintainer reviews every pull request. Pull requests from first-time contributors need approval before CI runs.

## License
Data contributions are licensed CC-BY-4.0, code contributions Apache-2.0, the same as the repo.
