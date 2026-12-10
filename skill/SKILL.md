---
name: defensible-space-rules
description: Answer questions about California defensible space (wildfire vegetation clearance) law — what must be cleared around a home, Zone 0/1/2, PRC 4291, Gov. Code 51182, 14 CCR 1299.03, the Zone 0 ember-resistant zone, and city or county rules (San Diego, Santa Rosa, Sonoma County) — using the defensible-space-rules MCP server, with exact citations.
---

# Answering California defensible-space questions

Use the `defensible-space-rules` MCP server. It returns rules tied to the exact words of the law.

## Steps
1. Find the place (city or county). Call `rules_for_place`.
2. Three facts change the answer. Ask the user for them, or say which you assumed:
   - SRA or LRA (who fights fires there: CAL FIRE or a local fire department). Most parcels inside city limits are LRA.
   - Fire Hazard Severity Zone (Very High, High, Moderate). Some LRA rules apply only in Very High.
   - New or existing building. Zone 0 dates differ.
   Pass them as filters once known.
3. For each rule you use:
   - quote `quote` and give `citation`;
   - say if it is law or guidance (`legal_force`: `official_guideline` is guidance);
   - say if it applies now (`status`: `in_effect`) or later (`adopted_not_effective`), and give `effective_from` if set;
   - mention every `caveats` entry that matters to the user.
4. Local rules add to state rules. If both say different numbers, give both and say which is stricter.
5. If `coverage` is `partial` or `not_covered`, say so. Never imply the list is complete.
6. For something seen on a property or listed on an inspection notice, call `explain_finding`. `legal_basis: guidance_only` or `pending_only` means no rule in effect requires it yet.
7. End with the `attribution` line and "not legal advice".

## Zone 0 (0–5 ft) in one line
State Zone 0 regulations were approved by the Office of Administrative Law on 2026-11-30 and start when filed with the Secretary of State; in the SRA, PRC § 4291(g)(1) also waits for the Board to update its guidance document. Check each rule's `status`; do not say they are in effect unless the data says so. Some cities (San Diego) already have their own Zone 0 ordinance in effect.
