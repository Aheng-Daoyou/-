import fs from 'node:fs/promises';
import sharp from 'sharp';

const [, , srcPath, dstPath, widthStr, heightStr] = process.argv;
const targetW = Number(widthStr || 960);
const targetH = Number(heightStr || 1024);

// 严格纯白中性背景判定（绝不使用宽泛 lum >= 216，避免误啃金发、银发、亮肤色与发光武器）
const bgDistThresh = 14;
const bgMaxChroma = 9;
const bgMinChannel = 244;

const { data, info } = await sharp(srcPath)
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });

const w = info.width;
const h = info.height;
const buf = Buffer.from(data);

const samples = [
  [3, 3],
  [w - 4, 3],
  [3, Math.floor(h * 0.2)],
  [w - 4, Math.floor(h * 0.2)],
];
let bgR = 0;
let bgG = 0;
let bgB = 0;
for (const [sx, sy] of samples) {
  const i = (sy * w + sx) * 4;
  bgR += buf[i];
  bgG += buf[i + 1];
  bgB += buf[i + 2];
}
bgR = Math.round(bgR / samples.length);
bgG = Math.round(bgG / samples.length);
bgB = Math.round(bgB / samples.length);

const isBgPixel = (idx) => {
  const i = idx * 4;
  const r = buf[i];
  const g = buf[i + 1];
  const b = buf[i + 2];
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  if (minC < bgMinChannel) return false;
  if (maxC - minC > bgMaxChroma) return false;
  const dr = r - bgR;
  const dg = g - bgG;
  const db = b - bgB;
  const dist = Math.sqrt(dr * dr + dg * dg + db * db);
  return dist <= bgDistThresh;
};

const visited = new Uint8Array(w * h);
const queue = new Int32Array(w * h);
let head = 0;
let tail = 0;
const enqueue = (x, y) => {
  if (x < 0 || x >= w || y < 0 || y >= h) return;
  const idx = y * w + x;
  if (visited[idx]) return;
  if (!isBgPixel(idx)) return;
  visited[idx] = 1;
  queue[tail++] = idx;
};

for (let x = 0; x < w; x++) {
  enqueue(x, 0);
  enqueue(x, h - 1);
}
for (let y = 0; y < h; y++) {
  enqueue(0, y);
  enqueue(w - 1, y);
}

while (head < tail) {
  const idx = queue[head++];
  buf[idx * 4 + 3] = 0;
  const x = idx % w;
  const y = (idx - x) / w;
  enqueue(x + 1, y);
  enqueue(x - 1, y);
  enqueue(x, y + 1);
  enqueue(x, y - 1);
}

// 温和 1px 抗锯齿边缘去白边（仅针对贴近已清除背景的极浅灰白像素）
const alphaCopy = new Uint8Array(w * h);
for (let i = 0; i < w * h; i++) alphaCopy[i] = buf[i * 4 + 3];
let minY = h;
for (let y = 1; y < h - 1; y++) {
  for (let x = 1; x < w - 1; x++) {
    const idx = y * w + x;
    if (alphaCopy[idx] === 0) continue;
    if (y < minY) minY = y;
    let zeroNeighbors = 0;
    if (alphaCopy[idx - 1] === 0) zeroNeighbors++;
    if (alphaCopy[idx + 1] === 0) zeroNeighbors++;
    if (alphaCopy[idx - w] === 0) zeroNeighbors++;
    if (alphaCopy[idx + w] === 0) zeroNeighbors++;
    if (zeroNeighbors > 0) {
      const i = idx * 4;
      const r = buf[i];
      const g = buf[i + 1];
      const b = buf[i + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const dr = r - bgR;
      const dg = g - bgG;
      const db = b - bgB;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);
      if (dist < 32 && maxC - minC <= 18 && minC >= 218) {
        buf[i + 3] = Math.round(buf[i + 3] * (zeroNeighbors >= 2 ? 0.32 : 0.62));
      }
    }
  }
}

const cropTop = Math.max(0, minY - Math.round(h * 0.025));
const cropHeight = Math.max(64, h - cropTop);
const outBuf = await sharp(buf, { raw: { width: w, height: h, channels: 4 } })
  .extract({ left: 0, top: cropTop, width: w, height: cropHeight })
  .resize(targetW, targetH, {
    fit: 'contain',
    position: 'south',
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  })
  .webp({ quality: 92, effort: 5 })
  .toBuffer();

await fs.writeFile(dstPath, outBuf);
