/**
 * 《卡莱恩编年史》V22 本地 ComfyUI MOSS-Image 一键收口补绘管线（23 项资产）
 *
 * 目标：彻底根除跨代笔触差异（早期日漫线稿 / 平涂卡通风 / 缺失图标），
 * 统一为「古典柔和半厚涂 · 无粗黑勾线 · 通透晨光」的同一代笔墨。
 *
 * 覆盖范围
 *   --target=facilities   (4)  guild / blacksmith / market / tavern —— 右侧 55% 低频柔焦呼吸区
 *   --target=classes      (4)  squire / ranger / arcanist（去线稿统一 3/4 朝右）+ leyline_artificer（魔导工匠重设剪影）
 *   --target=monsters     (4)  rock_hare / grey_jackal / ore_mole / red_claw_lizard —— 升级为 froststar_warden 同款扎实厚涂
 *   --target=equip-icons  (11) 补齐 ArtSlot.tsx 中 ITEM_ICON_FALLBACK_MAP 顶替的全部缺失装备图标
 *   --target=all
 *
 * 严格纯白免抠（HANDOFF 红线：minChannel >= 244 && chroma <= 9，严禁 lum >= 216 宽泛阈值）：
 *   - 从画布四边泛洪清除连通纯白；
 *   - 对「弓弦、法杖星环、头后光环」等封闭白底，仅清除面积 < 3% 画布的封闭内区，绝不啃穿浅金发/银发/白袍；
 *   - 1px 边缘抗锯齿去白边，落盘 WebP(q92, alphaQuality 100)。
 *
 * 用法（本机 D:\西幻冒险）：
 *   cmd.exe /c "D:\ComfyUI\启动MOSS.cmd" --no-browser
 *   npm run gen-v22-art -- --dry-run
 *   npm run gen-v22-art -- --target=equip-icons
 *   npm run gen-v22-art -- --target=all
 *   npm run gen-v22-art -- --target=classes --force      # 强制重绘
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const ART_DIR = path.join(ROOT, 'src/ui/art');
const OUT_DIR = path.join(ROOT, 'output/v22_moss');
const RAW_DIR = path.join(OUT_DIR, 'raw');
const QA_DIR = path.join(OUT_DIR, 'qa');

const COMFY_BASE = (process.env.COMFY_BASE ?? 'http://127.0.0.1:8189').replace(/\/$/, '');
const MODEL_UNET = process.env.MOSS_UNET ?? 'moss_image_sft_int8_convrot.safetensors';
const MODEL_CLIP = process.env.MOSS_CLIP ?? 'qwen3.5_9b_w4a8_gptq.safetensors';
const MODEL_VAE = process.env.MOSS_VAE ?? 'flux2-vae.safetensors';

type Target = 'facilities' | 'classes' | 'monsters' | 'equip-icons';
type Kind = 'scene' | 'plate' | 'icon';

interface ArtJob {
  readonly id: string;
  readonly target: Target;
  readonly kind: Kind;
  readonly width: number;
  readonly height: number;
  readonly seed: number;
  readonly steps: number;
  readonly prompt: string;
  readonly negative: string;
  readonly note: string;
  /** 出图后水平镜像：用于把 MOSS 习惯的「朝右」魔物立绘翻转为与既有立绘库一致的「朝左」 */
  readonly mirror?: boolean;
}

const STYLE =
  '顶级西幻JRPG游戏高精度美术资产，古典柔和半厚涂（painterly semi-thick paint），无粗黑漫画勾线、无赛璐珞硬边阴影，' +
  '通透澄澈的清晨自然光，高级干净的高级灰阶与冷暖对比，笔触细腻扎实，细节锐利清晰，色彩清朗不脏不雾';

const NEG_COMMON =
  '粗黑勾线，漫画线稿，赛璐珞平涂，塑料感，油腻高光，低分辨率，模糊，失焦，噪点，颗粒，过曝泛白，' +
  '文字，字母，水印，签名，UI界面，边框，方框背景，现代建筑，畸变手指，多余肢体';

const NEG_WHITE_BG = `${NEG_COMMON}，彩色背景，环境道具，场景背景，灰底，渐变背景，多个主体`;

const FACILITIES: ArtJob[] = [
  {
    id: 'guild',
    target: 'facilities',
    kind: 'scene',
    width: 1920,
    height: 1080,
    seed: 2026120401,
    steps: 26,
    note: '星环冒险者公会 · 右侧 55% 低频柔焦呼吸区',
    prompt:
      `${STYLE}。北境「星环冒险者公会」室内全景：左侧三分之二为深色橡木悬赏名册墙、黄铜星环纹章、悬挂的绯红金星公会旗、` +
      '一张摆放委托卷轴与羽毛笔的长桌；右侧 55% 画面为低频柔焦的空气纵深（虚化的木柱、暖光尘埃与远景窗格晨光），' +
      '留出干净通透的呼吸区以衬托无框文字；清晨金色阳光自左上高窗斜射入室内，尘埃可见，质感温润高级，无人物特写，无文字。',
    negative: `${NEG_COMMON}，人物特写，大头像，昏暗，黄褐色滤镜，浓雾`,
  },
  {
    id: 'blacksmith',
    target: 'facilities',
    kind: 'scene',
    width: 1920,
    height: 1080,
    seed: 2026120402,
    steps: 26,
    note: '铁匠铺 · 铁匠霍尔格半身，五官与其余 NPC 统一',
    prompt:
      `${STYLE}。北境灰棘堡「铁匠铺」室内全景：左侧是烧红的锻炉与铁砧、悬挂的成排刀剑与半成品铠甲，暖橙炉火与窗外清冷晨光交叠；` +
      '画面左侧三分之一处是一位四十余岁的中年铁匠霍尔格半身侧影（棕褐短发与短须、皮革围裙、卷起袖口的粗布衬衣、前臂结实），' +
      '五官刻画写实细腻、比例准确、神情专注，与典雅半厚涂 NPC 立绘完全同代笔触；' +
      '右侧 55% 为低频柔焦的室内纵深与空气感留白，无文字。',
    negative: `${NEG_COMMON}，动漫大眼，卡通脸，Q版，写实照片，浓烟滚滚，昏暗`,
  },
  {
    id: 'market',
    target: 'facilities',
    kind: 'scene',
    width: 1920,
    height: 1080,
    seed: 2026120403,
    steps: 26,
    note: '行商集市 · 右侧 55% 呼吸区',
    prompt:
      `${STYLE}。北境「行商集市」室内/半室内全景：左侧为木质货摊与条纹布棚，摊上整齐陈列赤铁矿石、星苔花束、皮革卷与铜制天平，` +
      '暖金色晨光穿过布棚缝隙洒在货品与石板地面上，质感清透干净；右侧 55% 为低频柔焦的集市纵深（虚化的木柱、飘动的布幔与光尘），' +
      '留出通透呼吸区以衬托无框文字，无人物特写，无文字。',
    negative: `${NEG_COMMON}，杂乱堆叠，脏污，拥挤人群，特写人脸`,
  },
  {
    id: 'tavern',
    target: 'facilities',
    kind: 'scene',
    width: 1920,
    height: 1080,
    seed: 2026120404,
    steps: 26,
    note: '酒馆 · 右侧 55% 呼吸区',
    prompt:
      `${STYLE}。北境「麦穗与断剑酒馆」室内全景：左侧为深色橡木吧台、成排锡制酒杯与酒桶、壁炉余烬的暖光、悬挂的铜制吊灯与断剑装饰；` +
      '窗外清冽的北境晨光透过彩绘玻璃落在木地板上，冷暖对比干净高级；右侧 55% 为低频柔焦的室内纵深与暖光尘埃，' +
      '留出通透呼吸区以衬托无框文字，无人物特写，无文字。',
    negative: `${NEG_COMMON}，昏暗，乌烟瘴气，醉酒人群，特写人脸`,
  },
];

const CLASSES: ArtJob[] = [
  {
    id: 'class_squire',
    target: 'classes',
    kind: 'plate',
    width: 896,
    height: 1024,
    seed: 2026120411,
    steps: 28,
    note: '见习剑士 · 去早期日漫线稿，统一 3/4 朝右',
    prompt:
      `${STYLE}。西幻RPG「见习剑士」全身角色立绘，纯白背景：十六七岁的少年，短栗色头发、清亮眼神，` +
      '身着粗布深蓝衬衣与轻质皮甲护胸、皮质护腕与绑腿，右手持一柄朴素的赤铁单手长剑、左手持小圆木盾，' +
      '身体呈 3/4 侧身朝画面右方，重心自然，衣褶与皮革纹理细腻，' +
      '五官比例写实柔和、笔触与二转职业立绘完全同代，无粗黑描边，纯白背景，无文字。',
    negative: `${NEG_WHITE_BG}，日漫线稿，粗黑描边，赛璐珞，Q版，双人，武器扭曲`,
  },
  {
    id: 'class_ranger',
    target: 'classes',
    kind: 'plate',
    width: 896,
    height: 1024,
    seed: 2026120412,
    steps: 28,
    note: '林地游侠 · 统一 3/4 朝右（战场镜像修正的前置）',
    prompt:
      `${STYLE}。西幻RPG「林地游侠」女性全身角色立绘，纯白背景：二十岁上下的年轻女游侠，深栗色长发以皮绳束成低马尾，` +
      '身着苔绿与棕褐配色的轻皮甲、短披风与高筒皮靴，背负箭袋，双手持一张修长的杉木长弓，' +
      '身体 3/4 侧身朝画面右方、拉弓姿态克制优雅，皮革与木纹质感细腻，' +
      '五官柔美写实、笔触与二转职业立绘完全同代，无粗黑描边，纯白背景，无文字。',
    negative: `${NEG_WHITE_BG}，日漫大眼，粗黑描边，赛璐珞，Q版，弓弦断裂，双人`,
  },
  {
    id: 'class_arcanist',
    target: 'classes',
    kind: 'plate',
    width: 896,
    height: 1024,
    seed: 2026120413,
    steps: 28,
    note: '星素学徒 · 去日漫深色线稿',
    prompt:
      `${STYLE}。西幻RPG「星素学徒」女性全身角色立绘，纯白背景：十八岁上下的少女，银灰色短发、眸色清透，` +
      '身着学院风的深蓝与月白配色长袍、腰间系星纹腰带、肩覆轻质护肩，双手持一柄木质法杖，杖顶镶嵌一枚微微发光的星苔水晶；' +
      '身体 3/4 侧身朝画面右方，长袍下摆自然垂落，织物与金属细饰质感细腻，' +
      '五官柔美写实、笔触与二转职业立绘完全同代，无粗黑描边，纯白背景，无文字。',
    negative: `${NEG_WHITE_BG}，日漫大眼，粗黑描边，赛璐珞，Q版，法杖扭曲，双人`,
  },
  {
    id: 'class_leyline_artificer',
    target: 'classes',
    kind: 'plate',
    width: 896,
    height: 1024,
    seed: 2026120414,
    steps: 30,
    note: '魔导工匠 · 鎏金黄铜护目镜 + 皮革工装燕尾短袍 + 机械导魔臂铠 + 悬浮星枢炮台核心',
    prompt:
      `${STYLE}。西幻RPG「魔导工匠」女性全身角色立绘，纯白背景：二十四五岁的工匠少女，深棕卷发利落束起，` +
      '额上架着一副鎏金黄铜护目镜（齿轮纹饰、镜片半透明琥珀色），身着深褐皮革工装燕尾短袍（内衬米白衬衣、外挂工具皮带与铆钉），' +
      '左臂覆机械导魔臂铠（黄铜与星铁拼接、关节处透出微微星蓝能量纹路），' +
      '身侧悬浮着一座小型「星枢魔导炮台核心」（黄铜环轨 + 悬浮星蓝晶体，带细微能量弧光），' +
      '身体 3/4 侧身朝画面右方，姿态自信干练，皮革、黄铜、金属与发光晶体材质层次分明，' +
      '与大魔导师的法师兜帽长袍剪影完全区分，无粗黑描边，纯白背景，无文字。',
    negative: `${NEG_WHITE_BG}，法师长袍兜帽，日漫大眼，粗黑描边，赛璐珞，Q版，机械结构崩坏，双人`,
  },
];

const MONSTERS: ArtJob[] = [
  {
    id: 'mon_rock_hare',
    target: 'monsters',
    kind: 'plate',
    width: 1024,
    height: 1024,
    seed: 2026120421,
    steps: 28,
    note: '长耳岩兔 · 平涂卡通 → 扎实厚涂',
    mirror: true,
    prompt:
      `${STYLE}。西幻RPG魔物图鉴立绘，纯白背景：「长耳岩兔」全身，一只岩石质感的巨型野兔，` +
      '双耳极长且覆有灰白石片，皮毛与岩块融合，四肢强健带碎石颗粒，眼神警觉，' +
      '身体 3/4 朝画面右方、呈即将疾跃的蓄力姿态，毛皮与岩石纹理扎实厚重、光影体积感强，' +
      '与「霜星古殿守卫」同级别的厚涂质感，纯白背景，无文字。',
    negative: `${NEG_WHITE_BG}，可爱卡通，Q版，扁平色块，塑料光泽，双头`,
  },
  {
    id: 'mon_grey_jackal',
    target: 'monsters',
    kind: 'plate',
    width: 1024,
    height: 1024,
    seed: 2026120422,
    steps: 28,
    note: '灰鬃豺狼 · 扎实厚涂',
    mirror: true,
    prompt:
      `${STYLE}。西幻RPG魔物图鉴立绘，纯白背景：「灰鬃豺狼」全身，一头肩高及腰的灰鬃巨狼，` +
      '颈背鬃毛粗硬如铁刺、耳尖残缺、利爪扣地、口鼻微龇露出獠牙，暗铜色眼睛，' +
      '身体 3/4 朝画面右方、呈低伏潜行的扑击姿态，毛发层次与肌肉结构扎实、体积光影强烈，' +
      '纯白背景，无文字。',
    negative: `${NEG_WHITE_BG}，可爱卡通，Q版，扁平色块，塑料光泽，多头多尾`,
  },
  {
    id: 'mon_ore_mole',
    target: 'monsters',
    kind: 'plate',
    width: 1024,
    height: 1024,
    seed: 2026120423,
    steps: 28,
    note: '噬矿地鼠 · 扎实厚涂',
    mirror: true,
    prompt:
      `${STYLE}。西幻RPG魔物图鉴立绘，纯白背景：「噬矿地鼠」全身，一只体型如小猪的巨型地鼠，` +
      '前肢是覆着赤铁矿结晶的巨爪、吻部突出、门齿泛着金属光泽、皮毛混着矿粉与碎石，' +
      '身体 3/4 朝画面右方、半身自地面钻出呈挖掘姿态，土石与结晶质感扎实，' +
      '纯白背景，无文字。',
    negative: `${NEG_WHITE_BG}，可爱卡通，Q版，扁平色块，塑料光泽，地面场景`,
  },
  {
    id: 'mon_red_claw_lizard',
    target: 'monsters',
    kind: 'plate',
    width: 1024,
    height: 1024,
    seed: 2026120424,
    steps: 28,
    note: '赤爪岩蜥 · 扎实厚涂',
    mirror: true,
    prompt:
      `${STYLE}。西幻RPG魔物图鉴立绘，纯白背景：「赤爪岩蜥」全身，一头肩高及胸的岩蜥，` +
      '赤褐色鳞甲如层叠赤铁岩片、背脊生骨刺、前爪赤红且覆结晶、细长尾端带刺锤，' +
      '口部微张滴落酸液、暗绿眼瞳，身体 3/4 朝画面右方、呈警戒俯冲姿态，' +
      '鳞甲与结晶质感扎实厚重、光影体积强，纯白背景，无文字。',
    negative: `${NEG_WHITE_BG}，可爱卡通，Q版，扁平色块，塑料光泽，多头，龙翼`,
  },
];

const EQUIP_ICONS: ArtJob[] = [
  { id: 'equip_starter_iron_blade', name: '铁制单手长剑', desc: '朴素的赤铁单手长剑，剑身笔直略窄、十字护手、皮革缠柄与圆配重球，剑刃带细微锻打纹理' },
  { id: 'equip_starter_hunter_bow', name: '杉木猎弓', desc: '一张杉木单体猎弓，木质纹理清晰、弓臂缠麻绳加固、配一支羽箭' },
  { id: 'equip_starter_astral_wand', name: '星素木杖', desc: '一柄短木法杖，杖身绕细铜箍、杖顶镶嵌一枚淡蓝星苔水晶并透出微光' },
  { id: 'equip_starter_traveler_tunic', name: '旅人厚布上衣', desc: '一件厚实亚麻旅人外衣，翻领、皮质系带与前襟缝线可见，袖口略磨旧' },
  { id: 'equip_jackal_fang_talisman', name: '豺牙护符', desc: '一枚骨质护符，以皮绳连接、中央镶一枚灰白豺狼獠牙、缀黄铜小环' },
  { id: 'equip_crimson_red_iron_katana', name: '赤铁绯刃太刀', desc: '一柄赤铁太刀，刃身微弯呈绯红锻纹、刀镡为圆形星纹、柄卷深红丝绳' },
  { id: 'equip_venom_thorn_longbow', name: '毒棘长弓', desc: '一张以荆棘木制成的长弓，弓臂缠绕墨绿藤刺、弓弦泛着淡淡毒绿光泽' },
  { id: 'equip_lizard_scale_coat', name: '岩蜥鳞外套', desc: '一件以赤褐岩蜥鳞片编缀的护身外套，鳞片层叠、肩部覆轻甲片、皮质束带' },
  { id: 'equip_star_iron_robe', name: '星铁法袍', desc: '一件深蓝星铁织纹法袍，袍边绣银白星轨纹、腰系细银链与星形扣' },
  { id: 'equip_froststar_scepter', name: '霜星权杖', desc: '一柄霜星权杖，银白杖身缠绕霜纹、顶端为六棱冰晶与悬浮的星芒核心' },
  { id: 'equip_glacier_bloodblade', name: '冰川血刃', desc: '一柄巨剑，刃身半透明如冰川、内部流有绯红血纹、护手为霜铁铸成的兽首' },
].map((item, idx) => ({
  id: item.id,
  target: 'equip-icons' as Target,
  kind: 'icon' as Kind,
  width: 1024,
  height: 1024,
  seed: 2026120500 + idx,
  steps: 24,
  note: `${item.name} · 补齐 ITEM_ICON_FALLBACK_MAP 缺失图标`,
  prompt:
    `${STYLE}。西幻RPG游戏物品图标（item icon），纯白背景、单一居中物件、无人物、无场景：${item.desc}。` +
    '物体完整居中、轮廓清晰、正 3/4 侧视微俯，材质与锻打、织物、骨骼、晶体质感细腻可辨，' +
    '柔和的顶部主光与清冷反射光，无投影残留、无底座、无画框，纯白背景，无文字。',
  negative: `${NEG_WHITE_BG}，手，人物，多件物品，堆叠，阴影投在地面，深色背景，卡通简笔`,
}));

const ALL_JOBS: ArtJob[] = [...FACILITIES, ...CLASSES, ...MONSTERS, ...EQUIP_ICONS];

const TARGET_DEST: Record<Target, string> = {
  facilities: path.join(ART_DIR, 'scenes'),
  classes: path.join(ART_DIR, 'plates'),
  monsters: path.join(ART_DIR, 'plates'),
  'equip-icons': path.join(ART_DIR, 'icons'),
};

// ---------------- ComfyUI ----------------
function buildTxt2ImgWorkflow(job: ArtJob): Record<string, unknown> {
  return {
    '1': { class_type: 'UNETLoader', inputs: { unet_name: MODEL_UNET, weight_dtype: 'default' } },
    '2': { class_type: 'CLIPLoader', inputs: { clip_name: MODEL_CLIP, type: 'moss_image', device: 'default' } },
    '3': { class_type: 'VAELoader', inputs: { vae_name: MODEL_VAE } },
    '4': { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: job.prompt } },
    '5': { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: job.negative } },
    '6': { class_type: 'EmptyFlux2LatentImage', inputs: { width: job.width, height: job.height, batch_size: 1 } },
    '7': {
      class_type: 'KSampler',
      inputs: {
        model: ['1', 0],
        positive: ['4', 0],
        negative: ['5', 0],
        latent_image: ['6', 0],
        seed: job.seed,
        steps: job.steps,
        cfg: 4.5,
        sampler_name: 'euler',
        scheduler: 'simple',
        denoise: 1,
      },
    },
    '8': { class_type: 'VAEDecode', inputs: { samples: ['7', 0], vae: ['3', 0] } },
    '9': { class_type: 'SaveImage', inputs: { images: ['8', 0], filename_prefix: `kalain_v22_${job.id}` } },
  };
}

async function comfyHealthy(): Promise<boolean> {
  try {
    const res = await fetch(`${COMFY_BASE}/system_stats`, { signal: AbortSignal.timeout(4000) });
    return res.ok;
  } catch {
    return false;
  }
}

async function runComfyPrompt(prompt: Record<string, unknown>, clientId: string): Promise<Buffer> {
  const res = await fetch(`${COMFY_BASE}/prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, client_id: clientId }),
  });
  if (!res.ok) throw new Error(`提交任务失败: HTTP ${res.status} ${await res.text()}`);
  const { prompt_id: promptId } = (await res.json()) as { prompt_id: string };

  const deadline = Date.now() + 20 * 60 * 1000;
  for (;;) {
    if (Date.now() > deadline) throw new Error(`ComfyUI 任务 ${promptId} 超时（>20min）`);
    await new Promise((r) => setTimeout(r, 1500));
    const hRes = await fetch(`${COMFY_BASE}/history/${promptId}`);
    if (!hRes.ok) continue;
    const hist = (await hRes.json()) as Record<
      string,
      {
        status?: { completed?: boolean; status_str?: string };
        outputs?: Record<string, { images?: Array<{ filename: string; subfolder: string; type: string }> }>;
      }
    >;
    const entry = hist[promptId];
    if (!entry) continue;
    if (entry.status?.status_str === 'error') throw new Error(`ComfyUI 任务 ${promptId} 执行失败`);
    if (entry.status?.completed && entry.outputs) {
      for (const nodeOut of Object.values(entry.outputs)) {
        const image = nodeOut.images?.[0];
        if (!image) continue;
        const q = new URLSearchParams({ filename: image.filename, subfolder: image.subfolder, type: image.type });
        const viewRes = await fetch(`${COMFY_BASE}/view?${q.toString()}`);
        if (!viewRes.ok) throw new Error(`拉取出图失败: HTTP ${viewRes.status}`);
        return Buffer.from(await viewRes.arrayBuffer());
      }
    }
  }
}

// ---------------- 严格纯白免抠 ----------------
const BG_MIN_CHANNEL = 244;
const BG_MAX_CHROMA = 9;
const HOLE_MAX_RATIO = 0.12;

async function strictWhiteCutout(png: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width;
  const h = info.height;
  const n = w * h;
  const buf = Buffer.from(data);

  const isStrictWhite = (idx: number): boolean => {
    const i = idx * 4;
    const r = buf[i], g = buf[i + 1], b = buf[i + 2];
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    if (mn < BG_MIN_CHANNEL) return false;
    if (mx - mn > BG_MAX_CHROMA) return false;
    return true;
  };

  // 1) 四边泛洪：连通纯白全部清除
  const visited = new Uint8Array(n);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  const push = (idx: number) => {
    if (visited[idx]) return;
    if (!isStrictWhite(idx)) return;
    visited[idx] = 1;
    queue[tail++] = idx;
  };
  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    push(y * w);
    push(w - 1 + y * w);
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

  // 2) 封闭白底（弓弦内三角、法杖星环、头后光环、长弓箭面）：
  //    a. 面积 < HOLE_MAX_RATIO 画布的封闭内区一律清除；
  //    b. 面积更大的，若整块是「无渐变的平涂纯白」（均值 >= 250 且色度极低），同样按底板清除，
  //       而真实白袍/白发有明暗过渡，不会被误啃。
  const cleared = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (visited[i]) cleared[i] = 1;
  const innerVisited = new Uint8Array(n);
  const compQueue = new Int32Array(n);
  for (let start = 0; start < n; start++) {
    if (cleared[start] || innerVisited[start] || !isStrictWhite(start)) continue;
    let hd = 0;
    let tl = 0;
    compQueue[tl++] = start;
    innerVisited[start] = 1;
    let touchesBorder = false;
    let sumMin = 0;
    let sumChroma = 0;
    while (hd < tl) {
      const idx = compQueue[hd++];
      const x = idx % w;
      const y = (idx - x) / w;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) touchesBorder = true;
      const i4 = idx * 4;
      const mn = Math.min(buf[i4], buf[i4 + 1], buf[i4 + 2]);
      const mx = Math.max(buf[i4], buf[i4 + 1], buf[i4 + 2]);
      sumMin += mn;
      sumChroma += mx - mn;
      const neigh = [x > 0 ? idx - 1 : -1, x < w - 1 ? idx + 1 : -1, y > 0 ? idx - w : -1, y < h - 1 ? idx + w : -1];
      for (const nb of neigh) {
        if (nb < 0 || innerVisited[nb] || cleared[nb] || !isStrictWhite(nb)) continue;
        innerVisited[nb] = 1;
        compQueue[tl++] = nb;
      }
    }
    if (touchesBorder || tl === 0) continue;
    const ratio = tl / n;
    const meanMin = sumMin / tl;
    const meanChroma = sumChroma / tl;
    const flatWhiteSheet = meanMin >= 250 && meanChroma <= 2.2 && ratio >= 0.002;
    if (ratio < HOLE_MAX_RATIO || flatWhiteSheet) {
      for (let k = 0; k < tl; k++) cleared[compQueue[k]] = 1;
    }
  }

  for (let i = 0; i < n; i++) {
    if (cleared[i]) buf[i * 4 + 3] = 0;
  }

  // 3) 1px 边缘去白边（仅对贴近已清除背景的极浅灰白像素）
  const alphaCopy = new Uint8Array(n);
  for (let i = 0; i < n; i++) alphaCopy[i] = buf[i * 4 + 3];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (alphaCopy[idx] === 0) continue;
      if (alphaCopy[idx - 1] && alphaCopy[idx + 1] && alphaCopy[idx - w] && alphaCopy[idx + w]) continue;
      const i = idx * 4;
      const r = buf[i], g = buf[i + 1], b = buf[i + 2];
      const mn = Math.min(r, g, b);
      const mx = Math.max(r, g, b);
      if (mn >= 232 && mx - mn <= 12) buf[i + 3] = Math.round(buf[i + 3] * 0.55);
    }
  }

  return sharp(buf, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}

async function finalize(job: ArtJob, png: Buffer): Promise<Buffer> {
  if (job.mirror) {
    // 魔物立绘统一朝左（面向战场左侧的主角和玩家），与既有 7 张魔物立绘保持一致
    png = await sharp(png).flop().png().toBuffer();
  }
  if (job.kind === 'scene') {
    return sharp(png).resize(job.width, job.height, { fit: 'cover', kernel: 'lanczos3' }).webp({ quality: 92, effort: 6, smartSubsample: false }).toBuffer();
  }
  if (job.kind === 'icon') {
    const cut = await strictWhiteCutout(png);
    return sharp(cut)
      .resize(236, 236, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .extend({ top: 10, bottom: 10, left: 10, right: 10, background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp({ quality: 92, effort: 6, alphaQuality: 100 })
      .toBuffer();
  }
  // plate：960×1024（向下对齐，避免战斗舞台脚底悬空）
  const cut = await strictWhiteCutout(png);
  return sharp(cut)
    .resize(960, 1024, { fit: 'contain', position: 'south', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 92, effort: 6, alphaQuality: 100 })
    .toBuffer();
}

// ---------------- 主流程 ----------------
async function main() {
  const argv = process.argv.slice(2);
  const dryRun = argv.includes('--dry-run');
  const force = argv.includes('--force');
  const targetArg = argv.find((a) => a.startsWith('--target='))?.slice('--target='.length) ?? 'all';
  const onlyArg = argv.find((a) => a.startsWith('--only='))?.slice('--only='.length);
  const only = onlyArg ? new Set(onlyArg.split(',').map((s) => s.trim())) : null;

  const targets = new Set<Target>(
    targetArg === 'all' ? ['facilities', 'classes', 'monsters', 'equip-icons'] : (targetArg.split(',').map((s) => s.trim()) as Target[]),
  );
  const jobs = ALL_JOBS.filter((j) => targets.has(j.target) && (!only || only.has(j.id)));

  if (jobs.length === 0) throw new Error(`没有匹配的生成任务：target=${targetArg}`);

  console.log(`\n=== 卡莱恩 V22 MOSS-Image 补绘管线 · ${jobs.length} 项任务${dryRun ? '（DRY RUN，不耗显存）' : ''} ===`);
  const byTarget = new Map<Target, number>();
  for (const job of jobs) byTarget.set(job.target, (byTarget.get(job.target) ?? 0) + 1);
  for (const [target, count] of byTarget) console.log(`  · ${target.padEnd(12)} ${count} 项`);
  for (const job of jobs) {
    const dest = path.join(TARGET_DEST[job.target], `${job.id}.webp`);
    const rawPath = path.join(RAW_DIR, `${job.id}.png`);
    let exists = false;
    let rawExists = false;
    try {
      await fs.access(dest);
      exists = true;
    } catch {
      /* 未生成 */
    }
    try {
      await fs.access(rawPath);
      rawExists = true;
    } catch {
      /* 无原始成图 */
    }
    const willRun = !exists || !rawExists || force;
    console.log(
      `  ${willRun ? '[TODO]' : '[SKIP]'} ${job.id.padEnd(32)} ${String(job.width).padStart(4)}×${job.height} ` +
        `seed=${job.seed} steps=${job.steps} → ${path.relative(ROOT, dest)}\n         ${job.note}`,
    );
  }
  if (dryRun) {
    console.log('\n[DRY RUN] 未调用 ComfyUI。启动命令：cmd.exe /c "D:\\ComfyUI\\启动MOSS.cmd" --no-browser');
    return;
  }

  await fs.mkdir(RAW_DIR, { recursive: true });
  await fs.mkdir(QA_DIR, { recursive: true });

  if (!(await comfyHealthy())) {
    throw new Error(`无法连接本机 ComfyUI（${COMFY_BASE}）。请先执行：cmd.exe /c "D:\\ComfyUI\\启动MOSS.cmd" --no-browser`);
  }
  const stats = (await (await fetch(`${COMFY_BASE}/system_stats`)).json()) as {
    devices?: Array<{ name?: string }>;
  };
  console.log(`[COMFY] 在线 · ${stats.devices?.[0]?.name ?? 'unknown'}`);

  const manifestPath = path.join(OUT_DIR, 'manifest.json');
  let manifest: Record<string, unknown> = {};
  try {
    manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
  } catch {
    manifest = {};
  }

  let index = 0;
  for (const job of jobs) {
    index++;
    const dest = path.join(TARGET_DEST[job.target], `${job.id}.webp`);
    const rawPath = path.join(RAW_DIR, `${job.id}.png`);
    const t0 = Date.now();
    const exists = await fs
      .access(dest)
      .then(() => true)
      .catch(() => false);
    if (exists && !force) {
      const rawExists = await fs
        .access(rawPath)
        .then(() => true)
        .catch(() => false);
      if (rawExists) {
        console.log(`[${index}/${jobs.length}] SKIP ${job.id}（已存在，加 --force 可重绘）`);
        continue;
      }
    }

    console.log(`[${index}/${jobs.length}] 生成 ${job.id} …（${job.width}×${job.height}, ${job.steps} 步）`);
    let png: Buffer;
    try {
      png = await fs.readFile(rawPath);
      console.log(`        复用已有原图 ${path.relative(ROOT, rawPath)}`);
    } catch {
      png = await runComfyPrompt(buildTxt2ImgWorkflow(job), `kalain_v22_${job.id}`);
      await fs.writeFile(rawPath, png);
    }

    const finalBuf = await finalize(job, png);
    await fs.writeFile(dest, finalBuf);
    await sharp(finalBuf)
      .resize(640, 640, { fit: 'inside', background: { r: 13, g: 11, b: 9, alpha: 1 } })
      .png()
      .toFile(path.join(QA_DIR, `${job.id}.png`));

    manifest[job.id] = {
      target: job.target,
      width: job.width,
      height: job.height,
      seed: job.seed,
      steps: job.steps,
      note: job.note,
      dest: path.relative(ROOT, dest),
      bytes: finalBuf.length,
      generatedAt: new Date().toISOString(),
      elapsedSec: +((Date.now() - t0) / 1000).toFixed(1),
    };
    await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
    console.log(
      `        ✓ ${path.relative(ROOT, dest)} (${(finalBuf.length / 1024).toFixed(0)} KB, ${((Date.now() - t0) / 1000).toFixed(1)}s)`,
    );
  }

  console.log('\n=== V22 补绘管线执行完毕。请关闭 ComfyUI 释放显存：taskkill /IM python.exe /F（或直接关闭启动窗口） ===');
}

main().catch((err) => {
  console.error(`[FATAL] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});

