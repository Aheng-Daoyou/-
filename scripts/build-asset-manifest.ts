import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

export type AssetBatch = 'core' | 'icons';
export type AssetCategory = 'scenes' | 'characters' | 'monsters' | 'items' | 'skills';

export interface AssetManifestItem {
  id: string;
  batch: AssetBatch;
  category: AssetCategory;
  name: string;
  sourceId?: string;
  targetPath: string;
  size: '1536x1024' | '1024x1536' | '1024x1024';
  background: 'opaque' | 'transparent';
  transparent: boolean;
  refType?: 'scene' | 'monster';
  prompt: string;
  notes?: string;
}

export interface AssetManifest {
  version: string;
  generatedAt: string;
  totalAssets: number;
  batchCounts: Record<AssetBatch, number>;
  categoryCounts: Record<AssetCategory, number>;
  assets: AssetManifestItem[];
}

function loadJson<T>(relativePath: string): T {
  const fullPath = path.join(rootDir, relativePath);
  return JSON.parse(fs.readFileSync(fullPath, 'utf-8')) as T;
}

// 统一核心视觉描述后缀（严禁包含任何受版权保护的动漫/工作室/导演名）
const STYLE_SCENE_OUTDOOR =
  'azure sky, towering luminous cumulus clouds, painterly anime cel-shading, crisp dark-brown ink linework, warm directional sunlight from upper left, no text, no UI, no watermark';

const STYLE_SCENE_INTERIOR_LIGHT =
  'painterly anime cel-shading, crisp dark-brown ink linework, warm directional sunlight from upper left, atmospheric depth, no text, no UI, no watermark';

const STYLE_CUTOUT_PORTRAIT =
  'painterly anime cel-shading, crisp dark-brown ink linework, warm directional sunlight from upper left, clean sharp cutout edges, completely transparent background, no floor, no ground shadow, no text, no UI, no watermark';

const STYLE_ICON_NATURALIST =
  'medieval fantasy naturalist field-guide illustration, aged parchment manuscript ink and muted watercolor aesthetic, crisp dark-brown ink linework, organic hand-painted texture, no outer glow, no neon, no fluorescent bloom, no white sticker border, clean sharp cutout edges, completely transparent background, no floor, no ground shadow, no text, no UI, no watermark';

export function buildAssetManifest(): AssetManifest {
  // 读取 data/ 配置表校验存在性与名称联动
  const nodes = loadJson<Array<{ id: string; name: string }>>('data/map/nodes.json');
  const classes = loadJson<Array<{ id: string; name: string }>>('data/entities/classes.json');
  const monsters = loadJson<Array<{ id: string; name: string }>>('data/entities/monsters.json');
  const materials = loadJson<Array<{ id: string; name: string }>>('data/economy/materials.json');
  const consumables = loadJson<Array<{ id: string; name: string }>>('data/economy/consumables.json');
  const skills = loadJson<Array<{ id: string; name: string }>>('data/entities/skills.json');

  const nodeMap = new Map(nodes.map((n) => [n.id, n.name]));
  const classMap = new Map(classes.map((c) => [c.id, c.name]));
  const monsterMap = new Map(monsters.map((m) => [m.id, m.name]));
  const materialMap = new Map(materials.map((m) => [m.id, m.name]));
  const consumableMap = new Map(consumables.map((c) => [c.id, c.name]));
  const skillMap = new Map(skills.map((s) => [s.id, s.name]));

  const assets: AssetManifestItem[] = [];

  // ============================================================================
  // BATCH 1: CORE (17 张核心大视觉：6 场景大地图 + 4 角色立绘 + 7 魔物立绘)
  // ============================================================================

  // 1.1 场景与大地图 (6 张，1536x1024 16:9 宽屏，不透明)
  const coreScenes: AssetManifestItem[] = [
    {
      id: 'town_greythorn',
      batch: 'core',
      category: 'scenes',
      name: '灰棘堡街景',
      sourceId: 'town_greythorn',
      targetPath: 'public/assets/scenes/town_greythorn.png',
      size: '1536x1024',
      background: 'opaque',
      transparent: false,
      refType: 'scene',
      notes: `节点: ${nodeMap.get('town_greythorn') || '灰棘堡'}`,
      prompt: `Widescreen 16:9 fantasy town street vista of Greythorn Keep, a sunlit medieval frontier stone fortress town. Terracotta red-tiled roofs, half-timbered plaster houses, weathered granite ramparts draped with hardy greythorn vines, cobblestone road leading uphill toward a distant gleaming white citadel perched beneath majestic snow-capped mountain peaks. A lone hooded traveler seen from behind walking along the sunlit stone path carrying a pack and staff. ${STYLE_SCENE_OUTDOOR}`
    },
    {
      id: 'moss_camp',
      batch: 'core',
      category: 'scenes',
      name: '青苔林道·伐木营地',
      sourceId: 'moss_camp',
      targetPath: 'public/assets/scenes/moss_camp.png',
      size: '1536x1024',
      background: 'opaque',
      transparent: false,
      refType: 'scene',
      notes: `节点: ${nodeMap.get('moss_camp') || '伐木营地'}`,
      prompt: `Widescreen 16:9 bright woodland trail vista at Moss Trail Lumber Camp. Sunlit dirt forest road winding through towering mossy conifers and colossal ancient trees in the far distance, shafts of warm morning sunlight piercing the emerald canopy onto stacked timber logs, a sturdy rustic wooden logging cabin with split-rail palisade fence, lush ferns and mossy boulders. ${STYLE_SCENE_OUTDOOR}`
    },
    {
      id: 'moss_hollow',
      batch: 'core',
      category: 'scenes',
      name: '青苔林道·枯树洞穴与星苔浅滩',
      sourceId: 'moss_hollow',
      targetPath: 'public/assets/scenes/moss_hollow.png',
      size: '1536x1024',
      background: 'opaque',
      transparent: false,
      refType: 'scene',
      notes: `节点: ${nodeMap.get('moss_hollow') || '枯树洞穴'} / ${nodeMap.get('moss_ford') || '碎石浅滩'}`,
      prompt: `Widescreen 16:9 atmospheric woodland grotto vista inside an ancient hollow tree cavern opening onto a shallow crystal gravel stream ford. Deep shaded mossy roots arching overhead with clear skylights letting bright beams of warm sunlight pour down onto wet river pebbles and patches of pale-cyan bioluminescent starmoss along the water edge. Rich forest depth, serene yet mysterious atmosphere, ${STYLE_SCENE_INTERIOR_LIGHT}`
    },
    {
      id: 'gorge_entrance',
      batch: 'core',
      category: 'scenes',
      name: '赤铁矿谷·旧矿道口',
      sourceId: 'gorge_entrance',
      targetPath: 'public/assets/scenes/gorge_entrance.png',
      size: '1536x1024',
      background: 'opaque',
      transparent: false,
      refType: 'scene',
      notes: `节点: ${nodeMap.get('gorge_entrance') || '旧矿道口'}`,
      prompt: `Widescreen 16:9 dramatic canyon vista at the Red Iron Gorge mine entrance. Towering stratified rust-red hematite rock cliffs flanking an abandoned open-pit mine portal with weathered timber support beams and rusted iron minecart rails winding into the canyon. In the far canyon distance, white geothermal steam vents rise from rocky fissures beneath a vast vivid sky. ${STYLE_SCENE_OUTDOOR}`
    },
    {
      id: 'gorge_shaft',
      batch: 'core',
      category: 'scenes',
      name: '赤铁矿谷·崩塌竖井深处',
      sourceId: 'gorge_shaft',
      targetPath: 'public/assets/scenes/gorge_shaft.png',
      size: '1536x1024',
      background: 'opaque',
      transparent: false,
      refType: 'scene',
      notes: `节点: ${nodeMap.get('gorge_shaft') || '崩塌竖井'}`,
      prompt: `Widescreen 16:9 monumental subterranean quarry cavern vista deep inside the Collapsed Shaft. Jagged colossal red-iron boulders, ruined ancient stone mine arches, and dramatic overhead shaft skylights casting angled sunbeams across the cavern floor, while natural clusters of violet-purple arcane mineral crystals jut from dark hematite rock walls. Epic perilous boss lair atmosphere, ${STYLE_SCENE_INTERIOR_LIGHT}`
    },
    {
      id: 'world_map',
      batch: 'core',
      category: 'scenes',
      name: '卡莱恩边境手绘区域大地图',
      targetPath: 'public/assets/scenes/world_map.png',
      size: '1536x1024',
      background: 'opaque',
      transparent: false,
      refType: 'scene',
      notes: '中央灰棘堡 + 西侧青苔林道三点 + 东侧赤铁矿谷三点，留出干净路径供前端叠节点，无文字',
      prompt: `Widescreen 16:9 bright hand-painted fantasy regional overworld map seen from a clear high bird's-eye overhead perspective, clean uncluttered composition designed for interactive map node overlays. In the exact center stands a fortified medieval stone citadel with red-tiled roofs (Greythorn Keep) at a crossroads. Leading west from the center is a single clean winding dirt trail winding through lush sunlit emerald-green conifer forest with three clearly separated open landmarks along the route: a wooden lumber camp clearing, a shallow gravel river ford, and a giant hollow tree grove. Leading east from the center is a single clean winding canyon road entering rust-red hematite cliffs with three clearly separated open landmarks along the route: a timber mine entrance with rails, a steaming geothermal fissure valley, and a deep collapsed quarry pit. Crisp readable terrain colors, open uncluttered paths between the seven landmarks, distant snow-dusted peaks in the far north under bright horizon light, ${STYLE_SCENE_OUTDOOR}, strictly zero text, zero labels, zero letters, zero numbers, zero map pins, zero icons`
    }
  ];
  assets.push(...coreScenes);

  // 1.2 玩家职业立绘 (4 张，1024x1536，真透明底，统一 facing right 朝右)
  const coreCharacters: AssetManifestItem[] = [
    {
      id: 'squire',
      batch: 'core',
      category: 'characters',
      name: '见习剑士',
      sourceId: 'class_squire',
      targetPath: 'public/assets/characters/squire.png',
      size: '1024x1536',
      background: 'transparent',
      transparent: true,
      refType: 'monster',
      notes: `${classMap.get('class_squire') || '见习剑士'} 立绘 (facing right)`,
      prompt: `Full body anime fantasy character illustration of a young Squire apprentice swordsman, standing heroically in three-quarter profile facing right. Wearing a practical quilted gambeson reinforced with boiled leather chest straps, steel pauldrons, sturdy gauntlets, and leather traveling boots. Holding a gleaming steel broadsword in his right hand and a round steel-rimmed heater shield on his left arm. Determined bright eyes, windswept brown hair, balanced combat-ready stance. ${STYLE_CUTOUT_PORTRAIT}`
    },
    {
      id: 'ranger',
      batch: 'core',
      category: 'characters',
      name: '林地游侠',
      sourceId: 'class_ranger',
      targetPath: 'public/assets/characters/ranger.png',
      size: '1024x1536',
      background: 'transparent',
      transparent: true,
      refType: 'monster',
      notes: `${classMap.get('class_ranger') || '林地游侠'} 立绘 (facing right)`,
      prompt: `Full body anime fantasy character illustration of an agile woodland Ranger archer scout, standing poised in three-quarter profile facing right. Wearing a draped forest-green hooded cloak over supple brown leather brigandine, forearm bracer, and a leather hip quiver full of feathered arrows. Holding a finely crafted recurve wooden shortbow ready to draw, keen amber eyes, light nimble stance. ${STYLE_CUTOUT_PORTRAIT}`
    },
    {
      id: 'arcanist',
      batch: 'core',
      category: 'characters',
      name: '星素学徒',
      sourceId: 'class_arcanist',
      targetPath: 'public/assets/characters/arcanist.png',
      size: '1024x1536',
      background: 'transparent',
      transparent: true,
      refType: 'monster',
      notes: `${classMap.get('class_arcanist') || '星素学徒'} 立绘 (facing right)`,
      prompt: `Full body anime fantasy character illustration of a scholarly young Arcanist mage apprentice, standing gracefully in three-quarter profile facing right. Wearing layered cobalt-blue and cream scholar robes with silver trim, leather belt satchel with scroll tubes, and tall traveling boots. Holding a gnarled carved oak magic staff topped with a translucent pale-cyan starmoss crystal focus. Bright inquisitive expression, dignified spellcaster stance. ${STYLE_CUTOUT_PORTRAIT}`
    },
    {
      id: 'vanguard_knight',
      batch: 'core',
      category: 'characters',
      name: '重装破阵骑士',
      sourceId: 'class_vanguard_knight',
      targetPath: 'public/assets/characters/vanguard_knight.png',
      size: '1024x1536',
      background: 'transparent',
      transparent: true,
      refType: 'monster',
      notes: `${classMap.get('class_vanguard_knight') || '重装破阵骑士'} 二转立绘 (facing right)`,
      prompt: `Full body anime fantasy character illustration of a stalwart Heavy Vanguard Knight, standing firmly in three-quarter profile facing right. Clad in imposing dark tempered steel fluted plate armor with bronze rivets, heavy layered shoulder pauldrons, armored greaves, and a weathered crimson waist tabard. Holding a massive iron-reinforced bastion tower shield forward and a heavy red-iron longsword ready to strike. Unyielding veteran posture. ${STYLE_CUTOUT_PORTRAIT}`
    }
  ];
  assets.push(...coreCharacters);

  // 1.3 生态魔物立绘 (7 张，1024x1024，真透明底，统一 facing left 朝左)
  const coreMonsters: AssetManifestItem[] = [
    {
      id: 'moss_beetle',
      batch: 'core',
      category: 'monsters',
      name: '苔背甲虫',
      sourceId: 'mon_moss_beetle',
      targetPath: 'public/assets/monsters/moss_beetle.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      refType: 'monster',
      notes: `${monsterMap.get('mon_moss_beetle') || '苔背甲虫'} (facing left)`,
      prompt: `Full body anime fantasy monster illustration of a Moss-backed Beetle, bulky low-profile defensive stance facing left. Heavy domed dark chitin carapace thickly overgrown with damp green woodland moss, small fern fronds, and pale-cyan starmoss buds, six segmented clawed legs and strong curved mandibles. ${STYLE_CUTOUT_PORTRAIT}`
    },
    {
      id: 'rock_hare',
      batch: 'core',
      category: 'monsters',
      name: '长耳岩兔',
      sourceId: 'mon_rock_hare',
      targetPath: 'public/assets/monsters/rock_hare.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      refType: 'monster',
      notes: `${monsterMap.get('mon_rock_hare') || '长耳岩兔'} (facing left)`,
      prompt: `Full body anime fantasy monster illustration of a Rock Hare, alert coiled leaping stance facing left. Thick pebble-grey and warm-taupe fur with subtle rocky lichen markings, oversized tall tufted ears angled back, powerful muscular hind legs with sharp dark claws poised to spring. ${STYLE_CUTOUT_PORTRAIT}`
    },
    {
      id: 'grey_jackal',
      batch: 'core',
      category: 'monsters',
      name: '灰鬃豺狼',
      sourceId: 'mon_grey_jackal',
      targetPath: 'public/assets/monsters/grey_jackal.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      refType: 'monster',
      notes: `${monsterMap.get('mon_grey_jackal') || '灰鬃豺狼'} (facing left)`,
      prompt: `Full body anime fantasy monster illustration of a Grey-maned Jackal, low predatory prowling stance facing left. Lean sinewy canine body with bristling ash-grey fur, dark dorsal mane, fierce amber eyes, and bared serrated fangs ready to lunge. ${STYLE_CUTOUT_PORTRAIT}`
    },
    {
      id: 'thorn_stag',
      batch: 'core',
      category: 'monsters',
      name: '棘角古鹿',
      sourceId: 'mon_thorn_stag',
      targetPath: 'public/assets/monsters/thorn_stag.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      refType: 'monster',
      notes: `${monsterMap.get('mon_thorn_stag') || '棘角古鹿'} 精英 (facing left)`,
      prompt: `Full body anime fantasy monster illustration of an Ancient Thorn Stag, proud noble elite beast stance facing left. Sleek russet-brown coat with faint pale-azure forest markings, majestic wide crown of petrified-wood antlers entwined with thorny greythorn vines and tiny pale-cyan starmoss blossoms. ${STYLE_CUTOUT_PORTRAIT}`
    },
    {
      id: 'ore_mole',
      batch: 'core',
      category: 'monsters',
      name: '噬矿地鼠',
      sourceId: 'mon_ore_mole',
      targetPath: 'public/assets/monsters/ore_mole.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      refType: 'monster',
      notes: `${monsterMap.get('mon_ore_mole') || '噬矿地鼠'} (facing left)`,
      prompt: `Full body anime fantasy monster illustration of an Ore-eating Mole, sturdy hunched digging stance facing left. Barrel-shaped body covered in coarse slate-brown hide encrusted with chunks of rust-red iron ore along its back, massive metallic shovel-like front digging claws, twitching snout with whiskers. ${STYLE_CUTOUT_PORTRAIT}`
    },
    {
      id: 'acid_lizard',
      batch: 'core',
      category: 'monsters',
      name: '赤爪岩蜥',
      sourceId: 'mon_red_claw_lizard',
      targetPath: 'public/assets/monsters/acid_lizard.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      refType: 'monster',
      notes: `${monsterMap.get('mon_red_claw_lizard') || '赤爪岩蜥'} (facing left)`,
      prompt: `Full body anime fantasy monster illustration of a Red-claw Rock Lizard, aggressive crouching predator stance facing left. Heavy rust-red and charcoal armored lizard scales, oversized crimson talons on muscular forelimbs, and a swollen translucent amber-yellow acid throat sac below fierce reptilian jaws. ${STYLE_CUTOUT_PORTRAIT}`
    },
    {
      id: 'iron_bear',
      batch: 'core',
      category: 'monsters',
      name: '铁甲岩熊',
      sourceId: 'mon_ironclad_bear',
      targetPath: 'public/assets/monsters/iron_bear.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      refType: 'monster',
      notes: `${monsterMap.get('mon_ironclad_bear') || '铁甲岩熊'} Boss (facing left)`,
      prompt: `Full body anime fantasy monster illustration of the Ironclad Rock Bear, colossal towering boss beast roaring aggressively facing left. Massive cave bear silhouette armored in four overlapping thick jagged plates of dark hematite iron ore and basalt rock along its shoulders and back, with a faceted deep-crimson crystal core embedded in its chest armor and heavy stone-crushing paws. ${STYLE_CUTOUT_PORTRAIT}`
    }
  ];
  assets.push(...coreMonsters);

  // ============================================================================
  // BATCH 2: ICONS (35 张小图标：14 材料 + 6 装备 + 2 消耗品 + 13 技能)
  // 本轮仅写入清单，不执行生成；严格采用无外发光、无荧光贴纸边的中世纪奇幻手绘博物志质感
  // ============================================================================

  const iconItems: AssetManifestItem[] = [
    // --- 14 种材料 ---
    {
      id: 'mat_tough_moss_shell',
      batch: 'icons',
      category: 'items',
      name: '坚韧苔壳',
      sourceId: 'mat_tough_moss_shell',
      targetPath: 'public/assets/items/mat_tough_moss_shell.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `材料: ${materialMap.get('mat_tough_moss_shell') || '坚韧苔壳'}`,
      prompt: `Centered single specimen of Tough Moss Shell: a curved dark-brown chitinous beetle carapace plate covered with dried forest moss and lichen. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'mat_soft_hare_pelt',
      batch: 'icons',
      category: 'items',
      name: '柔软兔皮',
      sourceId: 'mat_soft_hare_pelt',
      targetPath: 'public/assets/items/mat_soft_hare_pelt.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `材料: ${materialMap.get('mat_soft_hare_pelt') || '柔软兔皮'}`,
      prompt: `Centered single specimen of Soft Hare Pelt: a neatly rolled bundle of pebble-grey rabbit fur bound tightly with rough natural hemp twine. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'mat_grey_jackal_fang',
      batch: 'icons',
      category: 'items',
      name: '灰豺利齿',
      sourceId: 'mat_grey_jackal_fang',
      targetPath: 'public/assets/items/mat_grey_jackal_fang.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `材料: ${materialMap.get('mat_grey_jackal_fang') || '灰豺利齿'}`,
      prompt: `Centered single specimen of Grey Jackal Fang: a curved ivory canine predator tooth with weathered root and fine natural enamel ridges. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'mat_raw_red_iron',
      batch: 'icons',
      category: 'items',
      name: '赤铁粗矿',
      sourceId: 'mat_raw_red_iron',
      targetPath: 'public/assets/items/mat_raw_red_iron.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `材料: ${materialMap.get('mat_raw_red_iron') || '赤铁粗矿'}`,
      prompt: `Centered single specimen of Raw Red Iron Ore: a jagged dense chunk of unrefined rust-red hematite and dark iron-veined mineral stone. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'mat_gorge_coarse_salt',
      batch: 'icons',
      category: 'items',
      name: '矿谷粗盐',
      sourceId: 'mat_gorge_coarse_salt',
      targetPath: 'public/assets/items/mat_gorge_coarse_salt.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `材料: ${materialMap.get('mat_gorge_coarse_salt') || '矿谷粗盐'}`,
      prompt: `Centered single specimen of Gorge Coarse Salt: a small open rough burlap pouch tied with twine, revealing coarse matte pinkish-grey mineral salt crystals. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'mat_lizard_acid_sac',
      batch: 'icons',
      category: 'items',
      name: '岩蜥酸囊',
      sourceId: 'mat_lizard_acid_sac',
      targetPath: 'public/assets/items/mat_lizard_acid_sac.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `材料: ${materialMap.get('mat_lizard_acid_sac') || '岩蜥酸囊'}`,
      prompt: `Centered single specimen of Lizard Acid Sac: a wrinkled leathery amber-olive biological gland pouch tied off at the neck with dried sinew cord. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'mat_refined_iron_ingot',
      batch: 'icons',
      category: 'items',
      name: '精炼铁锭',
      sourceId: 'mat_refined_iron_ingot',
      targetPath: 'public/assets/items/mat_refined_iron_ingot.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `材料: ${materialMap.get('mat_refined_iron_ingot') || '精炼铁锭'}`,
      prompt: `Centered single specimen of Refined Iron Ingot: a solid hand-forged trapezoidal dark iron bar showing hammer marks, forge scale, and an impressed anvil stamp. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'mat_supple_jackal_sinew',
      batch: 'icons',
      category: 'items',
      name: '柔韧豺筋',
      sourceId: 'mat_supple_jackal_sinew',
      targetPath: 'public/assets/items/mat_supple_jackal_sinew.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `材料: ${materialMap.get('mat_supple_jackal_sinew') || '柔韧豺筋'}`,
      prompt: `Centered single specimen of Supple Jackal Sinew: a neatly coiled hank of dried fibrous amber-tan animal tendon cords bound with a thin leather strip. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'mat_glowing_starmoss',
      batch: 'icons',
      category: 'items',
      name: '发光星苔',
      sourceId: 'mat_glowing_starmoss',
      targetPath: 'public/assets/items/mat_glowing_starmoss.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `材料: ${materialMap.get('mat_glowing_starmoss') || '发光星苔'}`,
      prompt: `Centered single specimen of Starmoss: a cluster of muted emerald-green moss on aged tree bark dotted with tiny pale slate-blue mineral dew specks, painted in restrained matte naturalist pigments without light bloom. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'mat_hard_rock_bear_hide',
      batch: 'icons',
      category: 'items',
      name: '坚硬岩熊皮',
      sourceId: 'mat_hard_rock_bear_hide',
      targetPath: 'public/assets/items/mat_hard_rock_bear_hide.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `材料: ${materialMap.get('mat_hard_rock_bear_hide') || '坚硬岩熊皮'}`,
      prompt: `Centered single specimen of Hard Rock Bear Hide: a thick folded pelt of coarse dark-brown bear fur embedded with grey mineral grit and shale flakes. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'mat_thorn_antler_branch',
      batch: 'icons',
      category: 'items',
      name: '棘角枝杈',
      sourceId: 'mat_thorn_antler_branch',
      targetPath: 'public/assets/items/mat_thorn_antler_branch.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `材料: ${materialMap.get('mat_thorn_antler_branch') || '棘角枝杈'}`,
      prompt: `Centered single specimen of Thorn Antler Branch: a shed branching stag antler of weathered bone-wood wrapped tightly in dried thorny briar vines. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'mat_pure_star_iron_sand',
      batch: 'icons',
      category: 'items',
      name: '纯净星铁砂',
      sourceId: 'mat_pure_star_iron_sand',
      targetPath: 'public/assets/items/mat_pure_star_iron_sand.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `材料: ${materialMap.get('mat_pure_star_iron_sand') || '纯净星铁砂'}`,
      prompt: `Centered single specimen of Pure Star Iron Sand: a hand-blown antique glass apothecary vial sealed with cork and red wax, half-filled with fine charcoal-silver metallic sand. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'mat_rock_bear_crystal_core',
      batch: 'icons',
      category: 'items',
      name: '岩熊晶核',
      sourceId: 'mat_rock_bear_crystal_core',
      targetPath: 'public/assets/items/mat_rock_bear_crystal_core.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `材料: ${materialMap.get('mat_rock_bear_crystal_core') || '岩熊晶核'}`,
      prompt: `Centered single specimen of Rock Bear Crystal Core: a broken basalt stone geode housing deep crimson faceted hematite crystals with matte mineral shading. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'mat_ancient_forge_shard',
      batch: 'icons',
      category: 'items',
      name: '古代锻炉残片',
      sourceId: 'mat_ancient_forge_shard',
      targetPath: 'public/assets/items/mat_ancient_forge_shard.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `材料: ${materialMap.get('mat_ancient_forge_shard') || '古代锻炉残片'}`,
      prompt: `Centered single specimen of Ancient Forge Shard: a fractured bronze-iron relic plate bearing carved archaic geometric runes and aged verdigris patina. ${STYLE_ICON_NATURALIST}`
    },

    // --- 6 件装备 ---
    {
      id: 'equip_red_iron_longsword',
      batch: 'icons',
      category: 'items',
      name: '赤铁长剑',
      sourceId: 'equip_red_iron_longsword',
      targetPath: 'public/assets/items/equip_red_iron_longsword.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: '装备: 赤铁长剑',
      prompt: `Centered single medieval armory specimen of Red Iron Longsword: a straight double-edged blade forged of dark reddish hematite steel with blackened crossguard and leather-wrapped grip. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'equip_jackal_sinew_shortbow',
      batch: 'icons',
      category: 'items',
      name: '豺筋短弓',
      sourceId: 'equip_jackal_sinew_shortbow',
      targetPath: 'public/assets/items/equip_jackal_sinew_shortbow.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: '装备: 豺筋短弓',
      prompt: `Centered single medieval armory specimen of Jackal Sinew Shortbow: a compact laminated horn-and-yew recurve bow bound with amber sinew cord and grey hare-fur grip. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'equip_starmoss_oak_staff',
      batch: 'icons',
      category: 'items',
      name: '星苔橡木杖',
      sourceId: 'equip_starmoss_oak_staff',
      targetPath: 'public/assets/items/equip_starmoss_oak_staff.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: '装备: 星苔橡木杖',
      prompt: `Centered single medieval armory specimen of Starmoss Oak Staff: a gnarled aged oak staff whose forked crown clasps an uncut pale-cyan starmoss mineral stone, bound with twine. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'equip_moss_shell_leather',
      batch: 'icons',
      category: 'items',
      name: '苔壳皮甲',
      sourceId: 'equip_moss_shell_leather',
      targetPath: 'public/assets/items/equip_moss_shell_leather.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: '装备: 苔壳皮甲',
      prompt: `Centered single medieval armory specimen of Moss Shell Leather Armor: a boiled brown leather torso jerkin reinforced with riveted dark-green beetle chitin plates and hare-pelt collar. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'equip_iron_bear_heavy_armor',
      batch: 'icons',
      category: 'items',
      name: '铁熊重甲',
      sourceId: 'equip_iron_bear_heavy_armor',
      targetPath: 'public/assets/items/equip_iron_bear_heavy_armor.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: '装备: 铁熊重甲',
      prompt: `Centered single medieval armory specimen of Iron Bear Heavy Armor: a heavy hammered dark-iron breastplate and pauldrons layered over thick rock-bear fur padding with brass buckles. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'equip_thorn_resonance_amulet',
      batch: 'icons',
      category: 'items',
      name: '棘角共鸣护符',
      sourceId: 'equip_thorn_resonance_amulet',
      targetPath: 'public/assets/items/equip_thorn_resonance_amulet.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: '装备: 棘角共鸣护符',
      prompt: `Centered single medieval armory specimen of Thorn Resonance Amulet: a carved antler disc wrapped in twisted iron wire with a small muted blue stone bead on a braided leather cord. ${STYLE_ICON_NATURALIST}`
    },

    // --- 2 种消耗品 ---
    {
      id: 'cons_hemostatic_salve',
      batch: 'icons',
      category: 'items',
      name: '止血草膏',
      sourceId: 'cons_hemostatic_salve',
      targetPath: 'public/assets/items/cons_hemostatic_salve.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `消耗品: ${consumableMap.get('cons_hemostatic_salve') || '止血草膏'}`,
      prompt: `Centered single apothecary specimen of Hemostatic Salve: a small rustic stoneware ointment pot with a cork stopper tied with hemp twine, dabbed with dark herbal green balm. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'cons_starmoss_vial',
      batch: 'icons',
      category: 'items',
      name: '星苔微光瓶',
      sourceId: 'cons_starmoss_vial',
      targetPath: 'public/assets/items/cons_starmoss_vial.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `消耗品: ${consumableMap.get('cons_starmoss_vial') || '星苔微光瓶'}`,
      prompt: `Centered single apothecary specimen of Starmoss Vial: a round glass flask nestled in woven wicker basketwork, filled with pale muted cyan herbal extract and sealed with a wooden plug. ${STYLE_ICON_NATURALIST}`
    }
  ];
  assets.push(...iconItems);

  // --- 13 个技能图标 (icons 组，同样严格采用无外发光、无荧光贴纸边的中世纪手绘博物志/羊皮纸手稿墨水风格) ---
  const iconSkills: AssetManifestItem[] = [
    {
      id: 'skill_diagonal_slash',
      batch: 'icons',
      category: 'skills',
      name: '斜斩',
      sourceId: 'skill_diagonal_slash',
      targetPath: 'public/assets/skills/skill_diagonal_slash.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `技能: ${skillMap.get('skill_diagonal_slash') || '斜斩'}`,
      prompt: `Medieval manuscript emblem of Diagonal Slash: a steel broadsword sweeping diagonally downward with inked motion-stroke arcs in sepia and slate-silver wash. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'skill_shield_breaker',
      batch: 'icons',
      category: 'skills',
      name: '破盾重击',
      sourceId: 'skill_shield_breaker',
      targetPath: 'public/assets/skills/skill_shield_breaker.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `技能: ${skillMap.get('skill_shield_breaker') || '破盾重击'}`,
      prompt: `Medieval manuscript emblem of Shield Breaker: a heavy iron warhammer striking and splitting an iron-rimmed oak shield into splintered pieces with crisp ink fracture lines. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'skill_counter_stance',
      batch: 'icons',
      category: 'skills',
      name: '迎击架势',
      sourceId: 'skill_counter_stance',
      targetPath: 'public/assets/skills/skill_counter_stance.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `技能: ${skillMap.get('skill_counter_stance') || '迎击架势'}`,
      prompt: `Medieval manuscript emblem of Counter Stance: a broadsword crossed defensively behind a scarred kite shield, with fine ink parry lines in muted ochre and iron grey. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'skill_acid_blade',
      batch: 'icons',
      category: 'skills',
      name: '矿酸涂刃',
      sourceId: 'skill_acid_blade',
      targetPath: 'public/assets/skills/skill_acid_blade.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `技能: ${skillMap.get('skill_acid_blade') || '矿酸涂刃'}`,
      prompt: `Medieval manuscript emblem of Acid Blade: a forged steel sword blade dripping muted olive-green mineral acid droplets from its edge beside a small corked phial. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'skill_gale_volley',
      batch: 'icons',
      category: 'skills',
      name: '疾风连射',
      sourceId: 'skill_gale_volley',
      targetPath: 'public/assets/skills/skill_gale_volley.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `技能: ${skillMap.get('skill_gale_volley') || '疾风连射'}`,
      prompt: `Medieval manuscript emblem of Gale Volley: two fletched wooden hunting arrows flying parallel amidst ink-drawn wind swirls and drifting sage leaves. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'skill_gap_snipe',
      batch: 'icons',
      category: 'skills',
      name: '穿隙狙击',
      sourceId: 'skill_gap_snipe',
      targetPath: 'public/assets/skills/skill_gap_snipe.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `技能: ${skillMap.get('skill_gap_snipe') || '穿隙狙击'}`,
      prompt: `Medieval manuscript emblem of Gap Snipe: a slender bodkin-tipped arrow piercing cleanly through the narrow seam between two riveted iron armor plates. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'skill_acid_arrow',
      batch: 'icons',
      category: 'skills',
      name: '酸液涂箭',
      sourceId: 'skill_acid_arrow',
      targetPath: 'public/assets/skills/skill_acid_arrow.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `技能: ${skillMap.get('skill_acid_arrow') || '酸液涂箭'}`,
      prompt: `Medieval manuscript emblem of Acid Arrow: a feathered wooden arrow whose iron arrowhead is coated with viscous amber-olive acid droplets. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'skill_greythorn_snare',
      batch: 'icons',
      category: 'skills',
      name: '灰棘陷阵',
      sourceId: 'skill_greythorn_snare',
      targetPath: 'public/assets/skills/skill_greythorn_snare.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `技能: ${skillMap.get('skill_greythorn_snare') || '灰棘陷阵'}`,
      prompt: `Medieval manuscript emblem of Greythorn Snare: coiled thorny greythorn briar vines and hooked brambles forming a tight botanical snare ring. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'skill_ether_bolt',
      batch: 'icons',
      category: 'skills',
      name: '星素飞弹',
      sourceId: 'skill_ether_bolt',
      targetPath: 'public/assets/skills/skill_ether_bolt.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `技能: ${skillMap.get('skill_ether_bolt') || '星素飞弹'}`,
      prompt: `Medieval manuscript emblem of Ether Bolt: three small faceted slate-blue celestial shards arranged in flight along fine inked geometric starlight arcs without glow. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'skill_leyline_converge',
      batch: 'icons',
      category: 'skills',
      name: '地脉聚能',
      sourceId: 'skill_leyline_converge',
      targetPath: 'public/assets/skills/skill_leyline_converge.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `技能: ${skillMap.get('skill_leyline_converge') || '地脉聚能'}`,
      prompt: `Medieval manuscript emblem of Leyline Converge: concentric inked astrolabe sigil rings drawn over fractured red-earth stone, painted in muted cobalt and ochre watercolor. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'skill_starlight_aegis',
      batch: 'icons',
      category: 'skills',
      name: '星辉护壁',
      sourceId: 'skill_starlight_aegis',
      targetPath: 'public/assets/skills/skill_starlight_aegis.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `技能: ${skillMap.get('skill_starlight_aegis') || '星辉护壁'}`,
      prompt: `Medieval manuscript emblem of Starlight Aegis: a translucent slate-blue hexagonal ward shield engraved with fine compass-drawn geometric stars in dark ink. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'skill_starmoss_infusion',
      batch: 'icons',
      category: 'skills',
      name: '星苔灌注',
      sourceId: 'skill_starmoss_infusion',
      targetPath: 'public/assets/skills/skill_starmoss_infusion.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `技能: ${skillMap.get('skill_starmoss_infusion') || '星苔灌注'}`,
      prompt: `Medieval manuscript emblem of Starmoss Infusion: a carved oak staff finial entwined with fresh green starmoss tendrils and tiny slate-blue botanical spores. ${STYLE_ICON_NATURALIST}`
    },
    {
      id: 'skill_ironwall_charge',
      batch: 'icons',
      category: 'skills',
      name: '铁壁突进',
      sourceId: 'skill_ironwall_charge',
      targetPath: 'public/assets/skills/skill_ironwall_charge.png',
      size: '1024x1024',
      background: 'transparent',
      transparent: true,
      notes: `技能: ${skillMap.get('skill_ironwall_charge') || '铁壁突进'}`,
      prompt: `Medieval manuscript emblem of Ironwall Charge: an iron-bound bastion tower shield lunging forward through cracked stone blocks with bold inked impact lines. ${STYLE_ICON_NATURALIST}`
    }
  ];
  assets.push(...iconSkills);

  const batchCounts: Record<AssetBatch, number> = {
    core: 0,
    icons: 0
  };
  const categoryCounts: Record<AssetCategory, number> = {
    scenes: 0,
    characters: 0,
    monsters: 0,
    items: 0,
    skills: 0
  };

  for (const a of assets) {
    batchCounts[a.batch]++;
    categoryCounts[a.category]++;
  }

  return {
    version: '1.1.0',
    generatedAt: new Date().toISOString(),
    totalAssets: assets.length,
    batchCounts,
    categoryCounts,
    assets
  };
}

function main(): void {
  const manifest = buildAssetManifest();
  const outputPath = path.join(rootDir, 'scripts/assets_manifest.json');
  fs.writeFileSync(outputPath, JSON.stringify(manifest, null, 2), 'utf-8');

  console.log(`\n======================================================`);
  console.log(`🎨 [Asset Manifest] 资产清单生成成功！`);
  console.log(`📁 目标路径: ${outputPath}`);
  console.log(`📊 资产总数: ${manifest.totalAssets} 项`);
  console.log(`------------------------------------------------------`);
  console.log(`   🌟 batch="core":  ${manifest.batchCounts.core} 项 (6 场景大地图 + 4 角色 + 7 魔物)`);
  console.log(`   🔖 batch="icons": ${manifest.batchCounts.icons} 项 (14 材料 + 6 装备 + 2 消耗品 + 13 技能)`);
  console.log(`------------------------------------------------------`);
  console.log(`   🌅 scenes:     ${manifest.categoryCounts.scenes} 项 (1536x1024, 不透明)`);
  console.log(`   🤺 characters: ${manifest.categoryCounts.characters} 项 (1024x1536, 真透明底, facing right)`);
  console.log(`   🐺 monsters:   ${manifest.categoryCounts.monsters} 项 (1024x1024, 真透明底, facing left)`);
  console.log(`   📦 items:      ${manifest.categoryCounts.items} 项 (1024x1024, 博物志透明底)`);
  console.log(`   ⚡ skills:     ${manifest.categoryCounts.skills} 项 (1024x1024, 手稿墨水透明底)`);
  console.log(`======================================================\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  main();
}
