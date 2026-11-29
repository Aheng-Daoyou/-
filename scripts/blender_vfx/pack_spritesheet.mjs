#!/usr/bin/env node
/**
 * Packs a directory of transparent PNG frames (frame_0001.png ...) into:
 * 1) A compact WebP sprite sheet (<name>.webp)
 * 2) Metadata JSON (<name>.json)
 * 3) A dark-checkerboard review sheet (<name>_preview.png) for instant visual QA
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const [inputDir, outDir, sheetName, colsArg = '4', fpsArg = '24', blendMode = 'screen'] =
  process.argv.slice(2);

if (!inputDir || !outDir || !sheetName) {
  console.error('Usage: node pack_spritesheet.mjs <inputDir> <outDir> <sheetName> [cols] [fps] [blendMode]');
  process.exit(1);
}

const files = (await fs.readdir(inputDir))
  .filter((f) => /^frame_\d+\.png$/i.test(f))
  .sort();

if (files.length === 0) {
  console.error(`No frame_*.png files found in ${inputDir}`);
  process.exit(1);
}

const firstMeta = await sharp(path.join(inputDir, files[0])).metadata();
const fw = firstMeta.width ?? 512;
const fh = firstMeta.height ?? 512;
const cols = Math.max(1, Number(colsArg));
const rows = Math.ceil(files.length / cols);
const width = cols * fw;
const height = rows * fh;

const composites = files.map((file, idx) => ({
  input: path.join(inputDir, file),
  left: (idx % cols) * fw,
  top: Math.floor(idx / cols) * fh,
}));

await fs.mkdir(outDir, { recursive: true });
const webpPath = path.join(outDir, `${sheetName}.webp`);
const jsonPath = path.join(outDir, `${sheetName}.json`);
const previewPath = path.join(outDir, `${sheetName}_preview.png`);

await sharp({
  create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
})
  .composite(composites)
  .webp({ quality: 86, alphaQuality: 92 })
  .toFile(webpPath);

const meta = {
  id: sheetName,
  sheet: `${sheetName}.webp`,
  frameWidth: fw,
  frameHeight: fh,
  cols,
  rows,
  frameCount: files.length,
  fps: Number(fpsArg),
  blendMode,
};
await fs.writeFile(jsonPath, JSON.stringify(meta, null, 2) + '\n', 'utf8');

// Dark warm obsidian contact-sheet preview (composite full grid first, then scale cleanly!)
const fullPreviewBuf = await sharp({
  create: { width, height, channels: 4, background: { r: 20, g: 16, b: 14, alpha: 1 } },
})
  .composite(composites)
  .png()
  .toBuffer();

await sharp(fullPreviewBuf)
  .resize({ width: Math.min(1280, width) })
  .png()
  .toFile(previewPath);

const stat = await fs.stat(webpPath);
console.log(
  `[PackVFX] ${sheetName}: ${files.length} frames (${cols}x${rows} @ ${fw}x${fh}) -> ${webpPath} (${Math.round(stat.size / 1024)} KB) + ${previewPath}`,
);
