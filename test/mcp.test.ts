import { test, before } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer, loadBundle } from "../mcp/server.ts";

const ROOT = new URL("../", import.meta.url).pathname;
let client: Client;

before(async () => {
  execFileSync("npx", ["tsx", "scripts/build.ts"], { cwd: ROOT, stdio: "ignore" });
  const server = createServer(loadBundle());
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a);
  client = new Client({ name: "test", version: "0" });
  await client.connect(b);
});

async function call(name: string, args: Record<string, unknown>) {
  const res = await client.callTool({ name, arguments: args });
  const content = res.content as { type: string; text: string }[];
  return JSON.parse(content[0].text);
}

test("lists exactly the four tools", async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), ["cite", "coverage", "explain_finding", "rules_for_place"]);
});

test("rules_for_place: every rule carries citation, quote, legal_force, status, caveats; answer carries attribution", async () => {
  const out = await call("rules_for_place", { place: "Santa Rosa" });
  assert.equal(out.place.id, "ca.santa-rosa");
  assert.ok(out.rules.length > 10);
  assert.match(out.attribution, /Inga Nakhmanson/);
  assert.ok(out.disclaimer);
  for (const r of out.rules) {
    for (const k of ["id", "citation", "quote", "legal_force", "status", "source_url", "last_verified"]) assert.ok(r[k], `${r.id} missing ${k}`);
    assert.ok(Array.isArray(r.caveats));
  }
});

test("rules_for_place: Zone 0 for an existing LRA very-high building returns only pending state rules plus local rules", async () => {
  const out = await call("rules_for_place", { place: "San Diego", responsibility_area: "LRA", hazard_zone: "VHFHSZ", structures: "existing", zone: "0" });
  const state = out.rules.filter((r: { id: string }) => r.id.startsWith("ca.state.z0."));
  assert.ok(state.length > 0);
  for (const r of state) assert.equal(r.status, "adopted_not_effective");
  assert.ok(out.rules.some((r: { id: string }) => r.id.startsWith("ca.san-diego-city.z0.")));
  assert.ok(!out.rules.some((r: { id: string }) => r.id.endsWith("-sra") || r.id.includes("-sra-")));
});

test("rules_for_place: unknown place says not covered and returns statewide rules only", async () => {
  const out = await call("rules_for_place", { place: "Fresno" });
  assert.equal(out.place.coverage, "not_covered");
  assert.ok(out.rules.every((r: { id: string }) => r.id.startsWith("ca.state.")));
});

test("explain_finding: by alias and by description", async () => {
  const a = await call("explain_finding", { finding: "debris_gutters" });
  assert.equal(a.finding.code, "roof_gutter_debris");
  assert.equal(a.legal_basis, "in_effect");
  const b = await call("explain_finding", { finding: "wooden fence attached to the house" });
  assert.equal(b.finding.code, "combustible_fencing");
  assert.equal(b.legal_basis, "pending_only");
});

test("cite: known and unknown IDs", async () => {
  const ok = await call("cite", { rule_id: "ca.state.zall.chimney-tree-clearance-sra" });
  assert.match(ok.rule.quote, /10 feet of the outlet of a chimney/);
  const bad = await call("cite", { rule_id: "ca.state.z9.nope" });
  assert.ok(bad.error);
});

test("coverage lists labels and places", async () => {
  const out = await call("coverage", {});
  assert.ok(out.jurisdictions.some((j: { status: string }) => j.status === "not_covered"));
});

test("place matching respects city vs county", async () => {
  const cases: [string, string | null][] = [
    ["Santa Rosa", "ca.santa-rosa"], ["City of Santa Rosa", "ca.santa-rosa"], ["San Diego", "ca.san-diego-city"],
    ["City of San Diego", "ca.san-diego-city"], ["Sonoma County", "ca.sonoma-county"], ["unincorporated Sonoma County", "ca.sonoma-county"],
    ["San Diego County", null], ["City of Sonoma", null], ["Sonoma", null], ["Fresno", null], ["California", "ca.state"],
  ];
  for (const [place, id] of cases) {
    const out = await call("rules_for_place", { place });
    assert.equal(out.place.id, id, place);
    if (id === null) assert.ok(out.rules.every((r: { id: string }) => r.id.startsWith("ca.state.")), place);
  }
});
