/**
 * 《卡莱恩编年史》V9 澄澈晴朗北境白昼 3K+ (3072×1728, 5.3MP) 超清零雾场景重绘管线
 * - 彻底摒弃旧版昏暗黄褐浓雾与软糊油画笔触，转向「澄澈高清晰度北境晴朗晨光」色调：
 *   清澈蔚蓝天空、洁白冷峻雪峰、青灰石砌城堡、苍翠松林、锐利建筑与自然微观纹理、清冷阴影与明朗阳光
 * - 两阶段全精完整 flux2-vae.safetensors：
 *   Stage 1: 1920×1080 零雾高清全景构图（24步）
 *   Stage 2: 2×2 重叠分块 1664×936 潜空间微观精绘（denoise 0.36，余弦羽化无缝拼接为 3072×1728）
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const COMFY_BASE = 'http://127.0.0.1:8189';
const OUT_DIR = path.resolve('d:/西幻冒险/output/v9_daylight_3k');
const SCENES_DIR = path.resolve('d:/西幻冒险/src/ui/art/scenes');
const QA_DIR = path.resolve(
  'C:/Users/阿星/.gemini/antigravity/brain/82356db2-f2b3-4c32-9e26-475c225c5252/v9_crisp_qa',
);

// 2×2 重叠瓦片几何：每块 1664×936，水平重叠 256px，垂直重叠 144px -> 3072×1728 (5.31MP 真 3K+)
const FINAL_W = 3072;
const FINAL_H = 1728;
const TILE_W = 1664;
const TILE_H = 936;
const STEP_X = FINAL_W - TILE_W; // 1408 (overlap = 256)
const STEP_Y = FINAL_H - TILE_H; // 792  (overlap = 144)

interface DaylightSceneJob {
  id: string;
  seedBase: number;
  seedTile: number;
  basePrompt: string;
  tilePrompt: string;
  negative: string;
}

const COMMON_NEG =
  '雾霾，浓雾，起雾，黄褐色滤镜，昏暗，发灰，模糊，失焦，景深虚化，油画涂抹糊团，低分辨率，噪点，颗粒感，过曝泛白，文字，字母，水印，签名，UI界面，边框，现代建筑';

const JOBS: DaylightSceneJob[] = [
  {
    id: 'town',
    seedBase: 2026112901,
    seedTile: 2026112911,
    basePrompt:
      '顶级西幻JRPG游戏全景高清背景原画，碧蓝幻想与圣兽之王晴朗白昼风格，极致清晰锐利无雾。卡莱恩北境边疆主城「灰棘堡」晴朗明媚的清晨：清澈透亮的蔚蓝高空与几缕洁白云朵，远处棱角分明的阿尔卑斯雪峰与宏伟的银灰石砌高山王城清晰可见；中景是庄严厚重的青灰石堡主城门与双座箭塔，城墙悬挂深绯红金星长旗；前景两侧是细节极其清晰的欧洲中世纪半木石屋、铁匠铺暖光木檐、商行彩棚、青石板铺就的宽阔洁净广场与零星远景行商剪影。通透明亮的晴朗自然日光，冷蓝阴影与暖白高光对比高级干净，建筑砖缝、瓦片、木纹与松树针叶每一处都极其锋利清晰，绝无雾霾与黄褐浑浊色调，画面中央石板大道留白通透，无主角特写，无文字。',
    tilePrompt:
      '顶级西幻JRPG晴朗白昼主城超清局部细化，碧蓝幻想与新海诚级通透清晰度。每一块青灰石砖的凿痕缝隙、红瓦屋顶每一片瓦棱、半木结构清晰的木纹与窗棂、迎风舒展的绯红金星旗帜布纹、远方洁白雪峰的冷峻岩石棱线全部极度清晰锐利。通透澄澈晴空光线，干净冷蓝阴影，零雾霾、零模糊、零噪点、无文字。',
    negative: `${COMMON_NEG}，前景人物特写，大头人像，黄昏暗沉，阴天`,
  },
  {
    id: 'moss_trail',
    seedBase: 2026112902,
    seedTile: 2026112912,
    basePrompt:
      '顶级西幻JRPG游戏全景高清森林场景原画，碧蓝幻想与圣兽之王晴朗白昼风格，极致清晰通透无雾。北境「青苔林道」晴朗清冽的上午：高耸挺拔的苍翠冷杉与古松林立，清晰锋利的树皮纹理与层叠翠绿松针之间洒下清澈透亮的金色阳光光柱；一条清晰的青石泥土林间古道蜿蜒向前，路旁青苔岩石上点缀着晶莹剔透的冰蓝色与淡紫星苔花丛；右侧一条清澈见底的碧蓝山涧溪流潺潺流过，水中清晰倒映着蓝天、苍翠林影与溪底鹅卵石；远处可见清澈蔚蓝天空与洁白雪山山脊。色彩清透典雅（翡翠绿、蔚蓝、冷灰石与洁净晨光），绝无浓雾、绝无黄褐昏暗、绝无任何动物或人物，中央林间空地与小径开阔清晰，无文字。',
    tilePrompt:
      '顶级西幻JRPG晴朗森林超清局部细化，碧蓝幻想与新海诚级锐利清晰度。古松粗粝清晰的树皮纹路与根根分明的翠绿松针、青苔石块上晶莹精致的蓝紫星苔花瓣、清澈透明的溪水波纹与水底卵石细节、远景清晰的晴朗雪山与蓝天全部极其锋利明晰。通透干净自然光，零浓雾、零黄褐朦胧、零模糊、零噪点、无动物无人物无文字。',
    negative: `${COMMON_NEG}，马，鹿，动物，人物，强黄雾，发白过曝，昏暗沼泽`,
  },
  {
    id: 'title_key_art',
    seedBase: 2026112903,
    seedTile: 2026112913,
    basePrompt:
      '顶级史诗西幻RPG游戏封面主视觉全景原画，圣兽之王与火焰纹章与碧蓝幻想最高水准，极致清晰锐利无雾。晴朗清冽的北境晨光下，画面右侧三分之一处，一名身着银白精钢雕花胸甲、深钴蓝骑士战袍与迎风翻卷的深绯红金边长披风的俊朗年轻骑士（亚伦），手按长剑剑柄立于高耸的青灰石堡城垛之上，目光坚毅地眺望远方壮丽北境；画面中左侧三分之二开阔展开：清澈透亮的蔚蓝天空、巍峨锋利的雪山群峰、脚下层次清晰壮观的灰棘堡石城、苍翠松林与迎风飘扬的绯红星环军旗。色调高贵澄澈（钴蓝晴空、雪白山峰、银钢战甲、深绯红披风、干净暖金晨光），构图留出左侧上方与中左文字区，每一片甲叶、石砖、山棱与发丝都极度锋利清晰，绝无黄褐雾霾，无文字。',
    tilePrompt:
      '顶级史诗西幻RPG封面主视觉超清局部细化，圣兽之王与碧蓝幻想画集级极清细节。银白骑士战甲清晰冷冽的金属高光与金线雕纹、绯红披风清晰锐利的布料褶皱与金边刺绣、城垛每一块青灰石砖与裂纹、远方极其清晰的雪山岩棱与石堡尖塔。晴朗通透明净色彩，零雾霾、零糊团、零噪点、无文字。',
    negative: `${COMMON_NEG}，阴暗浑浊，双人，畸形手脚，侧脸崩坏`,
  },
  {
    id: 'iron_gorge',
    seedBase: 2026112904,
    seedTile: 2026112914,
    basePrompt:
      '顶级西幻JRPG游戏全景高清峡谷场景原画，碧蓝幻想与圣兽之王晴朗白昼风格，极致清晰锐利无雾。北境「赤铁矿谷」晴朗通透的午后：高耸雄奇的红褐赤铁岩壁与青灰岩层交错耸立，头顶是清澈深邃的蔚蓝天空；峡谷底部是一条清晰的木枕旧矿轨与石板栈道，两侧可见粗犷木质矿架、古老青铜蒸汽管道、微微散逸的几缕洁白细蒸汽与岩壁间嵌着的闪亮赤铁矿脉晶体。阳光明媚通透，冷蓝天空与深暖赤铁岩壁形成极其高级干净的冷暖对比，每一道岩石节理、木梁纹理与碎石都极其清晰锐利，绝无昏暗烟雾、绝无任何动物或人物，画面中央矿道空阔，无文字。',
    tilePrompt:
      '顶级西幻JRPG赤铁矿谷超清局部细化，碧蓝幻想级清晰锐利度。层理分明的赤铁岩壁裂缝与矿脉晶石反光、木质矿道枕木与铁轨铆钉细节、青灰碎石路面与清澈蔚蓝天空轮廓全部极其锋利明晰。干净通透自然光，零雾霾、零模糊、零噪点、无动物无人物无文字。',
    negative: `${COMMON_NEG}，怪兽，动物，鹿，人物，浓烟滚滚，昏暗模糊`,
  },
];

async function uploadToComfy(buf: Buffer, filename: string): Promise<string> {
  const form = new FormData();
  form.append('image', new Blob([new Uint8Array(buf)], { type: 'image/png' }), filename);
  form.append('overwrite', 'true');
  const res = await fetch(`${COMFY_BASE}/upload/image`, { method: 'POST', body: form });
  if (!res.ok) throw new Error(`Upload failed: HTTP ${res.status} ${await res.text()}`);
  const data = (await res.json()) as { name: string };
  return data.name;
}

async function runComfyPrompt(prompt: Record<string, unknown>, clientId: string): Promise<Buffer> {
  const res = await fetch(`${COMFY_BASE}/prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, client_id: clientId }),
  });
  if (!res.ok) throw new Error(`Submit failed: HTTP ${res.status} ${await res.text()}`);
  const { prompt_id } = (await res.json()) as { prompt_id: string };

  let imgInfo: { filename: string; subfolder: string; type: string } | null = null;
  while (true) {
    await new Promise((r) => setTimeout(r, 1500));
    const hRes = await fetch(`${COMFY_BASE}/history/${prompt_id}`);
    if (!hRes.ok) continue;
    const hist = (await hRes.json()) as Record<
      string,
      {
        status?: { completed?: boolean; status_str?: string };
        outputs?: Record<string, { images?: Array<{ filename: string; subfolder: string; type: string }> }>;
      }
    >;
    const entry = hist[prompt_id];
    if (!entry) continue;
    if (entry.status?.status_str === 'error') {
      throw new Error(`ComfyUI prompt ${prompt_id} failed`);
    }
    if (entry.status?.completed && entry.outputs) {
      for (const nodeOut of Object.values(entry.outputs)) {
        if (nodeOut.images && nodeOut.images.length > 0) {
          imgInfo = nodeOut.images[0];
          break;
        }
      }
      if (imgInfo) break;
    }
  }

  const q = new URLSearchParams({
    filename: imgInfo.filename,
    subfolder: imgInfo.subfolder,
    type: imgInfo.type,
  });
  const viewRes = await fetch(`${COMFY_BASE}/view?${q.toString()}`);
  if (!viewRes.ok) throw new Error(`View failed: HTTP ${viewRes.status}`);
  return Buffer.from(await viewRes.arrayBuffer());
}

function buildTxt2ImgWorkflow(positive: string, negative: string, seed: number): Record<string, unknown> {
  return {
    '1': { class_type: 'UNETLoader', inputs: { unet_name: 'moss_image_sft_int8_convrot.safetensors', weight_dtype: 'default' } },
    '2': { class_type: 'CLIPLoader', inputs: { clip_name: 'qwen3.5_9b_w4a8_gptq.safetensors', type: 'moss_image', device: 'default' } },
    '3': { class_type: 'VAELoader', inputs: { vae_name: 'flux2-vae.safetensors' } },
    '4': { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: positive } },
    '5': { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: negative } },
    '6': { class_type: 'EmptyFlux2LatentImage', inputs: { width: 1920, height: 1080, batch_size: 1 } },
    '7': {
      class_type: 'KSampler',
      inputs: {
        model: ['1', 0],
        positive: ['4', 0],
        negative: ['5', 0],
        latent_image: ['6', 0],
        seed,
        steps: 24,
        cfg: 4.5,
        sampler_name: 'euler',
        scheduler: 'simple',
        denoise: 1.0,
      },
    },
    '8': { class_type: 'VAEDecode', inputs: { samples: ['7', 0], vae: ['3', 0] } },
    '9': { class_type: 'SaveImage', inputs: { images: ['8', 0], filename_prefix: 'kalain_v9_base' } },
  };
}

function buildTileImg2ImgWorkflow(
  uploadedImageName: string,
  positive: string,
  negative: string,
  seed: number,
  denoise: number,
): Record<string, unknown> {
  return {
    '1': { class_type: 'UNETLoader', inputs: { unet_name: 'moss_image_sft_int8_convrot.safetensors', weight_dtype: 'default' } },
    '2': { class_type: 'CLIPLoader', inputs: { clip_name: 'qwen3.5_9b_w4a8_gptq.safetensors', type: 'moss_image', device: 'default' } },
    '3': { class_type: 'VAELoader', inputs: { vae_name: 'flux2-vae.safetensors' } },
    '4': { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: positive } },
    '5': { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: negative } },
    '6': { class_type: 'LoadImage', inputs: { image: uploadedImageName } },
    '7': { class_type: 'VAEEncode', inputs: { pixels: ['6', 0], vae: ['3', 0] } },
    '8': {
      class_type: 'KSampler',
      inputs: {
        model: ['1', 0],
        positive: ['4', 0],
        negative: ['5', 0],
        latent_image: ['7', 0],
        seed,
        steps: 20,
        cfg: 4.2,
        sampler_name: 'euler',
        scheduler: 'simple',
        denoise,
      },
    },
    '9': { class_type: 'VAEDecode', inputs: { samples: ['8', 0], vae: ['3', 0] } },
    '10': { class_type: 'SaveImage', inputs: { images: ['9', 0], filename_prefix: 'kalain_v9_tile' } },
  };
}

async function generate3KDaylightScene(job: DaylightSceneJob): Promise<void> {
  const basePngPath = path.join(OUT_DIR, `${job.id}_base.png`);
  const finalPngPath = path.join(OUT_DIR, `${job.id}_3k.png`);
  const t0 = Date.now();

  let baseBuf: Buffer;
  try {
    baseBuf = await fs.readFile(basePngPath);
    console.log(`[SKIP BASE] ${job.id}_base.png already exists`);
  } catch {
    console.log(`[BASE 1080p] Generating ${job.id} (clear alpine daylight, zero fog)...`);
    baseBuf = await runComfyPrompt(
      buildTxt2ImgWorkflow(job.basePrompt, job.negative, job.seedBase),
      `kalain_v9_base_${job.id}`,
    );
    await fs.writeFile(basePngPath, baseBuf);
    console.log(`[DONE BASE] ${job.id}_base.png in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  }

  let finalBuf: Buffer;
  try {
    finalBuf = await fs.readFile(finalPngPath);
    console.log(`[SKIP 3K] ${job.id}_3k.png already exists`);
  } catch {
    const baseUpscaled = await sharp(baseBuf)
      .resize(FINAL_W, FINAL_H, { kernel: 'lanczos3' })
      .png()
      .toBuffer();

    const coords = [
      { name: 'tl', x: 0, y: 0, idx: 0 },
      { name: 'tr', x: STEP_X, y: 0, idx: 1 },
      { name: 'bl', x: 0, y: STEP_Y, idx: 2 },
      { name: 'br', x: STEP_X, y: STEP_Y, idx: 3 },
    ];

    const tileBuffers: Array<{ x: number; y: number; raw: Buffer }> = [];

    for (const c of coords) {
      const tilePng = await sharp(baseUpscaled)
        .extract({ left: c.x, top: c.y, width: TILE_W, height: TILE_H })
        .png()
        .toBuffer();

      const uploaded = await uploadToComfy(tilePng, `v9_tile_${job.id}_${c.name}.png`);
      const refined = await runComfyPrompt(
        buildTileImg2ImgWorkflow(uploaded, job.tilePrompt, job.negative, job.seedTile + c.idx, 0.36),
        `kalain_v9_${job.id}_${c.name}`,
      );

      const { data } = await sharp(refined)
        .resize(TILE_W, TILE_H, { kernel: 'lanczos3' })
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });

      tileBuffers.push({ x: c.x, y: c.y, raw: data });
      console.log(`  [TILE 3K+] ${job.id} ${c.name} done`);
    }

    // Cosine-feathered seamless stitch to 3072×1728
    const accum = new Float64Array(FINAL_W * FINAL_H * 3);
    const weightSum = new Float64Array(FINAL_W * FINAL_H);
    const ovX = TILE_W - STEP_X; // 256
    const ovY = TILE_H - STEP_Y; // 144

    for (const tile of tileBuffers) {
      const isLeft = tile.x === 0;
      const isTop = tile.y === 0;
      for (let ty = 0; ty < TILE_H; ty++) {
        let wy = 1.0;
        if (!isTop && ty < ovY) {
          wy = 0.5 - 0.5 * Math.cos((Math.PI * (ty + 0.5)) / ovY);
        } else if (isTop && ty >= TILE_H - ovY) {
          wy = 0.5 - 0.5 * Math.cos((Math.PI * (TILE_H - ty - 0.5)) / ovY);
        }
        const fy = tile.y + ty;
        for (let tx = 0; tx < TILE_W; tx++) {
          let wx = 1.0;
          if (!isLeft && tx < ovX) {
            wx = 0.5 - 0.5 * Math.cos((Math.PI * (tx + 0.5)) / ovX);
          } else if (isLeft && tx >= TILE_W - ovX) {
            wx = 0.5 - 0.5 * Math.cos((Math.PI * (TILE_W - tx - 0.5)) / ovX);
          }
          const w = Math.max(1e-4, wx * wy);
          const fx = tile.x + tx;
          const fIdx = fy * FINAL_W + fx;
          const tIdx = (ty * TILE_W + tx) * 3;
          accum[fIdx * 3] += tile.raw[tIdx] * w;
          accum[fIdx * 3 + 1] += tile.raw[tIdx + 1] * w;
          accum[fIdx * 3 + 2] += tile.raw[tIdx + 2] * w;
          weightSum[fIdx] += w;
        }
      }
    }

    const stitched = Buffer.alloc(FINAL_W * FINAL_H * 3);
    for (let i = 0; i < FINAL_W * FINAL_H; i++) {
      const w = weightSum[i] || 1;
      stitched[i * 3] = Math.round(accum[i * 3] / w);
      stitched[i * 3 + 1] = Math.round(accum[i * 3 + 1] / w);
      stitched[i * 3 + 2] = Math.round(accum[i * 3 + 2] / w);
    }

    finalBuf = await sharp(stitched, { raw: { width: FINAL_W, height: FINAL_H, channels: 3 } })
      .png({ compressionLevel: 6 })
      .toBuffer();
    await fs.writeFile(finalPngPath, finalBuf);
    console.log(
      `[DONE 3K+] ${job.id}_3k.png (${FINAL_W}×${FINAL_H}, ${(finalBuf.length / 1024).toFixed(0)} KB) in ${((Date.now() - t0) / 1000).toFixed(1)}s`,
    );
  }

  // Install high-clarity WebP (quality 98, full chroma fidelity)
  const webpPath = path.join(SCENES_DIR, `${job.id}.webp`);
  const webpBuf = await sharp(finalBuf)
    .webp({ quality: 98, smartSubsample: false, effort: 5 })
    .toBuffer();
  await fs.writeFile(webpPath, webpBuf);
  console.log(`[INSTALL 3K+] ${job.id}.webp -> ${(webpBuf.length / 1024).toFixed(0)} KB`);

  // Save full preview + 1:1 540×540 center zoom crop for QA
  await sharp(finalBuf)
    .resize(1280, 720, { kernel: 'lanczos3' })
    .png()
    .toFile(path.join(QA_DIR, `${job.id}_v9_preview.png`));
  await sharp(finalBuf)
    .extract({
      left: Math.round(FINAL_W * 0.42),
      top: Math.round(FINAL_H * 0.36),
      width: 540,
      height: 540,
    })
    .png()
    .toFile(path.join(QA_DIR, `${job.id}_v9_zoom100.png`));
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  await fs.mkdir(QA_DIR, { recursive: true });
  for (const job of JOBS) {
    await generate3KDaylightScene(job);
  }
  console.log('=== V9 CRYSTAL-CLEAR DAYLIGHT 3K+ SCENES COMPLETE ===');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
