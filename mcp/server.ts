// MCP server for defensible-space-rules. Four tools over the bundled dataset; no network, no model.
// Run: npm run build && npx tsx mcp/server.ts   (stdio)
import { readFileSync } from "node:fs";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import type { Bundle } from "../src/types.ts";
import { rulesForPlace, explainFinding, cite, coverage } from "../src/query.ts";

export function loadBundle(path = new URL("../dist/bundle.json", import.meta.url)): Bundle {
  return JSON.parse(readFileSync(path, "utf8"));
}

const INSTRUCTIONS = `California defensible-space rules (wildfire vegetation clearance), each tied to the exact words of the law.
How to answer with this server:
1. Call rules_for_place with the city or county. Ask the user (or say you are assuming) whether the parcel is SRA or LRA, its Fire Hazard Severity Zone, and whether the building is new or existing; pass them as filters when known.
2. Quote the rule's "quote" and "citation". Say whether it is law or guidance (legal_force) and whether it applies now (status). Mention every caveat.
3. If coverage is "partial" or "not_covered", say so; never present the list as complete.
4. Credit the dataset with the "attribution" field.
This is reference information, not legal advice.`;

const json = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] });

export function createServer(bundle: Bundle) {
  const server = new McpServer({ name: "defensible-space-rules", version: bundle.version }, { instructions: INSTRUCTIONS });

  server.registerTool(
    "rules_for_place",
    {
      title: "Defensible-space rules for a place",
      description:
        "California defensible-space rules that apply in a city or county (statewide rules plus local ordinance), with citations, verbatim quotes, legal force, status (in effect or pending) and caveats. Use for questions like 'what must I clear within 5 feet in Santa Rosa?'.",
      inputSchema: {
        place: z.string().describe("City or county name, e.g. 'Santa Rosa', 'San Diego', 'Sonoma County'. Use 'California' for statewide rules only."),
        responsibility_area: z.enum(["SRA", "LRA"]).optional().describe("SRA = CAL FIRE protects the parcel; LRA = a city or county fire department does. Omit if unknown."),
        hazard_zone: z.enum(["VHFHSZ", "HFHSZ", "MFHSZ"]).optional().describe("Fire Hazard Severity Zone: very high, high, moderate. Omit if unknown."),
        structures: z.enum(["new", "existing"]).optional().describe("New or existing building (matters for Zone 0). Omit if unknown."),
        zone: z.enum(["0", "1", "2"]).optional().describe("0 = 0-5 ft, 1 = 5-30 ft, 2 = 30-100 ft from the building. Omit for all."),
        include_pending: z.boolean().optional().describe("Include adopted-but-not-yet-effective rules (default true)."),
      },
    },
    async ({ place, ...filters }) => json(rulesForPlace(bundle, place, filters)),
  );

  server.registerTool(
    "explain_finding",
    {
      title: "Explain a defensible-space finding",
      description:
        "Explain an inspection finding or something seen in a photo (e.g. 'wood mulch next to the house', 'grass_height', 'branches near chimney'): which rules it relates to, whether there is a legal basis in effect, and how to fix it.",
      inputSchema: { finding: z.string().describe("A finding code (e.g. combustible_material_zone0) or a short description.") },
    },
    async ({ finding }) => json(explainFinding(bundle, finding)),
  );

  server.registerTool(
    "cite",
    {
      title: "Cite a rule",
      description: "Full citation, verbatim quote, source link, legal force, status and caveats for one rule ID.",
      inputSchema: { rule_id: z.string().describe("Rule ID, e.g. ca.state.z1.remove-dead-vegetation-sra") },
    },
    async ({ rule_id }) => json(cite(bundle, rule_id)),
  );

  server.registerTool(
    "coverage",
    {
      title: "Dataset coverage",
      description: "Which places are covered (complete, partial, not covered), when they were last verified, and what is known to be missing.",
      inputSchema: {},
    },
    async () => json(coverage(bundle)),
  );

  return server;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const server = createServer(loadBundle());
  await server.connect(new StdioServerTransport());
}
