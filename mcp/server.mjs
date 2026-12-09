#!/usr/bin/env node
/**
 * Zero-dependency stdio MCP Bridge for Personal Working Console.
 * Runs locally alongside Hermes / Claude / Cursor on your Mac and forwards
 * MCP tool calls securely over HTTP/HTTPS to your NAS console (/api/mcp).
 *
 * Environment variables:
 *   CONSOLE_URL   - Base URL of your NAS console (e.g. https://console.example.com)
 *   CONSOLE_TOKEN - Bearer API token created in the Agent Bridge page (pwc_...)
 */

import readline from "node:readline";

const CONSOLE_URL = (process.env.CONSOLE_URL || "http://localhost:3000").replace(
  /\/+$/,
  ""
);
const CONSOLE_TOKEN = process.env.CONSOLE_TOKEN || "";

try {
  const parsedUrl = new URL(CONSOLE_URL);
  const host = parsedUrl.hostname.toLowerCase();
  const isLoopback =
    host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
  if (parsedUrl.protocol === "http:" && !isLoopback && CONSOLE_TOKEN) {
    console.error(
      `[personal-console-mcp] WARNING: Sending CONSOLE_TOKEN over cleartext http:// (${CONSOLE_URL}). Use https:// for public NAS access.`
    );
  }
} catch {
  console.error(`[personal-console-mcp] WARNING: Invalid CONSOLE_URL: ${CONSOLE_URL}`);
}

async function forwardToNas(message) {
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  };
  if (CONSOLE_TOKEN) {
    headers["Authorization"] = `Bearer ${CONSOLE_TOKEN}`;
  }

  const res = await fetch(`${CONSOLE_URL}/api/mcp`, {
    method: "POST",
    headers,
    body: JSON.stringify(message),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const text = (await res.text().catch(() => res.statusText)).slice(0, 500);
    throw new Error(`Console HTTP ${res.status}: ${text}`);
  }

  if (res.status === 202 || res.status === 204) {
    return null;
  }

  const contentType = res.headers.get("content-type") || "";
  const text = await res.text();
  if (!text) return null;
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new Error(`Unexpected response content-type: ${contentType}`);
  }
  return JSON.parse(text);
}

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;

  let req;
  try {
    req = JSON.parse(trimmed);
  } catch {
    process.stdout.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "Invalid JSON" },
      }) + "\n"
    );
    return;
  }

  if (!req || typeof req !== "object" || Array.isArray(req)) {
    process.stdout.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id: null,
        error: { code: -32600, message: "Invalid Request" },
      }) + "\n"
    );
    return;
  }

  // Per JSON-RPC 2.0, messages without an `id` are notifications and expect no response
  const isNotification =
    req.id === undefined ||
    (typeof req.method === "string" && req.method.startsWith("notifications/"));

  try {
    const rpcResponse = await forwardToNas(req);
    if (!isNotification && rpcResponse !== null) {
      process.stdout.write(JSON.stringify(rpcResponse) + "\n");
    }
  } catch (err) {
    if (!isNotification) {
      process.stdout.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: req.id ?? null,
          error: {
            code: -32000,
            message: err instanceof Error ? err.message : String(err),
          },
        }) + "\n"
      );
    }
  }
});
