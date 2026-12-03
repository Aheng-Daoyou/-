#!/usr/bin/env node
/**
 * 《卡莱恩编年史》V22 道具/兵甲图标黑方底净除（Unmult）与战斗序列帧双色流光升级
 *
 * 一、图标去黑框
 *   早期 12 枚装备/材料图标（equip_rime_edge_halberd、mat_frost_silk ……）是不带 alpha 的
 *   整幅死黑/深蓝方底，与其余免抠实物图标放在同一行时会出现刺眼的黑方块。
 *   本脚本自动识别「不带 alpha + 四角为不透明深色 + 边框均匀」的图标，从边缘泛洪，
 *   以「死黑底板 → 半透明魔法微光」的方式重建 alpha：底板全透、物体边缘保留 0~92% 的柔和辉光，
 *   并对过渡带做流派色微光染色，落盘为 256×256 RGBA WebP —— UI 无需改一行代码即可统一。
 *
 * 二、战斗 VFX 双色流光
 *   15 套 Blender 几何序列帧原本是灰白寡淡的单色渲染（meanSat 低至 0.000~0.33）。
 *   本脚本按流派色板注入「炽白金核心 + 高饱和外焰 Glow」：
 *   高光区（L→1）收敛为 (255,248,232) 白金，中低亮区映射到流派色并按亮度抬升 alpha，
 *   使翡翠迎击盾、星穹紫陨、赤金破甲、猩红居合、黄铜炮台与手绘技能图标色板完全对齐。
 *
 * 用法：
 *   node scripts/upgrade-icons-and-vfx.mjs                # 图标 + VFX 全量
 *   node scripts/upgrade-icons-and-vfx.mjs --only-icons
 *   node scripts/upgrade-icons-and-vfx.mjs --only-vfx
 *   node scripts/upgrade-icons-and-vfx.mjs --dry-run
 *   npm run upgrade-icons-vfx
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const ICON_DIR = path.join(ROOT, 'src/ui/art/icons');
const VFX_DIR = path.join(ROOT, 'src/ui/vfx/sheets');
const AUDIT_DIR = path.join(ROOT, 'docs/art_audit');
// Blender 原始灰白序列帧留档（保证脚本可重复执行且不会叠加染色）
const ORIGINAL_VFX_DIR = path.join(ROOT, 'output/vfx_originals');

const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run');
const onlyIcons = argv.includes('--only-icons');
const onlyVfx = argv.includes('--only-vfx');
const doIcons = !onlyVfx;
const doVfx = !onlyIcons;

// ---------------- 图标 ----------------
const BG_T1 = 34; // 认定为「死黑底板」的色距上限
const BG_T2 = 90; // 过渡带上限（此区间保留 0~92% 半透明辉光）
const AUDIT_ICONS = [
  'equip_rime_edge_halberd',
  'equip_glacier_star_bow',
  'equip_frost_silk_cloak',
  'equip_vanguard_starsteel_greatsword',
  'mat_frost_silk',
  'mat_froststar_shard',
];

const ACCENT_BY_NAME = {
  halberd: [150, 214, 255],
  bow: [130, 226, 255],
  cloak: [120, 190, 255],
  greatsword: [255, 176, 128],
  amulet: [214, 176, 255],
  staff: [255, 214, 150],
  recurve: [255, 206, 140],
  silk: [128, 208, 255],
  shard: [120, 190, 255],
  core: [150, 200, 255],
  fang: [190, 232, 255],
  astrolabe: [140, 214, 255],
};

function pickAccent(name) {
  for (const [key, color] of Object.entries(ACCENT_BY_NAME)) {
    if (name.includes(key)) return color;
  }
  return [214, 196, 255];
}

async function analyseIcon(buf) {
  const meta = await sharp(buf).metadata();
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width;
  const h = info.height;
  const ring = [];
  const pushRing = (x, y) => {
    const i = (y * w + x) * 4;
    ring.push([data[i], data[i + 1], data[i + 2], data[i + 3]]);
  };
  for (let x = 0; x < w; x += 3) {
    pushRing(x, 0);
    pushRing(x, 1);
    pushRing(x, h - 1);
  }
  for (let y = 0; y < h; y += 3) {
    pushRing(0, y);
    pushRing(1, y);
    pushRing(w - 1, y);
  }
  const opaqueRing = ring.filter((p) => p[3] > 240);
  const solidFrame = opaqueRing.length / ring.length > 0.92;
  const median = (idx) => {
    const arr = opaqueRing.map((p) => p[idx]).sort((a, b) => a - b);
    return arr[Math.floor(arr.length / 2)] ?? 0;
  };
  const bg = [median(0), median(1), median(2)];
  const darkFrame = solidFrame && Math.max(...bg) < 72;
  const comparable = /^(equip_|mat_)/.test(path.parse(info.filename ?? '').name);
  return { w, h, data, bg, darkFrame, solidFrame, hasAlpha: meta.hasAlpha, comparable };
}

async function unboxIcon(file) {
  const src = path.join(ICON_DIR, file);
  const name = path.parse(file).name;
  const buf = await fs.readFile(src);
  const { data, info, bg } = await (async () => {
    const meta = await sharp(buf).metadata();
    const raw = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const w = raw.info.width;
    const h = raw.info.height;
    const ring = [];
    for (let x = 0; x < w; x += 3) {
      for (const y of [0, 1, h - 1]) {
        const i = (y * w + x) * 4;
        ring.push([raw.data[i], raw.data[i + 1], raw.data[i + 2], raw.data[i + 3]]);
      }
    }
    for (let y = 0; y < h; y += 3) {
      for (const x of [0, 1, w - 1]) {
        const i = (y * w + x) * 4;
        ring.push([raw.data[i], raw.data[i + 1], raw.data[i + 2], raw.data[i + 3]]);
      }
    }
    const opaqueRing = ring.filter((p) => p[3] > 240).length ? ring.filter((p) => p[3] > 240) : ring;
    const median = (idx) => {
      const arr = opaqueRing.map((p) => p[idx]).sort((a, b) => a - b);
      return arr[Math.floor(arr.length / 2)] ?? 0;
    };
    return {
      data: raw.data,
      info: { w, h, hasAlpha: meta.hasAlpha },
      bg: [median(0), median(1), median(2)],
    };
  })();

  const { w, h } = info;
  const accent = pickAccent(name);
  const n = w * h;
  const dist = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const dr = data[i * 4] - bg[0];
    const dg = data[i * 4 + 1] - bg[1];
    const db = data[i * 4 + 2] - bg[2];
    dist[i] = Math.sqrt(dr * dr + dg * dg + db * db);
  }

  // 从四边泛洪：只有与画布边缘连通的「暗底板」才被判为背景，物体内部同色区域不会被啃穿
  const visited = new Uint8Array(n);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  const push = (idx) => {
    if (visited[idx]) return;
    if (dist[idx] >= BG_T2) return;
    visited[idx] = 1;
    queue[tail++] = idx;
  };
  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    push(y * w);
    push(y * w + w - 1);
  }
  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) push(idx - 1);
    if (x < w - 1) push(idx + 1);
    if (y > 0) push(idx - w);
    if (y < h - 1) push(idx + w);
  }

  let cleared = 0;
  let feathered = 0;
  const out = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2], a = data[i * 4 + 3];
    out[i * 4] = r;
    out[i * 4 + 1] = g;
    out[i * 4 + 2] = b;
    if (!visited[i]) {
      out[i * 4 + 3] = 255;
      continue;
    }
    const t = Math.max(0, Math.min(1, (dist[i] - BG_T1) / (BG_T2 - BG_T1)));
    const alpha = Math.round(235 * t * t * (3 - 2 * t)); // smoothstep：底板 0 → 边缘 235
    if (alpha === 0) {
      out[i * 4 + 3] = 0;
      cleared++;
    } else {
      // 过渡带做流派微光染色，形成柔和辉光而不是脏灰描边
      const mix = 0.55 * (1 - t);
      out[i * 4] = Math.round(r * (1 - mix) + accent[0] * mix);
      out[i * 4 + 1] = Math.round(g * (1 - mix) + accent[1] * mix);
      out[i * 4 + 2] = Math.round(b * (1 - mix) + accent[2] * mix);
      out[i * 4 + 3] = alpha;
      feathered++;
    }
  }

  const encoded = await sharp(out, { raw: { width: w, height: h, channels: 4 } })
    .webp({ quality: 92, effort: 6, alphaQuality: 100 })
    .toBuffer();
  if (!dryRun) await fs.writeFile(src, encoded);

  // 审计：before（原黑方底）与 after（叠在深底上的透明图）
  const beforeThumb = await sharp(buf).resize(160, 160, { fit: 'contain', background: '#0b0908' }).png().toBuffer();
  const afterThumb = await sharp(encoded)
    .resize(160, 160, { fit: 'contain' })
    .png()
    .toBuffer();
  const afterOnDark = await sharp({ create: { width: 160, height: 160, channels: 3, background: '#1a1712' } })
    .composite([{ input: afterThumb, blend: 'over' }])
    .png()
    .toBuffer();

  return { name, cleared: cleared / n, feathered: feathered / n, beforeThumb, afterOnDark, encodedSize: encoded.length };
}

// ---------------- VFX ----------------
const CORE = [255, 248, 232]; // 炽白金核心
const VFX_PALETTE = {
  vfx_counter_guard: [46, 230, 166], // 翡翠迎击盾
  vfx_starlight_aegis: [64, 226, 190], // 星辉翡翠盾
  vfx_astral_meteor: [150, 108, 255], // 星穹紫陨
  vfx_starfall_salvo: [176, 132, 255],
  vfx_arcanist_bolt: [104, 160, 255], // 星素蓝
  vfx_leyline_converge: [84, 208, 236], // 地脉青
  vfx_leyline_turret: [232, 164, 76], // 黄铜炮台
  vfx_squire_break: [255, 172, 64], // 赤金破甲
  vfx_squire_slash: [255, 198, 104],
  vfx_ironwall_charge: [255, 196, 96], // 赤金冲锋
  vfx_crimson_flurry: [255, 74, 92], // 猩红居合
  vfx_ranger_volley: [122, 226, 138], // 林猎翠羽
  vfx_thorn_snare: [78, 198, 118], // 古森绞杀
  vfx_venom_barrage: [150, 226, 64], // 蚀骨毒雨
  vfx_acid_enchant: [204, 226, 78], // 酸蚀附魔
};

async function retintVfx(file) {
  const src = path.join(VFX_DIR, file);
  const name = path.parse(file).name;
  const palette = VFX_PALETTE[name] ?? [190, 206, 255];
  // 流派色的色相与相对色度
  const pMax = Math.max(...palette) || 1;
  const pMin = Math.min(...palette);
  const paletteSat = (pMax - pMin) / pMax;
  // 幂等性：首次运行把原始灰白序列帧留档，之后一律从留档重算，重复执行不会叠加染色
  const originalPath = path.join(ORIGINAL_VFX_DIR, file);
  let buf;
  try {
    buf = await fs.readFile(originalPath);
  } catch {
    buf = await fs.readFile(src);
    if (!dryRun) {
      await fs.mkdir(ORIGINAL_VFX_DIR, { recursive: true });
      await fs.writeFile(originalPath, buf);
    }
  }
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = info.width * info.height;
  const out = Buffer.alloc(n * 4);
  let sumSat = 0;
  let tinted = 0;
  for (let i = 0; i < n; i++) {
    const a = data[i * 4 + 3];
    if (a === 0) {
      out[i * 4 + 3] = 0;
      continue;
    }
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    const L = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    // 炽白金核心权重：亮度极高且密度极高（alpha 大）的实体才收敛为白金，
    // 半透的边缘辉光全部吃流派外焰色 —— 纯白几何序列帧也能被彻底上色。
    const tL = Math.max(0, Math.min(1, (L - 0.86) / 0.14));
    const tA = Math.max(0, Math.min(1, (a - 60) / 180));
    const core = tL * tL * (3 - 2 * tL) * (tA * tA * (3 - 2 * tA));
    // HSV 方式上色：明度 V 保持原样（绝不压暗），饱和度由流派色与核心权重共同决定
    const sat = Math.min(0.86, paletteSat * 0.92 * (1 - core) + 0.1);
    const v = Math.min(1, L * 1.04);
    // palette 归一化为满明度色相
    const nr0 = (palette[0] / pMax) * 255;
    const ng0 = (palette[1] / pMax) * 255;
    const nb0 = (palette[2] / pMax) * 255;
    // 与白金核心混合
    const tintR = nr0 + (CORE[0] - nr0) * core;
    const tintG = ng0 + (CORE[1] - ng0) * core;
    const tintB = nb0 + (CORE[2] - nb0) * core;
    // HSV→RGB：H 取自 palette 色，S 已算好，V 取原始亮度
    const mx0 = Math.max(nr0, ng0, nb0);
    const mn0 = Math.min(nr0, ng0, nb0);
    const hue = hsvHue(nr0, ng0, nb0, mx0, mn0);
    const [hr, hg, hb] = hueToRgb(hue, sat, v);
    // 核心区保留白金色相（色相偏移到暖白）
    const cr = Math.min(255, Math.round(hr + (tintR - hr) * (core * 0.35)));
    const cg = Math.min(255, Math.round(hg + (tintG - hg) * (core * 0.35)));
    const cb = Math.min(255, Math.round(hb + (tintB - hb) * (core * 0.35)));
    out[i * 4] = cr;
    out[i * 4 + 1] = cg;
    out[i * 4 + 2] = cb;
    // 辉光存在感：低亮薄雾适度抬升，高亮核心封顶
    out[i * 4 + 3] = Math.min(255, Math.round(a * (1.08 + 0.3 * (1 - L))));
    const mx = Math.max(cr, cg, cb);
    const mn = Math.min(cr, cg, cb);
    sumSat += mx === 0 ? 0 : (mx - mn) / mx;
    tinted++;
  }
  const encoded = await sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } })
    .webp({ quality: 90, effort: 6, alphaQuality: 100 })
    .toBuffer();
  if (!dryRun) await fs.writeFile(src, encoded);
  return {
    name,
    meanSat: tinted > 0 ? sumSat / tinted : 0,
    beforeKB: Math.round(buf.length / 1024),
    afterKB: Math.round(encoded.length / 1024),
    palette,
    encoded,
  };
}

function hsvHue(r, g, b, mx, mn) {
  const d = mx - mn;
  if (d === 0) return 0;
  let h;
  if (mx === r) h = ((g - b) / d) % 6;
  else if (mx === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h *= 60;
  return (h + 360) % 360;
}

function hueToRgb(h, s, v) {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

// ---------------- 审计拼图 ----------------
async function buildIconSheet(rows) {
  const cell = 168;
  const labelH = 22;
  const cols = 6;
  const sheetRows = Math.ceil(rows.length / cols);
  const width = cols * cell;
  const height = sheetRows * (cell * 2 + labelH * 2);
  const composites = [];
  rows.slice(0, cols * sheetRows).forEach((row, idx) => {
    const col = idx % cols;
    const line = Math.floor(idx / cols);
    const left = col * cell;
    const top = line * (cell * 2 + labelH * 2) + labelH;
    composites.push({ input: row.beforeThumb, left, top });
    composites.push({ input: row.afterOnDark, left, top: top + cell + labelH });
    composites.push({
      input: Buffer.from(
        `<svg width="${cell}" height="${labelH}" xmlns="http://www.w3.org/2000/svg"><text x="4" y="15" font-family="Georgia,serif" font-size="12" fill="#d8b673">${row.name.replace(/^(equip_|mat_)/, '')}</text></svg>`,
      ),
      left,
      top: top - labelH,
    });
    composites.push({
      input: Buffer.from(
        `<svg width="${cell}" height="${labelH}" xmlns="http://www.w3.org/2000/svg"><text x="4" y="15" font-family="Georgia,serif" font-size="11" fill="#9fb8c8">BEFORE ▲ / AFTER ▼ · 透明底</text></svg>`,
      ),
      left,
      top: top + cell - labelH + 4,
    });
  });
  return sharp({ create: { width, height, channels: 3, background: '#0b0908' } })
    .composite(composites)
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer();
}

async function buildVfxSheet(rows) {
  const cell = 320;
  const labelH = 22;
  const pick = ['vfx_counter_guard', 'vfx_starlight_aegis', 'vfx_astral_meteor', 'vfx_squire_break', 'vfx_crimson_flurry', 'vfx_leyline_turret'];
  const selected = rows.filter((r) => pick.includes(r.name));
  const width = cell * selected.length;
  const height = labelH + cell + labelH + cell + 6;
  const composites = [];
  selected.forEach((row, idx) => {
    const left = idx * cell;
    composites.push({ input: row.beforeThumb, left, top: labelH });
    composites.push({ input: row.afterThumb, left, top: labelH + cell + labelH });
    composites.push({
      input: Buffer.from(
        `<svg width="${cell}" height="${labelH}" xmlns="http://www.w3.org/2000/svg"><rect width="${cell}" height="${labelH}" fill="#0b0908"/><text x="10" y="15" font-family="Georgia,serif" font-size="12" letter-spacing="1.6" fill="#d8b673">${row.name.replace('vfx_', '').toUpperCase()}</text></svg>`,
      ),
      left,
      top: 0,
    });
    composites.push({
      input: Buffer.from(
        `<svg width="${cell}" height="${labelH}" xmlns="http://www.w3.org/2000/svg"><text x="10" y="15" font-family="Georgia,serif" font-size="11" fill="#9fb8c8">BEFORE ▲ 灰白几何 / AFTER ▼ 白金核心+流派外焰</text></svg>`,
      ),
      left,
      top: labelH + cell,
    });
  });
  return sharp({ create: { width, height, channels: 3, background: '#0b0908' } })
    .composite(composites)
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer();
}

async function main() {
  await fs.mkdir(AUDIT_DIR, { recursive: true });
  const report = { generatedAt: new Date().toISOString(), dryRun, icons: [], vfx: [] };

  if (doIcons) {
    const files = (await fs.readdir(ICON_DIR)).filter((f) => /\.webp$/i.test(f)).sort();
    const rows = [];
    for (const file of files) {
      const name = path.parse(file).name;
      const probe = await analyseIcon(await fs.readFile(path.join(ICON_DIR, file)));
      // 仅处理「装备/材料 + 无 alpha + 死黑方底」的图标，技能图标自带铭牌画框不动
      if (!probe.hasAlpha && probe.darkFrame && /^(equip_|mat_)/.test(name)) {
        const result = await unboxIcon(file);
        rows.push(result);
        report.icons.push({
          name,
          clearedPct: +(result.cleared * 100).toFixed(1),
          featheredPct: +(result.feathered * 100).toFixed(1),
          kb: Math.round(result.encodedSize / 1024),
        });
        console.log(
          `[ICON] ${name.padEnd(38)} 死黑底板净除 ${(result.cleared * 100).toFixed(1)}% / 边缘微光 ${(result.feathered * 100).toFixed(1)}% → ${Math.round(result.encodedSize / 1024)}KB`,
        );
      }
    }
    if (rows.length > 0) {
      const auditRows = [
        ...rows.filter((r) => AUDIT_ICONS.includes(r.name)),
        ...rows.filter((r) => !AUDIT_ICONS.includes(r.name)),
      ];
      const sheet = await buildIconSheet(auditRows);
      await fs.writeFile(path.join(AUDIT_DIR, '02_icons_unboxed_unified.jpg'), sheet);
      console.log(`[AUDIT] docs/art_audit/02_icons_unboxed_unified.jpg (${(sheet.length / 1024).toFixed(0)} KB)`);
    }
  }

  if (doVfx) {
    const files = (await fs.readdir(VFX_DIR)).filter((f) => /\.webp$/i.test(f)).sort();
    const rows = [];
    for (const file of files) {
      const name = path.parse(file).name;
      // 注意：必须先把原图读成 Buffer 再交给 sharp，否则 libvips 的 Windows 句柄会锁住同一路径导致回写失败
      const original = await fs.readFile(path.join(VFX_DIR, file));
      const before = await sharp(original).resize(320, 320, { fit: 'contain', background: '#0b0908' }).png().toBuffer();
      const result = await retintVfx(file);
      const after = await sharp(result.encoded).resize(320, 320, { fit: 'contain', background: '#0b0908' }).png().toBuffer();
      rows.push({ ...result, beforeThumb: before, afterThumb: after });
      report.vfx.push({
        name,
        meanSatAfter: +result.meanSat.toFixed(3),
        beforeKB: result.beforeKB,
        afterKB: result.afterKB,
      });
      console.log(
        `[VFX]  ${name.padEnd(26)} meanSat→${result.meanSat.toFixed(3)}  rgb(${result.palette.join(',')})  ${result.beforeKB}KB → ${result.afterKB}KB`,
      );
    }
    const sheet = await buildVfxSheet(rows);
    await fs.writeFile(path.join(AUDIT_DIR, '03_vfx_painterly_glow.jpg'), sheet);
    console.log(`[AUDIT] docs/art_audit/03_vfx_painterly_glow.jpg (${(sheet.length / 1024).toFixed(0)} KB)`);
  }

  await fs.writeFile(path.join(AUDIT_DIR, 'icons_vfx_report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(
    `\n[SUMMARY] 图标 ${report.icons.length} 枚去黑方底 · VFX ${report.vfx.length} 套双色流光${dryRun ? '（dry-run，未落盘）' : ''}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
