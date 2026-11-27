import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import type { AssetBatch, AssetManifest, AssetManifestItem } from './build-asset-manifest.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const CONCURRENCY = 2;
const MAX_RETRIES = 2; // 失败自动重试最多 2 次（共 1 + 2 = 3 次尝试）
const REQUEST_TIMEOUT_MS = 180_000;

interface EnvConfig {
  IMAGE_API_URL: string;
  IMAGE_API_KEY: string;
  IMAGE_MODEL: string;
}

type BatchFilter = AssetBatch | 'all';

interface CliOptions {
  batch: BatchFilter;
  onlyIds: Set<string> | null;
  dryRun: boolean;
  noRef: boolean;
  retries: number;
}

interface TransparencyReport {
  id: string;
  name: string;
  targetPath: string;
  status: 'TRUE_TRANSPARENT' | 'FLATTENED_OPAQUE' | 'PARTIAL_ALPHA' | 'CHECK_ERROR';
  hasAlpha: boolean;
  width?: number;
  height?: number;
  transparentPercent?: number;
  cornerAlphas?: number[];
  note: string;
}

interface AssetRunResult {
  item: AssetManifestItem;
  status: 'generated' | 'skipped' | 'failed';
  mode?: 'edits' | 'generations-fallback' | 'generations';
  sizeKB?: number;
  error?: string;
  transparency?: TransparencyReport;
}

function loadEnv(): EnvConfig {
  const envPath = path.join(rootDir, '.env');
  const env: Record<string, string> = {};

  if (fs.existsSync(envPath)) {
    const raw = fs.readFileSync(envPath, 'utf-8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx !== -1) {
        const k = trimmed.slice(0, eqIdx).trim();
        let v = trimmed.slice(eqIdx + 1).trim();
        if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
          v = v.slice(1, -1);
        }
        env[k] = v;
      }
    }
  }

  return {
    IMAGE_API_URL: process.env.IMAGE_API_URL || env.IMAGE_API_URL || env.VITE_IMAGE_API_URL || 'https://foxbeeai.com',
    IMAGE_API_KEY: process.env.IMAGE_API_KEY || env.IMAGE_API_KEY || env.VITE_IMAGE_API_KEY || '',
    IMAGE_MODEL: process.env.IMAGE_MODEL || env.IMAGE_MODEL || env.VITE_IMAGE_MODEL || 'gpt-image-2.6-sunburst'
  };
}

function parseCliArgs(): CliOptions {
  const args = process.argv.slice(2);
  let batch: BatchFilter = 'all';
  let dryRun = false;
  let noRef = false;
  let onlyIds: Set<string> | null = null;
  let retries = MAX_RETRIES;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--no-ref') {
      noRef = true;
    } else if (arg.startsWith('--batch=')) {
      const val = arg.slice(8).trim();
      if (val !== 'core' && val !== 'icons' && val !== 'all') {
        throw new Error(`无效的 --batch 参数: "${val}"，仅支持 core | icons | all`);
      }
      batch = val;
    } else if (arg === '--batch' && i + 1 < args.length) {
      const val = args[++i].trim();
      if (val !== 'core' && val !== 'icons' && val !== 'all') {
        throw new Error(`无效的 --batch 参数: "${val}"，仅支持 core | icons | all`);
      }
      batch = val;
    } else if (arg.startsWith('--only=')) {
      const ids = arg.slice(7).split(',').map((s) => s.trim()).filter(Boolean);
      onlyIds = new Set(ids);
    } else if (arg === '--only' && i + 1 < args.length) {
      const ids = args[++i].split(',').map((s) => s.trim()).filter(Boolean);
      onlyIds = new Set(ids);
    } else if (arg.startsWith('--retries=')) {
      const num = parseInt(arg.slice(10), 10);
      if (!Number.isNaN(num) && num >= 0) retries = num;
    } else if (arg === '--retries' && i + 1 < args.length) {
      const num = parseInt(args[++i], 10);
      if (!Number.isNaN(num) && num >= 0) retries = num;
    }
  }

  return { batch, onlyIds, dryRun, noRef, retries };
}

function buildApiEndpoints(rawUrl: string): { generations: string; edits: string } {
  let cleaned = rawUrl.trim().replace(/\/+$/, '');
  cleaned = cleaned.replace(/\/images\/(generations|edits)$/, '');
  if (!cleaned.endsWith('/v1')) {
    cleaned = `${cleaned}/v1`;
  }
  return {
    generations: `${cleaned}/images/generations`,
    edits: `${cleaned}/images/edits`
  };
}

function resolveRefImagePath(item: AssetManifestItem): string | null {
  const refsDir = path.join(rootDir, 'assets_refs');
  if (!fs.existsSync(refsDir)) return null;

  if (item.refType === 'scene' || item.category === 'scenes') {
    const p = path.join(refsDir, 'ref_scene.png');
    if (fs.existsSync(p)) return p;
  }
  if (item.refType === 'monster' || item.category === 'characters' || item.category === 'monsters') {
    const p = path.join(refsDir, 'ref_monster.png');
    if (fs.existsSync(p)) return p;
  }
  return null;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function decodeImageResponse(
  res: Response,
  label: string
): Promise<Buffer> {
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`${label} HTTP ${res.status}: ${errText.slice(0, 400)}`);
  }

  const json = (await res.json()) as {
    data?: Array<{ b64_json?: string; url?: string }>;
    error?: { message?: string };
  };

  if (!json.data || json.data.length === 0) {
    throw new Error(`${label} 返回空 data: ${JSON.stringify(json).slice(0, 400)}`);
  }

  const first = json.data[0];
  if (first.b64_json) {
    return Buffer.from(first.b64_json, 'base64');
  }
  if (first.url) {
    const imgRes = await fetch(first.url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    if (!imgRes.ok) {
      throw new Error(`下载生成图失败 HTTP ${imgRes.status}: ${first.url}`);
    }
    return Buffer.from(await imgRes.arrayBuffer());
  }

  throw new Error(`${label} 响应中既无 b64_json 也无 url`);
}

async function callEditsApi(
  editsEndpoint: string,
  apiKey: string,
  model: string,
  item: AssetManifestItem,
  refImagePath: string
): Promise<Buffer> {
  const formData = new FormData();
  const fileBytes = fs.readFileSync(refImagePath);
  const blob = new Blob([fileBytes], { type: 'image/png' });
  formData.append('image', blob, path.basename(refImagePath));
  formData.append('model', model);
  formData.append(
    'prompt',
    `Follow the exact artistic style, cel-shading, dark-brown ink linework, and warm sunlit palette of the reference image while creating a completely new subject: ${item.prompt}`
  );
  formData.append('n', '1');
  formData.append('size', item.size);
  formData.append('output_format', 'png');
  if (item.background === 'transparent' || item.transparent) {
    formData.append('background', 'transparent');
  }

  const res = await fetch(editsEndpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`
    },
    body: formData,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });

  return decodeImageResponse(res, 'Edits API');
}

async function callGenerationsApi(
  generationsEndpoint: string,
  apiKey: string,
  model: string,
  item: AssetManifestItem
): Promise<Buffer> {
  const payload: Record<string, unknown> = {
    model,
    prompt: item.prompt,
    n: 1,
    size: item.size,
    output_format: 'png'
  };

  if (item.background === 'transparent' || item.transparent) {
    payload.background = 'transparent';
  }

  const res = await fetch(generationsEndpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });

  return decodeImageResponse(res, 'Generations API');
}

async function inspectTransparency(
  buffer: Buffer,
  item: AssetManifestItem
): Promise<TransparencyReport> {
  try {
    const image = sharp(buffer);
    const metadata = await image.metadata();

    if (!metadata.hasAlpha) {
      return {
        id: item.id,
        name: item.name,
        targetPath: item.targetPath,
        status: 'FLATTENED_OPAQUE',
        hasAlpha: false,
        width: metadata.width,
        height: metadata.height,
        transparentPercent: 0,
        note: '无 Alpha 通道 (hasAlpha=false)，已被压成实底'
      };
    }

    const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const w = info.width;
    const h = info.height;
    const channels = info.channels;

    const getAlphaAt = (x: number, y: number): number => data[(y * w + x) * channels + 3];
    const cornerAlphas = [
      getAlphaAt(0, 0),
      getAlphaAt(w - 1, 0),
      getAlphaAt(0, h - 1),
      getAlphaAt(w - 1, h - 1)
    ];

    // 全图抽样检测透明像素占比（alpha < 16 视为透明背景）
    let sampled = 0;
    let transparentPixels = 0;
    const step = 4;
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        sampled++;
        if (getAlphaAt(x, y) < 16) {
          transparentPixels++;
        }
      }
    }

    const transparentRatio = sampled > 0 ? transparentPixels / sampled : 0;
    const transparentPercent = Number((transparentRatio * 100).toFixed(1));
    const maxCorner = Math.max(...cornerAlphas);
    const minCorner = Math.min(...cornerAlphas);

    if (maxCorner < 32 && transparentRatio >= 0.05) {
      return {
        id: item.id,
        name: item.name,
        targetPath: item.targetPath,
        status: 'TRUE_TRANSPARENT',
        hasAlpha: true,
        width: w,
        height: h,
        transparentPercent,
        cornerAlphas,
        note: `真透明 (透明背景占比 ${transparentPercent}%，四角 Alpha=[${cornerAlphas.join(',')}])`
      };
    }

    if (minCorner >= 200 || transparentRatio < 0.01) {
      return {
        id: item.id,
        name: item.name,
        targetPath: item.targetPath,
        status: 'FLATTENED_OPAQUE',
        hasAlpha: true,
        width: w,
        height: h,
        transparentPercent,
        cornerAlphas,
        note: `虽含 Alpha 通道但四角实底 (四角 Alpha=[${cornerAlphas.join(',')}]，透明占比 ${transparentPercent}%)`
      };
    }

    return {
      id: item.id,
      name: item.name,
      targetPath: item.targetPath,
      status: 'PARTIAL_ALPHA',
      hasAlpha: true,
      width: w,
      height: h,
      transparentPercent,
      cornerAlphas,
      note: `边缘部分透明需目视确认 (四角 Alpha=[${cornerAlphas.join(',')}]，透明占比 ${transparentPercent}%)`
    };
  } catch (err) {
    return {
      id: item.id,
      name: item.name,
      targetPath: item.targetPath,
      status: 'CHECK_ERROR',
      hasAlpha: false,
      note: `Alpha 质检异常: ${err instanceof Error ? err.message : String(err)}`
    };
  }
}

async function generateSingleAsset(
  item: AssetManifestItem,
  endpoints: { generations: string; edits: string },
  apiKey: string,
  model: string,
  noRef: boolean,
  maxRetries: number
): Promise<AssetRunResult> {
  const fullTargetPath = path.join(rootDir, item.targetPath);

  // 1. 幂等跳过：已存在且 > 1KB
  if (fs.existsSync(fullTargetPath)) {
    const stat = fs.statSync(fullTargetPath);
    if (stat.size > 1024) {
      const sizeKB = Number((stat.size / 1024).toFixed(1));
      console.log(`⏩ [SKIP] ${item.id} -> ${item.targetPath} 已存在 (${sizeKB} KB)`);
      const transparency = item.transparent
        ? await inspectTransparency(fs.readFileSync(fullTargetPath), item)
        : undefined;
      return { item, status: 'skipped', sizeKB, transparency };
    }
  }

  const refPath = !noRef ? resolveRefImagePath(item) : null;
  let lastError: Error | null = null;
  let imageBuffer: Buffer | null = null;
  let usedMode: AssetRunResult['mode'] = 'generations';
  const totalAttempts = 1 + maxRetries;

  for (let attempt = 1; attempt <= totalAttempts; attempt++) {
    try {
      if (refPath) {
        try {
          console.log(
            `📡 [EDITS] ${item.id} (尝试 ${attempt}/${totalAttempts}, 参考图: ${path.basename(refPath)})...`
          );
          imageBuffer = await callEditsApi(endpoints.edits, apiKey, model, item, refPath);
          usedMode = 'edits';
        } catch (editsErr) {
          const errMsg = editsErr instanceof Error ? editsErr.message : String(editsErr);
          console.warn(
            `⚠️ [FALLBACK] ${item.id} /v1/images/edits 报错 (${errMsg}) -> 回退至 /v1/images/generations...`
          );
          imageBuffer = await callGenerationsApi(endpoints.generations, apiKey, model, item);
          usedMode = 'generations-fallback';
        }
      } else {
        console.log(`📡 [GENERATIONS] ${item.id} (尝试 ${attempt}/${totalAttempts})...`);
        imageBuffer = await callGenerationsApi(endpoints.generations, apiKey, model, item);
        usedMode = 'generations';
      }
      break;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      console.warn(`❌ [RETRY] ${item.id} 第 ${attempt}/${totalAttempts} 次失败: ${lastError.message}`);
      if (attempt < totalAttempts) {
        const is503 = lastError.message.includes('503') || lastError.message.includes('maintenance');
        const backoffMs = is503
          ? 6000 + attempt * 3000
          : 1500 * attempt + Math.floor(Math.random() * 500);
        console.log(`⏳ 等待 ${(backoffMs / 1000).toFixed(1)} 秒后重试...`);
        await sleep(backoffMs);
      }
    }
  }

  if (!imageBuffer) {
    return {
      item,
      status: 'failed',
      error: lastError?.message || '未知错误'
    };
  }

  // 标准化输出为 PNG 落盘（并检查维度）
  const meta = await sharp(imageBuffer).metadata();
  const transparency = item.transparent ? await inspectTransparency(imageBuffer, item) : undefined;

  if (transparency && transparency.status !== 'TRUE_TRANSPARENT') {
    console.warn(`⚠️ [ALPHA] ${item.id}: ${transparency.note}`);
  } else if (transparency) {
    console.log(`💎 [ALPHA OK] ${item.id}: ${transparency.note}`);
  }

  fs.mkdirSync(path.dirname(fullTargetPath), { recursive: true });
  fs.writeFileSync(fullTargetPath, imageBuffer);
  const sizeKB = Number((imageBuffer.length / 1024).toFixed(1));
  console.log(
    `✅ [SAVED] ${item.id} -> ${item.targetPath} (${sizeKB} KB, ${meta.width}x${meta.height}, mode=${usedMode})`
  );

  return {
    item,
    status: 'generated',
    mode: usedMode,
    sizeKB,
    transparency
  };
}

async function runQueue<T, R>(
  items: T[],
  concurrency: number,
  taskFn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIndex = 0;

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (nextIndex < items.length) {
      const idx = nextIndex++;
      results[idx] = await taskFn(items[idx], idx);
    }
  });

  await Promise.all(workers);
  return results;
}

async function main(): Promise<void> {
  const env = loadEnv();
  const options = parseCliArgs();

  const manifestPath = path.join(rootDir, 'scripts/assets_manifest.json');
  if (!fs.existsSync(manifestPath)) {
    console.error(`❌ 未找到清单文件: ${manifestPath}，请先运行 npm run build-manifest！`);
    process.exit(1);
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as AssetManifest;
  let targetAssets = manifest.assets;

  if (options.batch !== 'all') {
    targetAssets = targetAssets.filter((a) => a.batch === options.batch);
  }
  if (options.onlyIds && options.onlyIds.size > 0) {
    targetAssets = targetAssets.filter((a) => options.onlyIds!.has(a.id));
  }

  if (targetAssets.length === 0) {
    console.error(
      `❌ 过滤条件未匹配到任何资产 (batch=${options.batch}, only=${options.onlyIds ? Array.from(options.onlyIds).join(',') : 'none'})`
    );
    process.exit(1);
  }

  const endpoints = buildApiEndpoints(env.IMAGE_API_URL);

  console.log(`\n======================================================`);
  console.log(`🎨 [Kalain Asset Pipeline] 分批生图管线`);
  console.log(`🌐 Generations: ${endpoints.generations}`);
  console.log(`🖌️  Edits:       ${endpoints.edits}`);
  console.log(`🤖 模型:        ${env.IMAGE_MODEL}`);
  console.log(
    `🔑 Key 状态:    ${env.IMAGE_API_KEY ? `已配置 (${env.IMAGE_API_KEY.slice(0, 7)}...${env.IMAGE_API_KEY.slice(-4)})` : '❌ 未配置'}`
  );
  console.log(`📦 批次过滤:    batch=${options.batch}${options.onlyIds ? `, only=[${Array.from(options.onlyIds).join(',')}]` : ''}`);
  console.log(`🎯 目标数量:    ${targetAssets.length} / ${manifest.totalAssets} 项`);
  console.log(`⚙️  运行模式:    ${options.dryRun ? '🔍 DRY-RUN' : `🚀 LIVE (并发: ${CONCURRENCY}, 最大重试: ${options.retries} 次)`}`);
  console.log(`🖼️  参考图策略:  ${options.noRef ? '已禁用 (--no-ref)' : '优先 /edits 带参考图，失败自动回退 /generations'}`);
  console.log(`======================================================\n`);

  if (options.dryRun) {
    targetAssets.forEach((item, idx) => {
      const ref = !options.noRef ? resolveRefImagePath(item) : null;
      console.log(`[${idx + 1}/${targetAssets.length}] [${item.batch}] ${item.id} (${item.name})`);
      console.log(`    📁 ${item.targetPath} | ${item.size} | bg=${item.background} | ref=${ref ? path.basename(ref) : 'none'}`);
      console.log(`    📝 ${item.prompt.slice(0, 140)}...`);
    });
    console.log(`\n✨ [DRY-RUN 完成] 共 ${targetAssets.length} 项待处理。\n`);
    return;
  }

  if (!env.IMAGE_API_KEY) {
    console.error('❌ 缺失 IMAGE_API_KEY，请检查根目录 .env！');
    process.exit(1);
  }

  const startTime = Date.now();
  const results = await runQueue(targetAssets, CONCURRENCY, async (item, idx) => {
    console.log(`\n▶️ [${idx + 1}/${targetAssets.length}] 开始处理: ${item.id} (${item.name})`);
    return generateSingleAsset(item, endpoints, env.IMAGE_API_KEY, env.IMAGE_MODEL, options.noRef, options.retries);
  });

  const generated = results.filter((r) => r.status === 'generated');
  const skipped = results.filter((r) => r.status === 'skipped');
  const failed = results.filter((r) => r.status === 'failed');
  const transparentChecks = results
    .map((r) => r.transparency)
    .filter((t): t is TransparencyReport => Boolean(t));

  const trueTransparent = transparentChecks.filter((t) => t.status === 'TRUE_TRANSPARENT');
  const flattenedOpaque = transparentChecks.filter((t) => t.status !== 'TRUE_TRANSPARENT');

  const durationSec = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`\n======================================================`);
  console.log(`🏁 [任务汇总] 管线执行完毕 (耗时 ${durationSec}s)`);
  console.log(`📊 总任务数: ${results.length} | ✅ 新增生成: ${generated.length} | ⏩ 幂等跳过: ${skipped.length} | ❌ 失败: ${failed.length}`);

  if (failed.length > 0) {
    console.log(`\n❌ 失败清单:`);
    for (const f of failed) {
      console.log(`   - ${f.item.id} (${f.item.targetPath}): ${f.error}`);
    }
  }

  if (transparentChecks.length > 0) {
    console.log(`\n🔍 透明通道质检汇总 (共 ${transparentChecks.length} 张透明目标):`);
    console.log(`   💎 真透明 (${trueTransparent.length} 张):`);
    for (const t of trueTransparent) {
      console.log(`      - ${t.id} (${t.width}x${t.height}): ${t.note}`);
    }
    if (flattenedOpaque.length > 0) {
      console.log(`   ⚠️ 实底/异常 (${flattenedOpaque.length} 张):`);
      for (const t of flattenedOpaque) {
        console.log(`      - ${t.id} (${t.width ?? '?'}x${t.height ?? '?'}): ${t.note}`);
      }
    } else {
      console.log(`   ✅ 无压成实底的透明图！`);
    }
  }
  console.log(`======================================================\n`);

  if (failed.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Fatal error in generate-assets:', err);
  process.exit(1);
});
