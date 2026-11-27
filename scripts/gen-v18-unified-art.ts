/**
 * 《卡莱恩编年史》V18 全作画风 100% 统一（V7 火焰纹章/圣兽之王低饱和古典半厚涂）
 * 1. 立即修复 4 职业 V7 半身立绘无损透明抠图（彻底消除见习剑士暖米白底框 + 自动收紧顶部留白防创角上方空白）
 * 2. 串行调用本地 ComfyUI MOSS-Image 按 V7 古典半厚涂单一画风重绘 4 处城镇设施 CG (1536x864 -> 1920x1080)
 * 3. 串行生成全部 13 个职业技能同画风手绘彩绘原画图标 (512x512 -> 256x256, src/ui/art/icons/skill_*.webp)
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const COMFY_BASE = 'http://127.0.0.1:8189';
const V7_SRC_DIR = path.resolve('d:/西幻冒险/output/v7_classical_2k');
const OUT_DIR = path.resolve('d:/西幻冒险/output/v18_unified');
const PLATES_DIR = path.resolve('d:/西幻冒险/src/ui/art/plates');
const SCENES_DIR = path.resolve('d:/西幻冒险/src/ui/art/scenes');
const ICONS_DIR = path.resolve('d:/西幻冒险/src/ui/art/icons');

// ============================================================================
// PART 1: 动态边角采样 BFS 无损抠图 + 顶部收紧裁切（修见习剑士白框 & 创角上方空白）
// ============================================================================
async function extractCleanV7Busts() {
  const busts = [
    { src: 'class_squire_bust.png', dst: 'class_squire.webp', distThresh: 26, lumMin: 214 },
    { src: 'class_ranger_bust.png', dst: 'class_ranger.webp', distThresh: 24, lumMin: 214 },
    { src: 'class_arcanist_bust.png', dst: 'class_arcanist.webp', distThresh: 18, lumMin: 226 },
    { src: 'class_vanguard_knight_bust.png', dst: 'class_vanguard_knight.webp', distThresh: 24, lumMin: 216 },
  ];

  for (const item of busts) {
    const srcPath = path.join(V7_SRC_DIR, item.src);
    const { data, info } = await sharp(srcPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const w = info.width;
    const h = info.height;
    const buf = Buffer.from(data);

    // 采样左上与右上角背景基准色
    const samples: Array<[number, number, number]> = [];
    for (const [sx, sy] of [
      [3, 3],
      [8, 8],
      [w - 4, 3],
      [w - 9, 8],
      [Math.floor(w / 2), 3],
    ]) {
      const i = (sy * w + sx) * 4;
      samples.push([buf[i], buf[i + 1], buf[i + 2]]);
    }
    const bgR = Math.round(samples.reduce((s, p) => s + p[0], 0) / samples.length);
    const bgG = Math.round(samples.reduce((s, p) => s + p[1], 0) / samples.length);
    const bgB = Math.round(samples.reduce((s, p) => s + p[2], 0) / samples.length);

    const visited = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let qHead = 0;
    let qTail = 0;

    const isBgPixel = (idx: number) => {
      const i = idx * 4;
      const r = buf[i];
      const g = buf[i + 1];
      const b = buf[i + 2];
      const lum = (r + g + b) / 3;
      if (lum < item.lumMin) return false;
      const dr = r - bgR;
      const dg = g - bgG;
      const db = b - bgB;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      return dist <= item.distThresh && sat <= 28;
    };

    const enqueue = (x: number, y: number) => {
      if (x < 0 || x >= w || y < 0 || y >= h) return;
      const idx = y * w + x;
      if (visited[idx]) return;
      if (!isBgPixel(idx)) return;
      visited[idx] = 1;
      queue[qTail++] = idx;
    };

    for (let x = 0; x < w; x++) {
      enqueue(x, 0);
      enqueue(x, h - 1);
    }
    for (let y = 0; y < h; y++) {
      enqueue(0, y);
      enqueue(w - 1, y);
    }

    while (qHead < qTail) {
      const idx = queue[qHead++];
      buf[idx * 4 + 3] = 0;
      const x = idx % w;
      const y = (idx - x) / w;
      enqueue(x + 1, y);
      enqueue(x - 1, y);
      enqueue(x, y + 1);
      enqueue(x, y - 1);
    }

    // 边缘 1px 柔化抗锯齿（消除白毛边）
    const alphaCopy = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) alphaCopy[i] = buf[i * 4 + 3];
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        if (alphaCopy[idx] === 0) continue;
        let zeroNeighbors = 0;
        if (alphaCopy[idx - 1] === 0) zeroNeighbors++;
        if (alphaCopy[idx + 1] === 0) zeroNeighbors++;
        if (alphaCopy[idx - w] === 0) zeroNeighbors++;
        if (alphaCopy[idx + w] === 0) zeroNeighbors++;
        if (zeroNeighbors > 0) {
          const i = idx * 4;
          const dr = buf[i] - bgR;
          const dg = buf[i + 1] - bgG;
          const db = buf[i + 2] - bgB;
          const dist = Math.sqrt(dr * dr + dg * dg + db * db);
          if (dist < item.distThresh + 20) {
            buf[i + 3] = Math.round(buf[i + 3] * (zeroNeighbors >= 2 ? 0.35 : 0.68));
          }
        }
      }
    }

    // 计算非透明像素包围盒，自动收紧顶部多余透明留白（保留 3% 头部呼吸感）
    let minY = h;
    let maxY = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (buf[(y * w + x) * 4 + 3] > 28) {
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    const cropTop = Math.max(0, minY - Math.round(h * 0.025));
    const cropHeight = Math.max(64, h - cropTop);

    const trimmedBuf = await sharp(buf, { raw: { width: w, height: h, channels: 4 } })
      .extract({ left: 0, top: cropTop, width: w, height: cropHeight })
      .resize(960, 1024, { fit: 'contain', position: 'south', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp({ quality: 92, effort: 5 })
      .toBuffer();

    const dstPath = path.join(PLATES_DIR, item.dst);
    await fs.writeFile(dstPath, trimmedBuf);
    console.log(
      `[V18 BUST OK] ${item.dst} (bg=[${bgR},${bgG},${bgB}], cropTop=${cropTop}/${h}, ${Math.round(trimmedBuf.length / 1024)} KB)`,
    );
  }
}

// ============================================================================
// ComfyUI 通用串行执行器
// ============================================================================
async function runComfy(
  positive: string,
  negative: string,
  width: number,
  height: number,
  seed: number,
  tag: string,
  steps = 22,
): Promise<Buffer> {
  const workflow = {
    '1': { class_type: 'UNETLoader', inputs: { unet_name: 'moss_image_sft_int8_convrot.safetensors', weight_dtype: 'default' } },
    '2': { class_type: 'CLIPLoader', inputs: { clip_name: 'qwen3.5_9b_w4a8_gptq.safetensors', type: 'moss_image', device: 'default' } },
    '3': { class_type: 'VAELoader', inputs: { vae_name: 'flux2-vae.safetensors' } },
    '4': { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: positive } },
    '5': { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: negative } },
    '6': { class_type: 'EmptyFlux2LatentImage', inputs: { width, height, batch_size: 1 } },
    '7': {
      class_type: 'KSampler',
      inputs: {
        model: ['1', 0],
        positive: ['4', 0],
        negative: ['5', 0],
        latent_image: ['6', 0],
        seed,
        steps,
        cfg: 4.2,
        sampler_name: 'euler',
        scheduler: 'simple',
        denoise: 1.0,
      },
    },
    '8': { class_type: 'VAEDecode', inputs: { samples: ['7', 0], vae: ['3', 0] } },
    '9': { class_type: 'SaveImage', inputs: { images: ['8', 0], filename_prefix: `kalain_v18_${tag}` } },
  };

  const res = await fetch(`${COMFY_BASE}/prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: workflow, client_id: `kalain_v18_${tag}` }),
  });
  if (!res.ok) throw new Error(`Comfy submit failed: HTTP ${res.status} ${await res.text()}`);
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
    if (entry.status?.status_str === 'error') throw new Error(`Comfy failed for ${tag}`);
    if (entry.status?.completed && entry.outputs) {
      for (const nodeOut of Object.values(entry.outputs)) {
        if (nodeOut.images?.length) {
          imgInfo = nodeOut.images[0];
          break;
        }
      }
      if (imgInfo) break;
    }
  }

  const q = new URLSearchParams({ filename: imgInfo.filename, subfolder: imgInfo.subfolder, type: imgInfo.type });
  const vRes = await fetch(`${COMFY_BASE}/view?${q.toString()}`);
  if (!vRes.ok) throw new Error(`View failed: HTTP ${vRes.status}`);
  return Buffer.from(await vRes.arrayBuffer());
}

// ============================================================================
// PART 2: 4 处城镇设施 CG — 100% 锁死 V7「火焰纹章：风花雪月 + 圣兽之王」低饱和古典半厚涂风格
// ============================================================================
const V7_FACILITY_STYLE =
  '古典高雅西幻RPG室内与角色一体原画，火焰纹章风花雪月与圣兽之王高精原画半厚涂厚涂风格，16:9宽景。柔和低饱和古典贵族色调，温润细腻的手绘半厚涂质感与自然侧窗光影，极细柔和暖色描边、无粗黑赛璐璐轮廓、无高饱和卡通平涂感、绝对零噪点零颗粒。人物面容典雅精致、头身比修长写实偏古典日系美型，与室内木石环境在同一光照透视下自然融合。构图严格遵循：人物位于画面左侧三分之一处自然站在柜台或工坊台后温和致意，右侧三分之二为静谧高雅、景深通透的古典室内空间。';

const V7_FACILITY_NEG =
  '赛璐璐平涂，粗黑描边，夸张大眼萌系，日漫TV动画，美式卡通，高饱和荧光色，廉价手游风，噪点，颗粒感，胶片颗粒，油画粗糙糊团，低分辨率模糊，畸形手部，多手指，水印，文字，字母，UI界面，边框，拼贴抠图感';

const FACILITY_JOBS = [
  {
    id: 'guild',
    seed: 2026118001,
    positive:
      `${V7_FACILITY_STYLE} 灰棘堡「星环冒险者公会」议事大厅内部。画面左侧三分之一处，气质清雅端庄的年轻浅蜜金色编发女执事首席接待员「艾琳」自然站在胡桃木星盘接待台后，沉静温柔的蔚蓝眼眸微笑望向镜头，身穿低饱和皇家深靛蓝与象牙白复古金线刺绣公会礼服与暗酒红领结，纤手轻执白色羽毛笔与羊皮卷宗。高挑石拱窗透入柔和温暖的北方晨光洒在发丝与织物上。画面右侧三分之二是庄严典雅的暖灰石砌拱廊大厅、暗红金星挂毯、厚重橡木悬赏板与古籍架。无文字无水印。`,
  },
  {
    id: 'blacksmith',
    seed: 2026118002,
    positive:
      `${V7_FACILITY_STYLE} 灰棘堡「霍尔格铁匠铺」古典西幻工坊内部。画面左侧三分之一处，沉稳豪迈、富有中世纪骑士团名匠气度的壮年铁匠「霍尔格」自然站在重型铸铁铁砧旁，修剪整洁的栗棕短须、温和坚毅的琥珀眼眸，身穿低饱和象牙白卷袖粗亚麻衫与做旧暗酒红厚革工匠围裙、胸前别着古铜八芒星徽扣，宽厚有力的手轻按锻锤柄。身后石砌锻炉燃着温润克制的琥珀炉火，与高窗洒入的清凉晨光交织出高级冷暖层次。画面右侧三分之二是整齐陈列冷钢长剑、精炼铁锭与骑士塔盾的深木兵器架与石壁。绝非卡通画风，无文字无水印。`,
  },
  {
    id: 'market',
    seed: 2026118003,
    positive:
      `${V7_FACILITY_STYLE} 灰棘堡「金色天平商行」古典贵族商馆交易厅内部。画面左侧三分之一处，端庄从容的银白长卷发女掌柜「莉亚娜」自然站在抛光胡桃木长柜台后，清澈温润的琥珀金眸浅笑注视前方，身着低饱和苍松墨绿天鹅绒与象牙白蕾丝古金滚边古典商会长裙，纤手轻触柜台上的古董黄铜双盘天平与羊皮账簿。温暖柔和的侧面窗光勾勒出极其细腻的丝绸与金属笔触。画面右侧三分之二是沉稳的深橡木雕花货架、青瓷药膏罐、淡紫微光星苔水晶瓶与石柱大厅。无文字无水印。`,
  },
  {
    id: 'tavern',
    seed: 2026118004,
    positive:
      `${V7_FACILITY_STYLE} 灰棘堡「断剑与麦酒酒馆」温馨沉稳的古典西幻旅宿大厅内部。画面左侧三分之一处，温婉明朗的暖栗红色波浪长发女老板娘「米拉」自然站在温润光滑的厚橡木吧台后，清透松绿双眸含笑，身着低饱和象牙白复古亚麻泡泡袖衬衣与暗酒红织锦系带束腰裙，双手轻扶吧台上一杯盛满琥珀色麦酒与细密泡沫的玻璃杯。壁炉柔和暖光与窗边清晨天光共同营造出极其典雅高级的手绘光影。画面右侧三分之二是古朴橡木穹梁大厅、燃着暖火的石砌壁炉、古铜断剑纹章与陈年橡木酒桶。无文字无水印。`,
  },
];

// ============================================================================
// PART 3: 全部 13 个职业技能同画风手绘彩绘原画图标 (src/ui/art/icons/skill_*.webp)
// ============================================================================
const SKILL_STYLE =
  '古典高雅西幻RPG手绘技能图标原画，碧蓝幻想、圣兽之王与火焰纹章风花雪月高精半厚涂游戏图标风格，1:1正方构图。深邃星夜靛蓝暗底居中特写构图，极具视觉冲击力与辨识度，金属、魔法与元素光泽细腻高雅，笔触锐利柔滑、零噪点、绝无外框边框、无文字无数字无水印。';

const SKILL_NEG =
  '边框，相框，UI按钮，圆框，文字，字母，数字，水印，扁平矢量图标，单色线稿，简笔画，廉价卡通，噪点，颗粒糊团，模糊，人物全身';

const SKILL_JOBS = [
  {
    id: 'skill_diagonal_slash',
    seed: 2026119001,
    positive: `${SKILL_STYLE} 一柄冷冽锋利的古典精钢骑士长剑斜向疾斩而出，剑锋拖曳出凌厉耀眼的银白与淡香槟金色弧形剑气斩芒，飞溅数点微光火星。`,
  },
  {
    id: 'skill_shield_breaker',
    seed: 2026119002,
    positive: `${SKILL_STYLE} 一柄厚重赤铁镶金重剑自上而下雷霆重劈，将一块坚硬岩石铁盾劈出炽烈金红裂纹并崩碎飞溅岩片，充满破甲震撼力。`,
  },
  {
    id: 'skill_counter_stance',
    seed: 2026119003,
    positive: `${SKILL_STYLE} 一面雕刻八芒星纹章的古银重骑士盾牌与斜举精钢长剑交叉成迎击架势，盾面泛起清冽翡翠青与淡金反击辉光波纹。`,
  },
  {
    id: 'skill_acid_blade',
    seed: 2026119004,
    positive: `${SKILL_STYLE} 锋利精钢骑士剑刃被晶莹剔透的翡翠幽绿炼金矿酸液缠绕浸染，剑锋滴落散发淡绿雾气的强酸珠，充满炼金附魔质感。`,
  },
  {
    id: 'skill_gale_volley',
    seed: 2026119005,
    positive: `${SKILL_STYLE} 两支古朴雕花桦木白羽箭并排疾驰破空，箭身缠绕灵动清透的苍青银白旋风气流与两片飘飞苍松叶，速度感极强。`,
  },
  {
    id: 'skill_gap_snipe',
    seed: 2026119006,
    positive: `${SKILL_STYLE} 一支闪耀炽金破甲尖芒的精钢重箭精准贯穿厚重暗岩铠甲缝隙，击穿点迸发夺目金红星芒与拉长光尾。`,
  },
  {
    id: 'skill_acid_arrow',
    seed: 2026119007,
    positive: `${SKILL_STYLE} 一支拉满蓄势的精钢游侠羽箭，锐利箭簇包裹着翠绿发亮的炼金腐蚀酸液球与袅袅碧绿蚀雾，极具剧毒附魔美感。`,
  },
  {
    id: 'skill_greythorn_snare',
    seed: 2026119008,
    positive: `${SKILL_STYLE} 盘旋交织的暗银灰带刺荆棘藤蔓组成圆形荒野陷阱结界，荆棘间闪烁幽冷星青与淡紫魔法陷阱符文微光。`,
  },
  {
    id: 'skill_ether_bolt',
    seed: 2026119009,
    positive: `${SKILL_STYLE} 一枚璀璨晶莹的冰蓝与星辉紫奥术飞弹光核破空疾射，拖曳着华丽星尘与光晶碎片尾迹。`,
  },
  {
    id: 'skill_leyline_converge',
    seed: 2026119010,
    positive: `${SKILL_STYLE} 宏伟精密的古金与星辰蓝紫双层占星咏唱法阵悬浮绽放，中心升腾起耀眼磅礴的地脉星素光柱与浮空晶石。`,
  },
  {
    id: 'skill_starlight_aegis',
    seed: 2026119011,
    positive: `${SKILL_STYLE} 一层晶莹圣洁的穹顶状星辉水晶护盾结界，表面浮现纤细鎏金星轨与八芒星辉，散发柔和天蓝淡紫守护光芒。`,
  },
  {
    id: 'skill_starmoss_infusion',
    seed: 2026119012,
    positive: `${SKILL_STYLE} 一枚镶嵌星素晶石的古铜星环法杖顶端缠绕发光薰衣草紫与青萤星苔草，升起柔和宁静的星尘回魔光粒。`,
  },
  {
    id: 'skill_ironwall_charge',
    seed: 2026119013,
    positive: `${SKILL_STYLE} 一面铭刻炽金八芒星浮雕的厚重赤铁骑士巨型塔盾裹挟烈金破阵冲击波与绯红战气全速冲锋撞击，史诗感十足。`,
  },
];

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  await fs.mkdir(path.join(OUT_DIR, 'skills'), { recursive: true });

  console.log('=== STEP 1: V7 BUST CLEAN TRANSPARENT CUTOUT + HEADROOM TRIM ===');
  await extractCleanV7Busts();

  console.log('=== STEP 2: 4 V7-UNIFIED CLASSICAL PAINTERLY FACILITY CGS ===');
  for (const job of FACILITY_JOBS) {
    const t0 = Date.now();
    console.log(`[V18 FACILITY] Generating ${job.id} (1536x864 -> 1920x1080 V7 classical painterly)...`);
    const pngBuf = await runComfy(job.positive, V7_FACILITY_NEG, 1536, 864, job.seed, `fac_${job.id}`, 22);
    await fs.writeFile(path.join(OUT_DIR, `${job.id}.png`), pngBuf);
    const dstWebp = path.join(SCENES_DIR, `${job.id}.webp`);
    await sharp(pngBuf)
      .resize(1920, 1080, { kernel: 'lanczos3' })
      .webp({ quality: 92, effort: 5 })
      .toFile(dstWebp);
    const stat = await fs.stat(dstWebp);
    console.log(`[V18 FACILITY OK] ${job.id}.webp (${Math.round(stat.size / 1024)} KB) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  }

  console.log('=== STEP 3: 13 GRANBLUE/V7 PAINTERLY SKILL ARTWORK ICONS ===');
  for (const job of SKILL_JOBS) {
    const t0 = Date.now();
    console.log(`[V18 SKILL ICON] Generating ${job.id} (512x512 -> 256x256)...`);
    const pngBuf = await runComfy(job.positive, SKILL_NEG, 512, 512, job.seed, job.id, 18);
    await fs.writeFile(path.join(OUT_DIR, 'skills', `${job.id}.png`), pngBuf);
    const dstWebp = path.join(ICONS_DIR, `${job.id}.webp`);
    await sharp(pngBuf)
      .resize(256, 256, { kernel: 'lanczos3' })
      .webp({ quality: 92, effort: 5 })
      .toFile(dstWebp);
    const stat = await fs.stat(dstWebp);
    console.log(`[V18 SKILL ICON OK] ${job.id}.webp (${Math.round(stat.size / 1024)} KB) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  }

  console.log('=== ALL V18 UNIFIED ART ASSETS COMPLETE ===');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
