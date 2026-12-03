# 美术统一改造验收档案（V22 ART OVERHAUL）

> 本目录是 `ART_OVERHAUL_BIBLE.md` 的实测落地记录：所有数字均由仓库内脚本跑出并落盘归档，
> 可随时用下列命令重跑复现。所有改造 100% 遵守 `HANDOFF.md` 制作人红线：
> **绝不压暗原画、严禁暖棕脏滤镜、零方框细金衬线 UI、严格纯白抠图阈值。**

---

## 0. 一键复现

```powershell
# ① 场景 OKLab 色域校准 + 1080p 轻量化（纯 CPU，约 3 分钟）
npm run calibrate-scenes

# ② 图标黑方底净除 + 战斗序列帧双色流光（纯 CPU，约 2 分钟）
npm run upgrade-icons-vfx

# ③ 23 项 MOSS-Image 收口补绘（需本机 ComfyUI）
cmd.exe /c "D:\ComfyUI\启动MOSS.cmd" --no-browser
npm run gen-v22-art -- --dry-run          # 先看清单，不耗显存
npm run gen-v22-art -- --target=all       # 或 facilities / classes / monsters / equip-icons
taskkill /IM python.exe /F                # 用完关掉 ComfyUI 释放显存

# ④ 全量验收
npm run build-index; if ($?) { npm run validate-data }; if ($?) { npx vitest run }; if ($?) { npm run build }
```

产物：
- `01_scene_calibration_before_after.jpg`、`scene_calibration_report.json/.md`
- `02_icons_unboxed_unified.jpg`、`03_vfx_painterly_glow.jpg`、`icons_vfx_report.json`
- `04_v22_equip_icons.jpg`、`05_v22_plates.jpg`、`06_monster_facing_unified.jpg`
- `live/*.jpg`：真实浏览器（Chrome CDP）跑通卷首 → 创角 → 主城 → 图鉴 → 行囊 → 野外战斗 → Boss 战的实机截图

---

## 1. 场景色域校准（`scripts/calibrate-scene-palette.mjs`）

**问题**：V9 三张 3072×1728 与四张派生场景的 p90 HSV 饱和度高达 `0.91~0.996`，
RGB 通道截断（town 有 **24.7%** 像素至少一个通道被剪到 0 或 255）造成电光蓝天空与荧光绿草地；
单张 1.7~2.3 MB，节点切换出现白闪。

**做法**：512× 探针网格搜索 → OKLab 感知色度软拐点滚降（`C' = K + (0.13-K)(1-e^{-(C-K)/(0.13-K)})`）
→ 亮度补偿（回写后局部亮度不足则按 0.85 强度回提）→ 超采样场景统一重采样到 1920×1080 → WebP q92 无色度下采样。

| 场景 | 尺寸 | p90 饱和度 | meanLum | 体积 | 通道截断率 |
| --- | --- | --- | --- | --- | --- |
| town | 3072×1728 → 1920×1080 | 0.996 → **0.684** | 0.541 → **0.556** | 1736 → 557 KB | 24.7% → **3.3%** |
| iron_gorge | 3072×1728 → 1920×1080 | 0.996 → **0.706** | 0.352 → **0.371** | 1988 → 594 KB | 14.5% → **2.0%** |
| moss_trail | 3072×1728 → 1920×1080 | 0.937 → **0.678** | 0.523 → **0.533** | 2295 → 729 KB | 11.1% → **0.4%** |
| moss_camp | 3072×1728 → 1920×1080 | 0.917 → **0.697** | 0.540 → **0.550** | 2149 → 674 KB | 10.5% → **0.6%** |
| moss_hollow | 3072×1728 → 1920×1080 | 0.931 → **0.682** | 0.356 → **0.365** | 2149 → 650 KB | 5.3% → **0.3%** |
| gorge_vent | 3072×1728 → 1920×1080 | 0.911 → **0.678** | 0.492 → **0.514** | 2185 → 695 KB | 14.1% → **2.3%** |
| world_map | 2688×1512 → 1920×1080 | 0.581 → 0.581 | 0.578 → 0.578 | 1380 → 533 KB | 0.0% → 0.0% |
| frost_sanctum | 1920×1080 | 0.528 → 0.527 | 0.520 → 0.520 | 768 → 753 KB | 1.3% → 1.3% |

- 基准（`arena_moss` 清朗高山晨光）：`meanLum 0.551 / p90Sat 0.662 / p90Chroma 0.1109`。
- **8 张超重场景：14.31 MB → 5.06 MB，净减 9.24 MB（−65%）**；16 张合计 **17.85 MB → 8.31 MB（−9.54 MB / −53.5%）**。
- 全部场景 `meanLum` 持平或**上升**（最多 +0.019），无一被压暗。

对比图：`01_scene_calibration_before_after.jpg`（town / iron_gorge / moss_camp / moss_trail 同机位前后对照）。

---

## 2. 图标黑方底净除（`scripts/upgrade-icons-and-vfx.mjs`）

12 枚装备/材料图标原本是不带 alpha 的整幅死黑/深蓝方底（`equip_frost_silk_cloak`、`equip_glacier_star_bow`、
`equip_rime_edge_halberd`、`equip_vanguard_starsteel_greatsword`、`equip_froststar_astrolabe_amulet`、
`equip_leyline_conduit_staff`、`equip_starfall_recurve`、`mat_frost_silk`、`mat_froststar_shard`、
`mat_glacier_core`、`mat_rime_fang`、`mat_warden_astrolabe`）。

脚本自动识别「无 alpha + 四角不透明深色 + 边框均匀」的图标（技能图标自带铭牌画框，自动跳过），
从画布边缘泛洪重建 alpha：死黑底板 **39.5%~77.8%** 面积完全透明，边缘 0.9%~18% 做 smoothstep 柔和微光过渡并染流派色，
最终落盘 256×256 RGBA WebP —— UI 一行代码未改即与免抠实物图标 100% 统一。

对比图：`02_icons_unboxed_unified.jpg`（上排原黑方底 / 下排透明底叠深底复核）。

---

## 3. 战斗序列帧双色流光

15 套 Blender 几何序列帧原本是灰白寡淡单色（`vfx_ranger_volley` meanSat 0.010、`vfx_squire_slash` 0.020、
`vfx_starfall_salvo` 0.000）。脚本按流派色板注入 **「炽白金核心 + 高饱和外焰」**：
亮度极高且 alpha 密度极高的实体收敛为 `(255,248,232)` 白金，半透边缘全部吃流派色（HSV 保明度上色）。

| 序列帧 | 流派色 | meanSat |
| --- | --- | --- |
| counter_guard | 翡翠迎击盾 `(46,230,166)` | 0.053 → **0.750** |
| starlight_aegis | 星辉翡翠盾 `(64,226,190)` | 0.178 → **0.697** |
| astral_meteor | 星穹紫陨 `(150,108,255)` | 0.131 → **0.534** |
| squire_break | 赤金破甲 `(255,172,64)` | 0.243 → **0.788** |
| crimson_flurry | 猩红居合 `(255,74,92)` | 0.327 → **0.689** |
| leyline_turret | 黄铜炮台 `(232,164,76)` | 0.279 → **0.614** |
| 其余 9 套 | 见脚本 `VFX_PALETTE` | 0.460 ~ 0.671 |

原始灰白序列帧留档在 `output/vfx_originals/`（`output/` 已被 gitignore），脚本因此**可重复执行**且不会叠加染色。
对比图：`03_vfx_painterly_glow.jpg`。

---

## 4. 战场立绘朝向（实测校正了圣经里的三处清单）

- CSS：`CombatStage.module.css` 新增 `.actorSpriteFacingLeft { transform: scaleX(-1) }`，
  并把 `.actorSpriteHero` 的 `cbtHeroLungeRight / cbtHeroHitBack / cbtHeroIdle` 关键帧
  从 `transform` 改写为独立的 `translate / scale / rotate` 属性 ——
  这样**只镜像内层 `<img>` 的像素**，外层向右冲锋与受击位移动画方向完全不受影响。
- 实测逐张核对原画朝向（`05_v22_plates.jpg` / `06_monster_facing_unified.jpg`）：

| 立绘 | 改前朝向 | 处理 |
| --- | --- | --- |
| class_ranger（林地游侠，旧图） | 朝左（背对魔物拉弓） | 先用 CSS 镜像修复；V22 重绘后 **已朝右**，镜像已移除 |
| class_verdant_warden（风行者） | 朝左 | **仍保留 CSS 镜像** |
| class_crimson_blademaster（猩红剑圣） | **朝右** | 圣经原拟镜像，实测朝右，**不镜像**（镜像会反而背对） |
| class_vanguard_knight（重装破阵骑士） | 近乎正面、微朝右 | 同上，**不镜像** |
| class_squire / arcanist / leyline_artificer / star_stalker / astral_archmage | 朝右 | 不镜像 |

> 结论：`HERO_PLATES_FACING_LEFT` 当前只含 `class_verdant_warden`；日后重绘立绘必须重新核对并同步此集合，
> 否则会再次出现「背对魔物」。

---

## 5. 魔物图鉴生态微缩舞台

- 移除早期写实摄影风 `src/ui/art/battles/mon_*.webp`（**11 张 / 4.23 MB**，与战斗立绘完全割裂）。
- 新增 `src/ui/workspace/DockCodexStage.module.css`：区域柔焦战斗背景（`arena_moss / arena_gorge / arena_frost`，
  区域领主自动切 `arena_boss`）+ 暗角 + 贴地阴影 + `plates/mon_*.webp`，与实战 100% 同源。
- 未遭遇态（Lv.0）：背景与立绘重度虚化压暗 + 中央 `?` 印章 + 左下角「区域 ◆ 未遭遇·待辨识」细金题注。
- 实机截图：`live/04_codex_unknown_stage.jpg`（未知态）、`live/08_codex_known_final.jpg`（已识态）。

---

## 6. V22 MOSS-Image 收口补绘（23 项）

`scripts/gen-v22-moss-art-overhaul.ts`（`npm run gen-v22-art`）对接本机 `127.0.0.1:8189`
（`moss_image_sft_int8_convrot` + `qwen3.5_9b_w4a8_gptq` + `flux2-vae`），串行出图 + 严格纯白免抠 + 落盘。

| 组 | 数量 | 产出 | 单张耗时 |
| --- | --- | --- | --- |
| `facilities` | 4 | guild / blacksmith / market / tavern，右侧 55% 低频柔焦呼吸区 | ≈ 46~49 s |
| `classes` | 4 | squire / ranger / arcanist（去线稿统一 3/4 朝右）+ leyline_artificer（鎏金护目镜·工装燕尾短袍·导魔臂铠·悬浮星枢炮台核心） | ≈ 23~24 s |
| `monsters` | 4 | rock_hare / grey_jackal / ore_mole / red_claw_lizard → 扎实厚涂，**出图后水平镜像对齐朝左** | ≈ 25~31 s |
| `equip-icons` | 11 | 补齐 `ITEM_ICON_FALLBACK_MAP` 全部缺失装备图标（含赤铁绯刃太刀、冰川血刃） | ≈ 19~22 s |

免抠细节（严格纯白 `minChannel >= 244 && chroma <= 9`，**未使用任何 `lum >= 216` 宽泛阈值**）：
- 四边泛洪清底板；
- 封闭白底（长弓箭面、法杖星环、头后光环）两条规则清除：面积 < 12% 画布，或整块为「无渐变平涂纯白」（均值 ≥ 250 且色度 ≤ 2.2）——
  真实白袍/白发有明暗过渡，不会被误啃；
- 1px 边缘去白边；底对齐 960×1024（立绘）/ 256×256 居中（图标）。
- 原始成图留档 `output/v22_moss/raw/`，清单 `output/v22_moss/manifest.json`，故脚本可断点续跑。

---

## 7. 工程与安全顺手项

- `package.json` 新增 `calibrate-scenes` / `upgrade-icons-vfx` / `gen-v22-art` 三条脚本（`package-lock.json` 已同步，`npm ci` 零报错）。
- 清除 `AGENTS.md`、`PROJECT_KERNEL_SUMMARY.md`、`KALAIN_HANDOFF_UNIFIED.md` 与 5 个 `scripts/*.py` 里硬编码的 `sk-...`，
  统一改为 `os.environ.get("IMAGE_API_KEY")` / `.env` 注入（`.env` 已在 `.gitignore`）。
- 开启 `src/ui/audio/soundEngine.ts` 的 `SFX_AND_AMBIENCE_ENABLED`（战斗音效 + 四区环境 BGM，仍受首次点击解锁 AudioContext 约束）。
- `src/App.tsx` 改路由级 `React.lazy` + `Suspense`：主入口 `index-*.js` 从 1,039 kB 降至 **776 kB**，
  `GameWorkspace` 独立成 183 kB 分包，卷首/创角/试炼场各自按需加载。

---

## 8. 验收基线

```
npm run build-index   ✅ 19 材料 / 2 消耗品反向索引
npm run validate-data ✅ 9 职业 / 24 技能 / 23 配方，防套利全绿
npx vitest run        ✅ 17 文件 / 158 项测试全绿
npm run build         ✅ tsc -b + vite build 零报错
```
