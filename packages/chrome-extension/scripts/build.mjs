import esbuild from "esbuild";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, "..");
const distDir = path.join(pkgRoot, "dist");
const iconsDir = path.join(distDir, "icons");

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(iconsDir, { recursive: true });

// Bundle MV3 background service worker and popup script (self-contained, zero external deps)
await esbuild.build({
  entryPoints: {
    background: path.join(pkgRoot, "src/background.ts"),
    popup: path.join(pkgRoot, "src/popup/popup.ts"),
  },
  outdir: distDir,
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "chrome125",
  sourcemap: true,
});

// Copy manifest and static popup assets
fs.copyFileSync(path.join(pkgRoot, "manifest.json"), path.join(distDir, "manifest.json"));
fs.copyFileSync(path.join(pkgRoot, "src/popup/popup.html"), path.join(distDir, "popup.html"));
fs.copyFileSync(path.join(pkgRoot, "src/popup/popup.css"), path.join(distDir, "popup.css"));

// Generate crisp PNG icons (zero binary dependencies)
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function renderIconPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const r = size * 0.22;

  for (let y = 0; y < size; y += 1) {
    const rowOffset = y * (size * 4 + 1);
    raw[rowOffset] = 0; // filter: None
    for (let x = 0; x < size; x += 1) {
      const px = rowOffset + 1 + x * 4;
      // Rounded square mask
      const dx = Math.max(r - x, 0, x - (size - 1 - r));
      const dy = Math.max(r - y, 0, y - (size - 1 - r));
      const inside = dx * dx + dy * dy <= r * r;
      if (!inside) {
        raw[px] = 0;
        raw[px + 1] = 0;
        raw[px + 2] = 0;
        raw[px + 3] = 0;
        continue;
      }

      // Stylized "pi" / browser-tab glyph in crisp white on sky-indigo gradient
      const nx = x / size;
      const ny = y / size;
      const isTopBar = ny >= 0.24 && ny <= 0.36 && nx >= 0.2 && nx <= 0.8;
      const isLeftLeg = nx >= 0.3 && nx <= 0.42 && ny >= 0.34 && ny <= 0.78;
      const isRightLeg = nx >= 0.58 && nx <= 0.7 && ny >= 0.34 && ny <= 0.78;
      const isGlyph = isTopBar || isLeftLeg || isRightLeg;

      if (isGlyph) {
        raw[px] = 248;
        raw[px + 1] = 250;
        raw[px + 2] = 252;
        raw[px + 3] = 255;
      } else {
        raw[px] = Math.round(14 + nx * 24);
        raw[px + 1] = Math.round(116 + ny * 48);
        raw[px + 2] = Math.round(214 - ny * 24);
        raw[px + 3] = 255;
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw);
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", idat), pngChunk("IEND", Buffer.alloc(0))]);
}

for (const size of [16, 32, 48, 128]) {
  fs.writeFileSync(path.join(iconsDir, `icon${size}.png`), renderIconPng(size));
}

console.log("[chrome-extension] built unpacked MV3 extension into", distDir);
