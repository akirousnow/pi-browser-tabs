import esbuild from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, "..");
const distDir = path.join(pkgRoot, "dist");

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

// One self-contained file: every host's MCP config can point at dist/index.mjs and nothing else.
await esbuild.build({
  entryPoints: [path.join(pkgRoot, "src/index.ts")],
  outfile: path.join(distDir, "index.mjs"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  sourcemap: true,
  banner: {
    js: 'import { createRequire as __createRequire } from "node:module"; const require = __createRequire(import.meta.url);',
  },
});

// The daemon is shared with the Pi extension, so this package ships the same CLI bundle it
// spawns when no relay is running yet.
const relayCliBundle = path.resolve(pkgRoot, "../relay-server/dist/cli.bundle.mjs");
if (!fs.existsSync(relayCliBundle)) {
  throw new Error(`Missing relay-server bundle at ${relayCliBundle}. Build @pi-browser-tabs/relay-server first.`);
}
fs.copyFileSync(relayCliBundle, path.join(distDir, "relay-cli.mjs"));

console.log("[mcp] built", path.join(distDir, "index.mjs"));
