# Changelog

Data versions: patch = fixes and re-verification, minor = new rules or places, major = schema change.

## Unreleased (v0.1.0 draft)
- Publishing: self-contained npm package with the MCP server (stdio and Streamable HTTP), MCP Registry server.json, Dockerfile for a hosted endpoint, Hugging Face dataset card and upload script, GitLab mirror and release workflows.
- Contributing guide, security policy, code owners, issue and pull request templates.
- Rules: 76 statewide (PRC 4291, Gov 51182, Civ 1102.19, 14 CCR 1299.03, Zone 0 regulations as adopted, Board General Guidelines), City of San Diego (22), unincorporated Sonoma County (14), City of Santa Rosa (7).
- Zone 0: OAL approved the Board's emergency regulations on 2026-11-30; rows are adopted_not_effective until the filing date is confirmed.
- Findings (12 codes, with common checklist names as aliases), coverage per place, jurisdiction guide, docs/no-legal-basis.md.
- Schema: applies_to.structures, caveats, status_evidence; finding schema.
- Sources: 14 CCR 1299.03 (official CCR, cache-only), Board Zone 0 rulemaking file (strike-aware extraction), OAL action record, Board General Guidelines, San Diego, Sonoma County and Santa Rosa codes.
- Build: dist/ bundle, CSV, static JSON API, llms-full.txt, JSON-LD, OpenAPI. MCP server (4 tools) with tests. Claude Skill. Eval questions and scorer.
- Repo skeleton: rule schema, validator, tests, licenses.
- Sources: full text of Pub. Res. Code §§ 4291, 4291.3; Gov. Code §§ 51182, 51182.4, 51189; Civ. Code § 1102.19, fetched 2026-12-09 from leginfo.legislature.ca.gov, with SHA-256 hashes.
- Quote checker: every rule quote must appear word for word in its source.
- Statutes now come from the Legislature's official bulk download (downloads.leginfo.legislature.ca.gov), with effective date and amendment history per section. The web page stays as a fallback (`--browser`) and gives identical text. Stored text now starts at the section number (code headings dropped).
- Weekly source check (GitHub Actions) opens an issue when a law changes.
- README for people and AI agents, AGENTS.md, llms.txt.
