// MCP host side: reads mcp.config.json, starts each server over stdio, discovers its tools.
// The agent reaches job data ONLY through this client. Adding a server = adding a config entry.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { z } from 'zod';
import { logger } from '../utils/logger.js';

const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CONFIG_PATH = path.join(SERVER_ROOT, 'mcp.config.json');
const TOOL_CALL_TIMEOUT_MS = 45_000;

const configSchema = z.object({
  servers: z
    .array(
      z.object({
        name: z.string().regex(/^[a-z0-9-]+$/),
        description: z.string().optional(),
        command: z.string().min(1),
        args: z.array(z.string()).default([]),
        envKeys: z.array(z.string()).default([]),
      }),
    )
    .min(1),
});

let registryPromise = null;

async function loadConfig() {
  const raw = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  return configSchema.parse(raw).servers;
}

// Only the variables a server declares are passed to it (plus PATH so `node` resolves).
function serverEnv(envKeys) {
  const env = { PATH: process.env.PATH ?? '' };
  for (const key of envKeys) {
    if (process.env[key] !== undefined) env[key] = process.env[key];
  }
  return env;
}

async function connectServer(entry) {
  const transport = new StdioClientTransport({
    command: entry.command === 'node' ? process.execPath : entry.command,
    args: entry.args,
    cwd: SERVER_ROOT,
    env: serverEnv(entry.envKeys),
    stderr: 'pipe',
  });
  // Surface server logs (they never contain secrets) without mixing them into stdout.
  transport.stderr?.on('data', (chunk) => logger.debug(`[mcp:${entry.name}] ${String(chunk).trim()}`));

  const client = new Client({ name: 'job-agent-host', version: '1.0.0' });
  await client.connect(transport);
  const { tools } = await client.listTools();
  logger.info(`MCP server "${entry.name}" connected`, { tools: tools.map((t) => t.name) });

  // If the process dies, drop the cached registry so the next run reconnects.
  client.onclose = () => {
    logger.warn(`MCP server "${entry.name}" disconnected`);
    registryPromise = null;
  };

  return { name: entry.name, client, tools };
}

async function buildRegistry() {
  const entries = await loadConfig();
  const servers = await Promise.all(entries.map(connectServer));

  const toolIndex = new Map(); // tool name → { server, tool }
  for (const server of servers) {
    for (const tool of server.tools) {
      if (toolIndex.has(tool.name)) throw new Error(`Duplicate MCP tool name "${tool.name}"`);
      toolIndex.set(tool.name, { server, tool });
    }
  }

  return {
    // [{ name, description, inputSchema, serverName }]
    tools: [...toolIndex.values()].map(({ server, tool }) => ({
      name: tool.name,
      description: tool.description ?? '',
      inputSchema: tool.inputSchema,
      serverName: server.name,
    })),

    serverOf: (toolName) => toolIndex.get(toolName)?.server.name ?? null,

    // Returns the raw MCP CallToolResult ({ content, isError }).
    async callTool(name, args, { signal } = {}) {
      const entry = toolIndex.get(name);
      if (!entry) return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: `Unknown tool "${name}"` }) }] };
      return entry.server.client.callTool({ name, arguments: args }, undefined, { signal, timeout: TOOL_CALL_TIMEOUT_MS });
    },

    async close() {
      await Promise.allSettled(servers.map((s) => s.client.close()));
    },
  };
}

// Shared, lazily connected registry (MCP clients handle concurrent requests).
export function getMcpRegistry() {
  if (!registryPromise) {
    registryPromise = buildRegistry().catch((err) => {
      registryPromise = null;
      throw err;
    });
  }
  return registryPromise;
}

export async function closeMcpRegistry() {
  if (!registryPromise) return;
  const registry = await registryPromise.catch(() => null);
  registryPromise = null;
  await registry?.close();
}

// Extracts the JSON payload from an MCP text result.
export function parseToolResult(result) {
  const text = result?.content?.find((c) => c.type === 'text')?.text ?? '';
  try {
    return { isError: Boolean(result?.isError), data: JSON.parse(text) };
  } catch {
    return { isError: Boolean(result?.isError), data: { error: text.slice(0, 500) || 'Empty tool result' } };
  }
}
