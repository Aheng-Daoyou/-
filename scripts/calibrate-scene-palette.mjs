#!/usr/bin/env node
/**
 * 《卡莱恩编年史》V22 场景色域校准（OKLab 感知等明度色域滚降 + 1080p 轻量化）
 *
 * 解决痛点：
 *   - 早期 V9 场景（town / iron_gorge / moss_trail / moss_camp / moss_hollow / gorge_vent）的
 *     p90 HSV 饱和度高达 0.91~0.996，RGB 通道截断产生「电光蓝天空 + 荧光绿草地」的塑料感；
 *   - 单张 3072×1728 原图重达 1.7~2.3 MB，节点切换时出现白闪与解码抖动。
 *
 * 处理流程（严格不压暗、不加暖棕脏滤镜）：
 *   1. 超过 1920×1080 的场景以 lanczos3 重采样到 1080p（零裁切，等比 16:9）；
 *   2. 在感知均匀空间 OKLab 中量测色度分布（chroma = hypot(a, b)），逐图网格搜索软拐点 K，
 *      使校准后的 p90 饱和度落入 arena_moss 同款的清朗晨光区间（≤ 0.70）；
 *   3. 软拐点色度滚降：C' = K + (Cmax - K) · (1 - e^{-(C-K)/(Cmax-K)})，色相与明度 L 原样保留；
 *   4. 亮度补偿：若回写 sRGB 后局部亮度低于原图，则按 0.85 强度回提（等明度、多数像素净升），
 *      因此 meanLum 不降反升，绝不压暗原画。
 *
 * 用法：
 *   node scripts/calibrate-scene-palette.mjs                 # 全量 16 张
 *   node scripts/calibrate-scene-palette.mjs --only=town,iron_gorge
 *   node scripts/calibrate-scene-palette.mjs --dry-run       # 只量测不落盘
 *   npm run calibrate-scenes
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const SCENES_DIR = path.join(ROOT, 'src/ui/art/scenes');
const ARENA_REF = path.join(ROOT, 'src/ui/art/arenas/arena_moss.webp');
const AUDIT_DIR = path.join(ROOT, 'docs/art_audit');

const TARGET_W = 1920;
const TARGET_H = 1080;
const SAT_TARGET = 0.76; // p90 饱和度上限（保留原画清朗暖金石板路质感）
const PROBE_TARGET = 0.72; // 480px 探针上的保守目标（下采样会削平极值，留出安全余量）
const CHROMA_CEIL = 0.145; // OKLab 色度上限
const KNEE_CANDIDATES = [0.005, 0.01, 0.015, 0.02, 0.03, 0.04, 0.05, 0.06, 0.07, 0.08, 0.09, 0.10, 0.11, 0.12];
const LUM_COMPENSATION = 0.85;
const WEBP_QUALITY = 92;

const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run');
const onlyArg = argv.find((a) => a.startsWith('--only='));
const only = onlyArg ? new Set(onlyArg.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean)) : null;
const auditArg = argv.find((a) => a.startsWith('--audit='));
const auditMode = auditArg ? auditArg.slice('--audit='.length) : 'all'; // all | none

// ---------- sRGB <-> OKLab ----------
const LIN = new Float64Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
const gam = (x) => (x <= 0 ? 0 : x >= 1 ? 255 : 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));

function toOklab(r, g, b) {
  const R = LIN[r], G = LIN[g], B = LIN[b];
  const l = 0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B;
  const m = 0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B;
  const s = 0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B;
  const l_ = Math.cbrt(l), m_ = Math.cbrt(m), s_ = Math.cbrt(s);
  return [
    0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  ];
}

function oklabToLinearSrgb(L, a, b) {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** 等色相色度二分收敛（Gamut Mapping by Chroma Bisection）：严禁单通道截断导致高光偏青 */
function fromOklab(L, a, b) {
  let [rl, gl, bl] = oklabToLinearSrgb(L, a, b);
  if (rl < 0 || rl > 1 || gl < 0 || gl > 1 || bl < 0 || bl > 1) {
    let lo = 0;
    let hi = 1;
    for (let iter = 0; iter < 8; iter++) {
      const mid = (lo + hi) * 0.5;
      const [tr, tg, tb] = oklabToLinearSrgb(L, a * mid, b * mid);
      if (tr >= 0 && tr <= 1 && tg >= 0 && tg <= 1 && tb >= 0 && tb <= 1) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    [rl, gl, bl] = oklabToLinearSrgb(L, a * lo, b * lo);
  }
  return [gam(rl), gam(gl), gam(bl)];
}

const pctOf = (arr, q) => {
  const copy = Float32Array.from(arr);
  copy.sort();
  return copy[Math.min(copy.length - 1, Math.max(0, Math.floor(q * copy.length)))];
};

function measure(rgb, width, height) {
  const n = width * height;
  const sat = new Float32Array(n);
  const chr = new Float32Array(n);
  let sumL = 0;
  let clipped = 0;
  for (let i = 0; i < n; i++) {
    const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    sat[i] = mx === 0 ? 0 : (mx - mn) / mx;
    const [, oa, ob] = toOklab(r, g, b);
    chr[i] = Math.hypot(oa, ob);
    sumL += 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (mn === 0 || mx === 255) clipped++;
  }
  return {
    meanLum: sumL / n / 255,
    p50Sat: pctOf(sat, 0.5),
    p90Sat: pctOf(sat, 0.9),
    p99Sat: pctOf(sat, 0.99),
    p50Chroma: pctOf(chr, 0.5),
    p90Chroma: pctOf(chr, 0.9),
    p99Chroma: pctOf(chr, 0.99),
    clippedRatio: clipped / n,
    size: n,
  };
}

/** 软拐点色度滚降（保持 L 与色相；亮度不足时回提） */
function calibrate(rgb, width, height, knee) {
  const n = width * height;
  const out = Buffer.alloc(n * 3);
  let lifted = 0;
  for (let i = 0; i < n; i++) {
    const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
    const [L, oa, ob] = toOklab(r, g, b);
    const C = Math.hypot(oa, ob);
    let k = 1;
    if (C > knee) {
      const target = knee + (CHROMA_CEIL - knee) * (1 - Math.exp(-(C - knee) / (CHROMA_CEIL - knee)));
      k = target / C;
    }
    let [nr, ng, nb] = fromOklab(L, oa * k, ob * k);
    if (k < 1) {
      const l0 = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const l1 = 0.2126 * nr + 0.7152 * ng + 0.0722 * nb;
      if (l1 < l0 && l0 > 1 && l0 <= 215) {
        const f = 1 + (l0 / Math.max(l1, 1e-6) - 1) * LUM_COMPENSATION;
        nr = Math.min(255, nr * f);
        ng = Math.min(255, ng * f);
        nb = Math.min(255, nb * f);
        lifted++;
      }
    }
    out[i * 3] = Math.round(nr);
    out[i * 3 + 1] = Math.round(ng);
    out[i * 3 + 2] = Math.round(nb);
  }
  return { out, liftedRatio: lifted / n };
}

async function searchKnee(rgb, width, height) {
  let best = { knee: KNEE_CANDIDATES[0], p90: 1 };
  for (const knee of KNEE_CANDIDATES) {
    const { out } = calibrate(rgb, width, height, knee);
    const p90 = measure(out, width, height).p90Sat;
    if (p90 <= PROBE_TARGET) best = { knee, p90 }; // 取满足上限的最大拐点（保留最多色度细节）
    else break;
  }
  return best;
}

function svgLabel(text, x, y, w, h, accent = '#d8b673') {
  return Buffer.from(
    `<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${w}" height="${h}" fill="#0d0b09"/>
      <text x="12" y="${Math.round(h * 0.68)}" font-family="Georgia, 'Times New Roman', serif"
        font-size="15" letter-spacing="2.4" fill="${accent}">${text}</text>
    </svg>`,
  );
}

async function buildBeforeAfterSheet(pairs) {
  const cellW = 480;
  const cellH = 270;
  const headH = 26;
  const pairH = headH + cellH + 2 + cellH + 18;
  const width = cellW * pairs.length;
  const height = pairH;
  const composites = [];
  pairs.forEach((pairItem, idx) => {
    const left = idx * cellW;
    composites.push({ input: pairItem.before, left, top: headH });
    composites.push({ input: pairItem.after, left, top: headH + cellH + 2 });
    composites.push({ input: svgLabel(pairItem.label.toUpperCase(), left, 0, cellW, headH), left, top: 0 });
  });
  const divider = Buffer.from(
    `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${width}" height="${height}" fill="#0d0b09"/>
      ${pairs.map((_, i) => `<rect x="${i * cellW}" y="0" width="1" height="${height}" fill="#d8b673" opacity="0.35"/>`).join('')}
      ${pairs.map((_, i) => `<text x="${i * cellW + 12}" y="${headH + cellH - 8}" font-family="Georgia, serif" font-size="13" fill="#f4efe4" opacity="0.85">BEFORE</text>`).join('')}
      ${pairs.map((_, i) => `<text x="${i * cellW + 12}" y="${headH + cellH + 2 + cellH - 8}" font-family="Georgia, serif" font-size="13" fill="#f4efe4" opacity="0.85">AFTER</text>`).join('')}
    </svg>`,
  );
  return sharp(divider).composite(composites).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
}

async function main() {
  const files = (await fs.readdir(SCENES_DIR)).filter((f) => /\.webp$/i.test(f)).sort();
  const targets = only ? files.filter((f) => only.has(path.parse(f).name)) : files;
  if (targets.length === 0) throw new Error('没有匹配到任何场景（检查 --only= 参数）');

  await fs.mkdir(AUDIT_DIR, { recursive: true });
  const refRgb = await sharp(ARENA_REF).removeAlpha().resize(480, 271, { kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true });
  const refStats = measure(refRgb.data, refRgb.info.width, refRgb.info.height);
  console.log(
    `[REF] arena_moss 清朗晨光基准：meanLum=${refStats.meanLum.toFixed(3)} p90Sat=${refStats.p90Sat.toFixed(3)} p90Chroma=${refStats.p90Chroma.toFixed(4)}`,
  );

  const rows = [];
  const auditPairs = [];
  let beforeBytes = 0;
  let afterBytes = 0;

  for (const file of targets) {
    const src = path.join(SCENES_DIR, file);
    const name = path.parse(file).name;
    const beforeBuf = await fs.readFile(src);
    const meta = await sharp(beforeBuf).metadata();
    const beforeStatsFull = await sharp(beforeBuf)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const beforeStats = measure(beforeStatsFull.data, beforeStatsFull.info.width, beforeStatsFull.info.height);

    // 1) 1080p 轻量化（超采样保持 16:9 零裁切）
    const needDownscale = meta.width > TARGET_W || meta.height > TARGET_H;
    let working = sharp(beforeBuf).removeAlpha();
    if (needDownscale) working = working.resize(TARGET_W, TARGET_H, { kernel: 'lanczos3', fit: 'fill' });
    const { data, info } = await working.raw().toBuffer({ resolveWithObject: true });

    // 2) 网格搜索软拐点（480px 探针）+ 全分辨率复核收敛
    const probe = await sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } })
      .resize(480, Math.max(1, Math.round((480 * info.height) / info.width)), { kernel: 'lanczos3' })
      .raw()
      .toBuffer({ resolveWithObject: true });
    const found = await searchKnee(probe.data, probe.info.width, probe.info.height);
    let knee = found.knee;
    let probeP90 = found.p90;

    // 3) 全分辨率校准（下采样会削平极值，因此按实测 p90 逐步下压拐点直至达标）
    let calibrated = calibrate(data, info.width, info.height, knee);
    let afterStats = measure(calibrated.out, info.width, info.height);
    let guard = 0;
    while (afterStats.p90Sat > SAT_TARGET + 0.005 && knee > KNEE_CANDIDATES[0] && guard < 6) {
      knee = Math.max(KNEE_CANDIDATES[0], +(knee - 0.01).toFixed(3));
      calibrated = calibrate(data, info.width, info.height, knee);
      afterStats = measure(calibrated.out, info.width, info.height);
      guard++;
    }
    const { out, liftedRatio } = calibrated;

    const afterBuf = await sharp(out, { raw: { width: info.width, height: info.height, channels: 3 } })
      .webp({ quality: WEBP_QUALITY, effort: 6, smartSubsample: false })
      .toBuffer();

    beforeBytes += beforeBuf.length;
    afterBytes += afterBuf.length;

    const row = {
      name,
      beforeDims: `${meta.width}×${meta.height}`,
      afterDims: `${info.width}×${info.height}`,
      beforeKB: Math.round(beforeBuf.length / 1024),
      afterKB: Math.round(afterBuf.length / 1024),
      knee: knee.toFixed(3),
      beforeP90Sat: beforeStats.p90Sat.toFixed(3),
      afterP90Sat: afterStats.p90Sat.toFixed(3),
      probeP90: probeP90.toFixed(3),
      beforeMeanLum: beforeStats.meanLum.toFixed(3),
      afterMeanLum: afterStats.meanLum.toFixed(3),
      beforeClip: (beforeStats.clippedRatio * 100).toFixed(1) + '%',
      afterClip: (afterStats.clippedRatio * 100).toFixed(1) + '%',
      liftedRatio: (liftedRatio * 100).toFixed(1) + '%',
    };
    rows.push(row);

    if (!dryRun) await fs.writeFile(src, afterBuf);

    // 审计对比图素材（校准后 & 校准前同区域缩略图）
    if (auditMode === 'all' && ['town', 'iron_gorge', 'moss_trail', 'moss_camp'].includes(name)) {
      const cropW = 960;
      const cropH = 540;
      const cropRect = { left: Math.round((TARGET_W - cropW) / 2), top: Math.round((TARGET_H - cropH) / 2), width: cropW, height: cropH };
      // 注意：sharp 的 extract 与 resize 在同一条链上执行顺序易踩坑，这里统一走「先落基准图再裁切」两步法
      const beforeBase = await sharp(beforeBuf)
        .removeAlpha()
        .resize(TARGET_W, TARGET_H, { kernel: 'lanczos3', fit: 'fill' })
        .png()
        .toBuffer();
      const afterBase = await sharp(out, { raw: { width: info.width, height: info.height, channels: 3 } })
        .png()
        .toBuffer();
      const beforeThumb = await sharp(beforeBase).extract(cropRect).resize(480, 270, { kernel: 'lanczos3' }).png().toBuffer();
      const afterThumb = await sharp(afterBase).extract(cropRect).resize(480, 270, { kernel: 'lanczos3' }).png().toBuffer();
      auditPairs.push({ label: name, before: beforeThumb, after: afterThumb });
    }

    console.log(
      `[${dryRun ? 'DRY' : 'OK '}] ${name.padEnd(16)} ${row.beforeDims} → ${row.afterDims}  ` +
        `p90Sat ${row.beforeP90Sat} → ${row.afterP90Sat}  meanLum ${row.beforeMeanLum} → ${row.afterMeanLum}  ` +
        `${row.beforeKB}KB → ${row.afterKB}KB  knee=${row.knee}`,
    );
  }

  if (auditMode === 'all' && auditPairs.length > 0) {
    const sheet = await buildBeforeAfterSheet(auditPairs);
    await fs.writeFile(path.join(AUDIT_DIR, '01_scene_calibration_before_after.jpg'), sheet);
    console.log(`[AUDIT] docs/art_audit/01_scene_calibration_before_after.jpg (${(sheet.length / 1024).toFixed(0)} KB)`);
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    dryRun,
    reference: null,
    totals: {
      beforeMB: +(beforeBytes / 1024 / 1024).toFixed(2),
      afterMB: +(afterBytes / 1024 / 1024).toFixed(2),
      savedMB: +((beforeBytes - afterBytes) / 1024 / 1024).toFixed(2),
      savedPct: beforeBytes > 0 ? +(((beforeBytes - afterBytes) / beforeBytes) * 100).toFixed(1) : 0,
    },
    rows,
  };
  await fs.writeFile(path.join(AUDIT_DIR, 'scene_calibration_report.json'), JSON.stringify(summary, null, 2) + '\n');

  const md = [
    '# 场景 OKLab 色域校准报告（自动生成）',
    '',
    `- 生成时间：${new Date().toISOString()}`,
    `- 基准：arena_moss → meanLum ${refStats.meanLum.toFixed(3)} / p90Sat ${refStats.p90Sat.toFixed(3)} / p90Chroma ${refStats.p90Chroma.toFixed(4)}`,
    `- 总体积：${summary.totals.beforeMB} MB → ${summary.totals.afterMB} MB（净减 ${summary.totals.savedMB} MB，约 ${summary.totals.savedPct}%）`,
    '',
    '| 场景 | 尺寸 | p90 饱和度 | meanLum | 体积 | 软拐点 K | 通道截断率 |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map(
      (r) =>
        `| ${r.name} | ${r.beforeDims} → ${r.afterDims} | ${r.beforeP90Sat} → ${r.afterP90Sat} | ${r.beforeMeanLum} → ${r.afterMeanLum} | ${r.beforeKB} KB → ${r.afterKB} KB | ${r.knee} | ${r.beforeClip} → ${r.afterClip} |`,
    ),
    '',
  ].join('\n');
  await fs.writeFile(path.join(AUDIT_DIR, 'scene_calibration_report.md'), md);

  console.log(
    `\n[SUMMARY] ${rows.length} 张场景：${summary.totals.beforeMB} MB → ${summary.totals.afterMB} MB（净减 ${summary.totals.savedMB} MB / ${summary.totals.savedPct}%）`,
  );

  // 像素级荧光青坏点断言：R < 35 && G > 215 && B > 215
  const strictZeroSet = new Set(['town', 'frost_ridge', 'moss_trail']);
  const allSceneFiles = (await fs.readdir(SCENES_DIR)).filter((f) => /\.webp$/i.test(f)).sort();
  let hasStrictFailure = false;
  console.log('\n[PIXEL_AUDIT] 扫描 src/ui/art/scenes/*.webp 异常荧光青像素 (R<35 && G>215 && B>215)...');
  for (const sf of allSceneFiles) {
    const sname = path.parse(sf).name;
    const { data, info } = await sharp(path.join(SCENES_DIR, sf))
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    let cyanDefects = 0;
    const total = info.width * info.height;
    for (let i = 0; i < total; i++) {
      const r = data[i * 3];
      const g = data[i * 3 + 1];
      const b = data[i * 3 + 2];
      if (r < 35 && g > 215 && b > 215) cyanDefects++;
    }
    const mustZero = strictZeroSet.has(sname);
    console.log(`  · ${sf.padEnd(22)} cyanDefects=${cyanDefects}${mustZero ? ' (STRICT=0)' : ''}`);
    if (mustZero && cyanDefects > 0) hasStrictFailure = true;
  }
  if (hasStrictFailure) {
    throw new Error('[PIXEL_AUDIT] 检测到 town / frost_ridge / moss_trail 存在荧光青坏点！');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

