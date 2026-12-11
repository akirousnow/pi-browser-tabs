#!/usr/bin/env node
/**
 * Manual acceptance run for the MCP entry (not part of CI: it needs a real Chrome with the
 * unpacked extension loaded and at least one authorized tab).
 *
 *   node scripts/smoke.mjs
 *
 * It spawns the built bundle exactly like a host would, drives it over stdio and prints what
 * each tool answered.
 */
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const entry = path.join(root, "packages/mcp/dist/index.mjs");

const child = spawn(process.execPath, [entry], { stdio: ["pipe", "pipe", "pipe"] });

let buffer = "";
let nextId = 1;
const pending = new Map();

child.stdout.on("data", (chunk) => {
  buffer += chunk.toString();
  let index;
  while ((index = buffer.indexOf("\n")) !== -1) {
    const line = buffer.slice(0, index);
    buffer = buffer.slice(index + 1);
    if (!line.trim()) continue;
    const message = JSON.parse(line);
    const resolve = pending.get(message.id);
    if (resolve) {
      pending.delete(message.id);
      resolve(message);
    }
  }
});
child.stderr.on("data", (chunk) => process.stderr.write(`[mcp] ${chunk}`));

function request(method, params) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${method} timed out`)), 30_000);
    pending.set(id, (message) => {
      clearTimeout(timer);
      resolve(message);
    });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
}

function notify(method, params) {
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
}

async function call(name, args = {}) {
  const reply = await request("tools/call", { name, arguments: args });
  if (reply.error) throw new Error(`${name}: ${reply.error.message}`);
  const result = reply.result;
  const text = result.content?.find((item) => item.type === "text")?.text;
  if (result.isError) throw new Error(`${name} failed: ${text}`);
  return text ? JSON.parse(text) : result;
}

function step(label, value) {
  console.log(`\n=== ${label} ===`);
  console.log(typeof value === "string" ? value : JSON.stringify(value, null, 2));
}

let failures = 0;
async function attempt(label, fn) {
  try {
    step(label, await fn());
  } catch (err) {
    failures += 1;
    step(label, `FAILED: ${err.message}`);
  }
}

await request("initialize", {
  protocolVersion: "2025-06-18",
  capabilities: {},
  clientInfo: { name: "smoke", version: "0" },
});
notify("notifications/initialized");

await attempt("my_browser_relay_status", () => call("my_browser_relay_status"));
const listing = await attempt("my_browser_list_tabs", () => call("my_browser_list_tabs", { limit: 10 }));

const firstTab = listing && Array.isArray(listing.tabs) ? listing.tabs.find((tab) => !tab.restricted) : null;
if (!firstTab) {
  step("tab-dependent tools", "SKIPPED: no unrestricted tab is visible to the relay");
} else {
  await attempt("my_browser_resolve_tab", () => call("my_browser_resolve_tab", { tab: firstTab.tabId }));
  await attempt("my_browser_read_tab_text", () =>
    call("my_browser_read_tab_text", { tab: firstTab.tabId, maxChars: 400 }),
  );
  await attempt("my_browser_screenshot", () => call("my_browser_screenshot", { tab: firstTab.tabId }));
}

child.kill();
console.log(failures === 0 ? "\nSMOKE OK" : `\nSMOKE FAILED (${failures} step(s))`);
process.exit(failures === 0 ? 0 : 1);
