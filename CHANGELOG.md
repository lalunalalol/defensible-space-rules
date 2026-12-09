# Changelog

Data versions: patch = fixes and re-verification, minor = new rules or places, major = schema change.

## Unreleased
- Repo skeleton: rule schema, validator, tests, licenses.
- Sources: full text of Pub. Res. Code §§ 4291, 4291.3; Gov. Code §§ 51182, 51182.4, 51189; Civ. Code § 1102.19, fetched 2026-12-09 from leginfo.legislature.ca.gov, with SHA-256 hashes.
- Quote checker: every rule quote must appear word for word in its source.
- Statutes now come from the Legislature's official bulk download (downloads.leginfo.legislature.ca.gov), with effective date and amendment history per section. The web page stays as a fallback (`--browser`) and gives identical text. Stored text now starts at the section number (code headings dropped).
- Weekly source check (GitHub Actions) opens an issue when a law changes.
- README for people and AI agents, AGENTS.md, llms.txt.
