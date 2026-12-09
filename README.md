# defensible-space-rules

California's wildfire defensible-space rules as open, versioned, AI-ready data. Every rule is tied to the law it comes from, quotes it word for word, and says how binding it is (statute, regulation, local ordinance, or official guidance) and whether it is in effect.

By **Inga Nakhmanson**.

> **Status: under construction (pre-v0.1).** No real rules are published yet. The files under `test/fixtures/` are format examples, not law.

## What's here

| Path | What |
|---|---|
| `data/` | Rules, one JSON file per jurisdiction |
| `schema/rule.schema.json` | The rule format |
| `sources/` | Where each rule's text came from, with a hash |
| `scripts/validate.ts` | Checks the schema, unique IDs, links between rules, dates |

```bash
npm install
npm test          # validates data/ and runs the checks on test fixtures
npm run validate  # validates data/ only
```

## Not legal advice

This dataset helps people find and read the rules. It is not legal advice and not an official inspection. Always check the cited source and your local fire authority.

## License

- Data (`data/`, `sources/manifest.json`, `schema/`): [CC-BY-4.0](LICENSE). Credit "defensible-space-rules by Inga Nakhmanson".
- Code (`scripts/`, `test/`, packages): [Apache-2.0](LICENSE-CODE).

## How to cite

See [CITATION.cff](CITATION.cff).
