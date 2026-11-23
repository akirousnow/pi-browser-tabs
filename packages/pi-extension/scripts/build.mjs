import esbuild from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, "..");
const distDir = path.join(pkgRoot, "dist");

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

// 1. Bundle Pi extension entry (externalizing Pi host virtual modules only)
await esbuild.build({
  entryPoints: [path.join(pkgRoot, "src/index.ts")],
  outfile: path.join(distDir, "index.js"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  sourcemap: true,
  external: [
    "@earendil-works/pi-coding-agent",
    "@earendil-works/pi-tui",
    "@earendil-works/pi-agent-core",
    "@earendil-works/pi-ai",
  ],
  banner: {
    js: 'import { createRequire as __piCreateRequire } from "node:module"; const require = __piCreateRequire(import.meta.url);',
  },
});

// 2. Copy self-contained relay-server CLI bundle alongside dist/index.js
const relayCliBundle = path.resolve(pkgRoot, "../relay-server/dist/cli.bundle.mjs");
if (!fs.existsSync(relayCliBundle)) {
  throw new Error(`Missing relay-server bundle at ${relayCliBundle}. Build @pi-browser-tabs/relay-server first.`);
}
fs.copyFileSync(relayCliBundle, path.join(distDir, "relay-cli.mjs"));

console.log("[pi-extension] built self-contained extension into", distDir);
