#!/usr/bin/env node
/**
 * SparkForge MCP Server
 *
 * Exposes 25 utility APIs as MCP tools. Each tool makes a POST request to
 * sparkforge.sh/api/<endpoint> and handles x402 micropayment automatically
 * when SPARKFORGE_PRIVATE_KEY is set.
 *
 * Usage:
 *   npx sparkforge-mcp-server           # stdio transport (default)
 *   npx sparkforge-mcp-server --sse     # SSE transport on port 3000
 *   npx sparkforge-mcp-server --sse --port 8080
 *
 * Environment variables:
 *   SPARKFORGE_PRIVATE_KEY   0x-prefixed Ethereum private key for x402 payments
 *   SPARKFORGE_BASE_URL      Override API base (default: https://sparkforge.sh)
 *   PORT                     SSE server port (default: 3000)
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { createServer } from "http";
import { zodToJsonSchema } from "./zod-to-json.js";
import { SparkForgeClient, SparkForgeError } from "./client.js";
import { ALL_TOOLS } from "./tools.js";

// ─── Server setup ─────────────────────────────────────────────────────────────

const SERVER_NAME = "sparkforge-mcp-server";
const SERVER_VERSION = "1.0.0";

const client = new SparkForgeClient({
  verbose: process.env.SPARKFORGE_VERBOSE === "true",
});

const server = new Server(
  { name: SERVER_NAME, version: SERVER_VERSION },
  {
    capabilities: {
      tools: {},
    },
  }
);

// ─── List tools handler ───────────────────────────────────────────────────────

server.setRequestHandler(ListToolsRequestSchema, async () => {
  const tools = ALL_TOOLS.map((def) => ({
    name: def.name,
    description:
      def.description +
      ` [${def.price}/call via x402 micropayment on Base]`,
    inputSchema: {
      ...zodToJsonSchema(def.inputSchema),
      type: "object" as const,
    },
  }));

  return { tools };
});

// ─── Call tool handler ────────────────────────────────────────────────────────

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  const toolDef = ALL_TOOLS.find((t) => t.name === name);
  if (!toolDef) {
    return {
      content: [
        {
          type: "text" as const,
          text: `Unknown tool: ${name}. Available tools: ${ALL_TOOLS.map((t) => t.name).join(", ")}`,
        },
      ],
      isError: true,
    };
  }

  // Validate input
  const parseResult = toolDef.inputSchema.safeParse(args ?? {});
  if (!parseResult.success) {
    const errors = parseResult.error.issues
      .map((e) => `  • ${e.path.join(".")}: ${e.message}`)
      .join("\n");
    return {
      content: [
        {
          type: "text" as const,
          text: `Invalid input for tool "${name}":\n${errors}`,
        },
      ],
      isError: true,
    };
  }

  // Transform input if needed
  let params = parseResult.data as Record<string, unknown>;
  if (toolDef.transformInput) {
    params = toolDef.transformInput(params);
  }

  // Remove undefined values
  params = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined)
  );

  // Call SparkForge API
  try {
    const response = await client.call(toolDef.endpoint, params);
    const text = toolDef.formatOutput(response);
    return {
      content: [{ type: "text" as const, text }],
    };
  } catch (err) {
    if (err instanceof SparkForgeError) {
      return {
        content: [
          {
            type: "text" as const,
            text: `❌ SparkForge Error [${err.code}]: ${err.message}`,
          },
        ],
        isError: true,
      };
    }
    const message = err instanceof Error ? err.message : String(err);
    return {
      content: [
        {
          type: "text" as const,
          text: `❌ Unexpected error calling ${name}: ${message}`,
        },
      ],
      isError: true,
    };
  }
});

// ─── Transport ────────────────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2);
  const useSSE = args.includes("--sse");
  const portArg = args.find((a) => a.startsWith("--port="));
  const port = portArg
    ? parseInt(portArg.replace("--port=", ""), 10)
    : parseInt(process.env.PORT ?? "3000", 10);

  if (useSSE) {
    // SSE transport for web-based integrations
    const sseTransports = new Map<string, SSEServerTransport>();

    const httpServer = createServer(async (req, res) => {
      const url = new URL(req.url ?? "/", `http://localhost:${port}`);

      if (req.method === "GET" && url.pathname === "/sse") {
        res.setHeader("Access-Control-Allow-Origin", "*");
        const transport = new SSEServerTransport("/message", res);
        sseTransports.set(transport.sessionId, transport);
        await server.connect(transport);
        transport.onclose = () => sseTransports.delete(transport.sessionId);
        return;
      }

      if (req.method === "POST" && url.pathname === "/message") {
        res.setHeader("Access-Control-Allow-Origin", "*");
        const sessionId = url.searchParams.get("sessionId") ?? "";
        const transport = sseTransports.get(sessionId);
        if (!transport) {
          res.writeHead(404).end("Session not found");
          return;
        }
        let body = "";
        req.on("data", (chunk: Buffer) => (body += chunk.toString()));
        req.on("end", async () => {
          await transport.handlePostMessage(req, res, JSON.parse(body));
        });
        return;
      }

      if (req.method === "GET" && url.pathname === "/") {
        res.writeHead(200, { "Content-Type": "text/plain" }).end(
          `SparkForge MCP Server v${SERVER_VERSION}\n` +
            `SSE endpoint: GET /sse\n` +
            `Message endpoint: POST /message?sessionId=<id>\n` +
            `Tools: ${ALL_TOOLS.length}\n` +
            `Wallet: ${client.hasWallet ? "configured ✓" : "not set (free-tier only)"}\n`
        );
        return;
      }

      res.writeHead(404).end("Not found");
    });

    httpServer.listen(port, () => {
      process.stderr.write(
        `SparkForge MCP Server (SSE) listening on http://localhost:${port}\n` +
          `  ${ALL_TOOLS.length} tools loaded\n` +
          `  Wallet: ${client.hasWallet ? "configured ✓" : "not set — paid endpoints will fail"}\n`
      );
    });
  } else {
    // Default: stdio transport for Claude Desktop, OpenClaw, etc.
    const transport = new StdioServerTransport();
    await server.connect(transport);
    process.stderr.write(
      `SparkForge MCP Server started (stdio)\n` +
        `  ${ALL_TOOLS.length} tools loaded\n` +
        `  Wallet: ${client.hasWallet ? "configured ✓" : "not set — set SPARKFORGE_PRIVATE_KEY for paid endpoints"}\n`
    );
  }
}

main().catch((err) => {
  process.stderr.write(`Fatal error: ${err.message}\n${err.stack}\n`);
  process.exit(1);
});
