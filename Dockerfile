# Hosted MCP endpoint: Streamable HTTP at /mcp, health at /health. Stateless, read-only, no secrets.
# Build: npm ci && npm run package && docker build -t defensible-space-rules .
FROM node:22-alpine
WORKDIR /app
COPY pkg/server.mjs ./server.mjs
USER node
ENV PORT=8080
EXPOSE 8080
HEALTHCHECK CMD wget -qO- http://127.0.0.1:8080/health || exit 1
CMD ["node", "server.mjs", "--http"]
