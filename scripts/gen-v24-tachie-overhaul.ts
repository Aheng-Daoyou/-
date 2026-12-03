/**
 * 《卡莱恩编年史》V24「日系幻想立绘本位（JRPG Tachie-First）」全栈美术统一重绘管线（19 项资产）
 *
 * 目标：
 *   1. 彻底清除 V22 脚本误引入的欧美 3D 写实渲染脸与动物标本照片风，全面对齐
 *      class_squire / class_leyline_artificer / class_vanguard_knight / class_star_stalker / class_astral_archmage
 *      的「碧蓝幻想 / 火焰纹章」级纯正日系幻想 JRPG 半身/七分身立绘美学。
 *   2. 升级城镇四大设施为「无人纯净日系手绘室内背景 + 独立透明底 NPC 七分身立绘」架构。
 *   3. 补全 3 位酒馆协战同伴日系立绘 + 4 只高幻想星蚀魔兽画风重绘。
 *
 * 用法（本机 D:\西幻冒险）：
 *   npx tsx scripts/gen-v24-tachie-overhaul.ts --dry-run
 *   npx tsx scripts/gen-v24-tachie-overhaul.ts --target=classes,npcs --force
 *   npx tsx scripts/gen-v24-tachie-overhaul.ts --target=all --force
 *   npx tsx scripts/gen-v24-tachie-overhaul.ts --audit-only
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const ART_DIR = path.join(ROOT, 'src/ui/art');
const PLATES_DIR = path.join(ART_DIR, 'plates');
const SCENES_DIR = path.join(ART_DIR, 'scenes');
const OUT_DIR = path.join(ROOT, 'output/v24_tachie');
const RAW_DIR = path.join(OUT_DIR, 'raw');
const QA_DIR = path.join(OUT_DIR, 'qa');
const AUDIT_DIR = path.join(ROOT, 'docs/art_audit');

const COMFY_BASE = (process.env.COMFY_BASE ?? 'http://127.0.0.1:8189').replace(/\/$/, '');
const MODEL_UNET = process.env.MOSS_UNET ?? 'moss_image_sft_int8_convrot.safetensors';
const MODEL_CLIP = process.env.MOSS_CLIP ?? 'qwen3.5_9b_w4a8_gptq.safetensors';
const MODEL_VAE = process.env.MOSS_VAE ?? 'flux2-vae.safetensors';

type Target = 'classes' | 'npcs' | 'facilities' | 'companions' | 'monsters';
type Kind = 'plate' | 'scene';

interface ArtJob {
  readonly id: string;
  readonly target: Target;
  readonly kind: Kind;
  readonly genWidth: number;
  readonly genHeight: number;
  readonly outWidth: number;
  readonly outHeight: number;
  readonly seed: number;
  readonly steps: number;
  readonly prompt: string;
  readonly negative: string;
  readonly note: string;
  /** 仅人类/亚人立绘开启裁切对齐（确保头部占比与七分身比例一致） */
  readonly cropAlign?: boolean;
  /** 出图后水平镜像：用于保证全部魔物面朝左侧迎战玩家 */
  readonly mirror?: boolean;
}

/** 唯一日系立绘正负向样式词（严禁写入任何“无漫画勾线 / 写实”词汇） */
const TACHIE_STYLE =
  '日系幻想JRPG高精度角色立绘（Japanese fantasy anime JRPG character tachie illustration，碧蓝幻想Granblue Fantasy与火焰纹章Fire Emblem级精致角色立绘），' +
  '干净纤细的日系精致线稿结合通透半厚涂光影，高颜值纯正日系二次元五官，清澈灵动的层次感瞳孔高光，飘逸细腻的发丝分组，' +
  '华丽考究的中世纪西幻金属甲胄与暗纹织物细节，柔和戏剧性暖金轮廓光，' +
  '大腿中上部以上的七分身英雄特写构图（thigh-up medium-close portrait，头部清晰饱满占画面高度约五分之一），' +
  '纯白干净背景（pure solid white background #FFFFFF），人物完整居中偏下不裁头顶';

const TACHIE_NEG =
  '欧美写实脸，真人照片，3D渲染，Unreal Engine，写实油画肖像，大妈脸，沧桑真人胡茬照片，' +
  '全身远景小人，露出鞋底的全身站姿，脚踝与鞋子，Q版大头，粗糙黑边卡通，背景杂物，地面阴影底座，' +
  '画框，圆环边框，文字，水印，字母，签名，手指畸形，多余肢体，彩色背景，灰底，多个主体';

const SCENE_STYLE =
  '日系幻想JRPG高精度手绘厚涂室内场景插画（Japanese fantasy RPG painted interior background illustration，八方旅人与碧蓝幻想过场背景质感），' +
  '细腻考究的木石结构与暖昏戏剧性丁达尔光束，柔和通透的光影空气感，左侧约百分之四十为柔和光影景深舞台以预留前景空间，' +
  '右侧约百分之五十五为略微柔焦的低干扰空间，构图严谨克制、色泽温润典雅';

const SCENE_NEG =
  '任何人，人物，店主，铁匠，老板娘，客人，人群，剪影人像，写实照片，真人，3D渲染，' +
  '英文单词，英文字母，文字，招牌文字，乱码字母，数字，标志，水印，签名，UI界面，画框，现代物品';

const MONSTER_STYLE =
  '日系高幻想JRPG魔物图鉴设定立绘（Japanese high fantasy RPG monster illustration，对齐星蚀兽角与古代星钢守卫插画笔触），' +
  '线条凝练、体块扎实厚涂、强戏剧性冷暖体积光与清晰轮廓剪影，奇幻生物结晶/星苔/赤铁矿共生细节丰富，' +
  '纯白干净背景（pure solid white background #FFFFFF），单只魔物完整入画居中偏下不裁切';

const MONSTER_NEG =
  '自然纪录片照片，动物园摄影，野生动物照片，普通宠物，土拨鼠照片，可爱Q版，扁平简笔画，' +
  '地面草坪背景，背景杂物，画框，文字，字母，水印，签名，多头，多余肢体，双主体';

const CLASSES: ArtJob[] = [
  {
    id: 'class_ranger',
    target: 'classes',
    kind: 'plate',
    genWidth: 1024,
    genHeight: 1280,
    outWidth: 960,
    outHeight: 1024,
    seed: 2026121401,
    steps: 30,
    cropAlign: true,
    note: '林地游侠 · 日系七分身立绘（朝右3/4侧身，消除写实脸与全身小人）',
    prompt:
      TACHIE_STYLE + '。「林地游侠」日系青年女游侠七分身立绘，纯白背景：二十岁左右飒爽俊美的日系二次元美少女游侠，' +
      '束成利落长马尾的栗红色飘逸长发、澄澈敏锐的翠绿日系高光眼眸、浅笑自信神情；' +
      '身着深林暗绿修身皮甲与精致叶纹雕刻黄铜护肩、腰系皮革箭袋与星苔纹章带扣、披风边缘绣金丝藤纹，' +
      '双手持一柄修长华美的白蜡木微光长弓并轻搭光矢蓄势待发，身体呈3/4侧身稳稳朝画面右方，' +
      '柔和暖金林间轮廓光打在发梢与肩甲上，大腿中上部以上构图，不露小腿与靴底，纯白背景。',
    negative: `${TACHIE_NEG}，小人，全身像，靴子踏地，面朝左`,
  },
  {
    id: 'class_arcanist',
    target: 'classes',
    kind: 'plate',
    genWidth: 1024,
    genHeight: 1280,
    outWidth: 960,
    outHeight: 1024,
    seed: 2026121402,
    steps: 30,
    cropAlign: true,
    note: '星素学徒 · 日系七分身立绘（朝右3/4侧身，消除写实脸）',
    prompt:
      TACHIE_STYLE + '。「星素学徒」日系美少女秘术学者七分身立绘，纯白背景：十八九岁清冷知性的日系二次元少女，' +
      '银蓝渐层柔软半束中长发搭配细碎星发卡、星辉紫晶日系层次感瞳孔，神情沉静灵动；' +
      '身着学院风深靛蓝与月白双色镶金边星环学者披肩长袍、胸前佩黄铜星轨垂饰、腰系羊皮卷轴束带，' +
      '左手掌心上方轻托一枚流转淡蓝星芒符文的悬浮奥术晶球，右手执一柄精细雕刻黄铜星环导魔短杖，' +
      '身体呈3/4侧身优雅朝画面右方，柔和星辉冷蓝与暖金交织轮廓光，大腿中上部以上构图，不露小腿与鞋子，纯白背景。',
    negative: `${TACHIE_NEG}，老气脸，中年，全身像，靴子，面朝左`,
  },
];

const NPCS: ArtJob[] = [
  {
    id: 'npc_erin',
    target: 'npcs',
    kind: 'plate',
    genWidth: 1024,
    genHeight: 1280,
    outWidth: 1024,
    outHeight: 1280,
    seed: 2026121411,
    steps: 30,
    cropAlign: true,
    note: '艾琳·星徽 · 星环公会首席接待执事',
    prompt:
      TACHIE_STYLE + '。星环冒险者公会首席接待执事「艾琳·星徽」日系美少女七分身立绘，纯白背景：二十出头的清雅端庄日系美少女，' +
      '浅蜜金色长发绑成蓬松灵动的双马尾并以深蓝丝带收束，明澈温柔的琥珀蓝日系眼眸，亲切从容的微笑；' +
      '身着星环公会深靛蓝与象牙白修身西幻制服裙装、翻领绣金线卷草纹、胸前佩一枚黄铜八芒星徽章，' +
      '双臂在胸前怀抱厚实的皮面羊皮委托名册与白色羽毛笔，身体呈3/4微侧朝右，大腿中上部以上七分身构图，纯白背景。',
    negative: TACHIE_NEG,
  },
  {
    id: 'npc_holger',
    target: 'npcs',
    kind: 'plate',
    genWidth: 1024,
    genHeight: 1280,
    outWidth: 1024,
    outHeight: 1280,
    seed: 2026121412,
    steps: 30,
    cropAlign: true,
    note: '霍尔格·赤锤 · 日系硬派铁匠宗师（绝非欧美真人照片）',
    prompt:
      TACHIE_STYLE + '。铁砧行会锻造宗师「霍尔格·赤锤」日系幻想硬派壮汉大叔七分身立绘（对齐碧蓝幻想Granblue Fantasy矮人/硬汉战士画风，精致日系动漫线条与半厚涂光影，绝非真人摄影），纯白背景：' +
      '四十余岁豪爽威武的日系半矮人血统宗师，线条硬朗俊伟的日系五官与爽朗坚毅浓眉、炯炯有神的琥珀眼瞳，赤褐色粗犷编辫胡须垂落胸前；' +
      '穿卷袖深色粗麻工坊衬衣与厚实暗棕牛皮铁砧围裙、左肩佩戴铭刻星纹的赤铁重护膊、手臂肌肉结实线条利落，' +
      '单手稳稳扛着一柄刻有赤红符文的重型锻造战锤，身体呈3/4微侧朝右，暖红炉火轮廓光，大腿中上部以上七分身构图，纯白背景。',
    negative: `${TACHIE_NEG}，真人胡须，摄影人像，中年大叔照片，欧美人像摄影`,
  },
  {
    id: 'npc_liana',
    target: 'npcs',
    kind: 'plate',
    genWidth: 1024,
    genHeight: 1280,
    outWidth: 1024,
    outHeight: 1280,
    seed: 2026121413,
    steps: 30,
    cropAlign: true,
    note: '莉亚娜·银秤 · 金色天平商行优雅日系女掌柜',
    prompt:
      TACHIE_STYLE + '。金色天平商行女掌柜「莉亚娜·银秤」日系优雅御姐七分身立绘，纯白背景：二十四五岁优雅沉着、外冷内热的日系美艳女掌柜，' +
      '乌黑光泽的微卷长发半挽起并用一枚精致银丝雕花发簪固定，狭长锐利又迷人的金绿色日系眼眸，唇角带自信浅笑；' +
      '身着暗红丝绒与黑金刺绣相间的商联掌柜高领修身礼装、领口缀金色天平宝石领针，' +
      '一手轻提精致小巧的黄铜银质天平、另一手轻挽镶银边秘银账册，身体呈3/4微侧朝右，大腿中上部以上七分身构图，纯白背景。',
    negative: TACHIE_NEG,
  },
  {
    id: 'npc_mira',
    target: 'npcs',
    kind: 'plate',
    genWidth: 1024,
    genHeight: 1280,
    outWidth: 1024,
    outHeight: 1280,
    seed: 2026121414,
    steps: 30,
    cropAlign: true,
    note: '米拉·琥珀杯 · 温婉明朗日系酒馆老板娘',
    prompt:
      TACHIE_STYLE + '。「断剑与麦酒」酒馆老板娘「米拉·琥珀杯」日系温婉大姐姐七分身立绘，纯白背景：二十七八岁明朗温柔、内藏旧日骑士风骨的日系美人，' +
      '暖栗色柔软盘发伴几缕柔和耳畔碎发、温柔坚毅的金棕色日系眼眸、治愈温暖的笑意；' +
      '身着宽松雪白亚麻长袖衬衣外搭深棕皮革束腰围裙与酒红披巾、腰间悬着一枚旧日晨星圣堂银十字怀表，' +
      '双手稳稳端着一只木质托盘，盘上盛放泛着金黄泡沫的琥珀麦酒木杯，身体呈3/4微侧朝右，大腿中上部以上七分身构图，纯白背景。',
    negative: TACHIE_NEG,
  },
  {
    id: 'npc_selina',
    target: 'npcs',
    kind: 'plate',
    genWidth: 1024,
    genHeight: 1280,
    outWidth: 1024,
    outHeight: 1280,
    seed: 2026121415,
    steps: 30,
    cropAlign: true,
    note: '赛琳娜·星烛 · 晨星圣堂端肃日系银发司铎',
    prompt:
      TACHIE_STYLE + '。晨星圣堂年轻司铎「赛琳娜·星烛」日系端肃少女司铎七分身立绘，纯白背景：二十二三岁圣洁悲悯的日系美少女，' +
      '柔顺垂至腰际的银白长发配白色圣堂发带、略带忧郁自律的淡金色日系高光瞳孔；' +
      '身着晨星圣堂纯白镶暗金星轨刺绣的修身司铎圣袍与轻柔披肩，' +
      '双手在身前虔诚捧着一盏点亮柔和圣光的银质镂空星辉祈福提灯，身体呈3/4微侧朝右，大腿中上部以上七分身构图，纯白背景。',
    negative: TACHIE_NEG,
  },
  {
    id: 'npc_aldor',
    target: 'npcs',
    kind: 'plate',
    genWidth: 1024,
    genHeight: 1280,
    outWidth: 1024,
    outHeight: 1280,
    seed: 2026121416,
    steps: 30,
    cropAlign: true,
    note: '奥尔德·苔语 · 日系古雅老祭司（绝非真人老人照片）',
    prompt:
      TACHIE_STYLE + '。苍根古教林道老祭司「奥尔德·苔语」日系幻想贤者长老七分身立绘（火焰纹章/碧蓝幻想贤者老者动画立绘风格，干净日系线条，绝非真人摄影），纯白背景：' +
      '沉静古雅的日系长者贤者，银灰长发与飘逸长须的发梢染着淡青星苔微光、锐利温润的翡翠眼眸；' +
      '身披暗绿与深褐相间、绣着金色树叶脉络的苍根古教祭司斗篷与木质符文护胸，' +
      '单手拄着一柄盘绕古藤并镶嵌发光青蓝星苔晶石的古木法杖，身体呈3/4微侧朝右，大腿中上部以上七分身构图，纯白背景。',
    negative: `${TACHIE_NEG}，真人老人照片，摄影肖像`,
  },
];

const FACILITIES: ArtJob[] = [
  {
    id: 'guild',
    target: 'facilities',
    kind: 'scene',
    genWidth: 1920,
    genHeight: 1080,
    outWidth: 1920,
    outHeight: 1080,
    seed: 2026121421,
    steps: 28,
    note: '星环冒险者公会纯背景（无人、无英文乱码）',
    prompt:
      SCENE_STYLE + '。奇幻边城「灰棘堡 · 星环冒险者公会大厅」完全空旷无人室内全景：高耸石砌拱顶、彩绘玻璃高窗透下清朗金白晨光与微尘光柱，' +
      '中左方为擦拭发亮的深色橡木柜台、青铜八芒星台灯与一叠空白羊皮卷；后墙悬着深蓝绣金星环纹章挂毯与无任何文字的松木悬赏公告板（仅钉着带红蜡封与剑盾小徽记的纸页，无字），' +
      '上方悬着黄铜星盘吊灯，画面完全无人无店员、右侧约半幅为柔和微虚化的廊柱空间，无任何文字与字母。',
    negative: SCENE_NEG,
  },
  {
    id: 'blacksmith',
    target: 'facilities',
    kind: 'scene',
    genWidth: 1920,
    genHeight: 1080,
    outWidth: 1920,
    outHeight: 1080,
    seed: 2026121422,
    steps: 28,
    note: '霍尔格铁匠铺纯背景（无真人铁匠、无英文乱码）',
    prompt:
      SCENE_STYLE + '。奇幻边城「霍尔格铁匠铺」完全空旷无人室内全景：红砖高炉中炭火熊熊燃烧跃动暖红火星，炉前矗立厚重锻造铁砧、铁钳与淬火水槽，' +
      '石墙木架上整齐悬挂着日系奇幻风格长剑、双手大剑、塔盾与精钢胸甲，墙角放置装满赤铁粗矿与星纹晶石的木筐，' +
      '窗外清冷晨光与室内暖红炉火交融，画面完全无人无铁匠、右侧为略微柔焦的兵器架纵深空间，无任何文字与字母。',
    negative: `${SCENE_NEG}，烟熏模糊`,
  },
  {
    id: 'market',
    target: 'facilities',
    kind: 'scene',
    genWidth: 1920,
    genHeight: 1080,
    outWidth: 1920,
    outHeight: 1080,
    seed: 2026121423,
    steps: 28,
    note: '金色天平商行纯室内拱廊背景（无人、无文字）',
    prompt:
      SCENE_STYLE + '。奇幻边城「金色天平商行」完全空旷无人华丽室内拱廊全景：温暖高挑的拱券石室与胡桃木展柜，' +
      '前景天鹅绒柜台陈列着精致黄铜大天平、发光蓝绿星苔药剂玻璃瓶、卷好的皮革毛皮、星铁矿簇与丝绸布匹，' +
      '拱窗洒入明亮柔和的日照光线与浮尘，画面完全无人无掌柜、右侧为略微柔焦的货架长廊纵深，无任何文字与字母。',
    negative: SCENE_NEG,
  },
  {
    id: 'tavern',
    target: 'facilities',
    kind: 'scene',
    genWidth: 1920,
    genHeight: 1080,
    outWidth: 1920,
    outHeight: 1080,
    seed: 2026121424,
    steps: 28,
    note: '断剑与麦酒酒馆纯背景（无人、无文字）',
    prompt:
      SCENE_STYLE + '。奇幻边城「断剑与麦酒酒馆」完全空旷无人温暖室内全景：左侧石砌壁炉跃动着暖橙炉火，壁炉上方玄武岩壁挂着一柄具有纪念意义的传世银纹断剑与盾徽，' +
      '中景是擦拭发亮的厚实橡木吧台、黄铜麦酒龙头、整齐木酒桶与叠放的锡制酒杯，铸铁蜡烛吊灯散发琥珀色温润灯光，' +
      '画面完全无人无老板娘无酒客、右侧为略微柔焦的木桌卡座空气纵深，无任何文字与字母。',
    negative: SCENE_NEG,
  },
];

const COMPANIONS: ArtJob[] = [
  {
    id: 'comp_garrick',
    target: 'companions',
    kind: 'plate',
    genWidth: 1024,
    genHeight: 1280,
    outWidth: 1024,
    outHeight: 1280,
    seed: 2026121431,
    steps: 30,
    cropAlign: true,
    note: '铁盾佣兵·加里克（日系老兵七分身立绘，朝右3/4侧）',
    prompt:
      TACHIE_STYLE + '。前哨重盾佣兵「加里克」日系硬朗老兵战士七分身立绘，纯白背景：三十八岁沉稳干练的日系二次元男战士，' +
      '利落的灰钢色短发与眉骨一抹浅淡战疤、沉稳坚毅的深灰瞳孔；' +
      '身着风霜打磨过的灰棘钢肩甲与深蓝棉甲、披着暗褐佣兵半肩披风，左手稳护一面刻有灰棘荆棘纹章的厚重精钢塔盾、右手反握宽刃短剑，' +
      '身体呈3/4侧身朝右，大腿中上部以上七分身构图，纯白背景。',
    negative: `${TACHIE_NEG}，真人照片，全身像，靴子`,
  },
  {
    id: 'comp_elara',
    target: 'companions',
    kind: 'plate',
    genWidth: 1024,
    genHeight: 1280,
    outWidth: 1024,
    outHeight: 1280,
    seed: 2026121432,
    steps: 30,
    cropAlign: true,
    note: '草药修女·伊拉拉（日系温和行医修女七分身立绘，朝右3/4侧）',
    prompt:
      TACHIE_STYLE + '。巡行医护修女「伊拉拉」日系清纯温和美少女修女七分身立绘，纯白背景：十九岁温柔清澈的日系美少女，' +
      '浅亚麻色双编发辫垂于肩前、戴着洁白带绿叶刺绣的轻柔行医修女头纱、柔和翡翠绿日系高光眼眸；' +
      '身着象牙白与森林绿相间的轻量旅人修女服、身背装满发光星苔药草的精致藤编药篓、双手轻捧一只散发治愈绿光的玻璃药膏瓶，' +
      '身体呈3/4侧身朝右，大腿中上部以上七分身构图，纯白背景。',
    negative: `${TACHIE_NEG}，全身像，靴子`,
  },
  {
    id: 'comp_kael',
    target: 'companions',
    kind: 'plate',
    genWidth: 1024,
    genHeight: 1280,
    outWidth: 1024,
    outHeight: 1280,
    seed: 2026121433,
    steps: 30,
    cropAlign: true,
    note: '霜风斥候·凯尔（日系冷峻青年猎狼弩手七分身立绘，朝右3/4侧）',
    prompt:
      TACHIE_STYLE + '。北境猎狼斥候「凯尔」日系冷峻敏捷美少年弓弩手七分身立绘，纯白背景：二十二岁冷冽俊秀的日系银发/深蓝黑碎发青年，' +
      '细长锋锐的冰蓝日系瞳孔、微微遮住下颌的高领防风围巾；' +
      '身着深靛蓝贴身猎手皮衣与狼毛领防寒半披肩、佩戴皮革护臂与星铁弩矢囊，手持一柄结构精密的淬星连发单手轻弩，' +
      '身体呈3/4侧身朝右，大腿中上部以上七分身构图，纯白背景。',
    negative: `${TACHIE_NEG}，全身像，靴子`,
  },
];

const MONSTERS: ArtJob[] = [
  {
    id: 'mon_rock_hare',
    target: 'monsters',
    kind: 'plate',
    genWidth: 1024,
    genHeight: 1024,
    outWidth: 1024,
    outHeight: 1024,
    seed: 2026121441,
    steps: 28,
    mirror: true,
    note: '岩甲野兔 · 日系高幻想奇幻角兔魔兽（背生矿晶岩板+星苔簇）',
    prompt:
      MONSTER_STYLE + '。日系高幻想奇幻魔兽「岩甲野兔（Rock-Armored Horned Hare）」，纯白背景：' +
      '绝非普通真实野兔！这是一只前额生着粗粝双石角、肩背与臀部生长着层叠灰褐板岩矿甲与青绿微光星苔簇的凶悍小型魔兽，' +
      '猩红色凶戾眼瞳、长耳边缘石化成锋锐石刃，后腿强劲肌肉绷紧、利爪微抬呈3/4侧身朝画面右方疾跃蓄力姿态，奇幻甲壳与晶石刻画精细，纯白背景。',
    negative: MONSTER_NEG,
  },
  {
    id: 'mon_grey_jackal',
    target: 'monsters',
    kind: 'plate',
    genWidth: 1024,
    genHeight: 1024,
    outWidth: 1024,
    outHeight: 1024,
    seed: 2026121442,
    steps: 28,
    mirror: true,
    note: '灰鬃豺狼 · 日系高幻想异化魔狼（肩背灰铁骨刺+星素幽蓝裂纹）',
    prompt:
      MONSTER_STYLE + '。日系高幻想奇幻魔兽「灰鬃星蚀魔狼（Star-Blighted Ironmane Jackal）」，纯白背景：' +
      '绝非普通动物园狼！这是一头体型雄壮、肩背耸立一排灰铁质锯齿骨刺的北境异化魔狼，' +
      '粗硬钢灰鬃毛间隙隐隐透出幽蓝星素裂纹微光，头颅狰狞张口露出锋利白牙与发光青瞳、前爪覆暗铁角质利爪呈3/4侧身朝右低伏扑击姿态，戏剧性日系奇幻插画光影，纯白背景。',
    negative: MONSTER_NEG,
  },
  {
    id: 'mon_ore_mole',
    target: 'monsters',
    kind: 'plate',
    genWidth: 1024,
    genHeight: 1024,
    outWidth: 1024,
    outHeight: 1024,
    seed: 2026121443,
    steps: 28,
    mirror: true,
    note: '噬矿鼹鼠 · 日系高幻想掘地矿甲魔兽（赤铁熔岩晶爪+背生晶簇）',
    prompt:
      MONSTER_STYLE + '。日系高幻想奇幻魔兽「噬矿结晶巨鼹（Ore-Eater Crystal Mole Beast）」，纯白背景：' +
      '彻底告别普通土拨鼠照片！这是一只前肢异化为巨大暗红赤铁与发光赤晶矿石巨爪的狰狞地下魔兽，' +
      '浑身覆盖深褐玄武岩皮甲，背部刺出多枚鲜红透明的赤铁矿晶簇与金属光泽大板牙，凶悍盲眼带感知须刺，呈3/4侧身朝右张爪挥击姿态，纯白背景。',
    negative: MONSTER_NEG,
  },
  {
    id: 'mon_red_claw_lizard',
    target: 'monsters',
    kind: 'plate',
    genWidth: 1024,
    genHeight: 1024,
    outWidth: 1024,
    outHeight: 1024,
    seed: 2026121444,
    steps: 28,
    mirror: true,
    note: '赤爪岩蜥 · 日系高幻想熔岩矿蜥（黑曜鳞甲+赤铁火纹与酸液荧光）',
    prompt:
      MONSTER_STYLE + '。日系高幻想奇幻魔兽「赤爪熔岩岩蜥（Red-Claw Magma Drake-Lizard）」，纯白背景：' +
      '全身覆满黑曜岩厚重龙鳞甲的狂暴矿谷魔蜥，背脊延伸一排炽红如烙铁的背鳍骨刺，' +
      '一对庞大赤红熔岩晶爪寒光凛冽、颚下与齿缝间滴落碧绿微光腐蚀酸液、竖瞳呈明黄色，粗壮长尾卷起呈3/4侧身朝右俯冲猎食姿态，纯白背景。',
    negative: MONSTER_NEG,
  },
];

const ALL_JOBS: ArtJob[] = [...CLASSES, ...NPCS, ...FACILITIES, ...COMPANIONS, ...MONSTERS];

const TARGET_DEST: Record<Target, string> = {
  classes: PLATES_DIR,
  npcs: PLATES_DIR,
  facilities: SCENES_DIR,
  companions: PLATES_DIR,
  monsters: PLATES_DIR,
};

// ---------------- ComfyUI ----------------
function buildTxt2ImgWorkflow(job: ArtJob): Record<string, unknown> {
  return {
    '1': { class_type: 'UNETLoader', inputs: { unet_name: MODEL_UNET, weight_dtype: 'default' } },
    '2': { class_type: 'CLIPLoader', inputs: { clip_name: MODEL_CLIP, type: 'moss_image', device: 'default' } },
    '3': { class_type: 'VAELoader', inputs: { vae_name: MODEL_VAE } },
    '4': { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: job.prompt } },
    '5': { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: job.negative } },
    '6': { class_type: 'EmptyFlux2LatentImage', inputs: { width: job.genWidth, height: job.genHeight, batch_size: 1 } },
    '7': {
      class_type: 'KSampler',
      inputs: {
        model: ['1', 0],
        positive: ['4', 0],
        negative: ['5', 0],
        latent_image: ['6', 0],
        seed: job.seed,
        steps: job.steps,
        cfg: 4.8,
        sampler_name: 'euler',
        scheduler: 'simple',
        denoise: 1,
      },
    },
    '8': { class_type: 'VAEDecode', inputs: { samples: ['7', 0], vae: ['3', 0] } },
    '9': { class_type: 'SaveImage', inputs: { images: ['8', 0], filename_prefix: `kalain_v24_${job.id}` } },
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

// ---------------- 严格纯白泛洪免抠 ----------------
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

  // 2) 封闭纯白孔洞（弓弦内三角、杖环、手臂间隙）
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

  // 3) 1px 边缘抗锯齿去白边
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

/** 根据非透明外接框适当留白裁切后，贴底等比缩放到目标透明画布 */
async function alignTachieBottom(png: Buffer, outW: number, outH: number): Promise<Buffer> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width;
  const h = info.height;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 10) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  let working = png;
  if (maxX > minX && maxY > minY) {
    const left = Math.max(0, minX - 20);
    const top = Math.max(0, minY - 20);
    const right = Math.min(w - 1, maxX + 20);
    const bottom = h - 1; // 保持底部贴合不额外加下空隙
    const cw = Math.max(1, right - left + 1);
    const ch = Math.max(1, Math.max(maxY, bottom) - top + 1);
    if (left > 0 || top > 0 || cw < w || ch < h) {
      working = await sharp(png).extract({ left, top, width: cw, height: Math.min(h - top, ch) }).png().toBuffer();
    }
  }
  return sharp(working)
    .resize(outW, outH, { fit: 'contain', position: 'south', kernel: 'lanczos3', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 92, effort: 6, alphaQuality: 100 })
    .toBuffer();
}

async function finalize(job: ArtJob, png: Buffer): Promise<Buffer> {
  if (job.mirror) {
    png = await sharp(png).flop().png().toBuffer();
  }
  if (job.kind === 'scene') {
    return sharp(png)
      .resize(job.outWidth, job.outHeight, { fit: 'cover', kernel: 'lanczos3' })
      .webp({ quality: 92, effort: 6, smartSubsample: false })
      .toBuffer();
  }
  const cut = await strictWhiteCutout(png);
  if (job.cropAlign) {
    return alignTachieBottom(cut, job.outWidth, job.outHeight);
  }
  return sharp(cut)
    .resize(job.outWidth, job.outHeight, { fit: 'contain', position: 'south', kernel: 'lanczos3', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 92, effort: 6, alphaQuality: 100 })
    .toBuffer();
}

// ---------------- 审计拼图（全家福 + 设施/魔物对比） ----------------
async function buildAuditSheets(): Promise<void> {
  await fs.mkdir(AUDIT_DIR, { recursive: true });

  // 1) 全家福：9 职业 + 6 NPC + 3 同伴（18 名人类/亚人立绘，6×3 网格）
  const tachieIds = [
    'class_squire', 'class_ranger', 'class_arcanist',
    'class_vanguard_knight', 'class_crimson_blademaster', 'class_star_stalker',
    'class_verdant_warden', 'class_astral_archmage', 'class_leyline_artificer',
    'npc_erin', 'npc_holger', 'npc_liana',
    'npc_mira', 'npc_selina', 'npc_aldor',
    'comp_garrick', 'comp_elara', 'comp_kael',
  ];
  const cols = 6;
  const rows = 3;
  const cw = 320;
  const ch = 410;
  const lblH = 30;
  const W = cols * cw;
  const H = rows * ch;

  const tachieBg = Buffer.from(
    `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#282019"/>
          <stop offset="100%" stop-color="#14100c"/>
        </linearGradient>
      </defs>
      <rect width="${W}" height="${H}" fill="#14100c"/>
      ${tachieIds.map((_, idx) => {
        const c = idx % cols;
        const r = Math.floor(idx / cols);
        return `<rect x="${c * cw + 4}" y="${r * ch + 4}" width="${cw - 8}" height="${ch - 8}" rx="6" fill="url(#g)" stroke="#6c5634" stroke-width="1"/>`;
      }).join('')}
    </svg>`,
  );

  const composites: OverlayOptions[] = [];
  for (let i = 0; i < tachieIds.length; i++) {
    const id = tachieIds[i];
    const c = i % cols;
    const r = Math.floor(i / cols);
    const left = c * cw;
    const top = r * ch;
    const file = path.join(PLATES_DIR, `${id}.webp`);
    try {
      const thumb = await sharp(file)
        .resize(cw - 16, ch - lblH - 12, { fit: 'contain', position: 'south', background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .png()
        .toBuffer();
      composites.push({ input: thumb, left: left + 8, top: top + 6 });
    } catch {
      /* ignore missing */
    }
    const labelSvg = Buffer.from(
      `<svg width="${cw}" height="${lblH}" xmlns="http://www.w3.org/2000/svg">
        <rect x="6" y="0" width="${cw - 12}" height="${lblH - 4}" rx="3" fill="rgba(16,12,9,0.9)"/>
        <text x="${cw / 2}" y="19" text-anchor="middle" font-family="Consolas, monospace" font-size="14" font-weight="bold" fill="#f3d896">${id}</text>
      </svg>`,
    );
    composites.push({ input: labelSvg, left, top: top + ch - lblH });
  }
  const sheetPath = path.join(AUDIT_DIR, 'v24_all_tachie_sheet.jpg');
  await sharp(tachieBg).composite(composites).jpeg({ quality: 90, mozjpeg: true }).toFile(sheetPath);
  console.log(`[AUDIT] ${path.relative(ROOT, sheetPath)} (18 Tachie Portrait Sheet)`);

  // 2) 4 座设施纯背景 + 4 只重绘魔物对照拼图
  const fmW = 1920;
  const fmH = 920;
  const fmBg = Buffer.from(
    `<svg width="${fmW}" height="${fmH}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${fmW}" height="${fmH}" fill="#120e0a"/>
    </svg>`,
  );
  const fmComposites: OverlayOptions[] = [];
  const facIds = ['guild', 'blacksmith', 'market', 'tavern'];
  for (let i = 0; i < facIds.length; i++) {
    const id = facIds[i];
    const thumb = await sharp(path.join(SCENES_DIR, `${id}.webp`)).resize(468, 263, { fit: 'cover' }).png().toBuffer();
    fmComposites.push({ input: thumb, left: 10 + i * 476, top: 14 });
    const tag = Buffer.from(
      `<svg width="468" height="28" xmlns="http://www.w3.org/2000/svg"><rect width="468" height="28" fill="rgba(16,12,9,0.86)"/><text x="12" y="19" font-family="Consolas, monospace" font-size="15" fill="#f5dca0">scene: ${id}.webp</text></svg>`,
    );
    fmComposites.push({ input: tag, left: 10 + i * 476, top: 278 });
  }
  const monIds = ['mon_rock_hare', 'mon_grey_jackal', 'mon_ore_mole', 'mon_red_claw_lizard'];
  for (let i = 0; i < monIds.length; i++) {
    const id = monIds[i];
    const mBg = Buffer.from(
      `<svg width="468" height="468" xmlns="http://www.w3.org/2000/svg"><rect width="468" height="468" rx="8" fill="#231c15" stroke="#7a623c"/></svg>`,
    );
    const thumb = await sharp(path.join(PLATES_DIR, `${id}.webp`))
      .resize(448, 448, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
    fmComposites.push({ input: mBg, left: 10 + i * 476, top: 340 });
    fmComposites.push({ input: thumb, left: 20 + i * 476, top: 350 });
    const tag = Buffer.from(
      `<svg width="468" height="32" xmlns="http://www.w3.org/2000/svg"><rect width="468" height="32" fill="rgba(16,12,9,0.9)"/><text x="234" y="21" text-anchor="middle" font-family="Consolas, monospace" font-size="15" fill="#f5dca0">${id}.webp</text></svg>`,
    );
    fmComposites.push({ input: tag, left: 10 + i * 476, top: 812 });
  }
  const fmSheetPath = path.join(AUDIT_DIR, 'v24_facilities_monsters_sheet.jpg');
  await sharp(fmBg).composite(fmComposites).jpeg({ quality: 90, mozjpeg: true }).toFile(fmSheetPath);
  console.log(`[AUDIT] ${path.relative(ROOT, fmSheetPath)}`);
}

// ---------------- 主流程 ----------------
async function main() {
  const argv = process.argv.slice(2);
  const dryRun = argv.includes('--dry-run');
  const force = argv.includes('--force');
  const auditOnly = argv.includes('--audit-only');
  const targetArg = argv.find((a) => a.startsWith('--target='))?.slice('--target='.length) ?? 'all';
  const onlyArg = argv.find((a) => a.startsWith('--only='))?.slice('--only='.length);
  const only = onlyArg ? new Set(onlyArg.split(',').map((s) => s.trim())) : null;

  if (auditOnly) {
    await buildAuditSheets();
    return;
  }

  const targets = new Set<Target>(
    targetArg === 'all'
      ? ['classes', 'npcs', 'facilities', 'companions', 'monsters']
      : (targetArg.split(',').map((s) => s.trim()) as Target[]),
  );
  const jobs = ALL_JOBS.filter((j) => targets.has(j.target) && (!only || only.has(j.id)));

  if (jobs.length === 0) throw new Error(`没有匹配的生成任务：target=${targetArg}`);

  console.log(`\n=== 卡莱恩 V24 日系立绘本位 MOSS 重绘管线 · ${jobs.length} 项任务${dryRun ? '（DRY RUN）' : ''} ===`);
  for (const job of jobs) {
    const dest = path.join(TARGET_DEST[job.target], `${job.id}.webp`);
    console.log(
      `  · ${job.id.padEnd(22)} ${String(job.genWidth).padStart(4)}×${job.genHeight} → ${job.outWidth}×${job.outHeight}  seed=${job.seed} → ${path.relative(ROOT, dest)}\n    ${job.note}`,
    );
  }
  if (dryRun) return;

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

    console.log(`[${index}/${jobs.length}] 生成 ${job.id} …（${job.genWidth}×${job.genHeight}, ${job.steps} 步）`);
    let png: Buffer | null = null;
    if (!force) {
      try {
        png = await fs.readFile(rawPath);
        console.log(`        复用原图 ${path.relative(ROOT, rawPath)}`);
      } catch {
        png = null;
      }
    }
    if (!png) {
      png = await runComfyPrompt(buildTxt2ImgWorkflow(job), `kalain_v24_${job.id}`);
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
      genDims: `${job.genWidth}x${job.genHeight}`,
      outDims: `${job.outWidth}x${job.outHeight}`,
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

  await buildAuditSheets();
  console.log('\n=== V24 立绘重绘管线完成！ ===');
}

main().catch((err) => {
  console.error(`[FATAL] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
