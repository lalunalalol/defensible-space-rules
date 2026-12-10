#!/usr/bin/env node
// Entry point for the published package. The dataset is bundled in, so it runs offline with no dependencies.
//   npx defensible-space-rules            MCP over stdio (for Claude Desktop, Claude Code, Cursor...)
//   npx defensible-space-rules --http     MCP over Streamable HTTP on $PORT (default 8080), path /mcp
import { createServer as createHttp } from "node:http";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import bundleJson from "../dist/bundle.json" with { type: "json" };
import type { Bundle } from "../src/types.ts";
import { createServer } from "./server.ts";

const bundle = bundleJson as unknown as Bundle;

if (process.argv.includes("--http")) {
  const port = Number(process.env.PORT ?? 8080);
  const MAX_BODY = 64 * 1024;
  createHttp(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname === "/health") {
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ ok: true, version: bundle.version }));
      return;
    }
    if (url.pathname !== "/mcp") {
      res.writeHead(404).end();
      return;
    }
    if (req.method !== "POST") {
      // Stateless server: no server-initiated streams, no sessions to delete.
      res.writeHead(405, { allow: "POST" }).end();
      return;
    }
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const c of req) {
      size += (c as Buffer).length;
      if (size > MAX_BODY) {
        res.writeHead(413).end();
        return;
      }
      chunks.push(c as Buffer);
    }
    let body: unknown;
    try {
      body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      res.writeHead(400).end();
      return;
    }
    // Stateless: a fresh server and transport per request. Read-only data, so nothing is shared or stored.
    const server = createServer(bundle);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => {
      transport.close();
      server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, body);
  }).listen(port, () => console.error(`defensible-space-rules MCP on http://localhost:${port}/mcp`));
} else {
  await createServer(bundle).connect(new StdioServerTransport());
}
