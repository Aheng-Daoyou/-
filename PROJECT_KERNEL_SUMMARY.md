# 《卡莱恩编年史》（Kalain Chronicle）项目内核完全档案（自包含版）

> **说明**：本文件为单文件自包含内核汇总档案，专为无法读取本地工作区的外部 AI 设计。包含架构总览、文件索引以及全部 **80 份内核源码与数据真源 JSON 的逐一作用说明与 100% 完整代码**（注：`src/ui/` 其余展示组件仅在架构概览中说明，不参与规则结算；`data/generated/reverse_index.json` 由 `scripts/build-index.ts` 自动生成）。

---

## 核心架构速览

```text
lore/          纯中文世界观参考，绝不参与计算
data/*.json    全项目唯一数据真源（22 份真源 + scripts/build-index.ts 生成 reverse_index.json）
  ↓
src/engine/    纯 TypeScript 确定性引擎 (State, Action, RNG) -> (NewState, FactEvents)，严禁副作用
  ↓
src/state/     Dexie IndexedDB 双槽 SHA-256 原子存档 + v1→v5 迁移校验 + Zustand 只读状态桥接
  ↑
src/ai/        DeepSeek 关键节点演出适配器（仅 4 类白名单节点，z.strict 拦截越权改数值，4s 超时，3 次熔断 5 分钟）
  ↓
src/ui/        React 19 纯展示与交互层（全屏 16:9 无框舞台 + 战斗舞台 + 星阶转职殿 + 开拓者手札 + 边缘 Dock + 试炼场）
```

---

## 文件索引清单

| 序号 | 文件路径 | 行数 | 字节数 | 核心作用 |
| --- | --- | --- | --- | --- |
| 1 | `AGENTS.md` | 97 | 7764 | 项目最高架构铁律文档：规定分层单向依赖、3 项制作人设计决策、4 项蓝图补丁（极端防套利/代理/补给战败/平衡）、M1-M6 里程碑及数据校验工作流。 |
| 2 | `package.json` | 37 | 927 | NPM 包配置与构建/测试/索引脚本清单（dev/build/test/validate-data/build-index）。 |
| 3 | `vite.config.ts` | 39 | 1314 | Vite 6 构建与开发服务器配置，包含 /api/deepseek 同源反向代理与 allowedHosts 配置。 |
| 4 | `scripts/schemas.ts` | 790 | 25594 | 全量 22 份 data/*.json 的 Zod 强校验 Schema 定义与 Raw/Validated 数据包类型。 |
| 5 | `scripts/validate-data.ts` | 1536 | 55732 | 构建期数据真源阻断校验器：执行 Zod 校验、全局 ID 唯一、零死链、零无源/零孤儿材料、常规与极端市价防套利（0.65x vs 2.10x*0.50）、生态闭环连通性及补丁约束检查。 |
| 6 | `scripts/build-index.ts` | 403 | 12588 | 自动扫描 data/ 生成 data/generated/reverse_index.json（19 材料与 2 消耗品的怪物/采集/商店/配方来源与用途反向索引）。 |
| 7 | `src/engine/index.ts` | 17 | 535 | 规则引擎统一导出桶文件（Barrel Export）。 |
| 8 | `src/engine/types.ts` | 1058 | 30058 | 全项目引擎层只读数据模型、GameState (v5)、PlayerState、EquipmentInstance、FactEventType、EngineActionOutcome 等核心 TypeScript 类型定义。 |
| 9 | `src/engine/data.ts` | 625 | 20679 | 唯一数据真源加载器与只读查询字典，含 CURRENT_SCHEMA_VERSION=5、装备品阶缩放 scaleStatByRarity 与角色面板计算 computePlayerStats。 |
| 10 | `src/engine/rng.ts` | 191 | 4999 | 纯确定性 32 位 Mulberry32 伪随机数生成器与 PityTracker 保底计数器（零 Math.random）。 |
| 11 | `src/engine/logs.ts` | 53 | 1308 | 编年史事实日志追加器 appendFactLogs（上限 MAX_GAME_LOGS=150）与背包计数安全增减器 adjustRecordCount。 |
| 12 | `src/engine/worldTick.ts` | 572 | 17717 | 跨日世界推进唯一总入口 advanceWorldDay（生态演进→事件道路→动态物价货架→紧急委托与简报→主线与同伴）及 DEV 调试模拟器。 |
| 13 | `src/engine/combat/index.ts` | 32 | 616 | 战斗模块统一导出。 |
| 14 | `src/engine/combat/types.ts` | 202 | 5884 | 战斗状态机 CombatState、PlayerCombatState、EnemyCombatState、六大战术状态（咏唱/附魔/反击/领域/构装/DOT）及 DefeatRescueOutcome 类型。 |
| 15 | `src/engine/combat/intent.ts` | 217 | 6731 | 敌方下回合意图解析、预估伤害计算（含腐蚀降防与低防阈值）、物理判定及逃跑预警辅助函数。 |
| 16 | `src/engine/combat/engine.ts` | 2285 | 84122 | 纯回合制战斗核心引擎：含速度先攻、破甲打断蓄力、六大技能标签结算、9 职业被动特质、多目标/同伴协同及战败星环救援扣除 10% 铜币。 |
| 17 | `src/engine/equipment/index.ts` | 2 | 32 | 装备实例模块统一导出。 |
| 18 | `src/engine/equipment/instances.ts` | 817 | 25481 | 装备实例化内核：T1/T2/T3 底材分层、5 档品阶滚动、随机大小词条（1.5x 太古词条）、怪物掉装/宝箱/盲盒/每日商行货架生成与评分。 |
| 19 | `src/engine/loot/index.ts` | 11 | 239 | 战利品掉落模块统一导出。 |
| 20 | `src/engine/loot/types.ts` | 62 | 1736 | 三层战利品槽位（Slot A/B/C）与保底进度视图类型。 |
| 21 | `src/engine/loot/resolver.ts` | 248 | 7452 | 三层战利品结算器：Slot A 必掉、Slot B 破防去空/银翼追判、Slot C 独立概率与持久化 PityTracker 保底触发。 |
| 22 | `src/engine/ecology/index.ts` | 3 | 57 | 生态模块统一导出。 |
| 23 | `src/engine/ecology/types.ts` | 66 | 1900 | 四层生态密度、区域互斥事件（封路/外溢/精英异动/丰收）与每日简报类型。 |
| 24 | `src/engine/ecology/engine.ts` | 1105 | 37875 | 四层生态演进方程（含承载力阻尼防误封）、互斥事件队列、道路封锁联动及 3 条/日《每日生态简报》生成器。 |
| 25 | `src/engine/economy/index.ts` | 3 | 57 | 经济模块统一导出。 |
| 26 | `src/engine/economy/types.ts` | 83 | 2649 | 动态市场报价、库存、物价趋势与交易结果元数据类型。 |
| 27 | `src/engine/economy/engine.ts` | 1451 | 45015 | 动态物价引擎：产地生态供给与路况加成、每日限购库存、精选装备/盲盒/材料/消耗品买卖及「天平特使」防套利动态封顶。 |
| 28 | `src/engine/crafting/index.ts` | 3 | 57 | 工坊与装备操作统一导出。 |
| 29 | `src/engine/crafting/types.ts` | 35 | 981 | 配方校验、锻造元信息与拆解结果类型。 |
| 30 | `src/engine/crafting/engine.ts` | 669 | 19844 | 铁匠铺锻造/熔炼/炼金合成、穿戴/卸下（同步钳制 HP/Ether 上限）、装备锁定及单件/批量拆解锻尘。 |
| 31 | `src/engine/world/index.ts` | 3 | 57 | 世界行动模块统一导出。 |
| 32 | `src/engine/world/types.ts` | 50 | 1244 | 新局初始化、采集、打听与最短路径规划元数据类型。 |
| 33 | `src/engine/world/engine.ts` | 2013 | 63820 | 世界动作总控：新局初始化、寻路移动、正面突围封路、体力与限额采集、探索遇敌/奇遇/宝箱、战斗动作派发与结算、酒馆整休/打听/雇佣。 |
| 34 | `src/engine/progression/index.ts` | 121 | 3824 | 经验成长公式（含跨级经验衰减）与升级处理总入口。 |
| 35 | `src/engine/progression/factions.ts` | 315 | 11166 | 6 大北境势力声望计算、阶位晋升（INITIATE/BRONZE/SILVER）与特权视图。 |
| 36 | `src/engine/progression/promotion.ts` | 306 | 9335 | 二转职业资格评估与转职执行引擎（校验等级/声望/讨伐/锻炉残片，继承或替换职业技能与加成）。 |
| 37 | `src/engine/quest/index.ts` | 3 | 57 | 委托系统统一导出。 |
| 38 | `src/engine/quest/types.ts` | 33 | 940 | 委托目标进度视图类型。 |
| 39 | `src/engine/quest/engine.ts` | 528 | 15704 | 委托接取、交付材料/击杀推进、封路紧急委托自动激活与奖励结算。 |
| 40 | `src/engine/codex/index.ts` | 3 | 57 | 生态图鉴统一导出。 |
| 41 | `src/engine/codex/types.ts` | 45 | 1373 | 图鉴三档解锁与材料反向索引视图类型。 |
| 42 | `src/engine/codex/engine.ts` | 224 | 7085 | 渐进式魔物图鉴（0/3/8 击杀解锁三档信息）及反向索引查询封装。 |
| 43 | `src/engine/narrative/index.ts` | 5 | 107 | 本地叙事、主线与奇遇模块统一导出。 |
| 44 | `src/engine/narrative/templateRenderer.ts` | 316 | 10380 | 无 AI 时的 11 类本地模板变量插值器与防连续重复选择逻辑。 |
| 45 | `src/engine/narrative/storyEngine.ts` | 406 | 10965 | 5 幕主线章节解锁与分支抉择、6 名 NPC 好感度与私密档案解锁引擎。 |
| 46 | `src/engine/narrative/wildEvents.ts` | 18 | 645 | 荒野奇遇池按区域筛选与确定性抽取函数。 |
| 47 | `src/state/index.ts` | 4 | 91 | 状态层统一导出。 |
| 48 | `src/state/db.ts` | 41 | 1083 | Dexie IndexedDB 数据库 KalainRpgDB 定义（saves 双槽与 factLogs 表）。 |
| 49 | `src/state/saveManager.ts` | 1215 | 43112 | 双槽原子写入（backup_slot→SHA-256 校验→active_slot）、v1→v5 迁移器、JSON 导入导出与深度语义完整性校验 validateGameStateSemantics。 |
| 50 | `src/state/gameStore.ts` | 920 | 28514 | Zustand 全局响应式状态桥：序列化 persistQueue 防写竞争、分槽 aiSlotSeq 防异步串台、DEV 调试隔离与全游戏动作派发。 |
| 51 | `src/ai/index.ts` | 5 | 142 | AI 模块统一导出。 |
| 52 | `src/ai/schemas.ts` | 93 | 2571 | 4 类关键节点白名单与 AiNarrationPayloadSchema (z.strict 拦截越权改数值字段)。 |
| 53 | `src/ai/circuitBreaker.ts` | 81 | 2402 | 连续 3 次失败自动熔断 5 分钟的状态机熔断器。 |
| 54 | `src/ai/contextBuilder.ts` | 187 | 6246 | 极简只读上下文构造器（仅抽取酒馆闲聊/委托交接/精英Boss击杀/重大生态事件的只读摘要）。 |
| 55 | `src/ai/narratorService.ts` | 262 | 8954 | DeepSeek 同源 /api/deepseek 适配器：4000ms AbortController 超时 + 熔断保护 + Zod 拦截 + 本地模板无缝降级。 |
| 56 | `src/main.tsx` | 18 | 409 | React 19 挂载入口，用全局 ErrorBoundary 包裹 App。 |
| 57 | `src/App.tsx` | 134 | 3893 | 顶层路由控制器（title 卷首 / registry 建角 / workspace 主舞台 / TrialArena 试炼场）。 |
| 58 | `src/ui/components/ErrorBoundary.tsx` | 197 | 6238 | 全局崩溃逃生舱：渲染异常时支持直接导出应急 JSON 存档、刷新页面或清空异常存档回标题页。 |
| 59 | `data/entities/combat_rules.json` | 31 | 847 | 战斗核心规则常量（破甲增伤、咏唱打断概率、领域持续与上限、战败扣 10% 铜币回主城规则）。 |
| 60 | `data/entities/classes.json` | 418 | 15507 | 3 个基础职业 + 6 个二转职业的 Lv.1-Lv.10 成长表、转职条件、属性加成与被动定义。 |
| 61 | `data/entities/skills.json` | 343 | 10850 | 24 个职业战技的消耗、倍率、破甲、附魔、领域、构装体与催化试剂配置。 |
| 62 | `data/entities/monsters.json` | 491 | 17778 | 11 种跨三片野外区域的魔物属性、初始护甲、意图循环与 Slot A/B/C 三层掉落表。 |
| 63 | `data/entities/companions.json` | 51 | 1550 | 3 位酒馆同伴雇佣费用、契约天数与战中协助数值。 |
| 64 | `data/map/regions.json` | 82 | 2429 | 4 个区域的野外标志、默认四层生态密度与生态位魔物池。 |
| 65 | `data/map/nodes.json` | 245 | 6962 | 10 个地图节点的类型、危险度、设施、遇敌权重与采集点。 |
| 66 | `data/map/edges.json` | 93 | 2239 | 9 条连接道路的耗时、默认路况与双向配置。 |
| 67 | `data/economy/market_rules.json` | 25 | 624 | 物价波动上下限（0.65-2.10）、单日涨跌上限、供需斜率、封路乘数与每日商店限购库存。 |
| 68 | `data/economy/rarity_rules.json` | 112 | 2341 | 5 档装备品阶倍率、词条数、锻尘拆解值、打造权重、按生态位掉落权重与盲盒规则。 |
| 69 | `data/economy/materials.json` | 231 | 7449 | 19 种材料的稀有度、基准价、产地与试剂属性。 |
| 70 | `data/economy/consumables.json` | 33 | 878 | 2 种野外消耗品（止血草膏、星苔微光瓶）效果与价格。 |
| 71 | `data/economy/starter_equipment.json` | 88 | 2038 | 4 件初期基础装备定义。 |
| 72 | `data/economy/affixes.json` | 199 | 4388 | 14 种随机装备词缀及 T1/T2/T3 数值区间。 |
| 73 | `data/economy/recipes.json` | 658 | 21260 | 23 条铁匠铺配方（装备锻造、矿石熔炼与消耗品合成）。 |
| 74 | `data/progression/factions.json` | 94 | 3943 | 6 大北境势力的声望阶位门槛与特权参数。 |
| 75 | `data/progression/quests.json` | 252 | 7357 | 9 条公会/区域/紧急疏通/讨伐委托。 |
| 76 | `data/narrative/npcs.json` | 251 | 10596 | 6 名关键 NPC 档案、关系网与好感秘密阶段。 |
| 77 | `data/narrative/story_chapters.json` | 188 | 11767 | 5 幕主线剧情章节与立场抉择。 |
| 78 | `data/narrative/wild_events.json` | 398 | 13758 | 10 个荒野奇遇事件与分支结果。 |
| 79 | `data/narrative/world_codex.json` | 113 | 10817 | 6 卷世界典籍百科文本。 |
| 80 | `data/templates/fallback_templates.json` | 83 | 10198 | 11 类本地叙事模板与变量插值文案池。 |

---

## 一、顶层工程规范与代理配置

### [1] `AGENTS.md`

- **作用**：项目最高架构铁律文档：规定分层单向依赖、3 项制作人设计决策、4 项蓝图补丁（极端防套利/代理/补给战败/平衡）、M1-M6 里程碑及数据校验工作流。
- **规模**：97 行 / 7764 字节

````markdown
# AGENTS.md — 《卡莱恩编年史》项目施工铁律与架构规范

> 本文件为所有参与开发的编程 Agent（及后续会话）的最高约束文档。详细设计与数值蓝图见根目录 `kalain_rpg_mvp_blueprint.md`。

---

## 1. 核心架构与单向依赖铁律

本项目是纯本地单机 Web RPG（Vite + React 19 + TypeScript `strict: true` + Vitest + Zod + Dexie + Zustand），必须严格遵守**分层单向依赖**：

```
data/ (唯一数据真源 JSON)
  ↓
src/engine/ (纯确定性规则引擎)
  ↓
src/state/ (Dexie 双槽存档 + Zustand 状态桥接)  <--  src/ai/ (DeepSeek 可选叙事演出层)
  ↓
src/ui/ (纯展示与交互层)
```

### 各层红线
- **`lore/`**：纯中文世界观圣经，供制作人阅读与 M6 AI 上下文参考，**禁止参与任何规则计算**。
- **`data/`**：全项目唯一数据真源。其中 `data/generated/reverse_index.json` 由 `npm run build-index` 自动生成，**禁止手动修改**。
- **`src/engine/`**：纯 TypeScript 确定性函数，`(State, Action, RNG) -> (NewState, FactEvents)`。**严禁 `import` React、DOM、浏览器存储、Dexie 或任何网络请求**。
- **`src/ai/`**：仅负责演出与对话，**严禁直接修改任何金币、血量、掉落、声望或物品数量**。必须严格执行「事实先行 + Zod 强校验 + 意图白名单 + 4000ms 硬超时 + 连续 3 次失败熔断 5 分钟 + 本地模板无缝降级」。
- **`src/state/`**：Dexie IndexedDB 双槽原子写入（先写 `backup_slot` + SHA-256 校验，通过后再覆写 `active_slot`）+ 版本迁移器 + JSON 导出/导入；Zustand 仅同步引擎只读快照。
- **`src/ui/`**：纯展示与动作派发。**严禁在 UI 组件中编写伤害公式、掉率计算、生态密度演进或物价波动算法**。

---

## 2. 制作人已拍板的 3 项核心设计决策

1. **战斗节奏**：**纯回合制 + 敌人下回合意图预告**（类似《杀戮尖塔》/《世界树迷宫》），每回合清晰展示敌方下回合意图（普攻 / 蓄力 / 护盾 / 回复 / 特殊技），玩家从容选择技能、消耗品或架势后按速度结算。
2. **主界面形态**：**全屏沉浸 16:9 场景舞台 + 非对称模块化矩阵 + 边缘 Dock 浮层**（V4 升级规范，取代旧版常驻三栏表格）
   - 底层舞台：全屏 16:9 无噪满幅场景 CG + 3D 视差透明主角立绘，确保画面呼吸感与沉浸感。
   - 左上 / 右上 HUD：极简生存条（HP/星素/经验，悬停按需展开六维属性与装备摘要）+ 世界时钟、铜币与生态状态灯。
   - 右侧交互区：非对称模块化行动矩阵（超大核心主行动卡 + 错落设施/野外行动模块卡）；战斗态切换为全屏透明立绘对峙 + 敌方意图雷达 + 右侧斜切战术指令扇区（支持 `[1-4]` / `Enter` 快捷键）。
   - 底部边缘 Dock：行囊装备 / 星轨节点舆图 / 生态图鉴 / 行市简报 / 编年史日志全部收拢为按需弹出的深黑曜石切角磨砂玻璃浮层（触发时底层舞台 Z 轴虚化后退），同时在 `GameWorkspace` 保留 `centerStageSlot` 扩展插槽。
3. **AI 叙事介入频率**：**关键节点触发**
   - 仅在以下 4 类关键节点调用 DeepSeek：酒馆闲聊、重要委托交接、击败精英/区域领主（Boss）、区域重大生态事件爆发。
   - 常规刷怪、采集与商店买卖一律走 `data/templates/` 本地变量插值模板。

---

## 3. 已合入的 4 项必打蓝图补丁

1. **极端市价防套利校验（Economy Anti-Arbitrage Guard）**
   - `scripts/validate-data.ts` 除校验常规基准价防倒挂（`成品常规卖店价 <= 原料基准总价 * 0.85`）外，还必须对**所有锻造、熔炼与消耗品合成配方**（含「3 赤铁粗矿 → 1 精炼铁锭」及其手工费）强制校验：
     `最低市价买入原料总成本 (sum(basePrice * qty) * 0.65) + 手工费 > 最高市价卖店回收价 (outputBasePrice * 2.10 * 0.50)`
   - 任何违反该不等式的配方均视为严重数据缺陷，构建期直接红字阻断。
2. **DeepSeek 跨域规范（No Browser Direct Call）**
   - 严禁前端浏览器代码直连 `https://api.deepseek.com` 触发 CORS。
   - 必须在 `vite.config.ts` 中通过 `server.proxy` 转发 `/api/deepseek`（M1 已预留配置注释，M6 正式启用）。
3. **补齐成长、补给与战败规则**
   - 职业成长：`data/entities/classes.json` 完整配置 3 个基础职业 `Lv.1 ~ Lv.6` 的经验阈值与基础属性成长表。
   - 野外消耗品：`data/economy/consumables.json` 与 `data/economy/recipes.json` 提供「止血草膏」（回血）与「星苔微光瓶」（回星素），可通过铜币购买或常见材料合成，并全量纳入经济防套利与零孤儿材料校验。
   - 战败规则：`data/entities/combat_rules.json` 明确战败惩罚——由星环公会救援队拖回灰棘堡（`town_greythorn`），扣除当前持有铜币的 `10%`（向下取整），**不丢失任何已穿戴装备与背包材料**，并在城镇恢复基础状态。
4. **星素学徒破甲平衡调整**
   - 「星素学徒」的「地脉聚能」`[咏唱]` 破甲量由原蓝图的 1 层调整为 **2 层**（`armorBreak: 2`），确保见习剑士、林地游侠、星素学徒三个基础职业均可正面攻破 4 层岩甲的「铁甲岩熊」。

---

## 4. M1–M6 分阶段施工铁律（严禁越界施工）

必须严格按照以下里程碑顺序推进。**上一里程碑未通过制作人验收并打 Git Tag 前，严禁编写任何下一里程碑的业务代码**：

| 里程碑 | 严格范围 | 必跑验收与 Git Tag |
| --- | --- | --- |
| **M1** | 工程骨架、文档、`lore/`、`data/` 全量真源 JSON、`validate-data.ts`、`build-index.ts`、数据完整性测试。**禁止写战斗/经济/生态引擎、游戏 UI、存档、AI 客户端** | `build-index` + `validate-data` + `vitest` + `build` 全绿；`v0.1-m1` |
| **M2** | 纯确定性战斗引擎（含纯回合制 + 意图预告 + 破甲/咏唱/附魔/反击/领域）、三层掉落与保底、`rng.ts`、极简试炼场单页。**暂不做城镇与地图** | `engine.combat.test.ts` + `engine.loot.test.ts`；`v0.2-m2` |
| **M3** | 灰棘堡 4 设施、2 片野外区域探索、锻造/熔炼/消耗品、渐进图鉴、Dexie 双槽存档与 JSON 导入导出。**物价固定、生态静态、无 AI** | `engine.crafting.test.ts` + `state.save.test.ts`；`v0.3-m3` |
| **M4** | `worldTick.ts`、四层生态密度演进、道路封锁联动、动态物价、《行市看板》与《每日生态简报》 | `engine.ecology.test.ts` + `engine.economy.test.ts`（100 天模拟）；`v0.4-m4` |
| **M5** | 赤铁矿谷深层探索、「铁甲岩熊」Boss 战、星环公会声望阶梯、「重装破阵骑士」二转闭环、全套本地模板渲染 | `engine.progression.test.ts`；`v0.5-m5` |
| **M6** | 启用 `vite.config.ts` 的 `/api/deepseek` 代理，实现 `src/ai/`（最小上下文、Zod 护栏、4s 超时、3 次熔断、降级模板），接入 4 类关键叙事节点 | `ai.fallback.test.ts`；`v0.6-m6` |

---

## 5. 数据变更强制操作流

凡是修改 `data/` 下任意 JSON 文件，必须依次执行且全部零报错：

```bash
npm run build-index
npm run validate-data
npx vitest run
```

---

## 6. AI 生图专用配置与规范（默认调用）

项目中遇到任何需要生图的地方，默认直接调用以下配置：
- **API URL**：`https://foxbeeai.com`
- **生图专用 Key**：`sk-3d05627581a244adebd895b77e850e6abab567c8bc57d689ce464e36182af69f`
- **模型名称**：`gpt-image-2.6-sunburst`
- **调用规则**：后续凡涉及图片生成的需求，一律默认且直接调用上述配置。
````

### [2] `package.json`

- **作用**：NPM 包配置与构建/测试/索引脚本清单（dev/build/test/validate-data/build-index）。
- **规模**：37 行 / 927 字节

```json
{
  "name": "kalain-rpg",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "validate-data": "tsx scripts/validate-data.ts",
    "build-index": "tsx scripts/build-index.ts",
    "build-manifest": "tsx scripts/build-asset-manifest.ts",
    "gen-assets": "tsx scripts/generate-assets.ts"
  },
  "dependencies": {
    "dexie": "^4.0.11",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "zod": "^3.24.2",
    "zustand": "^5.0.3"
  },
  "devDependencies": {
    "@types/node": "^22.10.0",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "@types/sharp": "^0.31.1",
    "@vitejs/plugin-react": "^4.3.4",
    "fake-indexeddb": "^6.2.8",
    "sharp": "^0.35.5",
    "tsx": "^4.19.2",
    "typescript": "^5.7.3",
    "vite": "^6.2.0",
    "vitest": "^3.0.8"
  }
}
```

### [3] `vite.config.ts`

- **作用**：Vite 6 构建与开发服务器配置，包含 /api/deepseek 同源反向代理与 allowedHosts 配置。
- **规模**：39 行 / 1314 字节

```ts
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const serverDeepseekKey = (env.DEEPSEEK_API_KEY || process.env.DEEPSEEK_API_KEY || '').trim();

  return {
    plugins: [react()],
    server: {
      port: 5173,
      allowedHosts: ['.trycloudflare.com'],
      watch: {
        ignored: ['**/assets_refs/**', '**/output/**'],
      },
      /**
       * 【M6 DeepSeek 跨域安全代理】
       * 前端严格只请求同源 /api/deepseek，严禁浏览器直连 https://api.deepseek.com 触发 CORS。
       * 若服务端 .env 配置了 DEEPSEEK_API_KEY 且请求头未携带客户端 Authorization，代理自动注入密钥。
       */
      proxy: {
        '/api/deepseek': {
          target: 'https://api.deepseek.com',
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/api\/deepseek/, ''),
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => {
              if (!proxyReq.getHeader('authorization') && serverDeepseekKey) {
                proxyReq.setHeader('Authorization', `Bearer ${serverDeepseekKey}`);
              }
            });
          },
        },
      },
    },
  };
});
```

## 二、构建期数据校验与反向索引脚本（scripts/）

### [4] `scripts/schemas.ts`

- **作用**：全量 22 份 data/*.json 的 Zod 强校验 Schema 定义与 Raw/Validated 数据包类型。
- **规模**：790 行 / 25594 字节

```ts
import { z } from 'zod';

export const EcologyDensitySchema = z.object({
  prey: z.number().min(0).max(100),
  predator: z.number().min(0).max(100),
  apex: z.number().min(0).max(100),
  lord: z.number().min(0).max(100),
});

export const RegionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  englishName: z.string().min(1),
  isWilderness: z.boolean(),
  description: z.string().min(1),
  baseLeyDensity: z.number().min(0).max(100),
  climateTags: z.array(z.string().min(1)),
  defaultEcology: EcologyDensitySchema.nullable(),
  monsterNiches: z.object({
    prey: z.array(z.string().min(1)),
    predator: z.array(z.string().min(1)),
    apex: z.array(z.string().min(1)),
    lord: z.array(z.string().min(1)),
  }),
});

export const GatherSourceSchema = z.object({
  materialId: z.string().min(1),
  minQty: z.number().int().min(1),
  maxQty: z.number().int().min(1),
  baseChance: z.number().gt(0).lte(1),
  cycle: z.string().min(1),
});

export const NodeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  regionId: z.string().min(1),
  type: z.enum(['TOWN', 'TRAIL', 'GATHER', 'LAIR']),
  dangerLevel: z.number().int().min(0).max(10),
  leyDensity: z.number().min(0).max(100),
  description: z.string().min(1),
  unlockedBy: z.string().min(1).nullable(),
  facilities: z.array(z.enum(['guild', 'blacksmith', 'market', 'tavern'])),
  encounterPool: z.array(
    z.object({
      monsterId: z.string().min(1),
      weight: z.number().int().positive(),
    }),
  ),
  gatherSources: z.array(GatherSourceSchema),
});

export const EdgeSchema = z.object({
  id: z.string().min(1),
  fromNodeId: z.string().min(1),
  toNodeId: z.string().min(1),
  regionId: z.string().min(1),
  travelHours: z.number().int().positive(),
  supplyCost: z.number().int().min(0),
  defaultStatus: z.enum(['OPEN', 'HAZARD', 'BLOCKED']),
  bidirectional: z.boolean(),
});

export const MonsterIntentSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['ATTACK', 'HEAVY_ATTACK', 'DEBUFF_ATTACK', 'CHARGE', 'HEAL', 'BUFF_ARMOR', 'BURROW']),
  label: z.string().min(1),
  damageMultiplier: z.number().positive().optional(),
  armorGain: z.number().int().positive().optional(),
  healAmount: z.number().int().positive().optional(),
  interruptible: z.boolean().optional(),
  debuff: z.string().min(1).optional(),
  maxUses: z.number().int().positive().optional(),
  cooldownTurns: z.number().int().positive().optional(),
  hpBelowRatio: z.number().gt(0).lte(1).optional(),
  maxArmorStacks: z.number().int().positive().optional(),
  fallbackIntentId: z.string().min(1).optional(),
});

export const MonsterSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  niche: z.enum(['PREY', 'PREDATOR', 'APEX', 'LORD']),
  nicheLabel: z.string().min(1),
  regionId: z.string().min(1),
  habitatNodeIds: z.array(z.string().min(1)).min(1),
  recommendedLevel: z.number().int().min(1).max(20).optional(),
  description: z.string().min(1),
  stats: z.object({
    hp: z.number().int().positive(),
    atk: z.number().int().positive(),
    def: z.number().int().min(0),
    spd: z.number().int().positive(),
  }),
  initialArmorStacks: z.number().int().min(0),
  traits: z.array(z.string().min(1)),
  fleeThresholdHpRatio: z.number().gt(0).lt(1).optional(),
  mechanicSummary: z.string().min(1),
  respawnCooldownDays: z.number().int().min(0),
  expReward: z.number().int().positive(),
  copperReward: z.object({
    min: z.number().int().min(0),
    max: z.number().int().min(0),
  }),
  intentPattern: z.array(MonsterIntentSchema).min(1),
  loot: z.object({
    slotA: z
      .array(
        z.object({
          materialId: z.string().min(1),
          minQty: z.number().int().min(1),
          maxQty: z.number().int().min(1),
        }),
      )
      .min(1),
    slotB: z.object({
      emptyWeight: z.number().int().min(0),
      entries: z.array(
        z.object({
          materialId: z.string().min(1),
          minQty: z.number().int().min(1),
          maxQty: z.number().int().min(1),
          weight: z.number().int().positive(),
        }),
      ),
    }),
    slotC: z.array(
      z.object({
        materialId: z.string().min(1),
        minQty: z.number().int().min(1),
        maxQty: z.number().int().min(1),
        baseChance: z.number().gt(0).lte(1),
        pityThreshold: z.number().int().min(1),
      }),
    ),
  }),
});

export const SkillTagSchema = z.enum([
  'ARMOR_BREAK',
  'CHANT',
  'ENCHANT',
  'COUNTER',
  'CONSTRUCT',
  'DOMAIN',
]);

export const SkillSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  classId: z.string().min(1),
  tags: z.array(SkillTagSchema),
  damageType: z.enum(['PHYSICAL', 'MAGICAL', 'TRUE', 'NONE']),
  etherCost: z.number().int().min(0),
  etherGain: z.number().int().min(0),
  powerMultiplier: z.number().positive().optional(),
  hitCount: z.number().int().positive().optional(),
  armorBreak: z.number().int().positive().optional(),
  brokenTargetBonusRatio: z.number().positive().optional(),
  stanceDamageReduction: z.number().gt(0).lt(1).optional(),
  ignoreDefRatio: z.number().gt(0).lte(1).optional(),
  ignoresPhysicalArmor: z.boolean().optional(),
  guaranteedHitLowArmor: z.boolean().optional(),
  chantTurns: z.number().int().positive().optional(),
  aoe: z.boolean().optional(),
  enchantDurationTurns: z.number().int().positive().optional(),
  optionalReagent: z
    .object({
      materialId: z.string().min(1),
      qty: z.number().int().positive(),
    })
    .optional(),
  enchantEffect: z
    .object({
      basicAttackArmorBreak: z.number().int().positive().optional(),
      applyDotDamage: z.number().int().positive().optional(),
      applyDotTurns: z.number().int().positive().optional(),
      basicAttackEtherRestore: z.number().int().positive().optional(),
    })
    .optional(),
  domainDurationTurns: z.number().int().positive().optional(),
  domainEffect: z
    .object({
      enemyActionFixedDamage: z.number().int().positive().optional(),
      turnStartShieldGain: z.number().int().positive().optional(),
    })
    .optional(),
  constructDurationTurns: z.number().int().positive().optional(),
  constructDamageMultiplier: z.number().positive().optional(),
  constructDeployShield: z.number().int().min(0).optional(),
  consumesShieldAsTrueDamage: z.boolean().optional(),
  selfShieldDefRatio: z.number().positive().optional(),
  selfShieldMin: z.number().int().min(0).optional(),
  onBreakEtherGain: z.number().int().positive().optional(),
  constructSynergyBonusRatio: z.number().positive().optional(),
  constructExtendTurns: z.number().int().positive().optional(),
  executeCritThresholdRatio: z.number().gt(0).lte(1).optional(),
  directDotDamage: z.number().int().positive().optional(),
  directDotTurns: z.number().int().positive().optional(),
  domainDeployArmorBreak: z.number().int().positive().optional(),
  description: z.string().min(1),
});

export const LevelGrowthEntrySchema = z.object({
  level: z.number().int().min(1).max(20),
  expRequired: z.number().int().min(0),
  maxHp: z.number().int().positive(),
  maxEther: z.number().int().positive(),
  atk: z.number().int().positive(),
  matk: z.number().int().positive(),
  def: z.number().int().min(0),
  spd: z.number().int().positive(),
});

export const CharacterClassSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  englishName: z.string().min(1),
  tier: z.union([z.literal(1), z.literal(2)]),
  parentClassId: z.string().min(1).nullable(),
  role: z.string().min(1),
  description: z.string().min(1),
  skillIds: z.array(z.string().min(1)).min(1),
  levelGrowth: z.array(LevelGrowthEntrySchema),
  promotionRequirements: z
    .object({
      minLevel: z.number().int().min(1),
      factionId: z.string().min(1),
      minReputationRank: z.enum(['INITIATE', 'BRONZE', 'SILVER']),
      requiredKills: z.array(
        z.object({
          monsterId: z.string().min(1),
          count: z.number().int().positive(),
        }),
      ),
      requiredMaterials: z.array(
        z.object({
          materialId: z.string().min(1),
          qty: z.number().int().positive(),
        }),
      ),
    })
    .nullable(),
  promotionBonus: z
    .object({
      maxHp: z.number().int().min(0),
      maxEther: z.number().int().min(0),
      atk: z.number().int().min(0),
      matk: z.number().int().min(0),
      def: z.number().int().min(0),
      spd: z.number().int().min(0),
    })
    .nullable(),
  passives: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string().min(1),
      trigger: z.string().min(1),
      armorBreakBonus: z.number().int().positive().optional(),
      etherRegenBonus: z.number().int().positive().optional(),
      shieldedDamageBonusRatio: z.number().positive().optional(),
      shieldedDamageReductionRatio: z.number().gt(0).lt(1).optional(),
      lifestealRatio: z.number().gt(0).lte(1).optional(),
      executeThresholdRatio: z.number().gt(0).lte(1).optional(),
      executeBonusDamageRatio: z.number().positive().optional(),
      flatCritBonus: z.number().gt(0).lte(1).optional(),
      ignoreDefBonusRatio: z.number().gt(0).lte(1).optional(),
      dotBonusDamage: z.number().int().positive().optional(),
      dotEnemyAtkReductionRatio: z.number().gt(0).lt(1).optional(),
      domainDamageBonusRatio: z.number().positive().optional(),
      domainTurnShieldGain: z.number().int().positive().optional(),
      constructTurnShieldGain: z.number().int().positive().optional(),
      constructBonusTurns: z.number().int().positive().optional(),
      chantInterruptImmune: z.boolean().optional(),
      critEtherRestore: z.number().int().positive().optional(),
      chantShieldBonus: z.number().int().positive().optional(),
      magicBurstBonusRatio: z.number().positive().optional(),
      magicBurstArmorBreakBonus: z.number().int().positive().optional(),
      description: z.string().min(1),
    }),
  ),
});

export const CombatRulesSchema = z.object({
  combatMode: z.literal('TURN_BASED_WITH_INTENT_PREVIEW'),
  armorBreak: z.object({
    brokenBonusDamageRatio: z.number().gt(0).lte(1),
    brokenDurationTurns: z.number().int().positive(),
    interruptsEnemyCharge: z.boolean(),
  }),
  chant: z.object({
    interruptChanceOnHeavyHit: z.number().min(0).lte(1),
    priorityOnRelease: z.boolean(),
  }),
  enchant: z.object({
    defaultDurationTurns: z.number().int().positive(),
  }),
  domain: z.object({
    defaultDurationTurns: z.number().int().positive(),
    maxActiveDomains: z.number().int().positive(),
  }),
  defeatPenalty: z.object({
    rescueFactionId: z.string().min(1),
    returnNodeId: z.string().min(1),
    copperLossRatio: z.number().min(0).lte(0.5),
    copperLossRounding: z.enum(['FLOOR', 'ROUND']),
    loseEquipment: z.literal(false),
    loseInventoryMaterials: z.literal(false),
    restoreHpRatio: z.number().gt(0).lte(1),
    restoreEtherRatio: z.number().gt(0).lte(1),
    summary: z.string().min(1),
  }),
});

export const MaterialSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  rarity: z.enum(['COMMON', 'UNCOMMON', 'RARE', 'RELIC']),
  rarityLabel: z.string().min(1),
  cycle: z.string().min(1),
  basePrice: z.number().positive(),
  originRegionId: z.string().min(1),
  tradeGood: z.boolean(),
  enchantReagent: z.boolean(),
  description: z.string().min(1),
});

export const ConsumableSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  rarity: z.enum(['COMMON', 'UNCOMMON', 'RARE']),
  rarityLabel: z.string().min(1),
  basePrice: z.number().positive(),
  sellPrice: z.number().positive(),
  usableInCombat: z.boolean(),
  usableInExploration: z.boolean(),
  effect: z.object({
    type: z.enum(['HEAL_HP', 'RESTORE_ETHER']),
    amount: z.number().int().positive(),
  }),
  description: z.string().min(1),
});

export const StarterEquipmentSchema = z.object({
  itemId: z.string().min(1),
  name: z.string().min(1),
  slot: z.enum(['WEAPON', 'ARMOR', 'ACCESSORY']),
  allowedClasses: z.array(z.string().min(1)).min(1),
  basePrice: z.number().positive(),
  sellPrice: z.number().min(0),
  stats: z.object({
    atk: z.number().int().optional(),
    matk: z.number().int().optional(),
    def: z.number().int().optional(),
    spd: z.number().int().optional(),
    maxHp: z.number().int().optional(),
    etherRegenPerTurn: z.number().int().optional(),
  }),
  affix: z.object({
    id: z.string().min(1),
    description: z.string().min(1),
  }),
});

export const EquipmentOutputSchema = z.object({
  kind: z.literal('EQUIPMENT'),
  itemId: z.string().min(1),
  name: z.string().min(1),
  qty: z.number().int().positive(),
  slot: z.enum(['WEAPON', 'ARMOR', 'ACCESSORY']),
  allowedClasses: z.array(z.string().min(1)).min(1),
  basePrice: z.number().positive(),
  sellPrice: z.number().positive(),
  stats: z.object({
    atk: z.number().int().optional(),
    matk: z.number().int().optional(),
    def: z.number().int().optional(),
    spd: z.number().int().optional(),
    maxHp: z.number().int().optional(),
    etherRegenPerTurn: z.number().int().optional(),
  }),
  affix: z.object({
    id: z.string().min(1),
    description: z.string().min(1),
  }),
});

export const MaterialOutputSchema = z.object({
  kind: z.literal('MATERIAL'),
  materialId: z.string().min(1),
  qty: z.number().int().positive(),
});

export const ConsumableOutputSchema = z.object({
  kind: z.literal('CONSUMABLE'),
  consumableId: z.string().min(1),
  qty: z.number().int().positive(),
});

export const RecipeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: z.enum(['EQUIPMENT', 'SMELTING', 'CONSUMABLE']),
  station: z.enum(['blacksmith']),
  craftFee: z.number().min(0),
  ingredients: z
    .array(
      z.object({
        materialId: z.string().min(1),
        qty: z.number().int().positive(),
      }),
    )
    .min(1),
  output: z.discriminatedUnion('kind', [
    EquipmentOutputSchema,
    MaterialOutputSchema,
    ConsumableOutputSchema,
  ]),
});

export const MarketRulesSchema = z.object({
  shopSellRatio: z.number().gt(0).lt(1),
  priceMultiplierMin: z.number().gt(0).lt(1),
  priceMultiplierMax: z.number().gt(1),
  maxDailyPriceChangeRatio: z.number().gt(0).lte(0.5),
  craftSellToBaseIngredientMaxRatio: z.number().gt(0).lte(1),
  supplyFactor: z.object({
    baselineDensity: z.number().min(0).max(100),
    slope: z.number().positive(),
    minFactor: z.number().gt(0),
    maxFactor: z.number().gt(1),
  }),
  blockadeEventMultiplier: z.number().gt(1),
  tavernRestCopperCost: z.number().int().min(0),
  shopDailyStock: z.object({
    materials: z.array(
      z.object({
        materialId: z.string().min(1),
        dailyLimit: z.number().int().positive(),
      }),
    ),
    consumables: z.array(
      z.object({
        consumableId: z.string().min(1),
        dailyLimit: z.number().int().positive(),
      }),
    ),
  }),
});

export const FactionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  englishName: z.string().min(1),
  tone: z.string().min(1),
  description: z.string().min(1),
  ranks: z
    .array(
      z.object({
        rank: z.enum(['INITIATE', 'BRONZE', 'SILVER']),
        label: z.string().min(1),
        minPoints: z.number().int().min(0),
        title: z.string().min(1).nullable(),
      }),
    )
    .min(1),
  perks: z.record(z.string(), z.number()),
});

export const QuestObjectiveSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('DELIVER_MATERIAL'),
    materialId: z.string().min(1),
    qty: z.number().int().positive(),
  }),
  z.object({
    type: z.literal('KILL_MONSTER'),
    monsterId: z.string().min(1),
    count: z.number().int().positive(),
  }),
]);

export const QuestSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  factionId: z.string().min(1),
  regionId: z.string().min(1),
  category: z.enum(['ECOLOGY_CULL', 'ROAD_CLEARANCE', 'ELITE_HUNT', 'FACTION_SPECIAL', 'LORD_BOUNTY']),
  repeatable: z.boolean(),
  initialStatus: z.enum(['LOCKED', 'AVAILABLE']),
  triggerCondition: z
    .object({
      type: z.literal('EDGE_DISRUPTED'),
      edgeId: z.string().min(1),
    })
    .nullable(),
  description: z.string().min(1),
  objectives: z.array(QuestObjectiveSchema).min(1),
  rewards: z.object({
    copper: z.number().int().min(0),
    exp: z.number().int().min(0),
    reputation: z.number().int().min(0),
  }),
});

export const FallbackTemplatesSchema = z.object({
  tavern_gossip: z.array(z.string().min(1)).min(5),
  tavern_gossip_bountiful: z.array(z.string().min(1)).min(5),
  quest_accept: z.array(z.string().min(1)).min(5),
  quest_complete: z.array(z.string().min(1)).min(5),
  blacksmith_craft: z.array(z.string().min(1)).min(5),
  combat_victory: z.array(z.string().min(1)).min(5),
  combat_defeat_rescue: z.array(z.string().min(1)).min(5),
  ecology_briefing: z.array(z.string().min(1)).min(5),
  npc_greeting: z.array(z.string().min(1)).min(5),
  boss_victory: z.array(z.string().min(1)).min(5),
  class_promotion: z.array(z.string().min(1)).min(5),
});

export const NpcRelationSchema = z.object({
  targetNpcId: z.string().min(1),
  relationLabel: z.string().min(1),
  detail: z.string().min(1),
});

export const NpcBondTierSchema = z.object({
  minAffinity: z.number().int().min(0),
  title: z.string().min(1),
  secretNote: z.string().min(1),
});

export const NpcProfileSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  title: z.string().min(1),
  factionId: z.string().min(1),
  location: z.string().min(1),
  personality: z.string().min(1),
  bio: z.string().min(1),
  relations: z.array(NpcRelationSchema),
  bondTiers: z.array(NpcBondTierSchema).min(1),
});

export const StoryChoiceSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  factionId: z.string().min(1),
  reputationDelta: z.number().int().min(0),
  npcId: z.string().min(1),
  affinityDelta: z.number().int().min(0),
  copperDelta: z.number().int().min(0),
  outcomeText: z.string().min(1),
});

export const StoryChapterSchema = z.object({
  id: z.string().min(1),
  actNumber: z.number().int().min(1),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  summary: z.string().min(1),
  prose: z.string().min(1),
  unlockCondition: z.object({
    minLevel: z.number().int().min(1),
    minDay: z.number().int().min(1),
    defeatedMonsterId: z.string().min(1).nullable(),
    visitedNodeId: z.string().min(1).nullable(),
    requiredCompletedChapterId: z.string().min(1).nullable(),
  }),
  choices: z.array(StoryChoiceSchema).min(1),
});

export const EquipmentRaritySchema = z.enum(['COMMON', 'UNCOMMON', 'RARE', 'LEGENDARY', 'RELIC']);

export const EquipmentAffixStatKeySchema = z.enum([
  'atk',
  'matk',
  'def',
  'maxHp',
  'spd',
  'maxEther',
  'etherRegenPerTurn',
  'critChanceBonus',
  'critDamageBonus',
  'armorBreakBonus',
  'lifestealRatio',
  'damageReductionRatio',
  'shieldPowerRatio',
  'brokenDamageBonus',
]);

export const EquipmentAffixSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  statKey: EquipmentAffixStatKeySchema,
  valueType: z.enum(['FLAT', 'RATIO']),
  allowedSlots: z.array(z.enum(['WEAPON', 'ARMOR', 'ACCESSORY'])).min(1),
  weight: z.number().int().positive(),
  tiers: z.object({
    '1': z.tuple([z.number().positive(), z.number().positive()]),
    '2': z.tuple([z.number().positive(), z.number().positive()]),
    '3': z.tuple([z.number().positive(), z.number().positive()]),
  }),
  descriptionTemplate: z.string().min(1),
});

const RarityTierConfigSchema = z.object({
  label: z.string().min(1),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  statMultiplier: z.number().positive(),
  affixCount: z.number().int().min(0).max(5),
  socketCount: z.number().int().min(0).max(3),
  forgingPotential: z.number().int().min(0),
  greaterAffixChance: z.number().min(0).lte(1),
  salvageDust: z.number().int().min(1),
  shopPriceMultiplier: z.number().positive(),
});

const RarityWeightRecordSchema = z.record(EquipmentRaritySchema, z.number().min(0));

export const RarityRulesSchema = z.object({
  tiers: z.object({
    COMMON: RarityTierConfigSchema,
    UNCOMMON: RarityTierConfigSchema,
    RARE: RarityTierConfigSchema,
    LEGENDARY: RarityTierConfigSchema,
    RELIC: RarityTierConfigSchema,
  }),
  greaterAffixMultiplier: z.number().gt(1),
  craftBaseWeights: RarityWeightRecordSchema,
  dropChanceByNiche: z.object({
    PREY: z.number().min(0).lte(1),
    PREDATOR: z.number().min(0).lte(1),
    APEX: z.number().min(0).lte(1),
    LORD: z.number().min(0).lte(1),
  }),
  dropRarityWeightsByNiche: z.object({
    PREY: RarityWeightRecordSchema,
    PREDATOR: RarityWeightRecordSchema,
    APEX: RarityWeightRecordSchema,
    LORD: RarityWeightRecordSchema,
  }),
  nightDropChanceBonus: z.number().min(0).lte(0.5),
  shopDailyFeaturedCount: z.number().int().min(1).max(6),
  shopMysteryBoxPriceByTier: z.object({
    '1': z.number().int().positive(),
    '2': z.number().int().positive(),
    '3': z.number().int().positive(),
  }),
  shopMysteryBoxDailyLimit: z.number().int().min(1).max(10),
  shopMysteryBoxWeights: RarityWeightRecordSchema,
});

export const WildEventChoiceSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  outcomeText: z.string().min(1),
  copperDelta: z.number().int(),
  hpDelta: z.number().int(),
  etherDelta: z.number().int(),
  factionId: z.string().min(1).nullable(),
  reputationDelta: z.number().int(),
  npcId: z.string().min(1).nullable(),
  affinityDelta: z.number().int(),
  grantMaterialId: z.string().min(1).nullable(),
  grantMaterialQty: z.number().int().min(0),
  grantEquipmentChest: z
    .object({
      regionId: z.string().min(1),
      minRarity: EquipmentRaritySchema,
      maxRarity: EquipmentRaritySchema,
    })
    .optional(),
  triggerCombatMonsterId: z.string().min(1).nullable(),
});

export const WildEventSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  regionId: z.string().min(1),
  description: z.string().min(1),
  choices: z.array(WildEventChoiceSchema).min(1),
});

export const CompanionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  title: z.string().min(1),
  hireCost: z.number().int().positive(),
  durationDays: z.number().int().positive(),
  role: z.string().min(1),
  description: z.string().min(1),
  assistEffect: z.object({
    shieldGain: z.number().int().min(0),
    healHp: z.number().int().min(0),
    restoreEther: z.number().int().min(0),
    bonusDamage: z.number().int().min(0),
    armorBreak: z.number().int().min(0),
  }),
});

export const WorldCodexVolumeSchema = z.object({
  id: z.string().min(1),
  volume: z.string().min(1),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  epigraph: z.string().min(1),
  sections: z
    .array(
      z.object({
        heading: z.string().min(1),
        body: z.string().min(1),
      }),
    )
    .min(1),
});

export type RegionData = z.infer<typeof RegionSchema>;
export type NodeData = z.infer<typeof NodeSchema>;
export type EdgeData = z.infer<typeof EdgeSchema>;
export type MonsterData = z.infer<typeof MonsterSchema>;
export type SkillData = z.infer<typeof SkillSchema>;
export type CharacterClassData = z.infer<typeof CharacterClassSchema>;
export type CombatRulesData = z.infer<typeof CombatRulesSchema>;
export type MaterialData = z.infer<typeof MaterialSchema>;
export type ConsumableData = z.infer<typeof ConsumableSchema>;
export type StarterEquipmentData = z.infer<typeof StarterEquipmentSchema>;
export type EquipmentAffixData = z.infer<typeof EquipmentAffixSchema>;
export type RarityRulesData = z.infer<typeof RarityRulesSchema>;
export type RecipeData = z.infer<typeof RecipeSchema>;
export type MarketRulesData = z.infer<typeof MarketRulesSchema>;
export type FactionData = z.infer<typeof FactionSchema>;
export type QuestData = z.infer<typeof QuestSchema>;
export type FallbackTemplatesData = z.infer<typeof FallbackTemplatesSchema>;
export type NpcProfileData = z.infer<typeof NpcProfileSchema>;
export type StoryChapterData = z.infer<typeof StoryChapterSchema>;
export type WildEventData = z.infer<typeof WildEventSchema>;
export type CompanionData = z.infer<typeof CompanionSchema>;
export type WorldCodexVolumeData = z.infer<typeof WorldCodexVolumeSchema>;

export interface RawDataBundle {
  regions: unknown;
  nodes: unknown;
  edges: unknown;
  monsters: unknown;
  skills: unknown;
  classes: unknown;
  combatRules: unknown;
  materials: unknown;
  consumables: unknown;
  starterEquipment?: unknown;
  equipmentAffixes?: unknown;
  rarityRules?: unknown;
  recipes: unknown;
  marketRules: unknown;
  factions: unknown;
  quests: unknown;
  fallbackTemplates: unknown;
  npcs: unknown;
  storyChapters: unknown;
  wildEvents: unknown;
  companions: unknown;
  worldCodex: unknown;
}

export interface ValidatedDataBundle {
  regions: RegionData[];
  nodes: NodeData[];
  edges: EdgeData[];
  monsters: MonsterData[];
  skills: SkillData[];
  classes: CharacterClassData[];
  combatRules: CombatRulesData;
  materials: MaterialData[];
  consumables: ConsumableData[];
  starterEquipment: StarterEquipmentData[];
  equipmentAffixes?: EquipmentAffixData[];
  rarityRules?: RarityRulesData;
  recipes: RecipeData[];
  marketRules: MarketRulesData;
  factions: FactionData[];
  quests: QuestData[];
  fallbackTemplates: FallbackTemplatesData;
  npcs: NpcProfileData[];
  storyChapters: StoryChapterData[];
  wildEvents: WildEventData[];
  companions: CompanionData[];
  worldCodex: WorldCodexVolumeData[];
}
```

### [5] `scripts/validate-data.ts`

- **作用**：构建期数据真源阻断校验器：执行 Zod 校验、全局 ID 唯一、零死链、零无源/零孤儿材料、常规与极端市价防套利（0.65x vs 2.10x*0.50）、生态闭环连通性及补丁约束检查。
- **规模**：1536 行 / 55732 字节

```ts
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import {
  CharacterClassSchema,
  CombatRulesSchema,
  CompanionSchema,
  ConsumableSchema,
  EdgeSchema,
  EquipmentAffixSchema,
  FactionSchema,
  FallbackTemplatesSchema,
  MarketRulesSchema,
  MaterialSchema,
  MonsterSchema,
  NodeSchema,
  NpcProfileSchema,
  QuestSchema,
  RarityRulesSchema,
  RecipeSchema,
  RegionSchema,
  SkillSchema,
  StarterEquipmentSchema,
  StoryChapterSchema,
  WildEventSchema,
  WorldCodexVolumeSchema,
  type RawDataBundle,
  type ValidatedDataBundle,
} from './schemas.ts';

export interface ValidationIssue {
  category:
    | 'JSON_PARSE'
    | 'SCHEMA'
    | 'DUPLICATE_ID'
    | 'DEAD_LINK'
    | 'NO_SOURCE'
    | 'ORPHAN_MATERIAL'
    | 'ANTI_ARBITRAGE'
    | 'ECOLOGY_LOOP'
    | 'BALANCE_PATCH';
  file: string;
  entityId: string;
  line?: number;
  message: string;
}

export interface ValidationResult {
  ok: boolean;
  issues: ValidationIssue[];
  bundle?: ValidatedDataBundle;
  summary: {
    regions: number;
    nodes: number;
    edges: number;
    monsters: number;
    skills: number;
    classes: number;
    materials: number;
    consumables: number;
    recipes: number;
    factions: number;
    quests: number;
    npcs: number;
    storyChapters: number;
    wildEvents: number;
    companions: number;
    worldCodex: number;
  };
}

export const DATA_FILE_MAP = {
  regions: 'map/regions.json',
  nodes: 'map/nodes.json',
  edges: 'map/edges.json',
  monsters: 'entities/monsters.json',
  skills: 'entities/skills.json',
  classes: 'entities/classes.json',
  combatRules: 'entities/combat_rules.json',
  materials: 'economy/materials.json',
  consumables: 'economy/consumables.json',
  starterEquipment: 'economy/starter_equipment.json',
  equipmentAffixes: 'economy/affixes.json',
  rarityRules: 'economy/rarity_rules.json',
  recipes: 'economy/recipes.json',
  marketRules: 'economy/market_rules.json',
  factions: 'progression/factions.json',
  quests: 'progression/quests.json',
  fallbackTemplates: 'templates/fallback_templates.json',
  npcs: 'narrative/npcs.json',
  storyChapters: 'narrative/story_chapters.json',
  wildEvents: 'narrative/wild_events.json',
  companions: 'entities/companions.json',
  worldCodex: 'narrative/world_codex.json',
} as const;

type DataKey = keyof typeof DATA_FILE_MAP;

function findLineNumber(rawText: string | undefined, needle: string, fallbackNeedle?: string): number | undefined {
  if (!rawText) return undefined;
  const lines = rawText.split(/\r?\n/);
  const quoted = `"${needle}"`;
  const idx = lines.findIndex((line) => line.includes(quoted));
  if (idx >= 0) return idx + 1;
  if (fallbackNeedle) {
    const quotedFallback = `"${fallbackNeedle}"`;
    const fbIdx = lines.findIndex((line) => line.includes(quotedFallback));
    if (fbIdx >= 0) return fbIdx + 1;
  }
  return undefined;
}

export function loadRawDataFromDir(dataDir: string): {
  rawBundle: RawDataBundle;
  rawTexts: Partial<Record<DataKey, string>>;
  parseIssues: ValidationIssue[];
} {
  const rawTexts: Partial<Record<DataKey, string>> = {};
  const parseIssues: ValidationIssue[] = [];
  const rawBundle: Record<string, unknown> = {};

  for (const [key, relPath] of Object.entries(DATA_FILE_MAP) as [DataKey, string][]) {
    const fullPath = path.join(dataDir, relPath);
    if (!fs.existsSync(fullPath)) {
      parseIssues.push({
        category: 'JSON_PARSE',
        file: `data/${relPath}`,
        entityId: key,
        message: `缺少必需的数据真源文件：data/${relPath}`,
      });
      continue;
    }
    const content = fs.readFileSync(fullPath, 'utf-8');
    rawTexts[key] = content;
    try {
      rawBundle[key] = JSON.parse(content);
    } catch (err) {
      parseIssues.push({
        category: 'JSON_PARSE',
        file: `data/${relPath}`,
        entityId: key,
        message: `JSON 语法解析失败：${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  return {
    rawBundle: rawBundle as unknown as RawDataBundle,
    rawTexts,
    parseIssues,
  };
}

function parseWithSchema<T>(
  schema: z.ZodType<T>,
  value: unknown,
  file: string,
  rawText: string | undefined,
  issues: ValidationIssue[],
): T | undefined {
  const res = schema.safeParse(value);
  if (res.success) {
    return res.data;
  }
  for (const issue of res.error.issues) {
    const pathStr = issue.path.length > 0 ? issue.path.join('.') : '<root>';
    let entityId = pathStr;
    if (Array.isArray(value) && typeof issue.path[0] === 'number') {
      const item = value[issue.path[0]] as { id?: unknown } | undefined;
      if (item && typeof item.id === 'string') {
        entityId = item.id;
      }
    }
    issues.push({
      category: 'SCHEMA',
      file,
      entityId,
      line: findLineNumber(rawText, entityId),
      message: `字段 Schema 校验失败（路径 ${pathStr}）：${issue.message}`,
    });
  }
  return undefined;
}

function checkUniqueIds<T extends { id: string }>(
  items: T[],
  file: string,
  rawText: string | undefined,
  issues: ValidationIssue[],
): Map<string, T> {
  const map = new Map<string, T>();
  for (const item of items) {
    if (map.has(item.id)) {
      issues.push({
        category: 'DUPLICATE_ID',
        file,
        entityId: item.id,
        line: findLineNumber(rawText, item.id),
        message: `存在重复的 ID "${item.id}"`,
      });
    } else {
      map.set(item.id, item);
    }
  }
  return map;
}

export function validateDataBundle(
  rawBundle: RawDataBundle,
  rawTexts: Partial<Record<DataKey, string>> = {},
): ValidationResult {
  const issues: ValidationIssue[] = [];

  const regions = parseWithSchema(
    z.array(RegionSchema).min(1),
    rawBundle.regions,
    `data/${DATA_FILE_MAP.regions}`,
    rawTexts.regions,
    issues,
  );
  const nodes = parseWithSchema(
    z.array(NodeSchema).min(1),
    rawBundle.nodes,
    `data/${DATA_FILE_MAP.nodes}`,
    rawTexts.nodes,
    issues,
  );
  const edges = parseWithSchema(
    z.array(EdgeSchema).min(1),
    rawBundle.edges,
    `data/${DATA_FILE_MAP.edges}`,
    rawTexts.edges,
    issues,
  );
  const monsters = parseWithSchema(
    z.array(MonsterSchema).min(1),
    rawBundle.monsters,
    `data/${DATA_FILE_MAP.monsters}`,
    rawTexts.monsters,
    issues,
  );
  const skills = parseWithSchema(
    z.array(SkillSchema).min(1),
    rawBundle.skills,
    `data/${DATA_FILE_MAP.skills}`,
    rawTexts.skills,
    issues,
  );
  const classes = parseWithSchema(
    z.array(CharacterClassSchema).min(1),
    rawBundle.classes,
    `data/${DATA_FILE_MAP.classes}`,
    rawTexts.classes,
    issues,
  );
  const combatRules = parseWithSchema(
    CombatRulesSchema,
    rawBundle.combatRules,
    `data/${DATA_FILE_MAP.combatRules}`,
    rawTexts.combatRules,
    issues,
  );
  const materials = parseWithSchema(
    z.array(MaterialSchema).min(1),
    rawBundle.materials,
    `data/${DATA_FILE_MAP.materials}`,
    rawTexts.materials,
    issues,
  );
  const consumables = parseWithSchema(
    z.array(ConsumableSchema).min(1),
    rawBundle.consumables,
    `data/${DATA_FILE_MAP.consumables}`,
    rawTexts.consumables,
    issues,
  );
  const starterEquipment = parseWithSchema(
    z.array(StarterEquipmentSchema),
    rawBundle.starterEquipment ?? [],
    `data/${DATA_FILE_MAP.starterEquipment}`,
    rawTexts.starterEquipment,
    issues,
  );
  const equipmentAffixes =
    rawBundle.equipmentAffixes !== undefined
      ? parseWithSchema(
          z.array(EquipmentAffixSchema).min(1),
          rawBundle.equipmentAffixes,
          `data/${DATA_FILE_MAP.equipmentAffixes}`,
          rawTexts.equipmentAffixes,
          issues,
        )
      : [];
  const rarityRules =
    rawBundle.rarityRules !== undefined
      ? parseWithSchema(
          RarityRulesSchema,
          rawBundle.rarityRules,
          `data/${DATA_FILE_MAP.rarityRules}`,
          rawTexts.rarityRules,
          issues,
        )
      : undefined;
  const recipes = parseWithSchema(
    z.array(RecipeSchema).min(1),
    rawBundle.recipes,
    `data/${DATA_FILE_MAP.recipes}`,
    rawTexts.recipes,
    issues,
  );
  const marketRules = parseWithSchema(
    MarketRulesSchema,
    rawBundle.marketRules,
    `data/${DATA_FILE_MAP.marketRules}`,
    rawTexts.marketRules,
    issues,
  );
  const factions = parseWithSchema(
    z.array(FactionSchema).min(1),
    rawBundle.factions,
    `data/${DATA_FILE_MAP.factions}`,
    rawTexts.factions,
    issues,
  );
  const quests = parseWithSchema(
    z.array(QuestSchema).min(1),
    rawBundle.quests,
    `data/${DATA_FILE_MAP.quests}`,
    rawTexts.quests,
    issues,
  );
  const fallbackTemplates = parseWithSchema(
    FallbackTemplatesSchema,
    rawBundle.fallbackTemplates,
    `data/${DATA_FILE_MAP.fallbackTemplates}`,
    rawTexts.fallbackTemplates,
    issues,
  );
  const npcs = parseWithSchema(
    z.array(NpcProfileSchema).min(1),
    rawBundle.npcs,
    `data/${DATA_FILE_MAP.npcs}`,
    rawTexts.npcs,
    issues,
  );
  const storyChapters = parseWithSchema(
    z.array(StoryChapterSchema).min(1),
    rawBundle.storyChapters,
    `data/${DATA_FILE_MAP.storyChapters}`,
    rawTexts.storyChapters,
    issues,
  );
  const wildEvents = parseWithSchema(
    z.array(WildEventSchema).min(1),
    rawBundle.wildEvents,
    `data/${DATA_FILE_MAP.wildEvents}`,
    rawTexts.wildEvents,
    issues,
  );
  const companions = parseWithSchema(
    z.array(CompanionSchema).min(1),
    rawBundle.companions,
    `data/${DATA_FILE_MAP.companions}`,
    rawTexts.companions,
    issues,
  );
  const worldCodex = parseWithSchema(
    z.array(WorldCodexVolumeSchema).min(1),
    rawBundle.worldCodex,
    `data/${DATA_FILE_MAP.worldCodex}`,
    rawTexts.worldCodex,
    issues,
  );

  if (
    !regions ||
    !nodes ||
    !edges ||
    !monsters ||
    !skills ||
    !classes ||
    !combatRules ||
    !materials ||
    !consumables ||
    !starterEquipment ||
    !recipes ||
    !marketRules ||
    !factions ||
    !quests ||
    !fallbackTemplates ||
    !npcs ||
    !storyChapters ||
    !wildEvents ||
    !companions ||
    !worldCodex
  ) {
    return {
      ok: false,
      issues,
      summary: {
        regions: regions?.length ?? 0,
        nodes: nodes?.length ?? 0,
        edges: edges?.length ?? 0,
        monsters: monsters?.length ?? 0,
        skills: skills?.length ?? 0,
        classes: classes?.length ?? 0,
        materials: materials?.length ?? 0,
        consumables: consumables?.length ?? 0,
        recipes: recipes?.length ?? 0,
        factions: factions?.length ?? 0,
        quests: quests?.length ?? 0,
        npcs: npcs?.length ?? 0,
        storyChapters: storyChapters?.length ?? 0,
        wildEvents: wildEvents?.length ?? 0,
        companions: companions?.length ?? 0,
        worldCodex: worldCodex?.length ?? 0,
      },
    };
  }

  checkUniqueIds(worldCodex, `data/${DATA_FILE_MAP.worldCodex}`, rawTexts.worldCodex, issues);

  // Unique ID maps
  const regionMap = checkUniqueIds(regions, `data/${DATA_FILE_MAP.regions}`, rawTexts.regions, issues);
  const nodeMap = checkUniqueIds(nodes, `data/${DATA_FILE_MAP.nodes}`, rawTexts.nodes, issues);
  const edgeMap = checkUniqueIds(edges, `data/${DATA_FILE_MAP.edges}`, rawTexts.edges, issues);
  const monsterMap = checkUniqueIds(monsters, `data/${DATA_FILE_MAP.monsters}`, rawTexts.monsters, issues);
  const skillMap = checkUniqueIds(skills, `data/${DATA_FILE_MAP.skills}`, rawTexts.skills, issues);
  const classMap = checkUniqueIds(classes, `data/${DATA_FILE_MAP.classes}`, rawTexts.classes, issues);
  const materialMap = checkUniqueIds(materials, `data/${DATA_FILE_MAP.materials}`, rawTexts.materials, issues);
  const consumableMap = checkUniqueIds(
    consumables,
    `data/${DATA_FILE_MAP.consumables}`,
    rawTexts.consumables,
    issues,
  );
  checkUniqueIds(recipes, `data/${DATA_FILE_MAP.recipes}`, rawTexts.recipes, issues);
  if (equipmentAffixes && equipmentAffixes.length > 0) {
    checkUniqueIds(
      equipmentAffixes,
      `data/${DATA_FILE_MAP.equipmentAffixes}`,
      rawTexts.equipmentAffixes,
      issues,
    );
    for (const aff of equipmentAffixes) {
      for (const tierKey of ['1', '2', '3'] as const) {
        const [minV, maxV] = aff.tiers[tierKey];
        if (minV > maxV) {
          issues.push({
            category: 'SCHEMA',
            file: `data/${DATA_FILE_MAP.equipmentAffixes}`,
            entityId: aff.id,
            line: findLineNumber(rawTexts.equipmentAffixes, aff.id),
            message: `词条「${aff.name}」(${aff.id}) T${tierKey} 区间非法：min (${minV}) > max (${maxV})`,
          });
        }
      }
    }
  }
  const factionMap = checkUniqueIds(factions, `data/${DATA_FILE_MAP.factions}`, rawTexts.factions, issues);
  checkUniqueIds(quests, `data/${DATA_FILE_MAP.quests}`, rawTexts.quests, issues);
  const npcMap = checkUniqueIds(npcs, `data/${DATA_FILE_MAP.npcs}`, rawTexts.npcs, issues);
  const storyMap = checkUniqueIds(
    storyChapters,
    `data/${DATA_FILE_MAP.storyChapters}`,
    rawTexts.storyChapters,
    issues,
  );
  checkUniqueIds(wildEvents, `data/${DATA_FILE_MAP.wildEvents}`, rawTexts.wildEvents, issues);
  checkUniqueIds(companions, `data/${DATA_FILE_MAP.companions}`, rawTexts.companions, issues);

  // Track material sources & usages for Checks #2 and #3
  const materialSources = new Map<string, string[]>();
  const materialUsages = new Map<string, string[]>();
  const consumableSources = new Map<string, string[]>();

  const addSource = (matId: string, label: string) => {
    const list = materialSources.get(matId) ?? [];
    list.push(label);
    materialSources.set(matId, list);
  };
  const addUsage = (matId: string, label: string) => {
    const list = materialUsages.get(matId) ?? [];
    list.push(label);
    materialUsages.set(matId, list);
  };
  const addConsumableSource = (consId: string, label: string) => {
    const list = consumableSources.get(consId) ?? [];
    list.push(label);
    consumableSources.set(consId, list);
  };

  // =========================================================================
  // Check 1: 引用完整性（零死链）
  // =========================================================================

  // 1a. Regions -> Monsters
  for (const region of regions) {
    const nichePairs: Array<[keyof typeof region.monsterNiches, 'PREY' | 'PREDATOR' | 'APEX' | 'LORD']> = [
      ['prey', 'PREY'],
      ['predator', 'PREDATOR'],
      ['apex', 'APEX'],
      ['lord', 'LORD'],
    ];
    for (const [nicheKey, expectedNiche] of nichePairs) {
      for (const monId of region.monsterNiches[nicheKey]) {
        const mon = monsterMap.get(monId);
        if (!mon) {
          issues.push({
            category: 'DEAD_LINK',
            file: `data/${DATA_FILE_MAP.regions}`,
            entityId: region.id,
            line: findLineNumber(rawTexts.regions, monId, region.id),
            message: `区域「${region.name}」(${region.id}) 的生态位 ${nicheKey} 引用了不存在的魔物 ID "${monId}"`,
          });
        } else {
          if (mon.regionId !== region.id) {
            issues.push({
              category: 'ECOLOGY_LOOP',
              file: `data/${DATA_FILE_MAP.regions}`,
              entityId: region.id,
              line: findLineNumber(rawTexts.regions, monId, region.id),
              message: `区域「${region.name}」引用的魔物 "${monId}" 实际归属区域为 "${mon.regionId}"`,
            });
          }
          if (mon.niche !== expectedNiche) {
            issues.push({
              category: 'ECOLOGY_LOOP',
              file: `data/${DATA_FILE_MAP.regions}`,
              entityId: region.id,
              line: findLineNumber(rawTexts.regions, monId, region.id),
              message: `区域「${region.name}」生态位 ${nicheKey} 引用的魔物 "${monId}" 实际生态位为 "${mon.niche}"`,
            });
          }
        }
      }
    }
  }

  // 1b. Nodes -> Regions, Monsters, Gather Materials
  for (const node of nodes) {
    if (!regionMap.has(node.regionId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.nodes}`,
        entityId: node.id,
        line: findLineNumber(rawTexts.nodes, node.regionId, node.id),
        message: `节点「${node.name}」(${node.id}) 引用了不存在的区域 ID "${node.regionId}"`,
      });
    }
    for (const enc of node.encounterPool) {
      if (!monsterMap.has(enc.monsterId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.nodes}`,
          entityId: node.id,
          line: findLineNumber(rawTexts.nodes, enc.monsterId, node.id),
          message: `节点「${node.name}」(${node.id}) 遭遇池引用了不存在的魔物 ID "${enc.monsterId}"`,
        });
      }
    }
    for (const src of node.gatherSources) {
      if (src.minQty > src.maxQty) {
        issues.push({
          category: 'SCHEMA',
          file: `data/${DATA_FILE_MAP.nodes}`,
          entityId: node.id,
          line: findLineNumber(rawTexts.nodes, src.materialId, node.id),
          message: `节点「${node.name}」采集材料 "${src.materialId}" 的 minQty (${src.minQty}) 大于 maxQty (${src.maxQty})`,
        });
      }
      if (!materialMap.has(src.materialId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.nodes}`,
          entityId: node.id,
          line: findLineNumber(rawTexts.nodes, src.materialId, node.id),
          message: `节点「${node.name}」(${node.id}) 采集点引用了不存在的材料 ID "${src.materialId}"`,
        });
      } else {
        addSource(src.materialId, `节点采集:${node.id}`);
      }
    }
  }

  // 1c. Edges -> Nodes & Regions
  for (const edge of edges) {
    if (!nodeMap.has(edge.fromNodeId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.edges}`,
        entityId: edge.id,
        line: findLineNumber(rawTexts.edges, edge.fromNodeId, edge.id),
        message: `道路边 ${edge.id} 的起点 fromNodeId "${edge.fromNodeId}" 不存在`,
      });
    }
    if (!nodeMap.has(edge.toNodeId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.edges}`,
        entityId: edge.id,
        line: findLineNumber(rawTexts.edges, edge.toNodeId, edge.id),
        message: `道路边 ${edge.id} 的终点 toNodeId "${edge.toNodeId}" 不存在`,
      });
    }
    if (edge.fromNodeId === edge.toNodeId) {
      issues.push({
        category: 'SCHEMA',
        file: `data/${DATA_FILE_MAP.edges}`,
        entityId: edge.id,
        line: findLineNumber(rawTexts.edges, edge.id),
        message: `道路边 ${edge.id} 不允许自环连接同一节点 "${edge.fromNodeId}"`,
      });
    }
    if (!regionMap.has(edge.regionId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.edges}`,
        entityId: edge.id,
        line: findLineNumber(rawTexts.edges, edge.regionId, edge.id),
        message: `道路边 ${edge.id} 引用了不存在的区域 ID "${edge.regionId}"`,
      });
    }
  }

  // 1d. Monsters -> Regions, Nodes, Loot Materials
  for (const mon of monsters) {
    if (mon.copperReward.min > mon.copperReward.max) {
      issues.push({
        category: 'SCHEMA',
        file: `data/${DATA_FILE_MAP.monsters}`,
        entityId: mon.id,
        line: findLineNumber(rawTexts.monsters, mon.id),
        message: `魔物「${mon.name}」(${mon.id}) 的铜币奖励 min (${mon.copperReward.min}) 大于 max (${mon.copperReward.max})`,
      });
    }
    if (!regionMap.has(mon.regionId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.monsters}`,
        entityId: mon.id,
        line: findLineNumber(rawTexts.monsters, mon.regionId, mon.id),
        message: `魔物「${mon.name}」(${mon.id}) 引用了不存在的区域 ID "${mon.regionId}"`,
      });
    }
    for (const nodeId of mon.habitatNodeIds) {
      if (!nodeMap.has(nodeId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.monsters}`,
          entityId: mon.id,
          line: findLineNumber(rawTexts.monsters, nodeId, mon.id),
          message: `魔物「${mon.name}」(${mon.id}) 的栖息节点 "${nodeId}" 不存在`,
        });
      }
    }
    for (const drop of mon.loot.slotA) {
      if (drop.minQty > drop.maxQty) {
        issues.push({
          category: 'SCHEMA',
          file: `data/${DATA_FILE_MAP.monsters}`,
          entityId: mon.id,
          line: findLineNumber(rawTexts.monsters, drop.materialId, mon.id),
          message: `魔物「${mon.name}」Slot A 掉落 "${drop.materialId}" 的 minQty 大于 maxQty`,
        });
      }
      if (!materialMap.has(drop.materialId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.monsters}`,
          entityId: mon.id,
          line: findLineNumber(rawTexts.monsters, drop.materialId, mon.id),
          message: `魔物「${mon.name}」(${mon.id}) Slot A 引用了不存在的材料 ID "${drop.materialId}"`,
        });
      } else {
        addSource(drop.materialId, `魔物掉落(Slot A):${mon.id}`);
      }
    }
    for (const drop of mon.loot.slotB.entries) {
      if (drop.minQty > drop.maxQty) {
        issues.push({
          category: 'SCHEMA',
          file: `data/${DATA_FILE_MAP.monsters}`,
          entityId: mon.id,
          line: findLineNumber(rawTexts.monsters, drop.materialId, mon.id),
          message: `魔物「${mon.name}」Slot B 掉落 "${drop.materialId}" 的 minQty 大于 maxQty`,
        });
      }
      if (!materialMap.has(drop.materialId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.monsters}`,
          entityId: mon.id,
          line: findLineNumber(rawTexts.monsters, drop.materialId, mon.id),
          message: `魔物「${mon.name}」(${mon.id}) Slot B 引用了不存在的材料 ID "${drop.materialId}"`,
        });
      } else {
        addSource(drop.materialId, `魔物掉落(Slot B):${mon.id}`);
      }
    }
    for (const drop of mon.loot.slotC) {
      if (drop.minQty > drop.maxQty) {
        issues.push({
          category: 'SCHEMA',
          file: `data/${DATA_FILE_MAP.monsters}`,
          entityId: mon.id,
          line: findLineNumber(rawTexts.monsters, drop.materialId, mon.id),
          message: `魔物「${mon.name}」Slot C 掉落 "${drop.materialId}" 的 minQty 大于 maxQty`,
        });
      }
      if (!materialMap.has(drop.materialId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.monsters}`,
          entityId: mon.id,
          line: findLineNumber(rawTexts.monsters, drop.materialId, mon.id),
          message: `魔物「${mon.name}」(${mon.id}) Slot C 引用了不存在的材料 ID "${drop.materialId}"`,
        });
      } else {
        addSource(drop.materialId, `魔物掉落(Slot C):${mon.id}`);
      }
    }
  }

  // 1e. Skills -> Classes & Optional Reagents + Balance Patch #4 check
  for (const skill of skills) {
    if (!classMap.has(skill.classId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.skills}`,
        entityId: skill.id,
        line: findLineNumber(rawTexts.skills, skill.classId, skill.id),
        message: `技能「${skill.name}」(${skill.id}) 引用了不存在的职业 ID "${skill.classId}"`,
      });
    }
    if (skill.optionalReagent) {
      if (!materialMap.has(skill.optionalReagent.materialId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.skills}`,
          entityId: skill.id,
          line: findLineNumber(rawTexts.skills, skill.optionalReagent.materialId, skill.id),
          message: `技能「${skill.name}」(${skill.id}) 的可选附魔耗材 "${skill.optionalReagent.materialId}" 不存在`,
        });
      } else {
        addUsage(skill.optionalReagent.materialId, `技能附魔耗材:${skill.id}`);
      }
    }
  }

  // Balance Patch #4: Arcanist skill_leyline_converge must break 2 armor stacks
  const leylineConverge = skillMap.get('skill_leyline_converge');
  if (!leylineConverge || (leylineConverge.armorBreak ?? 0) < 2) {
    issues.push({
      category: 'BALANCE_PATCH',
      file: `data/${DATA_FILE_MAP.skills}`,
      entityId: 'skill_leyline_converge',
      line: findLineNumber(rawTexts.skills, 'skill_leyline_converge'),
      message: `平衡补丁校验失败：星素学徒「地脉聚能」(skill_leyline_converge) 破甲层数必须为 2（当前为 ${leylineConverge?.armorBreak ?? '未配置'}）`,
    });
  }

  // 1f. Classes -> ParentClass, Skills, Promotion Requirements + Patch #3 Lv.1~6 growth table check
  for (const cls of classes) {
    if (cls.parentClassId && !classMap.has(cls.parentClassId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.classes}`,
        entityId: cls.id,
        line: findLineNumber(rawTexts.classes, cls.parentClassId, cls.id),
        message: `职业「${cls.name}」(${cls.id}) 引用了不存在的前置职业 "${cls.parentClassId}"`,
      });
    }
    for (const skId of cls.skillIds) {
      if (!skillMap.has(skId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.classes}`,
          entityId: cls.id,
          line: findLineNumber(rawTexts.classes, skId, cls.id),
          message: `职业「${cls.name}」(${cls.id}) 引用了不存在的技能 ID "${skId}"`,
        });
      }
    }
    if (cls.tier === 1) {
      const levels = cls.levelGrowth.map((g) => g.level);
      const expected = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
      const hasAllTen = expected.every((lv) => levels.includes(lv));
      if (!hasAllTen) {
        issues.push({
          category: 'BALANCE_PATCH',
          file: `data/${DATA_FILE_MAP.classes}`,
          entityId: cls.id,
          line: findLineNumber(rawTexts.classes, cls.id),
          message: `基础职业「${cls.name}」(${cls.id}) 缺少完整的 Lv.1 ~ Lv.10 属性成长表`,
        });
      }
    }
    if (cls.promotionRequirements) {
      const req = cls.promotionRequirements;
      if (!factionMap.has(req.factionId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.classes}`,
          entityId: cls.id,
          line: findLineNumber(rawTexts.classes, req.factionId, cls.id),
          message: `二转职业「${cls.name}」(${cls.id}) 引用了不存在的势力 ID "${req.factionId}"`,
        });
      }
      for (const kill of req.requiredKills) {
        if (!monsterMap.has(kill.monsterId)) {
          issues.push({
            category: 'DEAD_LINK',
            file: `data/${DATA_FILE_MAP.classes}`,
            entityId: cls.id,
            line: findLineNumber(rawTexts.classes, kill.monsterId, cls.id),
            message: `二转职业「${cls.name}」(${cls.id}) 转职条件引用了不存在的魔物 ID "${kill.monsterId}"`,
          });
        }
      }
      for (const item of req.requiredMaterials) {
        if (!materialMap.has(item.materialId)) {
          issues.push({
            category: 'DEAD_LINK',
            file: `data/${DATA_FILE_MAP.classes}`,
            entityId: cls.id,
            line: findLineNumber(rawTexts.classes, item.materialId, cls.id),
            message: `二转职业「${cls.name}」(${cls.id}) 转职条件引用了不存在的材料 ID "${item.materialId}"`,
          });
        } else {
          addUsage(item.materialId, `二转考核信物:${cls.id}`);
        }
      }
    }
  }

  // 1g. Combat Rules -> Faction & Return Node
  if (!factionMap.has(combatRules.defeatPenalty.rescueFactionId)) {
    issues.push({
      category: 'DEAD_LINK',
      file: `data/${DATA_FILE_MAP.combatRules}`,
      entityId: 'defeatPenalty.rescueFactionId',
      line: findLineNumber(rawTexts.combatRules, combatRules.defeatPenalty.rescueFactionId),
      message: `战败救援规则引用了不存在的势力 ID "${combatRules.defeatPenalty.rescueFactionId}"`,
    });
  }
  if (!nodeMap.has(combatRules.defeatPenalty.returnNodeId)) {
    issues.push({
      category: 'DEAD_LINK',
      file: `data/${DATA_FILE_MAP.combatRules}`,
      entityId: 'defeatPenalty.returnNodeId',
      line: findLineNumber(rawTexts.combatRules, combatRules.defeatPenalty.returnNodeId),
      message: `战败救援规则引用了不存在的回城节点 ID "${combatRules.defeatPenalty.returnNodeId}"`,
    });
  }

  // 1h. Materials -> Origin Region + Trade/Enchant tags
  for (const mat of materials) {
    if (!regionMap.has(mat.originRegionId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.materials}`,
        entityId: mat.id,
        line: findLineNumber(rawTexts.materials, mat.originRegionId, mat.id),
        message: `材料「${mat.name}」(${mat.id}) 引用了不存在的产地 ID "${mat.originRegionId}"`,
      });
    }
    if (mat.tradeGood) {
      addUsage(mat.id, '特产贸易品');
    }
    if (mat.enchantReagent) {
      addUsage(mat.id, '武器/技能附魔介质');
    }
  }

  // 1i. Market Rules -> Shop Stock
  for (const item of marketRules.shopDailyStock.materials) {
    if (!materialMap.has(item.materialId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.marketRules}`,
        entityId: item.materialId,
        line: findLineNumber(rawTexts.marketRules, item.materialId),
        message: `商行每日库存引用了不存在的材料 ID "${item.materialId}"`,
      });
    } else {
      addSource(item.materialId, '灰棘商行每日限量供应');
    }
  }
  for (const item of marketRules.shopDailyStock.consumables) {
    if (!consumableMap.has(item.consumableId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.marketRules}`,
        entityId: item.consumableId,
        line: findLineNumber(rawTexts.marketRules, item.consumableId),
        message: `商行每日库存引用了不存在的消耗品 ID "${item.consumableId}"`,
      });
    } else {
      addConsumableSource(item.consumableId, '灰棘商行每日供应');
    }
  }

  // 1j. Quests -> Factions, Regions, Edges, Objectives
  for (const quest of quests) {
    if (!factionMap.has(quest.factionId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.quests}`,
        entityId: quest.id,
        line: findLineNumber(rawTexts.quests, quest.factionId, quest.id),
        message: `委托「${quest.name}」(${quest.id}) 引用了不存在的势力 ID "${quest.factionId}"`,
      });
    }
    if (!regionMap.has(quest.regionId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.quests}`,
        entityId: quest.id,
        line: findLineNumber(rawTexts.quests, quest.regionId, quest.id),
        message: `委托「${quest.name}」(${quest.id}) 引用了不存在的区域 ID "${quest.regionId}"`,
      });
    }
    if (quest.triggerCondition && !edgeMap.has(quest.triggerCondition.edgeId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.quests}`,
        entityId: quest.id,
        line: findLineNumber(rawTexts.quests, quest.triggerCondition.edgeId, quest.id),
        message: `委托「${quest.name}」(${quest.id}) 触发条件引用了不存在的道路边 ID "${quest.triggerCondition.edgeId}"`,
      });
    }
    for (const obj of quest.objectives) {
      if (obj.type === 'DELIVER_MATERIAL') {
        if (!materialMap.has(obj.materialId)) {
          issues.push({
            category: 'DEAD_LINK',
            file: `data/${DATA_FILE_MAP.quests}`,
            entityId: quest.id,
            line: findLineNumber(rawTexts.quests, obj.materialId, quest.id),
            message: `委托「${quest.name}」(${quest.id}) 交付目标引用了不存在的材料 ID "${obj.materialId}"`,
          });
        } else {
          addUsage(obj.materialId, `委托交付:${quest.id}`);
        }
      } else if (obj.type === 'KILL_MONSTER') {
        if (!monsterMap.has(obj.monsterId)) {
          issues.push({
            category: 'DEAD_LINK',
            file: `data/${DATA_FILE_MAP.quests}`,
            entityId: quest.id,
            line: findLineNumber(rawTexts.quests, obj.monsterId, quest.id),
            message: `委托「${quest.name}」(${quest.id}) 讨伐目标引用了不存在的魔物 ID "${obj.monsterId}"`,
          });
        }
      }
    }
  }

  // 1k-0. Starter Equipment -> Classes & SellPrice Guard
  const seenEquipIds = new Set<string>();
  for (const eq of starterEquipment) {
    if (seenEquipIds.has(eq.itemId)) {
      issues.push({
        category: 'DUPLICATE_ID',
        file: `data/${DATA_FILE_MAP.starterEquipment}`,
        entityId: eq.itemId,
        line: findLineNumber(rawTexts.starterEquipment, eq.itemId),
        message: `初始装备存在重复的 itemId "${eq.itemId}"`,
      });
    } else {
      seenEquipIds.add(eq.itemId);
    }
    for (const clsId of eq.allowedClasses) {
      if (!classMap.has(clsId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.starterEquipment}`,
          entityId: eq.itemId,
          line: findLineNumber(rawTexts.starterEquipment, clsId, eq.itemId),
          message: `初始装备「${eq.name}」(${eq.itemId}) 引用了不存在的适用职业 ID "${clsId}"`,
        });
      }
    }
    if (eq.sellPrice > eq.basePrice * marketRules.shopSellRatio) {
      issues.push({
        category: 'ANTI_ARBITRAGE',
        file: `data/${DATA_FILE_MAP.starterEquipment}`,
        entityId: eq.itemId,
        line: findLineNumber(rawTexts.starterEquipment, eq.itemId),
        message: `初始装备「${eq.name}」(${eq.itemId}) 回收价 (${eq.sellPrice}) 超过基准价 × 商店收购率`,
      });
    }
  }

  // 1k. Recipes -> Ingredients, Outputs + Check 4: 经济防套利（基准 + 极端市价）
  const {
    shopSellRatio,
    priceMultiplierMin,
    priceMultiplierMax,
    craftSellToBaseIngredientMaxRatio,
  } = marketRules;

  for (const recipe of recipes) {
    let allIngredientsValid = true;
    let ingredientBaseTotal = 0;

    for (const ing of recipe.ingredients) {
      const mat = materialMap.get(ing.materialId);
      if (!mat) {
        allIngredientsValid = false;
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.recipes}`,
          entityId: recipe.id,
          line: findLineNumber(rawTexts.recipes, ing.materialId, recipe.id),
          message: `配方「${recipe.name}」(${recipe.id}) 的原料引用了不存在的材料 ID "${ing.materialId}"`,
        });
      } else {
        ingredientBaseTotal += mat.basePrice * ing.qty;
        addUsage(ing.materialId, `配方原料:${recipe.id}`);
      }
    }

    let outputBasePrice = 0;
    let outputNormalSellPrice = 0;
    let outputValid = true;

    if (recipe.output.kind === 'EQUIPMENT') {
      outputBasePrice = recipe.output.basePrice * recipe.output.qty;
      outputNormalSellPrice = recipe.output.sellPrice * recipe.output.qty;
      for (const clsId of recipe.output.allowedClasses) {
        if (!classMap.has(clsId)) {
          issues.push({
            category: 'DEAD_LINK',
            file: `data/${DATA_FILE_MAP.recipes}`,
            entityId: recipe.id,
            line: findLineNumber(rawTexts.recipes, clsId, recipe.id),
            message: `装备配方「${recipe.name}」(${recipe.id}) 引用了不存在的适用职业 ID "${clsId}"`,
          });
        }
      }
      if (recipe.output.sellPrice > recipe.output.basePrice * shopSellRatio) {
        issues.push({
          category: 'ANTI_ARBITRAGE',
          file: `data/${DATA_FILE_MAP.recipes}`,
          entityId: recipe.id,
          line: findLineNumber(rawTexts.recipes, recipe.id),
          message: `装备「${recipe.output.name}」(${recipe.id}) 回收价 (${recipe.output.sellPrice}) 超过基准价 × 商店收购率 (${(recipe.output.basePrice * shopSellRatio).toFixed(2)})`,
        });
      }
    } else if (recipe.output.kind === 'MATERIAL') {
      const outMat = materialMap.get(recipe.output.materialId);
      if (!outMat) {
        outputValid = false;
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.recipes}`,
          entityId: recipe.id,
          line: findLineNumber(rawTexts.recipes, recipe.output.materialId, recipe.id),
          message: `熔炼/加工配方「${recipe.name}」(${recipe.id}) 产出了不存在的材料 ID "${recipe.output.materialId}"`,
        });
      } else {
        addSource(outMat.id, `配方加工:${recipe.id}`);
        outputBasePrice = outMat.basePrice * recipe.output.qty;
        outputNormalSellPrice = outMat.basePrice * shopSellRatio * recipe.output.qty;
      }
    } else if (recipe.output.kind === 'CONSUMABLE') {
      const outCons = consumableMap.get(recipe.output.consumableId);
      if (!outCons) {
        outputValid = false;
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.recipes}`,
          entityId: recipe.id,
          line: findLineNumber(rawTexts.recipes, recipe.output.consumableId, recipe.id),
          message: `消耗品配方「${recipe.name}」(${recipe.id}) 产出了不存在的消耗品 ID "${recipe.output.consumableId}"`,
        });
      } else {
        addConsumableSource(outCons.id, `配方合成:${recipe.id}`);
        outputBasePrice = outCons.basePrice * recipe.output.qty;
        outputNormalSellPrice = outCons.sellPrice * recipe.output.qty;
      }
    }

    if (allIngredientsValid && outputValid) {
      // Check 4A: 基准价防倒挂 (outputNormalSellPrice <= ingredientBaseTotal * 0.85)
      const maxAllowedBaseSell = ingredientBaseTotal * craftSellToBaseIngredientMaxRatio;
      if (outputNormalSellPrice > maxAllowedBaseSell + 1e-9) {
        issues.push({
          category: 'ANTI_ARBITRAGE',
          file: `data/${DATA_FILE_MAP.recipes}`,
          entityId: recipe.id,
          line: findLineNumber(rawTexts.recipes, recipe.id),
          message: `基准价防倒挂失败：配方「${recipe.name}」(${recipe.id}) 常规卖店价 ${outputNormalSellPrice.toFixed(2)} > 原料基准总价×${craftSellToBaseIngredientMaxRatio} (${maxAllowedBaseSell.toFixed(2)})`,
        });
      }

      // Check 4B: 极端市价防套利 (0.65x 买入原料总成本 + 手工费 > 2.10x * 0.50 最高卖店回收价)
      const lowestBuyTotalCost = ingredientBaseTotal * priceMultiplierMin + recipe.craftFee;
      const highestMarketSellReturn = outputBasePrice * priceMultiplierMax * shopSellRatio;
      if (!(lowestBuyTotalCost > highestMarketSellReturn)) {
        issues.push({
          category: 'ANTI_ARBITRAGE',
          file: `data/${DATA_FILE_MAP.recipes}`,
          entityId: recipe.id,
          line: findLineNumber(rawTexts.recipes, recipe.id),
          message: `极端市价防套利失败：配方「${recipe.name}」(${recipe.id}) 最低市价买入原料(${priceMultiplierMin}x)+手工费 = ${lowestBuyTotalCost.toFixed(2)} 铜，必须严格大于最高市价卖店回收价(${priceMultiplierMax}x×${shopSellRatio}) = ${highestMarketSellReturn.toFixed(2)} 铜，否则存在低买高卖原地刷钱漏洞！`,
        });
      }
    }
  }

  // Check 4C: 神秘装备盲盒防套利（各阶位盲盒定价必须严格大于可抽装备池的最高卖店价）
  if (rarityRules) {
    const T1_IDS = new Set([
      'equip_jackal_fang_talisman',
      'equip_moss_shell_leather',
      'equip_red_iron_longsword',
      'equip_jackal_sinew_shortbow',
      'equip_starmoss_oak_staff',
    ]);
    const inferEqTier = (r: (typeof recipes)[number]): 1 | 2 | 3 => {
      if (r.output.kind !== 'EQUIPMENT') return 1;
      if (T1_IDS.has(r.output.itemId)) return 1;
      if (
        r.ingredients.some((ing) => materialMap.get(ing.materialId)?.originRegionId === 'region_froststar_rift')
      ) {
        return 3;
      }
      return 2;
    };
    const equipRecipes = recipes.filter((r) => r.output.kind === 'EQUIPMENT');
    for (const tier of [1, 2, 3] as const) {
      const boxPrice = rarityRules.shopMysteryBoxPriceByTier[String(tier) as '1' | '2' | '3'];
      const maxSellInPool = equipRecipes
        .filter((r) => inferEqTier(r) <= tier)
        .reduce(
          (max, r) => (r.output.kind === 'EQUIPMENT' ? Math.max(max, r.output.sellPrice) : max),
          0,
        );
      if (boxPrice <= maxSellInPool) {
        issues.push({
          category: 'ANTI_ARBITRAGE',
          file: `data/${DATA_FILE_MAP.rarityRules}`,
          entityId: `shopMysteryBoxPriceByTier.${tier}`,
          line: findLineNumber(rawTexts.rarityRules, 'shopMysteryBoxPriceByTier'),
          message: `T${tier} 盲盒定价 (${boxPrice} 铜) <= 可抽池最高装备卖店价 (${maxSellInPool} 铜)，存在开盒倒卖刷铜币漏洞！`,
        });
      }
    }
  }

  // Check consumables base sell ratio & non-empty source
  for (const cons of consumables) {
    if (cons.sellPrice > cons.basePrice * shopSellRatio) {
      issues.push({
        category: 'ANTI_ARBITRAGE',
        file: `data/${DATA_FILE_MAP.consumables}`,
        entityId: cons.id,
        line: findLineNumber(rawTexts.consumables, cons.id),
        message: `消耗品「${cons.name}」(${cons.id}) 卖店回收价 (${cons.sellPrice}) 超过基准价×收购率 (${(cons.basePrice * shopSellRatio).toFixed(2)})`,
      });
    }
    if ((consumableSources.get(cons.id) ?? []).length === 0) {
      issues.push({
        category: 'NO_SOURCE',
        file: `data/${DATA_FILE_MAP.consumables}`,
        entityId: cons.id,
        line: findLineNumber(rawTexts.consumables, cons.id),
        message: `消耗品「${cons.name}」(${cons.id}) 没有任何合法获取来源（既未上架商行也无合成配方）`,
      });
    }
    if (!cons.usableInCombat && !cons.usableInExploration) {
      issues.push({
        category: 'ORPHAN_MATERIAL',
        file: `data/${DATA_FILE_MAP.consumables}`,
        entityId: cons.id,
        line: findLineNumber(rawTexts.consumables, cons.id),
        message: `消耗品「${cons.name}」(${cons.id}) 既不能在战斗使用也不能在探索使用`,
      });
    }
  }

  // =========================================================================
  // Check 2 & 3: 产出完整性（零无源材料）与 消耗完整性（零孤儿材料）
  // =========================================================================
  for (const mat of materials) {
    if ((materialSources.get(mat.id) ?? []).length === 0) {
      issues.push({
        category: 'NO_SOURCE',
        file: `data/${DATA_FILE_MAP.materials}`,
        entityId: mat.id,
        line: findLineNumber(rawTexts.materials, mat.id),
        message: `无源材料：材料「${mat.name}」(${mat.id}) 没有任何合法产出渠道（怪物掉落、采集点、商店库存或配方加工）`,
      });
    }
    if ((materialUsages.get(mat.id) ?? []).length === 0) {
      issues.push({
        category: 'ORPHAN_MATERIAL',
        file: `data/${DATA_FILE_MAP.materials}`,
        entityId: mat.id,
        line: findLineNumber(rawTexts.materials, mat.id),
        message: `孤儿材料：材料「${mat.name}」(${mat.id}) 没有任何合法用途（装备/熔炼/消耗品配方、附魔介质、委托交付、二转信物或特产贸易）`,
      });
    }
  }

  // =========================================================================
  // Check 5: 生态闭环与地图连通性校验
  // =========================================================================
  for (const region of regions) {
    if (!region.isWilderness) continue;

    if (!region.defaultEcology) {
      issues.push({
        category: 'ECOLOGY_LOOP',
        file: `data/${DATA_FILE_MAP.regions}`,
        entityId: region.id,
        line: findLineNumber(rawTexts.regions, region.id),
        message: `野外区域「${region.name}」(${region.id}) 缺少 defaultEcology 初始生态密度配置`,
      });
    }
    if (region.monsterNiches.prey.length === 0) {
      issues.push({
        category: 'ECOLOGY_LOOP',
        file: `data/${DATA_FILE_MAP.regions}`,
        entityId: region.id,
        line: findLineNumber(rawTexts.regions, region.id),
        message: `野外区域「${region.name}」(${region.id}) 至少需要配置 1 种底层怪 (prey)，避免生态演进公式空转`,
      });
    }
    if (region.monsterNiches.predator.length === 0) {
      issues.push({
        category: 'ECOLOGY_LOOP',
        file: `data/${DATA_FILE_MAP.regions}`,
        entityId: region.id,
        line: findLineNumber(rawTexts.regions, region.id),
        message: `野外区域「${region.name}」(${region.id}) 至少需要配置 1 种中层掠食者 (predator)，避免生态链断裂`,
      });
    }
  }

  // Graph reachability from town_greythorn
  if (nodeMap.has('town_greythorn')) {
    const adjacency = new Map<string, string[]>();
    for (const edge of edges) {
      if (!nodeMap.has(edge.fromNodeId) || !nodeMap.has(edge.toNodeId)) continue;
      const fromList = adjacency.get(edge.fromNodeId) ?? [];
      fromList.push(edge.toNodeId);
      adjacency.set(edge.fromNodeId, fromList);
      if (edge.bidirectional) {
        const toList = adjacency.get(edge.toNodeId) ?? [];
        toList.push(edge.fromNodeId);
        adjacency.set(edge.toNodeId, toList);
      }
    }
    const visited = new Set<string>(['town_greythorn']);
    const queue = ['town_greythorn'];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const next of adjacency.get(curr) ?? []) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    for (const node of nodes) {
      if (!visited.has(node.id)) {
        issues.push({
          category: 'ECOLOGY_LOOP',
          file: `data/${DATA_FILE_MAP.nodes}`,
          entityId: node.id,
          line: findLineNumber(rawTexts.nodes, node.id),
          message: `孤岛节点：节点「${node.name}」(${node.id}) 无法从灰棘堡 (town_greythorn) 沿道路到达`,
        });
      }
    }
  }

  // 1l. NPCs & Story Chapters -> Factions, NPCs, Monsters, Nodes, Chapters
  for (const npc of npcs) {
    if (!factionMap.has(npc.factionId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.npcs}`,
        entityId: npc.id,
        line: findLineNumber(rawTexts.npcs, npc.factionId, npc.id),
        message: `NPC「${npc.name}」(${npc.id}) 引用了不存在的势力 ID "${npc.factionId}"`,
      });
    }
    for (const rel of npc.relations) {
      if (!npcMap.has(rel.targetNpcId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.npcs}`,
          entityId: npc.id,
          line: findLineNumber(rawTexts.npcs, rel.targetNpcId, npc.id),
          message: `NPC「${npc.name}」关系网引用了不存在的目标 NPC "${rel.targetNpcId}"`,
        });
      }
    }
  }

  for (const ch of storyChapters) {
    const cond = ch.unlockCondition;
    if (cond.defeatedMonsterId && !monsterMap.has(cond.defeatedMonsterId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.storyChapters}`,
        entityId: ch.id,
        line: findLineNumber(rawTexts.storyChapters, cond.defeatedMonsterId, ch.id),
        message: `主线章节「${ch.title}」解锁条件引用了不存在的魔物 "${cond.defeatedMonsterId}"`,
      });
    }
    if (cond.visitedNodeId && !nodeMap.has(cond.visitedNodeId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.storyChapters}`,
        entityId: ch.id,
        line: findLineNumber(rawTexts.storyChapters, cond.visitedNodeId, ch.id),
        message: `主线章节「${ch.title}」解锁条件引用了不存在的节点 "${cond.visitedNodeId}"`,
      });
    }
    if (cond.requiredCompletedChapterId && !storyMap.has(cond.requiredCompletedChapterId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.storyChapters}`,
        entityId: ch.id,
        line: findLineNumber(rawTexts.storyChapters, cond.requiredCompletedChapterId, ch.id),
        message: `主线章节「${ch.title}」前置章节 "${cond.requiredCompletedChapterId}" 不存在`,
      });
    }
    for (const choice of ch.choices) {
      if (!factionMap.has(choice.factionId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.storyChapters}`,
          entityId: ch.id,
          line: findLineNumber(rawTexts.storyChapters, choice.factionId, choice.id),
          message: `主线选项「${choice.label}」引用了不存在的势力 "${choice.factionId}"`,
        });
      }
      if (!npcMap.has(choice.npcId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.storyChapters}`,
          entityId: ch.id,
          line: findLineNumber(rawTexts.storyChapters, choice.npcId, choice.id),
          message: `主线选项「${choice.label}」引用了不存在的 NPC "${choice.npcId}"`,
        });
      }
    }
  }

  for (const we of wildEvents) {
    if (we.regionId !== 'ANY' && !regionMap.has(we.regionId)) {
      issues.push({
        category: 'DEAD_LINK',
        file: `data/${DATA_FILE_MAP.wildEvents}`,
        entityId: we.id,
        line: findLineNumber(rawTexts.wildEvents, we.regionId, we.id),
        message: `野外奇遇「${we.title}」引用了不存在的区域 "${we.regionId}"`,
      });
    }
    for (const c of we.choices) {
      if (c.factionId && !factionMap.has(c.factionId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.wildEvents}`,
          entityId: we.id,
          line: findLineNumber(rawTexts.wildEvents, c.factionId, c.id),
          message: `奇遇选项「${c.label}」引用了不存在的势力 "${c.factionId}"`,
        });
      }
      if (c.npcId && !npcMap.has(c.npcId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.wildEvents}`,
          entityId: we.id,
          line: findLineNumber(rawTexts.wildEvents, c.npcId, c.id),
          message: `奇遇选项「${c.label}」引用了不存在的 NPC "${c.npcId}"`,
        });
      }
      if (c.grantMaterialId && !materialMap.has(c.grantMaterialId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.wildEvents}`,
          entityId: we.id,
          line: findLineNumber(rawTexts.wildEvents, c.grantMaterialId, c.id),
          message: `奇遇选项「${c.label}」引用了不存在的材料 "${c.grantMaterialId}"`,
        });
      }
      if (c.grantEquipmentChest && !regionMap.has(c.grantEquipmentChest.regionId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.wildEvents}`,
          entityId: we.id,
          line: findLineNumber(rawTexts.wildEvents, c.grantEquipmentChest.regionId, c.id),
          message: `奇遇选项「${c.label}」宝箱引用了不存在的区域 "${c.grantEquipmentChest.regionId}"`,
        });
      }
      if (c.triggerCombatMonsterId && !monsterMap.has(c.triggerCombatMonsterId)) {
        issues.push({
          category: 'DEAD_LINK',
          file: `data/${DATA_FILE_MAP.wildEvents}`,
          entityId: we.id,
          line: findLineNumber(rawTexts.wildEvents, c.triggerCombatMonsterId, c.id),
          message: `奇遇选项「${c.label}」引用了不存在的魔物 "${c.triggerCombatMonsterId}"`,
        });
      }
    }
  }

  const bundle: ValidatedDataBundle = {
    regions,
    nodes,
    edges,
    monsters,
    skills,
    classes,
    combatRules,
    materials,
    consumables,
    starterEquipment,
    equipmentAffixes,
    rarityRules,
    recipes,
    marketRules,
    factions,
    quests,
    fallbackTemplates,
    npcs,
    storyChapters,
    wildEvents,
    companions,
    worldCodex,
  };

  return {
    ok: issues.length === 0,
    issues,
    bundle,
    summary: {
      regions: regions.length,
      nodes: nodes.length,
      edges: edges.length,
      monsters: monsters.length,
      skills: skills.length,
      classes: classes.length,
      materials: materials.length,
      consumables: consumables.length,
      recipes: recipes.length,
      factions: factions.length,
      quests: quests.length,
      npcs: npcs.length,
      storyChapters: storyChapters.length,
      wildEvents: wildEvents.length,
      companions: companions.length,
      worldCodex: worldCodex.length,
    },
  };
}

export function validateDataDirectory(dataDir: string): ValidationResult {
  const { rawBundle, rawTexts, parseIssues } = loadRawDataFromDir(dataDir);
  if (parseIssues.length > 0) {
    return {
      ok: false,
      issues: parseIssues,
      summary: {
        regions: 0,
        nodes: 0,
        edges: 0,
        monsters: 0,
        skills: 0,
        classes: 0,
        materials: 0,
        consumables: 0,
        recipes: 0,
        factions: 0,
        quests: 0,
        npcs: 0,
        storyChapters: 0,
        wildEvents: 0,
        companions: 0,
        worldCodex: 0,
      },
    };
  }
  return validateDataBundle(rawBundle, rawTexts);
}

export function formatValidationReport(result: ValidationResult): string {
  const lines: string[] = [];
  if (result.ok) {
    const s = result.summary;
    lines.push('✅ [Kalain Data Validator] 全部数据真源校验通过！（零报错）');
    lines.push(
      `   统计：${s.regions} 个区域 | ${s.nodes} 个节点 | ${s.edges} 条道路 | ${s.monsters} 种魔物 | ${s.materials} 种材料 | ${s.consumables} 种消耗品 | ${s.recipes} 条配方 | ${s.classes} 个职业 | ${s.skills} 个技能 | ${s.factions} 个势力 | ${s.quests} 条委托 | ${s.npcs} 名NPC | ${s.storyChapters} 幕主线 | ${s.worldCodex} 卷典籍 | ${s.wildEvents} 个奇遇 | ${s.companions} 位酒馆同伴`,
    );
    lines.push('   已通过检查：Zod Schema 强校验 / 零死链 / 零无源材料 / 零孤儿材料 / 基准+极端市价(0.65x vs 2.10x*0.50)防套利 / 生态闭环与连通性 / 补丁专项约束');
  } else {
    lines.push(`❌ [Kalain Data Validator] 发现 ${result.issues.length} 项数据真源错误：`);
    for (const [idx, issue] of result.issues.entries()) {
      const loc = issue.line ? `${issue.file}:${issue.line}` : issue.file;
      lines.push(`  ${idx + 1}. [${issue.category}] ${loc} (ID: ${issue.entityId})`);
      lines.push(`     原因：${issue.message}`);
    }
  }
  return lines.join('\n');
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const dataDir = path.join(projectRoot, 'data');
  const result = validateDataDirectory(dataDir);
  const report = formatValidationReport(result);
  const GREEN = '\x1b[32m';
  const RED = '\x1b[31m';
  const RESET = '\x1b[0m';
  if (result.ok) {
    console.log(`${GREEN}${report}${RESET}`);
    process.exit(0);
  } else {
    console.error(`${RED}${report}${RESET}`);
    process.exit(1);
  }
}
```

### [6] `scripts/build-index.ts`

- **作用**：自动扫描 data/ 生成 data/generated/reverse_index.json（19 材料与 2 消耗品的怪物/采集/商店/配方来源与用途反向索引）。
- **规模**：403 行 / 12588 字节

```ts
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ValidatedDataBundle } from './schemas.ts';
import { formatValidationReport, validateDataDirectory } from './validate-data.ts';

export interface MaterialReverseIndexEntry {
  id: string;
  name: string;
  rarity: string;
  rarityLabel: string;
  cycle: string;
  basePrice: number;
  originRegionId: string;
  originRegionName: string;
  sources: {
    monsters: Array<{
      monsterId: string;
      monsterName: string;
      niche: string;
      regionId: string;
      regionName: string;
      habitatNodeIds: string[];
      slot: 'A' | 'B' | 'C';
      minQty: number;
      maxQty: number;
      dropRateDetail: string;
      respawnCooldownDays: number;
    }>;
    gatherNodes: Array<{
      nodeId: string;
      nodeName: string;
      regionId: string;
      regionName: string;
      minQty: number;
      maxQty: number;
      baseChance: number;
      cycle: string;
    }>;
    shop: {
      available: boolean;
      dailyLimit: number | null;
    };
    recipes: Array<{
      recipeId: string;
      recipeName: string;
      outputQty: number;
      craftFee: number;
    }>;
  };
  usages: {
    recipes: Array<{
      recipeId: string;
      recipeName: string;
      category: string;
      outputName: string;
      qtyRequired: number;
    }>;
    quests: Array<{
      questId: string;
      questName: string;
      factionId: string;
      qtyRequired: number;
    }>;
    promotions: Array<{
      classId: string;
      className: string;
      qtyRequired: number;
    }>;
    skills: Array<{
      skillId: string;
      skillName: string;
      classId: string;
      qtyRequired: number;
    }>;
    tags: string[];
  };
}

export interface ConsumableReverseIndexEntry {
  id: string;
  name: string;
  rarityLabel: string;
  basePrice: number;
  sellPrice: number;
  effect: {
    type: string;
    amount: number;
  };
  sources: {
    shop: {
      available: boolean;
      dailyLimit: number | null;
    };
    recipes: Array<{
      recipeId: string;
      recipeName: string;
      craftFee: number;
      ingredients: Array<{ materialId: string; materialName: string; qty: number }>;
    }>;
  };
}

export interface ReverseIndexDocument {
  schemaVersion: number;
  generatedBy: string;
  warning: string;
  counts: {
    materials: number;
    consumables: number;
    recipes: number;
    monsters: number;
  };
  materials: Record<string, MaterialReverseIndexEntry>;
  consumables: Record<string, ConsumableReverseIndexEntry>;
}

export function buildReverseIndex(bundle: ValidatedDataBundle): ReverseIndexDocument {
  const regionMap = new Map(bundle.regions.map((r) => [r.id, r]));
  const materialMap = new Map(bundle.materials.map((m) => [m.id, m]));
  const consumableMap = new Map(bundle.consumables.map((c) => [c.id, c]));

  const materialsIndex: Record<string, MaterialReverseIndexEntry> = {};

  for (const mat of bundle.materials) {
    const originRegion = regionMap.get(mat.originRegionId);
    const shopEntry = bundle.marketRules.shopDailyStock.materials.find(
      (item) => item.materialId === mat.id,
    );

    const monsterSources: MaterialReverseIndexEntry['sources']['monsters'] = [];
    for (const mon of bundle.monsters) {
      const monRegionName = regionMap.get(mon.regionId)?.name ?? mon.regionId;
      for (const drop of mon.loot.slotA) {
        if (drop.materialId === mat.id) {
          monsterSources.push({
            monsterId: mon.id,
            monsterName: mon.name,
            niche: mon.nicheLabel,
            regionId: mon.regionId,
            regionName: monRegionName,
            habitatNodeIds: mon.habitatNodeIds,
            slot: 'A',
            minQty: drop.minQty,
            maxQty: drop.maxQty,
            dropRateDetail: '100% 必掉（Slot A）',
            respawnCooldownDays: mon.respawnCooldownDays,
          });
        }
      }
      const totalBWeight =
        mon.loot.slotB.emptyWeight +
        mon.loot.slotB.entries.reduce((acc, entry) => acc + entry.weight, 0);
      for (const drop of mon.loot.slotB.entries) {
        if (drop.materialId === mat.id) {
          const pct = totalBWeight > 0 ? Math.round((drop.weight / totalBWeight) * 100) : 0;
          monsterSources.push({
            monsterId: mon.id,
            monsterName: mon.name,
            niche: mon.nicheLabel,
            regionId: mon.regionId,
            regionName: monRegionName,
            habitatNodeIds: mon.habitatNodeIds,
            slot: 'B',
            minQty: drop.minQty,
            maxQty: drop.maxQty,
            dropRateDetail: `权重池约 ${pct}%（破防击杀移除空槽）`,
            respawnCooldownDays: mon.respawnCooldownDays,
          });
        }
      }
      for (const drop of mon.loot.slotC) {
        if (drop.materialId === mat.id) {
          monsterSources.push({
            monsterId: mon.id,
            monsterName: mon.name,
            niche: mon.nicheLabel,
            regionId: mon.regionId,
            regionName: monRegionName,
            habitatNodeIds: mon.habitatNodeIds,
            slot: 'C',
            minQty: drop.minQty,
            maxQty: drop.maxQty,
            dropRateDetail: `独立 ${Math.round(drop.baseChance * 100)}%（保底 ${drop.pityThreshold} 次必出）`,
            respawnCooldownDays: mon.respawnCooldownDays,
          });
        }
      }
    }

    const gatherSources: MaterialReverseIndexEntry['sources']['gatherNodes'] = [];
    for (const node of bundle.nodes) {
      const nodeRegionName = regionMap.get(node.regionId)?.name ?? node.regionId;
      for (const g of node.gatherSources) {
        if (g.materialId === mat.id) {
          gatherSources.push({
            nodeId: node.id,
            nodeName: node.name,
            regionId: node.regionId,
            regionName: nodeRegionName,
            minQty: g.minQty,
            maxQty: g.maxQty,
            baseChance: g.baseChance,
            cycle: g.cycle,
          });
        }
      }
    }

    const recipeSources: MaterialReverseIndexEntry['sources']['recipes'] = [];
    const recipeUsages: MaterialReverseIndexEntry['usages']['recipes'] = [];

    for (const recipe of bundle.recipes) {
      if (recipe.output.kind === 'MATERIAL' && recipe.output.materialId === mat.id) {
        recipeSources.push({
          recipeId: recipe.id,
          recipeName: recipe.name,
          outputQty: recipe.output.qty,
          craftFee: recipe.craftFee,
        });
      }
      for (const ing of recipe.ingredients) {
        if (ing.materialId === mat.id) {
          let outputName = recipe.name;
          if (recipe.output.kind === 'EQUIPMENT') {
            outputName = recipe.output.name;
          } else if (recipe.output.kind === 'MATERIAL') {
            outputName = materialMap.get(recipe.output.materialId)?.name ?? recipe.output.materialId;
          } else if (recipe.output.kind === 'CONSUMABLE') {
            outputName =
              consumableMap.get(recipe.output.consumableId)?.name ?? recipe.output.consumableId;
          }
          recipeUsages.push({
            recipeId: recipe.id,
            recipeName: recipe.name,
            category: recipe.category,
            outputName,
            qtyRequired: ing.qty,
          });
        }
      }
    }

    const questUsages: MaterialReverseIndexEntry['usages']['quests'] = [];
    for (const quest of bundle.quests) {
      for (const obj of quest.objectives) {
        if (obj.type === 'DELIVER_MATERIAL' && obj.materialId === mat.id) {
          questUsages.push({
            questId: quest.id,
            questName: quest.name,
            factionId: quest.factionId,
            qtyRequired: obj.qty,
          });
        }
      }
    }

    const promotionUsages: MaterialReverseIndexEntry['usages']['promotions'] = [];
    for (const cls of bundle.classes) {
      if (!cls.promotionRequirements) continue;
      for (const reqMat of cls.promotionRequirements.requiredMaterials) {
        if (reqMat.materialId === mat.id) {
          promotionUsages.push({
            classId: cls.id,
            className: cls.name,
            qtyRequired: reqMat.qty,
          });
        }
      }
    }

    const skillUsages: MaterialReverseIndexEntry['usages']['skills'] = [];
    for (const skill of bundle.skills) {
      if (skill.optionalReagent && skill.optionalReagent.materialId === mat.id) {
        skillUsages.push({
          skillId: skill.id,
          skillName: skill.name,
          classId: skill.classId,
          qtyRequired: skill.optionalReagent.qty,
        });
      }
    }

    const tags: string[] = [];
    if (mat.tradeGood) tags.push('商行刚需特产贸易品');
    if (mat.enchantReagent) tags.push('武器/技能附魔介质');

    materialsIndex[mat.id] = {
      id: mat.id,
      name: mat.name,
      rarity: mat.rarity,
      rarityLabel: mat.rarityLabel,
      cycle: mat.cycle,
      basePrice: mat.basePrice,
      originRegionId: mat.originRegionId,
      originRegionName: originRegion?.name ?? mat.originRegionId,
      sources: {
        monsters: monsterSources,
        gatherNodes: gatherSources,
        shop: {
          available: Boolean(shopEntry),
          dailyLimit: shopEntry?.dailyLimit ?? null,
        },
        recipes: recipeSources,
      },
      usages: {
        recipes: recipeUsages,
        quests: questUsages,
        promotions: promotionUsages,
        skills: skillUsages,
        tags,
      },
    };
  }

  const consumablesIndex: Record<string, ConsumableReverseIndexEntry> = {};
  for (const cons of bundle.consumables) {
    const shopEntry = bundle.marketRules.shopDailyStock.consumables.find(
      (item) => item.consumableId === cons.id,
    );
    const craftRecipes = bundle.recipes
      .filter((r) => r.output.kind === 'CONSUMABLE' && r.output.consumableId === cons.id)
      .map((r) => ({
        recipeId: r.id,
        recipeName: r.name,
        craftFee: r.craftFee,
        ingredients: r.ingredients.map((ing) => ({
          materialId: ing.materialId,
          materialName: materialMap.get(ing.materialId)?.name ?? ing.materialId,
          qty: ing.qty,
        })),
      }));

    consumablesIndex[cons.id] = {
      id: cons.id,
      name: cons.name,
      rarityLabel: cons.rarityLabel,
      basePrice: cons.basePrice,
      sellPrice: cons.sellPrice,
      effect: cons.effect,
      sources: {
        shop: {
          available: Boolean(shopEntry),
          dailyLimit: shopEntry?.dailyLimit ?? null,
        },
        recipes: craftRecipes,
      },
    };
  }

  return {
    schemaVersion: 1,
    generatedBy: 'scripts/build-index.ts',
    warning: '自动生成文件，请勿手动修改；请运行 npm run build-index 重新生成。',
    counts: {
      materials: bundle.materials.length,
      consumables: bundle.consumables.length,
      recipes: bundle.recipes.length,
      monsters: bundle.monsters.length,
    },
    materials: materialsIndex,
    consumables: consumablesIndex,
  };
}

export function writeReverseIndex(dataDir: string): {
  outputPath: string;
  index: ReverseIndexDocument;
} {
  const result = validateDataDirectory(dataDir);
  if (!result.ok || !result.bundle) {
    throw new Error(`生成反向索引前数据校验未通过：\n${formatValidationReport(result)}`);
  }
  const index = buildReverseIndex(result.bundle);
  const generatedDir = path.join(dataDir, 'generated');
  fs.mkdirSync(generatedDir, { recursive: true });
  const outputPath = path.join(generatedDir, 'reverse_index.json');
  fs.writeFileSync(outputPath, `${JSON.stringify(index, null, 2)}\n`, 'utf-8');
  return { outputPath, index };
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const dataDir = path.join(projectRoot, 'data');
  const GREEN = '\x1b[32m';
  const RED = '\x1b[31m';
  const RESET = '\x1b[0m';
  try {
    const { outputPath, index } = writeReverseIndex(dataDir);
    console.log(
      `${GREEN}✅ [Kalain Index Builder] 已生成反向索引：${path.relative(projectRoot, outputPath)}（索引 ${index.counts.materials} 种材料、${index.counts.consumables} 种消耗品）${RESET}`,
    );
    process.exit(0);
  } catch (err) {
    console.error(`${RED}${err instanceof Error ? err.message : String(err)}${RESET}`);
    process.exit(1);
  }
}
```

## 三、确定性规则引擎核心与通用基础设施（src/engine/）

### [7] `src/engine/index.ts`

- **作用**：规则引擎统一导出桶文件（Barrel Export）。
- **规模**：17 行 / 535 字节

```ts
export * from './types.ts';
export * from './rng.ts';
export * from './data.ts';
export * from './logs.ts';
export * from './narrative/index.ts';
export * from './combat/index.ts';
export * from './loot/index.ts';
export * from './progression/index.ts';
export * from './ecology/index.ts';
export * from './economy/index.ts';
export * from './quest/index.ts';
export * from './crafting/index.ts';
export * from './codex/index.ts';
export * from './equipment/index.ts';
export * from './worldTick.ts';
export * from './world/index.ts';
```

### [8] `src/engine/types.ts`

- **作用**：全项目引擎层只读数据模型、GameState (v5)、PlayerState、EquipmentInstance、FactEventType、EngineActionOutcome 等核心 TypeScript 类型定义。
- **规模**：1058 行 / 30058 字节

```ts
import type { CombatState } from './combat/types.ts';
import type { EcologyBriefingItem, RegionEcologyState } from './ecology/types.ts';
import type { MarketState } from './economy/types.ts';
import type { LootResult } from './loot/types.ts';
import type { PityTracker, RngState } from './rng.ts';

export type SkillTag =
  | 'ARMOR_BREAK'
  | 'CHANT'
  | 'ENCHANT'
  | 'COUNTER'
  | 'CONSTRUCT'
  | 'DOMAIN';

export type DamageType = 'PHYSICAL' | 'MAGICAL' | 'TRUE' | 'NONE';

export type MonsterNiche = 'PREY' | 'PREDATOR' | 'APEX' | 'LORD';

export type MonsterIntentType =
  | 'ATTACK'
  | 'HEAVY_ATTACK'
  | 'DEBUFF_ATTACK'
  | 'CHARGE'
  | 'HEAL'
  | 'BUFF_ARMOR'
  | 'BURROW';

export interface MonsterIntent {
  readonly id: string;
  readonly type: MonsterIntentType;
  readonly label: string;
  readonly damageMultiplier?: number;
  readonly armorGain?: number;
  readonly healAmount?: number;
  readonly interruptible?: boolean;
  readonly debuff?: string;
  readonly maxUses?: number;
  readonly cooldownTurns?: number;
  readonly hpBelowRatio?: number;
  readonly maxArmorStacks?: number;
  readonly fallbackIntentId?: string;
}

export interface MonsterLootSlotAEntry {
  readonly materialId: string;
  readonly minQty: number;
  readonly maxQty: number;
}

export interface MonsterLootSlotBEntry {
  readonly materialId: string;
  readonly minQty: number;
  readonly maxQty: number;
  readonly weight: number;
}

export interface MonsterLootSlotCEntry {
  readonly materialId: string;
  readonly minQty: number;
  readonly maxQty: number;
  readonly baseChance: number;
  readonly pityThreshold: number;
}

export interface MonsterData {
  readonly id: string;
  readonly name: string;
  readonly niche: MonsterNiche;
  readonly nicheLabel: string;
  readonly regionId: string;
  readonly habitatNodeIds: readonly string[];
  readonly recommendedLevel?: number;
  readonly description: string;
  readonly stats: {
    readonly hp: number;
    readonly atk: number;
    readonly def: number;
    readonly spd: number;
  };
  readonly initialArmorStacks: number;
  readonly traits: readonly string[];
  readonly fleeThresholdHpRatio?: number;
  readonly mechanicSummary: string;
  readonly respawnCooldownDays: number;
  readonly expReward: number;
  readonly copperReward: {
    readonly min: number;
    readonly max: number;
  };
  readonly intentPattern: readonly MonsterIntent[];
  readonly loot: {
    readonly slotA: readonly MonsterLootSlotAEntry[];
    readonly slotB: {
      readonly emptyWeight: number;
      readonly entries: readonly MonsterLootSlotBEntry[];
    };
    readonly slotC: readonly MonsterLootSlotCEntry[];
  };
}

export interface SkillEnchantEffect {
  readonly basicAttackArmorBreak?: number;
  readonly applyDotDamage?: number;
  readonly applyDotTurns?: number;
  readonly basicAttackEtherRestore?: number;
}

export interface SkillDomainEffect {
  readonly enemyActionFixedDamage?: number;
  readonly turnStartShieldGain?: number;
}

export interface SkillData {
  readonly id: string;
  readonly name: string;
  readonly classId: string;
  readonly tags: readonly SkillTag[];
  readonly damageType: DamageType;
  readonly etherCost: number;
  readonly etherGain: number;
  readonly powerMultiplier?: number;
  readonly hitCount?: number;
  readonly armorBreak?: number;
  readonly brokenTargetBonusRatio?: number;
  readonly stanceDamageReduction?: number;
  readonly ignoreDefRatio?: number;
  readonly ignoresPhysicalArmor?: boolean;
  readonly guaranteedHitLowArmor?: boolean;
  readonly chantTurns?: number;
  readonly aoe?: boolean;
  readonly enchantDurationTurns?: number;
  readonly optionalReagent?: {
    readonly materialId: string;
    readonly qty: number;
  };
  readonly enchantEffect?: SkillEnchantEffect;
  readonly domainDurationTurns?: number;
  readonly domainEffect?: SkillDomainEffect;
  readonly constructDurationTurns?: number;
  readonly constructDamageMultiplier?: number;
  readonly constructDeployShield?: number;
  readonly consumesShieldAsTrueDamage?: boolean;
  readonly selfShieldDefRatio?: number;
  readonly selfShieldMin?: number;
  readonly onBreakEtherGain?: number;
  readonly constructSynergyBonusRatio?: number;
  readonly constructExtendTurns?: number;
  readonly executeCritThresholdRatio?: number;
  readonly directDotDamage?: number;
  readonly directDotTurns?: number;
  readonly domainDeployArmorBreak?: number;
  readonly description: string;
}

export interface LevelGrowthEntry {
  readonly level: number;
  readonly expRequired: number;
  readonly maxHp: number;
  readonly maxEther: number;
  readonly atk: number;
  readonly matk: number;
  readonly def: number;
  readonly spd: number;
}

export interface ClassPassive {
  readonly id: string;
  readonly name: string;
  readonly trigger: string;
  readonly armorBreakBonus?: number;
  readonly etherRegenBonus?: number;
  readonly shieldedDamageBonusRatio?: number;
  readonly shieldedDamageReductionRatio?: number;
  readonly lifestealRatio?: number;
  readonly executeThresholdRatio?: number;
  readonly executeBonusDamageRatio?: number;
  readonly flatCritBonus?: number;
  readonly ignoreDefBonusRatio?: number;
  readonly dotBonusDamage?: number;
  readonly dotEnemyAtkReductionRatio?: number;
  readonly domainDamageBonusRatio?: number;
  readonly domainTurnShieldGain?: number;
  readonly constructTurnShieldGain?: number;
  readonly constructBonusTurns?: number;
  readonly chantInterruptImmune?: boolean;
  readonly critEtherRestore?: number;
  readonly chantShieldBonus?: number;
  readonly magicBurstBonusRatio?: number;
  readonly magicBurstArmorBreakBonus?: number;
  readonly description: string;
}

export interface ClassPromotionRequirements {
  readonly minLevel: number;
  readonly factionId: string;
  readonly minReputationRank: FactionRankId;
  readonly requiredKills: readonly {
    readonly monsterId: string;
    readonly count: number;
  }[];
  readonly requiredMaterials: readonly {
    readonly materialId: string;
    readonly qty: number;
  }[];
}

export interface CharacterClassData {
  readonly id: string;
  readonly name: string;
  readonly englishName: string;
  readonly tier: 1 | 2;
  readonly parentClassId: string | null;
  readonly role: string;
  readonly description: string;
  readonly skillIds: readonly string[];
  readonly levelGrowth: readonly LevelGrowthEntry[];
  readonly promotionRequirements: ClassPromotionRequirements | null;
  readonly promotionBonus: {
    readonly maxHp: number;
    readonly maxEther: number;
    readonly atk: number;
    readonly matk: number;
    readonly def: number;
    readonly spd: number;
  } | null;
  readonly passives: readonly ClassPassive[];
}

export interface CombatRulesData {
  readonly combatMode: 'TURN_BASED_WITH_INTENT_PREVIEW';
  readonly armorBreak: {
    readonly brokenBonusDamageRatio: number;
    readonly brokenDurationTurns: number;
    readonly interruptsEnemyCharge: boolean;
  };
  readonly chant: {
    readonly interruptChanceOnHeavyHit: number;
    readonly priorityOnRelease: boolean;
  };
  readonly enchant: {
    readonly defaultDurationTurns: number;
  };
  readonly domain: {
    readonly defaultDurationTurns: number;
    readonly maxActiveDomains: number;
  };
  readonly defeatPenalty: {
    readonly rescueFactionId: string;
    readonly returnNodeId: string;
    readonly copperLossRatio: number;
    readonly copperLossRounding: 'FLOOR' | 'ROUND';
    readonly loseEquipment: false;
    readonly loseInventoryMaterials: false;
    readonly restoreHpRatio: number;
    readonly restoreEtherRatio: number;
    readonly summary: string;
  };
}

export interface MaterialData {
  readonly id: string;
  readonly name: string;
  readonly rarity: 'COMMON' | 'UNCOMMON' | 'RARE' | 'RELIC';
  readonly rarityLabel: string;
  readonly cycle: string;
  readonly basePrice: number;
  readonly originRegionId: string;
  readonly tradeGood: boolean;
  readonly enchantReagent: boolean;
  readonly description: string;
}

export interface ConsumableData {
  readonly id: string;
  readonly name: string;
  readonly rarity: 'COMMON' | 'UNCOMMON' | 'RARE';
  readonly rarityLabel: string;
  readonly basePrice: number;
  readonly sellPrice: number;
  readonly usableInCombat: boolean;
  readonly usableInExploration: boolean;
  readonly effect: {
    readonly type: 'HEAL_HP' | 'RESTORE_ETHER';
    readonly amount: number;
  };
  readonly description: string;
}

export type EquipmentSlot = 'WEAPON' | 'ARMOR' | 'ACCESSORY';

export type EquipmentRarity = 'COMMON' | 'UNCOMMON' | 'RARE' | 'LEGENDARY' | 'RELIC';

export type EquipmentSource =
  | 'STARTER'
  | 'CRAFT'
  | 'DROP'
  | 'SHOP'
  | 'MYSTERY_BOX'
  | 'CHEST'
  | 'FACTION'
  | 'MIGRATED';

export type AffixStatKey =
  | 'atk'
  | 'matk'
  | 'def'
  | 'maxHp'
  | 'spd'
  | 'maxEther'
  | 'etherRegenPerTurn'
  | 'critChanceBonus'
  | 'critDamageBonus'
  | 'armorBreakBonus'
  | 'lifestealRatio'
  | 'damageReductionRatio'
  | 'shieldPowerRatio'
  | 'brokenDamageBonus';

export interface EquipmentAffixData {
  readonly id: string;
  readonly name: string;
  readonly statKey: AffixStatKey;
  readonly valueType: 'FLAT' | 'RATIO';
  readonly allowedSlots: readonly EquipmentSlot[];
  readonly weight: number;
  readonly tiers: {
    readonly '1': readonly [number, number];
    readonly '2': readonly [number, number];
    readonly '3': readonly [number, number];
  };
  readonly descriptionTemplate: string;
}

export interface RarityTierConfig {
  readonly label: string;
  readonly colorHex: string;
  readonly statMultiplier: number;
  readonly affixCount: number;
  readonly socketCount: number;
  readonly forgingPotential: number;
  readonly greaterAffixChance: number;
  readonly salvageDust: number;
  readonly shopPriceMultiplier: number;
}

export interface RarityRulesData {
  readonly tiers: Readonly<Record<EquipmentRarity, RarityTierConfig>>;
  readonly greaterAffixMultiplier: number;
  readonly craftBaseWeights: Readonly<Partial<Record<EquipmentRarity, number>>>;
  readonly dropChanceByNiche: Readonly<Record<MonsterNiche, number>>;
  readonly dropRarityWeightsByNiche: Readonly<
    Record<MonsterNiche, Readonly<Partial<Record<EquipmentRarity, number>>>>
  >;
  readonly nightDropChanceBonus: number;
  readonly shopDailyFeaturedCount: number;
  readonly shopMysteryBoxPriceByTier: {
    readonly '1': number;
    readonly '2': number;
    readonly '3': number;
  };
  readonly shopMysteryBoxDailyLimit: number;
  readonly shopMysteryBoxWeights: Readonly<Partial<Record<EquipmentRarity, number>>>;
}

export interface RolledEquipmentAffix {
  readonly affixId: string;
  readonly name: string;
  readonly statKey: AffixStatKey;
  readonly valueType: 'FLAT' | 'RATIO';
  readonly value: number;
  readonly isGreater: boolean;
  readonly description: string;
}

export interface EquipmentInstance {
  readonly instanceId: string;
  readonly templateId: string;
  readonly rarity: EquipmentRarity;
  readonly tier: 1 | 2 | 3;
  readonly rolledAffixes: readonly RolledEquipmentAffix[];
  readonly locked: boolean;
  readonly source: EquipmentSource;
  // Phase 2 & 3 预留字段（一次落盘 v5 架构，后续无需再迁存档）
  readonly forgingPotential: number;
  readonly maxForgingPotential: number;
  readonly aspectId: string | null;
  readonly aspectValue: number | null;
  readonly maxSockets: number;
  readonly socketedCrystalIds: readonly string[];
  readonly legendaryPotential: number;
  readonly relicId: string | null;
}

export interface CombatRolledModifiers {
  readonly critChanceBonus: number;
  readonly critDamageBonus: number;
  readonly armorBreakBonus: number;
  readonly lifestealRatio: number;
  readonly damageReductionRatio: number;
  readonly shieldPowerRatio: number;
  readonly brokenDamageBonus: number;
}

export interface ShopEquipmentOffer {
  readonly offerId: string;
  readonly price: number;
  readonly sold: boolean;
  readonly instance: EquipmentInstance;
}

export interface EquipmentStats {
  readonly atk?: number;
  readonly matk?: number;
  readonly def?: number;
  readonly spd?: number;
  readonly maxHp?: number;
  readonly etherRegenPerTurn?: number;
}

export interface EquipmentData {
  readonly itemId: string;
  readonly name: string;
  readonly slot: EquipmentSlot;
  readonly allowedClasses: readonly string[];
  readonly basePrice: number;
  readonly sellPrice: number;
  readonly stats: EquipmentStats;
  readonly affix: {
    readonly id: string;
    readonly description: string;
  };
}

export interface RecipeIngredient {
  readonly materialId: string;
  readonly qty: number;
}

export type RecipeOutput =
  | ({
      readonly kind: 'EQUIPMENT';
      readonly qty: number;
    } & EquipmentData)
  | {
      readonly kind: 'MATERIAL';
      readonly materialId: string;
      readonly qty: number;
    }
  | {
      readonly kind: 'CONSUMABLE';
      readonly consumableId: string;
      readonly qty: number;
    };

export type RecipeCategory = 'EQUIPMENT' | 'SMELTING' | 'CONSUMABLE';

export interface RecipeData {
  readonly id: string;
  readonly name: string;
  readonly category: RecipeCategory;
  readonly station: 'blacksmith';
  readonly craftFee: number;
  readonly ingredients: readonly RecipeIngredient[];
  readonly output: RecipeOutput;
}

export interface MarketRulesData {
  readonly shopSellRatio: number;
  readonly priceMultiplierMin: number;
  readonly priceMultiplierMax: number;
  readonly maxDailyPriceChangeRatio: number;
  readonly craftSellToBaseIngredientMaxRatio: number;
  readonly supplyFactor: {
    readonly baselineDensity: number;
    readonly slope: number;
    readonly minFactor: number;
    readonly maxFactor: number;
  };
  readonly blockadeEventMultiplier: number;
  readonly tavernRestCopperCost: number;
  readonly shopDailyStock: {
    readonly materials: readonly { readonly materialId: string; readonly dailyLimit: number }[];
    readonly consumables: readonly { readonly consumableId: string; readonly dailyLimit: number }[];
  };
}

export type FacilityId = 'guild' | 'blacksmith' | 'market' | 'tavern';
export type NodeType = 'TOWN' | 'TRAIL' | 'GATHER' | 'LAIR';
export type EdgeStatus = 'OPEN' | 'HAZARD' | 'BLOCKED';

export interface RegionData {
  readonly id: string;
  readonly name: string;
  readonly englishName: string;
  readonly isWilderness: boolean;
  readonly description: string;
  readonly baseLeyDensity: number;
  readonly climateTags: readonly string[];
  readonly defaultEcology: {
    readonly prey: number;
    readonly predator: number;
    readonly apex: number;
    readonly lord: number;
  } | null;
  readonly monsterNiches: {
    readonly prey: readonly string[];
    readonly predator: readonly string[];
    readonly apex: readonly string[];
    readonly lord: readonly string[];
  };
}

export interface GatherSourceData {
  readonly materialId: string;
  readonly minQty: number;
  readonly maxQty: number;
  readonly baseChance: number;
  readonly cycle: string;
}

export interface EncounterPoolEntry {
  readonly monsterId: string;
  readonly weight: number;
}

export interface NodeData {
  readonly id: string;
  readonly name: string;
  readonly regionId: string;
  readonly type: NodeType;
  readonly dangerLevel: number;
  readonly leyDensity: number;
  readonly description: string;
  readonly unlockedBy: string | null;
  readonly facilities: readonly FacilityId[];
  readonly encounterPool: readonly EncounterPoolEntry[];
  readonly gatherSources: readonly GatherSourceData[];
}

export interface EdgeData {
  readonly id: string;
  readonly fromNodeId: string;
  readonly toNodeId: string;
  readonly regionId: string;
  readonly travelHours: number;
  readonly supplyCost: number;
  readonly defaultStatus: EdgeStatus;
  readonly bidirectional: boolean;
}

export type FactionRankId = 'INITIATE' | 'BRONZE' | 'SILVER';

export interface FactionRankEntry {
  readonly rank: FactionRankId;
  readonly label: string;
  readonly minPoints: number;
  readonly title: string | null;
}

export interface FactionData {
  readonly id: string;
  readonly name: string;
  readonly englishName: string;
  readonly tone: string;
  readonly description: string;
  readonly ranks: readonly FactionRankEntry[];
  readonly perks: Readonly<Record<string, number>>;
}

export type QuestStatus = 'LOCKED' | 'AVAILABLE' | 'ACTIVE' | 'READY' | 'COMPLETED' | 'EXPIRED';

export type QuestObjective =
  | {
      readonly type: 'DELIVER_MATERIAL';
      readonly materialId: string;
      readonly qty: number;
    }
  | {
      readonly type: 'KILL_MONSTER';
      readonly monsterId: string;
      readonly count: number;
    };

export interface QuestData {
  readonly id: string;
  readonly name: string;
  readonly factionId: string;
  readonly regionId: string;
  readonly category: 'ECOLOGY_CULL' | 'ROAD_CLEARANCE' | 'ELITE_HUNT' | 'FACTION_SPECIAL' | 'LORD_BOUNTY';
  readonly repeatable: boolean;
  readonly initialStatus: 'LOCKED' | 'AVAILABLE';
  readonly triggerCondition: {
    readonly type: 'EDGE_DISRUPTED';
    readonly edgeId: string;
  } | null;
  readonly description: string;
  readonly objectives: readonly QuestObjective[];
  readonly rewards: {
    readonly copper: number;
    readonly exp: number;
    readonly reputation: number;
  };
}

export interface ReverseIndexMonsterSource {
  readonly monsterId: string;
  readonly monsterName: string;
  readonly niche: string;
  readonly regionId: string;
  readonly regionName: string;
  readonly habitatNodeIds: readonly string[];
  readonly slot: 'A' | 'B' | 'C';
  readonly minQty: number;
  readonly maxQty: number;
  readonly dropRateDetail: string;
  readonly respawnCooldownDays: number;
}

export interface ReverseIndexGatherSource {
  readonly nodeId: string;
  readonly nodeName: string;
  readonly regionId: string;
  readonly regionName: string;
  readonly minQty: number;
  readonly maxQty: number;
  readonly baseChance: number;
  readonly cycle: string;
}

export interface ReverseIndexMaterialEntry {
  readonly id: string;
  readonly name: string;
  readonly rarity: string;
  readonly rarityLabel: string;
  readonly cycle: string;
  readonly basePrice: number;
  readonly originRegionId: string;
  readonly originRegionName: string;
  readonly sources: {
    readonly monsters: readonly ReverseIndexMonsterSource[];
    readonly gatherNodes: readonly ReverseIndexGatherSource[];
    readonly shop: {
      readonly available: boolean;
      readonly dailyLimit: number | null;
    };
    readonly recipes: readonly {
      readonly recipeId: string;
      readonly recipeName: string;
      readonly craftFee: number;
    }[];
  };
  readonly usages: {
    readonly recipes: readonly {
      readonly recipeId: string;
      readonly recipeName: string;
      readonly category: string;
      readonly outputName: string;
      readonly qtyRequired: number;
    }[];
    readonly quests: readonly {
      readonly questId: string;
      readonly questName: string;
      readonly factionId: string;
      readonly qtyRequired: number;
    }[];
    readonly promotions: readonly {
      readonly classId: string;
      readonly className: string;
      readonly qtyRequired: number;
    }[];
    readonly skills: readonly {
      readonly skillId: string;
      readonly skillName: string;
      readonly qtyRequired: number;
    }[];
    readonly tags: readonly string[];
  };
}

export interface ReverseIndexData {
  readonly schemaVersion: number;
  readonly generatedBy: string;
  readonly warning: string;
  readonly counts: {
    readonly materials: number;
    readonly consumables: number;
    readonly recipes: number;
    readonly monsters: number;
  };
  readonly materials: Readonly<Record<string, ReverseIndexMaterialEntry>>;
  readonly consumables: Readonly<Record<string, unknown>>;
}

export interface FallbackTemplatesData {
  readonly tavern_gossip: readonly string[];
  readonly tavern_gossip_bountiful: readonly string[];
  readonly quest_accept: readonly string[];
  readonly quest_complete: readonly string[];
  readonly blacksmith_craft: readonly string[];
  readonly combat_victory: readonly string[];
  readonly combat_defeat_rescue: readonly string[];
  readonly ecology_briefing: readonly string[];
  readonly npc_greeting: readonly string[];
  readonly boss_victory: readonly string[];
  readonly class_promotion: readonly string[];
}

export type TemplateCategory = keyof FallbackTemplatesData;

export interface NarrativeMemoryState {
  readonly lastTemplateIndices: Readonly<Record<string, number>>;
  readonly latestTavernGossip: string | null;
  readonly latestVictoryNarrative: string | null;
}

export interface NpcRelationEntry {
  readonly targetNpcId: string;
  readonly relationLabel: string;
  readonly detail: string;
}

export interface NpcBondTier {
  readonly minAffinity: number;
  readonly title: string;
  readonly secretNote: string;
}

export interface NpcProfileData {
  readonly id: string;
  readonly name: string;
  readonly title: string;
  readonly factionId: string;
  readonly location: string;
  readonly personality: string;
  readonly bio: string;
  readonly relations: readonly NpcRelationEntry[];
  readonly bondTiers: readonly NpcBondTier[];
}

export interface StoryChoiceData {
  readonly id: string;
  readonly label: string;
  readonly factionId: string;
  readonly reputationDelta: number;
  readonly npcId: string;
  readonly affinityDelta: number;
  readonly copperDelta: number;
  readonly outcomeText: string;
}

export interface StoryChapterData {
  readonly id: string;
  readonly actNumber: number;
  readonly title: string;
  readonly subtitle: string;
  readonly summary: string;
  readonly prose: string;
  readonly unlockCondition: {
    readonly minLevel: number;
    readonly minDay: number;
    readonly defeatedMonsterId: string | null;
    readonly visitedNodeId: string | null;
    readonly requiredCompletedChapterId: string | null;
  };
  readonly choices: readonly StoryChoiceData[];
}

export interface WildEventChoiceData {
  readonly id: string;
  readonly label: string;
  readonly outcomeText: string;
  readonly copperDelta: number;
  readonly hpDelta: number;
  readonly etherDelta: number;
  readonly factionId: string | null;
  readonly reputationDelta: number;
  readonly npcId: string | null;
  readonly affinityDelta: number;
  readonly grantMaterialId: string | null;
  readonly grantMaterialQty: number;
  readonly grantEquipmentChest?: {
    readonly regionId: string;
    readonly minRarity: EquipmentRarity;
    readonly maxRarity: EquipmentRarity;
  };
  readonly triggerCombatMonsterId: string | null;
}

export interface WildEventData {
  readonly id: string;
  readonly title: string;
  readonly regionId: string;
  readonly description: string;
  readonly choices: readonly WildEventChoiceData[];
}

export interface CompanionData {
  readonly id: string;
  readonly name: string;
  readonly title: string;
  readonly hireCost: number;
  readonly durationDays: number;
  readonly role: string;
  readonly description: string;
  readonly assistEffect: {
    readonly shieldGain: number;
    readonly healHp: number;
    readonly restoreEther: number;
    readonly bonusDamage: number;
    readonly armorBreak: number;
  };
}

export interface WorldCodexVolumeData {
  readonly id: string;
  readonly volume: string;
  readonly title: string;
  readonly subtitle: string;
  readonly epigraph: string;
  readonly sections: readonly {
    readonly heading: string;
    readonly body: string;
  }[];
}

export interface NpcBondProgress {
  readonly affinity: number;
  readonly unlockedSecretIndices: readonly number[];
}

export interface StoryProgressState {
  readonly unlockedChapterIds: readonly string[];
  readonly completedChapterIds: readonly string[];
  readonly choicesMade: Readonly<Record<string, string>>;
}

export interface ActiveCompanionState {
  readonly companionId: string;
  readonly remainingDays: number;
  readonly hiredOnDay: number;
}

export interface PendingWildEventState {
  readonly eventId: string;
  readonly nodeId: string;
  readonly triggeredDay: number;
}

export interface ComputedPlayerStats {
  readonly maxHp: number;
  readonly maxEther: number;
  readonly atk: number;
  readonly matk: number;
  readonly def: number;
  readonly spd: number;
  readonly etherRegenPerTurn: number;
  readonly equippedItems: readonly EquipmentData[];
  readonly equippedInstances: readonly EquipmentInstance[];
  readonly affixIds: readonly string[];
  readonly rolledModifiers: CombatRolledModifiers;
  readonly passives: readonly ClassPassive[];
}

export interface EquippedSlots {
  readonly WEAPON: string | null;
  readonly ARMOR: string | null;
  readonly ACCESSORY: string | null;
}

export interface PlayerInventory {
  readonly materials: Readonly<Record<string, number>>;
  readonly consumables: Readonly<Record<string, number>>;
  readonly equipment: Readonly<Record<string, number>>;
}

export interface PlayerState {
  readonly name: string;
  readonly classId: string;
  readonly promotedFromClassId: string | null;
  readonly promotedOnDay: number | null;
  readonly level: number;
  readonly exp: number;
  readonly hp: number;
  readonly ether: number;
  readonly stamina?: number;
  readonly maxStamina?: number;
  readonly copper: number;
  readonly forgeDust: number;
  readonly nextEquipmentSeq: number;
  readonly equipped: EquippedSlots;
  readonly equippedInstances: EquippedSlots;
  readonly equipmentInstances: Readonly<Record<string, EquipmentInstance>>;
  readonly bagEquipmentInstanceIds: readonly string[];
  readonly unlockedAspects: Readonly<Record<string, number>>;
  readonly inventory: PlayerInventory;
}

export interface ShopDailyPurchaseRecord {
  readonly day: number;
  readonly materials: Readonly<Record<string, number>>;
  readonly consumables: Readonly<Record<string, number>>;
}

export interface WorldState {
  readonly day: number;
  readonly hour: number;
  readonly currentNodeId: string;
  readonly edgeStatuses: Readonly<Record<string, EdgeStatus>>;
  readonly shopDailyPurchased: ShopDailyPurchaseRecord;
  readonly nodeDailyGatherCounts?: Readonly<Record<string, number>>;
  readonly dailyWildChestClaimedCount?: number;
}

export interface QuestProgressState {
  readonly questId: string;
  readonly status: QuestStatus;
  readonly killProgress: Readonly<Record<string, number>>;
  readonly completedCount: number;
}

export interface MonsterCodexProgress {
  readonly monsterId: string;
  readonly encountered: boolean;
  readonly encounters: number;
  readonly kills: number;
  readonly samplesSubmitted: number;
}

export interface GameLogEntry {
  readonly id: number;
  readonly day: number;
  readonly hour: number;
  readonly type: FactEventType;
  readonly actor: FactEventActor;
  readonly message: string;
}

export interface GameState {
  readonly schemaVersion: number;
  readonly player: PlayerState;
  readonly world: WorldState;
  readonly ecology: Readonly<Record<string, RegionEcologyState>>;
  readonly market: MarketState;
  readonly dailyBriefings: readonly EcologyBriefingItem[];
  readonly narrative: NarrativeMemoryState;
  readonly quests: Readonly<Record<string, QuestProgressState>>;
  readonly reputation: Readonly<Record<string, number>>;
  readonly codex: Readonly<Record<string, MonsterCodexProgress>>;
  readonly pityTracker: PityTracker;
  readonly rng: RngState;
  readonly activeCombat: CombatState | null;
  readonly lastCombatLoot: LootResult | null;
  readonly npcBonds: Readonly<Record<string, NpcBondProgress>>;
  readonly story: StoryProgressState;
  readonly activeCompanion: ActiveCompanionState | null;
  readonly pendingWildEvent: PendingWildEventState | null;
  readonly visitedNodeIds: readonly string[];
  readonly nextLogId: number;
  readonly logs: readonly GameLogEntry[];
}

export interface EngineActionOutcome<TMeta = undefined> {
  readonly ok: boolean;
  readonly reason?: string;
  readonly state: GameState;
  readonly events: readonly FactEvent[];
  readonly meta?: TMeta;
}

export type FactEventActor = 'PLAYER' | 'ENEMY' | 'DOMAIN' | 'SYSTEM';

export type FactEventType =
  | 'COMBAT_STARTED'
  | 'TURN_STARTED'
  | 'SKILL_USED'
  | 'DAMAGE_DEALT'
  | 'ATTACK_EVADED'
  | 'ARMOR_REDUCED'
  | 'ARMOR_BROKEN'
  | 'ENEMY_CHARGE_STARTED'
  | 'ENEMY_CHARGE_INTERRUPTED'
  | 'COUNTER_STANCE_ENTERED'
  | 'COUNTER_TRIGGERED'
  | 'CHANT_STARTED'
  | 'CHANT_INTERRUPTED'
  | 'CHANT_RELEASED'
  | 'ENCHANT_APPLIED'
  | 'ENCHANT_EXPIRED'
  | 'DOMAIN_ACTIVATED'
  | 'DOMAIN_REPLACED'
  | 'DOMAIN_TICK'
  | 'DOMAIN_EXPIRED'
  | 'CONSTRUCT_DEPLOYED'
  | 'CONSTRUCT_FIRED'
  | 'CONSTRUCT_EXPIRED'
  | 'SHIELD_GAINED'
  | 'ETHER_CHANGED'
  | 'HEAL_APPLIED'
  | 'ARMOR_GAINED'
  | 'DEBUFF_APPLIED'
  | 'DEBUFF_RESISTED'
  | 'DOT_TICK'
  | 'ENEMY_BURROWED'
  | 'ENEMY_EMERGED'
  | 'CONSUMABLE_USED'
  | 'ENEMY_FLED'
  | 'COMBAT_VICTORY'
  | 'COMBAT_DEFEAT_RESCUE'
  | 'LOOT_RESOLVED'
  | 'GAME_STARTED'
  | 'CRAFT_COMPLETED'
  | 'EQUIP_CHANGED'
  | 'MARKET_BUY'
  | 'MARKET_SELL'
  | 'QUEST_ACCEPTED'
  | 'QUEST_PROGRESS_UPDATED'
  | 'QUEST_READY'
  | 'QUEST_COMPLETED'
  | 'TRAVEL_MOVED'
  | 'GATHER_EXECUTED'
  | 'ENCOUNTER_TRIGGERED'
  | 'TAVERN_RESTED'
  | 'PLAYER_LEVELED_UP'
  | 'EXPLORATION_CONSUMABLE_USED'
  | 'CODEX_UPDATED'
  | 'WORLD_DAY_ADVANCED'
  | 'ECOLOGY_SHIFTED'
  | 'ECOLOGY_EVENT_TRIGGERED'
  | 'ECOLOGY_EVENT_RESOLVED'
  | 'ROAD_STATUS_CHANGED'
  | 'MARKET_PRICES_UPDATED'
  | 'EMERGENCY_QUEST_UNLOCKED'
  | 'DAILY_BRIEFING_GENERATED'
  | 'FACTION_RANK_UP'
  | 'CLASS_PROMOTED'
  | 'TAVERN_GOSSIP_HEARD'
  | 'BOSS_DEFEATED'
  | 'STORY_CHAPTER_UNLOCKED'
  | 'STORY_CHOICE_MADE'
  | 'NPC_BOND_UP'
  | 'COMPANION_HIRED'
  | 'COMPANION_EXPIRED'
  | 'COMPANION_ASSIST'
  | 'WILD_EVENT_TRIGGERED'
  | 'WILD_EVENT_RESOLVED'
  | 'EQUIPMENT_DROPPED'
  | 'EQUIPMENT_SALVAGED'
  | 'EQUIPMENT_LOCK_TOGGLED'
  | 'MYSTERY_BOX_OPENED';

export interface FactEvent {
  readonly turn: number;
  readonly type: FactEventType;
  readonly actor: FactEventActor;
  readonly message: string;
  readonly payload: Readonly<Record<string, unknown>>;
}
```

### [9] `src/engine/data.ts`

- **作用**：唯一数据真源加载器与只读查询字典，含 CURRENT_SCHEMA_VERSION=5、装备品阶缩放 scaleStatByRarity 与角色面板计算 computePlayerStats。
- **规模**：625 行 / 20679 字节

```ts
import classesRaw from '../../data/entities/classes.json';
import combatRulesRaw from '../../data/entities/combat_rules.json';
import companionsRaw from '../../data/entities/companions.json';
import monstersRaw from '../../data/entities/monsters.json';
import skillsRaw from '../../data/entities/skills.json';
import consumablesRaw from '../../data/economy/consumables.json';
import equipmentAffixesRaw from '../../data/economy/affixes.json';
import marketRulesRaw from '../../data/economy/market_rules.json';
import materialsRaw from '../../data/economy/materials.json';
import rarityRulesRaw from '../../data/economy/rarity_rules.json';
import recipesRaw from '../../data/economy/recipes.json';
import starterEquipmentRaw from '../../data/economy/starter_equipment.json';
import reverseIndexRaw from '../../data/generated/reverse_index.json';
import edgesRaw from '../../data/map/edges.json';
import nodesRaw from '../../data/map/nodes.json';
import regionsRaw from '../../data/map/regions.json';
import factionsRaw from '../../data/progression/factions.json';
import questsRaw from '../../data/progression/quests.json';
import npcsRaw from '../../data/narrative/npcs.json';
import storyChaptersRaw from '../../data/narrative/story_chapters.json';
import wildEventsRaw from '../../data/narrative/wild_events.json';
import worldCodexRaw from '../../data/narrative/world_codex.json';
import fallbackTemplatesRaw from '../../data/templates/fallback_templates.json';
import type {
  CharacterClassData,
  CombatRolledModifiers,
  CombatRulesData,
  CompanionData,
  ComputedPlayerStats,
  ConsumableData,
  EdgeData,
  EquipmentAffixData,
  EquipmentData,
  EquipmentInstance,
  EquipmentRarity,
  EquipmentSlot,
  EquippedSlots,
  FactionData,
  FactionRankEntry,
  FallbackTemplatesData,
  LevelGrowthEntry,
  MarketRulesData,
  MaterialData,
  MonsterData,
  NodeData,
  NpcProfileData,
  QuestData,
  RarityRulesData,
  RecipeData,
  RegionData,
  ReverseIndexData,
  SkillData,
  StoryChapterData,
  WildEventData,
  WorldCodexVolumeData,
} from './types.ts';

export const CURRENT_SCHEMA_VERSION = 5;

export const CLASSES_DATA: readonly CharacterClassData[] = classesRaw as CharacterClassData[];
export const SKILLS_DATA: readonly SkillData[] = skillsRaw as SkillData[];
export const MONSTERS_DATA: readonly MonsterData[] = monstersRaw as MonsterData[];
export const COMBAT_RULES_DATA: CombatRulesData = combatRulesRaw as CombatRulesData;
export const CONSUMABLES_DATA: readonly ConsumableData[] = consumablesRaw as ConsumableData[];
export const MATERIALS_DATA: readonly MaterialData[] = materialsRaw as MaterialData[];
export const EQUIPMENT_AFFIXES_DATA: readonly EquipmentAffixData[] =
  equipmentAffixesRaw as unknown as EquipmentAffixData[];
export const RARITY_RULES_DATA: RarityRulesData = rarityRulesRaw as unknown as RarityRulesData;
export const RECIPES_DATA: readonly RecipeData[] = recipesRaw as RecipeData[];
export const MARKET_RULES_DATA: MarketRulesData = marketRulesRaw as MarketRulesData;
export const REGIONS_DATA: readonly RegionData[] = regionsRaw as RegionData[];
export const NODES_DATA: readonly NodeData[] = nodesRaw as NodeData[];
export const EDGES_DATA: readonly EdgeData[] = edgesRaw as EdgeData[];
export const FACTIONS_DATA: readonly FactionData[] = factionsRaw as unknown as FactionData[];
export const QUESTS_DATA: readonly QuestData[] = questsRaw as QuestData[];
export const NPCS_DATA: readonly NpcProfileData[] = npcsRaw as NpcProfileData[];
export const STORY_CHAPTERS_DATA: readonly StoryChapterData[] = storyChaptersRaw as StoryChapterData[];
export const WILD_EVENTS_DATA: readonly WildEventData[] = wildEventsRaw as WildEventData[];
export const WORLD_CODEX_DATA: readonly WorldCodexVolumeData[] =
  worldCodexRaw as WorldCodexVolumeData[];
export const COMPANIONS_DATA: readonly CompanionData[] = companionsRaw as CompanionData[];
export const REVERSE_INDEX_DATA: ReverseIndexData = reverseIndexRaw as unknown as ReverseIndexData;
export const FALLBACK_TEMPLATES_DATA: FallbackTemplatesData =
  fallbackTemplatesRaw as FallbackTemplatesData;

export const STARTER_EQUIPMENT_DATA: readonly EquipmentData[] =
  starterEquipmentRaw as EquipmentData[];

const CRAFTED_EQUIPMENT_DATA: readonly EquipmentData[] = RECIPES_DATA.filter(
  (recipe): recipe is RecipeData & { readonly output: { readonly kind: 'EQUIPMENT'; readonly qty: number } & EquipmentData } =>
    recipe.output.kind === 'EQUIPMENT',
).map((recipe) => {
  const { output } = recipe;
  return {
    itemId: output.itemId,
    name: output.name,
    slot: output.slot,
    allowedClasses: output.allowedClasses,
    basePrice: output.basePrice,
    sellPrice: output.sellPrice,
    stats: output.stats,
    affix: output.affix,
  };
});

export const EQUIPMENT_DATA: readonly EquipmentData[] = [
  ...STARTER_EQUIPMENT_DATA,
  ...CRAFTED_EQUIPMENT_DATA,
];

export function getStarterEquippedForClass(classId: string): EquippedSlots {
  const weapon =
    STARTER_EQUIPMENT_DATA.find(
      (eq) => eq.slot === 'WEAPON' && eq.allowedClasses.includes(classId),
    )?.itemId ?? null;
  const armor =
    STARTER_EQUIPMENT_DATA.find(
      (eq) => eq.slot === 'ARMOR' && eq.allowedClasses.includes(classId),
    )?.itemId ?? null;
  const accessory =
    STARTER_EQUIPMENT_DATA.find(
      (eq) => eq.slot === 'ACCESSORY' && eq.allowedClasses.includes(classId),
    )?.itemId ?? null;
  return {
    WEAPON: weapon,
    ARMOR: armor,
    ACCESSORY: accessory,
  };
}

const classById = new Map<string, CharacterClassData>(CLASSES_DATA.map((c) => [c.id, c]));
const skillById = new Map<string, SkillData>(SKILLS_DATA.map((s) => [s.id, s]));
const monsterById = new Map<string, MonsterData>(MONSTERS_DATA.map((m) => [m.id, m]));
const consumableById = new Map<string, ConsumableData>(CONSUMABLES_DATA.map((c) => [c.id, c]));
const materialById = new Map<string, MaterialData>(MATERIALS_DATA.map((m) => [m.id, m]));
const recipeById = new Map<string, RecipeData>(RECIPES_DATA.map((r) => [r.id, r]));
const equipmentById = new Map<string, EquipmentData>(EQUIPMENT_DATA.map((e) => [e.itemId, e]));
const regionById = new Map<string, RegionData>(REGIONS_DATA.map((r) => [r.id, r]));
const nodeById = new Map<string, NodeData>(NODES_DATA.map((n) => [n.id, n]));
const edgeById = new Map<string, EdgeData>(EDGES_DATA.map((e) => [e.id, e]));
const factionById = new Map<string, FactionData>(FACTIONS_DATA.map((f) => [f.id, f]));
const questById = new Map<string, QuestData>(QUESTS_DATA.map((q) => [q.id, q]));
const npcById = new Map<string, NpcProfileData>(NPCS_DATA.map((n) => [n.id, n]));
const storyChapterById = new Map<string, StoryChapterData>(STORY_CHAPTERS_DATA.map((c) => [c.id, c]));
const wildEventById = new Map<string, WildEventData>(WILD_EVENTS_DATA.map((e) => [e.id, e]));
const companionById = new Map<string, CompanionData>(COMPANIONS_DATA.map((c) => [c.id, c]));

export function getBaseClasses(): readonly CharacterClassData[] {
  return CLASSES_DATA.filter((c) => c.tier === 1);
}

export function getClassById(classId: string): CharacterClassData {
  const found = classById.get(classId);
  if (!found) {
    throw new Error(`Unknown classId: ${classId}`);
  }
  return found;
}

export function getSkillById(skillId: string): SkillData {
  const found = skillById.get(skillId);
  if (!found) {
    throw new Error(`Unknown skillId: ${skillId}`);
  }
  return found;
}

export function getMonsterById(monsterId: string): MonsterData {
  const found = monsterById.get(monsterId);
  if (!found) {
    throw new Error(`Unknown monsterId: ${monsterId}`);
  }
  return found;
}

export function getConsumableById(consumableId: string): ConsumableData {
  const found = consumableById.get(consumableId);
  if (!found) {
    throw new Error(`Unknown consumableId: ${consumableId}`);
  }
  return found;
}

export function getMaterialById(materialId: string): MaterialData {
  const found = materialById.get(materialId);
  if (!found) {
    throw new Error(`Unknown materialId: ${materialId}`);
  }
  return found;
}

export function getRecipeById(recipeId: string): RecipeData {
  const found = recipeById.get(recipeId);
  if (!found) {
    throw new Error(`Unknown recipeId: ${recipeId}`);
  }
  return found;
}

export function hasRecipe(recipeId: string): boolean {
  return recipeById.has(recipeId);
}

export function getEquipmentById(equipmentId: string): EquipmentData {
  const found = equipmentById.get(equipmentId);
  if (!found) {
    throw new Error(`Unknown equipmentId: ${equipmentId}`);
  }
  return found;
}

export function hasEquipment(equipmentId: string): boolean {
  return equipmentById.has(equipmentId);
}

export function getRegionById(regionId: string): RegionData {
  const found = regionById.get(regionId);
  if (!found) {
    throw new Error(`Unknown regionId: ${regionId}`);
  }
  return found;
}

export function getNodeById(nodeId: string): NodeData {
  const found = nodeById.get(nodeId);
  if (!found) {
    throw new Error(`Unknown nodeId: ${nodeId}`);
  }
  return found;
}

export function getEdgeById(edgeId: string): EdgeData {
  const found = edgeById.get(edgeId);
  if (!found) {
    throw new Error(`Unknown edgeId: ${edgeId}`);
  }
  return found;
}

export function getFactionById(factionId: string): FactionData {
  const found = factionById.get(factionId);
  if (!found) {
    throw new Error(`Unknown factionId: ${factionId}`);
  }
  return found;
}

export function getQuestById(questId: string): QuestData {
  const found = questById.get(questId);
  if (!found) {
    throw new Error(`Unknown questId: ${questId}`);
  }
  return found;
}

export function getNpcById(npcId: string): NpcProfileData {
  const found = npcById.get(npcId);
  if (!found) {
    throw new Error(`Unknown npcId: ${npcId}`);
  }
  return found;
}

export function getStoryChapterById(chapterId: string): StoryChapterData {
  const found = storyChapterById.get(chapterId);
  if (!found) {
    throw new Error(`Unknown chapterId: ${chapterId}`);
  }
  return found;
}

export function getWildEventById(eventId: string): WildEventData {
  const found = wildEventById.get(eventId);
  if (!found) {
    throw new Error(`Unknown wildEventId: ${eventId}`);
  }
  return found;
}

export function getCompanionById(companionId: string): CompanionData {
  const found = companionById.get(companionId);
  if (!found) {
    throw new Error(`Unknown companionId: ${companionId}`);
  }
  return found;
}

export function getClassSkills(classId: string): readonly SkillData[] {
  const cls = getClassById(classId);
  return cls.skillIds.map((id) => getSkillById(id));
}

export function getClassGrowthTable(classId: string): readonly LevelGrowthEntry[] {
  const cls = getClassById(classId);
  if (cls.levelGrowth.length > 0) {
    return cls.levelGrowth;
  }
  if (cls.parentClassId) {
    return getClassById(cls.parentClassId).levelGrowth;
  }
  return [];
}

export function getMaxLevelForClass(classId: string): number {
  const table = getClassGrowthTable(classId);
  return table[table.length - 1]?.level ?? 1;
}

export function getNextLevelExpRequired(classId: string, currentLevel: number): number | null {
  const table = getClassGrowthTable(classId);
  const next = table.find((entry) => entry.level === currentLevel + 1);
  return next ? next.expRequired : null;
}

export function getFactionRank(factionId: string, points: number): FactionRankEntry {
  const faction = getFactionById(factionId);
  let matched = faction.ranks[0];
  for (const entry of faction.ranks) {
    if (points >= entry.minPoints) {
      matched = entry;
    }
  }
  return matched;
}

export function isEquipmentAllowedForClass(equipment: EquipmentData, classId: string): boolean {
  return equipment.allowedClasses.includes(classId);
}

export function getEquippedIdList(equipped: EquippedSlots): readonly string[] {
  const ids: string[] = [];
  if (equipped.WEAPON) ids.push(equipped.WEAPON);
  if (equipped.ARMOR) ids.push(equipped.ARMOR);
  if (equipped.ACCESSORY) ids.push(equipped.ACCESSORY);
  return ids;
}

export interface AdjacentNodeConnection {
  readonly edge: EdgeData;
  readonly targetNode: NodeData;
}

export function getAdjacentConnections(nodeId: string): readonly AdjacentNodeConnection[] {
  const result: AdjacentNodeConnection[] = [];
  for (const edge of EDGES_DATA) {
    if (edge.fromNodeId === nodeId) {
      result.push({ edge, targetNode: getNodeById(edge.toNodeId) });
    } else if (edge.bidirectional && edge.toNodeId === nodeId) {
      result.push({ edge, targetNode: getNodeById(edge.fromNodeId) });
    }
  }
  return result;
}

export function findConnectingEdge(fromNodeId: string, toNodeId: string): EdgeData | null {
  for (const edge of EDGES_DATA) {
    if (edge.fromNodeId === fromNodeId && edge.toNodeId === toNodeId) {
      return edge;
    }
    if (edge.bidirectional && edge.toNodeId === fromNodeId && edge.fromNodeId === toNodeId) {
      return edge;
    }
  }
  return null;
}

export const EMPTY_ROLLED_MODIFIERS: CombatRolledModifiers = {
  critChanceBonus: 0,
  critDamageBonus: 0,
  armorBreakBonus: 0,
  lifestealRatio: 0,
  damageReductionRatio: 0,
  shieldPowerRatio: 0,
  brokenDamageBonus: 0,
};

export interface EquipmentInstanceComputedStats {
  readonly maxHp: number;
  readonly maxEther: number;
  readonly atk: number;
  readonly matk: number;
  readonly def: number;
  readonly spd: number;
  readonly etherRegenPerTurn: number;
  readonly rolledModifiers: CombatRolledModifiers;
}

export function getRarityStatMultiplier(rarity: EquipmentRarity): number {
  return RARITY_RULES_DATA.tiers[rarity]?.statMultiplier ?? 1.0;
}

export function scaleStatByRarity(value: number | undefined, rarity: EquipmentRarity): number {
  if (!value || value === 0) return 0;
  const mult = getRarityStatMultiplier(rarity);
  if (mult <= 1) return value;
  const scaled = Math.round(value * mult);
  if (scaled > value) return scaled;
  // 小数值（1~4）按品阶分档平滑+1，避免白升绿直接+100%且绿/蓝/金无差别
  if (rarity === 'RELIC') return value + 1;
  if (rarity === 'LEGENDARY' && value >= 2) return value + 1;
  if (rarity === 'RARE' && value >= 3) return value + 1;
  return value;
}

/**
 * 计算单件装备实例（底材 × 品阶倍率 + 所有随机词条）的完整面板属性与战斗修正。
 */
export function computeEquipmentInstanceStats(
  instance: EquipmentInstance,
): EquipmentInstanceComputedStats {
  const template = equipmentById.get(instance.templateId);
  if (!template) {
    return {
      maxHp: 0,
      maxEther: 0,
      atk: 0,
      matk: 0,
      def: 0,
      spd: 0,
      etherRegenPerTurn: 0,
      rolledModifiers: EMPTY_ROLLED_MODIFIERS,
    };
  }

  let maxHp = scaleStatByRarity(template.stats.maxHp, instance.rarity);
  let maxEther = 0;
  let atk = scaleStatByRarity(template.stats.atk, instance.rarity);
  let matk = scaleStatByRarity(template.stats.matk, instance.rarity);
  let def = scaleStatByRarity(template.stats.def, instance.rarity);
  let spd = scaleStatByRarity(template.stats.spd, instance.rarity);
  let etherRegenPerTurn = template.stats.etherRegenPerTurn ?? 0;

  let critChanceBonus = 0;
  let critDamageBonus = 0;
  let armorBreakBonus = 0;
  let lifestealRatio = 0;
  let damageReductionRatio = 0;
  let shieldPowerRatio = 0;
  let brokenDamageBonus = 0;

  for (const affix of instance.rolledAffixes) {
    switch (affix.statKey) {
      case 'atk':
        atk += affix.value;
        break;
      case 'matk':
        matk += affix.value;
        break;
      case 'def':
        def += affix.value;
        break;
      case 'maxHp':
        maxHp += affix.value;
        break;
      case 'spd':
        spd += affix.value;
        break;
      case 'maxEther':
        maxEther += affix.value;
        break;
      case 'etherRegenPerTurn':
        etherRegenPerTurn += affix.value;
        break;
      case 'critChanceBonus':
        critChanceBonus += affix.value;
        break;
      case 'critDamageBonus':
        critDamageBonus += affix.value;
        break;
      case 'armorBreakBonus':
        armorBreakBonus += affix.value;
        break;
      case 'lifestealRatio':
        lifestealRatio += affix.value;
        break;
      case 'damageReductionRatio':
        damageReductionRatio += affix.value;
        break;
      case 'shieldPowerRatio':
        shieldPowerRatio += affix.value;
        break;
      case 'brokenDamageBonus':
        brokenDamageBonus += affix.value;
        break;
    }
  }

  return {
    maxHp,
    maxEther,
    atk,
    matk,
    def,
    spd,
    etherRegenPerTurn,
    rolledModifiers: {
      critChanceBonus,
      critDamageBonus,
      armorBreakBonus,
      lifestealRatio,
      damageReductionRatio,
      shieldPowerRatio,
      brokenDamageBonus,
    },
  };
}

/**
 * 纯函数计算指定职业、等级与穿戴装备（支持模板 ID 或独立实例）后的完整战斗属性。
 * 自动按部位去重并过滤该职业不可穿戴的装备。
 */
export function computePlayerStats(
  classId: string,
  level: number,
  equippedInput: readonly (string | EquipmentInstance)[] = [],
): ComputedPlayerStats {
  const cls = getClassById(classId);
  const growthTable = getClassGrowthTable(classId);

  const clampedLevel = Math.max(
    1,
    Math.min(growthTable[growthTable.length - 1]?.level ?? 1, Math.floor(level)),
  );
  const growth = growthTable.find((g) => g.level === clampedLevel) ?? growthTable[0];
  if (!growth) {
    throw new Error(`Missing levelGrowth entry for class ${classId} level ${level}`);
  }

  let maxHp = growth.maxHp + (cls.promotionBonus?.maxHp ?? 0);
  let maxEther = growth.maxEther + (cls.promotionBonus?.maxEther ?? 0);
  let atk = growth.atk + (cls.promotionBonus?.atk ?? 0);
  let matk = growth.matk + (cls.promotionBonus?.matk ?? 0);
  let def = growth.def + (cls.promotionBonus?.def ?? 0);
  let spd = growth.spd + (cls.promotionBonus?.spd ?? 0);
  let etherRegenPerTurn = cls.passives.reduce(
    (sum, p) => sum + (p.etherRegenBonus ?? 0),
    0,
  );

  const slotTemplateMap = new Map<EquipmentSlot, EquipmentData>();
  const slotInstanceMap = new Map<EquipmentSlot, EquipmentInstance>();

  for (const entry of equippedInput) {
    if (typeof entry === 'string') {
      const equip = equipmentById.get(entry);
      if (!equip || !isEquipmentAllowedForClass(equip, classId)) {
        continue;
      }
      slotTemplateMap.set(equip.slot, equip);
      slotInstanceMap.delete(equip.slot);
    } else {
      const equip = equipmentById.get(entry.templateId);
      if (!equip || !isEquipmentAllowedForClass(equip, classId)) {
        continue;
      }
      slotTemplateMap.set(equip.slot, equip);
      slotInstanceMap.set(equip.slot, entry);
    }
  }

  const equippedItems = Array.from(slotTemplateMap.values());
  const equippedInstances = Array.from(slotInstanceMap.values());
  const affixIds: string[] = [];

  let critChanceBonus = 0;
  let critDamageBonus = 0;
  let armorBreakBonus = 0;
  let lifestealRatio = 0;
  let damageReductionRatio = 0;
  let shieldPowerRatio = 0;
  let brokenDamageBonus = 0;

  for (const equip of equippedItems) {
    const inst = slotInstanceMap.get(equip.slot);
    if (inst) {
      const instStats = computeEquipmentInstanceStats(inst);
      maxHp += instStats.maxHp;
      maxEther += instStats.maxEther;
      atk += instStats.atk;
      matk += instStats.matk;
      def += instStats.def;
      spd += instStats.spd;
      etherRegenPerTurn += instStats.etherRegenPerTurn;
      critChanceBonus += instStats.rolledModifiers.critChanceBonus;
      critDamageBonus += instStats.rolledModifiers.critDamageBonus;
      armorBreakBonus += instStats.rolledModifiers.armorBreakBonus;
      lifestealRatio += instStats.rolledModifiers.lifestealRatio;
      damageReductionRatio += instStats.rolledModifiers.damageReductionRatio;
      shieldPowerRatio += instStats.rolledModifiers.shieldPowerRatio;
      brokenDamageBonus += instStats.rolledModifiers.brokenDamageBonus;
    } else {
      maxHp += equip.stats.maxHp ?? 0;
      atk += equip.stats.atk ?? 0;
      matk += equip.stats.matk ?? 0;
      def += equip.stats.def ?? 0;
      spd += equip.stats.spd ?? 0;
      etherRegenPerTurn += equip.stats.etherRegenPerTurn ?? 0;
    }
    affixIds.push(equip.affix.id);
  }

  return {
    maxHp,
    maxEther,
    atk,
    matk,
    def,
    spd,
    etherRegenPerTurn,
    equippedItems,
    equippedInstances,
    affixIds,
    rolledModifiers: {
      critChanceBonus,
      critDamageBonus,
      armorBreakBonus,
      lifestealRatio,
      damageReductionRatio,
      shieldPowerRatio,
      brokenDamageBonus,
    },
    passives: cls.passives,
  };
}
```

### [10] `src/engine/rng.ts`

- **作用**：纯确定性 32 位 Mulberry32 伪随机数生成器与 PityTracker 保底计数器（零 Math.random）。
- **规模**：191 行 / 4999 字节

```ts
/**
 * 纯确定性伪随机数生成器（Mulberry32）与持久化保底计数器（PityTracker）。
 * 严禁使用 Math.random() 或 Date.now()，确保固定 Seed 完全可复现。
 */

export interface RngState {
  readonly seed: number;
  readonly state: number;
  readonly calls: number;
}

/**
 * 将字符串或数字归一化为 32 位无符号整数 Seed。
 */
export function normalizeSeed(seed: number | string): number {
  if (typeof seed === 'number') {
    if (!Number.isFinite(seed)) {
      return 0x9e3779b9;
    }
    return Math.trunc(seed) >>> 0;
  }
  // FNV-1a 32-bit hash
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function createRngState(seed: number | string): RngState {
  const normalized = normalizeSeed(seed);
  return {
    seed: normalized,
    state: normalized,
    calls: 0,
  };
}

/**
 * 执行一次 Mulberry32 步进，返回 [0, 1) 区间浮点数与不可变的新 RngState。
 */
export function nextFloat(rng: RngState): readonly [number, RngState] {
  const nextState = (rng.state + 0x6d2b79f5) | 0;
  let t = Math.imul(nextState ^ (nextState >>> 15), 1 | nextState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [
    value,
    {
      seed: rng.seed,
      state: nextState >>> 0,
      calls: rng.calls + 1,
    },
  ] as const;
}

/**
 * 生成闭区间 [min, max] 内的均匀分布整数。
 */
export function nextInt(rng: RngState, min: number, max: number): readonly [number, RngState] {
  const low = Math.ceil(Math.min(min, max));
  const high = Math.floor(Math.max(min, max));
  if (low === high) {
    // 仍消费一次步进以保持跨配置调用次数稳定性？不，区间退化直接返回常量且不额外扭曲流。
    return [low, rng] as const;
  }
  const [f, next] = nextFloat(rng);
  const value = low + Math.floor(f * (high - low + 1));
  return [Math.min(high, value), next] as const;
}

/**
 * 生成 [min, max] 区间内的均匀分布浮点数。
 */
export function nextRangeFloat(
  rng: RngState,
  min: number,
  max: number,
): readonly [number, RngState] {
  const [f, next] = nextFloat(rng);
  return [min + f * (max - min), next] as const;
}

/**
 * 按概率 chance ∈ [0, 1] 进行一次伯努利判定。
 */
export function rollChance(rng: RngState, chance: number): readonly [boolean, RngState] {
  if (chance <= 0) {
    return [false, rng] as const;
  }
  if (chance >= 1) {
    return [true, rng] as const;
  }
  const [f, next] = nextFloat(rng);
  return [f < chance, next] as const;
}

export interface WeightedCandidate<T> {
  readonly item: T;
  readonly weight: number;
}

/**
 * 按权重抽取一个候选项；若总权重 <= 0 则返回 null。
 */
export function pickWeighted<T>(
  rng: RngState,
  candidates: readonly WeightedCandidate<T>[],
): readonly [T | null, RngState] {
  let totalWeight = 0;
  for (const candidate of candidates) {
    if (candidate.weight > 0) {
      totalWeight += candidate.weight;
    }
  }
  if (totalWeight <= 0) {
    return [null, rng] as const;
  }

  const [f, next] = nextFloat(rng);
  let cursor = f * totalWeight;
  let lastValid: T | null = null;
  for (const candidate of candidates) {
    if (candidate.weight <= 0) {
      continue;
    }
    lastValid = candidate.item;
    cursor -= candidate.weight;
    if (cursor < 0) {
      return [candidate.item, next] as const;
    }
  }
  return [lastValid, next] as const;
}

/**
 * 持久化保底计数记录，键格式为 `${monsterId}::${itemId}`。
 */
export type PityTracker = Readonly<Record<string, number>>;

export function makePityKey(monsterId: string, itemId: string): string {
  return `${monsterId}::${itemId}`;
}

export function createPityTracker(initial?: Readonly<Record<string, number>>): PityTracker {
  if (!initial) {
    return {};
  }
  const copy: Record<string, number> = {};
  for (const [key, value] of Object.entries(initial)) {
    copy[key] = Math.max(0, Math.floor(value));
  }
  return copy;
}

export function getPityCount(tracker: PityTracker, monsterId: string, itemId: string): number {
  const key = makePityKey(monsterId, itemId);
  return Math.max(0, Math.floor(tracker[key] ?? 0));
}

export function setPityCount(
  tracker: PityTracker,
  monsterId: string,
  itemId: string,
  count: number,
): PityTracker {
  const key = makePityKey(monsterId, itemId);
  return {
    ...tracker,
    [key]: Math.max(0, Math.floor(count)),
  };
}

export function incrementPityCount(
  tracker: PityTracker,
  monsterId: string,
  itemId: string,
): PityTracker {
  const current = getPityCount(tracker, monsterId, itemId);
  return setPityCount(tracker, monsterId, itemId, current + 1);
}

export function resetPityCount(
  tracker: PityTracker,
  monsterId: string,
  itemId: string,
): PityTracker {
  return setPityCount(tracker, monsterId, itemId, 0);
}
```

### [11] `src/engine/logs.ts`

- **作用**：编年史事实日志追加器 appendFactLogs（上限 MAX_GAME_LOGS=150）与背包计数安全增减器 adjustRecordCount。
- **规模**：53 行 / 1308 字节

```ts
import type { FactEvent, GameLogEntry, GameState } from './types.ts';

export const MAX_GAME_LOGS = 150;

export function appendFactLogs(state: GameState, events: readonly FactEvent[]): GameState {
  if (events.length === 0) {
    return state;
  }

  let nextId = state.nextLogId;
  const appended: GameLogEntry[] = [];
  for (const ev of events) {
    appended.push({
      id: nextId,
      day: state.world.day,
      hour: state.world.hour,
      type: ev.type,
      actor: ev.actor,
      message: ev.message,
    });
    nextId += 1;
  }

  const combined = [...state.logs, ...appended];
  const trimmed =
    combined.length > MAX_GAME_LOGS ? combined.slice(combined.length - MAX_GAME_LOGS) : combined;

  return {
    ...state,
    nextLogId: nextId,
    logs: trimmed,
  };
}

export function adjustRecordCount(
  record: Readonly<Record<string, number>>,
  key: string,
  delta: number,
): Readonly<Record<string, number>> {
  const current = Math.max(0, Math.floor(record[key] ?? 0));
  const nextValue = current + delta;
  if (nextValue < 0) {
    throw new Error(`Inventory count underflow for ${key}: ${current} + (${delta})`);
  }
  const copy: Record<string, number> = { ...record };
  if (nextValue === 0) {
    delete copy[key];
  } else {
    copy[key] = nextValue;
  }
  return copy;
}
```

### [12] `src/engine/worldTick.ts`

- **作用**：跨日世界推进唯一总入口 advanceWorldDay（生态演进→事件道路→动态物价货架→紧急委托与简报→主线与同伴）及 DEV 调试模拟器。
- **规模**：572 行 / 17717 字节

```ts
import { recordMonsterEncounter } from './codex/engine.ts';
import { createCombatState } from './combat/index.ts';
import {
  computePlayerStats,
  getClassGrowthTable,
  getCompanionById,
  getEquippedIdList,
  getMonsterById,
  getRegionById,
} from './data.ts';
import {
  applyMonsterKillToEcology,
  evolveAllRegionsEcology,
  generateDailyEcologyBriefings,
  getRegionPrimaryPredatorId,
  updateRegionEventsAndRoads,
} from './ecology/index.ts';
import { refreshDailyMarket, resolveUnlockedEquipmentTier } from './economy/index.ts';
import { getEquippedInstanceList } from './equipment/instances.ts';
import { adjustRecordCount, appendFactLogs } from './logs.ts';
import { syncStoryUnlocks } from './narrative/index.ts';
import { addFactionReputation, applyExpAndLevelUp } from './progression/index.ts';
import {
  recordQuestMonsterKill,
  syncQuestReadiness,
  syncTriggeredEmergencyQuests,
} from './quest/engine.ts';
import type { EngineActionOutcome, FactEvent, GameState } from './types.ts';

export const MORNING_HOUR = 8;

export interface WorldTickOptions {
  readonly targetHour?: number;
}

export interface WorldTickResultMeta {
  readonly fromDay: number;
  readonly toDay: number;
  readonly daysAdvanced: number;
}

/**
 * 跨日推进唯一总入口（纯函数、零副作用）：
 * 严格按固定顺序执行：
 *   1. 生态演进（4 层种群密度与重生冷却）
 *   2. 区域互斥事件与道路状态更新（OPEN / HAZARD / BLOCKED）
 *   3. 动态物价与每日限量库存刷新（含封路停补与稀缺修正）
 *   4. 公会紧急委托同步解锁与《每日生态简报》生成
 */
export function advanceWorldDay(
  state: GameState,
  options?: WorldTickOptions,
): EngineActionOutcome<WorldTickResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗尚未结束，无法推进世界日。', state, events: [] };
  }

  const fromDay = state.world.day;
  const nextDay = fromDay + 1;
  const nextHour =
    options?.targetHour !== undefined
      ? Math.max(0, Math.min(23, Math.floor(options.targetHour)))
      : MORNING_HOUR;

  // Step 1: 生态演进
  const evolved = evolveAllRegionsEcology(state.ecology, state.rng);

  // Step 2: 区域互斥事件与道路状态更新
  const roadPhase = updateRegionEventsAndRoads(
    evolved.ecology,
    state.world.edgeStatuses,
    nextDay,
  );

  // Step 3: 动态物价与库存刷新（同步刷新商行每日精选装备货架与盲盒）
  const marketPhase = refreshDailyMarket(
    state.market,
    roadPhase.ecology,
    roadPhase.edgeStatuses,
    nextDay,
    {
      maxTier: resolveUnlockedEquipmentTier(state),
      playerClassId: state.player.classId,
      rng: evolved.rng,
    },
  );

  const dayEvent: FactEvent = {
    turn: 0,
    type: 'WORLD_DAY_ADVANCED',
    actor: 'SYSTEM',
    message: `晨光越过灰棘堡城墙，世界进入第 ${nextDay} 日 ${String(nextHour).padStart(2, '0')}:00。`,
    payload: {
      fromDay,
      toDay: nextDay,
      hour: nextHour,
    },
  };

  const maxStamina = state.player.maxStamina ?? 12;
  const curStamina = state.player.stamina ?? maxStamina;
  const passiveStaminaRegen = state.world.currentNodeId === 'town_greythorn' ? 6 : 4;
  const nextStamina = Math.min(maxStamina, curStamina + passiveStaminaRegen);

  let workingState: GameState = {
    ...state,
    rng: marketPhase.rng ?? evolved.rng,
    player: {
      ...state.player,
      stamina: nextStamina,
      maxStamina,
    },
    world: {
      ...state.world,
      day: nextDay,
      hour: nextHour,
      edgeStatuses: roadPhase.edgeStatuses,
      shopDailyPurchased: {
        day: nextDay,
        materials: {},
        consumables: {},
      },
      nodeDailyGatherCounts: {},
      dailyWildChestClaimedCount: 0,
    },
    ecology: roadPhase.ecology,
    market: marketPhase.market,
  };

  // Step 4a: 公会紧急委托解锁/同步
  const questPhase = syncTriggeredEmergencyQuests(workingState);
  workingState = questPhase.state;

  // Step 4b: 生成 2–3 条《每日生态简报》
  const briefings = generateDailyEcologyBriefings(workingState);
  const briefingEvent: FactEvent = {
    turn: 0,
    type: 'DAILY_BRIEFING_GENERATED',
    actor: 'SYSTEM',
    message: `星环公会张贴了第 ${nextDay} 日《每日生态简报》（共 ${briefings.length} 条）。`,
    payload: {
      day: nextDay,
      count: briefings.length,
    },
  };

  const orderedEvents: FactEvent[] = [
    dayEvent,
    ...roadPhase.events,
    ...marketPhase.events,
    ...questPhase.events,
    briefingEvent,
  ];

  workingState = {
    ...workingState,
    dailyBriefings: briefings,
  };

  // questPhase.events 已经通过 syncTriggeredEmergencyQuests 写入了 logs，此处仅追加其余未落日志的事件
  const logsToAppend: FactEvent[] = [
    dayEvent,
    ...roadPhase.events,
    ...marketPhase.events,
    briefingEvent,
  ];
  workingState = appendFactLogs(workingState, logsToAppend);

  const storySynced = syncStoryUnlocks(workingState, { appendToLogs: true });
  workingState = storySynced.state;
  orderedEvents.push(...storySynced.events);

  if (workingState.activeCompanion) {
    const nextCompDays = workingState.activeCompanion.remainingDays - 1;
    const comp = getCompanionById(workingState.activeCompanion.companionId);
    if (nextCompDays <= 0) {
      const expireEvent: FactEvent = {
        turn: 0,
        type: 'COMPANION_EXPIRED',
        actor: 'SYSTEM',
        message: `🤝 酒馆同伴「${comp.name}」的 3 日同行契约已满期，在灰棘堡暂别离队。`,
        payload: { companionId: comp.id },
      };
      workingState = appendFactLogs(
        {
          ...workingState,
          activeCompanion: null,
        },
        [expireEvent],
      );
      orderedEvents.push(expireEvent);
    } else {
      workingState = {
        ...workingState,
        activeCompanion: {
          ...workingState.activeCompanion,
          remainingDays: nextCompDays,
        },
      };
    }
  }

  return {
    ok: true,
    state: workingState,
    events: orderedEvents,
    meta: {
      fromDay,
      toDay: nextDay,
      daysAdvanced: 1,
    },
  };
}

/**
 * 连续推进多个游戏日（供 100 天模拟测试与制作人调试抽屉使用）。
 */
export function advanceWorldDays(
  state: GameState,
  days: number,
  options?: WorldTickOptions,
): EngineActionOutcome<WorldTickResultMeta> {
  const safeDays = Math.max(0, Math.floor(days));
  if (safeDays === 0) {
    return {
      ok: true,
      state,
      events: [],
      meta: { fromDay: state.world.day, toDay: state.world.day, daysAdvanced: 0 },
    };
  }

  let current = state;
  const allEvents: FactEvent[] = [];
  for (let i = 0; i < safeDays; i += 1) {
    const res = advanceWorldDay(current, options);
    if (!res.ok) {
      return {
        ok: false,
        reason: res.reason,
        state: current,
        events: allEvents,
      };
    }
    current = res.state;
    allEvents.push(...res.events);
  }

  return {
    ok: true,
    state: current,
    events: allEvents,
    meta: {
      fromDay: state.world.day,
      toDay: current.world.day,
      daysAdvanced: safeDays,
    },
  };
}

/**
 * 制作人验收调试纯函数：模拟在指定野外区域连续清剿底层魔物（例如 5 只长耳岩兔），
 * 使底层生态密度骤降至 25 以下，便于在 1 分钟内观测次日外溢与封路连锁反应。
 */
export function debugSimulatePreyCull(
  state: GameState,
  regionId: string,
  kills = 5,
): EngineActionOutcome {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法执行调试指令。', state, events: [] };
  }
  const region = getRegionById(regionId);
  const preyId =
    region.monsterNiches.prey.find((id) => id === 'mon_rock_hare') ?? region.monsterNiches.prey[0];
  if (!preyId) {
    return { ok: false, reason: `区域「${region.name}」没有底层魔物。`, state, events: [] };
  }

  let working = state;
  const events: FactEvent[] = [];
  const count = Math.max(1, Math.min(10, Math.floor(kills)));
  for (let i = 0; i < count; i += 1) {
    const res = applyMonsterKillToEcology(working, preyId);
    working = res.state;
    events.push(...res.events);
  }

  const preyName = getMonsterById(preyId).name;
  const preyAfter = working.ecology[regionId]?.density.prey ?? 0;
  const debugEvent: FactEvent = {
    turn: 0,
    type: 'ECOLOGY_SHIFTED',
    actor: 'SYSTEM',
    message: `【调试模拟】已在「${region.name}」模拟清剿 ${count} 只「${preyName}」，当前底层生态密度降至 ${preyAfter}（< 25 将于次日触发掠食者饥饿外溢）。`,
    payload: { regionId, monsterId: preyId, kills: count, preyAfter },
  };
  working = appendFactLogs(working, [debugEvent]);

  return {
    ok: true,
    state: working,
    events: [...events, debugEvent],
  };
}

/**
 * 制作人验收调试纯函数：模拟指定区域中层掠食者激增至 84（>= 80 阈值），便于次日立即验证 BLOCKED 封路与断货联动。
 */
export function debugSimulatePredatorSurge(
  state: GameState,
  regionId: string,
): EngineActionOutcome {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法执行调试指令。', state, events: [] };
  }
  const region = getRegionById(regionId);
  const eco = state.ecology[regionId];
  if (!eco) {
    return { ok: false, reason: `区域「${region.name}」无生态数据。`, state, events: [] };
  }

  const nextPredator = Math.max(84, eco.density.predator);
  const debugEvent: FactEvent = {
    turn: 0,
    type: 'ECOLOGY_SHIFTED',
    actor: 'SYSTEM',
    message: `【调试模拟】「${region.name}」中层掠食者密度激增至 ${nextPredator}（>= 80 将于次日立即触发商路封锁 BLOCKED）。`,
    payload: { regionId, predatorAfter: nextPredator },
  };

  const nextState = appendFactLogs(
    {
      ...state,
      ecology: {
        ...state.ecology,
        [regionId]: {
          ...eco,
          density: {
            ...eco.density,
            predator: nextPredator,
          },
        },
      },
    },
    [debugEvent],
  );

  return { ok: true, state: nextState, events: [debugEvent] };
}

/**
 * 制作人验收调试纯函数：模拟清剿指定区域的 4 只中层掠食者（同步推进委托击杀进度与生态压制）。
 */
export function debugSimulatePredatorClearance(
  state: GameState,
  regionId: string,
  kills = 4,
): EngineActionOutcome {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法执行调试指令。', state, events: [] };
  }
  const region = getRegionById(regionId);
  const predatorId = getRegionPrimaryPredatorId(regionId);
  if (!predatorId) {
    return { ok: false, reason: `区域「${region.name}」没有中层掠食者。`, state, events: [] };
  }

  let working = state;
  const events: FactEvent[] = [];
  const count = Math.max(1, Math.min(10, Math.floor(kills)));
  for (let i = 0; i < count; i += 1) {
    const ecoRes = applyMonsterKillToEcology(working, predatorId);
    working = ecoRes.state;
    events.push(...ecoRes.events);

    const questRes = recordQuestMonsterKill(working, predatorId);
    working = questRes.state;
    events.push(...questRes.events);
  }

  const predName = getMonsterById(predatorId).name;
  const debugEvent: FactEvent = {
    turn: 0,
    type: 'ECOLOGY_SHIFTED',
    actor: 'SYSTEM',
    message: `【调试模拟】已在「${region.name}」模拟清剿 ${count} 只「${predName}」，已同步更新生态密度与疏通委托进度。`,
    payload: { regionId, monsterId: predatorId, kills: count },
  };
  working = appendFactLogs(working, [debugEvent]);

  return { ok: true, state: working, events: [...events, debugEvent] };
}

/**
 * M5 制作人验收调试纯函数：
 * 一键模拟升至 Lv.5 + 星环公会声望达「青铜」(100) + 发放「古代锻炉残片」×1（并补齐基础补给），
 * 便于快速验收赤铁矿谷 Boss 战与星环公会二转考核闭环。
 */
export function debugPreparePromotionExam(state: GameState): EngineActionOutcome {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法执行调试指令。', state, events: [] };
  }

  const events: FactEvent[] = [];
  let working = state;

  // 1. 升至 Lv.5
  const growthTable = getClassGrowthTable(working.player.classId);
  const lv5Entry = growthTable.find((g) => g.level === 5);
  const expNeeded = lv5Entry ? Math.max(0, lv5Entry.expRequired - working.player.exp) : 0;
  if (expNeeded > 0) {
    const levelRes = applyExpAndLevelUp(working.player, expNeeded);
    working = {
      ...working,
      player: levelRes.player,
    };
    events.push(...levelRes.events);
  }

  // 2. 星环公会声望提升至青铜门槛（>= 100）
  const currentAstralRep = working.reputation['faction_astral_ring'] ?? 0;
  if (currentAstralRep < 100) {
    const repRes = addFactionReputation(working, 'faction_astral_ring', 100 - currentAstralRep, {
      appendToLogs: false,
    });
    working = repRes.state;
    events.push(...repRes.events);
  }

  // 3. 补齐「古代锻炉残片」（幂等：仅不足 1 份时补发，防止反复点击刷钱）及测试补给与状态
  const curShards = working.player.inventory.materials['mat_ancient_forge_shard'] ?? 0;
  const nextMaterials =
    curShards < 1
      ? adjustRecordCount(working.player.inventory.materials, 'mat_ancient_forge_shard', 1 - curShards)
      : working.player.inventory.materials;
  const curSalve = working.player.inventory.consumables['cons_hemostatic_salve'] ?? 0;
  const curVial = working.player.inventory.consumables['cons_starmoss_vial'] ?? 0;
  let nextConsumables = working.player.inventory.consumables;
  if (curSalve < 3) {
    nextConsumables = adjustRecordCount(nextConsumables, 'cons_hemostatic_salve', 3 - curSalve);
  }
  if (curVial < 3) {
    nextConsumables = adjustRecordCount(nextConsumables, 'cons_starmoss_vial', 3 - curVial);
  }

  const stats = computePlayerStats(
    working.player.classId,
    working.player.level,
    getEquippedInstanceList(working.player),
  );

  const debugEvent: FactEvent = {
    turn: 0,
    type: 'GAME_STARTED',
    actor: 'SYSTEM',
    message: `【M5 调试验收】已将 ${working.player.name} 提升至 Lv.${working.player.level}、星环公会声望达「青铜」（${working.reputation['faction_astral_ring'] ?? 0}），并发放「古代锻炉残片」×1 及满状态补给。`,
    payload: {
      level: working.player.level,
      astralRep: working.reputation['faction_astral_ring'] ?? 0,
      grantedMaterialId: 'mat_ancient_forge_shard',
    },
  };

  working = {
    ...working,
    player: {
      ...working.player,
      hp: stats.maxHp,
      ether: stats.maxEther,
      inventory: {
        ...working.player.inventory,
        materials: nextMaterials,
        consumables: nextConsumables,
      },
    },
  };
  working = appendFactLogs(working, [...events, debugEvent]);

  const synced = syncQuestReadiness(working);
  return {
    ok: true,
    state: synced.state,
    events: [...events, debugEvent, ...synced.events],
  };
}

/**
 * M5 制作人验收调试纯函数：
 * 快捷传送至崩塌竖井（gorge_shaft），清除领主重生冷却并立即进入「铁甲岩熊」Boss 战。
 */
export function debugStartBossEncounter(state: GameState): EngineActionOutcome {
  if (state.activeCombat) {
    return { ok: false, reason: '你已经在战斗中。', state, events: [] };
  }

  const boss = getMonsterById('mon_ironclad_bear');
  const equippedInstances = getEquippedInstanceList(state.player);
  const stats = computePlayerStats(state.player.classId, state.player.level, equippedInstances);

  // 清除铁甲岩熊冷却（若处于冷却期）并确保领主生态位为 100
  const prevGorgeEco = state.ecology['region_red_iron_gorge'];
  const nextEcology = prevGorgeEco
    ? {
        ...state.ecology,
        region_red_iron_gorge: {
          ...prevGorgeEco,
          density: {
            ...prevGorgeEco.density,
            lord: 100,
          },
          eliteRespawnDaysLeft: Object.fromEntries(
            Object.entries(prevGorgeEco.eliteRespawnDaysLeft).filter(
              ([id]) => id !== 'mon_ironclad_bear',
            ),
          ),
        },
      }
    : state.ecology;

  const combatState = createCombatState({
    classId: state.player.classId,
    level: state.player.level,
    monsterId: boss.id,
    equippedIds: getEquippedIdList(state.player.equipped),
    equippedInstances,
    initialCopper: state.player.copper,
    initialHp: stats.maxHp,
    initialEther: stats.maxEther,
    consumables: state.player.inventory.consumables,
    reagents: state.player.inventory.materials,
  });

  const debugBossEvent: FactEvent = {
    turn: 0,
    type: 'ENCOUNTER_TRIGGERED',
    actor: 'SYSTEM',
    message: `【M5 调试验收】已快捷抵达「崩塌竖井」并开启区域领主「${boss.name}」Boss 战（初始 4 层岩甲，蓄力重拍可破防打断）！`,
    payload: {
      nodeId: 'gorge_shaft',
      monsterId: boss.id,
      debugTriggered: true,
    },
  };

  const nextState = appendFactLogs(
    {
      ...state,
      player: {
        ...state.player,
        hp: stats.maxHp,
        ether: stats.maxEther,
      },
      world: {
        ...state.world,
        currentNodeId: 'gorge_shaft',
      },
      ecology: nextEcology,
      codex: recordMonsterEncounter(state.codex, boss.id),
      activeCombat: combatState,
      lastCombatLoot: null,
    },
    [debugBossEvent],
  );

  return {
    ok: true,
    state: nextState,
    events: [debugBossEvent],
  };
}
```

## 四、战斗与意图预告引擎（src/engine/combat/）

### [13] `src/engine/combat/index.ts`

- **作用**：战斗模块统一导出。
- **规模**：32 行 / 616 字节

```ts
export {
  canExecuteAction,
  createCombatState,
  resolveCombatTurn,
  resolveDefeatRescue,
} from './engine.ts';
export {
  buildEnemyIntentPreview,
  estimateEnemyIntentDamage,
  getCurrentEnemyIntent,
  getEffectivePlayerDef,
  isFleeWarningActive,
  isPhysicalIntent,
} from './intent.ts';
export type {
  ActionValidationResult,
  ActiveChant,
  ActiveCounterStance,
  ActiveDomain,
  ActiveDot,
  ActiveEnchant,
  CombatAction,
  CombatState,
  CombatStatus,
  CombatStepResult,
  CreateCombatConfig,
  DefeatRescueOutcome,
  EnemyCombatState,
  EnemyIntentPreview,
  PlayerCombatState,
} from './types.ts';
```

### [14] `src/engine/combat/types.ts`

- **作用**：战斗状态机 CombatState、PlayerCombatState、EnemyCombatState、六大战术状态（咏唱/附魔/反击/领域/构装/DOT）及 DefeatRescueOutcome 类型。
- **规模**：202 行 / 5884 字节

```ts
import type { RngState } from '../rng.ts';
import type {
  ClassPassive,
  CombatRolledModifiers,
  EquipmentInstance,
  FactEvent,
  MonsterIntentType,
  SkillDomainEffect,
  SkillEnchantEffect,
} from '../types.ts';

export type CombatStatus = 'ONGOING' | 'VICTORY' | 'DEFEAT' | 'ENEMY_FLED';

export interface ActiveChant {
  readonly skillId: string;
  readonly skillName: string;
  readonly remainingTurns: number;
}

export interface ActiveEnchant {
  readonly skillId: string;
  readonly skillName: string;
  readonly remainingTurns: number;
  readonly effect: SkillEnchantEffect;
  readonly justApplied: boolean;
}

export interface ActiveCounterStance {
  readonly skillId: string;
  readonly skillName: string;
  readonly damageReduction: number;
  readonly counterMultiplier: number;
}

export interface ActiveDomain {
  readonly skillId: string;
  readonly skillName: string;
  readonly remainingTurns: number;
  readonly effect: SkillDomainEffect;
}

export interface ActiveConstruct {
  readonly skillId: string;
  readonly skillName: string;
  readonly remainingTurns: number;
  readonly damageMultiplier: number;
}

export interface ActiveDot {
  readonly sourceSkillId: string;
  readonly sourceName: string;
  readonly damagePerTurn: number;
  readonly remainingTurns: number;
}

export interface PlayerCombatState {
  readonly classId: string;
  readonly className: string;
  readonly level: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly ether: number;
  readonly maxEther: number;
  readonly shield: number;
  readonly atk: number;
  readonly matk: number;
  readonly def: number;
  readonly spd: number;
  readonly etherRegenPerTurn: number;
  readonly copper: number;
  readonly equippedIds: readonly string[];
  readonly affixIds: readonly string[];
  readonly rolledModifiers?: CombatRolledModifiers;
  readonly passives: readonly ClassPassive[];
  readonly consumables: Readonly<Record<string, number>>;
  readonly reagents: Readonly<Record<string, number>>;
  readonly chanting: ActiveChant | null;
  readonly enchant: ActiveEnchant | null;
  readonly counterStance: ActiveCounterStance | null;
  readonly corrodedTurns: number;
  readonly corrodedJustApplied: boolean;
  readonly acidResistCharges: number;
  readonly openingCritAvailable: boolean;
  readonly rescueCostDiscountRatio?: number;
}

export interface EnemyCombatState {
  readonly monsterId: string;
  readonly name: string;
  readonly nicheLabel: string;
  readonly hp: number;
  readonly maxHp: number;
  readonly atk: number;
  readonly def: number;
  readonly spd: number;
  readonly armorStacks: number;
  readonly initialArmorStacks: number;
  readonly brokenTurns: number;
  readonly brokenJustApplied: boolean;
  readonly burrowed: boolean;
  readonly isCharged: boolean;
  readonly chargedInterruptible: boolean;
  readonly dot: ActiveDot | null;
  readonly intentIndex: number;
  readonly intentUseCounts?: Readonly<Record<string, number>>;
  readonly intentCooldowns?: Readonly<Record<string, number>>;
  readonly fled?: boolean;
  readonly wasBreakKilled?: boolean;
}

export interface EnemyIntentPreview {
  readonly intentId: string;
  readonly label: string;
  readonly type: MonsterIntentType;
  readonly estimatedDamage: number | null;
  readonly isPhysical: boolean;
  readonly armorGain: number | null;
  readonly healAmount: number | null;
  readonly debuff: string | null;
  readonly interruptible: boolean;
  readonly fleeWarning: boolean;
  readonly summaryText: string;
}

export interface DefeatRescueOutcome {
  readonly rescueFactionId: string;
  readonly returnNodeId: string;
  readonly copperBefore: number;
  readonly copperLost: number;
  readonly copperAfter: number;
  readonly restoredHp: number;
  readonly restoredEther: number;
  readonly lostEquipment: false;
  readonly lostInventoryMaterials: false;
  readonly summary: string;
}

export interface CombatState {
  readonly turn: number;
  readonly status: CombatStatus;
  readonly player: PlayerCombatState;
  readonly enemy: EnemyCombatState;
  readonly enemies?: readonly EnemyCombatState[];
  readonly nextEnemyIntent: EnemyIntentPreview | null;
  readonly nextEnemyIntents?: readonly (EnemyIntentPreview | null)[];
  readonly selectedTargetIndex?: number;
  readonly companionId?: string | null;
  readonly activeDomain: ActiveDomain | null;
  readonly activeConstruct?: ActiveConstruct | null;
  readonly triggeredBreakKill: boolean;
  readonly totalBreaksTriggered: number;
  readonly defeatRescue: DefeatRescueOutcome | null;
  readonly isNightAmbush?: boolean;
  readonly log: readonly FactEvent[];
}

export type CombatAction =
  | {
      readonly type: 'USE_SKILL';
      readonly skillId: string;
      readonly useReagent?: boolean;
      readonly targetIndex?: number;
    }
  | {
      readonly type: 'RELEASE_CHANT';
      readonly targetIndex?: number;
    }
  | {
      readonly type: 'USE_CONSUMABLE';
      readonly consumableId: string;
    };

export interface CreateCombatConfig {
  readonly classId: string;
  readonly level: number;
  readonly monsterId: string;
  readonly extraMonsterIds?: readonly string[];
  readonly companionId?: string | null;
  readonly equippedIds?: readonly string[];
  readonly equippedInstances?: readonly EquipmentInstance[];
  readonly initialCopper?: number;
  readonly initialHp?: number;
  readonly initialEther?: number;
  readonly initialShield?: number;
  readonly consumables?: Readonly<Record<string, number>>;
  readonly reagents?: Readonly<Record<string, number>>;
  readonly rescueCostDiscountRatio?: number;
  readonly isNightAmbush?: boolean;
  readonly isFatigued?: boolean;
}

export interface CombatStepResult {
  readonly state: CombatState;
  readonly rng: RngState;
  readonly events: readonly FactEvent[];
}

export interface ActionValidationResult {
  readonly ok: boolean;
  readonly reason?: string;
}
```

### [15] `src/engine/combat/intent.ts`

- **作用**：敌方下回合意图解析、预估伤害计算（含腐蚀降防与低防阈值）、物理判定及逃跑预警辅助函数。
- **规模**：217 行 / 6731 字节

```ts
import type { MonsterData, MonsterIntent } from '../types.ts';
import type { EnemyCombatState, EnemyIntentPreview, PlayerCombatState } from './types.ts';

export const CORRODED_DEF_RATIO = 0.65;
export const LOW_DEF_TARGET_THRESHOLD = 8;
export const LOW_DEF_BONUS_MULTIPLIER = 1.15;

export function getEffectivePlayerDef(player: PlayerCombatState): number {
  if (player.corrodedTurns > 0) {
    return Math.floor(player.def * CORRODED_DEF_RATIO);
  }
  return player.def;
}

export function isPhysicalIntent(intent: MonsterIntent): boolean {
  return intent.type === 'ATTACK' || intent.type === 'HEAVY_ATTACK';
}

export function estimateEnemyIntentDamage(
  player: PlayerCombatState,
  enemy: EnemyCombatState,
  monster: MonsterData,
  intent: MonsterIntent,
): number | null {
  if (
    intent.type !== 'ATTACK' &&
    intent.type !== 'HEAVY_ATTACK' &&
    intent.type !== 'DEBUFF_ATTACK'
  ) {
    return null;
  }

  const effectiveDef = getEffectivePlayerDef(player);
  const multiplier = intent.damageMultiplier ?? 1.0;
  let attackPower = enemy.atk * multiplier;

  if (monster.traits.includes('TARGETS_LOW_DEF') && effectiveDef <= LOW_DEF_TARGET_THRESHOLD) {
    attackPower *= LOW_DEF_BONUS_MULTIPLIER;
  }

  // 同步计入「腐毒蔓延」等腐蚀降攻被动，使意图预告与实际结算一致
  if (enemy.dot && enemy.dot.remainingTurns > 0) {
    const dotAtkRed = player.passives.reduce(
      (sum, p) => sum + (p.dotEnemyAtkReductionRatio ?? 0),
      0,
    );
    if (dotAtkRed > 0) {
      attackPower *= Math.max(0.2, 1 - dotAtkRed);
    }
  }

  const raw = Math.max(1, Math.round(attackPower - effectiveDef * 0.5));
  return raw;
}

export function isFleeWarningActive(enemy: EnemyCombatState, monster: MonsterData): boolean {
  if (!monster.traits.includes('FLEE_AT_LOW_HP') || monster.fleeThresholdHpRatio === undefined) {
    return false;
  }
  return enemy.hp > 0 && enemy.hp / enemy.maxHp <= monster.fleeThresholdHpRatio;
}

function findFallbackIntent(monster: MonsterData, fallbackIntentId?: string): MonsterIntent {
  if (fallbackIntentId) {
    const found = monster.intentPattern.find((i) => i.id === fallbackIntentId);
    if (found) return found;
  }
  const firstAttack = monster.intentPattern.find((i) => i.type === 'ATTACK');
  return firstAttack ?? monster.intentPattern[0];
}

function isIntentBlockedByGuards(
  intent: MonsterIntent,
  enemy: EnemyCombatState,
  monster: MonsterData,
): boolean {
  const useCount = enemy.intentUseCounts?.[intent.id] ?? 0;
  if (intent.maxUses !== undefined && useCount >= intent.maxUses) {
    return true;
  }
  const cd = enemy.intentCooldowns?.[intent.id] ?? 0;
  if (intent.cooldownTurns !== undefined && cd > 0) {
    return true;
  }
  if (intent.hpBelowRatio !== undefined) {
    const hpRatio = enemy.hp / Math.max(1, enemy.maxHp);
    if (hpRatio > intent.hpBelowRatio) {
      return true;
    }
  }
  if (intent.type === 'BUFF_ARMOR') {
    // 破防期内禁止立即再生护甲
    if (enemy.brokenTurns > 0) {
      return true;
    }
    const cap = intent.maxArmorStacks ?? Math.max(2, monster.initialArmorStacks);
    if (enemy.armorStacks >= cap) {
      return true;
    }
  }
  return false;
}

export function getCurrentEnemyIntent(
  enemy: EnemyCombatState,
  monster: MonsterData,
): MonsterIntent {
  const len = monster.intentPattern.length;
  const index = ((enemy.intentIndex % len) + len) % len;
  const rawIntent = monster.intentPattern[index];

  if (isIntentBlockedByGuards(rawIntent, enemy, monster)) {
    return findFallbackIntent(monster, rawIntent.fallbackIntentId);
  }

  // 若当前为蓄力意图，且紧随其后的释放招式已被次数/冷却/血量条件阻断，则同步回退普攻
  if (rawIntent.type === 'CHARGE') {
    const nextIdx = (index + 1) % len;
    const nextIntent = monster.intentPattern[nextIdx];
    if (
      nextIntent &&
      (nextIntent.type === 'HEAL' || nextIntent.type === 'HEAVY_ATTACK' || nextIntent.type === 'DEBUFF_ATTACK') &&
      isIntentBlockedByGuards(nextIntent, enemy, monster)
    ) {
      return findFallbackIntent(monster, rawIntent.fallbackIntentId);
    }
  }

  return rawIntent;
}

export function buildEnemyIntentPreview(
  player: PlayerCombatState,
  enemy: EnemyCombatState,
  monster: MonsterData,
): EnemyIntentPreview {
  const intent = getCurrentEnemyIntent(enemy, monster);
  const estimatedDamage = estimateEnemyIntentDamage(player, enemy, monster, intent);
  const physical = isPhysicalIntent(intent);
  const interruptible =
    intent.type === 'CHARGE'
      ? (intent.interruptible ?? true)
      : enemy.isCharged && enemy.chargedInterruptible;
  const fleeWarning = isFleeWarningActive(enemy, monster);

  const parts: string[] = [];

  if (fleeWarning) {
    parts.push('残血警戒：行动时有概率逃跑');
  }

  switch (intent.type) {
    case 'ATTACK': {
      parts.push(`预计物理攻击 ~${estimatedDamage ?? 0} 伤害（可反击）`);
      if (monster.traits.includes('CORROSIVE_DEBUFF')) {
        parts.push('附带腐蚀降防');
      }
      break;
    }
    case 'HEAVY_ATTACK': {
      parts.push(`预计物理重击 ~${estimatedDamage ?? 0} 伤害（可反击 / 可能打断咏唱）`);
      if (interruptible) {
        parts.push('蓄力释放：破甲破防可打断');
      }
      break;
    }
    case 'DEBUFF_ATTACK': {
      parts.push(`预计腐蚀攻击 ~${estimatedDamage ?? 0} 伤害`);
      if (intent.debuff === 'CORRODED') {
        parts.push('施加「腐蚀降防」');
      }
      if (interruptible) {
        parts.push('蓄力释放：破甲破防可打断');
      }
      break;
    }
    case 'CHARGE': {
      parts.push('蓄力准备强力招式');
      if (interruptible) {
        parts.push('可用 [破甲] 技能打断');
      }
      break;
    }
    case 'HEAL': {
      const heal = intent.healAmount ?? 0;
      const armor = intent.armorGain ?? 0;
      parts.push(`预计回复 ${heal} HP${armor > 0 ? ` 并获得 ${armor} 层护甲` : ''}`);
      if (interruptible) {
        parts.push('蓄力释放：破甲破防可打断');
      }
      break;
    }
    case 'BUFF_ARMOR': {
      parts.push(`预计凝结 +${intent.armorGain ?? 1} 层护甲`);
      break;
    }
    case 'BURROW': {
      parts.push('潜入地下，规避下一次普通物理攻击（[领域]/[附魔]/法术可克制）');
      break;
    }
  }

  return {
    intentId: intent.id,
    label: intent.label,
    type: intent.type,
    estimatedDamage,
    isPhysical: physical,
    armorGain: intent.armorGain ?? null,
    healAmount: intent.healAmount ?? null,
    debuff: intent.debuff ?? null,
    interruptible,
    fleeWarning,
    summaryText: parts.join('；'),
  };
}
```

### [16] `src/engine/combat/engine.ts`

- **作用**：纯回合制战斗核心引擎：含速度先攻、破甲打断蓄力、六大技能标签结算、9 职业被动特质、多目标/同伴协同及战败星环救援扣除 10% 铜币。
- **规模**：2285 行 / 84122 字节

```ts
import {
  COMBAT_RULES_DATA,
  computePlayerStats,
  getClassById,
  getCompanionById,
  getConsumableById,
  getEquipmentById,
  getMaterialById,
  getMonsterById,
  getSkillById,
  hasEquipment,
} from '../data.ts';
import {
  nextRangeFloat,
  rollChance,
  type RngState,
} from '../rng.ts';
import type {
  CombatRulesData,
  FactEvent,
  MonsterData,
  SkillData,
} from '../types.ts';
import {
  buildEnemyIntentPreview,
  getCurrentEnemyIntent,
  getEffectivePlayerDef,
  isFleeWarningActive,
  isPhysicalIntent,
  LOW_DEF_BONUS_MULTIPLIER,
  LOW_DEF_TARGET_THRESHOLD,
} from './intent.ts';
import type {
  ActionValidationResult,
  ActiveChant,
  ActiveConstruct,
  ActiveCounterStance,
  ActiveDomain,
  ActiveDot,
  ActiveEnchant,
  CombatAction,
  CombatState,
  CombatStepResult,
  CreateCombatConfig,
  DefeatRescueOutcome,
  EnemyCombatState,
  PlayerCombatState,
} from './types.ts';

const DAMAGE_VARIANCE_MIN = 0.95;
const DAMAGE_VARIANCE_MAX = 1.05;
const BASE_CRIT_CHANCE = 0.05;
const OPENING_CRIT_BONUS = 0.25;
const CRIT_MULTIPLIER = 1.5;
const ARMOR_STACK_PHYSICAL_MITIGATION = 0.12;
const MAX_ARMOR_PHYSICAL_MITIGATION = 0.48;
const HIGH_SPEED_EVADE_CHANCE = 0.2;
const HARE_FLEE_CHANCE = 0.5;
const CHANT_SHIELD_AFFIX_VALUE = 15;
const COUNTER_FORTIFY_REDUCTION_BONUS = 0.2;
const MAX_COUNTER_REDUCTION = 0.85;
const OPENING_SPD_BONUS = 10;
const VANGUARD_BASE_SHIELD_DEF_RATIO = 0.8;
const VANGUARD_MIN_SHIELD = 20;
const VANGUARD_COUNTER_SHIELD_MIN = 15;

interface MutablePlayer extends Omit<PlayerCombatState, 'consumables' | 'reagents'> {
  hp: number;
  ether: number;
  shield: number;
  consumables: Record<string, number>;
  reagents: Record<string, number>;
  chanting: ActiveChant | null;
  enchant: ActiveEnchant | null;
  counterStance: ActiveCounterStance | null;
  corrodedTurns: number;
  corrodedJustApplied: boolean;
  acidResistCharges: number;
  openingCritAvailable: boolean;
}

interface MutableEnemy extends Omit<EnemyCombatState, 'intentUseCounts' | 'intentCooldowns'> {
  hp: number;
  armorStacks: number;
  brokenTurns: number;
  brokenJustApplied: boolean;
  burrowed: boolean;
  isCharged: boolean;
  chargedInterruptible: boolean;
  dot: ActiveDot | null;
  intentIndex: number;
  intentUseCounts: Record<string, number>;
  intentCooldowns: Record<string, number>;
  fled: boolean;
  wasBreakKilled: boolean;
}

function clonePlayer(player: PlayerCombatState): MutablePlayer {
  return {
    ...player,
    consumables: { ...player.consumables },
    reagents: { ...player.reagents },
    chanting: player.chanting ? { ...player.chanting } : null,
    enchant: player.enchant ? { ...player.enchant } : null,
    counterStance: player.counterStance ? { ...player.counterStance } : null,
  };
}

function cloneEnemy(enemy: EnemyCombatState): MutableEnemy {
  return {
    ...enemy,
    dot: enemy.dot ? { ...enemy.dot } : null,
    intentUseCounts: { ...(enemy.intentUseCounts ?? {}) },
    intentCooldowns: { ...(enemy.intentCooldowns ?? {}) },
    fled: Boolean(enemy.fled),
    wasBreakKilled: Boolean(enemy.wasBreakKilled),
  };
}

function hasAffix(player: PlayerCombatState, affixId: string): boolean {
  return player.affixIds.includes(affixId);
}

function findEquippedNameByAffix(
  player: PlayerCombatState,
  affixIds: readonly string[],
  fallback: string,
): string {
  for (const eqId of player.equippedIds) {
    if (!hasEquipment(eqId)) continue;
    const eq = getEquipmentById(eqId);
    if (affixIds.includes(eq.affix.id)) {
      return eq.name;
    }
  }
  return fallback;
}

function isBasicAttackSkill(skill: SkillData): boolean {
  return skill.etherCost === 0 && skill.damageType !== 'NONE';
}

function advanceIntentIndex(currentIndex: number, step: number, patternLength: number): number {
  return ((currentIndex + step) % patternLength + patternLength) % patternLength;
}

/**
 * 依据 data/entities/combat_rules.json 计算战败后的星环公会救援结算。
 */
export function resolveDefeatRescue(
  playerCopper: number,
  maxHp: number,
  maxEther: number,
  rules: CombatRulesData = COMBAT_RULES_DATA,
  rescueCostDiscountRatio = 0,
): DefeatRescueOutcome {
  const penalty = rules.defeatPenalty;
  const safeCopper = Math.max(0, Math.floor(playerCopper));
  const discount = Math.max(0, Math.min(0.8, rescueCostDiscountRatio));
  const rawLoss = safeCopper * penalty.copperLossRatio * (1 - discount);
  const copperLost =
    penalty.copperLossRounding === 'FLOOR' ? Math.floor(rawLoss) : Math.round(rawLoss);

  return {
    rescueFactionId: penalty.rescueFactionId,
    returnNodeId: penalty.returnNodeId,
    copperBefore: safeCopper,
    copperLost,
    copperAfter: Math.max(0, safeCopper - copperLost),
    restoredHp: Math.max(1, Math.floor(maxHp * penalty.restoreHpRatio)),
    restoredEther: Math.floor(maxEther * penalty.restoreEtherRatio),
    lostEquipment: penalty.loseEquipment,
    lostInventoryMaterials: penalty.loseInventoryMaterials,
    summary: penalty.summary,
  };
}

/**
 * 创建初始战斗状态（纯函数，读取 data/ JSON 数据）。
 */
function buildEnemyCombatUnit(monster: MonsterData, isNightAmbush = false): EnemyCombatState {
  const atk = isNightAmbush ? Math.max(1, Math.round(monster.stats.atk * 1.1)) : monster.stats.atk;
  const spd = isNightAmbush ? monster.stats.spd + 2 : monster.stats.spd;
  return {
    monsterId: monster.id,
    name: monster.name,
    nicheLabel: monster.nicheLabel,
    hp: monster.stats.hp,
    maxHp: monster.stats.hp,
    atk,
    def: monster.stats.def,
    spd,
    armorStacks: monster.initialArmorStacks,
    initialArmorStacks: monster.initialArmorStacks,
    brokenTurns: 0,
    brokenJustApplied: false,
    burrowed: false,
    isCharged: false,
    chargedInterruptible: false,
    dot: null,
    intentIndex: 0,
    intentUseCounts: {},
    intentCooldowns: {},
    fled: false,
    wasBreakKilled: false,
  };
}

export function createCombatState(config: CreateCombatConfig): CombatState {
  const cls = getClassById(config.classId);
  const monster = getMonsterById(config.monsterId);
  const equipmentInput =
    config.equippedInstances && config.equippedInstances.length > 0
      ? config.equippedInstances
      : (config.equippedIds ?? []);
  const computed = computePlayerStats(config.classId, config.level, equipmentInput);

  const maxHp = computed.maxHp;
  const maxEther = computed.maxEther;
  const startHp =
    config.initialHp !== undefined ? Math.max(1, Math.min(maxHp, Math.floor(config.initialHp))) : maxHp;
  const rawStartEther =
    config.initialEther !== undefined
      ? Math.max(0, Math.min(maxEther, Math.floor(config.initialEther)))
      : maxEther;
  const startEther = config.isFatigued ? Math.floor(rawStartEther * 0.65) : rawStartEther;

  const defaultConsumables: Record<string, number> = config.consumables
    ? { ...config.consumables }
    : {
        cons_hemostatic_salve: 3,
        cons_starmoss_vial: 3,
      };

  const defaultReagents: Record<string, number> = config.reagents ? { ...config.reagents } : {};

  const startShieldRaw =
    config.initialShield !== undefined
      ? Math.max(0, Math.floor(config.initialShield))
      : cls.id === 'class_vanguard_knight'
        ? Math.max(VANGUARD_MIN_SHIELD, Math.round(computed.def * VANGUARD_BASE_SHIELD_DEF_RATIO))
        : 0;
  const maxStartShield = Math.max(100, Math.round(maxHp * 0.85));
  const startShield = Math.min(
    maxStartShield,
    config.initialShield !== undefined
      ? startShieldRaw
      : Math.round(startShieldRaw * (1 + computed.rolledModifiers.shieldPowerRatio)),
  );

  const acidResistCharges = computed.affixIds.includes('affix_frost_veil')
    ? 2
    : computed.affixIds.includes('affix_acid_resist_once') ||
        computed.affixIds.includes('affix_gale_evasion')
      ? 1
      : 0;

  const player: PlayerCombatState = {
    classId: cls.id,
    className: cls.name,
    level: Math.floor(config.level),
    hp: startHp,
    maxHp,
    ether: startEther,
    maxEther,
    shield: startShield,
    atk: computed.atk,
    matk: computed.matk,
    def: computed.def,
    spd: computed.spd,
    etherRegenPerTurn: computed.etherRegenPerTurn,
    copper: Math.max(0, Math.floor(config.initialCopper ?? 200)),
    equippedIds: computed.equippedItems.map((e) => e.itemId),
    affixIds: [...computed.affixIds],
    rolledModifiers: computed.rolledModifiers,
    passives: [...computed.passives],
    consumables: defaultConsumables,
    reagents: defaultReagents,
    chanting: null,
    enchant: null,
    counterStance: null,
    corrodedTurns: 0,
    corrodedJustApplied: false,
    acidResistCharges,
    openingCritAvailable:
      computed.affixIds.includes('affix_opening_crit') ||
      computed.affixIds.includes('affix_starfall_pierce') ||
      computed.affixIds.includes('affix_glacier_snipe') ||
      computed.passives.some((p) => p.id === 'passive_star_pierce'),
    rescueCostDiscountRatio: config.rescueCostDiscountRatio ?? 0,
  };

  const isNightAmbush = Boolean(config.isNightAmbush);
  const primaryEnemy = buildEnemyCombatUnit(monster, isNightAmbush);
  const extraEnemies = (config.extraMonsterIds ?? []).map((id) =>
    buildEnemyCombatUnit(getMonsterById(id), isNightAmbush),
  );
  const enemies: EnemyCombatState[] = [primaryEnemy, ...extraEnemies];
  const nextEnemyIntents = enemies.map((e) =>
    buildEnemyIntentPreview(player, e, getMonsterById(e.monsterId)),
  );
  const enemy = enemies[0];
  const nextEnemyIntent = nextEnemyIntents[0]!;

  const nightSuffix = isNightAmbush ? '（🌙 深夜险境：敌方攻速小幅提升，稀有掉落概率 +10%）' : '';
  const fatigueSuffix = config.isFatigued ? '（⚠️ 精力枯竭：开战初始星素下降）' : '';
  const startMessage =
    enemies.length > 1
      ? `遭遇 ${enemies.length} 名敌手：${enemies.map((e) => `${e.name}(HP ${e.maxHp})`).join(' 与 ')}！首要目标下回合意图：${nextEnemyIntent.label}。${nightSuffix}${fatigueSuffix}`
      : `遭遇 ${monster.name}（${monster.nicheLabel}，HP ${monster.stats.hp}${monster.initialArmorStacks > 0 ? `，护甲 ${monster.initialArmorStacks} 层` : ''}）！下回合意图：${nextEnemyIntent.label}。${nightSuffix}${fatigueSuffix}`;

  const startEvent: FactEvent = {
    turn: 1,
    type: 'COMBAT_STARTED',
    actor: 'SYSTEM',
    message: startMessage,
    payload: {
      classId: player.classId,
      level: player.level,
      monsterId: monster.id,
      enemyIds: enemies.map((e) => e.monsterId),
      initialArmorStacks: monster.initialArmorStacks,
      nextIntentId: nextEnemyIntent.intentId,
      isNightAmbush,
    },
  };

  return {
    turn: 1,
    status: 'ONGOING',
    player,
    enemy,
    enemies,
    activeDomain: null,
    activeConstruct: null,
    nextEnemyIntent,
    nextEnemyIntents,
    selectedTargetIndex: 0,
    companionId: config.companionId ?? null,
    triggeredBreakKill: false,
    totalBreaksTriggered: 0,
    defeatRescue: null,
    isNightAmbush,
    log: [startEvent],
  };
}

/**
 * 校验某动作在当前战斗状态下是否合法。
 */
export function canExecuteAction(state: CombatState, action: CombatAction): ActionValidationResult {
  if (state.status !== 'ONGOING') {
    return { ok: false, reason: '战斗已经结束。' };
  }

  if (state.player.chanting) {
    if (action.type === 'RELEASE_CHANT') {
      return { ok: true };
    }
    if (action.type === 'USE_SKILL' && action.skillId === state.player.chanting.skillId) {
      return { ok: true };
    }
    return {
      ok: false,
      reason: `正在咏唱「${state.player.chanting.skillName}」，本回合需释放咏唱。`,
    };
  }

  if (action.type === 'RELEASE_CHANT') {
    return { ok: false, reason: '当前没有可释放的咏唱技能。' };
  }

  if (action.type === 'USE_CONSUMABLE') {
    const consumable = getConsumableById(action.consumableId);
    if (!consumable.usableInCombat) {
      return { ok: false, reason: `「${consumable.name}」无法在战斗中使用。` };
    }
    const count = state.player.consumables[action.consumableId] ?? 0;
    if (count <= 0) {
      return { ok: false, reason: `「${consumable.name}」库存不足。` };
    }
    return { ok: true };
  }

  const cls = getClassById(state.player.classId);
  if (!cls.skillIds.includes(action.skillId)) {
    return { ok: false, reason: `当前职业「${cls.name}」未掌握该技能。` };
  }
  const skill = getSkillById(action.skillId);

  if (skill.consumesShieldAsTrueDamage && state.player.shield <= 0) {
    return {
      ok: false,
      reason: '当前护盾值为 0，无法发动「铁壁突进」（开启「迎击架势」触发反击可凝聚铁壁护盾）。',
    };
  }

  if (action.useReagent && skill.optionalReagent) {
    const available = state.player.reagents[skill.optionalReagent.materialId] ?? 0;
    if (available < skill.optionalReagent.qty) {
      const mat = getMaterialById(skill.optionalReagent.materialId);
      return { ok: false, reason: `附魔试剂「${mat.name}」数量不足。` };
    }
    return { ok: true };
  }

  if (state.player.ether < skill.etherCost) {
    return {
      ok: false,
      reason: `星素不足（需要 ${skill.etherCost}，当前 ${state.player.ether}）。`,
    };
  }

  return { ok: true };
}

/**
 * 纯函数执行一个完整战斗回合：(State, Action, RNG) -> (NewState, NextRng, FactEvents)。
 */
export function resolveCombatTurn(
  state: CombatState,
  action: CombatAction,
  rng: RngState,
  rules: CombatRulesData = COMBAT_RULES_DATA,
): CombatStepResult {
  const validation = canExecuteAction(state, action);
  if (!validation.ok) {
    throw new Error(validation.reason ?? 'Invalid combat action');
  }

  const enemies: MutableEnemy[] =
    state.enemies && state.enemies.length > 1
      ? state.enemies.map((e) => cloneEnemy(e))
      : [cloneEnemy(state.enemy)];
  let targetIdx =
    (action.type === 'USE_SKILL' || action.type === 'RELEASE_CHANT') &&
    action.targetIndex !== undefined
      ? Math.max(0, Math.min(enemies.length - 1, Math.floor(action.targetIndex)))
      : Math.max(0, Math.min(enemies.length - 1, state.selectedTargetIndex ?? 0));
  if (enemies[targetIdx] && enemies[targetIdx].hp <= 0) {
    const aliveIdx = enemies.findIndex((e) => e.hp > 0);
    if (aliveIdx >= 0) targetIdx = aliveIdx;
  }

  let activeIdx = targetIdx;
  let enemy = enemies[activeIdx]!;
  let monster = getMonsterById(enemy.monsterId);
  const selectEnemyContext = (idx: number) => {
    activeIdx = idx;
    enemy = enemies[idx]!;
    monster = getMonsterById(enemy.monsterId);
  };

  const turn = state.turn;
  const player = clonePlayer(state.player);
  let activeDomain: ActiveDomain | null = state.activeDomain ? { ...state.activeDomain } : null;
  let activeConstruct: ActiveConstruct | null = state.activeConstruct
    ? { ...state.activeConstruct }
    : null;
  let status = state.status;
  let triggeredBreakKill = state.triggeredBreakKill;
  let totalBreaksTriggered = state.totalBreaksTriggered;
  let defeatRescue = state.defeatRescue;
  let currentRng = rng;
  const events: FactEvent[] = [];

  const enemyActedFlags = enemies.map(() => false);
  const enemyInterruptedFlags = enemies.map(() => false);
  const fallenNotified = enemies.map((e) => e.hp <= 0);

  const pushEvent = (event: Omit<FactEvent, 'turn'>) => {
    events.push({ turn, ...event });
  };

  const maxPlayerShield = Math.max(100, Math.round(player.maxHp * 0.85));
  const shieldPowerRatio = player.rolledModifiers?.shieldPowerRatio ?? 0;
  const addPlayerShield = (amount: number): number => {
    if (amount <= 0) return 0;
    const boosted = shieldPowerRatio > 0 ? Math.max(1, Math.round(amount * (1 + shieldPowerRatio))) : amount;
    const before = player.shield;
    player.shield = Math.min(maxPlayerShield, before + boosted);
    return player.shield - before;
  };

  const applyEnemyDot = (newDot: ActiveDot, message: string) => {
    // 防低伤覆盖高伤：若目标已有更高单跳伤害的腐蚀，则仅在同源或伤害 >= 原值时覆盖/刷新
    if (
      enemy.dot &&
      enemy.dot.remainingTurns > 0 &&
      enemy.dot.sourceSkillId !== newDot.sourceSkillId &&
      newDot.damagePerTurn < enemy.dot.damagePerTurn
    ) {
      return;
    }
    enemy.dot = newDot;
    pushEvent({
      type: 'DEBUFF_APPLIED',
      actor: 'PLAYER',
      message,
      payload: {
        target: 'ENEMY',
        debuff: 'ACID_DOT',
        damagePerTurn: newDot.damagePerTurn,
        duration: newDot.remainingTurns,
      },
    });
  };

  const tryInterruptEnemyCharge = (viaArmorBreak: boolean) => {
    if (!rules.armorBreak.interruptsEnemyCharge) return;
    const currentIntent = getCurrentEnemyIntent(enemy, monster);
    const prefix = viaArmorBreak ? '⚡ 破防' : '⚡ 破甲震荡';
    if (enemy.isCharged && enemy.chargedInterruptible) {
      enemy.isCharged = false;
      enemy.chargedInterruptible = false;
      if (!enemyActedFlags[activeIdx]) {
        enemyInterruptedFlags[activeIdx] = true;
        enemy.intentIndex = advanceIntentIndex(enemy.intentIndex, 1, monster.intentPattern.length);
        pushEvent({
          type: 'ENEMY_CHARGE_INTERRUPTED',
          actor: 'PLAYER',
          message: `${prefix}打断了 ${enemy.name} 的蓄力招式「${currentIntent.label}」！`,
          payload: {
            interruptedIntentId: currentIntent.id,
            interruptedIntentLabel: currentIntent.label,
          },
        });
      } else {
        const upcomingRelease = getCurrentEnemyIntent(enemy, monster);
        enemy.intentIndex = advanceIntentIndex(enemy.intentIndex, 1, monster.intentPattern.length);
        pushEvent({
          type: 'ENEMY_CHARGE_INTERRUPTED',
          actor: 'PLAYER',
          message: `${prefix}震散了 ${enemy.name} 的蓄力，取消了「${upcomingRelease.label}」！`,
          payload: {
            interruptedIntentId: upcomingRelease.id,
            interruptedIntentLabel: upcomingRelease.label,
          },
        });
      }
    } else if (
      !enemyActedFlags[activeIdx] &&
      currentIntent.type === 'CHARGE' &&
      (currentIntent.interruptible ?? true)
    ) {
      enemyInterruptedFlags[activeIdx] = true;
      enemy.isCharged = false;
      enemy.chargedInterruptible = false;
      const nextIdx = advanceIntentIndex(enemy.intentIndex, 1, monster.intentPattern.length);
      const nextIntent = monster.intentPattern[nextIdx];
      const skipSteps =
        nextIntent &&
        (nextIntent.type === 'HEAL' ||
          nextIntent.type === 'HEAVY_ATTACK' ||
          nextIntent.type === 'DEBUFF_ATTACK')
          ? 2
          : 1;
      enemy.intentIndex = advanceIntentIndex(
        enemy.intentIndex,
        skipSteps,
        monster.intentPattern.length,
      );
      pushEvent({
        type: 'ENEMY_CHARGE_INTERRUPTED',
        actor: 'PLAYER',
        message: `${prefix}直接打断了 ${enemy.name} 的蓄力意图「${currentIntent.label}」！`,
        payload: {
          interruptedIntentId: currentIntent.id,
          interruptedIntentLabel: currentIntent.label,
        },
      });
    }
  };

  const applyArmorBreakToEnemy = (breakAmount: number, sourceName: string): boolean => {
    if (breakAmount <= 0) {
      return false;
    }

    // 关键修复：若目标护甲已为 0（已裸露弱点），带 [破甲] 的招式仍可直接震荡打断蓄力！
    if (enemy.armorStacks <= 0) {
      tryInterruptEnemyCharge(false);
      return false;
    }

    const before = enemy.armorStacks;
    const after = Math.max(0, before - breakAmount);
    enemy.armorStacks = after;

    pushEvent({
      type: 'ARMOR_REDUCED',
      actor: 'PLAYER',
      message: `${sourceName} 削减了 ${enemy.name} ${before - after} 层护甲（剩余 ${after} 层）。`,
      payload: {
        sourceName,
        reduced: before - after,
        armorBefore: before,
        armorAfter: after,
      },
    });

    if (before > 0 && after === 0) {
      enemy.brokenTurns = rules.armorBreak.brokenDurationTurns;
      enemy.brokenJustApplied = true;
      totalBreaksTriggered += 1;

      pushEvent({
        type: 'ARMOR_BROKEN',
        actor: 'PLAYER',
        message: `💥 护甲归零！${enemy.name} 陷入「破防」状态（持续 ${rules.armorBreak.brokenDurationTurns} 回合，受到伤害 +${Math.round(rules.armorBreak.brokenBonusDamageRatio * 100)}%）！`,
        payload: {
          monsterId: enemy.monsterId,
          brokenDurationTurns: rules.armorBreak.brokenDurationTurns,
          bonusDamageRatio: rules.armorBreak.brokenBonusDamageRatio,
        },
      });

      tryInterruptEnemyCharge(true);
      return true;
    }

    return false;
  };

  const checkEnemyDefeated = (brokeOnThisHit: boolean) => {
    if (enemy.hp <= 0 && status === 'ONGOING') {
      enemy.hp = 0;
      if (!enemy.fled && !enemy.wasBreakKilled && (brokeOnThisHit || enemy.brokenTurns > 0)) {
        enemy.wasBreakKilled = true;
      }
      const allGone = enemies.every((e) => e.hp <= 0 || e.fled);
      if (allGone) {
        const defeatedList = enemies.filter((e) => !e.fled);
        if (defeatedList.length === 0) {
          status = 'ENEMY_FLED';
        } else {
          status = 'VICTORY';
          triggeredBreakKill = defeatedList.some((e) => e.wasBreakKilled);
          const defeatedNames = defeatedList.map((e) => e.name).join(' 与 ');
          pushEvent({
            type: 'COMBAT_VICTORY',
            actor: 'SYSTEM',
            message: `🏆 击败了 ${defeatedNames}！${triggeredBreakKill ? '（触发「破防击杀」，Slot B 移除空槽！）' : ''}`,
            payload: {
              monsterId: defeatedList[0]!.monsterId,
              monsterIds: defeatedList.map((e) => e.monsterId),
              triggeredBreakKill,
              totalBreaksTriggered,
              turns: turn,
            },
          });
        }
      } else if (!fallenNotified[activeIdx]) {
        fallenNotified[activeIdx] = true;
        pushEvent({
          type: 'DAMAGE_DEALT',
          actor: 'SYSTEM',
          message: `💀 ${enemy.name} 已被击倒！继续应对剩余敌手！`,
          payload: { monsterId: enemy.monsterId, targetDefeated: true, targetIndex: activeIdx },
        });
      }
    }
  };

  const resolvePlayerHitOnEnemy = (
    skill: SkillData,
    options: {
      isCounter?: boolean;
      overrideMultiplier?: number;
      overrideArmorBreak?: number;
      hitIndex?: number;
      totalHits?: number;
    } = {},
  ) => {
    if (enemy.hp <= 0 || status !== 'ONGOING') {
      return;
    }

    const isCounter = options.isCounter ?? false;
    const isBasic = !isCounter && isBasicAttackSkill(skill);
    const hasActiveEnchant = player.enchant !== null;

    // 1. 噬矿地鼠钻地规避检查：仅规避未附魔的普通物理攻击；法术/真实伤害/附魔攻击/破甲技能可克制
    if (enemy.burrowed) {
      const canBypassBurrow =
        skill.damageType === 'MAGICAL' ||
        skill.damageType === 'TRUE' ||
        hasActiveEnchant ||
        skill.tags.includes('ARMOR_BREAK') ||
        !isBasic;

      if (!canBypassBurrow) {
        enemy.burrowed = false;
        pushEvent({
          type: 'ATTACK_EVADED',
          actor: 'ENEMY',
          message: `${enemy.name} 钻在矿渣下规避了「${skill.name}」，并趁机钻出地面！（可用 [附魔]、[领域] 或法术克制）`,
          payload: {
            reason: 'BURROW',
            skillId: skill.id,
          },
        });
        return;
      } else {
        enemy.burrowed = false;
        pushEvent({
          type: 'ENEMY_EMERGED',
          actor: 'PLAYER',
          message: `「${skill.name}」有效克制了钻地状态，将 ${enemy.name} 逼出矿渣！`,
          payload: {
            reason: hasActiveEnchant ? 'ENCHANT_COUNTER' : 'SKILL_COUNTER',
            skillId: skill.id,
          },
        });
      }
    }

    // 2. 长耳岩兔高敏捷闪避判定（疾风连射 guaranteedHitLowArmor / 法术 / 真实伤害 / 破防 必中）
    if (
      monster.traits.includes('HIGH_SPEED') &&
      skill.damageType === 'PHYSICAL' &&
      !skill.guaranteedHitLowArmor &&
      enemy.brokenTurns <= 0
    ) {
      const [evaded, nextRng] = rollChance(currentRng, HIGH_SPEED_EVADE_CHANCE);
      currentRng = nextRng;
      if (evaded) {
        pushEvent({
          type: 'ATTACK_EVADED',
          actor: 'ENEMY',
          message: `💨 ${enemy.name} 身法敏捷，闪避了本次「${skill.name}」！（目标为高敏捷魔物，可尝试必中/高命中技能如「疾风连射」、法术/真实伤害，或破防后攻击）`,
          payload: {
            reason: 'HIGH_SPEED',
            skillId: skill.id,
          },
        });
        return;
      }
    }

    // 3. 计算破甲层数
    let armorBreakAmount = options.overrideArmorBreak ?? (skill.armorBreak ?? 0);
    if (!isCounter && skill.tags.includes('ARMOR_BREAK')) {
      if (
        hasAffix(player, 'affix_extra_armor_break') ||
        hasAffix(player, 'affix_starsteel_bastion') ||
        hasAffix(player, 'affix_rime_breaker')
      ) {
        armorBreakAmount += 1;
      }
      const rolledBreak = player.rolledModifiers?.armorBreakBonus ?? 0;
      if (rolledBreak > 0) {
        armorBreakAmount += rolledBreak;
      }
    }
    if (
      !isCounter &&
      skill.tags.includes('ARMOR_BREAK') &&
      (hasAffix(player, 'affix_starsteel_bastion') || hasAffix(player, 'affix_rime_breaker')) &&
      (options.hitIndex ?? 0) === 0
    ) {
      const isRime = hasAffix(player, 'affix_rime_breaker');
      const shieldReq = isRime ? 14 : 10;
      const gained = addPlayerShield(shieldReq);
      const weaponName = findEquippedNameByAffix(
        player,
        ['affix_rime_breaker', 'affix_starsteel_bastion'],
        isRime ? '霜牙破冰戟' : '星钢破阵大剑',
      );
      if (gained > 0) {
        pushEvent({
          type: 'SHIELD_GAINED',
          actor: 'PLAYER',
          message: `🛡️ 「${weaponName}」共鸣，凝聚 ${gained} 点铁壁护盾（当前护盾 ${player.shield}）。`,
          payload: {
            amount: gained,
            shieldAfter: player.shield,
            source: isRime ? 'affix_rime_breaker' : 'affix_starsteel_bastion',
          },
        });
      }
    }
    if (isBasic && player.enchant?.effect.basicAttackArmorBreak) {
      armorBreakAmount += player.enchant.effect.basicAttackArmorBreak;
    }
    // 星陨大贤者被动「超新星回响」：消耗星素的法术爆发额外破甲
    if (!isCounter && skill.damageType === 'MAGICAL' && skill.etherCost > 0) {
      const magicBreakBonus = player.passives.reduce(
        (sum, p) => sum + (p.magicBurstArmorBreakBonus ?? 0),
        0,
      );
      armorBreakAmount += magicBreakBonus;
    }

    // 4. 计算伤害
    const wasAlreadyBroken = enemy.brokenTurns > 0;
    let finalDamage = 0;
    let isCrit = false;
    let consumedShield = 0;

    if (skill.consumesShieldAsTrueDamage) {
      consumedShield = Math.max(0, player.shield);
      finalDamage = Math.max(1, consumedShield);
      player.shield = 0;
    } else if (skill.damageType === 'TRUE') {
      const mult = options.overrideMultiplier ?? skill.powerMultiplier ?? 1.0;
      finalDamage = Math.max(1, Math.round(player.atk * mult));
    } else {
      const mult = options.overrideMultiplier ?? skill.powerMultiplier ?? 1.0;
      const offenseStat = skill.damageType === 'MAGICAL' ? player.matk : player.atk;

      let defReduction = 0;
      if (skill.damageType === 'MAGICAL') {
        const magicDefFactor = skill.ignoresPhysicalArmor ? 0.25 : 0.35;
        defReduction = enemy.def * magicDefFactor;
      } else {
        const extraIgnore = skill.tags.includes('ARMOR_BREAK')
          ? hasAffix(player, 'affix_glacier_snipe')
            ? 0.3
            : hasAffix(player, 'affix_starfall_pierce')
              ? 0.25
              : 0
          : 0;
        const passiveIgnore = player.passives.reduce(
          (sum, p) => sum + (p.ignoreDefBonusRatio ?? 0),
          0,
        );
        const effectiveIgnore = Math.min(1, (skill.ignoreDefRatio ?? 0) + extraIgnore + passiveIgnore);
        const effectiveEnemyDef = enemy.def * (1 - effectiveIgnore);
        defReduction = effectiveEnemyDef * 0.5;
      }

      let base = Math.max(1, offenseStat * mult - defReduction);

      // 物理攻击受未破防护甲层数减伤；法术（ignoresPhysicalArmor）无视护甲减伤
      if (skill.damageType === 'PHYSICAL' && enemy.armorStacks > 0 && !skill.ignoresPhysicalArmor) {
        const armorMitigation = Math.min(
          MAX_ARMOR_PHYSICAL_MITIGATION,
          enemy.armorStacks * ARMOR_STACK_PHYSICAL_MITIGATION,
        );
        base *= 1 - armorMitigation;
      }

      // 重装破阵骑士被动「重铠威压」：持有护盾期间物理攻击伤害额外加成
      if (skill.damageType === 'PHYSICAL' && player.shield > 0) {
        const shieldDmgRatio = player.passives.reduce(
          (sum, p) => sum + (p.shieldedDamageBonusRatio ?? 0),
          0,
        );
        if (shieldDmgRatio > 0) {
          base *= 1 + shieldDmgRatio;
        }
      }

      // 猩红剑圣被动「绝命剑心」+ 绯红赤铁太刀词缀：敌方低血量时触发残血处决增伤
      const enemyHpRatio = enemy.hp / Math.max(1, enemy.maxHp);
      for (const p of player.passives) {
        if (
          p.executeThresholdRatio &&
          p.executeBonusDamageRatio &&
          enemyHpRatio < p.executeThresholdRatio
        ) {
          base *= 1 + p.executeBonusDamageRatio;
        }
      }
      if (skill.damageType === 'PHYSICAL' && hasAffix(player, 'affix_crimson_edge') && enemyHpRatio < 0.5) {
        base *= 1.15;
      }

      // 星陨大贤者被动「超新星回响」+ 霜星秘典法杖/霜星星盘圣徽：耗蓝技能增伤
      if (skill.damageType === 'MAGICAL' && skill.etherCost > 0) {
        const magicBurstRatio = player.passives.reduce(
          (sum, p) => sum + (p.magicBurstBonusRatio ?? 0),
          0,
        );
        if (magicBurstRatio > 0) {
          base *= 1 + magicBurstRatio;
        }
        if (hasAffix(player, 'affix_froststar_cataclysm')) {
          base *= 1.15;
        }
      }
      if (skill.etherCost > 0 && hasAffix(player, 'affix_astrolabe_harmony')) {
        base *= 1.1;
      }

      // 构装联动技能（如「过载星爆」）：场上存在炮台时获得高额伤害加成
      if (skill.constructSynergyBonusRatio && activeConstruct && activeConstruct.remainingTurns > 0) {
        base *= 1 + skill.constructSynergyBonusRatio;
      }

      // 目标处于破防状态：受 combat_rules.json brokenBonusDamageRatio (+35%) 易伤 + 装备词条趁虚加成
      const hasPredatorMark = player.passives.some((p) => p.id === 'passive_predator_mark');
      if (wasAlreadyBroken) {
        base *= 1 + rules.armorBreak.brokenBonusDamageRatio;
        if (skill.brokenTargetBonusRatio) {
          base *= 1 + skill.brokenTargetBonusRatio;
        }
        if (hasPredatorMark) {
          base *= 1.2;
        }
        if (hasAffix(player, 'affix_rime_breaker')) {
          base *= 1.15;
        }
        const rolledBrokenBonus = player.rolledModifiers?.brokenDamageBonus ?? 0;
        if (rolledBrokenBonus > 0) {
          base *= 1 + rolledBrokenBonus;
        }
      }

      // 暴击判定（首击暴击 / 破防印记 / 绝命剑心 / 装备暴击词缀 / 通用随机暴击词条 / 断罪居合残血必暴）
      let critChance = BASE_CRIT_CHANCE + (player.rolledModifiers?.critChanceBonus ?? 0);
      if (skill.damageType === 'PHYSICAL') {
        critChance += player.passives.reduce((sum, p) => sum + (p.flatCritBonus ?? 0), 0);
        if (hasAffix(player, 'affix_hunter_focus')) critChance += 0.08;
        if (hasAffix(player, 'affix_crimson_edge')) critChance += 0.1;
        if (hasAffix(player, 'affix_frost_frenzy')) critChance += 0.15;
      }
      if (player.openingCritAvailable && turn === 1) {
        critChance += hasAffix(player, 'affix_glacier_snipe') ? 0.3 : OPENING_CRIT_BONUS;
        player.openingCritAvailable = false;
      }
      if (wasAlreadyBroken && hasPredatorMark) {
        critChance += 0.25;
      }
      if (skill.executeCritThresholdRatio && enemyHpRatio < skill.executeCritThresholdRatio) {
        critChance = 1;
      }
      const [critHit, rngAfterCrit] = rollChance(currentRng, Math.min(1, critChance));
      currentRng = rngAfterCrit;
      if (critHit) {
        isCrit = true;
        base *= CRIT_MULTIPLIER + (player.rolledModifiers?.critDamageBonus ?? 0);
      }

      // 确定性 RNG 浮动（0.95 ~ 1.05）
      const [variance, rngAfterVar] = nextRangeFloat(
        currentRng,
        DAMAGE_VARIANCE_MIN,
        DAMAGE_VARIANCE_MAX,
      );
      currentRng = rngAfterVar;

      finalDamage = Math.max(1, Math.round(base * variance));
    }

    enemy.hp = Math.max(0, enemy.hp - finalDamage);

    const hitSuffix =
      options.totalHits && options.totalHits > 1
        ? `（第 ${(options.hitIndex ?? 0) + 1}/${options.totalHits} 击）`
        : '';

    const damageMessage = skill.consumesShieldAsTrueDamage
      ? `🛡️ 「${skill.name}」消耗自身 ${consumedShield} 点护盾，对 ${enemy.name} 造成 ${finalDamage} 点真实破甲伤害！`
      : `${isCounter ? '反击' : '「' + skill.name + '」'}${hitSuffix} 对 ${enemy.name} 造成 ${finalDamage} 点${skill.damageType === 'MAGICAL' ? '法术' : skill.damageType === 'TRUE' ? '真实' : '物理'}伤害${isCrit ? '（暴击！）' : ''}${wasAlreadyBroken ? '（破防易伤）' : ''}。`;

    pushEvent({
      type: 'DAMAGE_DEALT',
      actor: 'PLAYER',
      message: damageMessage,
      payload: {
        skillId: skill.id,
        damage: finalDamage,
        damageType: skill.damageType,
        isCrit,
        isCounter,
        wasBroken: wasAlreadyBroken,
        enemyHpAfter: enemy.hp,
        ...(skill.consumesShieldAsTrueDamage
          ? { consumedShield, playerShieldAfter: player.shield }
          : {}),
      },
    });

    // 4b. 生命汲取：被动「剑意嗜血」+ 寒霜绯刃词缀（物理）+ 装备随机词条「嗜血」（全伤害生效）
    if (finalDamage > 0 && player.hp < player.maxHp) {
      const passiveLifesteal =
        skill.damageType === 'PHYSICAL'
          ? player.passives.reduce((sum, p) => sum + (p.lifestealRatio ?? 0), 0)
          : 0;
      const affixLifesteal =
        skill.damageType === 'PHYSICAL' && hasAffix(player, 'affix_frost_frenzy') ? 0.08 : 0;
      const rolledLifesteal = player.rolledModifiers?.lifestealRatio ?? 0;
      const lifestealRatio = Math.min(0.35, passiveLifesteal + affixLifesteal + rolledLifesteal);
      if (lifestealRatio > 0) {
        const healAmt = Math.max(1, Math.round(finalDamage * lifestealRatio));
        const beforeHp = player.hp;
        player.hp = Math.min(player.maxHp, player.hp + healAmt);
        const actualHeal = player.hp - beforeHp;
        if (actualHeal > 0) {
          const sourceLabel =
            passiveLifesteal > 0
              ? '「剑意嗜血」'
              : affixLifesteal > 0
                ? '「寒霜绯刃」'
                : '「装备嗜血」';
          pushEvent({
            type: 'HEAL_APPLIED',
            actor: 'PLAYER',
            message: `🩸 ${sourceLabel}汲取生命，回复 ${actualHeal} 点生命（当前 ${player.hp}/${player.maxHp}）。`,
            payload: {
              healed: actualHeal,
              playerHpAfter: player.hp,
              source:
                passiveLifesteal > 0
                  ? 'passive_crimson_lifesteal'
                  : affixLifesteal > 0
                    ? 'affix_frost_frenzy'
                    : 'mod_lifesteal',
            },
          });
        }
      }
    }

    // 4c. 技能直接施加持续腐蚀（如幽林陷阵师「蚀骨毒雨」）
    if (skill.directDotDamage && skill.directDotTurns && enemy.hp > 0 && (options.hitIndex ?? 0) === 0) {
      applyEnemyDot(
        {
          sourceSkillId: skill.id,
          sourceName: skill.name,
          damagePerTurn: skill.directDotDamage,
          remainingTurns: skill.directDotTurns,
        },
        `🧪 「${skill.name}」令 ${enemy.name} 陷入剧毒腐蚀（每回合基础 ${skill.directDotDamage} 伤害，持续 ${skill.directDotTurns} 回合）！`,
      );
    }

    // 5. 结算破甲（只在最后一次命中或每次技能命中时结算：多段技能若带 armorBreak 只在第一段结算）
    let brokeOnThisHit = false;
    if (armorBreakAmount > 0 && (options.hitIndex ?? 0) === 0) {
      const passiveCounterName = player.passives.find(
        (p) => p.trigger === 'ON_COUNTER_SUCCESS',
      )?.name;
      brokeOnThisHit = applyArmorBreakToEnemy(
        armorBreakAmount,
        isCounter
          ? passiveCounterName
            ? `「${passiveCounterName}」（反击）`
            : `${skill.name}（反击）`
          : `「${skill.name}」`,
      );
      if (brokeOnThisHit && skill.onBreakEtherGain && player.ether < player.maxEther) {
        const beforeEther = player.ether;
        player.ether = Math.min(player.maxEther, player.ether + skill.onBreakEtherGain);
        const actualGain = player.ether - beforeEther;
        if (actualGain > 0) {
          pushEvent({
            type: 'ETHER_CHANGED',
            actor: 'PLAYER',
            message: `✦ 「${skill.name}」破甲回响回复 ${actualGain} 点星素！`,
            payload: { delta: actualGain, etherAfter: player.ether, source: skill.id },
          });
        }
      }
    }

    // 5b. 构装延续效果（如「过载星爆」在炮台存在时延长炮台持续回合）
    if (
      skill.constructExtendTurns &&
      activeConstruct &&
      activeConstruct.remainingTurns > 0 &&
      (options.hitIndex ?? 0) === 0
    ) {
      activeConstruct = {
        ...activeConstruct,
        remainingTurns: activeConstruct.remainingTurns + skill.constructExtendTurns,
      };
      pushEvent({
        type: 'CONSTRUCT_DEPLOYED',
        actor: 'PLAYER',
        message: `⚙️ 「${skill.name}」过载充能，使「${activeConstruct.skillName}」持续回合延长 +${skill.constructExtendTurns}（剩余 ${activeConstruct.remainingTurns} 回合）！`,
        payload: {
          skillId: activeConstruct.skillId,
          extendedBySkillId: skill.id,
          remainingTurns: activeConstruct.remainingTurns,
        },
      });
    }

    // 6. 附魔附加效果（星苔回能 / 酸液涂箭持续腐蚀 DoT）
    if (player.enchant && !isCounter && (options.hitIndex ?? 0) === 0) {
      if (isBasic && player.enchant.effect.basicAttackEtherRestore) {
        const gain = player.enchant.effect.basicAttackEtherRestore;
        const beforeEther = player.ether;
        player.ether = Math.min(player.maxEther, player.ether + gain);
        const actualGain = player.ether - beforeEther;
        if (actualGain > 0) {
          pushEvent({
            type: 'ETHER_CHANGED',
            actor: 'PLAYER',
            message: `「${player.enchant.skillName}」共鸣回复了 ${actualGain} 点星素。`,
            payload: { delta: actualGain, etherAfter: player.ether, source: player.enchant.skillId },
          });
        }
      }
      if (
        player.enchant.effect.applyDotDamage &&
        player.enchant.effect.applyDotTurns &&
        enemy.hp > 0
      ) {
        applyEnemyDot(
          {
            sourceSkillId: player.enchant.skillId,
            sourceName: player.enchant.skillName,
            damagePerTurn: player.enchant.effect.applyDotDamage,
            remainingTurns: player.enchant.effect.applyDotTurns,
          },
          `「${player.enchant.skillName}」使 ${enemy.name} 陷入腐蚀掉血（每回合 ${player.enchant.effect.applyDotDamage} 伤害，持续 ${player.enchant.effect.applyDotTurns} 回合）。`,
        );
      }
    }

    checkEnemyDefeated(brokeOnThisHit);
  };

  const executePlayerAction = () => {
    if (status !== 'ONGOING') {
      return;
    }

    // A. 释放已完成的咏唱
    if (action.type === 'RELEASE_CHANT' || player.chanting) {
      const chant = player.chanting!;
      const skill = getSkillById(chant.skillId);
      player.chanting = null;

      pushEvent({
        type: 'CHANT_RELEASED',
        actor: 'PLAYER',
        message: `✨ 咏唱完成！优先释放「${skill.name}」！`,
        payload: {
          skillId: skill.id,
          skillName: skill.name,
        },
      });

      const hits = skill.hitCount ?? 1;
      const targets = skill.aoe
        ? enemies.map((_, idx) => idx).filter((idx) => enemies[idx].hp > 0)
        : [targetIdx];
      for (const tIdx of targets) {
        selectEnemyContext(tIdx);
        for (let i = 0; i < hits; i += 1) {
          resolvePlayerHitOnEnemy(skill, { hitIndex: i, totalHits: hits });
          if (status !== 'ONGOING') break;
        }
        if (status !== 'ONGOING') break;
      }
      const nextAlive = enemies.findIndex((e) => e.hp > 0);
      if (nextAlive >= 0) selectEnemyContext(nextAlive);
      return;
    }

    // B. 使用消耗品
    if (action.type === 'USE_CONSUMABLE') {
      const consumable = getConsumableById(action.consumableId);
      player.consumables[consumable.id] = Math.max(0, (player.consumables[consumable.id] ?? 0) - 1);

      if (consumable.effect.type === 'HEAL_HP') {
        const before = player.hp;
        player.hp = Math.min(player.maxHp, player.hp + consumable.effect.amount);
        const healed = player.hp - before;
        pushEvent({
          type: 'CONSUMABLE_USED',
          actor: 'PLAYER',
          message: `使用了「${consumable.name}」，恢复了 ${healed} 点生命值（当前 ${player.hp}/${player.maxHp}）。`,
          payload: {
            consumableId: consumable.id,
            effectType: consumable.effect.type,
            amount: healed,
            hpAfter: player.hp,
          },
        });
      } else if (consumable.effect.type === 'RESTORE_ETHER') {
        const before = player.ether;
        player.ether = Math.min(player.maxEther, player.ether + consumable.effect.amount);
        const restored = player.ether - before;
        pushEvent({
          type: 'CONSUMABLE_USED',
          actor: 'PLAYER',
          message: `饮用了「${consumable.name}」，回复了 ${restored} 点星素（当前 ${player.ether}/${player.maxEther}）。`,
          payload: {
            consumableId: consumable.id,
            effectType: consumable.effect.type,
            amount: restored,
            etherAfter: player.ether,
          },
        });
      }
      return;
    }

    // C. 释放技能
    const skill = getSkillById(action.skillId);
    const usedReagent = Boolean(action.useReagent && skill.optionalReagent);
    if (usedReagent && skill.optionalReagent) {
      const matId = skill.optionalReagent.materialId;
      player.reagents[matId] = Math.max(0, (player.reagents[matId] ?? 0) - skill.optionalReagent.qty);
    } else if (skill.etherCost > 0) {
      player.ether = Math.max(0, player.ether - skill.etherCost);
    }

    if (skill.etherGain > 0) {
      player.ether = Math.min(player.maxEther, player.ether + skill.etherGain);
    }

    pushEvent({
      type: 'SKILL_USED',
      actor: 'PLAYER',
      message: `${player.className} 使用了「${skill.name}」${usedReagent ? '（消耗附魔试剂，免星素）' : skill.etherCost > 0 ? `（消耗 ${skill.etherCost} 星素）` : skill.etherGain > 0 ? `（回复 ${skill.etherGain} 星素）` : ''}。`,
      payload: {
        skillId: skill.id,
        skillName: skill.name,
        tags: [...skill.tags],
        etherCost: usedReagent ? 0 : skill.etherCost,
        etherGain: skill.etherGain,
        usedReagent,
      },
    });

    // 1. [咏唱] 技能：本回合进入蓄力态，下回合释放
    if (skill.tags.includes('CHANT') && (skill.chantTurns ?? 1) > 0) {
      player.chanting = {
        skillId: skill.id,
        skillName: skill.name,
        remainingTurns: skill.chantTurns ?? 1,
      };
      pushEvent({
        type: 'CHANT_STARTED',
        actor: 'PLAYER',
        message: `🔮 开始咏唱「${skill.name}」，蓄力 ${player.chanting.remainingTurns} 回合（受重击且护盾被击穿时有 ${Math.round(rules.chant.interruptChanceOnHeavyHit * 100)}% 概率被打断）。`,
        payload: {
          skillId: skill.id,
          chantTurns: player.chanting.remainingTurns,
        },
      });

      const chantShieldPassive = player.passives.find((p) => (p.chantShieldBonus ?? 0) > 0);
      const passiveChantShield = player.passives.reduce(
        (sum, p) => sum + (p.chantShieldBonus ?? 0),
        0,
      );
      if (passiveChantShield > 0) {
        const gained = addPlayerShield(passiveChantShield);
        if (gained > 0) {
          pushEvent({
            type: 'SHIELD_GAINED',
            actor: 'PLAYER',
            message: `✨ 「${chantShieldPassive?.name ?? '星界护壁'}」触发，咏唱时自动展开 ${gained} 点星穹护壁（当前护盾 ${player.shield}）。`,
            payload: {
              amount: gained,
              shieldAfter: player.shield,
              source: chantShieldPassive?.id ?? 'passive_chant_shield',
            },
          });
        }
      }

      if (
        hasAffix(player, 'affix_chant_shield') ||
        hasAffix(player, 'affix_conduit_overcharge') ||
        hasAffix(player, 'affix_froststar_cataclysm')
      ) {
        const isCataclysm = hasAffix(player, 'affix_froststar_cataclysm');
        const isConduit = hasAffix(player, 'affix_conduit_overcharge');
        const shieldReq = isCataclysm ? 24 : isConduit ? 20 : CHANT_SHIELD_AFFIX_VALUE;
        const gained = addPlayerShield(shieldReq);
        const staffName = findEquippedNameByAffix(
          player,
          ['affix_froststar_cataclysm', 'affix_conduit_overcharge', 'affix_chant_shield'],
          '法杖',
        );
        if (gained > 0) {
          pushEvent({
            type: 'SHIELD_GAINED',
            actor: 'PLAYER',
            message: `「${staffName}」共鸣触发，咏唱时获得 ${gained} 点临时护盾（当前护盾 ${player.shield}）。`,
            payload: {
              amount: gained,
              shieldAfter: player.shield,
              source: isCataclysm
                ? 'affix_froststar_cataclysm'
                : isConduit
                  ? 'affix_conduit_overcharge'
                  : 'affix_chant_shield',
            },
          });
        }
      }

      if (hasAffix(player, 'affix_arcane_ward')) {
        const gained = addPlayerShield(14);
        const robeName = findEquippedNameByAffix(player, ['affix_arcane_ward'], '星铁织法袍');
        if (gained > 0) {
          pushEvent({
            type: 'SHIELD_GAINED',
            actor: 'PLAYER',
            message: `🛡️ 「${robeName}」法障触发，咏唱时额外凝聚 ${gained} 点星素护盾（当前护盾 ${player.shield}）。`,
            payload: { amount: gained, shieldAfter: player.shield, source: 'affix_arcane_ward' },
          });
        }
      }
      return;
    }

    // 2. [反击] 技能：进入本回合反击架势（支持附带瞬时铁壁护盾，如「圣盾壁垒」）
    if (skill.tags.includes('COUNTER')) {
      if (skill.selfShieldDefRatio || skill.selfShieldMin) {
        const shieldGain = Math.max(
          skill.selfShieldMin ?? 0,
          Math.round(player.def * (skill.selfShieldDefRatio ?? 0)),
        );
        const gained = addPlayerShield(shieldGain);
        if (gained > 0) {
          pushEvent({
            type: 'SHIELD_GAINED',
            actor: 'PLAYER',
            message: `🛡️ 「${skill.name}」凝聚了 ${gained} 点铁壁护盾（当前护盾 ${player.shield}）！`,
            payload: {
              amount: gained,
              shieldAfter: player.shield,
              source: skill.id,
            },
          });
        }
      }
      const baseReduction = skill.stanceDamageReduction ?? 0.35;
      const bonusReduction = hasAffix(player, 'affix_counter_fortify')
        ? COUNTER_FORTIFY_REDUCTION_BONUS
        : 0;
      const totalReduction = Math.min(MAX_COUNTER_REDUCTION, baseReduction + bonusReduction);
      player.counterStance = {
        skillId: skill.id,
        skillName: skill.name,
        damageReduction: totalReduction,
        counterMultiplier: skill.powerMultiplier ?? 1.1,
      };
      pushEvent({
        type: 'COUNTER_STANCE_ENTERED',
        actor: 'PLAYER',
        message: `🛡️ 进入「${skill.name}」：本回合受物理攻击减伤 ${Math.round(totalReduction * 100)}%，并在受击后立刻免费还击！`,
        payload: {
          skillId: skill.id,
          damageReduction: totalReduction,
          counterMultiplier: player.counterStance.counterMultiplier,
        },
      });
      return;
    }

    // 3. [附魔] 技能：赋予武器持续效果（受护符/圣徽 +1 回合加成）
    if (skill.tags.includes('ENCHANT') && skill.enchantEffect) {
      const baseDuration = skill.enchantDurationTurns ?? rules.enchant.defaultDurationTurns;
      const extended =
        hasAffix(player, 'affix_enchant_extend') || hasAffix(player, 'affix_astrolabe_harmony')
          ? 1
          : 0;
      const totalDuration = baseDuration + extended;
      const amuletName = findEquippedNameByAffix(
        player,
        ['affix_astrolabe_harmony', 'affix_enchant_extend'],
        '共鸣护符',
      );
      player.enchant = {
        skillId: skill.id,
        skillName: skill.name,
        remainingTurns: totalDuration,
        effect: skill.enchantEffect,
        justApplied: true,
      };
      pushEvent({
        type: 'ENCHANT_APPLIED',
        actor: 'PLAYER',
        message: `✨ 武器附魔「${skill.name}」生效，持续 ${totalDuration} 回合${extended > 0 ? `（${amuletName} +1 回合）` : ''}！`,
        payload: {
          skillId: skill.id,
          duration: totalDuration,
          effect: skill.enchantEffect,
        },
      });
      return;
    }

    // 4. [领域] 技能：同时仅存 1 个领域（互斥覆盖），持续 3 回合
    if (skill.tags.includes('DOMAIN') && skill.domainEffect) {
      const duration = skill.domainDurationTurns ?? rules.domain.defaultDurationTurns;
      const previousDomain = activeDomain;
      activeDomain = {
        skillId: skill.id,
        skillName: skill.name,
        remainingTurns: duration,
        effect: skill.domainEffect,
      };

      if (previousDomain && rules.domain.maxActiveDomains <= 1) {
        pushEvent({
          type: 'DOMAIN_REPLACED',
          actor: 'DOMAIN',
          message: `🌐 领域互斥覆盖：「${skill.name}」顶替了原有领域「${previousDomain.skillName}」（持续 ${duration} 回合）！`,
          payload: {
            previousSkillId: previousDomain.skillId,
            previousSkillName: previousDomain.skillName,
            newSkillId: skill.id,
            newSkillName: skill.name,
            duration,
          },
        });
      } else {
        pushEvent({
          type: 'DOMAIN_ACTIVATED',
          actor: 'DOMAIN',
          message: `🌐 展开领域「${skill.name}」，持续 ${duration} 回合！`,
          payload: {
            skillId: skill.id,
            skillName: skill.name,
            duration,
          },
        });
      }

      // 护盾类领域在展开当回合立刻提供首回合护盾；幽林陷阵师「荆棘共生」亦在展开领域时凝聚护盾
      const domainPassiveShield = player.passives.reduce(
        (sum, p) => sum + (p.domainTurnShieldGain ?? 0),
        0,
      );
      const initialDomainShield = (skill.domainEffect.turnStartShieldGain ?? 0) + domainPassiveShield;
      const gainedDomainShield = addPlayerShield(initialDomainShield);
      if (gainedDomainShield > 0) {
        pushEvent({
          type: 'SHIELD_GAINED',
          actor: 'DOMAIN',
          message: `「${skill.name}」为己方凝聚 ${gainedDomainShield} 点领域护盾（当前护盾 ${player.shield}）。`,
          payload: {
            amount: gainedDomainShield,
            shieldAfter: player.shield,
            source: skill.id,
          },
        });
      }

      // 展开瞬间附带破甲的领域（如幽林陷阵师「古森绞杀阵」）
      if (skill.domainDeployArmorBreak && skill.domainDeployArmorBreak > 0 && enemy.hp > 0) {
        const broke = applyArmorBreakToEnemy(skill.domainDeployArmorBreak, `「${skill.name}」`);
        checkEnemyDefeated(broke);
      }
      return;
    }

    // 4b. [构装] 技能：部署持续炮台，每回合结束时自动轰击目标（受地脉构装师「构装障壁」延长基础回合）
    if (skill.tags.includes('CONSTRUCT')) {
      const bonusTurns = player.passives.reduce((sum, p) => sum + (p.constructBonusTurns ?? 0), 0);
      const duration = (skill.constructDurationTurns ?? 3) + bonusTurns;
      const mult = skill.constructDamageMultiplier ?? 0.75;
      const deployShield = (skill.constructDeployShield ?? 0) + (hasAffix(player, 'affix_arcane_ward') ? 14 : 0);
      activeConstruct = {
        skillId: skill.id,
        skillName: skill.name,
        remainingTurns: duration,
        damageMultiplier: mult,
      };
      const gainedConstructShield = addPlayerShield(deployShield);
      if (gainedConstructShield > 0) {
        pushEvent({
          type: 'SHIELD_GAINED',
          actor: 'PLAYER',
          message: `🛡️ 部署「${skill.name}」同时展开 ${gainedConstructShield} 点星素护盾（当前护盾 ${player.shield}）。`,
          payload: { amount: gainedConstructShield, shieldAfter: player.shield, source: skill.id },
        });
      }
      pushEvent({
        type: 'CONSTRUCT_DEPLOYED',
        actor: 'PLAYER',
        message: `⚙️ 「${skill.name}」已架设就绪，将在未来 ${duration} 个回合自动开火追击！`,
        payload: { skillId: skill.id, duration, damageMultiplier: mult },
      });
      return;
    }

    // 5. 直接攻击类技能（含多段与群体 AOE）
    const hitCount = skill.hitCount ?? 1;
    const targets = skill.aoe
      ? enemies.map((_, idx) => idx).filter((idx) => enemies[idx].hp > 0)
      : [targetIdx];
    for (const tIdx of targets) {
      selectEnemyContext(tIdx);
      for (let i = 0; i < hitCount; i += 1) {
        resolvePlayerHitOnEnemy(skill, { hitIndex: i, totalHits: hitCount });
        if (status !== 'ONGOING') {
          break;
        }
      }
      if (status !== 'ONGOING') break;
    }
    const nextAlive = enemies.findIndex((e) => e.hp > 0);
    if (nextAlive >= 0) selectEnemyContext(nextAlive);
  };

  const executeSingleEnemyTurn = () => {
    if (status !== 'ONGOING' || enemy.hp <= 0 || enemyInterruptedFlags[activeIdx]) {
      return;
    }

    enemyActedFlags[activeIdx] = true;

    // 1. 长耳岩兔残血逃跑判定（多目标下仅该单位撤离，不吞掉已击杀敌手）
    if (isFleeWarningActive(enemy, monster)) {
      const [fled, nextRng] = rollChance(currentRng, HARE_FLEE_CHANCE);
      currentRng = nextRng;
      if (fled) {
        const hpBeforeFlee = enemy.hp;
        enemy.fled = true;
        enemy.hp = 0;
        fallenNotified[activeIdx] = true;
        pushEvent({
          type: 'ENEMY_FLED',
          actor: 'ENEMY',
          message: `💨 ${enemy.name} 见伤势过重，一个折返窜入岩缝逃跑了！`,
          payload: {
            monsterId: enemy.monsterId,
            hpRemaining: hpBeforeFlee,
          },
        });
        const allGone = enemies.every((e) => e.hp <= 0 || e.fled);
        if (allGone) {
          const defeatedList = enemies.filter((e) => !e.fled);
          if (defeatedList.length === 0) {
            status = 'ENEMY_FLED';
          } else {
            status = 'VICTORY';
            triggeredBreakKill = defeatedList.some((e) => e.wasBreakKilled);
            pushEvent({
              type: 'COMBAT_VICTORY',
              actor: 'SYSTEM',
              message: `🏆 击败了 ${defeatedList.map((e) => e.name).join(' 与 ')}！`,
              payload: {
                monsterId: defeatedList[0]!.monsterId,
                monsterIds: defeatedList.map((e) => e.monsterId),
                triggeredBreakKill,
                totalBreaksTriggered,
                turns: turn,
              },
            });
          }
        }
        return;
      }
    }

    const intent = getCurrentEnemyIntent(enemy, monster);

    // 若上回合钻地且本回合非钻地，则破土现身
    if (enemy.burrowed && intent.type !== 'BURROW') {
      enemy.burrowed = false;
      pushEvent({
        type: 'ENEMY_EMERGED',
        actor: 'ENEMY',
        message: `${enemy.name} 从矿渣中钻出地面准备行动。`,
        payload: { monsterId: enemy.monsterId },
      });
    }

    // 2. 活跃领域在敌方行动时触发（受幽林陷阵师「荆棘共生」+ 蚀毒棘藤长弓加成）
    if (activeDomain?.effect.enemyActionFixedDamage) {
      const domainDmgBonus =
        player.passives.reduce((sum, p) => sum + (p.domainDamageBonusRatio ?? 0), 0) +
        (hasAffix(player, 'affix_venom_resonance') ? 0.2 : 0);
      const domainDmg = Math.max(
        1,
        Math.round(activeDomain.effect.enemyActionFixedDamage * (1 + domainDmgBonus)),
      );
      enemy.hp = Math.max(0, enemy.hp - domainDmg);
      pushEvent({
        type: 'DOMAIN_TICK',
        actor: 'DOMAIN',
        message: `🌿 领域「${activeDomain.skillName}」刺伤行动中的 ${enemy.name}，造成 ${domainDmg} 点真实伤害！`,
        payload: {
          domainSkillId: activeDomain.skillId,
          damage: domainDmg,
          enemyHpAfter: enemy.hp,
        },
      });
      checkEnemyDefeated(false);
      if (status !== 'ONGOING' || enemy.hp <= 0) {
        return;
      }
    }

    // 记录意图使用次数与冷却（供 maxUses / cooldownTurns 确定性限制）
    enemy.intentUseCounts[intent.id] = (enemy.intentUseCounts[intent.id] ?? 0) + 1;
    if (intent.cooldownTurns && intent.cooldownTurns > 0) {
      enemy.intentCooldowns[intent.id] = intent.cooldownTurns;
    }

    // 3. 结算意图
    switch (intent.type) {
      case 'CHARGE': {
        enemy.isCharged = true;
        enemy.chargedInterruptible = intent.interruptible ?? true;
        pushEvent({
          type: 'ENEMY_CHARGE_STARTED',
          actor: 'ENEMY',
          message: `⚠️ ${enemy.name} 正在蓄力：${intent.label}！`,
          payload: {
            intentId: intent.id,
            interruptible: enemy.chargedInterruptible,
          },
        });
        break;
      }

      case 'HEAL': {
        enemy.isCharged = false;
        enemy.chargedInterruptible = false;
        const healAmt = intent.healAmount ?? 0;
        const beforeHp = enemy.hp;
        enemy.hp = Math.min(enemy.maxHp, enemy.hp + healAmt);
        const actualHeal = enemy.hp - beforeHp;
        pushEvent({
          type: 'HEAL_APPLIED',
          actor: 'ENEMY',
          message: `💚 ${enemy.name} 发动「${intent.label}」，恢复了 ${actualHeal} 点生命值！`,
          payload: {
            intentId: intent.id,
            healed: actualHeal,
            enemyHpAfter: enemy.hp,
          },
        });
        if (intent.armorGain && intent.armorGain > 0 && enemy.brokenTurns <= 0) {
          const armorCap = intent.maxArmorStacks ?? Math.max(2, monster.initialArmorStacks);
          const beforeArmor = enemy.armorStacks;
          enemy.armorStacks = Math.min(armorCap, beforeArmor + intent.armorGain);
          const actualGain = enemy.armorStacks - beforeArmor;
          if (actualGain > 0) {
            pushEvent({
              type: 'ARMOR_GAINED',
              actor: 'ENEMY',
              message: `${enemy.name} 额外凝结了 ${actualGain} 层护甲（当前 ${enemy.armorStacks} 层）。`,
              payload: {
                armorGain: actualGain,
                armorAfter: enemy.armorStacks,
              },
            });
          }
        }
        break;
      }

      case 'BUFF_ARMOR': {
        const gain = intent.armorGain ?? 1;
        const armorCap = intent.maxArmorStacks ?? Math.max(2, monster.initialArmorStacks);
        const beforeArmor = enemy.armorStacks;
        enemy.armorStacks = Math.min(armorCap, beforeArmor + gain);
        const actualGain = enemy.armorStacks - beforeArmor;
        pushEvent({
          type: 'ARMOR_GAINED',
          actor: 'ENEMY',
          message: `🛡️ ${enemy.name} 发动「${intent.label}」，获得 ${actualGain} 层护甲（当前 ${enemy.armorStacks} 层）。`,
          payload: {
            intentId: intent.id,
            armorGain: actualGain,
            armorAfter: enemy.armorStacks,
          },
        });
        break;
      }

      case 'BURROW': {
        enemy.burrowed = true;
        pushEvent({
          type: 'ENEMY_BURROWED',
          actor: 'ENEMY',
          message: `🕳️ ${enemy.name} 发动「${intent.label}」，钻入地下规避下一次普通攻击！`,
          payload: {
            intentId: intent.id,
          },
        });
        break;
      }

      case 'ATTACK':
      case 'HEAVY_ATTACK':
      case 'DEBUFF_ATTACK': {
        enemy.isCharged = false;
        enemy.chargedInterruptible = false;

        const effectiveDef = getEffectivePlayerDef(player);
        const multiplier = intent.damageMultiplier ?? 1.0;
        let attackPower = enemy.atk * multiplier;

        if (monster.traits.includes('TARGETS_LOW_DEF') && effectiveDef <= LOW_DEF_TARGET_THRESHOLD) {
          attackPower *= LOW_DEF_BONUS_MULTIPLIER;
        }

        // 幽林陷阵师被动「腐毒蔓延」：处于腐蚀状态的敌方造成的攻击力降低
        if (enemy.dot && enemy.dot.remainingTurns > 0) {
          const dotAtkRed = player.passives.reduce(
            (sum, p) => sum + (p.dotEnemyAtkReductionRatio ?? 0),
            0,
          );
          if (dotAtkRed > 0) {
            attackPower *= Math.max(0.2, 1 - dotAtkRed);
          }
        }

        const [variance, rngAfterVar] = nextRangeFloat(
          currentRng,
          DAMAGE_VARIANCE_MIN,
          DAMAGE_VARIANCE_MAX,
        );
        currentRng = rngAfterVar;

        let rawDamage = Math.max(1, Math.round((attackPower - effectiveDef * 0.5) * variance));
        const physical = isPhysicalIntent(intent);
        let reducedByCounter = false;

        if (physical && player.counterStance) {
          reducedByCounter = true;
          rawDamage = Math.max(1, Math.round(rawDamage * (1 - player.counterStance.damageReduction)));
        }

        // 重装破阵骑士被动「重铠威压」：持有护盾期间受到伤害额外减免
        if (player.shield > 0) {
          const shieldMit = player.passives.reduce(
            (sum, p) => sum + (p.shieldedDamageReductionRatio ?? 0),
            0,
          );
          if (shieldMit > 0) {
            rawDamage = Math.max(1, Math.round(rawDamage * (1 - Math.min(0.5, shieldMit))));
          }
        }
        // 霜鳞斗篷词缀「极北冰丝护幕」+ 装备随机词条「铁幕」减伤
        const veilMit = hasAffix(player, 'affix_frost_veil') ? 0.08 : 0;
        const rolledMit = Math.min(0.35, player.rolledModifiers?.damageReductionRatio ?? 0);
        const gearMit = Math.min(0.4, veilMit + rolledMit);
        if (gearMit > 0) {
          rawDamage = Math.max(1, Math.round(rawDamage * (1 - gearMit)));
        }

        // 先扣护盾再扣血
        const shieldAbsorbed = Math.min(player.shield, rawDamage);
        player.shield -= shieldAbsorbed;
        const hpDamage = rawDamage - shieldAbsorbed;
        player.hp = Math.max(0, player.hp - hpDamage);

        pushEvent({
          type: 'DAMAGE_DEALT',
          actor: 'ENEMY',
          message: `${enemy.name} 发动「${intent.label}」造成 ${rawDamage} 点伤害${reducedByCounter ? '（反击架势减伤）' : ''}${shieldAbsorbed > 0 ? `（护盾吸收 ${shieldAbsorbed}，生命受创 ${hpDamage}）` : ''}。`,
          payload: {
            intentId: intent.id,
            intentType: intent.type,
            rawDamage,
            shieldAbsorbed,
            hpDamage,
            reducedByCounter,
            playerHpAfter: player.hp,
            playerShieldAfter: player.shield,
          },
        });

        // 检查咏唱重击打断（星陨大贤者被动「星界专注」绝对免疫打断）
        const chantImmune = player.passives.some((p) => p.chantInterruptImmune);
        if (
          player.hp > 0 &&
          player.chanting &&
          hpDamage > 0 &&
          !chantImmune &&
          (intent.type === 'HEAVY_ATTACK' || hpDamage >= Math.ceil(player.maxHp * 0.25))
        ) {
          const [interrupted, rngAfterChant] = rollChance(
            currentRng,
            rules.chant.interruptChanceOnHeavyHit,
          );
          currentRng = rngAfterChant;
          if (interrupted) {
            const interruptedChant = player.chanting;
            player.chanting = null;
            pushEvent({
              type: 'CHANT_INTERRUPTED',
              actor: 'ENEMY',
              message: `💥 受到重击震荡！你的咏唱「${interruptedChant.skillName}」被打断了！`,
              payload: {
                skillId: interruptedChant.skillId,
                skillName: interruptedChant.skillName,
              },
            });
          }
        }

        // 腐蚀降防判定（赤爪岩蜥）
        const appliesCorrosion =
          intent.debuff === 'CORRODED' ||
          (monster.traits.includes('CORROSIVE_DEBUFF') && intent.type === 'ATTACK');
        if (player.hp > 0 && appliesCorrosion) {
          const duration = intent.debuff === 'CORRODED' ? 2 : 1;
          if (player.acidResistCharges > 0) {
            player.acidResistCharges -= 1;
            const armorName = findEquippedNameByAffix(
              player,
              ['affix_frost_veil', 'affix_gale_evasion', 'affix_acid_resist_once'],
              '防具',
            );
            pushEvent({
              type: 'DEBUFF_RESISTED',
              actor: 'PLAYER',
              message: `🛡️ 「${armorName}」抵御了 ${enemy.name} 的腐蚀降防效果（剩余免疫 ${player.acidResistCharges} 次）！`,
              payload: {
                debuff: 'CORRODED',
                source: hasAffix(player, 'affix_frost_veil')
                  ? 'affix_frost_veil'
                  : hasAffix(player, 'affix_gale_evasion')
                    ? 'affix_gale_evasion'
                    : 'affix_acid_resist_once',
              },
            });
          } else {
            player.corrodedTurns = Math.max(player.corrodedTurns, duration);
            player.corrodedJustApplied = true;
            pushEvent({
              type: 'DEBUFF_APPLIED',
              actor: 'ENEMY',
              message: `🧪 ${enemy.name} 的酸液使你陷入「腐蚀降防」（防御 -35%，持续 ${player.corrodedTurns} 回合）！`,
              payload: {
                target: 'PLAYER',
                debuff: 'CORRODED',
                duration: player.corrodedTurns,
              },
            });
          }
        }

        // 触发 [反击] 免费还击
        if (player.hp > 0 && physical && player.counterStance) {
          const stance = player.counterStance;
          const counterSkill = getSkillById(stance.skillId);
          const counterPassives = player.passives.filter((p) => p.trigger === 'ON_COUNTER_SUCCESS');
          const counterPassiveBonus = counterPassives.reduce(
            (sum, p) => sum + (p.armorBreakBonus ?? 0),
            0,
          );
          const passiveLabel =
            counterPassives.length > 0
              ? `，触发被动「${counterPassives.map((p) => p.name).join(' / ')}」（附加 ${counterPassiveBonus} 层 [破甲]）`
              : '';

          pushEvent({
            type: 'COUNTER_TRIGGERED',
            actor: 'PLAYER',
            message: `⚔️ 「${stance.skillName}」触发！立刻对 ${enemy.name} 发动免费还击${passiveLabel}！`,
            payload: {
              skillId: stance.skillId,
              passiveArmorBreakBonus: counterPassiveBonus,
              passiveIds: counterPassives.map((p) => p.id),
            },
          });

          resolvePlayerHitOnEnemy(counterSkill, {
            isCounter: true,
            overrideMultiplier: stance.counterMultiplier,
            overrideArmorBreak: counterPassiveBonus,
          });

          // 重装破阵骑士反击成功后凝聚铁壁护盾，供下回合发动「铁壁突进」消耗转化真实破甲伤害
          if (player.classId === 'class_vanguard_knight' && player.hp > 0 && status === 'ONGOING') {
            const shieldReq = Math.max(
              VANGUARD_COUNTER_SHIELD_MIN,
              Math.round(player.def * VANGUARD_BASE_SHIELD_DEF_RATIO),
            );
            const shieldGain = addPlayerShield(shieldReq);
            if (shieldGain > 0) {
              pushEvent({
                type: 'SHIELD_GAINED',
                actor: 'PLAYER',
                message: `🛡️ 重装反击蓄势！凝聚 ${shieldGain} 点铁壁护盾（当前护盾 ${player.shield}，可用于「铁壁突进」）。`,
                payload: {
                  amount: shieldGain,
                  shieldAfter: player.shield,
                  source: 'passive_concussive_counter',
                },
              });
            }
          }
        }

        // 玩家战败判定 -> 星环公会救援结算
        if (player.hp <= 0 && status === 'ONGOING') {
          status = 'DEFEAT';
          defeatRescue = resolveDefeatRescue(
            player.copper,
            player.maxHp,
            player.maxEther,
            rules,
            player.rescueCostDiscountRatio ?? 0,
          );
          pushEvent({
            type: 'COMBAT_DEFEAT_RESCUE',
            actor: 'SYSTEM',
            message: `💀 你在战斗中力竭倒下……星环公会救援队将你拖回灰棘堡，扣除 ${defeatRescue.copperLost} 铜币（剩余 ${defeatRescue.copperAfter} 铜币），装备与背包材料完好无损。`,
            payload: { ...defeatRescue },
          });
        }
        break;
      }
    }

    // 推进敌人意图指针
    if (status === 'ONGOING') {
      enemy.intentIndex = advanceIntentIndex(enemy.intentIndex, 1, monster.intentPattern.length);
    }
  };

  const executeEnemyIndices = (indices: readonly number[]) => {
    for (const eIdx of indices) {
      if (status !== 'ONGOING') break;
      if (enemies[eIdx].hp <= 0 || enemies[eIdx].fled || enemyInterruptedFlags[eIdx]) continue;
      selectEnemyContext(eIdx);
      executeSingleEnemyTurn();
    }
    const preferredAlive =
      enemies[targetIdx] && enemies[targetIdx].hp > 0 && !enemies[targetIdx].fled
        ? targetIdx
        : enemies.findIndex((e) => e.hp > 0 && !e.fled);
    if (preferredAlive >= 0) {
      selectEnemyContext(preferredAlive);
    }
  };

  // === 决定本回合行动先后手（多目标按每只怪独立速度混排） ===
  const playerHasPriority =
    action.type === 'USE_CONSUMABLE' ||
    ((action.type === 'RELEASE_CHANT' || Boolean(player.chanting)) &&
      rules.chant.priorityOnRelease) ||
    (action.type === 'USE_SKILL' &&
      (getSkillById(action.skillId).tags.includes('COUNTER') ||
        getSkillById(action.skillId).tags.includes('DOMAIN')));

  const hasOpeningSpdBoost =
    hasAffix(player, 'affix_opening_crit') ||
    hasAffix(player, 'affix_starfall_pierce') ||
    hasAffix(player, 'affix_glacier_snipe') ||
    player.passives.some((p) => p.id === 'passive_star_pierce');
  const openingSpdBonus =
    turn === 1
      ? (hasOpeningSpdBoost ? OPENING_SPD_BONUS : 0) +
        (hasAffix(player, 'affix_gale_evasion') ? 6 : 0)
      : 0;
  const playerEffectiveSpd = player.spd + openingSpdBonus;

  const fastEnemyIndices: number[] = [];
  const slowEnemyIndices: number[] = [];
  for (let i = 0; i < enemies.length; i += 1) {
    if (enemies[i].hp <= 0 || enemies[i].fled) continue;
    if (!playerHasPriority && enemies[i].spd > playerEffectiveSpd) {
      fastEnemyIndices.push(i);
    } else {
      slowEnemyIndices.push(i);
    }
  }

  if (fastEnemyIndices.length > 0) {
    executeEnemyIndices(fastEnemyIndices);
  }
  if (status === 'ONGOING') {
    if (!enemies[targetIdx] || enemies[targetIdx].hp <= 0 || enemies[targetIdx].fled) {
      const nextAliveTarget = enemies.findIndex((e) => e.hp > 0 && !e.fled);
      if (nextAliveTarget >= 0) {
        targetIdx = nextAliveTarget;
        selectEnemyContext(targetIdx);
      }
    }
    executePlayerAction();
  }
  if (status === 'ONGOING' && slowEnemyIndices.length > 0) {
    executeEnemyIndices(slowEnemyIndices);
  }

  // === 回合末 & 下一回合初状态结算（仅在战斗持续时） ===
  let nextTurn = turn;
  const resolvePreferredAliveTargetIdx = (): number => {
    if (enemies[targetIdx] && enemies[targetIdx].hp > 0 && !enemies[targetIdx].fled) {
      return targetIdx;
    }
    return Math.max(0, enemies.findIndex((e) => e.hp > 0 && !e.fled));
  };

  if (status === 'ONGOING' && activeConstruct && activeConstruct.remainingTurns > 0) {
    const aliveIdx = resolvePreferredAliveTargetIdx();
    selectEnemyContext(aliveIdx);
    const constructPassive = player.passives.find((p) => p.trigger === 'ON_CONSTRUCT_ACTIVE');
    const conduitMult = hasAffix(player, 'affix_froststar_cataclysm')
      ? 1.3
      : hasAffix(player, 'affix_conduit_overcharge')
        ? 1.25
        : 1.0;
    const passiveMult = constructPassive ? 1.25 : 1.0;
    let barrageBase = Math.max(
      1,
      player.matk * activeConstruct.damageMultiplier * conduitMult * passiveMult - enemy.def * 0.25,
    );
    if (enemy.brokenTurns > 0) {
      barrageBase *= 1 + rules.armorBreak.brokenBonusDamageRatio;
    }
    const constructDmg = Math.max(1, Math.round(barrageBase));
    enemy.hp = Math.max(0, enemy.hp - constructDmg);

    pushEvent({
      type: 'CONSTRUCT_FIRED',
      actor: 'PLAYER',
      message: `⚙️ 「${activeConstruct.skillName}」自动锁定 ${enemy.name} 齐射，造成 ${constructDmg} 点星素炮火伤害！`,
      payload: {
        skillId: activeConstruct.skillId,
        damage: constructDmg,
        enemyHpAfter: enemy.hp,
      },
    });

    let brokeByConstruct = false;
    if (constructPassive?.armorBreakBonus) {
      brokeByConstruct = applyArmorBreakToEnemy(
        constructPassive.armorBreakBonus,
        constructPassive.name,
      );
    }

    checkEnemyDefeated(brokeByConstruct);
    const nextConstructTurns = activeConstruct.remainingTurns - 1;
    if (status === 'ONGOING') {
      if (nextConstructTurns <= 0) {
        pushEvent({
          type: 'CONSTRUCT_EXPIRED',
          actor: 'PLAYER',
          message: `⚙️ 「${activeConstruct.skillName}」能量耗尽，自动收起。`,
          payload: { skillId: activeConstruct.skillId },
        });
        activeConstruct = null;
      } else {
        activeConstruct = { ...activeConstruct, remainingTurns: nextConstructTurns };
      }
    }
  }

  if (status === 'ONGOING' && state.companionId) {
    const comp = getCompanionById(state.companionId);
    const fx = comp.assistEffect;
    const assistNotes: string[] = [];
    if (fx.shieldGain > 0) {
      const gained = addPlayerShield(fx.shieldGain);
      if (gained > 0) {
        assistNotes.push(`护盾 +${gained}`);
      }
    }
    if (fx.healHp > 0) {
      const before = player.hp;
      player.hp = Math.min(player.maxHp, player.hp + fx.healHp);
      assistNotes.push(`生命 +${player.hp - before}`);
    }
    if (fx.restoreEther > 0) {
      const before = player.ether;
      player.ether = Math.min(player.maxEther, player.ether + fx.restoreEther);
      assistNotes.push(`星素 +${player.ether - before}`);
    }
    let companionBroke = false;
    if (fx.bonusDamage > 0 || fx.armorBreak > 0) {
      const aliveIdx = resolvePreferredAliveTargetIdx();
      selectEnemyContext(aliveIdx);
      if (fx.bonusDamage > 0) {
        enemy.hp = Math.max(0, enemy.hp - fx.bonusDamage);
        assistNotes.push(`对 ${enemy.name} 造成 ${fx.bonusDamage} 穿刺伤害`);
      }
      if (fx.armorBreak > 0 && enemy.hp > 0) {
        companionBroke = applyArmorBreakToEnemy(fx.armorBreak, comp.name);
      }
      checkEnemyDefeated(companionBroke);
    }
    if (assistNotes.length > 0) {
      pushEvent({
        type: 'COMPANION_ASSIST',
        actor: 'PLAYER',
        message: `🤝 同行佣兵「${comp.name}」协同支援：${assistNotes.join('、')}！`,
        payload: { companionId: comp.id, notes: assistNotes },
      });
    }
  }

  if (status === 'ONGOING') {
    // 1. 敌方腐蚀 DoT 结算（遍历全部存活目标；幽林陷阵师「腐毒蔓延」+ 蚀毒棘藤长弓加深伤害）
    const passiveDotBonus =
      player.passives.reduce((sum, p) => sum + (p.dotBonusDamage ?? 0), 0) +
      (hasAffix(player, 'affix_venom_resonance') ? 8 : 0);
    for (let eIdx = 0; eIdx < enemies.length; eIdx += 1) {
      if (status !== 'ONGOING') break;
      const curEnemy = enemies[eIdx]!;
      if (curEnemy.hp <= 0 || curEnemy.fled || !curEnemy.dot || curEnemy.dot.remainingTurns <= 0) continue;
      selectEnemyContext(eIdx);
      const dotDmg = enemy.dot!.damagePerTurn + passiveDotBonus;
      enemy.hp = Math.max(0, enemy.hp - dotDmg);
      const nextDotTurns = enemy.dot!.remainingTurns - 1;
      pushEvent({
        type: 'DOT_TICK',
        actor: 'PLAYER',
        message: `🧪 「${enemy.dot!.sourceName}」腐蚀生效，${enemy.name} 损失 ${dotDmg} 点生命值。`,
        payload: {
          sourceSkillId: enemy.dot!.sourceSkillId,
          damage: dotDmg,
          enemyHpAfter: enemy.hp,
          remainingTurns: nextDotTurns,
        },
      });
      enemy.dot = nextDotTurns > 0 ? { ...enemy.dot!, remainingTurns: nextDotTurns } : null;
      checkEnemyDefeated(false);
    }
  }

  if (status === 'ONGOING') {
    // 2. 清除单回合反击架势
    player.counterStance = null;

    // 3. 附魔持续回合递减
    if (player.enchant) {
      if (player.enchant.justApplied) {
        player.enchant = { ...player.enchant, justApplied: false };
      } else {
        const nextRemaining = player.enchant.remainingTurns - 1;
        if (nextRemaining <= 0) {
          pushEvent({
            type: 'ENCHANT_EXPIRED',
            actor: 'PLAYER',
            message: `武器附魔「${player.enchant.skillName}」效果消散。`,
            payload: { skillId: player.enchant.skillId },
          });
          player.enchant = null;
        } else {
          player.enchant = { ...player.enchant, remainingTurns: nextRemaining };
        }
      }
    }

    // 4. 破防回合与敌方技能冷却递减（遍历全部存活目标）
    for (const curEnemy of enemies) {
      if (curEnemy.hp <= 0 || curEnemy.fled) continue;
      if (curEnemy.brokenTurns > 0) {
        if (curEnemy.brokenJustApplied) {
          curEnemy.brokenJustApplied = false;
        } else {
          curEnemy.brokenTurns = Math.max(0, curEnemy.brokenTurns - 1);
        }
      }
      for (const [intentId, cd] of Object.entries(curEnemy.intentCooldowns)) {
        if (cd > 1) {
          curEnemy.intentCooldowns[intentId] = cd - 1;
        } else {
          delete curEnemy.intentCooldowns[intentId];
        }
      }
    }

    // 5. 玩家腐蚀降防回合递减
    if (player.corrodedTurns > 0) {
      if (player.corrodedJustApplied) {
        player.corrodedJustApplied = false;
      } else {
        player.corrodedTurns = Math.max(0, player.corrodedTurns - 1);
      }
    }

    // 6. 推进到下一回合，处理领域与每回合星素回复
    nextTurn = turn + 1;

    if (activeDomain) {
      const nextDomainTurns = activeDomain.remainingTurns - 1;
      if (nextDomainTurns <= 0) {
        events.push({
          turn: nextTurn,
          type: 'DOMAIN_EXPIRED',
          actor: 'DOMAIN',
          message: `领域「${activeDomain.skillName}」持续时间结束，战场恢复常态。`,
          payload: { skillId: activeDomain.skillId },
        });
        activeDomain = null;
      } else {
        activeDomain = { ...activeDomain, remainingTurns: nextDomainTurns };
        const domainPassiveShield = player.passives.reduce(
          (sum, p) => sum + (p.domainTurnShieldGain ?? 0),
          0,
        );
        const totalDomainShield =
          (activeDomain.effect.turnStartShieldGain ?? 0) + domainPassiveShield;
        const gainedDomain = addPlayerShield(totalDomainShield);
        if (gainedDomain > 0) {
          events.push({
            turn: nextTurn,
            type: 'DOMAIN_TICK',
            actor: 'DOMAIN',
            message: `🌐 「${activeDomain.skillName}」在第 ${nextTurn} 回合初为你凝聚 ${gainedDomain} 点护盾（当前护盾 ${player.shield}）。`,
            payload: {
              domainSkillId: activeDomain.skillId,
              shieldGain: gainedDomain,
              shieldAfter: player.shield,
            },
          });
        }
      }
    }

    // 地脉构装师被动「构装障壁」：场上存在构装炮台时每回合初自动凝聚魔导护盾
    if (activeConstruct && activeConstruct.remainingTurns > 0) {
      const constructTurnShield = player.passives.reduce(
        (sum, p) => sum + (p.constructTurnShieldGain ?? 0),
        0,
      );
      const gainedWard = addPlayerShield(constructTurnShield);
      if (gainedWard > 0) {
        events.push({
          turn: nextTurn,
          type: 'SHIELD_GAINED',
          actor: 'PLAYER',
          message: `🛡️ 「构装障壁」在第 ${nextTurn} 回合初为你凝聚 ${gainedWard} 点魔导护盾（当前护盾 ${player.shield}）。`,
          payload: {
            amount: gainedWard,
            shieldAfter: player.shield,
            source: 'passive_construct_ward',
          },
        });
      }
    }

    if (player.etherRegenPerTurn > 0 && player.ether < player.maxEther) {
      const before = player.ether;
      player.ether = Math.min(player.maxEther, player.ether + player.etherRegenPerTurn);
      const gained = player.ether - before;
      if (gained > 0) {
        events.push({
          turn: nextTurn,
          type: 'ETHER_CHANGED',
          actor: 'PLAYER',
          message: `装备共鸣在第 ${nextTurn} 回合初回复了 ${gained} 点星素。`,
          payload: { delta: gained, etherAfter: player.ether, source: 'equipment_regen' },
        });
      }
    }
  }

  const firstAliveFinal = enemies.findIndex((e) => e.hp > 0 && !e.fled);
  const finalTargetIdx =
    firstAliveFinal >= 0
      ? enemies[targetIdx] && enemies[targetIdx].hp > 0 && !enemies[targetIdx].fled
        ? targetIdx
        : firstAliveFinal
      : 0;
  const finalEnemy = enemies[finalTargetIdx]!;
  const nextEnemyIntents = enemies.map((e) =>
    status === 'ONGOING' && e.hp > 0 && !e.fled
      ? buildEnemyIntentPreview(player, e, getMonsterById(e.monsterId))
      : null,
  );
  const nextEnemyIntent = nextEnemyIntents[finalTargetIdx] ?? null;

  const nextState: CombatState = {
    turn: nextTurn,
    status,
    player,
    enemy: finalEnemy,
    enemies,
    activeDomain,
    activeConstruct,
    nextEnemyIntent,
    nextEnemyIntents,
    selectedTargetIndex: finalTargetIdx,
    companionId: state.companionId ?? null,
    triggeredBreakKill,
    totalBreaksTriggered,
    defeatRescue,
    isNightAmbush: state.isNightAmbush,
    log: [...state.log, ...events],
  };

  return {
    state: nextState,
    rng: currentRng,
    events,
  };
}
```

## 五、装备实例、词缀与三层掉落引擎（src/engine/equipment/ & loot/）

### [17] `src/engine/equipment/index.ts`

- **作用**：装备实例模块统一导出。
- **规模**：2 行 / 32 字节

```ts
export * from './instances.ts';
```

### [18] `src/engine/equipment/instances.ts`

- **作用**：装备实例化内核：T1/T2/T3 底材分层、5 档品阶滚动、随机大小词条（1.5x 太古词条）、怪物掉装/宝箱/盲盒/每日商行货架生成与评分。
- **规模**：817 行 / 25481 字节

```ts
import {
  computeEquipmentInstanceStats,
  EQUIPMENT_AFFIXES_DATA,
  EQUIPMENT_DATA,
  getEquipmentById,
  getMaterialById,
  hasEquipment,
  isEquipmentAllowedForClass,
  RARITY_RULES_DATA,
  RECIPES_DATA,
  STARTER_EQUIPMENT_DATA,
} from '../data.ts';
import {
  nextInt,
  pickWeighted,
  rollChance,
  type RngState,
  type WeightedCandidate,
} from '../rng.ts';
import type {
  EquipmentAffixData,
  EquipmentData,
  EquipmentInstance,
  EquipmentRarity,
  EquipmentSource,
  EquippedSlots,
  MonsterData,
  PlayerState,
  RarityTierConfig,
  RolledEquipmentAffix,
  ShopEquipmentOffer,
} from '../types.ts';

export const RARITY_ORDER: readonly EquipmentRarity[] = [
  'COMMON',
  'UNCOMMON',
  'RARE',
  'LEGENDARY',
  'RELIC',
];

const STARTER_ID_SET = new Set(STARTER_EQUIPMENT_DATA.map((e) => e.itemId));

const templateTierCache = new Map<string, 1 | 2 | 3>();

const EXPLICIT_TEMPLATE_TIERS: Readonly<Record<string, 1 | 2 | 3>> = {
  // T1 入门开拓装（包含三大职业入门武器 + 通用皮甲与护符，共 5 件完整掉池）
  equip_starter_iron_blade: 1,
  equip_starter_hunter_bow: 1,
  equip_starter_astral_wand: 1,
  equip_starter_traveler_tunic: 1,
  equip_jackal_fang_talisman: 1,
  equip_moss_shell_leather: 1,
  equip_red_iron_longsword: 1,
  equip_jackal_sinew_shortbow: 1,
  equip_starmoss_oak_staff: 1,
  // T2 赤铁中坚装（9 件）
  equip_lizard_scale_coat: 2,
  equip_star_iron_robe: 2,
  equip_thorn_resonance_amulet: 2,
  equip_venom_thorn_longbow: 2,
  equip_starfall_recurve: 2,
  equip_crimson_red_iron_katana: 2,
  equip_iron_bear_heavy_armor: 2,
  equip_leyline_conduit_staff: 2,
  equip_vanguard_starsteel_greatsword: 2,
  // T3 霜星终局装（6 件）
  equip_frost_silk_cloak: 3,
  equip_froststar_astrolabe_amulet: 3,
  equip_rime_edge_halberd: 3,
  equip_glacier_star_bow: 3,
  equip_glacier_bloodblade: 3,
  equip_froststar_scepter: 3,
};

function computeTemplateTier(templateId: string): 1 | 2 | 3 {
  const explicit = EXPLICIT_TEMPLATE_TIERS[templateId];
  if (explicit) return explicit;
  if (STARTER_ID_SET.has(templateId)) return 1;
  const recipe = RECIPES_DATA.find(
    (r) => r.output.kind === 'EQUIPMENT' && r.output.itemId === templateId,
  );
  if (recipe) {
    let maxRegionTier: 1 | 2 | 3 = 1;
    for (const ing of recipe.ingredients) {
      const mat = getMaterialById(ing.materialId);
      if (mat.originRegionId === 'region_froststar_rift') {
        maxRegionTier = 3;
      } else if (mat.originRegionId === 'region_red_iron_gorge' && maxRegionTier < 2) {
        maxRegionTier = 2;
      }
    }
    return maxRegionTier;
  }
  if (!hasEquipment(templateId)) return 1;
  const eq = getEquipmentById(templateId);
  if (eq.basePrice >= 700) return 3;
  if (eq.basePrice >= 300) return 2;
  return 1;
}

export function getEquipmentTemplateTier(templateId: string): 1 | 2 | 3 {
  const cached = templateTierCache.get(templateId);
  if (cached) return cached;
  const tier = computeTemplateTier(templateId);
  templateTierCache.set(templateId, tier);
  return tier;
}

export function getRegionEquipmentTier(regionId: string): 1 | 2 | 3 {
  if (regionId === 'region_froststar_rift') return 3;
  if (regionId === 'region_red_iron_gorge') return 2;
  return 1;
}

export function getRarityRank(rarity: EquipmentRarity): number {
  const idx = RARITY_ORDER.indexOf(rarity);
  return idx >= 0 ? idx : 0;
}

export function getRarityConfig(rarity: EquipmentRarity): RarityTierConfig {
  return RARITY_RULES_DATA.tiers[rarity] ?? RARITY_RULES_DATA.tiers.COMMON;
}

export function getRarityLabel(rarity: EquipmentRarity): string {
  return getRarityConfig(rarity).label;
}

export function formatInstanceDisplayName(instance: EquipmentInstance): string {
  const tpl = hasEquipment(instance.templateId) ? getEquipmentById(instance.templateId) : null;
  const baseName = tpl?.name ?? instance.templateId;
  const hasGreater = instance.rolledAffixes.some((a) => a.isGreater);
  const star = hasGreater ? '★' : '';
  if (instance.rarity === 'COMMON') return baseName;
  return `[${getRarityLabel(instance.rarity)}]${star} ${baseName}`;
}

export function makeEquipmentInstanceId(seq: number): string {
  return `eq_${String(Math.max(1, Math.floor(seq))).padStart(5, '0')}`;
}

/**
 * 扫描当前所有已有装备实例编号并结合 nextEquipmentSeq 计算绝不撞号的下一个安全序号。
 */
export function allocateNextEquipmentSeq(player: Pick<PlayerState, 'nextEquipmentSeq' | 'equipmentInstances'>): number {
  let maxExisting = 0;
  for (const key of Object.keys(player.equipmentInstances ?? {})) {
    const match = /^eq_(\d+)$/.exec(key);
    if (match) {
      const num = Number.parseInt(match[1]!, 10);
      if (Number.isFinite(num) && num > maxExisting) {
        maxExisting = num;
      }
    }
  }
  return Math.max(1, player.nextEquipmentSeq ?? 1, maxExisting + 1);
}

export function getDropPoolTemplatesForTier(tier: 1 | 2 | 3): readonly EquipmentData[] {
  const exact = EQUIPMENT_DATA.filter(
    (e) => !STARTER_ID_SET.has(e.itemId) && getEquipmentTemplateTier(e.itemId) === tier,
  );
  if (exact.length > 0) return exact;
  return EQUIPMENT_DATA.filter((e) => !STARTER_ID_SET.has(e.itemId));
}

/**
 * 创建固定普通品质/迁移用的确定性装备实例（无随机词条，不消耗 RNG）。
 */
export function createFixedEquipmentInstance(params: {
  readonly instanceId: string;
  readonly templateId: string;
  readonly rarity?: EquipmentRarity;
  readonly source: EquipmentSource;
  readonly locked?: boolean;
}): EquipmentInstance {
  const rarity = params.rarity ?? 'COMMON';
  const cfg = getRarityConfig(rarity);
  const tier = getEquipmentTemplateTier(params.templateId);
  return {
    instanceId: params.instanceId,
    templateId: params.templateId,
    rarity,
    tier,
    rolledAffixes: [],
    locked: Boolean(params.locked),
    source: params.source,
    forgingPotential: cfg.forgingPotential,
    maxForgingPotential: cfg.forgingPotential,
    aspectId: null,
    aspectValue: null,
    maxSockets: cfg.socketCount,
    socketedCrystalIds: [],
    legendaryPotential: 0,
    relicId: null,
  };
}

/**
 * 纯函数确定性生成一件带随机词条与太古★判定的装备实例。
 */
export function rollEquipmentInstance(
  params: {
    readonly instanceId: string;
    readonly templateId: string;
    readonly rarity: EquipmentRarity;
    readonly source: EquipmentSource;
    readonly extraGreaterChance?: number;
  },
  rng: RngState,
): readonly [EquipmentInstance, RngState] {
  const template = getEquipmentById(params.templateId);
  const tier = getEquipmentTemplateTier(params.templateId);
  const cfg = getRarityConfig(params.rarity);

  let currentRng = rng;
  const rolledAffixes: RolledEquipmentAffix[] = [];
  const availablePool: EquipmentAffixData[] = EQUIPMENT_AFFIXES_DATA.filter((a) =>
    a.allowedSlots.includes(template.slot),
  );
  const usedIds = new Set<string>();

  const targetCount = Math.min(cfg.affixCount, availablePool.length);
  const greaterChance = Math.min(0.85, cfg.greaterAffixChance + (params.extraGreaterChance ?? 0));

  for (let i = 0; i < targetCount; i += 1) {
    const candidates: WeightedCandidate<EquipmentAffixData>[] = availablePool
      .filter((a) => !usedIds.has(a.id))
      .map((a) => ({ item: a, weight: a.weight }));
    if (candidates.length === 0) break;

    const [picked, rngAfterPick] = pickWeighted(currentRng, candidates);
    currentRng = rngAfterPick;
    if (!picked) break;
    usedIds.add(picked.id);

    const tierKey = String(tier) as '1' | '2' | '3';
    const [minRaw, maxRaw] = picked.tiers[tierKey];
    let isGreater = false;
    if (greaterChance > 0) {
      const [gHit, rngAfterG] = rollChance(currentRng, greaterChance);
      currentRng = rngAfterG;
      isGreater = gHit;
    }

    let rolledRaw: number;
    if (isGreater) {
      rolledRaw = Math.max(
        maxRaw + 1,
        Math.round(maxRaw * RARITY_RULES_DATA.greaterAffixMultiplier),
      );
    } else {
      const [val, rngAfterVal] = nextInt(currentRng, minRaw, maxRaw);
      currentRng = rngAfterVal;
      rolledRaw = val;
    }

    const storedValue =
      picked.valueType === 'RATIO' ? Number((rolledRaw / 100).toFixed(4)) : rolledRaw;
    const description = picked.descriptionTemplate.replace('{val}', String(rolledRaw));

    rolledAffixes.push({
      affixId: picked.id,
      name: picked.name,
      statKey: picked.statKey,
      valueType: picked.valueType,
      value: storedValue,
      isGreater,
      description,
    });
  }

  const instance: EquipmentInstance = {
    instanceId: params.instanceId,
    templateId: params.templateId,
    rarity: params.rarity,
    tier,
    rolledAffixes,
    locked: false,
    source: params.source,
    forgingPotential: cfg.forgingPotential,
    maxForgingPotential: cfg.forgingPotential,
    aspectId: null,
    aspectValue: null,
    maxSockets: cfg.socketCount,
    socketedCrystalIds: [],
    legendaryPotential: 0,
    relicId: null,
  };

  return [instance, currentRng];
}

function pickRarityFromWeights(
  weights: Readonly<Partial<Record<EquipmentRarity, number>>>,
  rng: RngState,
  minRarity?: EquipmentRarity,
  maxRarity?: EquipmentRarity,
): readonly [EquipmentRarity, RngState] {
  const minRank = minRarity ? getRarityRank(minRarity) : 0;
  const maxRank = maxRarity ? getRarityRank(maxRarity) : RARITY_ORDER.length - 1;
  const candidates: WeightedCandidate<EquipmentRarity>[] = [];
  for (const r of RARITY_ORDER) {
    const rank = getRarityRank(r);
    if (rank < minRank || rank > maxRank) continue;
    const w = weights[r] ?? 0;
    if (w > 0) {
      candidates.push({ item: r, weight: w });
    }
  }
  if (candidates.length === 0) {
    return [minRarity ?? 'COMMON', rng];
  }
  const [picked, nextRng] = pickWeighted(rng, candidates);
  return [picked ?? candidates[0]!.item, nextRng];
}

/**
 * 铁匠铺打造品阶暴击判定：真正接通锻炉兄弟会 fineAffixBonusChance（0.12 等）！
 */
export function rollCraftRarity(
  rng: RngState,
  fineAffixBonusChance = 0,
): readonly [EquipmentRarity, RngState] {
  const base = RARITY_RULES_DATA.craftBaseWeights;
  const shift = Math.max(0, Math.round(fineAffixBonusChance * 150));
  const commonW = Math.max(15, (base.COMMON ?? 62) - shift);
  const actualShift = Math.max(0, (base.COMMON ?? 62) - commonW);
  const uncommonW = (base.UNCOMMON ?? 28) + Math.round(actualShift * 0.5);
  const rareW = (base.RARE ?? 8) + Math.round(actualShift * 0.35);
  const legendaryW = (base.LEGENDARY ?? 2) + Math.max(0, actualShift - Math.round(actualShift * 0.5) - Math.round(actualShift * 0.35));

  return pickRarityFromWeights(
    {
      COMMON: commonW,
      UNCOMMON: uncommonW,
      RARE: rareW,
      LEGENDARY: legendaryW,
    },
    rng,
  );
}

function pickWeightedTemplateForDrop(
  pool: readonly EquipmentData[],
  playerClassId: string,
  rng: RngState,
): readonly [EquipmentData, RngState] {
  const candidates: WeightedCandidate<EquipmentData>[] = pool.map((eq) => {
    const allowed = isEquipmentAllowedForClass(eq, playerClassId);
    // 软倾向本职业可穿戴装备（武器+通用护甲/饰品），同时保留跨职业武器掉落作为拆解/收藏
    const weight = allowed ? (eq.slot === 'WEAPON' ? 18 : 14) : 5;
    return { item: eq, weight };
  });
  const [picked, nextRng] = pickWeighted(rng, candidates);
  return [picked ?? pool[0]!, nextRng];
}

/**
 * Slot D 战斗装备掉落判定（按魔物生态位概率 + 区域阶位模板 + 深夜掉率加成）。
 */
export function rollMonsterEquipmentDrop(
  monster: MonsterData,
  options: {
    readonly playerClassId: string;
    readonly isNightAmbush?: boolean;
    readonly brokenKill?: boolean;
    readonly instanceId: string;
  },
  rng: RngState,
): readonly [EquipmentInstance | null, RngState] {
  const baseChance = RARITY_RULES_DATA.dropChanceByNiche[monster.niche] ?? 0.16;
  const bonusChance =
    (options.isNightAmbush ? RARITY_RULES_DATA.nightDropChanceBonus : 0) +
    (options.brokenKill ? 0.05 : 0);
  const effectiveChance = Math.min(1, baseChance + bonusChance);

  let currentRng = rng;
  const [hit, rngAfterRoll] = rollChance(currentRng, effectiveChance);
  currentRng = rngAfterRoll;
  if (!hit) {
    return [null, currentRng];
  }

  const tier = getRegionEquipmentTier(monster.regionId);
  const pool = getDropPoolTemplatesForTier(tier);
  if (pool.length === 0) {
    return [null, currentRng];
  }

  const [template, rngAfterTpl] = pickWeightedTemplateForDrop(
    pool,
    options.playerClassId,
    currentRng,
  );
  currentRng = rngAfterTpl;

  const rarityWeights = RARITY_RULES_DATA.dropRarityWeightsByNiche[monster.niche];
  const [rarity, rngAfterRarity] = pickRarityFromWeights(rarityWeights, currentRng);
  currentRng = rngAfterRarity;

  const extraGreaterChance = monster.niche === 'LORD' ? 0.08 : monster.niche === 'APEX' ? 0.04 : 0;
  return rollEquipmentInstance(
    {
      instanceId: options.instanceId,
      templateId: template.itemId,
      rarity,
      source: 'DROP',
      extraGreaterChance,
    },
    currentRng,
  );
}

/**
 * 野外事件宝箱装备生成（保底在 minRarity ~ maxRarity 之间）。
 */
export function rollChestEquipment(
  params: {
    readonly regionId: string;
    readonly minRarity: EquipmentRarity;
    readonly maxRarity: EquipmentRarity;
    readonly playerClassId: string;
    readonly instanceId: string;
  },
  rng: RngState,
): readonly [EquipmentInstance, RngState] {
  const tier = getRegionEquipmentTier(params.regionId);
  const pool = getDropPoolTemplatesForTier(tier);
  let currentRng = rng;
  const [template, rngAfterTpl] = pickWeightedTemplateForDrop(
    pool,
    params.playerClassId,
    currentRng,
  );
  currentRng = rngAfterTpl;

  const [rarity, rngAfterRarity] = pickRarityFromWeights(
    {
      COMMON: 15,
      UNCOMMON: 50,
      RARE: 28,
      LEGENDARY: 7,
    },
    currentRng,
    params.minRarity,
    params.maxRarity,
  );
  currentRng = rngAfterRarity;

  return rollEquipmentInstance(
    {
      instanceId: params.instanceId,
      templateId: template.itemId,
      rarity,
      source: 'CHEST',
    },
    currentRng,
  );
}

/**
 * 商行神秘装备盲盒（「尘封铁箱」）。
 */
export function rollMysteryBoxEquipment(
  params: {
    readonly maxTier: 1 | 2 | 3;
    readonly playerClassId: string;
    readonly instanceId: string;
  },
  rng: RngState,
): readonly [EquipmentInstance, RngState] {
  let currentRng = rng;
  const pool = EQUIPMENT_DATA.filter(
    (e) => !STARTER_ID_SET.has(e.itemId) && getEquipmentTemplateTier(e.itemId) <= params.maxTier,
  );
  const [template, rngAfterTpl] = pickWeightedTemplateForDrop(
    pool.length > 0 ? pool : getDropPoolTemplatesForTier(1),
    params.playerClassId,
    currentRng,
  );
  currentRng = rngAfterTpl;

  const [rarity, rngAfterRarity] = pickRarityFromWeights(
    RARITY_RULES_DATA.shopMysteryBoxWeights,
    currentRng,
  );
  currentRng = rngAfterRarity;

  return rollEquipmentInstance(
    {
      instanceId: params.instanceId,
      templateId: template.itemId,
      rarity,
      source: 'MYSTERY_BOX',
    },
    currentRng,
  );
}

/**
 * 每日刷新金色天平商行「精选装备货架」（3 件实例化装备，严格防套利定价）。
 */
export function generateDailyShopEquipmentOffers(
  day: number,
  maxTier: 1 | 2 | 3,
  playerClassId: string | undefined,
  rng: RngState,
): readonly [readonly ShopEquipmentOffer[], RngState] {
  const count = RARITY_RULES_DATA.shopDailyFeaturedCount;
  const pool = EQUIPMENT_DATA.filter(
    (e) => !STARTER_ID_SET.has(e.itemId) && getEquipmentTemplateTier(e.itemId) <= maxTier,
  );
  const safePool = pool.length > 0 ? pool : getDropPoolTemplatesForTier(1);
  const classPool = playerClassId
    ? safePool.filter((e) => isEquipmentAllowedForClass(e, playerClassId))
    : safePool;

  let currentRng = rng;
  const offers: ShopEquipmentOffer[] = [];
  const pickedTemplates = new Set<string>();

  for (let i = 0; i < count; i += 1) {
    // 第 1 件优先挑选当前职业可穿戴的装备，确保每日货架总有有用之物
    const sourcePool =
      i === 0 && classPool.length > 0
        ? classPool
        : safePool.filter((e) => !pickedTemplates.has(e.itemId));
    const effectivePool = sourcePool.length > 0 ? sourcePool : safePool;
    const [idx, rngAfterIdx] = nextInt(currentRng, 0, effectivePool.length - 1);
    currentRng = rngAfterIdx;
    const template = effectivePool[idx]!;
    pickedTemplates.add(template.itemId);

    const [rarity, rngAfterRarity] = pickRarityFromWeights(
      {
        UNCOMMON: 54,
        RARE: 36,
        LEGENDARY: 10,
      },
      currentRng,
    );
    currentRng = rngAfterRarity;

    const offerId = `shop_eq_d${day}_${i + 1}`;
    const [instance, rngAfterInst] = rollEquipmentInstance(
      {
        instanceId: `preview_${offerId}`,
        templateId: template.itemId,
        rarity,
        source: 'SHOP',
      },
      currentRng,
    );
    currentRng = rngAfterInst;

    const tierCfg = getRarityConfig(rarity);
    // 防套利定价：售价严格高于 sellPrice * 2，且高于基准价 × 品阶倍率
    const price = Math.max(
      template.sellPrice * 2 + 25,
      Math.round(template.basePrice * tierCfg.shopPriceMultiplier),
    );

    offers.push({
      offerId,
      price,
      sold: false,
      instance,
    });
  }

  return [offers, currentRng];
}

/**
 * 计算单件装备实例的综合评分（用于按模板 ID 穿戴/出售时的智能挑选与排序）。
 */
export function scoreEquipmentInstance(instance: EquipmentInstance): number {
  const stats = computeEquipmentInstanceStats(instance);
  const greaterCount = instance.rolledAffixes.filter((a) => a.isGreater).length;
  return (
    getRarityRank(instance.rarity) * 1000 +
    greaterCount * 180 +
    stats.atk * 10 +
    stats.matk * 10 +
    stats.def * 8 +
    stats.spd * 12 +
    stats.maxHp * 2 +
    stats.maxEther * 4 +
    stats.etherRegenPerTurn * 30 +
    Math.round(
      (stats.rolledModifiers.critChanceBonus * 300 +
        stats.rolledModifiers.critDamageBonus * 120 +
        stats.rolledModifiers.lifestealRatio * 350 +
        stats.rolledModifiers.damageReductionRatio * 350 +
        stats.rolledModifiers.shieldPowerRatio * 150 +
        stats.rolledModifiers.brokenDamageBonus * 150 +
        stats.rolledModifiers.armorBreakBonus * 120),
    )
  );
}

/**
 * 同步玩家实例装备表到旧版模板 ID 镜像字段（player.equipped & player.inventory.equipment），
 * 保障全量旧测试与界面兼容。
 */
export function syncPlayerEquipmentMirrors(player: PlayerState): PlayerState {
  const instances = player.equipmentInstances ?? {};
  const equippedInstances: EquippedSlots = player.equippedInstances ?? {
    WEAPON: null,
    ARMOR: null,
    ACCESSORY: null,
  };
  const bagIds = (player.bagEquipmentInstanceIds ?? []).filter((id) => Boolean(instances[id]));

  const equipped: EquippedSlots = {
    WEAPON: equippedInstances.WEAPON ? (instances[equippedInstances.WEAPON]?.templateId ?? null) : null,
    ARMOR: equippedInstances.ARMOR ? (instances[equippedInstances.ARMOR]?.templateId ?? null) : null,
    ACCESSORY: equippedInstances.ACCESSORY
      ? (instances[equippedInstances.ACCESSORY]?.templateId ?? null)
      : null,
  };

  const bagCounts: Record<string, number> = {};
  for (const instId of bagIds) {
    const inst = instances[instId];
    if (!inst) continue;
    bagCounts[inst.templateId] = (bagCounts[inst.templateId] ?? 0) + 1;
  }

  return {
    ...player,
    equipped,
    equippedInstances,
    bagEquipmentInstanceIds: bagIds,
    inventory: {
      ...player.inventory,
      equipment: bagCounts,
    },
  };
}

/**
 * 向玩家背包追加一批新生成的装备实例（自动推进 nextEquipmentSeq 并同步镜像）。
 */
export function addEquipmentInstancesToPlayer(
  player: PlayerState,
  newInstances: readonly EquipmentInstance[],
  nextSeqOverride?: number,
): PlayerState {
  if (newInstances.length === 0) return player;
  const nextMap: Record<string, EquipmentInstance> = {
    ...(player.equipmentInstances ?? {}),
  };
  const nextBagIds = [...(player.bagEquipmentInstanceIds ?? [])];
  for (const inst of newInstances) {
    nextMap[inst.instanceId] = inst;
    nextBagIds.push(inst.instanceId);
  }
  const nextSeq = Math.max(
    nextSeqOverride ?? 0,
    allocateNextEquipmentSeq({
      nextEquipmentSeq: (player.nextEquipmentSeq ?? 1) + newInstances.length,
      equipmentInstances: nextMap,
    }),
  );
  return syncPlayerEquipmentMirrors({
    ...player,
    nextEquipmentSeq: nextSeq,
    equipmentInstances: nextMap,
    bagEquipmentInstanceIds: nextBagIds,
  });
}

/**
 * 读取指定槽位当前穿戴的装备实例（兼容仅保留旧模板 ID 的测试对象）。
 */
export function getEquippedInstanceForSlot(
  player: Pick<PlayerState, 'equipped' | 'equippedInstances' | 'equipmentInstances'>,
  slot: keyof EquippedSlots,
): EquipmentInstance | null {
  const instId = player.equippedInstances?.[slot];
  if (instId && player.equipmentInstances?.[instId]) {
    return player.equipmentInstances[instId]!;
  }
  const tplId = player.equipped[slot];
  if (tplId && hasEquipment(tplId)) {
    return createFixedEquipmentInstance({
      instanceId: `fallback_${slot}`,
      templateId: tplId,
      rarity: 'COMMON',
      source: 'MIGRATED',
    });
  }
  return null;
}

/**
 * 获取当前已穿戴的全部装备实例列表（用于 computePlayerStats 与战斗初始化）。
 */
export function getEquippedInstanceList(player: PlayerState): readonly EquipmentInstance[] {
  const result: EquipmentInstance[] = [];
  for (const slot of ['WEAPON', 'ARMOR', 'ACCESSORY'] as const) {
    const inst = getEquippedInstanceForSlot(player, slot);
    if (inst) {
      result.push(inst);
    }
  }
  return result;
}

/**
 * 将入参（可能是具体 instanceId，也可能是旧版 templateId）解析为背包中具体的 instanceId。
 */
export function ensureInventoryEquipmentMaterialized(player: PlayerState): PlayerState {
  const instances: Record<string, EquipmentInstance> = { ...(player.equipmentInstances ?? {}) };
  const bagIds = [...(player.bagEquipmentInstanceIds ?? [])];
  const countsInBag: Record<string, number> = {};
  for (const instId of bagIds) {
    const inst = instances[instId];
    if (inst) {
      countsInBag[inst.templateId] = (countsInBag[inst.templateId] ?? 0) + 1;
    }
  }
  let seq = allocateNextEquipmentSeq({
    nextEquipmentSeq: player.nextEquipmentSeq,
    equipmentInstances: instances,
  });
  let mutated = false;
  for (const [tplId, rawCount] of Object.entries(player.inventory.equipment ?? {})) {
    const desired = Math.max(0, Math.floor(rawCount));
    const current = countsInBag[tplId] ?? 0;
    if (desired > current && hasEquipment(tplId)) {
      for (let i = 0; i < desired - current; i += 1) {
        const instId = makeEquipmentInstanceId(seq);
        seq += 1;
        instances[instId] = createFixedEquipmentInstance({
          instanceId: instId,
          templateId: tplId,
          rarity: 'COMMON',
          source: 'MIGRATED',
        });
        bagIds.push(instId);
        mutated = true;
      }
    }
  }
  if (!mutated) return player;
  return syncPlayerEquipmentMirrors({
    ...player,
    nextEquipmentSeq: seq,
    equipmentInstances: instances,
    bagEquipmentInstanceIds: bagIds,
  });
}

export function resolveBagEquipmentInstanceId(
  player: PlayerState,
  idOrInstanceId: string,
  strategy: 'BEST' | 'WORST_UNLOCKED',
): string | null {
  const instances = player.equipmentInstances ?? {};
  const bagIds = player.bagEquipmentInstanceIds ?? [];
  if (bagIds.includes(idOrInstanceId) && instances[idOrInstanceId]) {
    return idOrInstanceId;
  }
  // 按模板 ID 匹配
  const matched = bagIds
    .map((id) => instances[id])
    .filter((inst): inst is EquipmentInstance => Boolean(inst && inst.templateId === idOrInstanceId));
  if (matched.length === 0) return null;

  if (strategy === 'BEST') {
    matched.sort((a, b) => scoreEquipmentInstance(b) - scoreEquipmentInstance(a));
    return matched[0]!.instanceId;
  }
  const unlocked = matched.filter((m) => !m.locked);
  if (unlocked.length === 0) return null;
  unlocked.sort((a, b) => scoreEquipmentInstance(a) - scoreEquipmentInstance(b));
  return unlocked[0]!.instanceId;
}

/**
 * 为新开局角色构建初始穿戴装备实例。
 */
export function buildInitialStarterEquipmentState(starterEquipped: EquippedSlots): {
  readonly equippedInstances: EquippedSlots;
  readonly equipmentInstances: Readonly<Record<string, EquipmentInstance>>;
  readonly nextEquipmentSeq: number;
} {
  let seq = 1;
  const map: Record<string, EquipmentInstance> = {};
  const slots: { WEAPON: string | null; ARMOR: string | null; ACCESSORY: string | null } = {
    WEAPON: null,
    ARMOR: null,
    ACCESSORY: null,
  };
  for (const slot of ['WEAPON', 'ARMOR', 'ACCESSORY'] as const) {
    const tplId = starterEquipped[slot];
    if (!tplId) continue;
    const instId = makeEquipmentInstanceId(seq);
    seq += 1;
    map[instId] = createFixedEquipmentInstance({
      instanceId: instId,
      templateId: tplId,
      rarity: 'COMMON',
      source: 'STARTER',
    });
    slots[slot] = instId;
  }
  return {
    equippedInstances: slots,
    equipmentInstances: map,
    nextEquipmentSeq: seq,
  };
}
```

### [19] `src/engine/loot/index.ts`

- **作用**：战利品掉落模块统一导出。
- **规模**：11 行 / 239 字节

```ts
export { getAllPityProgress, resolveLoot } from './resolver.ts';
export type {
  LootDropItem,
  LootResolutionOptions,
  LootResolutionOutput,
  LootResult,
  LootSlotKind,
  PityProgressRow,
  SlotCResolutionDetail,
} from './types.ts';
```

### [20] `src/engine/loot/types.ts`

- **作用**：三层战利品槽位（Slot A/B/C）与保底进度视图类型。
- **规模**：62 行 / 1736 字节

```ts
import type { PityTracker, RngState } from '../rng.ts';
import type { EquipmentInstance, FactEvent } from '../types.ts';

export type LootSlotKind = 'A' | 'B' | 'C';

export interface LootDropItem {
  readonly slot: LootSlotKind;
  readonly materialId: string;
  readonly materialName: string;
  readonly rarityLabel: string;
  readonly qty: number;
  readonly triggeredPity: boolean;
}

export interface SlotCResolutionDetail {
  readonly materialId: string;
  readonly materialName: string;
  readonly dropped: boolean;
  readonly qty: number;
  readonly baseChance: number;
  readonly pityBefore: number;
  readonly pityAfter: number;
  readonly pityThreshold: number;
  readonly triggeredPity: boolean;
}

export interface LootResult {
  readonly monsterId: string;
  readonly monsterName: string;
  readonly expReward: number;
  readonly copperReward: number;
  readonly drops: readonly LootDropItem[];
  readonly equipmentDrops?: readonly EquipmentInstance[];
  readonly slotBEmptyRemoved: boolean;
  readonly slotBRolledEmpty: boolean;
  readonly slotCDetails: readonly SlotCResolutionDetail[];
}

export interface LootResolutionOptions {
  readonly brokenKill?: boolean;
  readonly hasEcologyWhistle?: boolean;
  readonly extraSlotBRollChance?: number;
}

export interface LootResolutionOutput {
  readonly result: LootResult;
  readonly pityTracker: PityTracker;
  readonly rng: RngState;
  readonly events: readonly FactEvent[];
}

export interface PityProgressRow {
  readonly monsterId: string;
  readonly monsterName: string;
  readonly materialId: string;
  readonly materialName: string;
  readonly baseChance: number;
  readonly pityCount: number;
  readonly pityThreshold: number;
  readonly guaranteedNext: boolean;
}
```

### [21] `src/engine/loot/resolver.ts`

- **作用**：三层战利品结算器：Slot A 必掉、Slot B 破防去空/银翼追判、Slot C 独立概率与持久化 PityTracker 保底触发。
- **规模**：248 行 / 7452 字节

```ts
import { getMaterialById, getMonsterById, MONSTERS_DATA } from '../data.ts';
import {
  getPityCount,
  incrementPityCount,
  nextInt,
  pickWeighted,
  resetPityCount,
  rollChance,
  type PityTracker,
  type RngState,
  type WeightedCandidate,
} from '../rng.ts';
import type { FactEvent, MonsterData, MonsterLootSlotBEntry } from '../types.ts';
import type {
  LootDropItem,
  LootResolutionOptions,
  LootResolutionOutput,
  PityProgressRow,
  SlotCResolutionDetail,
} from './types.ts';

/**
 * 纯函数三层掉落结算：
 * - Slot A：100% 必掉基础槽
 * - Slot B：权重池槽（若本场触发破防击杀或携带生态追踪哨，则移除空槽权重）
 * - Slot C：独立稀有概率 + (monsterId, itemId) 持久保底计数（达阈值必出并清零）
 */
export function resolveLoot(
  monsterOrId: MonsterData | string,
  options: LootResolutionOptions,
  pityTracker: PityTracker,
  rng: RngState,
  turn = 0,
): LootResolutionOutput {
  const monster = typeof monsterOrId === 'string' ? getMonsterById(monsterOrId) : monsterOrId;
  const removeEmptySlot = Boolean(options.brokenKill || options.hasEcologyWhistle);

  let currentRng = rng;
  let currentPity = pityTracker;
  const drops: LootDropItem[] = [];
  const slotCDetails: SlotCResolutionDetail[] = [];

  // 铜币奖励
  const [copperReward, rngAfterCopper] = nextInt(
    currentRng,
    monster.copperReward.min,
    monster.copperReward.max,
  );
  currentRng = rngAfterCopper;

  // === Slot A：必掉基础槽 ===
  for (const entry of monster.loot.slotA) {
    const [qty, nextRng] = nextInt(currentRng, entry.minQty, entry.maxQty);
    currentRng = nextRng;
    const material = getMaterialById(entry.materialId);
    drops.push({
      slot: 'A',
      materialId: material.id,
      materialName: material.name,
      rarityLabel: material.rarityLabel,
      qty,
      triggeredPity: false,
    });
  }

  // === Slot B：权重池槽 ===
  let slotBRolledEmpty = false;
  const slotB = monster.loot.slotB;
  if (slotB.entries.length > 0) {
    const effectiveEmptyWeight = removeEmptySlot ? 0 : slotB.emptyWeight;
    const candidates: WeightedCandidate<MonsterLootSlotBEntry | null>[] = [];

    if (effectiveEmptyWeight > 0) {
      candidates.push({ item: null, weight: effectiveEmptyWeight });
    }
    for (const entry of slotB.entries) {
      candidates.push({ item: entry, weight: entry.weight });
    }

    const [picked, rngAfterPick] = pickWeighted(currentRng, candidates);
    currentRng = rngAfterPick;

    if (picked === null) {
      slotBRolledEmpty = true;
    } else {
      const [qty, rngAfterQty] = nextInt(currentRng, picked.minQty, picked.maxQty);
      currentRng = rngAfterQty;
      const material = getMaterialById(picked.materialId);
      drops.push({
        slot: 'B',
        materialId: material.id,
        materialName: material.name,
        rarityLabel: material.rarityLabel,
        qty,
        triggeredPity: false,
      });
    }

    // 势力白银权益（如星环公会「银翼讨伐官」额外掉落判定 +10%）
    const extraChance = options.extraSlotBRollChance ?? 0;
    if (extraChance > 0) {
      const [bonusTriggered, rngAfterBonusRoll] = rollChance(currentRng, extraChance);
      currentRng = rngAfterBonusRoll;
      if (bonusTriggered) {
        const bonusCandidates: WeightedCandidate<MonsterLootSlotBEntry>[] = slotB.entries.map(
          (entry) => ({ item: entry, weight: entry.weight }),
        );
        const [bonusPicked, rngAfterBonusPick] = pickWeighted(currentRng, bonusCandidates);
        currentRng = rngAfterBonusPick;
        if (bonusPicked) {
          const [bonusQty, rngAfterBonusQty] = nextInt(
            currentRng,
            bonusPicked.minQty,
            bonusPicked.maxQty,
          );
          currentRng = rngAfterBonusQty;
          const bonusMat = getMaterialById(bonusPicked.materialId);
          drops.push({
            slot: 'B',
            materialId: bonusMat.id,
            materialName: bonusMat.name,
            rarityLabel: bonusMat.rarityLabel,
            qty: bonusQty,
            triggeredPity: false,
          });
        }
      }
    }
  }

  // === Slot C：独立稀有概率 + 保底计数 ===
  for (const entry of monster.loot.slotC) {
    const material = getMaterialById(entry.materialId);
    const pityBefore = getPityCount(currentPity, monster.id, entry.materialId);
    const isPityGuaranteed = pityBefore + 1 >= entry.pityThreshold;

    let dropped = false;
    let triggeredPity = false;

    if (isPityGuaranteed) {
      dropped = true;
      triggeredPity = true;
    } else {
      const [rolled, rngAfterRoll] = rollChance(currentRng, entry.baseChance);
      currentRng = rngAfterRoll;
      dropped = rolled;
    }

    let qty = 0;
    let pityAfter = pityBefore;

    if (dropped) {
      const [rolledQty, rngAfterQty] = nextInt(currentRng, entry.minQty, entry.maxQty);
      currentRng = rngAfterQty;
      qty = rolledQty;
      currentPity = resetPityCount(currentPity, monster.id, entry.materialId);
      pityAfter = 0;

      drops.push({
        slot: 'C',
        materialId: material.id,
        materialName: material.name,
        rarityLabel: material.rarityLabel,
        qty,
        triggeredPity,
      });
    } else {
      currentPity = incrementPityCount(currentPity, monster.id, entry.materialId);
      pityAfter = pityBefore + 1;
    }

    slotCDetails.push({
      materialId: material.id,
      materialName: material.name,
      dropped,
      qty,
      baseChance: entry.baseChance,
      pityBefore,
      pityAfter,
      pityThreshold: entry.pityThreshold,
      triggeredPity,
    });
  }

  const dropText = drops
    .map(
      (d) =>
        `[Slot ${d.slot}] ${d.materialName}×${d.qty}${d.triggeredPity ? '（保底必出！）' : ''}`,
    )
    .join('、');

  const lootEvent: FactEvent = {
    turn,
    type: 'LOOT_RESOLVED',
    actor: 'SYSTEM',
    message: `战利品结算（+${monster.expReward} EXP，+${copperReward} 铜币）：${dropText || '无材料掉落'}。`,
    payload: {
      monsterId: monster.id,
      expReward: monster.expReward,
      copperReward,
      slotBEmptyRemoved: removeEmptySlot,
      slotBRolledEmpty,
      drops,
      slotCDetails,
    },
  };

  return {
    result: {
      monsterId: monster.id,
      monsterName: monster.name,
      expReward: monster.expReward,
      copperReward,
      drops,
      slotBEmptyRemoved: removeEmptySlot,
      slotBRolledEmpty,
      slotCDetails,
    },
    pityTracker: currentPity,
    rng: currentRng,
    events: [lootEvent],
  };
}

/**
 * 列出所有配置了 Slot C 稀有掉落的魔物与当前保底计数进度（供 UI 与测试读取）。
 */
export function getAllPityProgress(pityTracker: PityTracker): readonly PityProgressRow[] {
  const rows: PityProgressRow[] = [];
  for (const monster of MONSTERS_DATA) {
    for (const entry of monster.loot.slotC) {
      const material = getMaterialById(entry.materialId);
      const pityCount = getPityCount(pityTracker, monster.id, entry.materialId);
      rows.push({
        monsterId: monster.id,
        monsterName: monster.name,
        materialId: material.id,
        materialName: material.name,
        baseChance: entry.baseChance,
        pityCount,
        pityThreshold: entry.pityThreshold,
        guaranteedNext: pityCount + 1 >= entry.pityThreshold,
      });
    }
  }
  return rows;
}
```

## 六、四层生态与动态经济引擎（src/engine/ecology/ & economy/ & crafting/）

### [22] `src/engine/ecology/index.ts`

- **作用**：生态模块统一导出。
- **规模**：3 行 / 57 字节

```ts
export * from './types.ts';
export * from './engine.ts';
```

### [23] `src/engine/ecology/types.ts`

- **作用**：四层生态密度、区域互斥事件（封路/外溢/精英异动/丰收）与每日简报类型。
- **规模**：66 行 / 1900 字节

```ts
import type { EdgeStatus } from '../types.ts';

export interface EcologyDensity {
  readonly prey: number;
  readonly predator: number;
  readonly apex: number;
  readonly lord: number;
}

export type RegionEventType =
  | 'ROAD_BLOCKADE'
  | 'PREDATOR_SPILLOVER'
  | 'APEX_AWAKENING'
  | 'BOUNTIFUL_HARVEST';

export interface RegionActiveEvent {
  readonly id: string;
  readonly type: RegionEventType;
  readonly regionId: string;
  readonly title: string;
  readonly description: string;
  readonly startedDay: number;
  readonly affectedEdgeId: string | null;
  readonly roadStatus: EdgeStatus | null;
  readonly priority: number;
  readonly remainingDays: number | null;
  readonly spilloverDays: number;
  readonly clearedKills: number;
  readonly clearTargetKills: number;
}

export interface RegionEcologyState {
  readonly regionId: string;
  readonly density: EcologyDensity;
  readonly activeEvent: RegionActiveEvent | null;
  readonly queuedEvents: readonly RegionActiveEvent[];
  readonly eliteRespawnDaysLeft: Readonly<Record<string, number>>;
  readonly roadRecoveryDaysLeft: number;
  readonly bountifulDaysLeft: number;
}

export type BriefingSeverity = 'INFO' | 'WARN' | 'DANGER' | 'BOUNTY';

export interface EcologyBriefingItem {
  readonly id: string;
  readonly day: number;
  readonly regionId: string;
  readonly regionName: string;
  readonly severity: BriefingSeverity;
  readonly tag: string;
  readonly text: string;
}

export interface RegionEcologySummaryView {
  readonly regionId: string;
  readonly regionName: string;
  readonly density: EcologyDensity;
  readonly primaryEdgeId: string | null;
  readonly roadStatus: EdgeStatus;
  readonly activeEvent: RegionActiveEvent | null;
  readonly queuedEventCount: number;
  readonly eliteRespawnDaysLeft: Readonly<Record<string, number>>;
  readonly roadRecoveryDaysLeft: number;
  readonly bountifulDaysLeft: number;
}
```

### [24] `src/engine/ecology/engine.ts`

- **作用**：四层生态演进方程（含承载力阻尼防误封）、互斥事件队列、道路封锁联动及 3 条/日《每日生态简报》生成器。
- **规模**：1105 行 / 37875 字节

```ts
import {
  EDGES_DATA,
  getMonsterById,
  getNodeById,
  getRegionById,
  QUESTS_DATA,
  REGIONS_DATA,
} from '../data.ts';
import { appendFactLogs } from '../logs.ts';
import { nextInt, type RngState } from '../rng.ts';
import type { EdgeStatus, FactEvent, GameState } from '../types.ts';
import type {
  EcologyBriefingItem,
  EcologyDensity,
  RegionActiveEvent,
  RegionEcologyState,
  RegionEcologySummaryView,
  RegionEventType,
} from './types.ts';

export const ECOLOGY_PREY_SPILLOVER_THRESHOLD = 25;
export const ECOLOGY_PREDATOR_GROWTH_PREY_THRESHOLD = 40;
export const ECOLOGY_PREDATOR_BLOCKADE_THRESHOLD = 80;
export const ECOLOGY_APEX_PRESSURE_THRESHOLD = 65;
export const ECOLOGY_ROAD_RECOVERY_DAYS = 3;
export const ECOLOGY_LORD_BOUNTIFUL_DAYS = 14;
export const BLOCKADE_CLEAR_TARGET_KILLS = 4;

export const EVENT_PRIORITY: Readonly<Record<RegionEventType, number>> = {
  ROAD_BLOCKADE: 100,
  PREDATOR_SPILLOVER: 80,
  APEX_AWAKENING: 50,
  BOUNTIFUL_HARVEST: 30,
};

function clampDensity(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * 获取指定野外区域连通灰棘堡的主干商路边 ID（若为城镇或无直连边则返回 null）。
 */
export function getRegionPrimaryTradeEdgeId(regionId: string): string | null {
  const directEdge = EDGES_DATA.find(
    (e) =>
      e.regionId === regionId &&
      (e.fromNodeId === 'town_greythorn' || e.toNodeId === 'town_greythorn'),
  );
  if (directEdge) {
    return directEdge.id;
  }
  const fallbackEdge = EDGES_DATA.find((e) => e.regionId === regionId);
  return fallbackEdge ? fallbackEdge.id : null;
}

/**
 * 获取区域主要掠食者 ID（用于封路突入清剿与外溢遭遇注入）。
 */
export function getRegionPrimaryPredatorId(regionId: string): string | null {
  const region = getRegionById(regionId);
  return region.monsterNiches.predator[0] ?? null;
}

/**
 * 根据道路状态返回遇敌率倍率：OPEN=1.0, HAZARD=2.0, BLOCKED=0（阻断普通通行）。
 */
export function getEdgeEncounterMultiplier(status: EdgeStatus): number {
  if (status === 'HAZARD') return 2.0;
  if (status === 'BLOCKED') return 0;
  return 1.0;
}

export function getRoadStatusLabel(status: EdgeStatus): string {
  if (status === 'BLOCKED') return '封锁 (BLOCKED)';
  if (status === 'HAZARD') return '警戒 (HAZARD)';
  return '畅通 (OPEN)';
}

/**
 * 构建所有野外区域的初始四层生态位状态表（唯一真源来自 data/map/regions.json）。
 */
export function createInitialEcologyState(): Readonly<Record<string, RegionEcologyState>> {
  const map: Record<string, RegionEcologyState> = {};
  for (const region of REGIONS_DATA) {
    if (!region.isWilderness || !region.defaultEcology) {
      continue;
    }
    map[region.id] = {
      regionId: region.id,
      density: {
        prey: clampDensity(region.defaultEcology.prey),
        predator: clampDensity(region.defaultEcology.predator),
        apex: clampDensity(region.defaultEcology.apex),
        lord: clampDensity(region.defaultEcology.lord),
      },
      activeEvent: null,
      queuedEvents: [],
      eliteRespawnDaysLeft: {},
      roadRecoveryDaysLeft: 0,
      bountifulDaysLeft: 0,
    };
  }
  return map;
}

export function createRegionEvent(
  type: RegionEventType,
  regionId: string,
  day: number,
  overrides?: Partial<Pick<RegionActiveEvent, 'spilloverDays' | 'clearedKills' | 'remainingDays'>>,
): RegionActiveEvent {
  const region = getRegionById(regionId);
  const primaryEdgeId = getRegionPrimaryTradeEdgeId(regionId);
  const predatorId = getRegionPrimaryPredatorId(regionId);
  const predatorName = predatorId ? getMonsterById(predatorId).name : '中层掠食者';
  const apexId = region.monsterNiches.apex[0];
  const apexName = apexId ? getMonsterById(apexId).name : '区域精英';

  switch (type) {
    case 'ROAD_BLOCKADE':
      return {
        id: `ev_${regionId}_blockade_d${day}`,
        type,
        regionId,
        title: `${region.name}商路封锁`,
        description: `${predatorName}大规模盘踞主干商路，商队与常规通行被迫中断，需清剿掠食者或完成公会疏通委托以恢复畅通。`,
        startedDay: day,
        affectedEdgeId: primaryEdgeId,
        roadStatus: 'BLOCKED',
        priority: EVENT_PRIORITY.ROAD_BLOCKADE,
        remainingDays: overrides?.remainingDays ?? null,
        spilloverDays: overrides?.spilloverDays ?? 0,
        clearedKills: overrides?.clearedKills ?? 0,
        clearTargetKills: BLOCKADE_CLEAR_TARGET_KILLS,
      };
    case 'PREDATOR_SPILLOVER':
      return {
        id: `ev_${regionId}_spillover_d${day}`,
        type,
        regionId,
        title: `${predatorName}饥饿外溢`,
        description: `${region.name}底层猎物骤减，饥饿的${predatorName}正逼近商路边缘骚扰过往旅人，道路进入警戒状态（遇敌率翻倍）。`,
        startedDay: day,
        affectedEdgeId: primaryEdgeId,
        roadStatus: 'HAZARD',
        priority: EVENT_PRIORITY.PREDATOR_SPILLOVER,
        remainingDays: overrides?.remainingDays ?? null,
        spilloverDays: overrides?.spilloverDays ?? 1,
        clearedKills: overrides?.clearedKills ?? 0,
        clearTargetKills: BLOCKADE_CLEAR_TARGET_KILLS,
      };
    case 'APEX_AWAKENING':
      return {
        id: `ev_${regionId}_apex_d${day}`,
        type,
        regionId,
        title: `精英异动：${apexName}巡游`,
        description: `${region.name}星素波动加剧，精英魔物「${apexName}」频繁现身巢穴周边，狩猎压制可稳定区域生态。`,
        startedDay: day,
        affectedEdgeId: null,
        roadStatus: null,
        priority: EVENT_PRIORITY.APEX_AWAKENING,
        remainingDays: overrides?.remainingDays ?? 3,
        spilloverDays: 0,
        clearedKills: 0,
        clearTargetKills: 1,
      };
    case 'BOUNTIFUL_HARVEST':
      return {
        id: `ev_${regionId}_bountiful_d${day}`,
        type,
        regionId,
        title: `${region.name}丰饶期（14日）`,
        description: `区域领主压制解除后地脉趋于温和，${region.name}进入长达 ${ECOLOGY_LORD_BOUNTIFUL_DAYS} 个游戏日的丰饶期，野外采集产出 +25% 且商行供给充裕。`,
        startedDay: day,
        affectedEdgeId: null,
        roadStatus: null,
        priority: EVENT_PRIORITY.BOUNTIFUL_HARVEST,
        remainingDays: overrides?.remainingDays ?? ECOLOGY_LORD_BOUNTIFUL_DAYS,
        spilloverDays: 0,
        clearedKills: 0,
        clearTargetKills: 0,
      };
  }
}

/**
 * 区域互斥主控事件槽调度器：
 * - 每个区域同一时刻最多 1 个 activeEvent；
 * - 若新事件优先级更高，则接管主控槽（同源外溢升级为封锁时直接晋升，不留旧外溢在队列）；
 * - 若新事件优先级不高于当前主控事件，则按类型去重排入 queuedEvents，绝不同时修改同一条道路状态。
 */
export function enqueueOrActivateRegionEvent(
  regionState: RegionEcologyState,
  candidate: RegionActiveEvent,
): {
  readonly regionState: RegionEcologyState;
  readonly activated: boolean;
  readonly queued: boolean;
} {
  const current = regionState.activeEvent;

  if (!current) {
    return {
      regionState: {
        ...regionState,
        activeEvent: candidate,
        queuedEvents: regionState.queuedEvents.filter((e) => e.type !== candidate.type),
      },
      activated: true,
      queued: false,
    };
  }

  if (current.type === candidate.type) {
    // 同一类型事件原位刷新，不重复入队
    const merged: RegionActiveEvent = {
      ...current,
      spilloverDays: Math.max(current.spilloverDays, candidate.spilloverDays),
      remainingDays: candidate.remainingDays ?? current.remainingDays,
    };
    return {
      regionState: {
        ...regionState,
        activeEvent: merged,
      },
      activated: false,
      queued: false,
    };
  }

  if (candidate.priority > current.priority) {
    // 若由饥饿外溢晋升为商路封锁，继承已击杀清剿进度，不再把旧外溢留入队列
    const isEscalation =
      current.type === 'PREDATOR_SPILLOVER' && candidate.type === 'ROAD_BLOCKADE';
    const promoted: RegionActiveEvent = isEscalation
      ? {
          ...candidate,
          clearedKills: current.clearedKills,
        }
      : candidate;

    const nextQueue = regionState.queuedEvents.filter(
      (e) => e.type !== candidate.type && e.type !== current.type,
    );
    if (!isEscalation) {
      nextQueue.push(current);
      nextQueue.sort((a, b) => b.priority - a.priority);
    }

    return {
      regionState: {
        ...regionState,
        activeEvent: promoted,
        queuedEvents: nextQueue,
      },
      activated: true,
      queued: false,
    };
  }

  // 当前主控事件优先级 >= 新事件：新事件仅入队（按类型去重），不干扰当前主控事件与道路状态
  const alreadyQueued = regionState.queuedEvents.some((e) => e.type === candidate.type);
  if (alreadyQueued) {
    return {
      regionState,
      activated: false,
      queued: false,
    };
  }

  const nextQueue = [...regionState.queuedEvents, candidate].sort(
    (a, b) => b.priority - a.priority,
  );
  return {
    regionState: {
      ...regionState,
      queuedEvents: nextQueue,
    },
    activated: false,
    queued: true,
  };
}

/**
 * 清除当前主控事件，并从 queuedEvents 晋升最高优先级的有效排队事件。
 */
export function clearActiveRegionEvent(regionState: RegionEcologyState): RegionEcologyState {
  if (!regionState.activeEvent) {
    return regionState;
  }
  const [nextActive, ...rest] = regionState.queuedEvents;
  return {
    ...regionState,
    activeEvent: nextActive ?? null,
    queuedEvents: rest,
  };
}

/**
 * 检查某魔物当前是否处于精英/领主重生冷却期。
 */
export function getMonsterRespawnCooldownDays(state: GameState, monsterId: string): number {
  const mon = getMonsterById(monsterId);
  const regionEco = state.ecology[mon.regionId];
  if (!regionEco) return 0;
  return Math.max(0, Math.floor(regionEco.eliteRespawnDaysLeft[monsterId] ?? 0));
}

/**
 * 玩家击杀魔物后的实时生态密度微调 + 精英冷却 + 封锁清剿计数。
 */
export function applyMonsterKillToEcology(
  state: GameState,
  monsterId: string,
): { readonly state: GameState; readonly events: readonly FactEvent[] } {
  const mon = getMonsterById(monsterId);
  const regionEco = state.ecology[mon.regionId];
  if (!regionEco) {
    return { state, events: [] };
  }

  const events: FactEvent[] = [];
  let nextDensity: EcologyDensity = { ...regionEco.density };
  const nextRespawns: Record<string, number> = { ...regionEco.eliteRespawnDaysLeft };
  let nextActive = regionEco.activeEvent;
  let nextQueued = regionEco.queuedEvents;
  let nextBountiful = regionEco.bountifulDaysLeft;

  if (mon.niche === 'PREY') {
    nextDensity = {
      ...nextDensity,
      prey: clampDensity(nextDensity.prey - 8),
    };
  } else if (mon.niche === 'PREDATOR') {
    nextDensity = {
      ...nextDensity,
      predator: clampDensity(nextDensity.predator - 7),
    };
    if (
      nextActive &&
      (nextActive.type === 'PREDATOR_SPILLOVER' || nextActive.type === 'ROAD_BLOCKADE')
    ) {
      nextActive = {
        ...nextActive,
        clearedKills: nextActive.clearedKills + 1,
      };
    }
  } else if (mon.niche === 'APEX') {
    nextDensity = {
      ...nextDensity,
      apex: 0,
      predator: clampDensity(nextDensity.predator - 12),
    };
    if (mon.respawnCooldownDays > 0) {
      nextRespawns[mon.id] = mon.respawnCooldownDays;
    }
    if (nextActive?.type === 'APEX_AWAKENING') {
      const [promoted, ...rest] = nextQueued;
      nextActive = promoted ?? null;
      nextQueued = rest;
    }
    events.push({
      turn: 0,
      type: 'ECOLOGY_SHIFTED',
      actor: 'SYSTEM',
      message: `精英魔物「${mon.name}」已被讨伐，${getRegionById(mon.regionId).name}骚乱得到压制（重生冷却 ${mon.respawnCooldownDays} 游戏日）。`,
      payload: {
        regionId: mon.regionId,
        monsterId: mon.id,
        respawnCooldownDays: mon.respawnCooldownDays,
      },
    });
  } else if (mon.niche === 'LORD') {
    nextDensity = {
      ...nextDensity,
      lord: 0,
    };
    if (mon.respawnCooldownDays > 0) {
      nextRespawns[mon.id] = mon.respawnCooldownDays;
    }
    nextBountiful = ECOLOGY_LORD_BOUNTIFUL_DAYS;
    const bountifulEvent = createRegionEvent('BOUNTIFUL_HARVEST', mon.regionId, state.world.day);
    const scheduled = enqueueOrActivateRegionEvent(
      {
        ...regionEco,
        density: nextDensity,
        activeEvent: nextActive,
        queuedEvents: nextQueued,
        eliteRespawnDaysLeft: nextRespawns,
        bountifulDaysLeft: nextBountiful,
      },
      bountifulEvent,
    );
    nextActive = scheduled.regionState.activeEvent;
    nextQueued = scheduled.regionState.queuedEvents;
    events.push({
      turn: 0,
      type: 'ECOLOGY_EVENT_TRIGGERED',
      actor: 'SYSTEM',
      message: `区域领主「${mon.name}」倒下，${getRegionById(mon.regionId).name}进入持续 ${ECOLOGY_LORD_BOUNTIFUL_DAYS} 日的丰饶期！`,
      payload: {
        regionId: mon.regionId,
        eventType: 'BOUNTIFUL_HARVEST',
        bountifulDays: ECOLOGY_LORD_BOUNTIFUL_DAYS,
      },
    });
  }

  let updatedRegionEco: RegionEcologyState = {
    ...regionEco,
    density: nextDensity,
    activeEvent: nextActive,
    queuedEvents: nextQueued,
    eliteRespawnDaysLeft: nextRespawns,
    bountifulDaysLeft: nextBountiful,
  };

  let nextState: GameState = {
    ...state,
    ecology: {
      ...state.ecology,
      [mon.regionId]: updatedRegionEco,
    },
  };

  // 击败区域领主后立刻刷新当日《每日生态简报》并清空旧酒馆传闻，使 14 日丰饶期即刻呈现在公会与酒馆中
  if (mon.niche === 'LORD') {
    nextState = {
      ...nextState,
      dailyBriefings: generateDailyEcologyBriefings(nextState),
      narrative: {
        ...nextState.narrative,
        latestTavernGossip: null,
      },
    };
  }

  if (events.length > 0) {
    nextState = appendFactLogs(nextState, events);
  }

  // 若区域正处于外溢/封锁且没有进行中的该区「疏通商路」委托，累计清剿 4 只中层掠食者即可直接疏通商路
  if (
    mon.niche === 'PREDATOR' &&
    updatedRegionEco.activeEvent &&
    (updatedRegionEco.activeEvent.type === 'PREDATOR_SPILLOVER' ||
      updatedRegionEco.activeEvent.type === 'ROAD_BLOCKADE') &&
    updatedRegionEco.activeEvent.clearedKills >= updatedRegionEco.activeEvent.clearTargetKills
  ) {
    const hasActiveClearanceQuest = QUESTS_DATA.some((q) => {
      if (q.category !== 'ROAD_CLEARANCE' || q.regionId !== mon.regionId) return false;
      const prog = nextState.quests[q.id];
      return prog?.status === 'ACTIVE' || prog?.status === 'READY';
    });

    if (!hasActiveClearanceQuest) {
      const resolved = resolveRegionRoadDisruption(
        nextState,
        mon.regionId,
        `已清剿 ${updatedRegionEco.activeEvent.clearedKills} 只${mon.name}，商路障碍解除`,
      );
      return {
        state: resolved.state,
        events: [...events, ...resolved.events],
      };
    }
  }

  return { state: nextState, events };
}

/**
 * 玩家采集资源时微调对应野外区域底层生态供给密度。
 */
export function applyGatherToEcology(
  state: GameState,
  nodeId: string,
  totalGatheredQty: number,
): GameState {
  if (totalGatheredQty <= 0) {
    return state;
  }
  const node = getNodeById(nodeId);
  const regionEco = state.ecology[node.regionId];
  if (!regionEco) {
    return state;
  }
  const delta = Math.min(3, Math.max(1, totalGatheredQty));
  return {
    ...state,
    ecology: {
      ...state.ecology,
      [node.regionId]: {
        ...regionEco,
        density: {
          ...regionEco.density,
          prey: clampDensity(regionEco.density.prey - delta),
        },
      },
    },
  };
}

/**
 * 完成清剿 / 交付疏通商路委托后：解除区域道路封锁或外溢事件、恢复道路为 OPEN、并开启 3 游戏日物价回落期。
 */
export function resolveRegionRoadDisruption(
  state: GameState,
  regionId: string,
  reasonLabel: string,
): { readonly state: GameState; readonly events: readonly FactEvent[] } {
  const regionEco = state.ecology[regionId];
  if (!regionEco) {
    return { state, events: [] };
  }

  const primaryEdgeId = getRegionPrimaryTradeEdgeId(regionId);
  const prevEdgeStatus = primaryEdgeId
    ? (state.world.edgeStatuses[primaryEdgeId] ?? 'OPEN')
    : 'OPEN';

  const isRoadEvent =
    regionEco.activeEvent?.type === 'PREDATOR_SPILLOVER' ||
    regionEco.activeEvent?.type === 'ROAD_BLOCKADE';

  const clearedEcoBase = isRoadEvent ? clearActiveRegionEvent(regionEco) : regionEco;
  const stabilizedEco: RegionEcologyState = {
    ...clearedEcoBase,
    density: {
      ...clearedEcoBase.density,
      prey: Math.max(clearedEcoBase.density.prey, 35),
      predator: Math.min(clearedEcoBase.density.predator, 48),
    },
    roadRecoveryDaysLeft: ECOLOGY_ROAD_RECOVERY_DAYS,
  };

  const nextEdgeStatuses: Record<string, EdgeStatus> = { ...state.world.edgeStatuses };
  if (primaryEdgeId) {
    nextEdgeStatuses[primaryEdgeId] = stabilizedEco.activeEvent?.roadStatus ?? 'OPEN';
  }

  const events: FactEvent[] = [];
  const region = getRegionById(regionId);
  if (isRoadEvent && regionEco.activeEvent) {
    events.push({
      turn: 0,
      type: 'ECOLOGY_EVENT_RESOLVED',
      actor: 'SYSTEM',
      message: `【${region.name}】${regionEco.activeEvent.title}已解除（${reasonLabel}），商路恢复畅通，物价将在 ${ECOLOGY_ROAD_RECOVERY_DAYS} 个游戏日内逐步回落。`,
      payload: {
        regionId,
        eventType: regionEco.activeEvent.type,
        roadRecoveryDaysLeft: ECOLOGY_ROAD_RECOVERY_DAYS,
      },
    });
  }

  if (primaryEdgeId && prevEdgeStatus !== 'OPEN') {
    events.push({
      turn: 0,
      type: 'ROAD_STATUS_CHANGED',
      actor: 'SYSTEM',
      message: `【道路畅通】${region.name}主干商路状态由「${getRoadStatusLabel(prevEdgeStatus)}」恢复为「畅通 (OPEN)」。`,
      payload: {
        regionId,
        edgeId: primaryEdgeId,
        fromStatus: prevEdgeStatus,
        toStatus: 'OPEN',
      },
    });
  }

  let nextState: GameState = {
    ...state,
    world: {
      ...state.world,
      edgeStatuses: nextEdgeStatuses,
    },
    ecology: {
      ...state.ecology,
      [regionId]: stabilizedEco,
    },
  };

  if (events.length > 0) {
    nextState = appendFactLogs(nextState, events);
  }

  return { state: nextState, events };
}

/**
 * 每日推进 Step 1：按蓝图规则演进全部野外区域 4 层生态密度与冷却计数。
 */
export function evolveAllRegionsEcology(
  ecology: Readonly<Record<string, RegionEcologyState>>,
  rng: RngState,
): {
  readonly ecology: Readonly<Record<string, RegionEcologyState>>;
  readonly rng: RngState;
} {
  let currentRng = rng;
  const nextEcology: Record<string, RegionEcologyState> = {};

  for (const region of REGIONS_DATA) {
    if (!region.isWilderness || !region.defaultEcology) {
      continue;
    }
    const prev = ecology[region.id] ?? {
      regionId: region.id,
      density: { ...region.defaultEcology },
      activeEvent: null,
      queuedEvents: [],
      eliteRespawnDaysLeft: {},
      roadRecoveryDaysLeft: 0,
      bountifulDaysLeft: 0,
    };

    // 1. 递减精英/领主重生冷却
    const nextRespawns: Record<string, number> = {};
    let apexRespawned = false;
    let lordRespawned = false;
    for (const [monId, daysLeft] of Object.entries(prev.eliteRespawnDaysLeft)) {
      const nextDays = Math.max(0, Math.floor(daysLeft) - 1);
      if (nextDays > 0) {
        nextRespawns[monId] = nextDays;
      } else {
        const mon = getMonsterById(monId);
        if (mon.niche === 'APEX') apexRespawned = true;
        if (mon.niche === 'LORD') lordRespawned = true;
      }
    }

    const nextRoadRecovery = Math.max(0, prev.roadRecoveryDaysLeft - 1);
    const nextBountiful = Math.max(0, prev.bountifulDaysLeft - 1);

    // 2. 四层密度自然演进（底层自然增长 +6、受中层捕食消耗；中层依赖底层）
    const [noise, rngAfterNoise] = nextInt(currentRng, -1, 1);
    currentRng = rngAfterNoise;

    const { prey, predator, apex, lord } = prev.density;
    const preyGrowth = 6 + (nextBountiful > 0 ? 2 : 0);
    const predatorConsumption = Math.round(predator * 0.1);
    const nextPrey = clampDensity(prey + preyGrowth - predatorConsumption + noise);

    let predatorDelta = 0;
    if (prey >= ECOLOGY_PREDATOR_GROWTH_PREY_THRESHOLD) {
      // 自然承载力阻尼：无人干预时掠食者在 66~75 区间柔性震荡，减少无端长期封路，但仍保留生态波动与玩家干预触发空间
      if (predator >= 75) {
        predatorDelta = -1;
      } else if (predator >= 66) {
        predatorDelta = 1;
      } else {
        predatorDelta = 3;
      }
      if (apex >= 55) {
        predatorDelta -= 2;
      }
    } else if (prey < ECOLOGY_PREY_SPILLOVER_THRESHOLD) {
      // 底层猎物枯竭：掠食者饥饿缓慢损耗（保留足够时间触发外溢与封锁，同时 100 天长跑可自然回落）
      predatorDelta = predator >= 55 ? -4 : -2;
    } else {
      // 25..39 过渡区间：轻度自然波动
      predatorDelta = predator > 62 ? -2 : 0;
    }
    const nextPredator = clampDensity(predator + predatorDelta);

    // 精英演进
    let nextApex = apex;
    const hasApex = region.monsterNiches.apex.length > 0;
    const apexOnCooldown = region.monsterNiches.apex.some((id) => (nextRespawns[id] ?? 0) > 0);
    if (!hasApex || apexOnCooldown) {
      nextApex = 0;
    } else if (apexRespawned) {
      nextApex = 25;
    } else if (nextPredator >= ECOLOGY_APEX_PRESSURE_THRESHOLD) {
      nextApex = clampDensity(apex + 8);
    } else if (apex < 25) {
      nextApex = clampDensity(apex + 2);
    } else if (apex > 35) {
      nextApex = clampDensity(apex - 2);
    }

    // 领主演进
    let nextLord = lord;
    const hasLord = region.monsterNiches.lord.length > 0;
    const lordOnCooldown = region.monsterNiches.lord.some((id) => (nextRespawns[id] ?? 0) > 0);
    if (!hasLord || lordOnCooldown) {
      nextLord = 0;
    } else if (lordRespawned) {
      nextLord = 100;
    }

    nextEcology[region.id] = {
      ...prev,
      density: {
        prey: nextPrey,
        predator: nextPredator,
        apex: nextApex,
        lord: nextLord,
      },
      eliteRespawnDaysLeft: nextRespawns,
      roadRecoveryDaysLeft: nextRoadRecovery,
      bountifulDaysLeft: nextBountiful,
    };
  }

  return {
    ecology: nextEcology,
    rng: currentRng,
  };
}

/**
 * 每日推进 Step 2：按生态密度与区域互斥事件槽规则，更新主控事件并同步关联道路状态（OPEN / HAZARD / BLOCKED）。
 */
export function updateRegionEventsAndRoads(
  ecology: Readonly<Record<string, RegionEcologyState>>,
  edgeStatuses: Readonly<Record<string, EdgeStatus>>,
  day: number,
): {
  readonly ecology: Readonly<Record<string, RegionEcologyState>>;
  readonly edgeStatuses: Readonly<Record<string, EdgeStatus>>;
  readonly events: readonly FactEvent[];
} {
  const nextEcology: Record<string, RegionEcologyState> = {};
  const nextEdgeStatuses: Record<string, EdgeStatus> = { ...edgeStatuses };
  const events: FactEvent[] = [];

  for (const region of REGIONS_DATA) {
    if (!region.isWilderness || !region.defaultEcology) {
      continue;
    }
    let regState = ecology[region.id];
    if (!regState) {
      continue;
    }

    const primaryEdgeId = getRegionPrimaryTradeEdgeId(region.id);
    const prevRoadStatus: EdgeStatus = primaryEdgeId
      ? (edgeStatuses[primaryEdgeId] ?? 'OPEN')
      : 'OPEN';

    // 2a. 先处理带 remainingDays 的主控事件倒计时自然到期
    if (regState.activeEvent && regState.activeEvent.remainingDays !== null) {
      const nextRem =
        regState.activeEvent.type === 'BOUNTIFUL_HARVEST'
          ? regState.bountifulDaysLeft
          : regState.activeEvent.remainingDays - 1;
      if (nextRem <= 0) {
        const expired = regState.activeEvent;
        regState = clearActiveRegionEvent(regState);
        events.push({
          turn: 0,
          type: 'ECOLOGY_EVENT_RESOLVED',
          actor: 'SYSTEM',
          message: `【${region.name}】区域事件「${expired.title}」已自然结束。`,
          payload: { regionId: region.id, eventType: expired.type },
        });
      } else {
        regState = {
          ...regState,
          activeEvent: { ...regState.activeEvent, remainingDays: nextRem },
        };
      }
    }

    const { prey, predator, apex } = regState.density;

    // 2b. 检查既有道路危机是否因生态自然回稳而消退（100 天无干预演化防死锁）
    if (
      regState.activeEvent &&
      (regState.activeEvent.type === 'PREDATOR_SPILLOVER' ||
        regState.activeEvent.type === 'ROAD_BLOCKADE')
    ) {
      const crisisSubsided =
        prey >= 35 && predator < 55 && regState.activeEvent.startedDay < day;
      if (crisisSubsided) {
        const resolvedEv = regState.activeEvent;
        regState = {
          ...clearActiveRegionEvent(regState),
          roadRecoveryDaysLeft: ECOLOGY_ROAD_RECOVERY_DAYS,
        };
        events.push({
          turn: 0,
          type: 'ECOLOGY_EVENT_RESOLVED',
          actor: 'SYSTEM',
          message: `【${region.name}】随着种群趋稳，「${resolvedEv.title}」逐渐平息，商路重新开放。`,
          payload: { regionId: region.id, eventType: resolvedEv.type },
        });
      }
    }

    // 2c. 按蓝图规则判定新触发事件并通过互斥槽调度
    // 规则 A：中层掠食者 >= 80 -> 立即触发「商路封锁」(BLOCKED)
    if (predator >= ECOLOGY_PREDATOR_BLOCKADE_THRESHOLD) {
      const blockade = createRegionEvent('ROAD_BLOCKADE', region.id, day);
      const res = enqueueOrActivateRegionEvent(regState, blockade);
      regState = res.regionState;
      if (res.activated) {
        events.push({
          turn: 0,
          type: 'ECOLOGY_EVENT_TRIGGERED',
          actor: 'SYSTEM',
          message: `【生态危机】${region.name}中层掠食者密度高达 ${predator}，触发「${blockade.title}」！`,
          payload: {
            regionId: region.id,
            eventType: blockade.type,
            edgeId: primaryEdgeId,
            predator,
          },
        });
      }
    } else if (prey < ECOLOGY_PREY_SPILLOVER_THRESHOLD && predator >= 15) {
      // 规则 B：底层猎物被刷至 < 25 -> 掠食者饥饿外溢；若连续 2 日仍未缓解，升级为商路封锁 (BLOCKED)
      if (regState.activeEvent?.type === 'PREDATOR_SPILLOVER') {
        const nextSpillDays = regState.activeEvent.spilloverDays + 1;
        if (nextSpillDays >= 2) {
          const blockade = createRegionEvent('ROAD_BLOCKADE', region.id, day, {
            spilloverDays: nextSpillDays,
          });
          const res = enqueueOrActivateRegionEvent(regState, blockade);
          regState = res.regionState;
          if (res.activated) {
            events.push({
              turn: 0,
              type: 'ECOLOGY_EVENT_TRIGGERED',
              actor: 'SYSTEM',
              message: `【商路封锁】${region.name}猎物持续枯竭（底层密度 ${prey}），饥饿外溢升级为「${blockade.title}」！`,
              payload: {
                regionId: region.id,
                eventType: blockade.type,
                edgeId: primaryEdgeId,
                prey,
                predator,
              },
            });
          }
        } else {
          regState = {
            ...regState,
            activeEvent: {
              ...regState.activeEvent,
              spilloverDays: nextSpillDays,
            },
          };
        }
      } else if (regState.activeEvent?.type !== 'ROAD_BLOCKADE') {
        const spillover = createRegionEvent('PREDATOR_SPILLOVER', region.id, day, {
          spilloverDays: 1,
        });
        const res = enqueueOrActivateRegionEvent(regState, spillover);
        regState = res.regionState;
        if (res.activated) {
          events.push({
            turn: 0,
            type: 'ECOLOGY_EVENT_TRIGGERED',
            actor: 'SYSTEM',
            message: `【生态预警】${region.name}底层猎物骤减至 ${prey}，触发「${spillover.title}」，商路遇敌率翻倍！`,
            payload: {
              regionId: region.id,
              eventType: spillover.type,
              edgeId: primaryEdgeId,
              prey,
              predator,
            },
          });
        }
      }
    }

    // 规则 C：精英高活跃度事件（优先级 50，受区域互斥槽约束，不可覆盖商路封锁/外溢）
    if (region.monsterNiches.apex.length > 0 && apex >= 60) {
      const apexEv = createRegionEvent('APEX_AWAKENING', region.id, day);
      const res = enqueueOrActivateRegionEvent(regState, apexEv);
      regState = res.regionState;
      if (res.activated) {
        events.push({
          turn: 0,
          type: 'ECOLOGY_EVENT_TRIGGERED',
          actor: 'SYSTEM',
          message: `【精英异动】${apexEv.description}`,
          payload: { regionId: region.id, eventType: apexEv.type, apex },
        });
      }
    }

    // 2d. 根据当前唯一主控事件同步主干道路状态
    if (primaryEdgeId) {
      const nextRoadStatus: EdgeStatus = regState.activeEvent?.roadStatus ?? 'OPEN';
      nextEdgeStatuses[primaryEdgeId] = nextRoadStatus;
      if (nextRoadStatus !== prevRoadStatus) {
        events.push({
          turn: 0,
          type: 'ROAD_STATUS_CHANGED',
          actor: 'SYSTEM',
          message: `【道路状态变更】${region.name}商路已变为「${getRoadStatusLabel(nextRoadStatus)}」。`,
          payload: {
            regionId: region.id,
            edgeId: primaryEdgeId,
            fromStatus: prevRoadStatus,
            toStatus: nextRoadStatus,
          },
        });
      }
    }

    nextEcology[region.id] = regState;
  }

  return {
    ecology: nextEcology,
    edgeStatuses: nextEdgeStatuses,
    events,
  };
}

/**
 * 构建每天清晨 2–3 条《每日生态简报》卷轴条目。
 */
export function generateDailyEcologyBriefings(
  state: Pick<GameState, 'world' | 'ecology' | 'market'>,
): readonly EcologyBriefingItem[] {
  const day = state.world.day;
  const items: EcologyBriefingItem[] = [];

  for (const region of REGIONS_DATA) {
    if (!region.isWilderness) continue;
    const eco = state.ecology[region.id];
    if (!eco) continue;

    const primaryEdgeId = getRegionPrimaryTradeEdgeId(region.id);
    const roadStatus: EdgeStatus = primaryEdgeId
      ? (state.world.edgeStatuses[primaryEdgeId] ?? 'OPEN')
      : 'OPEN';
    const predatorId = getRegionPrimaryPredatorId(region.id);
    const predatorName = predatorId ? getMonsterById(predatorId).name : '中层掠食者';
    const preyNames = region.monsterNiches.prey.map((id) => getMonsterById(id).name).join('与');

    if (roadStatus === 'BLOCKED') {
      items.push({
        id: `brief_d${day}_${region.id}`,
        day,
        regionId: region.id,
        regionName: region.name,
        severity: 'DANGER',
        tag: '封路急报',
        text: `${region.name}主干商路已被${predatorName}封锁（底层 ${eco.density.prey} / 掠食者 ${eco.density.predator}），商队通行中断，相关特产停补库存且市价看涨！`,
      });
    } else if (roadStatus === 'HAZARD') {
      items.push({
        id: `brief_d${day}_${region.id}`,
        day,
        regionId: region.id,
        regionName: region.name,
        severity: 'WARN',
        tag: '外溢预警',
        text: `${region.name}${preyNames}骤减（底层密度 ${eco.density.prey}），饥饿的${predatorName}正逼近商路边缘，道路进入警戒状态（遇敌率翻倍）。`,
      });
    } else if (eco.bountifulDaysLeft > 0) {
      items.push({
        id: `brief_d${day}_${region.id}`,
        day,
        regionId: region.id,
        regionName: region.name,
        severity: 'BOUNTY',
        tag: `丰饶期 · 余 ${eco.bountifulDaysLeft} 日`,
        text: `${region.name}区域领主压制解除，正处于丰饶期（剩余 ${eco.bountifulDaysLeft}/${ECOLOGY_LORD_BOUNTIFUL_DAYS} 日），野外采集产出 +25%，商路畅通且资源供给充沛。`,
      });
    } else if (eco.roadRecoveryDaysLeft > 0) {
      items.push({
        id: `brief_d${day}_${region.id}`,
        day,
        regionId: region.id,
        regionName: region.name,
        severity: 'INFO',
        tag: '商路回稳',
        text: `${region.name}商路已恢复畅通，商队正重新补货，受扰材料行市预计在 ${eco.roadRecoveryDaysLeft} 日内逐步回落。`,
      });
    } else if (eco.density.predator >= 65) {
      items.push({
        id: `brief_d${day}_${region.id}`,
        day,
        regionId: region.id,
        regionName: region.name,
        severity: 'WARN',
        tag: '密度偏高',
        text: `${region.name}${predatorName}族群偏高（密度 ${eco.density.predator}），若继续放任恐在数日内引发商路骚扰。`,
      });
    } else if (eco.density.prey < 35) {
      items.push({
        id: `brief_d${day}_${region.id}`,
        day,
        regionId: region.id,
        regionName: region.name,
        severity: 'WARN',
        tag: '猎物偏低',
        text: `${region.name}${preyNames}活动稀疏（底层密度 ${eco.density.prey}），请节制清剿以防掠食者饥饿外溢。`,
      });
    } else {
      items.push({
        id: `brief_d${day}_${region.id}`,
        day,
        regionId: region.id,
        regionName: region.name,
        severity: 'INFO',
        tag: '巡查平稳',
        text: `${region.name}生态读数平稳（底层 ${eco.density.prey} / 掠食者 ${eco.density.predator}），商路畅通无阻。`,
      });
    }
  }

  // 第 3 条：优先保留告警/丰饶度最高的 2 条野外区域简报，再附带 1 条灰棘堡行市简报（总计保持 2–3 条）
  const SEVERITY_PRIORITY: Readonly<Record<EcologyBriefingItem['severity'], number>> = {
    DANGER: 4,
    WARN: 3,
    BOUNTY: 2,
    INFO: 1,
  };
  const topRegionBriefings = [...items]
    .sort((a, b) => SEVERITY_PRIORITY[b.severity] - SEVERITY_PRIORITY[a.severity])
    .slice(0, 2);

  const marketEntries = Object.values(state.market.materials);
  const topMover = [...marketEntries].sort(
    (a, b) => Math.abs(b.changeFromBasePct) - Math.abs(a.changeFromBasePct),
  )[0];
  const anyBlocked = Object.values(state.world.edgeStatuses).some((s) => s === 'BLOCKED');
  const anyHazard = Object.values(state.world.edgeStatuses).some((s) => s === 'HAZARD');

  let marketBriefing: EcologyBriefingItem;
  if (topMover && Math.abs(topMover.changeFromBasePct) >= 8) {
    const sign = topMover.changeFromBasePct > 0 ? '+' : '';
    const region = getRegionById(
      topMover.blockaded || topMover.hazard
        ? (Object.values(state.ecology).find(
            (e) =>
              e.activeEvent?.type === 'ROAD_BLOCKADE' ||
              e.activeEvent?.type === 'PREDATOR_SPILLOVER',
          )?.regionId ?? 'region_greythorn')
        : 'region_greythorn',
    );
    marketBriefing = {
      id: `brief_d${day}_market`,
      day,
      regionId: region.id,
      regionName: '金色天平商行',
      severity: anyBlocked ? 'DANGER' : anyHazard ? 'WARN' : 'INFO',
      tag: anyBlocked ? '稀缺急报' : '行市风向',
      text: anyBlocked
        ? `受封路断供影响，商行多类特产出现稀缺溢价（今日波动之最较基准 ${sign}${topMover.changeFromBasePct}%），星环公会已发布紧急疏通悬赏。`
        : `今日灰棘商行行市随生态波动更新，最大变动材料较基准 ${sign}${topMover.changeFromBasePct}%，详情请阅《行市看板》。`,
    };
  } else {
    marketBriefing = {
      id: `brief_d${day}_market`,
      day,
      regionId: 'region_greythorn',
      regionName: '金色天平商行',
      severity: 'INFO',
      tag: '行市平稳',
      text: `灰棘堡商行今日 ${marketEntries.length} 类材料报价总体平稳，每日限量铁锭与草药补给已于清晨补齐。`,
    };
  }

  return [...topRegionBriefings, marketBriefing];
}

/**
 * 构建 UI 展示用的两片野外区域生态快照摘要。
 */
export function buildRegionEcologySummaries(state: GameState): readonly RegionEcologySummaryView[] {
  return REGIONS_DATA.filter((r) => r.isWilderness).map((region) => {
    const eco = state.ecology[region.id];
    const primaryEdgeId = getRegionPrimaryTradeEdgeId(region.id);
    const roadStatus: EdgeStatus = primaryEdgeId
      ? (state.world.edgeStatuses[primaryEdgeId] ?? 'OPEN')
      : 'OPEN';
    return {
      regionId: region.id,
      regionName: region.name,
      density: eco?.density ?? { prey: 50, predator: 50, apex: 0, lord: 0 },
      primaryEdgeId,
      roadStatus,
      activeEvent: eco?.activeEvent ?? null,
      queuedEventCount: eco?.queuedEvents.length ?? 0,
      eliteRespawnDaysLeft: eco?.eliteRespawnDaysLeft ?? {},
      roadRecoveryDaysLeft: eco?.roadRecoveryDaysLeft ?? 0,
      bountifulDaysLeft: eco?.bountifulDaysLeft ?? 0,
    };
  });
}

/**
 * 判断某个节点当前是否可因生态外溢注入区域掠食者到遭遇池中。
 */
export function isPredatorSpilloverActive(state: GameState, regionId: string): boolean {
  const eco = state.ecology[regionId];
  return (
    eco?.activeEvent?.type === 'PREDATOR_SPILLOVER' ||
    eco?.activeEvent?.type === 'ROAD_BLOCKADE'
  );
}
```

### [25] `src/engine/economy/index.ts`

- **作用**：经济模块统一导出。
- **规模**：3 行 / 57 字节

```ts
export * from './types.ts';
export * from './engine.ts';
```

### [26] `src/engine/economy/types.ts`

- **作用**：动态市场报价、库存、物价趋势与交易结果元数据类型。
- **规模**：83 行 / 2649 字节

```ts
import type { EquipmentInstance, ShopEquipmentOffer } from '../types.ts';

export type PriceTrend = 'UP' | 'DOWN' | 'FLAT';

/**
 * 动态物价乘数纯参数接口（保留兼容 M3 显式覆写，未传入时默认读取 GameState.market 动态行市）。
 */
export interface MarketPriceContext {
  readonly materialMultipliers?: Readonly<Record<string, number>>;
  readonly consumableMultipliers?: Readonly<Record<string, number>>;
}

export interface MaterialMarketState {
  readonly materialId: string;
  readonly currentPrice: number;
  readonly previousPrice: number;
  readonly multiplier: number;
  readonly supplyFactor: number;
  readonly eventMultiplier: number;
  readonly trend: PriceTrend;
  readonly changeFromBasePct: number;
  readonly changeFromYesterdayPct: number;
  readonly blockaded: boolean;
  readonly hazard: boolean;
}

export interface MarketState {
  readonly lastUpdatedDay: number;
  readonly materials: Readonly<Record<string, MaterialMarketState>>;
  readonly materialStock: Readonly<Record<string, number>>;
  readonly consumableStock: Readonly<Record<string, number>>;
  readonly dailyEquipmentOffers?: readonly ShopEquipmentOffer[];
  readonly mysteryBoxRemaining?: number;
}

export interface MaterialMarketQuote {
  readonly materialId: string;
  readonly name: string;
  readonly rarityLabel: string;
  readonly cycle: string;
  readonly originRegionId: string;
  readonly originRegionName: string;
  readonly basePrice: number;
  readonly previousPrice: number;
  readonly multiplier: number;
  readonly buyPrice: number;
  readonly sellPrice: number;
  readonly trend: PriceTrend;
  readonly changeFromBasePct: number;
  readonly changeFromYesterdayPct: number;
  readonly blockaded: boolean;
  readonly hazard: boolean;
  readonly shopBuyable: boolean;
  readonly dailyLimit: number | null;
  readonly remainingStock: number | null;
  readonly stockHaltedByBlockade: boolean;
  readonly stockStatusLabel: string;
}

export interface ConsumableMarketQuote {
  readonly consumableId: string;
  readonly name: string;
  readonly rarityLabel: string;
  readonly basePrice: number;
  readonly multiplier: number;
  readonly buyPrice: number;
  readonly sellPrice: number;
  readonly shopBuyable: boolean;
  readonly dailyLimit: number | null;
  readonly remainingStock: number | null;
}

export interface TradeResultMeta {
  readonly direction: 'BUY' | 'SELL';
  readonly itemKind: 'MATERIAL' | 'CONSUMABLE' | 'EQUIPMENT';
  readonly itemId: string;
  readonly itemName: string;
  readonly qty: number;
  readonly unitPrice: number;
  readonly totalCopper: number;
  readonly instance?: EquipmentInstance;
}
```

### [27] `src/engine/economy/engine.ts`

- **作用**：动态物价引擎：产地生态供给与路况加成、每日限购库存、精选装备/盲盒/材料/消耗品买卖及「天平特使」防套利动态封顶。
- **规模**：1451 行 / 45015 字节

```ts
import {
  CONSUMABLES_DATA,
  getConsumableById,
  getEquipmentById,
  getFactionById,
  getMaterialById,
  getRegionById,
  hasEquipment,
  MARKET_RULES_DATA,
  MATERIALS_DATA,
  MONSTERS_DATA,
  RARITY_RULES_DATA,
  RECIPES_DATA,
} from '../data.ts';
import {
  getRegionPrimaryTradeEdgeId,
  type RegionEcologyState,
} from '../ecology/index.ts';
import {
  addEquipmentInstancesToPlayer,
  allocateNextEquipmentSeq,
  ensureInventoryEquipmentMaterialized,
  formatInstanceDisplayName,
  generateDailyShopEquipmentOffers,
  makeEquipmentInstanceId,
  resolveBagEquipmentInstanceId,
  rollMysteryBoxEquipment,
  syncPlayerEquipmentMirrors,
} from '../equipment/instances.ts';
import { adjustRecordCount, appendFactLogs } from '../logs.ts';
import { meetsFactionRank } from '../progression/factions.ts';
import { syncQuestReadiness } from '../quest/engine.ts';
import { createRngState, type RngState } from '../rng.ts';
import type {
  EdgeStatus,
  EngineActionOutcome,
  EquipmentInstance,
  FactEvent,
  GameState,
} from '../types.ts';
import type {
  ConsumableMarketQuote,
  MarketPriceContext,
  MarketState,
  MaterialMarketQuote,
  MaterialMarketState,
  PriceTrend,
  TradeResultMeta,
} from './types.ts';

export const HAZARD_EVENT_MULTIPLIER = 1.12;
export const BOUNTIFUL_EVENT_MULTIPLIER = 0.9;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function normalizeMultiplier(raw: number | undefined): number {
  if (raw === undefined || !Number.isFinite(raw) || raw <= 0) {
    return 1.0;
  }
  return clamp(
    raw,
    MARKET_RULES_DATA.priceMultiplierMin,
    MARKET_RULES_DATA.priceMultiplierMax,
  );
}

function getDailyLimitForMaterial(materialId: string): number | null {
  const found = MARKET_RULES_DATA.shopDailyStock.materials.find(
    (entry) => entry.materialId === materialId,
  );
  return found ? found.dailyLimit : null;
}

function getDailyLimitForConsumable(consumableId: string): number | null {
  const found = MARKET_RULES_DATA.shopDailyStock.consumables.find(
    (entry) => entry.consumableId === consumableId,
  );
  return found ? found.dailyLimit : null;
}

export interface MarketRefreshOptions {
  readonly maxTier?: 1 | 2 | 3;
  readonly playerClassId?: string;
  readonly rng?: RngState;
}

/**
 * 根据玩家等级与已探访区域共同判定商行可刷出的装备阶位，防止 Lv.1 零战斗跑图提前解锁 T3 终局池。
 */
export function resolveUnlockedEquipmentTier(state: Pick<GameState, 'player' | 'visitedNodeIds'>): 1 | 2 | 3 {
  const visited = state.visitedNodeIds ?? [];
  const level = state.player.level;
  if (
    level >= 7 ||
    (level >= 6 && visited.some((id) => id.startsWith('frost_')))
  ) {
    return 3;
  }
  if (
    level >= 4 ||
    (level >= 3 && visited.some((id) => id.startsWith('gorge_')))
  ) {
    return 2;
  }
  return 1;
}

/**
 * 读取指定阶位「尘封铁箱」盲盒价格（严格大于该阶位装备池最高回收价，杜绝倒卖套利）。
 */
export function getMysteryBoxPriceForTier(tier: 1 | 2 | 3): number {
  return RARITY_RULES_DATA.shopMysteryBoxPriceByTier[String(tier) as '1' | '2' | '3'] ?? 460;
}

/**
 * 创建开局默认第 1 日行市状态：所有材料处于 1.00x 基准价，商行每日限量补满，并生成当日精选装备货架。
 */
export function createInitialMarketState(
  day = 1,
  options?: MarketRefreshOptions,
): MarketState {
  const materials: Record<string, MaterialMarketState> = {};
  for (const mat of MATERIALS_DATA) {
    materials[mat.id] = {
      materialId: mat.id,
      currentPrice: mat.basePrice,
      previousPrice: mat.basePrice,
      multiplier: 1.0,
      supplyFactor: 1.0,
      eventMultiplier: 1.0,
      trend: 'FLAT',
      changeFromBasePct: 0,
      changeFromYesterdayPct: 0,
      blockaded: false,
      hazard: false,
    };
  }

  const materialStock: Record<string, number> = {};
  for (const entry of MARKET_RULES_DATA.shopDailyStock.materials) {
    materialStock[entry.materialId] = entry.dailyLimit;
  }

  const consumableStock: Record<string, number> = {};
  for (const entry of MARKET_RULES_DATA.shopDailyStock.consumables) {
    consumableStock[entry.consumableId] = entry.dailyLimit;
  }

  const shopRng = options?.rng ?? createRngState(`kalain-shop-d${day}-${options?.playerClassId ?? 'any'}`);
  const [dailyEquipmentOffers] = generateDailyShopEquipmentOffers(
    day,
    options?.maxTier ?? 1,
    options?.playerClassId,
    shopRng,
  );

  return {
    lastUpdatedDay: day,
    materials,
    materialStock,
    consumableStock,
    dailyEquipmentOffers,
    mysteryBoxRemaining: RARITY_RULES_DATA.shopMysteryBoxDailyLimit,
  };
}

/**
 * 确定每种材料受其产地生态位哪一层密度驱动供给系数：
 * - 仅由中层掠食者掉落的材料：追踪 predator 密度
 * - 仅由精英掉落的材料：追踪 apex（与 prey 混合，避免长期 0 锁死）
 * - 领主核心材料：追踪 lord 与 prey 均值
 * - 其余基础/采集/熔炼材料：追踪 prey（底层与资源供给）密度
 */
function resolveOriginSupplyDensity(
  materialId: string,
  eco: RegionEcologyState | undefined,
): number {
  if (!eco) {
    return MARKET_RULES_DATA.supplyFactor.baselineDensity;
  }

  const droppingMonsters = MONSTERS_DATA.filter(
    (m) =>
      m.loot.slotA.some((s) => s.materialId === materialId) ||
      m.loot.slotB.entries.some((s) => s.materialId === materialId) ||
      m.loot.slotC.some((s) => s.materialId === materialId),
  );

  const niches = new Set(droppingMonsters.map((m) => m.niche));
  if (niches.size === 1 && niches.has('PREDATOR')) {
    return eco.density.predator;
  }
  if (niches.size === 1 && niches.has('APEX')) {
    // 精英处于冷却时 apex=0 会体现稀缺，存活时随 apex 与 prey 联动
    return Math.round((eco.density.apex + eco.density.prey) / 2);
  }
  if (niches.size === 1 && niches.has('LORD')) {
    return Math.round(eco.density.prey * 0.6 + (eco.density.lord > 0 ? 40 : 65) * 0.4);
  }
  return eco.density.prey;
}

/**
 * 计算单日动态市价并严格钳制：
 * 1. 总区间严格处于 [priceMultiplierMin (0.65), priceMultiplierMax (2.10)]（含整数取整校验）
 * 2. 单日波幅严格 <= maxDailyPriceChangeRatio (±15%)（含整数取整校验）
 * 3. 产地道路 BLOCKED 时停补库存并叠加 blockadeEventMultiplier (1.30x)
 */
export function refreshDailyMarket(
  prevMarket: MarketState,
  ecology: Readonly<Record<string, RegionEcologyState>>,
  edgeStatuses: Readonly<Record<string, EdgeStatus>>,
  day: number,
  options?: MarketRefreshOptions,
): { readonly market: MarketState; readonly events: readonly FactEvent[]; readonly rng?: RngState } {
  const {
    priceMultiplierMin,
    priceMultiplierMax,
    maxDailyPriceChangeRatio,
    supplyFactor: supplyRule,
    blockadeEventMultiplier,
  } = MARKET_RULES_DATA;

  const nextMaterials: Record<string, MaterialMarketState> = {};
  let notableMover: { name: string; price: number; pct: number } | null = null;

  for (const mat of MATERIALS_DATA) {
    const prevEntry = prevMarket.materials[mat.id];
    const prevPrice = prevEntry?.currentPrice ?? mat.basePrice;
    const prevMult = prevEntry?.multiplier ?? 1.0;

    const eco = ecology[mat.originRegionId];
    const primaryEdgeId = getRegionPrimaryTradeEdgeId(mat.originRegionId);
    const roadStatus: EdgeStatus = primaryEdgeId
      ? (edgeStatuses[primaryEdgeId] ?? 'OPEN')
      : 'OPEN';

    const blockaded = roadStatus === 'BLOCKED';
    const hazard = roadStatus === 'HAZARD';

    const originDensity = resolveOriginSupplyDensity(mat.id, eco);
    const supplyFactor = clamp(
      1.0 + (supplyRule.baselineDensity - originDensity) * supplyRule.slope,
      supplyRule.minFactor,
      supplyRule.maxFactor,
    );

    let eventMultiplier = 1.0;
    if (blockaded) {
      eventMultiplier = blockadeEventMultiplier;
    } else if (hazard) {
      eventMultiplier = HAZARD_EVENT_MULTIPLIER;
    } else if ((eco?.bountifulDaysLeft ?? 0) > 0) {
      eventMultiplier = BOUNTIFUL_EVENT_MULTIPLIER;
    }

    // 目标乘数严格限制在 [0.65, 2.10]
    const rawTargetMult = clamp(
      supplyFactor * eventMultiplier,
      priceMultiplierMin,
      priceMultiplierMax,
    );

    // 乘数单日波幅钳制 ±15%
    const minMultStep = Math.max(priceMultiplierMin, prevMult * (1 - maxDailyPriceChangeRatio));
    const maxMultStep = Math.min(priceMultiplierMax, prevMult * (1 + maxDailyPriceChangeRatio));
    const steppedMult = clamp(rawTargetMult, minMultStep, maxMultStep);

    // 整数铜币双重边界锁：保证整数价格本身也严格满足 [0.65x, 2.10x] 与单日波幅 <= 15%
    const absMinCopper = Math.max(1, Math.ceil(mat.basePrice * priceMultiplierMin));
    const absMaxCopper = Math.max(absMinCopper, Math.floor(mat.basePrice * priceMultiplierMax));
    const stepMinCopper = Math.max(
      absMinCopper,
      Math.ceil(prevPrice * (1 - maxDailyPriceChangeRatio)),
    );
    const stepMaxCopper = Math.min(
      absMaxCopper,
      Math.floor(prevPrice * (1 + maxDailyPriceChangeRatio)),
    );

    const lowBound = Math.min(stepMinCopper, stepMaxCopper);
    const highBound = Math.max(stepMinCopper, stepMaxCopper);
    const currentPrice = clamp(Math.round(mat.basePrice * steppedMult), lowBound, highBound);

    const effectiveMultiplier = Number((currentPrice / mat.basePrice).toFixed(4));
    const trend: PriceTrend =
      currentPrice > prevPrice ? 'UP' : currentPrice < prevPrice ? 'DOWN' : 'FLAT';
    const changeFromBasePct = Math.round(((currentPrice - mat.basePrice) / mat.basePrice) * 100);
    const changeFromYesterdayPct = Math.round(((currentPrice - prevPrice) / Math.max(1, prevPrice)) * 100);

    nextMaterials[mat.id] = {
      materialId: mat.id,
      currentPrice,
      previousPrice: prevPrice,
      multiplier: effectiveMultiplier,
      supplyFactor: Number(supplyFactor.toFixed(4)),
      eventMultiplier: Number(eventMultiplier.toFixed(4)),
      trend,
      changeFromBasePct,
      changeFromYesterdayPct,
      blockaded,
      hazard,
    };

    if (!notableMover || Math.abs(changeFromYesterdayPct) > Math.abs(notableMover.pct)) {
      notableMover = { name: mat.name, price: currentPrice, pct: changeFromYesterdayPct };
    }
  }

  // 刷新商行每日限量库存：产地道路 BLOCKED 时停补对应特产库存（置 0）
  const nextMaterialStock: Record<string, number> = {};
  const haltedNames: string[] = [];
  for (const entry of MARKET_RULES_DATA.shopDailyStock.materials) {
    const mat = getMaterialById(entry.materialId);
    const primaryEdgeId = getRegionPrimaryTradeEdgeId(mat.originRegionId);
    const roadStatus: EdgeStatus = primaryEdgeId
      ? (edgeStatuses[primaryEdgeId] ?? 'OPEN')
      : 'OPEN';

    if (roadStatus === 'BLOCKED') {
      nextMaterialStock[entry.materialId] = 0;
      haltedNames.push(mat.name);
    } else {
      nextMaterialStock[entry.materialId] = entry.dailyLimit;
    }
  }

  // 补给消耗品每日清晨正常补齐，避免玩家无药可买造成卡死
  const nextConsumableStock: Record<string, number> = {};
  for (const entry of MARKET_RULES_DATA.shopDailyStock.consumables) {
    nextConsumableStock[entry.consumableId] = entry.dailyLimit;
  }

  const events: FactEvent[] = [];
  const moverDesc =
    notableMover && notableMover.pct !== 0
      ? `波动最显：「${notableMover.name}」${notableMover.price} 铜（较昨日 ${notableMover.pct > 0 ? '+' : ''}${notableMover.pct}%）`
      : '整体行市平稳';
  const haltedDesc =
    haltedNames.length > 0 ? `；因产地封路，${haltedNames.join('、')}今日停补库存` : '';

  events.push({
    turn: 0,
    type: 'MARKET_PRICES_UPDATED',
    actor: 'SYSTEM',
    message: `【金色天平商行】第 ${day} 日清晨行市已挂牌（${moverDesc}${haltedDesc}）。`,
    payload: {
      day,
      haltedMaterials: haltedNames,
      notableMover,
    },
  });

  const shopRng =
    options?.rng ?? createRngState(`kalain-shop-d${day}-${options?.playerClassId ?? 'any'}`);
  const [dailyEquipmentOffers, nextRng] = generateDailyShopEquipmentOffers(
    day,
    options?.maxTier ?? 1,
    options?.playerClassId,
    shopRng,
  );

  return {
    market: {
      lastUpdatedDay: day,
      materials: nextMaterials,
      materialStock: nextMaterialStock,
      consumableStock: nextConsumableStock,
      dailyEquipmentOffers,
      mysteryBoxRemaining: RARITY_RULES_DATA.shopMysteryBoxDailyLimit,
    },
    events,
    rng: options?.rng ? nextRng : undefined,
  };
}

export interface GoldenScalesTradePerks {
  readonly active: boolean;
  readonly buyDiscountRatio: number;
  readonly sellBonusRatio: number;
}

/**
 * 读取金色天平商联「天平特使」（白银声望）实时买卖费率加成。
 */
export function getGoldenScalesTradePerks(
  state: Pick<GameState, 'reputation'>,
): GoldenScalesTradePerks {
  const active = meetsFactionRank(
    'faction_golden_scales',
    state.reputation['faction_golden_scales'] ?? 0,
    'SILVER',
  );
  if (!active) {
    return { active: false, buyDiscountRatio: 0, sellBonusRatio: 0 };
  }
  const perks = getFactionById('faction_golden_scales').perks;
  return {
    active: true,
    buyDiscountRatio: Math.max(0, Math.min(0.3, perks['buyDiscountRatio'] ?? 0.1)),
    sellBonusRatio: Math.max(0, Math.min(0.3, perks['sellBonusRatio'] ?? 0.1)),
  };
}

function getCraftOutputAntiArbitrageSellCap(
  outputKind: 'MATERIAL' | 'CONSUMABLE',
  outputId: string,
  buyDiscountRatio: number,
): number | null {
  let minCap: number | null = null;
  for (const recipe of RECIPES_DATA) {
    if (recipe.output.kind === 'EQUIPMENT') continue;
    const matches =
      (outputKind === 'MATERIAL' &&
        recipe.output.kind === 'MATERIAL' &&
        recipe.output.materialId === outputId) ||
      (outputKind === 'CONSUMABLE' &&
        recipe.output.kind === 'CONSUMABLE' &&
        recipe.output.consumableId === outputId);
    if (!matches) continue;

    let minIngredientCost = 0;
    for (const ing of recipe.ingredients) {
      const mat = getMaterialById(ing.materialId);
      const minUnit = Math.max(
        1,
        Math.round(
          Math.ceil(mat.basePrice * MARKET_RULES_DATA.priceMultiplierMin) * (1 - buyDiscountRatio),
        ),
      );
      minIngredientCost += minUnit * ing.qty;
    }
    const perOutputFloor = (minIngredientCost + recipe.craftFee) / Math.max(1, recipe.output.qty);
    const safeUnitSellCap = Math.max(1, Math.floor(perOutputFloor - 1e-6) - 1);
    if (safeUnitSellCap * recipe.output.qty >= minIngredientCost + recipe.craftFee) {
      continue;
    }
    minCap = minCap === null ? safeUnitSellCap : Math.min(minCap, safeUnitSellCap);
  }
  return minCap;
}

function applyGoldenScalesBuyDiscount(baseBuyPrice: number, state: Pick<GameState, 'reputation'>): number {
  const perks = getGoldenScalesTradePerks(state);
  if (!perks.active || perks.buyDiscountRatio <= 0) {
    return baseBuyPrice;
  }
  return Math.max(1, Math.round(baseBuyPrice * (1 - perks.buyDiscountRatio)));
}

function applyGoldenScalesSellBonus(
  baseSellPrice: number,
  outputKind: 'MATERIAL' | 'CONSUMABLE',
  outputId: string,
  state: Pick<GameState, 'reputation'>,
): number {
  const perks = getGoldenScalesTradePerks(state);
  if (!perks.active || perks.sellBonusRatio <= 0) {
    return baseSellPrice;
  }
  const boosted = Math.max(1, Math.floor(baseSellPrice * (1 + perks.sellBonusRatio)));
  const cap = getCraftOutputAntiArbitrageSellCap(outputKind, outputId, perks.buyDiscountRatio);
  if (cap !== null) {
    return Math.max(baseSellPrice, Math.min(boosted, cap));
  }
  return boosted;
}

export function getPlayerMaterialTradePrices(
  state: GameState,
  materialId: string,
  priceContext?: MarketPriceContext,
): { readonly buyPrice: number; readonly sellPrice: number; readonly baseBuyPrice: number; readonly baseSellPrice: number } {
  const baseBuyPrice = getEffectiveMaterialBuyPriceFromState(state, materialId, priceContext);
  const baseSellPrice = getEffectiveMaterialSellPriceFromState(state, materialId, priceContext);
  return {
    baseBuyPrice,
    baseSellPrice,
    buyPrice: applyGoldenScalesBuyDiscount(baseBuyPrice, state),
    sellPrice: applyGoldenScalesSellBonus(baseSellPrice, 'MATERIAL', materialId, state),
  };
}

export function getPlayerConsumableTradePrices(
  state: Pick<GameState, 'reputation'>,
  consumableId: string,
  priceContext?: MarketPriceContext,
): { readonly buyPrice: number; readonly sellPrice: number; readonly baseBuyPrice: number; readonly baseSellPrice: number } {
  const baseBuyPrice = getConsumableBuyPrice(consumableId, priceContext);
  const baseSellPrice = getConsumableSellPrice(consumableId, priceContext);
  return {
    baseBuyPrice,
    baseSellPrice,
    buyPrice: applyGoldenScalesBuyDiscount(baseBuyPrice, state),
    sellPrice: applyGoldenScalesSellBonus(baseSellPrice, 'CONSUMABLE', consumableId, state),
  };
}

export function getPlayerFeaturedEquipmentPrice(
  state: Pick<GameState, 'reputation'>,
  baseOfferPrice: number,
): number {
  return applyGoldenScalesBuyDiscount(baseOfferPrice, state);
}

function getEffectiveMaterialBuyPriceFromState(
  state: GameState,
  materialId: string,
  priceContext?: MarketPriceContext,
): number {
  if (priceContext?.materialMultipliers?.[materialId] !== undefined) {
    return getMaterialBuyPrice(materialId, priceContext);
  }
  const entry = state.market.materials[materialId];
  if (entry) {
    return entry.currentPrice;
  }
  return getMaterialBuyPrice(materialId, priceContext);
}

function getEffectiveMaterialSellPriceFromState(
  state: GameState,
  materialId: string,
  priceContext?: MarketPriceContext,
): number {
  const buyPrice = getEffectiveMaterialBuyPriceFromState(state, materialId, priceContext);
  return Math.max(1, Math.floor(buyPrice * MARKET_RULES_DATA.shopSellRatio));
}

function getRemainingMaterialStock(state: GameState, materialId: string): number | null {
  const dailyLimit = getDailyLimitForMaterial(materialId);
  if (dailyLimit === null) {
    return null;
  }
  const explicitStock = state.market.materialStock[materialId];
  if (explicitStock !== undefined) {
    return Math.max(0, Math.floor(explicitStock));
  }
  const purchased =
    state.world.shopDailyPurchased.day === state.world.day
      ? Math.max(0, Math.floor(state.world.shopDailyPurchased.materials[materialId] ?? 0))
      : 0;
  return Math.max(0, dailyLimit - purchased);
}

function getRemainingConsumableStock(state: GameState, consumableId: string): number | null {
  const dailyLimit = getDailyLimitForConsumable(consumableId);
  if (dailyLimit === null) {
    return null;
  }
  const explicitStock = state.market.consumableStock[consumableId];
  if (explicitStock !== undefined) {
    return Math.max(0, Math.floor(explicitStock));
  }
  const purchased =
    state.world.shopDailyPurchased.day === state.world.day
      ? Math.max(0, Math.floor(state.world.shopDailyPurchased.consumables[consumableId] ?? 0))
      : 0;
  return Math.max(0, dailyLimit - purchased);
}

export function getMaterialBuyPrice(
  materialId: string,
  priceContext?: MarketPriceContext,
): number {
  const mat = getMaterialById(materialId);
  const multiplier = normalizeMultiplier(priceContext?.materialMultipliers?.[materialId]);
  const absMin = Math.max(1, Math.ceil(mat.basePrice * MARKET_RULES_DATA.priceMultiplierMin));
  const absMax = Math.max(absMin, Math.floor(mat.basePrice * MARKET_RULES_DATA.priceMultiplierMax));
  return clamp(Math.round(mat.basePrice * multiplier), absMin, absMax);
}

export function getMaterialSellPrice(
  materialId: string,
  priceContext?: MarketPriceContext,
): number {
  const buyPrice = getMaterialBuyPrice(materialId, priceContext);
  return Math.max(1, Math.floor(buyPrice * MARKET_RULES_DATA.shopSellRatio));
}

export function getConsumableBuyPrice(
  consumableId: string,
  priceContext?: MarketPriceContext,
): number {
  const cons = getConsumableById(consumableId);
  const multiplier = normalizeMultiplier(priceContext?.consumableMultipliers?.[consumableId]);
  return Math.max(1, Math.round(cons.basePrice * multiplier));
}

export function getConsumableSellPrice(
  consumableId: string,
  priceContext?: MarketPriceContext,
): number {
  const buyPrice = getConsumableBuyPrice(consumableId, priceContext);
  return Math.max(1, Math.floor(buyPrice * MARKET_RULES_DATA.shopSellRatio));
}

export function getEquipmentSellPrice(equipmentId: string): number {
  const eq = getEquipmentById(equipmentId);
  return Math.max(1, Math.floor(eq.sellPrice));
}

export function getMaterialMarketQuotes(
  state: GameState,
  priceContext?: MarketPriceContext,
): readonly MaterialMarketQuote[] {
  return MATERIALS_DATA.map((mat) => {
    const marketEntry = state.market.materials[mat.id];
    const originRegion = getRegionById(mat.originRegionId);
    const primaryEdgeId = getRegionPrimaryTradeEdgeId(mat.originRegionId);
    const roadStatus: EdgeStatus = primaryEdgeId
      ? (state.world.edgeStatuses[primaryEdgeId] ?? 'OPEN')
      : 'OPEN';

    const blockaded = marketEntry?.blockaded ?? roadStatus === 'BLOCKED';
    const hazard = marketEntry?.hazard ?? roadStatus === 'HAZARD';

    const buyPrice = getEffectiveMaterialBuyPriceFromState(state, mat.id, priceContext);
    const previousPrice = marketEntry?.previousPrice ?? mat.basePrice;
    const sellPrice = Math.max(1, Math.floor(buyPrice * MARKET_RULES_DATA.shopSellRatio));
    const multiplier = Number((buyPrice / mat.basePrice).toFixed(4));
    const trend: PriceTrend =
      buyPrice > previousPrice ? 'UP' : buyPrice < previousPrice ? 'DOWN' : 'FLAT';
    const changeFromBasePct = Math.round(((buyPrice - mat.basePrice) / mat.basePrice) * 100);
    const changeFromYesterdayPct = Math.round(
      ((buyPrice - previousPrice) / Math.max(1, previousPrice)) * 100,
    );

    const dailyLimit = getDailyLimitForMaterial(mat.id);
    const remainingStock = getRemainingMaterialStock(state, mat.id);
    const stockHaltedByBlockade = dailyLimit !== null && blockaded && (remainingStock ?? 0) === 0;

    let stockStatusLabel: string;
    if (dailyLimit !== null) {
      if (stockHaltedByBlockade) {
        stockStatusLabel = '封路断货';
      } else if ((remainingStock ?? 0) <= 0) {
        stockStatusLabel = '今日售罄';
      } else {
        stockStatusLabel = `限量 ${remainingStock}/${dailyLimit}`;
      }
    } else if (blockaded) {
      stockStatusLabel = '封路外运受阻';
    } else if (hazard) {
      stockStatusLabel = '商路警戒';
    } else {
      stockStatusLabel = '野外/加工';
    }

    return {
      materialId: mat.id,
      name: mat.name,
      rarityLabel: mat.rarityLabel,
      cycle: mat.cycle,
      originRegionId: mat.originRegionId,
      originRegionName: originRegion.name,
      basePrice: mat.basePrice,
      previousPrice,
      multiplier,
      buyPrice,
      sellPrice,
      trend,
      changeFromBasePct,
      changeFromYesterdayPct,
      blockaded,
      hazard,
      shopBuyable: dailyLimit !== null,
      dailyLimit,
      remainingStock,
      stockHaltedByBlockade,
      stockStatusLabel,
    };
  });
}

export function getConsumableMarketQuotes(
  state: GameState,
  priceContext?: MarketPriceContext,
): readonly ConsumableMarketQuote[] {
  return CONSUMABLES_DATA.map((cons) => {
    const multiplier = normalizeMultiplier(priceContext?.consumableMultipliers?.[cons.id]);
    const buyPrice = Math.max(1, Math.round(cons.basePrice * multiplier));
    const sellPrice = Math.max(1, Math.floor(buyPrice * MARKET_RULES_DATA.shopSellRatio));
    const dailyLimit = getDailyLimitForConsumable(cons.id);
    const remainingStock = getRemainingConsumableStock(state, cons.id);
    return {
      consumableId: cons.id,
      name: cons.name,
      rarityLabel: cons.rarityLabel,
      basePrice: cons.basePrice,
      multiplier,
      buyPrice,
      sellPrice,
      shopBuyable: dailyLimit !== null,
      dailyLimit,
      remainingStock,
    };
  });
}

/**
 * 在金色天平商行买入限量材料（如精炼铁锭），受动态市价与产地封路断货约束。
 */
export function buyMaterialFromShop(
  state: GameState,
  materialId: string,
  qty: number,
  priceContext?: MarketPriceContext,
): EngineActionOutcome<TradeResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法交易。', state, events: [] };
  }
  const safeQty = Math.floor(qty);
  if (!Number.isFinite(safeQty) || safeQty <= 0) {
    return { ok: false, reason: '购买数量必须为正整数。', state, events: [] };
  }

  let mat;
  try {
    mat = getMaterialById(materialId);
  } catch {
    return { ok: false, reason: `未知材料：${materialId}`, state, events: [] };
  }

  const dailyLimit = getDailyLimitForMaterial(materialId);
  if (dailyLimit === null) {
    return {
      ok: false,
      reason: `商行不常驻出售「${mat.name}」，请通过野外狩猎、采集或铁匠铺加工获取。`,
      state,
      events: [],
    };
  }

  const remaining = getRemainingMaterialStock(state, materialId) ?? 0;
  if (safeQty > remaining) {
    const marketEntry = state.market.materials[materialId];
    const reason =
      marketEntry?.blockaded && remaining === 0
        ? `产地商路封锁，「${mat.name}」今日商行库存停补断货，请先疏通商路。`
        : `「${mat.name}」今日商行库存仅剩 ${remaining} 件，次日清晨补货。`;
    return {
      ok: false,
      reason,
      state,
      events: [],
    };
  }

  const unitPrice = getPlayerMaterialTradePrices(state, materialId, priceContext).buyPrice;
  const totalCopper = unitPrice * safeQty;
  if (state.player.copper < totalCopper) {
    return {
      ok: false,
      reason: `铜币不足：需要 ${totalCopper} 铜，当前仅持有 ${state.player.copper} 铜。`,
      state,
      events: [],
    };
  }

  const nextMaterials = adjustRecordCount(state.player.inventory.materials, materialId, safeQty);
  const basePurchased =
    state.world.shopDailyPurchased.day === state.world.day
      ? state.world.shopDailyPurchased
      : { day: state.world.day, materials: {}, consumables: {} };
  const prevPurchasedToday = Math.max(0, Math.floor(basePurchased.materials[materialId] ?? 0));

  const event: FactEvent = {
    turn: 0,
    type: 'MARKET_BUY',
    actor: 'PLAYER',
    message: `在金色天平商行购入「${mat.name}」×${safeQty}，花费 ${totalCopper} 铜币（单价 ${unitPrice} 铜）。`,
    payload: {
      itemKind: 'MATERIAL',
      itemId: materialId,
      qty: safeQty,
      unitPrice,
      totalCopper,
    },
  };

  let nextState: GameState = {
    ...state,
    player: {
      ...state.player,
      copper: state.player.copper - totalCopper,
      inventory: {
        ...state.player.inventory,
        materials: nextMaterials,
      },
    },
    world: {
      ...state.world,
      shopDailyPurchased: {
        ...basePurchased,
        materials: {
          ...basePurchased.materials,
          [materialId]: prevPurchasedToday + safeQty,
        },
      },
    },
    market: {
      ...state.market,
      materialStock: {
        ...state.market.materialStock,
        [materialId]: Math.max(0, remaining - safeQty),
      },
    },
  };
  nextState = appendFactLogs(nextState, [event]);

  const synced = syncQuestReadiness(nextState);
  return {
    ok: true,
    state: synced.state,
    events: [event, ...synced.events],
    meta: {
      direction: 'BUY',
      itemKind: 'MATERIAL',
      itemId: materialId,
      itemName: mat.name,
      qty: safeQty,
      unitPrice,
      totalCopper,
    },
  };
}

/**
 * 在金色天平商行买入基础补给（消耗品）。
 */
export function buyConsumableFromShop(
  state: GameState,
  consumableId: string,
  qty: number,
  priceContext?: MarketPriceContext,
): EngineActionOutcome<TradeResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法交易。', state, events: [] };
  }
  const safeQty = Math.floor(qty);
  if (!Number.isFinite(safeQty) || safeQty <= 0) {
    return { ok: false, reason: '购买数量必须为正整数。', state, events: [] };
  }

  let cons;
  try {
    cons = getConsumableById(consumableId);
  } catch {
    return { ok: false, reason: `未知消耗品：${consumableId}`, state, events: [] };
  }

  const dailyLimit = getDailyLimitForConsumable(consumableId);
  if (dailyLimit === null) {
    return { ok: false, reason: `商行暂不出售「${cons.name}」。`, state, events: [] };
  }

  const remaining = getRemainingConsumableStock(state, consumableId) ?? 0;
  if (safeQty > remaining) {
    return {
      ok: false,
      reason: `「${cons.name}」今日补给库存仅剩 ${remaining} 件，次日清晨补货。`,
      state,
      events: [],
    };
  }

  const unitPrice = getPlayerConsumableTradePrices(state, consumableId, priceContext).buyPrice;
  const totalCopper = unitPrice * safeQty;
  if (state.player.copper < totalCopper) {
    return {
      ok: false,
      reason: `铜币不足：需要 ${totalCopper} 铜，当前仅持有 ${state.player.copper} 铜。`,
      state,
      events: [],
    };
  }

  const nextConsumables = adjustRecordCount(
    state.player.inventory.consumables,
    consumableId,
    safeQty,
  );
  const basePurchased =
    state.world.shopDailyPurchased.day === state.world.day
      ? state.world.shopDailyPurchased
      : { day: state.world.day, materials: {}, consumables: {} };
  const prevPurchasedToday = Math.max(0, Math.floor(basePurchased.consumables[consumableId] ?? 0));

  const event: FactEvent = {
    turn: 0,
    type: 'MARKET_BUY',
    actor: 'PLAYER',
    message: `在金色天平商行购入补给「${cons.name}」×${safeQty}，花费 ${totalCopper} 铜币（单价 ${unitPrice} 铜）。`,
    payload: {
      itemKind: 'CONSUMABLE',
      itemId: consumableId,
      qty: safeQty,
      unitPrice,
      totalCopper,
    },
  };

  const nextState = appendFactLogs(
    {
      ...state,
      player: {
        ...state.player,
        copper: state.player.copper - totalCopper,
        inventory: {
          ...state.player.inventory,
          consumables: nextConsumables,
        },
      },
      world: {
        ...state.world,
        shopDailyPurchased: {
          ...basePurchased,
          consumables: {
            ...basePurchased.consumables,
            [consumableId]: prevPurchasedToday + safeQty,
          },
        },
      },
      market: {
        ...state.market,
        consumableStock: {
          ...state.market.consumableStock,
          [consumableId]: Math.max(0, remaining - safeQty),
        },
      },
    },
    [event],
  );

  return {
    ok: true,
    state: nextState,
    events: [event],
    meta: {
      direction: 'BUY',
      itemKind: 'CONSUMABLE',
      itemId: consumableId,
      itemName: cons.name,
      qty: safeQty,
      unitPrice,
      totalCopper,
    },
  };
}

/**
 * 向商行出售背包中的材料（固定当前市价 50% 收购价）。
 */
export function sellMaterialToShop(
  state: GameState,
  materialId: string,
  qty: number,
  priceContext?: MarketPriceContext,
): EngineActionOutcome<TradeResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法交易。', state, events: [] };
  }
  const safeQty = Math.floor(qty);
  if (!Number.isFinite(safeQty) || safeQty <= 0) {
    return { ok: false, reason: '出售数量必须为正整数。', state, events: [] };
  }

  let mat;
  try {
    mat = getMaterialById(materialId);
  } catch {
    return { ok: false, reason: `未知材料：${materialId}`, state, events: [] };
  }

  const owned = state.player.inventory.materials[materialId] ?? 0;
  if (owned < safeQty) {
    return {
      ok: false,
      reason: `背包中「${mat.name}」数量不足（当前 ${owned}，尝试出售 ${safeQty}）。`,
      state,
      events: [],
    };
  }

  const unitPrice = getPlayerMaterialTradePrices(state, materialId, priceContext).sellPrice;
  const totalCopper = unitPrice * safeQty;
  const nextMaterials = adjustRecordCount(state.player.inventory.materials, materialId, -safeQty);

  const event: FactEvent = {
    turn: 0,
    type: 'MARKET_SELL',
    actor: 'PLAYER',
    message: `向商行出售「${mat.name}」×${safeQty}，收回 ${totalCopper} 铜币（收购单价 ${unitPrice} 铜）。`,
    payload: {
      itemKind: 'MATERIAL',
      itemId: materialId,
      qty: safeQty,
      unitPrice,
      totalCopper,
    },
  };

  let nextState: GameState = {
    ...state,
    player: {
      ...state.player,
      copper: state.player.copper + totalCopper,
      inventory: {
        ...state.player.inventory,
        materials: nextMaterials,
      },
    },
  };
  nextState = appendFactLogs(nextState, [event]);

  const synced = syncQuestReadiness(nextState);
  return {
    ok: true,
    state: synced.state,
    events: [event, ...synced.events],
    meta: {
      direction: 'SELL',
      itemKind: 'MATERIAL',
      itemId: materialId,
      itemName: mat.name,
      qty: safeQty,
      unitPrice,
      totalCopper,
    },
  };
}

/**
 * 向商行出售背包中的消耗品。
 */
export function sellConsumableToShop(
  state: GameState,
  consumableId: string,
  qty: number,
  priceContext?: MarketPriceContext,
): EngineActionOutcome<TradeResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法交易。', state, events: [] };
  }
  const safeQty = Math.floor(qty);
  if (!Number.isFinite(safeQty) || safeQty <= 0) {
    return { ok: false, reason: '出售数量必须为正整数。', state, events: [] };
  }

  let cons;
  try {
    cons = getConsumableById(consumableId);
  } catch {
    return { ok: false, reason: `未知消耗品：${consumableId}`, state, events: [] };
  }

  const owned = state.player.inventory.consumables[consumableId] ?? 0;
  if (owned < safeQty) {
    return {
      ok: false,
      reason: `背包中「${cons.name}」数量不足（当前 ${owned}）。`,
      state,
      events: [],
    };
  }

  const unitPrice = getPlayerConsumableTradePrices(state, consumableId, priceContext).sellPrice;
  const totalCopper = unitPrice * safeQty;
  const nextConsumables = adjustRecordCount(
    state.player.inventory.consumables,
    consumableId,
    -safeQty,
  );

  const event: FactEvent = {
    turn: 0,
    type: 'MARKET_SELL',
    actor: 'PLAYER',
    message: `向商行出售「${cons.name}」×${safeQty}，收回 ${totalCopper} 铜币。`,
    payload: {
      itemKind: 'CONSUMABLE',
      itemId: consumableId,
      qty: safeQty,
      unitPrice,
      totalCopper,
    },
  };

  const nextState = appendFactLogs(
    {
      ...state,
      player: {
        ...state.player,
        copper: state.player.copper + totalCopper,
        inventory: {
          ...state.player.inventory,
          consumables: nextConsumables,
        },
      },
    },
    [event],
  );

  return {
    ok: true,
    state: nextState,
    events: [event],
    meta: {
      direction: 'SELL',
      itemKind: 'CONSUMABLE',
      itemId: consumableId,
      itemName: cons.name,
      qty: safeQty,
      unitPrice,
      totalCopper,
    },
  };
}

/**
 * 向商行出售背包中未穿戴且未锁定的装备（支持传入精确 instanceId 或旧版模板 templateId）。
 * 回收价严格锚定底材 sellPrice（basePrice * 0.50），绝不因品阶或词条抬高回收铜币，严防套利。
 */
export function sellEquipmentToShop(
  state: GameState,
  idOrInstanceId: string,
  qty = 1,
): EngineActionOutcome<TradeResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法交易。', state, events: [] };
  }
  const safeQty = Math.floor(qty);
  if (!Number.isFinite(safeQty) || safeQty <= 0) {
    return { ok: false, reason: '出售数量必须为正整数。', state, events: [] };
  }

  const normalizedPlayer = ensureInventoryEquipmentMaterialized(state.player);
  const instances = normalizedPlayer.equipmentInstances ?? {};
  const bagIds = normalizedPlayer.bagEquipmentInstanceIds ?? [];

  // 情况 1：精确按 instanceId 出售单件
  if (bagIds.includes(idOrInstanceId) && instances[idOrInstanceId]) {
    if (safeQty > 1) {
      return { ok: false, reason: '独立装备实例每次只能出售 1 件。', state, events: [] };
    }
    const inst = instances[idOrInstanceId]!;
    if (inst.locked) {
      return {
        ok: false,
        reason: `「${formatInstanceDisplayName(inst)}」处于锁定状态，请先解锁再出售。`,
        state,
        events: [],
      };
    }
    const eq = getEquipmentById(inst.templateId);
    const unitPrice = getEquipmentSellPrice(eq.itemId);
    const nextMap = { ...instances };
    delete nextMap[inst.instanceId];
    const nextBagIds = bagIds.filter((id) => id !== inst.instanceId);
    const nextPlayer = syncPlayerEquipmentMirrors({
      ...normalizedPlayer,
      copper: normalizedPlayer.copper + unitPrice,
      equipmentInstances: nextMap,
      bagEquipmentInstanceIds: nextBagIds,
    });
    const displayName = formatInstanceDisplayName(inst);
    const event: FactEvent = {
      turn: 0,
      type: 'MARKET_SELL',
      actor: 'PLAYER',
      message: `向商行出售装备「${displayName}」，收回 ${unitPrice} 铜币。`,
      payload: {
        itemKind: 'EQUIPMENT',
        itemId: eq.itemId,
        instanceId: inst.instanceId,
        qty: 1,
        unitPrice,
        totalCopper: unitPrice,
      },
    };
    return {
      ok: true,
      state: appendFactLogs({ ...state, player: nextPlayer }, [event]),
      events: [event],
      meta: {
        direction: 'SELL',
        itemKind: 'EQUIPMENT',
        itemId: eq.itemId,
        itemName: displayName,
        qty: 1,
        unitPrice,
        totalCopper: unitPrice,
        instance: inst,
      },
    };
  }

  // 情况 2：按模板 templateId 出售（兼容旧调用与批量测试）
  if (!hasEquipment(idOrInstanceId)) {
    return { ok: false, reason: `未知装备：${idOrInstanceId}`, state, events: [] };
  }
  const eq = getEquipmentById(idOrInstanceId);
  const owned = state.player.inventory.equipment[idOrInstanceId] ?? 0;
  if (owned < safeQty) {
    return {
      ok: false,
      reason: `背包中未穿戴的「${eq.name}」数量不足（当前 ${owned}）。`,
      state,
      events: [],
    };
  }

  let workingPlayer = normalizedPlayer;
  const removedIds: string[] = [];
  for (let i = 0; i < safeQty; i += 1) {
    const instId = resolveBagEquipmentInstanceId(workingPlayer, idOrInstanceId, 'WORST_UNLOCKED');
    if (!instId) {
      return {
        ok: false,
        reason: `背包中未锁定的「${eq.name}」数量不足（其余已被保护锁定）。`,
        state,
        events: [],
      };
    }
    removedIds.push(instId);
    const nextMap = { ...workingPlayer.equipmentInstances };
    delete nextMap[instId];
    workingPlayer = syncPlayerEquipmentMirrors({
      ...workingPlayer,
      equipmentInstances: nextMap,
      bagEquipmentInstanceIds: workingPlayer.bagEquipmentInstanceIds.filter((id) => id !== instId),
    });
  }

  const unitPrice = getEquipmentSellPrice(idOrInstanceId);
  const totalCopper = unitPrice * safeQty;
  const nextPlayer = {
    ...workingPlayer,
    copper: workingPlayer.copper + totalCopper,
  };

  const event: FactEvent = {
    turn: 0,
    type: 'MARKET_SELL',
    actor: 'PLAYER',
    message: `向商行出售装备「${eq.name}」×${safeQty}，收回 ${totalCopper} 铜币。`,
    payload: {
      itemKind: 'EQUIPMENT',
      itemId: idOrInstanceId,
      instanceIds: removedIds,
      qty: safeQty,
      unitPrice,
      totalCopper,
    },
  };

  return {
    ok: true,
    state: appendFactLogs({ ...state, player: nextPlayer }, [event]),
    events: [event],
    meta: {
      direction: 'SELL',
      itemKind: 'EQUIPMENT',
      itemId: idOrInstanceId,
      itemName: eq.name,
      qty: safeQty,
      unitPrice,
      totalCopper,
    },
  };
}

/**
 * 在金色天平商行购入今日精选装备货架上的指定成品实例。
 */
export function buyFeaturedEquipmentFromShop(
  state: GameState,
  offerId: string,
): EngineActionOutcome<TradeResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法交易。', state, events: [] };
  }
  const offers = state.market.dailyEquipmentOffers ?? [];
  const offer = offers.find((o) => o.offerId === offerId);
  if (!offer) {
    return { ok: false, reason: `未找到精选装备货品：${offerId}`, state, events: [] };
  }
  if (offer.sold) {
    return { ok: false, reason: '该精选装备今日已售罄。', state, events: [] };
  }
  const effectivePrice = getPlayerFeaturedEquipmentPrice(state, offer.price);
  if (state.player.copper < effectivePrice) {
    return {
      ok: false,
      reason: `铜币不足（需 ${effectivePrice} 铜，当前 ${state.player.copper} 铜）。`,
      state,
      events: [],
    };
  }

  const seq = allocateNextEquipmentSeq(state.player);
  const mintedInstance: EquipmentInstance = {
    ...offer.instance,
    instanceId: makeEquipmentInstanceId(seq),
    source: 'SHOP',
  };
  const nextPlayer = addEquipmentInstancesToPlayer(
    {
      ...state.player,
      copper: state.player.copper - effectivePrice,
    },
    [mintedInstance],
    seq + 1,
  );
  const nextOffers = offers.map((o) => (o.offerId === offerId ? { ...o, sold: true } : o));
  const displayName = formatInstanceDisplayName(mintedInstance);

  const event: FactEvent = {
    turn: 0,
    type: 'MARKET_BUY',
    actor: 'PLAYER',
    message: `在金色天平商行精选货架购入「${displayName}」，花费 ${effectivePrice} 铜币。`,
    payload: {
      itemKind: 'EQUIPMENT',
      offerId,
      itemId: mintedInstance.templateId,
      instanceId: mintedInstance.instanceId,
      rarity: mintedInstance.rarity,
      qty: 1,
      unitPrice: effectivePrice,
      totalCopper: effectivePrice,
    },
  };

  return {
    ok: true,
    state: appendFactLogs(
      {
        ...state,
        player: nextPlayer,
        market: {
          ...state.market,
          dailyEquipmentOffers: nextOffers,
        },
      },
      [event],
    ),
    events: [event],
    meta: {
      direction: 'BUY',
      itemKind: 'EQUIPMENT',
      itemId: mintedInstance.templateId,
      itemName: displayName,
      qty: 1,
      unitPrice: effectivePrice,
      totalCopper: effectivePrice,
      instance: mintedInstance,
    },
  };
}

/**
 * 在金色天平商行开启每日限量的「尘封铁箱」随机装备盲盒（保底精良~传奇）。
 */
export function buyMysteryEquipmentBox(
  state: GameState,
): EngineActionOutcome<TradeResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法开启装备盲盒。', state, events: [] };
  }
  const remaining =
    state.market.mysteryBoxRemaining ?? RARITY_RULES_DATA.shopMysteryBoxDailyLimit;
  if (remaining <= 0) {
    return { ok: false, reason: '今日「尘封铁箱」盲盒已售罄，请次日清晨再来。', state, events: [] };
  }
  const maxTier = resolveUnlockedEquipmentTier(state);
  const price = getMysteryBoxPriceForTier(maxTier);
  if (state.player.copper < price) {
    return {
      ok: false,
      reason: `开启 T${maxTier}「尘封铁箱」需要 ${price} 铜币，当前仅持有 ${state.player.copper} 铜币。`,
      state,
      events: [],
    };
  }

  const seq = allocateNextEquipmentSeq(state.player);
  const [instance, nextRng] = rollMysteryBoxEquipment(
    {
      maxTier,
      playerClassId: state.player.classId,
      instanceId: makeEquipmentInstanceId(seq),
    },
    state.rng,
  );

  const nextPlayer = addEquipmentInstancesToPlayer(
    {
      ...state.player,
      copper: state.player.copper - price,
    },
    [instance],
    seq + 1,
  );
  const displayName = formatInstanceDisplayName(instance);

  const event: FactEvent = {
    turn: 0,
    type: 'MYSTERY_BOX_OPENED',
    actor: 'PLAYER',
    message: `🎁 花费 ${price} 铜币撬开商行「尘封铁箱」，开出了「${displayName}」！`,
    payload: {
      price,
      instanceId: instance.instanceId,
      templateId: instance.templateId,
      rarity: instance.rarity,
      remainingAfter: remaining - 1,
    },
  };

  return {
    ok: true,
    state: appendFactLogs(
      {
        ...state,
        rng: nextRng,
        player: nextPlayer,
        market: {
          ...state.market,
          mysteryBoxRemaining: remaining - 1,
        },
      },
      [event],
    ),
    events: [event],
    meta: {
      direction: 'BUY',
      itemKind: 'EQUIPMENT',
      itemId: instance.templateId,
      itemName: displayName,
      qty: 1,
      unitPrice: price,
      totalCopper: price,
      instance,
    },
  };
}
```

### [28] `src/engine/crafting/index.ts`

- **作用**：工坊与装备操作统一导出。
- **规模**：3 行 / 57 字节

```ts
export * from './types.ts';
export * from './engine.ts';
```

### [29] `src/engine/crafting/types.ts`

- **作用**：配方校验、锻造元信息与拆解结果类型。
- **规模**：35 行 / 981 字节

```ts
import type { EquipmentInstance, EquipmentRarity } from '../types.ts';

export interface MissingIngredient {
  readonly materialId: string;
  readonly materialName: string;
  readonly required: number;
  readonly owned: number;
}

export interface CraftValidationResult {
  readonly ok: boolean;
  readonly reason?: string;
  readonly missingCopper: number;
  readonly missingIngredients: readonly MissingIngredient[];
}

export interface CraftResultMeta {
  readonly recipeId: string;
  readonly recipeName: string;
  readonly craftFee: number;
  readonly outputKind: 'EQUIPMENT' | 'MATERIAL' | 'CONSUMABLE';
  readonly outputId: string;
  readonly outputName: string;
  readonly outputQty: number;
  readonly craftedInstance?: EquipmentInstance;
}

export interface SalvageResultMeta {
  readonly salvagedCount: number;
  readonly dustGained: number;
  readonly totalForgeDust: number;
  readonly salvagedInstanceIds: readonly string[];
  readonly maxRarity?: EquipmentRarity;
}
```

### [30] `src/engine/crafting/engine.ts`

- **作用**：铁匠铺锻造/熔炼/炼金合成、穿戴/卸下（同步钳制 HP/Ether 上限）、装备锁定及单件/批量拆解锻尘。
- **规模**：669 行 / 19844 字节

```ts
import {
  computePlayerStats,
  getConsumableById,
  getEquipmentById,
  getFactionById,
  getMaterialById,
  getRecipeById,
  hasEquipment,
  hasRecipe,
  isEquipmentAllowedForClass,
} from '../data.ts';
import {
  addEquipmentInstancesToPlayer,
  allocateNextEquipmentSeq,
  ensureInventoryEquipmentMaterialized,
  formatInstanceDisplayName,
  getEquippedInstanceList,
  getRarityConfig,
  getRarityRank,
  makeEquipmentInstanceId,
  resolveBagEquipmentInstanceId,
  rollCraftRarity,
  rollEquipmentInstance,
  syncPlayerEquipmentMirrors,
} from '../equipment/instances.ts';
import { adjustRecordCount, appendFactLogs } from '../logs.ts';
import { addNpcAffinity, renderTemplateFromState } from '../narrative/index.ts';
import { meetsFactionRank } from '../progression/factions.ts';
import { syncQuestReadiness } from '../quest/engine.ts';
import type {
  EngineActionOutcome,
  EquipmentInstance,
  EquipmentRarity,
  EquipmentSlot,
  FactEvent,
  GameState,
  PlayerInventory,
  RecipeData,
} from '../types.ts';
import type {
  CraftResultMeta,
  CraftValidationResult,
  MissingIngredient,
  SalvageResultMeta,
} from './types.ts';

/**
 * 读取锻炉兄弟会声望对铁匠铺精工升阶（fineAffixBonusChance）的实际加成。
 * - 铁砧学徒 (INITIATE): 0
 * - 秘铁匠徒 (BRONZE): 0.06
 * - 赤炉匠师 (SILVER): faction.perks.fineAffixBonusChance (0.12)
 */
export function getBlacksmithCraftBonusChance(state: GameState): number {
  const rep = state.reputation['faction_anvil_hearth'] ?? 0;
  if (meetsFactionRank('faction_anvil_hearth', rep, 'SILVER')) {
    return getFactionById('faction_anvil_hearth').perks['fineAffixBonusChance'] ?? 0.12;
  }
  if (meetsFactionRank('faction_anvil_hearth', rep, 'BRONZE')) {
    return 0.06;
  }
  return 0;
}

/**
 * 校验当前玩家状态是否满足指定锻造/熔炼/合成配方的全部材料与铜币条件。
 */
export function canCraftRecipe(state: GameState, recipeId: string): CraftValidationResult {
  if (!hasRecipe(recipeId)) {
    return {
      ok: false,
      reason: `未知配方：${recipeId}`,
      missingCopper: 0,
      missingIngredients: [],
    };
  }

  const recipe = getRecipeById(recipeId);
  const missingCopper = Math.max(0, recipe.craftFee - state.player.copper);
  const missingIngredients: MissingIngredient[] = [];

  for (const ingredient of recipe.ingredients) {
    const owned = Math.max(
      0,
      Math.floor(state.player.inventory.materials[ingredient.materialId] ?? 0),
    );
    if (owned < ingredient.qty) {
      const mat = getMaterialById(ingredient.materialId);
      missingIngredients.push({
        materialId: ingredient.materialId,
        materialName: mat.name,
        required: ingredient.qty,
        owned,
      });
    }
  }

  if (missingCopper > 0 || missingIngredients.length > 0) {
    const reasons: string[] = [];
    if (missingCopper > 0) {
      reasons.push(`铜币不足（还差 ${missingCopper} 铜）`);
    }
    if (missingIngredients.length > 0) {
      const desc = missingIngredients
        .map((m) => `${m.materialName} ${m.owned}/${m.required}`)
        .join('、');
      reasons.push(`材料不足（${desc}）`);
    }
    return {
      ok: false,
      reason: reasons.join('；'),
      missingCopper,
      missingIngredients,
    };
  }

  return {
    ok: true,
    missingCopper: 0,
    missingIngredients: [],
  };
}

function getRecipeOutputDisplay(recipe: RecipeData): {
  readonly outputId: string;
  readonly outputName: string;
  readonly outputQty: number;
} {
  if (recipe.output.kind === 'EQUIPMENT') {
    return {
      outputId: recipe.output.itemId,
      outputName: recipe.output.name,
      outputQty: recipe.output.qty,
    };
  }
  if (recipe.output.kind === 'MATERIAL') {
    const mat = getMaterialById(recipe.output.materialId);
    return {
      outputId: mat.id,
      outputName: mat.name,
      outputQty: recipe.output.qty,
    };
  }
  const cons = getConsumableById(recipe.output.consumableId);
  return {
    outputId: cons.id,
    outputName: cons.name,
    outputQty: recipe.output.qty,
  };
}

/**
 * 执行铁匠铺锻造、熔炼或消耗品合成。
 * 装备打造会走确定性 PRNG 判定品阶与词条（受锻炉兄弟会 fineAffixBonusChance 加成）。
 */
export function craftRecipe(
  state: GameState,
  recipeId: string,
): EngineActionOutcome<CraftResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法进行锻造或合成。', state, events: [] };
  }

  const check = canCraftRecipe(state, recipeId);
  if (!check.ok) {
    return {
      ok: false,
      reason: check.reason,
      state,
      events: [],
    };
  }

  const recipe = getRecipeById(recipeId);
  let nextMaterials = state.player.inventory.materials;
  let nextConsumables = state.player.inventory.consumables;
  let currentRng = state.rng;

  // 先严格扣除原料
  for (const ingredient of recipe.ingredients) {
    nextMaterials = adjustRecordCount(nextMaterials, ingredient.materialId, -ingredient.qty);
  }

  const nextCopper = state.player.copper - recipe.craftFee;
  if (nextCopper < 0) {
    return { ok: false, reason: '铜币余额不足。', state, events: [] };
  }

  let nextPlayer = state.player;
  const createdInstances: EquipmentInstance[] = [];

  // 发放产出
  if (recipe.output.kind === 'EQUIPMENT') {
    const bonusChance = getBlacksmithCraftBonusChance(state);
    let seq = allocateNextEquipmentSeq(state.player);
    for (let i = 0; i < recipe.output.qty; i += 1) {
      const [rarity, rngAfterRarity] = rollCraftRarity(currentRng, bonusChance);
      currentRng = rngAfterRarity;
      const [inst, rngAfterInst] = rollEquipmentInstance(
        {
          instanceId: makeEquipmentInstanceId(seq),
          templateId: recipe.output.itemId,
          rarity,
          source: 'CRAFT',
          extraGreaterChance: bonusChance > 0 ? bonusChance * 0.25 : 0,
        },
        currentRng,
      );
      currentRng = rngAfterInst;
      seq += 1;
      createdInstances.push(inst);
    }
    nextPlayer = addEquipmentInstancesToPlayer(
      {
        ...nextPlayer,
        copper: nextCopper,
        inventory: {
          ...nextPlayer.inventory,
          materials: nextMaterials,
          consumables: nextConsumables,
        },
      },
      createdInstances,
      seq,
    );
  } else {
    if (recipe.output.kind === 'MATERIAL') {
      nextMaterials = adjustRecordCount(nextMaterials, recipe.output.materialId, recipe.output.qty);
    } else {
      nextConsumables = adjustRecordCount(
        nextConsumables,
        recipe.output.consumableId,
        recipe.output.qty,
      );
    }
    const nextInventory: PlayerInventory = {
      ...nextPlayer.inventory,
      materials: nextMaterials,
      consumables: nextConsumables,
    };
    nextPlayer = {
      ...nextPlayer,
      copper: nextCopper,
      inventory: nextInventory,
    };
  }

  const outputInfo = getRecipeOutputDisplay(recipe);
  const primaryCrafted = createdInstances[0];
  const displayName = primaryCrafted
    ? formatInstanceDisplayName(primaryCrafted)
    : outputInfo.outputQty > 1
      ? `${outputInfo.outputName}×${outputInfo.outputQty}`
      : outputInfo.outputName;

  const renderedCraft = renderTemplateFromState(
    { rng: currentRng, narrative: state.narrative },
    'blacksmith_craft',
    {
      itemName: displayName,
      craftFee: recipe.craftFee,
      playerName: state.player.name,
    },
  );

  const craftEvent: FactEvent = {
    turn: 0,
    type: 'CRAFT_COMPLETED',
    actor: 'PLAYER',
    message: renderedCraft.text,
    payload: {
      recipeId: recipe.id,
      category: recipe.category,
      craftFee: recipe.craftFee,
      outputKind: recipe.output.kind,
      outputId: outputInfo.outputId,
      outputQty: outputInfo.outputQty,
      craftedInstanceId: primaryCrafted?.instanceId ?? null,
      craftedRarity: primaryCrafted?.rarity ?? null,
      templateIndex: renderedCraft.templateIndex,
    },
  };

  let nextState: GameState = {
    ...state,
    rng: renderedCraft.rng,
    narrative: renderedCraft.narrative,
    player: nextPlayer,
  };
  nextState = appendFactLogs(nextState, [craftEvent]);
  const holgerBond = addNpcAffinity(nextState, 'npc_holger', 4);
  nextState = holgerBond.state;

  const synced = syncQuestReadiness(nextState);
  return {
    ok: true,
    state: synced.state,
    events: [craftEvent, ...holgerBond.events, ...synced.events],
    meta: {
      recipeId: recipe.id,
      recipeName: recipe.name,
      craftFee: recipe.craftFee,
      outputKind: recipe.output.kind,
      outputId: outputInfo.outputId,
      outputName: displayName,
      outputQty: outputInfo.outputQty,
      craftedInstance: primaryCrafted,
    },
  };
}

/**
 * 穿戴背包中的指定装备（支持传入精确 instanceId 或旧版模板 templateId）。
 * 自动校验职业限制与背包库存，替换同部位旧装备并重算属性上限。
 */
export function equipItem(state: GameState, idOrInstanceId: string): EngineActionOutcome {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法更换装备。', state, events: [] };
  }

  const normalizedPlayer = ensureInventoryEquipmentMaterialized(state.player);
  const targetInstanceId = resolveBagEquipmentInstanceId(normalizedPlayer, idOrInstanceId, 'BEST');

  if (!targetInstanceId) {
    if (!hasEquipment(idOrInstanceId)) {
      return { ok: false, reason: `未知装备或背包中未找到：${idOrInstanceId}`, state, events: [] };
    }
    const eq = getEquipmentById(idOrInstanceId);
    if (!isEquipmentAllowedForClass(eq, normalizedPlayer.classId)) {
      return { ok: false, reason: `当前职业无法穿戴「${eq.name}」。`, state, events: [] };
    }
    return { ok: false, reason: `背包中没有未穿戴的「${eq.name}」。`, state, events: [] };
  }

  const targetInstance = normalizedPlayer.equipmentInstances[targetInstanceId];
  if (!targetInstance || !hasEquipment(targetInstance.templateId)) {
    return { ok: false, reason: `未知装备实例：${targetInstanceId}`, state, events: [] };
  }

  const equipment = getEquipmentById(targetInstance.templateId);
  if (!isEquipmentAllowedForClass(equipment, normalizedPlayer.classId)) {
    return { ok: false, reason: `当前职业无法穿戴「${equipment.name}」。`, state, events: [] };
  }

  const nextBagIds = normalizedPlayer.bagEquipmentInstanceIds.filter((id) => id !== targetInstanceId);
  const prevEquippedInstanceId = normalizedPlayer.equippedInstances[equipment.slot];
  const prevEquippedInstance = prevEquippedInstanceId
    ? normalizedPlayer.equipmentInstances[prevEquippedInstanceId]
    : null;
  if (prevEquippedInstanceId && prevEquippedInstance) {
    nextBagIds.push(prevEquippedInstanceId);
  }

  const nextEquippedInstances = {
    ...normalizedPlayer.equippedInstances,
    [equipment.slot]: targetInstanceId,
  };

  let nextPlayer = syncPlayerEquipmentMirrors({
    ...normalizedPlayer,
    equippedInstances: nextEquippedInstances,
    bagEquipmentInstanceIds: nextBagIds,
  });

  const newStats = computePlayerStats(
    nextPlayer.classId,
    nextPlayer.level,
    getEquippedInstanceList(nextPlayer),
  );
  nextPlayer = {
    ...nextPlayer,
    hp: Math.min(nextPlayer.hp, newStats.maxHp),
    ether: Math.min(nextPlayer.ether, newStats.maxEther),
  };

  const targetLabel = formatInstanceDisplayName(targetInstance);
  const prevLabel = prevEquippedInstance ? formatInstanceDisplayName(prevEquippedInstance) : null;

  const event: FactEvent = {
    turn: 0,
    type: 'EQUIP_CHANGED',
    actor: 'PLAYER',
    message: prevLabel
      ? `装备了「${targetLabel}」，换下的「${prevLabel}」已放回背包。`
      : `装备了「${targetLabel}」。`,
    payload: {
      action: 'EQUIP',
      slot: equipment.slot,
      equipmentId: equipment.itemId,
      instanceId: targetInstanceId,
      replacedEquipmentId: prevEquippedInstance?.templateId ?? null,
      replacedInstanceId: prevEquippedInstanceId,
    },
  };

  const nextState = appendFactLogs(
    {
      ...state,
      player: nextPlayer,
    },
    [event],
  );

  return {
    ok: true,
    state: nextState,
    events: [event],
  };
}

/**
 * 卸下指定部位的当前装备，放回背包并重算属性上限。
 */
export function unequipSlot(state: GameState, slot: EquipmentSlot): EngineActionOutcome {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法卸下装备。', state, events: [] };
  }

  const currentInstanceId = state.player.equippedInstances[slot];
  if (!currentInstanceId) {
    return { ok: false, reason: '该装备槽位当前为空。', state, events: [] };
  }

  const currentInstance = state.player.equipmentInstances[currentInstanceId];
  if (!currentInstance) {
    return { ok: false, reason: '该装备实例记录异常。', state, events: [] };
  }

  const nextEquippedInstances = {
    ...state.player.equippedInstances,
    [slot]: null,
  };
  const nextBagIds = [...state.player.bagEquipmentInstanceIds, currentInstanceId];

  let nextPlayer = syncPlayerEquipmentMirrors({
    ...state.player,
    equippedInstances: nextEquippedInstances,
    bagEquipmentInstanceIds: nextBagIds,
  });

  const newStats = computePlayerStats(
    nextPlayer.classId,
    nextPlayer.level,
    getEquippedInstanceList(nextPlayer),
  );
  nextPlayer = {
    ...nextPlayer,
    hp: Math.min(nextPlayer.hp, newStats.maxHp),
    ether: Math.min(nextPlayer.ether, newStats.maxEther),
  };

  const label = formatInstanceDisplayName(currentInstance);
  const event: FactEvent = {
    turn: 0,
    type: 'EQUIP_CHANGED',
    actor: 'PLAYER',
    message: `卸下了「${label}」，已放回背包。`,
    payload: {
      action: 'UNEQUIP',
      slot,
      equipmentId: currentInstance.templateId,
      instanceId: currentInstanceId,
    },
  };

  const nextState = appendFactLogs(
    {
      ...state,
      player: nextPlayer,
    },
    [event],
  );

  return {
    ok: true,
    state: nextState,
    events: [event],
  };
}

/**
 * 锁定或解锁指定装备实例（锁定后防误卖、防误拆解）。
 */
export function toggleEquipmentLock(
  state: GameState,
  instanceId: string,
): EngineActionOutcome<{ readonly instanceId: string; readonly locked: boolean }> {
  const inst = state.player.equipmentInstances[instanceId];
  if (!inst) {
    return { ok: false, reason: `未找到装备实例：${instanceId}`, state, events: [] };
  }
  const nextLocked = !inst.locked;
  const updated: EquipmentInstance = { ...inst, locked: nextLocked };
  const label = formatInstanceDisplayName(updated);

  const event: FactEvent = {
    turn: 0,
    type: 'EQUIPMENT_LOCK_TOGGLED',
    actor: 'PLAYER',
    message: nextLocked
      ? `🔒 已锁定装备「${label}」，防止误拆解或误售。`
      : `🔓 已解除装备「${label}」的保护锁定。`,
    payload: { instanceId, locked: nextLocked },
  };

  const nextState = appendFactLogs(
    {
      ...state,
      player: {
        ...state.player,
        equipmentInstances: {
          ...state.player.equipmentInstances,
          [instanceId]: updated,
        },
      },
    },
    [event],
  );

  return {
    ok: true,
    state: nextState,
    events: [event],
    meta: { instanceId, locked: nextLocked },
  };
}

/**
 * 拆解背包中单件未穿戴且未锁定的装备实例，换取「锻造星尘」（不产铜币，严防套利）。
 */
export function salvageEquipmentInstance(
  state: GameState,
  instanceId: string,
): EngineActionOutcome<SalvageResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法拆解装备。', state, events: [] };
  }
  if (!state.player.bagEquipmentInstanceIds.includes(instanceId)) {
    return { ok: false, reason: '只能拆解背包中未穿戴的装备。', state, events: [] };
  }
  const inst = state.player.equipmentInstances[instanceId];
  if (!inst) {
    return { ok: false, reason: `未找到装备实例：${instanceId}`, state, events: [] };
  }
  if (inst.locked) {
    return {
      ok: false,
      reason: `「${formatInstanceDisplayName(inst)}」处于锁定状态，请先解锁再拆解。`,
      state,
      events: [],
    };
  }

  const dustGained = getRarityConfig(inst.rarity).salvageDust;
  const nextMap = { ...state.player.equipmentInstances };
  delete nextMap[instanceId];
  const nextBagIds = state.player.bagEquipmentInstanceIds.filter((id) => id !== instanceId);
  const totalForgeDust = (state.player.forgeDust ?? 0) + dustGained;

  const nextPlayer = syncPlayerEquipmentMirrors({
    ...state.player,
    forgeDust: totalForgeDust,
    equipmentInstances: nextMap,
    bagEquipmentInstanceIds: nextBagIds,
  });

  const label = formatInstanceDisplayName(inst);
  const event: FactEvent = {
    turn: 0,
    type: 'EQUIPMENT_SALVAGED',
    actor: 'PLAYER',
    message: `✨ 拆解了「${label}」，回收 ${dustGained} 点锻造星尘（当前星尘 ${totalForgeDust}）。`,
    payload: {
      instanceId,
      templateId: inst.templateId,
      rarity: inst.rarity,
      dustGained,
      totalForgeDust,
    },
  };

  return {
    ok: true,
    state: appendFactLogs({ ...state, player: nextPlayer }, [event]),
    events: [event],
    meta: {
      salvagedCount: 1,
      dustGained,
      totalForgeDust,
      salvagedInstanceIds: [instanceId],
    },
  };
}

/**
 * 按最高品阶一键批量拆解背包中所有未穿戴、未锁定的装备实例（自动跳过锁定与更高品阶装备）。
 */
export function batchSalvageEquipmentByRarity(
  state: GameState,
  maxRarity: Exclude<EquipmentRarity, 'LEGENDARY' | 'RELIC'> = 'UNCOMMON',
): EngineActionOutcome<SalvageResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法批量拆解装备。', state, events: [] };
  }

  const maxRank = getRarityRank(maxRarity);
  const toSalvage: EquipmentInstance[] = [];

  for (const instId of state.player.bagEquipmentInstanceIds) {
    const inst = state.player.equipmentInstances[instId];
    if (!inst || inst.locked) continue;
    if (getRarityRank(inst.rarity) <= maxRank) {
      toSalvage.push(inst);
    }
  }

  if (toSalvage.length === 0) {
    return {
      ok: false,
      reason: `背包中没有可拆解的未锁定「${getRarityConfig(maxRarity).label}」及以下装备。`,
      state,
      events: [],
    };
  }

  const salvageSet = new Set(toSalvage.map((i) => i.instanceId));
  let dustGained = 0;
  const nextMap = { ...state.player.equipmentInstances };
  for (const inst of toSalvage) {
    dustGained += getRarityConfig(inst.rarity).salvageDust;
    delete nextMap[inst.instanceId];
  }
  const nextBagIds = state.player.bagEquipmentInstanceIds.filter((id) => !salvageSet.has(id));
  const totalForgeDust = (state.player.forgeDust ?? 0) + dustGained;

  const nextPlayer = syncPlayerEquipmentMirrors({
    ...state.player,
    forgeDust: totalForgeDust,
    equipmentInstances: nextMap,
    bagEquipmentInstanceIds: nextBagIds,
  });

  const event: FactEvent = {
    turn: 0,
    type: 'EQUIPMENT_SALVAGED',
    actor: 'PLAYER',
    message: `✨ 批量拆解 ${toSalvage.length} 件「${getRarityConfig(maxRarity).label}」及以下装备，共获得 ${dustGained} 点锻造星尘（当前 ${totalForgeDust}）。`,
    payload: {
      salvagedCount: toSalvage.length,
      maxRarity,
      dustGained,
      totalForgeDust,
      salvagedInstanceIds: Array.from(salvageSet),
    },
  };

  return {
    ok: true,
    state: appendFactLogs({ ...state, player: nextPlayer }, [event]),
    events: [event],
    meta: {
      salvagedCount: toSalvage.length,
      dustGained,
      totalForgeDust,
      salvagedInstanceIds: Array.from(salvageSet),
      maxRarity,
    },
  };
}
```

## 七、世界探索、势力进阶、委托、图鉴与本地叙事引擎

### [31] `src/engine/world/index.ts`

- **作用**：世界行动模块统一导出。
- **规模**：3 行 / 57 字节

```ts
export * from './types.ts';
export * from './engine.ts';
```

### [32] `src/engine/world/types.ts`

- **作用**：新局初始化、采集、打听与最短路径规划元数据类型。
- **规模**：50 行 / 1244 字节

```ts
export interface CreateNewGameOptions {
  readonly playerName: string;
  readonly classId: string;
  readonly seed?: number | string;
}

export interface GatherDropSummary {
  readonly materialId: string;
  readonly materialName: string;
  readonly qty: number;
}

export interface GatherResultMeta {
  readonly nodeId: string;
  readonly nodeName: string;
  readonly drops: readonly GatherDropSummary[];
  readonly bountifulActive: boolean;
  readonly bountifulBonusQty: number;
}

export interface TavernGossipResultMeta {
  readonly text: string;
  readonly templateIndex: number;
  readonly regionName: string;
  readonly hotMaterialName: string;
  readonly hotMaterialPrice: number;
}

export interface TravelResultMeta {
  readonly fromNodeId: string;
  readonly toNodeId: string;
  readonly travelHours: number;
  readonly day: number;
  readonly hour: number;
}

export interface ShortestPathPlan {
  readonly fromNodeId: string;
  readonly toNodeId: string;
  readonly nodeIds: readonly string[];
  readonly edgeIds: readonly string[];
  readonly totalHours: number;
  readonly steps: number;
}

export interface ReturnToTownResultMeta extends TravelResultMeta {
  readonly routeNodeIds: readonly string[];
  readonly steps: number;
}
```

### [33] `src/engine/world/engine.ts`

- **作用**：世界动作总控：新局初始化、寻路移动、正面突围封路、体力与限额采集、探索遇敌/奇遇/宝箱、战斗动作派发与结算、酒馆整休/打听/雇佣。
- **规模**：2013 行 / 63820 字节

```ts
import { recordMonsterEncounter, recordMonsterKill } from '../codex/engine.ts';
import {
  canExecuteAction,
  createCombatState,
  resolveCombatTurn,
  type CombatAction,
} from '../combat/index.ts';
import {
  computePlayerStats,
  CURRENT_SCHEMA_VERSION,
  EDGES_DATA,
  FACTIONS_DATA,
  findConnectingEdge,
  getAdjacentConnections,
  getClassById,
  getConsumableById,
  getEdgeById,
  getEquippedIdList,
  getFactionById,
  getCompanionById,
  getMaterialById,
  getMonsterById,
  getNodeById,
  getRegionById,
  getStarterEquippedForClass,
  getWildEventById,
  MARKET_RULES_DATA,
} from '../data.ts';
import {
  applyGatherToEcology,
  applyMonsterKillToEcology,
  createInitialEcologyState,
  ECOLOGY_LORD_BOUNTIFUL_DAYS,
  generateDailyEcologyBriefings,
  getEdgeEncounterMultiplier,
  getMonsterRespawnCooldownDays,
  getRegionPrimaryPredatorId,
  getRegionPrimaryTradeEdgeId,
  isPredatorSpilloverActive,
} from '../ecology/index.ts';
import { createInitialMarketState, getMaterialMarketQuotes } from '../economy/index.ts';
import {
  addEquipmentInstancesToPlayer,
  allocateNextEquipmentSeq,
  buildInitialStarterEquipmentState,
  formatInstanceDisplayName,
  getEquippedInstanceList,
  makeEquipmentInstanceId,
  rollChestEquipment,
  rollMonsterEquipmentDrop,
} from '../equipment/instances.ts';
import { adjustRecordCount, appendFactLogs } from '../logs.ts';
import {
  resolveLoot,
  type LootDropItem,
  type LootResult,
  type SlotCResolutionDetail,
} from '../loot/index.ts';
import {
  addNpcAffinity,
  createInitialNarrativeMemory,
  createInitialNpcBonds,
  createInitialStoryState,
  pickWildEventForRegion,
  renderTemplateFromState,
  selectTavernGossipSpec,
  syncStoryUnlocks,
} from '../narrative/index.ts';
import {
  applyExpAndLevelUp,
  addFactionReputation,
  computeAdjustedMonsterExp,
  meetsFactionRank,
} from '../progression/index.ts';
import {
  createInitialQuestStates,
  recordQuestMonsterKill,
  syncQuestReadiness,
} from '../quest/engine.ts';
import {
  createPityTracker,
  createRngState,
  nextInt,
  pickWeighted,
  rollChance,
  type WeightedCandidate,
} from '../rng.ts';
import type {
  EdgeStatus,
  EngineActionOutcome,
  EquipmentInstance,
  FactEvent,
  GameState,
  PlayerState,
  WorldState,
} from '../types.ts';
import { advanceWorldDay, advanceWorldDays } from '../worldTick.ts';
import type {
  CreateNewGameOptions,
  GatherDropSummary,
  GatherResultMeta,
  ReturnToTownResultMeta,
  ShortestPathPlan,
  TavernGossipResultMeta,
  TravelResultMeta,
} from './types.ts';

export const STARTING_NODE_ID = 'town_greythorn';
export const STARTING_COPPER = 100;
export const STARTING_HOUR = 8;
export const MAX_DAILY_STAMINA = 12;
export const NODE_DAILY_GATHER_FULL_QUOTA = 3;
export const NODE_DAILY_GATHER_HARD_CAP = 5;
export const MAX_DAILY_WILD_CHESTS = 1;

export function isNightHour(hour: number): boolean {
  return hour >= 22 || hour < 6;
}

export function getPlayerStamina(player: PlayerState): {
  readonly stamina: number;
  readonly maxStamina: number;
  readonly fatigued: boolean;
} {
  const maxStamina = player.maxStamina ?? MAX_DAILY_STAMINA;
  const stamina = Math.max(0, Math.min(maxStamina, Math.floor(player.stamina ?? maxStamina)));
  return {
    stamina,
    maxStamina,
    fatigued: stamina <= 0,
  };
}

export function getNodeGatherQuotaStatus(
  state: GameState,
  nodeId: string,
): {
  readonly used: number;
  readonly fullQuota: number;
  readonly hardCap: number;
  readonly remaining: number;
  readonly depleted: boolean;
  readonly exhausted: boolean;
} {
  const used = Math.max(0, Math.floor(state.world.nodeDailyGatherCounts?.[nodeId] ?? 0));
  return {
    used,
    fullQuota: NODE_DAILY_GATHER_FULL_QUOTA,
    hardCap: NODE_DAILY_GATHER_HARD_CAP,
    remaining: Math.max(0, NODE_DAILY_GATHER_HARD_CAP - used),
    depleted: used >= NODE_DAILY_GATHER_FULL_QUOTA && used < NODE_DAILY_GATHER_HARD_CAP,
    exhausted: used >= NODE_DAILY_GATHER_HARD_CAP,
  };
}

function consumePlayerStamina(player: PlayerState, cost: number): PlayerState {
  const { stamina, maxStamina } = getPlayerStamina(player);
  return {
    ...player,
    stamina: Math.max(0, stamina - Math.max(0, Math.floor(cost))),
    maxStamina,
  };
}

function advanceStateByHours(
  state: GameState,
  hours: number,
): { readonly state: GameState; readonly events: readonly FactEvent[] } {
  const safeHours = Math.max(0, Math.floor(hours));
  if (safeHours === 0) {
    return { state, events: [] };
  }
  const totalHours = state.world.hour + safeHours;
  const daysPassed = Math.floor(totalHours / 24);
  const nextHour = totalHours % 24;

  if (daysPassed === 0) {
    return {
      state: {
        ...state,
        world: {
          ...state.world,
          hour: nextHour,
        },
      },
      events: [],
    };
  }

  const ticked = advanceWorldDays(state, daysPassed, { targetHour: nextHour });
  return {
    state: ticked.state,
    events: ticked.events,
  };
}

export function formatWorldClock(day: number, hour: number): string {
  const hh = String(hour).padStart(2, '0');
  const period =
    hour >= 5 && hour < 11
      ? '清晨'
      : hour >= 11 && hour < 14
        ? '正午'
        : hour >= 14 && hour < 18
          ? '午后'
          : hour >= 18 && hour < 22
            ? '傍晚'
            : '深夜';
  return `第 ${day} 日 ${hh}:00（${period}）`;
}

/**
 * 创建全新的 M3 开局游戏状态：
 * - 位于灰棘堡（town_greythorn），第 1 日 08:00
 * - 全部 6 条道路处于畅通（OPEN），静态生态与固定物价
 * - 赠送初始旅费 100 铜币与 2 份止血草膏、1 份星苔微光瓶
 */
export function createNewGameState(options: CreateNewGameOptions): GameState {
  const trimmedName = options.playerName.trim() || '无名开拓者';
  const cls = getClassById(options.classId);
  if (cls.tier !== 1) {
    throw new Error(`开局只能选择基础职业，收到：${options.classId}`);
  }

  const starterEquipped = getStarterEquippedForClass(cls.id);
  const starterInstState = buildInitialStarterEquipmentState(starterEquipped);
  const baseStats = computePlayerStats(
    cls.id,
    1,
    Object.values(starterInstState.equipmentInstances),
  );
  const edgeStatuses: Record<string, EdgeStatus> = {};
  for (const edge of EDGES_DATA) {
    edgeStatuses[edge.id] = 'OPEN';
  }

  const reputation: Record<string, number> = {};
  for (const faction of FACTIONS_DATA) {
    reputation[faction.id] = 0;
  }

  const startEvent: FactEvent = {
    turn: 0,
    type: 'GAME_STARTED',
    actor: 'SYSTEM',
    message: `欢迎来到灰棘堡，${trimmedName}（${cls.name} Lv.1）！星环公会已为你登记开拓者身份，配发基础兵甲与 ${STARTING_COPPER} 铜币旅费。`,
    payload: {
      playerName: trimmedName,
      classId: cls.id,
    },
  };

  const initialEcology = createInitialEcologyState();
  const initialMarket = createInitialMarketState(1, {
    maxTier: 1,
    playerClassId: cls.id,
  });
  const initialWorld: WorldState = {
    day: 1,
    hour: STARTING_HOUR,
    currentNodeId: STARTING_NODE_ID,
    edgeStatuses,
    shopDailyPurchased: {
      day: 1,
      materials: {},
      consumables: {},
    },
    nodeDailyGatherCounts: {},
    dailyWildChestClaimedCount: 0,
  };
  const initialBriefings = generateDailyEcologyBriefings({
    world: initialWorld,
    ecology: initialEcology,
    market: initialMarket,
  });

  const initialState: GameState = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    player: {
      name: trimmedName,
      classId: cls.id,
      promotedFromClassId: null,
      promotedOnDay: null,
      level: 1,
      exp: 0,
      hp: baseStats.maxHp,
      ether: baseStats.maxEther,
      stamina: MAX_DAILY_STAMINA,
      maxStamina: MAX_DAILY_STAMINA,
      copper: STARTING_COPPER,
      forgeDust: 0,
      nextEquipmentSeq: starterInstState.nextEquipmentSeq,
      equipped: starterEquipped,
      equippedInstances: starterInstState.equippedInstances,
      equipmentInstances: starterInstState.equipmentInstances,
      bagEquipmentInstanceIds: [],
      unlockedAspects: {},
      inventory: {
        materials: {},
        consumables: {
          cons_hemostatic_salve: 2,
          cons_starmoss_vial: 1,
        },
        equipment: {},
      },
    },
    world: initialWorld,
    ecology: initialEcology,
    market: initialMarket,
    dailyBriefings: initialBriefings,
    narrative: createInitialNarrativeMemory(),
    quests: createInitialQuestStates(),
    reputation,
    codex: {},
    pityTracker: createPityTracker(),
    rng: createRngState(options.seed ?? `kalain-${trimmedName}-${cls.id}`),
    activeCombat: null,
    lastCombatLoot: null,
    npcBonds: createInitialNpcBonds(),
    story: createInitialStoryState(),
    activeCompanion: null,
    pendingWildEvent: null,
    visitedNodeIds: [STARTING_NODE_ID],
    nextLogId: 1,
    logs: [],
  };

  const loggedState = appendFactLogs(initialState, [startEvent]);
  return syncStoryUnlocks(loggedState, { appendToLogs: true }).state;
}

function buildWildernessCombatState(
  state: GameState,
  config: {
    readonly monsterId: string;
    readonly extraMonsterIds?: readonly string[];
    readonly isNightAmbush?: boolean;
    readonly isFatigued?: boolean;
  },
) {
  return createCombatState({
    classId: state.player.classId,
    level: state.player.level,
    monsterId: config.monsterId,
    extraMonsterIds: config.extraMonsterIds,
    equippedIds: getEquippedIdList(state.player.equipped),
    equippedInstances: getEquippedInstanceList(state.player),
    initialCopper: state.player.copper,
    initialHp: Math.max(1, state.player.hp),
    initialEther: Math.max(0, state.player.ether),
    consumables: state.player.inventory.consumables,
    reagents: state.player.inventory.materials,
    rescueCostDiscountRatio: getRescueDiscountRatio(state),
    companionId: state.activeCompanion?.companionId ?? null,
    isNightAmbush: config.isNightAmbush ?? isNightHour(state.world.hour),
    isFatigued: config.isFatigued ?? getPlayerStamina(state.player).fatigued,
  });
}

function getRescueDiscountRatio(state: GameState): number {
  if (!meetsFactionRank('faction_astral_dawn', state.reputation['faction_astral_dawn'] ?? 0, 'SILVER')) {
    return 0;
  }
  const faction = getFactionById('faction_astral_dawn');
  return faction.perks['rescueAndRestDiscountRatio'] ?? 0.2;
}

/**
 * 沿相邻道路移动到目标节点，按 edges.json 的 travelHours 推进游戏内时间。
 * - BLOCKED：严禁普通通行；
 * - HAZARD：遇敌率翻倍，进入野外节点时可能触发商路掠食者伏击。
 */
export function travelToNode(
  state: GameState,
  targetNodeId: string,
): EngineActionOutcome<TravelResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗尚未结束，无法移动。', state, events: [] };
  }
  if (state.pendingWildEvent) {
    return { ok: false, reason: '请先处理当前的荒野奇遇抉择。', state, events: [] };
  }

  if (state.world.currentNodeId === targetNodeId) {
    return { ok: false, reason: '你已经位于该节点。', state, events: [] };
  }

  const edge = findConnectingEdge(state.world.currentNodeId, targetNodeId);
  if (!edge) {
    return { ok: false, reason: '目标地点与当前位置没有直连道路。', state, events: [] };
  }

  const edgeStatus = state.world.edgeStatuses[edge.id] ?? edge.defaultStatus;
  if (edgeStatus === 'BLOCKED') {
    return {
      ok: false,
      reason: '该道路目前已被魔物封锁（BLOCKED），普通通行受阻，请在封锁路段发起清剿突入或完成疏通委托。',
      state,
      events: [],
    };
  }

  const fromNode = getNodeById(state.world.currentNodeId);
  const toNode = getNodeById(targetNodeId);
  const clockRes = advanceStateByHours(state, edge.travelHours);
  const visitedNodeIds = clockRes.state.visitedNodeIds.includes(toNode.id)
    ? clockRes.state.visitedNodeIds
    : [...clockRes.state.visitedNodeIds, toNode.id];
  // 普通道路移动只推进小时（触发昼夜变化与警戒伏击），不消耗精力，避免长途远征霜星裂谷被跑图卡死
  let workingState: GameState = {
    ...clockRes.state,
    visitedNodeIds,
    world: {
      ...clockRes.state.world,
      currentNodeId: toNode.id,
    },
  };

  const hazardSuffix =
    edgeStatus === 'HAZARD' ? '（⚠️ 警戒路段，遇敌风险翻倍！）' : '';
  const event: FactEvent = {
    turn: 0,
    type: 'TRAVEL_MOVED',
    actor: 'PLAYER',
    message: `从「${fromNode.name}」出发，耗时 ${edge.travelHours} 小时抵达「${toNode.name}」（${formatWorldClock(workingState.world.day, workingState.world.hour)}）${hazardSuffix}。`,
    payload: {
      edgeId: edge.id,
      edgeStatus,
      encounterRateMultiplier: getEdgeEncounterMultiplier(edgeStatus),
      fromNodeId: fromNode.id,
      toNodeId: toNode.id,
      travelHours: edge.travelHours,
    },
  };

  const collectedEvents: FactEvent[] = [...clockRes.events, event];
  workingState = appendFactLogs(workingState, [event]);
  const storySynced = syncStoryUnlocks(workingState, { appendToLogs: true });
  workingState = storySynced.state;
  collectedEvents.push(...storySynced.events);

  // HAZARD 路段进入野外节点时，35% 概率遭遇该区域掠食者路途伏击
  if (edgeStatus === 'HAZARD' && toNode.type !== 'TOWN') {
    const predatorId = getRegionPrimaryPredatorId(edge.regionId);
    if (predatorId) {
      const [ambushed, nextRng] = rollChance(workingState.rng, 0.35);
      workingState = { ...workingState, rng: nextRng };
      if (ambushed) {
        const monster = getMonsterById(predatorId);
        const combatState = buildWildernessCombatState(workingState, {
          monsterId: monster.id,
        });
        const ambushEvent: FactEvent = {
          turn: 0,
          type: 'ENCOUNTER_TRIGGERED',
          actor: 'SYSTEM',
          message: `⚠️ 警戒路段突发伏击！外溢的「${monster.name}」在「${toNode.name}」道口截住了你的去路！`,
          payload: {
            nodeId: toNode.id,
            edgeId: edge.id,
            monsterId: monster.id,
            hazardAmbush: true,
          },
        };
        workingState = appendFactLogs(
          {
            ...workingState,
            codex: recordMonsterEncounter(workingState.codex, monster.id),
            activeCombat: combatState,
            lastCombatLoot: null,
          },
          [ambushEvent],
        );
        collectedEvents.push(ambushEvent);
      }
    }
  }

  return {
    ok: true,
    state: workingState,
    events: collectedEvents,
    meta: {
      fromNodeId: fromNode.id,
      toNodeId: toNode.id,
      travelHours: edge.travelHours,
      day: workingState.world.day,
      hour: workingState.world.hour,
    },
  };
}

/**
 * 强行突入清剿封锁/警戒路段：
 * 当与当前节点相连的道路处于 BLOCKED 或 HAZARD 时，允许冒险者直接在路障处迎击区域掠食者以推进疏通清剿，
 * 同时保持 travelToNode 与 findShortestPath 对 BLOCKED 边的严格普通通行阻断。
 */
export function engageRoadBlockade(
  state: GameState,
  edgeId: string,
): EngineActionOutcome<{ readonly monsterId: string; readonly edgeId: string }> {
  if (state.activeCombat) {
    return { ok: false, reason: '你正在战斗中。', state, events: [] };
  }

  let edge;
  try {
    edge = getEdgeById(edgeId);
  } catch {
    return { ok: false, reason: `未知道路：${edgeId}`, state, events: [] };
  }

  const isEndpoint =
    edge.fromNodeId === state.world.currentNodeId ||
    edge.toNodeId === state.world.currentNodeId;
  if (!isEndpoint) {
    return { ok: false, reason: '请先移动到与该受阻路段相连的节点，再发起清剿突入。', state, events: [] };
  }

  const edgeStatus = state.world.edgeStatuses[edge.id] ?? edge.defaultStatus;
  if (edgeStatus === 'OPEN') {
    return { ok: false, reason: '该路段目前畅通无阻，无需疏通清剿。', state, events: [] };
  }

  const predatorId = getRegionPrimaryPredatorId(edge.regionId);
  if (!predatorId) {
    return { ok: false, reason: '该区域未配置封路掠食者。', state, events: [] };
  }

  const monster = getMonsterById(predatorId);
  const region = getRegionById(edge.regionId);
  const clockRes = advanceStateByHours(state, 1);

  const combatState = buildWildernessCombatState(clockRes.state, {
    monsterId: monster.id,
  });

  const encounterEvent: FactEvent = {
    turn: 0,
    type: 'ENCOUNTER_TRIGGERED',
    actor: 'PLAYER',
    message: `你迎向「${region.name}」受阻商路发起清剿突入，正面遭遇盘踞道口的「${monster.name}」！`,
    payload: {
      edgeId: edge.id,
      edgeStatus,
      monsterId: monster.id,
      roadClearanceAssault: true,
    },
  };

  const nextState = appendFactLogs(
    {
      ...clockRes.state,
      codex: recordMonsterEncounter(clockRes.state.codex, monster.id),
      activeCombat: combatState,
      lastCombatLoot: null,
    },
    [encounterEvent],
  );

  return {
    ok: true,
    state: nextState,
    events: [...clockRes.events, encounterEvent],
    meta: { monsterId: monster.id, edgeId: edge.id },
  };
}

/**
 * 纯函数：使用 Dijkstra 算法计算两点间仅经由畅通道路（非 BLOCKED）的最短耗时路径。
 */
export function findShortestPath(
  fromNodeId: string,
  toNodeId: string,
  edgeStatuses?: Readonly<Record<string, EdgeStatus>>,
): ShortestPathPlan | null {
  // 校验节点是否存在
  getNodeById(fromNodeId);
  getNodeById(toNodeId);

  if (fromNodeId === toNodeId) {
    return {
      fromNodeId,
      toNodeId,
      nodeIds: [fromNodeId],
      edgeIds: [],
      totalHours: 0,
      steps: 0,
    };
  }

  const dist = new Map<string, number>([[fromNodeId, 0]]);
  const prevNode = new Map<string, string>();
  const prevEdge = new Map<string, string>();
  const visited = new Set<string>();

  while (true) {
    let currentId: string | null = null;
    let bestDist = Number.POSITIVE_INFINITY;

    for (const [nodeId, d] of dist.entries()) {
      if (!visited.has(nodeId) && d < bestDist) {
        bestDist = d;
        currentId = nodeId;
      }
    }

    if (currentId === null) {
      break;
    }
    if (currentId === toNodeId) {
      break;
    }

    visited.add(currentId);

    for (const { edge, targetNode } of getAdjacentConnections(currentId)) {
      if (visited.has(targetNode.id)) {
        continue;
      }
      const status = edgeStatuses?.[edge.id] ?? edge.defaultStatus;
      if (status === 'BLOCKED') {
        continue;
      }
      const nextDist = bestDist + edge.travelHours;
      const existing = dist.get(targetNode.id);
      if (existing === undefined || nextDist < existing) {
        dist.set(targetNode.id, nextDist);
        prevNode.set(targetNode.id, currentId);
        prevEdge.set(targetNode.id, edge.id);
      }
    }
  }

  const totalHours = dist.get(toNodeId);
  if (totalHours === undefined) {
    return null;
  }

  const nodeIds: string[] = [];
  const edgeIds: string[] = [];
  let cursor: string | undefined = toNodeId;
  while (cursor !== undefined) {
    nodeIds.push(cursor);
    const edgeId = prevEdge.get(cursor);
    if (edgeId) {
      edgeIds.push(edgeId);
    }
    cursor = prevNode.get(cursor);
  }
  nodeIds.reverse();
  edgeIds.reverse();

  return {
    fromNodeId,
    toNodeId,
    nodeIds,
    edgeIds,
    totalHours,
    steps: edgeIds.length,
  };
}

/**
 * 沿最短畅通道路一键返回灰棘堡，累加全程各段道路耗时并推进游戏内时间。
 */
export function travelShortestPathToTown(
  state: GameState,
): EngineActionOutcome<ReturnToTownResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗尚未结束，无法返回灰棘堡。', state, events: [] };
  }

  if (state.world.currentNodeId === STARTING_NODE_ID) {
    return { ok: false, reason: '你已经位于灰棘堡。', state, events: [] };
  }

  const plan = findShortestPath(
    state.world.currentNodeId,
    STARTING_NODE_ID,
    state.world.edgeStatuses,
  );
  if (!plan) {
    return { ok: false, reason: '通往灰棘堡的道路当前受阻，无法沿路返回。', state, events: [] };
  }

  const fromNode = getNodeById(state.world.currentNodeId);
  const toNode = getNodeById(STARTING_NODE_ID);
  const viaNames = plan.nodeIds.slice(1, -1).map((id) => getNodeById(id).name);
  const viaText = viaNames.length > 0 ? `经由「${viaNames.join(' → ')}」` : '';

  const clockRes = advanceStateByHours(state, plan.totalHours);
  const nextWorld: WorldState = {
    ...clockRes.state.world,
    currentNodeId: toNode.id,
  };

  const event: FactEvent = {
    turn: 0,
    type: 'TRAVEL_MOVED',
    actor: 'PLAYER',
    message: `从「${fromNode.name}」出发，${viaText}沿路返回「${toNode.name}」，共耗时 ${plan.totalHours} 小时（${formatWorldClock(nextWorld.day, nextWorld.hour)}）。`,
    payload: {
      fromNodeId: fromNode.id,
      toNodeId: toNode.id,
      routeNodeIds: [...plan.nodeIds],
      edgeIds: [...plan.edgeIds],
      travelHours: plan.totalHours,
      steps: plan.steps,
    },
  };

  const nextState = appendFactLogs(
    {
      ...clockRes.state,
      world: nextWorld,
    },
    [event],
  );

  return {
    ok: true,
    state: nextState,
    events: [...clockRes.events, event],
    meta: {
      fromNodeId: fromNode.id,
      toNodeId: toNode.id,
      travelHours: plan.totalHours,
      day: nextWorld.day,
      hour: nextWorld.hour,
      routeNodeIds: plan.nodeIds,
      steps: plan.steps,
    },
  };
}

/**
 * 在当前包含 gatherSources 的野外节点执行采集（耗时 1 小时），并微调区域生态密度。
 */
export function gatherAtCurrentNode(state: GameState): EngineActionOutcome<GatherResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法采集。', state, events: [] };
  }
  if (state.pendingWildEvent) {
    return { ok: false, reason: '请先处理当前的荒野奇遇抉择。', state, events: [] };
  }

  const node = getNodeById(state.world.currentNodeId);
  if (node.gatherSources.length === 0) {
    return { ok: false, reason: `「${node.name}」没有可采集的矿脉或植物资源。`, state, events: [] };
  }

  const quota = getNodeGatherQuotaStatus(state, node.id);
  if (quota.exhausted) {
    return {
      ok: false,
      reason: `「${node.name}」今日地脉采集储量已耗尽（${quota.used}/${quota.hardCap}），请次日再来或前往其他节点。`,
      state,
      events: [],
    };
  }

  const regionEco = state.ecology[node.regionId];
  const bountifulActive = (regionEco?.bountifulDaysLeft ?? 0) > 0;
  const verdantSilver = meetsFactionRank(
    'faction_verdant_root',
    state.reputation['faction_verdant_root'] ?? 0,
    'SILVER',
  );
  const gatherYieldBonus = verdantSilver
    ? (getFactionById('faction_verdant_root').perks['gatherYieldBonusRatio'] ?? 0.15)
    : 0;
  const staminaInfo = getPlayerStamina(state.player);
  const ecoScarce = (regionEco?.density.prey ?? 50) < 30;
  const depletionFactor = quota.depleted ? 0.5 : 1.0;
  const ecoFactor = ecoScarce ? 0.65 : 1.0;
  const fatigueFactor = staminaInfo.fatigued ? 0.6 : 1.0;
  const bountifulBonus =
    (bountifulActive ? 1.25 : 1.0) * (1 + gatherYieldBonus) * depletionFactor * ecoFactor * fatigueFactor;

  let currentRng = state.rng;
  let nextMaterials = state.player.inventory.materials;
  const drops: GatherDropSummary[] = [];
  let totalGatheredQty = 0;
  let bountifulBonusQty = 0;

  for (const source of node.gatherSources) {
    const effectiveChance = Math.min(1, source.baseChance * bountifulBonus);
    const [hit, rngAfterRoll] = rollChance(currentRng, effectiveChance);
    currentRng = rngAfterRoll;
    if (!hit) {
      continue;
    }
    const [baseQty, rngAfterQty] = nextInt(currentRng, source.minQty, source.maxQty);
    currentRng = rngAfterQty;
    let qty = baseQty;
    if (bountifulActive) {
      const [extraHit, rngAfterExtra] = rollChance(currentRng, 0.25);
      currentRng = rngAfterExtra;
      if (extraHit) {
        const bonus = Math.max(1, Math.round(baseQty * 0.25));
        qty += bonus;
        bountifulBonusQty += bonus;
      }
    }
    if (verdantSilver) {
      const [rootHit, rngAfterRoot] = rollChance(currentRng, gatherYieldBonus);
      currentRng = rngAfterRoot;
      if (rootHit) {
        const bonus = Math.max(1, Math.round(baseQty * gatherYieldBonus));
        qty += bonus;
        bountifulBonusQty += bonus;
      }
    }
    const mat = getMaterialById(source.materialId);
    nextMaterials = adjustRecordCount(nextMaterials, mat.id, qty);
    totalGatheredQty += qty;
    drops.push({
      materialId: mat.id,
      materialName: mat.name,
      qty,
    });
  }

  const prevCounts = state.world.nodeDailyGatherCounts ?? {};
  const nextCounts = {
    ...prevCounts,
    [node.id]: quota.used + 1,
  };
  const stateWithCount: GameState = {
    ...state,
    rng: currentRng,
    player: consumePlayerStamina(state.player, 1),
    world: {
      ...state.world,
      nodeDailyGatherCounts: nextCounts,
    },
  };
  const clockRes = advanceStateByHours(stateWithCount, 1);
  const summaryText =
    drops.length > 0
      ? drops.map((d) => `${d.materialName}×${d.qty}`).join('、')
      : '未能发现成熟素材，空手而归';
  const noteParts: string[] = [];
  if (bountifulActive) noteParts.push('🌿 丰饶+25%');
  if (quota.depleted) noteParts.push('浅层枯竭×0.5');
  if (ecoScarce) noteParts.push('生态稀薄×0.65');
  if (staminaInfo.fatigued) noteParts.push('精力疲惫×0.6');
  const statusSuffix = noteParts.length > 0 ? `（${noteParts.join(' · ')}）` : '';

  const event: FactEvent = {
    turn: 0,
    type: 'GATHER_EXECUTED',
    actor: 'PLAYER',
    message: `在「${node.name}」采集 1 小时（今日 ${quota.used + 1}/${quota.hardCap}）：${drops.length > 0 ? `收获 ${summaryText}` : summaryText}${statusSuffix}。`,
    payload: {
      nodeId: node.id,
      drops,
      bountifulActive,
      bountifulBonusQty,
      dailyUsed: quota.used + 1,
      dailyCap: quota.hardCap,
    },
  };

  let nextState: GameState = {
    ...clockRes.state,
    player: {
      ...clockRes.state.player,
      inventory: {
        ...clockRes.state.player.inventory,
        materials: nextMaterials,
      },
    },
  };
  nextState = applyGatherToEcology(nextState, node.id, totalGatheredQty);
  nextState = appendFactLogs(nextState, [event]);

  const synced = syncQuestReadiness(nextState);
  return {
    ok: true,
    state: synced.state,
    events: [...clockRes.events, event, ...synced.events],
    meta: {
      nodeId: node.id,
      nodeName: node.name,
      drops,
      bountifulActive,
      bountifulBonusQty,
    },
  };
}

/**
 * 在当前野外节点搜寻遇敌（耗时 1 小时）：
 * - 自动过滤处于重生冷却的精英/领主魔物
 * - 掠食者饥饿外溢或商路警戒（HAZARD）时，掠食者遇敌权重翻倍并外溢至前哨林道
 */
export function exploreEncounter(
  state: GameState,
  options?: { readonly forceWildEvent?: boolean; readonly skipWildEvent?: boolean },
): EngineActionOutcome<{
  readonly monsterId: string;
  readonly extraMonsterIds?: readonly string[];
  readonly wildEventId?: string;
}> {
  if (state.activeCombat) {
    return { ok: false, reason: '你正在战斗中。', state, events: [] };
  }
  if (state.pendingWildEvent) {
    return { ok: false, reason: '请先处理当前的荒野奇遇抉择。', state, events: [] };
  }

  const node = getNodeById(state.world.currentNodeId);
  if (node.encounterPool.length === 0) {
    return { ok: false, reason: `「${node.name}」是安全区，没有野外魔物出没。`, state, events: [] };
  }

  // 荒野奇遇抽样（非领主巢穴且完成首次遇敌后，或由测试显式指定）
  let workingExploreRng = state.rng;
  const allowWildEvent =
    !options?.skipWildEvent &&
    node.type !== 'LAIR' &&
    (options?.forceWildEvent || Object.keys(state.codex).length > 0);
  if (allowWildEvent) {
    let triggerEvent = Boolean(options?.forceWildEvent);
    if (!triggerEvent) {
      const [rolled, rngAfter] = rollChance(workingExploreRng, 0.25);
      workingExploreRng = rngAfter;
      triggerEvent = rolled;
    }
    if (triggerEvent) {
      const [wildEvent, rngAfterPick] = pickWildEventForRegion(node.regionId, workingExploreRng);
      const clockRes = advanceStateByHours(
        {
          ...state,
          rng: rngAfterPick,
          player: consumePlayerStamina(state.player, 1),
        },
        1,
      );
      const eventFact: FactEvent = {
        turn: 0,
        type: 'WILD_EVENT_TRIGGERED',
        actor: 'SYSTEM',
        message: `🧭 在「${node.name}」巡查途中触发荒野奇遇：【${wildEvent.title}】！`,
        payload: { eventId: wildEvent.id, nodeId: node.id, regionId: node.regionId },
      };
      const nextState = appendFactLogs(
        {
          ...clockRes.state,
          pendingWildEvent: {
            eventId: wildEvent.id,
            nodeId: node.id,
            triggeredDay: clockRes.state.world.day,
          },
        },
        [eventFact],
      );
      return {
        ok: true,
        state: nextState,
        events: [...clockRes.events, eventFact],
        meta: { monsterId: '', wildEventId: wildEvent.id },
      };
    }
  }

  const primaryEdgeId = getRegionPrimaryTradeEdgeId(node.regionId);
  const regionRoadStatus: EdgeStatus = primaryEdgeId
    ? (state.world.edgeStatuses[primaryEdgeId] ?? 'OPEN')
    : 'OPEN';
  const hazardMultiplier = regionRoadStatus === 'HAZARD' ? getEdgeEncounterMultiplier('HAZARD') : 1.0;
  const isNight = isNightHour(state.world.hour);
  const regionEco = state.ecology[node.regionId];
  const preyScarce = (regionEco?.density.prey ?? 50) < 25;

  const candidates: WeightedCandidate<string>[] = [];
  for (const entry of node.encounterPool) {
    if (getMonsterRespawnCooldownDays(state, entry.monsterId) > 0) {
      continue;
    }
    const mon = getMonsterById(entry.monsterId);
    let weightBoost = mon.niche === 'PREDATOR' ? hazardMultiplier : 1.0;
    if (isNight && mon.niche === 'PREDATOR') {
      weightBoost *= 1.5;
    }
    if (preyScarce) {
      if (mon.niche === 'PREY') weightBoost *= 0.5;
      if (mon.niche === 'PREDATOR') weightBoost *= 1.35;
    }
    candidates.push({
      item: entry.monsterId,
      weight: Math.max(1, Math.round(entry.weight * weightBoost)),
    });
  }

  // 若本区触发掠食者外溢/封锁，将区域主掠食者动态注入到前哨节点遭遇池（如伐木营地出现灰鬃豺狼）
  if (isPredatorSpilloverActive(state, node.regionId)) {
    const predatorId = getRegionPrimaryPredatorId(node.regionId);
    if (
      predatorId &&
      !candidates.some((c) => c.item === predatorId) &&
      getMonsterRespawnCooldownDays(state, predatorId) === 0
    ) {
      candidates.push({
        item: predatorId,
        weight: Math.round(45 * hazardMultiplier),
      });
    }
  }

  if (candidates.length === 0) {
    const firstCooling = node.encounterPool
      .map((e) => ({ id: e.monsterId, days: getMonsterRespawnCooldownDays(state, e.monsterId) }))
      .find((x) => x.days > 0);
    if (firstCooling) {
      const mon = getMonsterById(firstCooling.id);
      return {
        ok: false,
        reason: `「${mon.name}」正处于重生冷却中（剩余 ${firstCooling.days} 个游戏日），当前节点暂无可遭遇魔物。`,
        state,
        events: [],
      };
    }
    return { ok: false, reason: '当前区域未配置有效遭遇池。', state, events: [] };
  }

  const [pickedMonsterId, rngAfterPick] = pickWeighted(workingExploreRng, candidates);
  if (!pickedMonsterId) {
    return { ok: false, reason: '当前区域未配置有效遭遇池。', state, events: [] };
  }

  const monster = getMonsterById(pickedMonsterId);
  let exploreRng = rngAfterPick;
  const extraMonsterIds: string[] = [];

  // 修复双精英漏洞：仅普通魔物（非 LORD、非 APEX）允许在深层节点触发双怪遭遇；深夜双怪概率更高
  const MULTI_TARGET_NODES = new Set(['moss_ford', 'moss_hollow', 'gorge_vent', 'frost_glacier']);
  if (
    node.type !== 'LAIR' &&
    MULTI_TARGET_NODES.has(node.id) &&
    monster.niche !== 'LORD' &&
    monster.niche !== 'APEX'
  ) {
    const multiChance = isNight ? 0.5 : 0.35;
    const [spawnSecond, rngAfterSecondRoll] = rollChance(exploreRng, multiChance);
    exploreRng = rngAfterSecondRoll;
    if (spawnSecond) {
      const regularCandidates = candidates.filter((c) => {
        const niche = getMonsterById(c.item).niche;
        return niche !== 'LORD' && niche !== 'APEX';
      });
      if (regularCandidates.length > 0) {
        const [secondId, rngAfterSecondPick] = pickWeighted(exploreRng, regularCandidates);
        exploreRng = rngAfterSecondPick;
        if (secondId) {
          extraMonsterIds.push(secondId);
        }
      }
    }
  }

  const staminaBeforeExplore = getPlayerStamina(state.player);
  const clockRes = advanceStateByHours(
    {
      ...state,
      rng: exploreRng,
      player: consumePlayerStamina(state.player, 1),
    },
    1,
  );
  let nextCodex = recordMonsterEncounter(clockRes.state.codex, monster.id);
  for (const exId of extraMonsterIds) {
    nextCodex = recordMonsterEncounter(nextCodex, exId);
  }

  const combatState = createCombatState({
    classId: clockRes.state.player.classId,
    level: clockRes.state.player.level,
    monsterId: monster.id,
    extraMonsterIds,
    equippedIds: getEquippedIdList(clockRes.state.player.equipped),
    equippedInstances: getEquippedInstanceList(clockRes.state.player),
    initialCopper: clockRes.state.player.copper,
    initialHp: Math.max(1, clockRes.state.player.hp),
    initialEther: Math.max(0, clockRes.state.player.ether),
    consumables: clockRes.state.player.inventory.consumables,
    reagents: clockRes.state.player.inventory.materials,
    rescueCostDiscountRatio: getRescueDiscountRatio(clockRes.state),
    companionId: clockRes.state.activeCompanion?.companionId ?? null,
    isNightAmbush: isNight,
    isFatigued: staminaBeforeExplore.fatigued,
  });

  const extraNames = extraMonsterIds.map((id) => getMonsterById(id).name);
  const encounterMessage =
    extraNames.length > 0
      ? `在「${node.name}」巡查时同时遭遇了「${monster.name}」与「${extraNames.join('、')}」！`
      : `在「${node.name}」巡查时遭遇了「${monster.name}」（${monster.nicheLabel}）！`;

  const encounterEvent: FactEvent = {
    turn: 0,
    type: 'ENCOUNTER_TRIGGERED',
    actor: 'SYSTEM',
    message: encounterMessage,
    payload: {
      nodeId: node.id,
      monsterId: monster.id,
      extraMonsterIds,
    },
  };

  const nextState = appendFactLogs(
    {
      ...clockRes.state,
      codex: nextCodex,
      activeCombat: combatState,
      lastCombatLoot: null,
    },
    [encounterEvent],
  );

  return {
    ok: true,
    state: nextState,
    events: [...clockRes.events, encounterEvent],
    meta: { monsterId: monster.id, extraMonsterIds },
  };
}

/**
 * 驱动当前进行中的 M2 战斗一回合，并在胜负/逃跑时完整回写玩家生命、星素、消耗品、试剂、掉落、图鉴、委托与升级。
 */
export function dispatchCombatAction(
  state: GameState,
  action: CombatAction,
): EngineActionOutcome {
  if (!state.activeCombat) {
    return { ok: false, reason: '当前不在战斗中。', state, events: [] };
  }
  if (state.activeCombat.status !== 'ONGOING') {
    return { ok: false, reason: '本场战斗已结束，请先确认结算结果。', state, events: [] };
  }

  const validation = canExecuteAction(state.activeCombat, action);
  if (!validation.ok) {
    return { ok: false, reason: validation.reason, state, events: [] };
  }

  const step = resolveCombatTurn(state.activeCombat, action, state.rng);
  let combatAfter = step.state;
  let nextRng = step.rng;

  // 同步战斗中消耗的消耗品、附魔试剂、HP 与星素
  let nextPlayer = {
    ...state.player,
    hp: combatAfter.player.hp,
    ether: combatAfter.player.ether,
    inventory: {
      ...state.player.inventory,
      consumables: { ...combatAfter.player.consumables },
      materials: { ...combatAfter.player.reagents },
    },
  };

  let nextWorld = state.world;
  let nextCodex = state.codex;
  let nextPity = state.pityTracker;
  let nextNarrative = state.narrative;
  let lastLoot = state.lastCombatLoot;
  const collectedEvents: FactEvent[] = [...step.events];
  const globalNarrativeEvents: FactEvent[] = [];

  if (combatAfter.status === 'VICTORY') {
    const defeatedEnemies =
      combatAfter.enemies && combatAfter.enemies.length > 0
        ? combatAfter.enemies.filter((e) => !e.fled)
        : [combatAfter.enemy];
    const defeatedMonsterIds = defeatedEnemies.map((e) => e.monsterId);
    const primaryMonsterId = defeatedMonsterIds[0]!;
    const monster = getMonsterById(primaryMonsterId);
    const hasSilverAstralRank = meetsFactionRank(
      'faction_astral_ring',
      state.reputation['faction_astral_ring'] ?? 0,
      'SILVER',
    );
    const silverExtraLootRollChance = hasSilverAstralRank
      ? (FACTIONS_DATA.find((f) => f.id === 'faction_astral_ring')?.perks[
          'silverExtraLootRollChance'
        ] ?? 0.1)
      : 0;
    const nightExtraLootRollChance = combatAfter.isNightAmbush ? 0.1 : 0;

    // 汇总多目标战斗的全部掉落、经验（含跨级衰减）与铜币
    let totalExp = 0;
    let totalCopper = 0;
    const mergedDropsMap = new Map<
      string,
      {
        slot: LootDropItem['slot'];
        materialId: string;
        materialName: string;
        rarityLabel: string;
        qty: number;
        triggeredPity: boolean;
      }
    >();
    const allLootEvents: FactEvent[] = [];
    const allSlotCDetails: SlotCResolutionDetail[] = [];
    const droppedEquipments: EquipmentInstance[] = [];
    let equipSeq = allocateNextEquipmentSeq(nextPlayer);
    let anySlotBRemoved = false;
    let allSlotBRolledEmpty = true;

    for (const defEnemy of defeatedEnemies) {
      const defId = defEnemy.monsterId;
      const defMonster = getMonsterById(defId);
      const isBrokenKill = defEnemy.wasBreakKilled ?? combatAfter.triggeredBreakKill;
      const lootOutput = resolveLoot(
        defId,
        {
          brokenKill: isBrokenKill,
          extraSlotBRollChance: Math.min(0.5, silverExtraLootRollChance + nightExtraLootRollChance),
        },
        nextPity,
        nextRng,
        combatAfter.turn,
      );
      nextRng = lootOutput.rng;
      nextPity = lootOutput.pityTracker;
      totalExp += computeAdjustedMonsterExp(nextPlayer.level, defMonster);
      totalCopper += lootOutput.result.copperReward;
      anySlotBRemoved = anySlotBRemoved || lootOutput.result.slotBEmptyRemoved;
      allSlotBRolledEmpty = allSlotBRolledEmpty && lootOutput.result.slotBRolledEmpty;
      allSlotCDetails.push(...lootOutput.result.slotCDetails);
      allLootEvents.push(...lootOutput.events);
      for (const drop of lootOutput.result.drops) {
        const prev = mergedDropsMap.get(drop.materialId);
        if (prev) {
          prev.qty += drop.qty;
          prev.triggeredPity = prev.triggeredPity || drop.triggeredPity;
        } else {
          mergedDropsMap.set(drop.materialId, { ...drop });
        }
      }

      // Slot D：装备实例掉落判定
      const [eqDrop, rngAfterEqDrop] = rollMonsterEquipmentDrop(
        defMonster,
        {
          playerClassId: nextPlayer.classId,
          isNightAmbush: combatAfter.isNightAmbush,
          brokenKill: isBrokenKill,
          instanceId: makeEquipmentInstanceId(equipSeq),
        },
        nextRng,
      );
      nextRng = rngAfterEqDrop;
      if (eqDrop) {
        equipSeq += 1;
        droppedEquipments.push(eqDrop);
        const dropName = formatInstanceDisplayName(eqDrop);
        const eqDropEvent: FactEvent = {
          turn: combatAfter.turn,
          type: 'EQUIPMENT_DROPPED',
          actor: 'SYSTEM',
          message: `🎁 战利品掉出装备「${dropName}」！（已收入行囊）`,
          payload: {
            monsterId: defId,
            instanceId: eqDrop.instanceId,
            templateId: eqDrop.templateId,
            rarity: eqDrop.rarity,
            affixCount: eqDrop.rolledAffixes.length,
            hasGreaterAffix: eqDrop.rolledAffixes.some((a) => a.isGreater),
          },
        };
        allLootEvents.push(eqDropEvent);
        globalNarrativeEvents.push(eqDropEvent);
      }

      nextCodex = recordMonsterKill(nextCodex, defId);
    }

    const mergedDrops: readonly LootDropItem[] = Array.from(mergedDropsMap.values());
    const defeatedNamesTitle = defeatedMonsterIds.map((id) => getMonsterById(id).name).join('、');
    lastLoot = {
      monsterId: primaryMonsterId,
      monsterName: defeatedNamesTitle,
      expReward: totalExp,
      copperReward: totalCopper,
      drops: mergedDrops,
      equipmentDrops: droppedEquipments,
      slotBEmptyRemoved: anySlotBRemoved,
      slotBRolledEmpty: allSlotBRolledEmpty,
      slotCDetails: allSlotCDetails,
    } satisfies LootResult;

    let nextMaterials = nextPlayer.inventory.materials;
    for (const drop of mergedDrops) {
      nextMaterials = adjustRecordCount(nextMaterials, drop.materialId, drop.qty);
    }

    nextPlayer = {
      ...nextPlayer,
      copper: nextPlayer.copper + totalCopper,
      inventory: {
        ...nextPlayer.inventory,
        materials: nextMaterials,
      },
    };
    if (droppedEquipments.length > 0) {
      nextPlayer = addEquipmentInstancesToPlayer(nextPlayer, droppedEquipments, equipSeq);
    }

    const levelResult = applyExpAndLevelUp(nextPlayer, totalExp);
    nextPlayer = levelResult.player;

    const lootSummary =
      mergedDrops.length > 0
        ? mergedDrops.map((d) => `${d.materialName}×${d.qty}`).join('、')
        : '零散战利品';
    const isBoss = defeatedMonsterIds.some((id) => getMonsterById(id).niche === 'LORD');
    const region = getRegionById(monster.regionId);
    const defeatedDisplay = defeatedMonsterIds.map((id) => getMonsterById(id).name).join('、');

    const renderedVictory = renderTemplateFromState(
      { rng: nextRng, narrative: nextNarrative },
      isBoss ? 'boss_victory' : 'combat_victory',
      {
        monsterName: defeatedDisplay,
        playerName: nextPlayer.name,
        regionName: region.name,
        expGained: totalExp,
        copperGained: totalCopper,
        lootSummary,
        bountifulDays: ECOLOGY_LORD_BOUNTIFUL_DAYS,
      },
    );
    nextRng = renderedVictory.rng;
    nextNarrative = {
      ...renderedVictory.narrative,
      latestVictoryNarrative: renderedVictory.text,
    };

    const victoryNarrativeEvent: FactEvent = {
      turn: combatAfter.turn,
      type: isBoss ? 'BOSS_DEFEATED' : 'COMBAT_VICTORY',
      actor: 'SYSTEM',
      message: renderedVictory.text,
      payload: {
        monsterId: monster.id,
        monsterIds: defeatedMonsterIds,
        monsterName: defeatedDisplay,
        isBoss,
        expGained: totalExp,
        copperGained: totalCopper,
        lootSummary,
        templateIndex: renderedVictory.templateIndex,
      },
    };
    globalNarrativeEvents.push(victoryNarrativeEvent);

    combatAfter = {
      ...combatAfter,
      log: [
        ...combatAfter.log,
        ...allLootEvents,
        ...(isBoss ? [victoryNarrativeEvent] : []),
        ...levelResult.events,
      ],
    };

    collectedEvents.push(...allLootEvents, ...(isBoss ? [victoryNarrativeEvent] : []), ...levelResult.events);
  } else if (combatAfter.status === 'DEFEAT' && combatAfter.defeatRescue) {
    const rescue = combatAfter.defeatRescue;
    const rescuePlan = findShortestPath(
      state.world.currentNodeId,
      rescue.returnNodeId,
      state.world.edgeStatuses,
    );
    const rescueHours = Math.max(3, rescuePlan?.totalHours ?? 4);
    const rescueClock = advanceStateByHours({ ...state, rng: nextRng }, rescueHours);
    nextRng = rescueClock.state.rng;
    collectedEvents.push(...rescueClock.events);

    nextPlayer = {
      ...nextPlayer,
      copper: rescue.copperAfter,
      hp: rescue.restoredHp,
      ether: rescue.restoredEther,
      stamina: Math.max(0, (rescueClock.state.player.stamina ?? MAX_DAILY_STAMINA) - 2),
      maxStamina: rescueClock.state.player.maxStamina ?? MAX_DAILY_STAMINA,
    };
    nextWorld = {
      ...rescueClock.state.world,
      currentNodeId: rescue.returnNodeId,
    };

    const renderedRescue = renderTemplateFromState(
      { rng: nextRng, narrative: nextNarrative },
      'combat_defeat_rescue',
      {
        copperLost: rescue.copperLost,
        playerName: nextPlayer.name,
      },
    );
    nextRng = renderedRescue.rng;
    nextNarrative = renderedRescue.narrative;
    globalNarrativeEvents.push({
      turn: combatAfter.turn,
      type: 'COMBAT_DEFEAT_RESCUE',
      actor: 'SYSTEM',
      message: renderedRescue.text,
      payload: {
        ...rescue,
        templateIndex: renderedRescue.templateIndex,
      },
    });
  }

  let nextState: GameState = {
    ...state,
    player: nextPlayer,
    world: nextWorld,
    codex: nextCodex,
    pityTracker: nextPity,
    rng: nextRng,
    narrative: nextNarrative,
    activeCombat: combatAfter,
    lastCombatLoot: lastLoot,
  };

  // 将关键结局/回合事件记入全局日志（胜利与战败优先使用本地模板渲染的手账叙事）
  const globalNotableTypes = new Set([
    'ENEMY_FLED',
    'LOOT_RESOLVED',
    'PLAYER_LEVELED_UP',
  ]);
  const notableEvents = [
    ...globalNarrativeEvents,
    ...collectedEvents.filter((ev) => globalNotableTypes.has(ev.type)),
  ];
  nextState = appendFactLogs(nextState, notableEvents);

  if (combatAfter.status === 'VICTORY') {
    const defeatedMonsterIds =
      combatAfter.enemies && combatAfter.enemies.length > 0
        ? combatAfter.enemies.filter((e) => !e.fled).map((e) => e.monsterId)
        : [combatAfter.enemy.monsterId];
    for (const defId of defeatedMonsterIds) {
      const ecoUpdated = applyMonsterKillToEcology(nextState, defId);
      nextState = ecoUpdated.state;
      collectedEvents.push(...ecoUpdated.events);

      const questUpdated = recordQuestMonsterKill(nextState, defId);
      nextState = questUpdated.state;
      collectedEvents.push(...questUpdated.events);
    }

    const erinBond = addNpcAffinity(nextState, 'npc_erin', 3);
    nextState = erinBond.state;
    collectedEvents.push(...erinBond.events);

    const hasEliteOrLord = defeatedMonsterIds.some((id) => {
      const n = getMonsterById(id).niche;
      return n === 'APEX' || n === 'LORD';
    });
    if (hasEliteOrLord) {
      const selinaBond = addNpcAffinity(nextState, 'npc_selina', 8);
      nextState = selinaBond.state;
      collectedEvents.push(...selinaBond.events);

      const aldorBond = addNpcAffinity(nextState, 'npc_aldor', 8);
      nextState = aldorBond.state;
      collectedEvents.push(...aldorBond.events);
    }

    const storySynced = syncStoryUnlocks(nextState, { appendToLogs: true });
    nextState = storySynced.state;
    collectedEvents.push(...storySynced.events);
  } else {
    const synced = syncQuestReadiness(nextState);
    nextState = synced.state;
    collectedEvents.push(...synced.events);
  }

  return {
    ok: true,
    state: nextState,
    events: collectedEvents,
  };
}

/**
 * 确认已结束的战斗战报并退出战斗界面（奖励/惩罚已在结束瞬间落盘，可安全多次调用）。
 */
export function dismissFinishedCombat(state: GameState): EngineActionOutcome {
  if (!state.activeCombat) {
    return { ok: true, state, events: [] };
  }
  if (state.activeCombat.status === 'ONGOING') {
    return { ok: false, reason: '战斗尚未结束，无法直接退出。', state, events: [] };
  }
  return {
    ok: true,
    state: {
      ...state,
      activeCombat: null,
      lastCombatLoot: null,
    },
    events: [],
  };
}

/**
 * 在非战斗状态（城镇或野外探索时）使用回血/回星素消耗品。
 */
export function useExplorationConsumable(
  state: GameState,
  consumableId: string,
): EngineActionOutcome {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中请直接在战斗栏使用消耗品。', state, events: [] };
  }

  let cons;
  try {
    cons = getConsumableById(consumableId);
  } catch {
    return { ok: false, reason: `未知消耗品：${consumableId}`, state, events: [] };
  }

  if (!cons.usableInExploration) {
    return { ok: false, reason: `「${cons.name}」无法在非战斗状态下使用。`, state, events: [] };
  }

  const owned = state.player.inventory.consumables[consumableId] ?? 0;
  if (owned < 1) {
    return { ok: false, reason: `背包中没有「${cons.name}」。`, state, events: [] };
  }

  const stats = computePlayerStats(
    state.player.classId,
    state.player.level,
    getEquippedInstanceList(state.player),
  );

  let nextHp = state.player.hp;
  let nextEther = state.player.ether;
  let effectText = '';

  if (cons.effect.type === 'HEAL_HP') {
    if (state.player.hp >= stats.maxHp) {
      return { ok: false, reason: '当前生命值已满，无需使用。', state, events: [] };
    }
    const before = state.player.hp;
    nextHp = Math.min(stats.maxHp, state.player.hp + cons.effect.amount);
    effectText = `恢复 ${nextHp - before} 点生命（${nextHp}/${stats.maxHp}）`;
  } else {
    if (state.player.ether >= stats.maxEther) {
      return { ok: false, reason: '当前星素已满，无需使用。', state, events: [] };
    }
    const before = state.player.ether;
    nextEther = Math.min(stats.maxEther, state.player.ether + cons.effect.amount);
    effectText = `恢复 ${nextEther - before} 点星素（${nextEther}/${stats.maxEther}）`;
  }

  const nextConsumables = adjustRecordCount(state.player.inventory.consumables, consumableId, -1);
  const event: FactEvent = {
    turn: 0,
    type: 'EXPLORATION_CONSUMABLE_USED',
    actor: 'PLAYER',
    message: `使用了「${cons.name}」，${effectText}。`,
    payload: {
      consumableId,
      hpAfter: nextHp,
      etherAfter: nextEther,
    },
  };

  const nextState = appendFactLogs(
    {
      ...state,
      player: {
        ...state.player,
        hp: nextHp,
        ether: nextEther,
        inventory: {
          ...state.player.inventory,
          consumables: nextConsumables,
        },
      },
    },
    [event],
  );

  return {
    ok: true,
    state: nextState,
    events: [event],
  };
}

export function getTavernRestCost(state: GameState): number {
  const discountRatio = getRescueDiscountRatio(state);
  return Math.max(
    1,
    Math.floor(MARKET_RULES_DATA.tavernRestCopperCost * (1 - discountRatio)),
  );
}

/**
 * 在灰棘堡「断剑与麦酒」酒馆花费铜币休整：回满 HP 与星素，并推进至次日清晨 08:00，同时刷新商行每日限购库存。
 */
export function restAtTavern(state: GameState): EngineActionOutcome {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法休整。', state, events: [] };
  }

  const currentNode = getNodeById(state.world.currentNodeId);
  if (!currentNode.facilities.includes('tavern')) {
    return { ok: false, reason: '只有在灰棘堡「断剑与麦酒」酒馆才能休整过夜。', state, events: [] };
  }

  const cost = getTavernRestCost(state);
  if (state.player.copper < cost) {
    return {
      ok: false,
      reason: `休整需要 ${cost} 铜币，当前仅持有 ${state.player.copper} 铜币。`,
      state,
      events: [],
    };
  }

  const stats = computePlayerStats(
    state.player.classId,
    state.player.level,
    getEquippedInstanceList(state.player),
  );
  const nextDay = state.world.day + 1;

  const restEvent: FactEvent = {
    turn: 0,
    type: 'TAVERN_RESTED',
    actor: 'PLAYER',
    message: `在「断剑与麦酒」酒馆支付 ${cost} 铜币安稳休整一夜，生命（${stats.maxHp}）、星素（${stats.maxEther}）与精力（${MAX_DAILY_STAMINA}/${MAX_DAILY_STAMINA}）全部回满，准备迎接第 ${nextDay} 日清晨。`,
    payload: {
      cost,
      dayAfter: nextDay,
      hourAfter: STARTING_HOUR,
      restoredHp: stats.maxHp,
      restoredEther: stats.maxEther,
    },
  };

  const stateAfterRest = appendFactLogs(
    {
      ...state,
      player: {
        ...state.player,
        copper: state.player.copper - cost,
        hp: stats.maxHp,
        ether: stats.maxEther,
        stamina: MAX_DAILY_STAMINA,
        maxStamina: MAX_DAILY_STAMINA,
      },
    },
    [restEvent],
  );

  const miraBond = addNpcAffinity(stateAfterRest, 'npc_mira', 3);

  // 通过唯一跨日总入口 worldTick 推进至次日清晨 08:00（生态 -> 道路 -> 物价库存 -> 委托与简报）
  const ticked = advanceWorldDay(miraBond.state, { targetHour: STARTING_HOUR });

  return {
    ok: true,
    state: ticked.state,
    events: [restEvent, ...miraBond.events, ...ticked.events],
  };
}

/**
 * 在灰棘堡「断剑与麦酒」酒馆吧台打听北境传闻（纯函数本地模板渲染，确定性 RNG 抽取不重复单调）。
 */
export function listenTavernGossip(state: GameState): EngineActionOutcome<TavernGossipResultMeta> {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法在酒馆打听传闻。', state, events: [] };
  }

  const currentNode = getNodeById(state.world.currentNodeId);
  if (!currentNode.facilities.includes('tavern')) {
    return { ok: false, reason: '只有在灰棘堡「断剑与麦酒」酒馆才能打听吧台传闻。', state, events: [] };
  }

  const materialQuotes = getMaterialMarketQuotes(state);
  const hotQuote =
    [...materialQuotes].sort((a, b) => b.changeFromBasePct - a.changeFromBasePct)[0] ??
    materialQuotes[0];

  const disruptedConn = getAdjacentConnections(state.world.currentNodeId).find(({ edge }) => {
    const status = state.world.edgeStatuses[edge.id] ?? edge.defaultStatus;
    return status === 'BLOCKED' || status === 'HAZARD';
  });
  const regionName = disruptedConn
    ? getRegionById(disruptedConn.edge.regionId).name
    : (hotQuote?.originRegionName ?? '青苔林道');
  const hotMaterialName = hotQuote?.name ?? '精炼铁锭';
  const hotMaterialPrice = hotQuote?.buyPrice ?? 75;

  const gossipSpec = selectTavernGossipSpec(state);
  const rendered = renderTemplateFromState(
    state,
    gossipSpec.category,
    {
      regionName,
      hotMaterialName,
      hotMaterialPrice,
      playerName: state.player.name,
      bountifulDaysLeft: gossipSpec.bountifulDaysLeft,
    },
    { filter: gossipSpec.filter },
  );

  const gossipEvent: FactEvent = {
    turn: 0,
    type: 'TAVERN_GOSSIP_HEARD',
    actor: 'SYSTEM',
    message: `🍺 ${rendered.text}`,
    payload: {
      templateIndex: rendered.templateIndex,
      regionName,
      hotMaterialName,
      hotMaterialPrice,
    },
  };

  let nextState = appendFactLogs(
    {
      ...state,
      rng: rendered.rng,
      narrative: {
        ...rendered.narrative,
        latestTavernGossip: rendered.text,
      },
    },
    [gossipEvent],
  );
  const miraBond = addNpcAffinity(nextState, 'npc_mira', 4);
  nextState = miraBond.state;

  return {
    ok: true,
    state: nextState,
    events: [gossipEvent, ...miraBond.events],
    meta: {
      text: rendered.text,
      templateIndex: rendered.templateIndex,
      regionName,
      hotMaterialName,
      hotMaterialPrice,
    },
  };
}

/**
 * E4：在酒馆雇佣 3 日同行的北境佣兵伙伴（加里克 / 伊拉拉 / 凯尔）。
 */
export function hireTavernCompanion(
  state: GameState,
  companionId: string,
): EngineActionOutcome {
  if (state.activeCombat) {
    return { ok: false, reason: '战斗中无法招募同行佣兵。', state, events: [] };
  }
  const currentNode = getNodeById(state.world.currentNodeId);
  if (!currentNode.facilities.includes('tavern')) {
    return { ok: false, reason: '只有在灰棘堡「断剑与麦酒」酒馆才能招募同行佣兵。', state, events: [] };
  }
  const comp = getCompanionById(companionId);
  if (state.player.copper < comp.hireCost) {
    return {
      ok: false,
      reason: `雇佣「${comp.name}」需要 ${comp.hireCost} 铜币，当前仅持有 ${state.player.copper} 铜币。`,
      state,
      events: [],
    };
  }

  const hireEvent: FactEvent = {
    turn: 0,
    type: 'COMPANION_HIRED',
    actor: 'PLAYER',
    message: `🤝 支付 ${comp.hireCost} 铜币签下契约，「${comp.name}」加入探索小队，将随行协同作战 ${comp.durationDays} 日！`,
    payload: { companionId: comp.id, hireCost: comp.hireCost, durationDays: comp.durationDays },
  };

  const miraBond = addNpcAffinity(
    appendFactLogs(
      {
        ...state,
        player: {
          ...state.player,
          copper: state.player.copper - comp.hireCost,
        },
        activeCompanion: {
          companionId: comp.id,
          remainingDays: comp.durationDays,
          hiredOnDay: state.world.day,
        },
      },
      [hireEvent],
    ),
    'npc_mira',
    5,
  );

  return {
    ok: true,
    state: miraBond.state,
    events: [hireEvent, ...miraBond.events],
  };
}

/**
 * E4：结算挂起的荒野奇遇抉择（奖励铜币、回复、材料、声望/好感或触发遇敌）。
 */
export function resolveWildEventChoice(
  state: GameState,
  choiceId: string,
): EngineActionOutcome {
  if (!state.pendingWildEvent) {
    return { ok: false, reason: '当前没有等待抉择的荒野奇遇。', state, events: [] };
  }
  if (state.activeCombat) {
    return { ok: false, reason: '请先完成当前战斗。', state, events: [] };
  }

  const wildEvent = getWildEventById(state.pendingWildEvent.eventId);
  const choice = wildEvent.choices.find((c) => c.id === choiceId);
  if (!choice) {
    return { ok: false, reason: `奇遇「${wildEvent.title}」不存在选项「${choiceId}」。`, state, events: [] };
  }

  if (choice.copperDelta < 0 && state.player.copper < Math.abs(choice.copperDelta)) {
    return {
      ok: false,
      reason: `铜币不足：需要 ${Math.abs(choice.copperDelta)} 铜，当前仅持有 ${state.player.copper} 铜。`,
      state,
      events: [],
    };
  }

  const stats = computePlayerStats(
    state.player.classId,
    state.player.level,
    getEquippedInstanceList(state.player),
  );

  let nextMaterials = state.player.inventory.materials;
  if (choice.grantMaterialId && choice.grantMaterialQty > 0) {
    nextMaterials = adjustRecordCount(nextMaterials, choice.grantMaterialId, choice.grantMaterialQty);
  }

  const nextHp = Math.max(1, Math.min(stats.maxHp, state.player.hp + choice.hpDelta));
  const nextEther = Math.max(0, Math.min(stats.maxEther, state.player.ether + choice.etherDelta));
  const nextCopper = Math.max(0, state.player.copper + choice.copperDelta);

  let nextPlayer = {
    ...state.player,
    hp: nextHp,
    ether: nextEther,
    copper: nextCopper,
    inventory: {
      ...state.player.inventory,
      materials: nextMaterials,
    },
  };
  let nextRng = state.rng;
  let nextDailyWildChestCount = state.world.dailyWildChestClaimedCount ?? 0;
  const chestEvents: FactEvent[] = [];
  if (choice.grantEquipmentChest) {
    if (nextDailyWildChestCount < MAX_DAILY_WILD_CHESTS) {
      const seq = allocateNextEquipmentSeq(nextPlayer);
      const [chestItem, rngAfterChest] = rollChestEquipment(
        {
          regionId: choice.grantEquipmentChest.regionId,
          minRarity: choice.grantEquipmentChest.minRarity,
          maxRarity: choice.grantEquipmentChest.maxRarity,
          playerClassId: nextPlayer.classId,
          instanceId: makeEquipmentInstanceId(seq),
        },
        nextRng,
      );
      nextRng = rngAfterChest;
      nextPlayer = addEquipmentInstancesToPlayer(nextPlayer, [chestItem], seq + 1);
      nextDailyWildChestCount += 1;
      const chestLabel = formatInstanceDisplayName(chestItem);
      chestEvents.push({
        turn: 0,
        type: 'EQUIPMENT_DROPPED',
        actor: 'SYSTEM',
        message: `🎁 在奇遇宝箱中发掘出装备「${chestLabel}」！（已收入行囊；今日奇遇宝箱 ${nextDailyWildChestCount}/${MAX_DAILY_WILD_CHESTS}）`,
        payload: {
          fromWildEventId: wildEvent.id,
          choiceId: choice.id,
          instanceId: chestItem.instanceId,
          templateId: chestItem.templateId,
          rarity: chestItem.rarity,
        },
      });
    } else {
      const fallbackDust = 4;
      const fallbackCopper = 15;
      nextPlayer = {
        ...nextPlayer,
        forgeDust: nextPlayer.forgeDust + fallbackDust,
        copper: nextPlayer.copper + fallbackCopper,
      };
      chestEvents.push({
        turn: 0,
        type: 'WILD_EVENT_RESOLVED',
        actor: 'SYSTEM',
        message: `🧳 今日奇遇装备宝箱已达上限（${nextDailyWildChestCount}/${MAX_DAILY_WILD_CHESTS}），未再析出成装，箱底残余化作 ${fallbackDust} 枚锻尘与 ${fallbackCopper} 铜币。`,
        payload: {
          fromWildEventId: wildEvent.id,
          choiceId: choice.id,
          chestLimitReached: true,
          dailyWildChestClaimedCount: nextDailyWildChestCount,
          maxDailyWildChests: MAX_DAILY_WILD_CHESTS,
          fallbackForgeDust: fallbackDust,
          fallbackCopper,
        },
      });
    }
  }

  const resolvedEvent: FactEvent = {
    turn: 0,
    type: 'WILD_EVENT_RESOLVED',
    actor: 'PLAYER',
    message: `🧭 【${wildEvent.title}】选择「${choice.label}」：${choice.outcomeText}`,
    payload: {
      eventId: wildEvent.id,
      choiceId: choice.id,
      copperDelta: choice.copperDelta,
      hpDelta: choice.hpDelta,
      etherDelta: choice.etherDelta,
    },
  };

  let nextState: GameState = appendFactLogs(
    {
      ...state,
      rng: nextRng,
      pendingWildEvent: null,
      player: nextPlayer,
      world: {
        ...state.world,
        dailyWildChestClaimedCount: nextDailyWildChestCount,
      },
    },
    [resolvedEvent, ...chestEvents],
  );
  const collectedEvents: FactEvent[] = [resolvedEvent, ...chestEvents];

  if (choice.factionId && choice.reputationDelta !== 0) {
    const repRes = addFactionReputation(nextState, choice.factionId, choice.reputationDelta);
    nextState = repRes.state;
    collectedEvents.push(...repRes.events);
  }
  if (choice.npcId && choice.affinityDelta !== 0) {
    const bondRes = addNpcAffinity(nextState, choice.npcId, choice.affinityDelta);
    nextState = bondRes.state;
    collectedEvents.push(...bondRes.events);
  }

  if (choice.triggerCombatMonsterId) {
    const mon = getMonsterById(choice.triggerCombatMonsterId);
    const combatState = buildWildernessCombatState(nextState, {
      monsterId: mon.id,
    });
    const encounterFact: FactEvent = {
      turn: 0,
      type: 'ENCOUNTER_TRIGGERED',
      actor: 'SYSTEM',
      message: `⚔️ 奇遇触发遇敌：迎面遭遇「${mon.name}」！`,
      payload: { monsterId: mon.id, fromWildEventId: wildEvent.id },
    };
    nextState = appendFactLogs(
      {
        ...nextState,
        codex: recordMonsterEncounter(nextState.codex, mon.id),
        activeCombat: combatState,
        lastCombatLoot: null,
      },
      [encounterFact],
    );
    collectedEvents.push(encounterFact);
  }

  const questSynced = syncQuestReadiness(nextState);
  nextState = questSynced.state;
  collectedEvents.push(...questSynced.events);

  return {
    ok: true,
    state: nextState,
    events: collectedEvents,
  };
}
```

### [34] `src/engine/progression/index.ts`

- **作用**：经验成长公式（含跨级经验衰减）与升级处理总入口。
- **规模**：121 行 / 3824 字节

```ts
export * from './factions.ts';
export * from './promotion.ts';

import {
  computePlayerStats,
  getClassById,
  getClassGrowthTable,
} from '../data.ts';
import { getEquippedInstanceList } from '../equipment/instances.ts';
import type { FactEvent, MonsterData, PlayerState } from '../types.ts';

export interface LevelUpResult {
  readonly player: PlayerState;
  readonly previousLevel: number;
  readonly newLevel: number;
  readonly leveledUp: boolean;
  readonly events: readonly FactEvent[];
}

/**
 * 计算考虑跨级经验衰减后的单只魔物经验产出（纯确定性函数）：
 * - 玩家等级 <= 魔物推荐等级 + 1：100%
 * - 高出 2 级：70%
 * - 高出 3 级：40%
 * - 高出 >= 4 级：15%（保底 1 EXP）
 */
export function computeAdjustedMonsterExp(playerLevel: number, monster: MonsterData): number {
  const baseExp = Math.max(1, Math.floor(monster.expReward));
  const recLevel = monster.recommendedLevel ?? 1;
  const diff = Math.floor(playerLevel) - recLevel;
  if (diff <= 1) return baseExp;
  if (diff === 2) return Math.max(1, Math.round(baseExp * 0.7));
  if (diff === 3) return Math.max(1, Math.round(baseExp * 0.4));
  return Math.max(1, Math.round(baseExp * 0.15));
}

/**
 * 纯函数经验结算与 Lv.1 ~ Lv.10 升级成长计算（基于 data/entities/classes.json）。
 * 升级时提升属性上限，并回复「新增上限差额 + 35% 新上限」的生命与星素（避免野外无脑永动机全满）。
 */
export function applyExpAndLevelUp(player: PlayerState, expGain: number): LevelUpResult {
  const safeGain = Math.max(0, Math.floor(expGain));
  if (safeGain === 0) {
    return {
      player,
      previousLevel: player.level,
      newLevel: player.level,
      leveledUp: false,
      events: [],
    };
  }

  const growthTable = getClassGrowthTable(player.classId);
  const newExp = player.exp + safeGain;
  let newLevel = player.level;

  for (const entry of growthTable) {
    if (entry.level > newLevel && newExp >= entry.expRequired) {
      newLevel = entry.level;
    }
  }

  if (newLevel === player.level) {
    return {
      player: {
        ...player,
        exp: newExp,
      },
      previousLevel: player.level,
      newLevel: player.level,
      leveledUp: false,
      events: [],
    };
  }

  const cls = getClassById(player.classId);
  const equippedInstances = getEquippedInstanceList(player);
  const prevStats = computePlayerStats(player.classId, player.level, equippedInstances);
  const newStats = computePlayerStats(player.classId, newLevel, equippedInstances);

  const hpGain = Math.max(0, newStats.maxHp - prevStats.maxHp) + Math.round(newStats.maxHp * 0.35);
  const etherGain =
    Math.max(0, newStats.maxEther - prevStats.maxEther) + Math.round(newStats.maxEther * 0.35);
  const nextHp = Math.min(newStats.maxHp, player.hp + hpGain);
  const nextEther = Math.min(newStats.maxEther, player.ether + etherGain);

  const levelUpEvent: FactEvent = {
    turn: 0,
    type: 'PLAYER_LEVELED_UP',
    actor: 'PLAYER',
    message: `升级！${player.name}（${cls.name}）提升至 Lv.${newLevel}（生命 ${newStats.maxHp} / 星素 ${newStats.maxEther} / ATK ${newStats.atk} / MATK ${newStats.matk} / DEF ${newStats.def} / SPD ${newStats.spd}），生命与星素得到提振。`,
    payload: {
      previousLevel: player.level,
      newLevel,
      exp: newExp,
      stats: {
        maxHp: newStats.maxHp,
        maxEther: newStats.maxEther,
        atk: newStats.atk,
        matk: newStats.matk,
        def: newStats.def,
        spd: newStats.spd,
      },
    },
  };

  return {
    player: {
      ...player,
      level: newLevel,
      exp: newExp,
      hp: nextHp,
      ether: nextEther,
    },
    previousLevel: player.level,
    newLevel,
    leveledUp: true,
    events: [levelUpEvent],
  };
}
```

### [35] `src/engine/progression/factions.ts`

- **作用**：6 大北境势力声望计算、阶位晋升（INITIATE/BRONZE/SILVER）与特权视图。
- **规模**：315 行 / 11166 字节

```ts
import { FACTIONS_DATA, getFactionById, getFactionRank } from '../data.ts';
import { appendFactLogs } from '../logs.ts';
import type { FactEvent, FactionData, FactionRankEntry, FactionRankId, GameState } from '../types.ts';

export const FACTION_RANK_ORDER: Readonly<Record<FactionRankId, number>> = {
  INITIATE: 0,
  BRONZE: 1,
  SILVER: 2,
};

export interface FactionPerkView {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly requiredRank: FactionRankId;
  readonly requiredRankLabel: string;
  readonly unlocked: boolean;
}

export interface FactionStandingView {
  readonly factionId: string;
  readonly name: string;
  readonly englishName: string;
  readonly tone: string;
  readonly description: string;
  readonly points: number;
  readonly currentRank: FactionRankEntry;
  readonly nextRank: FactionRankEntry | null;
  readonly pointsToNextRank: number;
  readonly progressPct: number;
  readonly isMaxRank: boolean;
  readonly perks: readonly FactionPerkView[];
}

export interface ReputationUpdateResult {
  readonly state: GameState;
  readonly previousPoints: number;
  readonly newPoints: number;
  readonly previousRank: FactionRankEntry;
  readonly newRank: FactionRankEntry;
  readonly rankedUp: boolean;
  readonly events: readonly FactEvent[];
}

export function compareFactionRanks(a: FactionRankId, b: FactionRankId): number {
  return FACTION_RANK_ORDER[a] - FACTION_RANK_ORDER[b];
}

export function meetsFactionRank(
  factionId: string,
  points: number,
  minRank: FactionRankId,
): boolean {
  const current = getFactionRank(factionId, points);
  return compareFactionRanks(current.rank, minRank) >= 0;
}

export function getFactionRankLabel(factionId: string, rankId: FactionRankId): string {
  const faction = getFactionById(factionId);
  const entry = faction.ranks.find((r) => r.rank === rankId);
  return entry ? entry.label : rankId;
}

function buildFactionPerks(
  faction: FactionData,
  currentRank: FactionRankEntry,
): readonly FactionPerkView[] {
  const bronzeLabel = faction.ranks.find((r) => r.rank === 'BRONZE')?.label ?? '青铜';
  const silverLabel = faction.ranks.find((r) => r.rank === 'SILVER')?.label ?? '白银';
  const hasBronze = compareFactionRanks(currentRank.rank, 'BRONZE') >= 0;
  const hasSilver = compareFactionRanks(currentRank.rank, 'SILVER') >= 0;

  switch (faction.id) {
    case 'faction_astral_ring': {
      const extraLootPct = Math.round((faction.perks['silverExtraLootRollChance'] ?? 0.1) * 100);
      return [
        {
          id: 'astral_bronze_promotion',
          label: '称号「边疆巡查员」与二转考核资格',
          description: '开放星环公会二转考核登记（满足等级、领主讨伐与锻炉残片条件后可晋升）。',
          requiredRank: 'BRONZE',
          requiredRankLabel: bronzeLabel,
          unlocked: hasBronze,
        },
        {
          id: 'astral_silver_extra_loot',
          label: `称号「银翼讨伐官」· 战斗额外掉落 +${extraLootPct}%`,
          description: `战斗胜利结算战利品时，额外获得 ${extraLootPct}% 概率追加一次 Slot B 掉落判定。`,
          requiredRank: 'SILVER',
          requiredRankLabel: silverLabel,
          unlocked: hasSilver,
        },
      ];
    }
    case 'faction_anvil_hearth': {
      const fineBonusPct = Math.round((faction.perks['fineAffixBonusChance'] ?? 0.12) * 100);
      return [
        {
          id: 'anvil_bronze_friend',
          label: '炉火协力者认证',
          description: '获得霍尔格铁匠铺的认可，优先承接矿谷古代遗珍回收委托。',
          requiredRank: 'BRONZE',
          requiredRankLabel: bronzeLabel,
          unlocked: hasBronze,
        },
        {
          id: 'anvil_silver_masterwork',
          label: `称号「大炉匠之友」· 锻造精良词条 +${fineBonusPct}%`,
          description: '铁砧行会最高礼遇，后续高阶重铸与双槽附魔的前置认证。',
          requiredRank: 'SILVER',
          requiredRankLabel: silverLabel,
          unlocked: hasSilver,
        },
      ];
    }
    case 'faction_golden_scales': {
      const buyPct = Math.round((faction.perks['buyDiscountRatio'] ?? 0.1) * 100);
      const sellPct = Math.round((faction.perks['sellBonusRatio'] ?? 0.1) * 100);
      return [
        {
          id: 'scales_bronze_partner',
          label: '契约行商名录',
          description: '成为灰棘堡金色天平商行登记客商，掌握每日行市看板风向。',
          requiredRank: 'BRONZE',
          requiredRankLabel: bronzeLabel,
          unlocked: hasBronze,
        },
        {
          id: 'scales_silver_envoy',
          label: `称号「天平特使」· 买入 -${buyPct}% / 卖出 +${sellPct}%`,
          description: `购买商行材料、药剂与精选装备享 ${100 - buyPct}% 折扣价；出售材料与补给享 +${sellPct}% 收购溢价（盲盒、装备回收与防套利底线品除外）。`,
          requiredRank: 'SILVER',
          requiredRankLabel: silverLabel,
          unlocked: hasSilver,
        },
      ];
    }
    case 'faction_emerald_vigil': {
      const codexMult = faction.perks['codexProgressMultiplier'] ?? 2;
      return [
        {
          id: 'emerald_bronze_recorder',
          label: '修会记录者',
          description: '获准查阅北境地脉与魔物生态位分类档案。',
          requiredRank: 'BRONZE',
          requiredRankLabel: bronzeLabel,
          unlocked: hasBronze,
        },
        {
          id: 'emerald_silver_observer',
          label: `称号「生态观测者」· 图鉴解剖进度 ×${codexMult}`,
          description: '战斗击杀魔物时生态图鉴解剖记录速度翻倍。',
          requiredRank: 'SILVER',
          requiredRankLabel: silverLabel,
          unlocked: hasSilver,
        },
      ];
    }
    case 'faction_astral_dawn': {
      const discountPct = Math.round((faction.perks['rescueAndRestDiscountRatio'] ?? 0.2) * 100);
      return [
        {
          id: 'dawn_bronze_vigil',
          label: '圣堂守夜契约',
          description: '获准进入东侧星光礼拜堂祈祷，并查阅星环古教历法与地脉封印记录。',
          requiredRank: 'BRONZE',
          requiredRankLabel: bronzeLabel,
          unlocked: hasBronze,
        },
        {
          id: 'dawn_silver_warden',
          label: `称号「晨星守夜人」· 整休与战败救援费 -${discountPct}%`,
          description: '圣堂祈福使酒馆壁炉整休费用与星环战败救援损耗均降低 20%。',
          requiredRank: 'SILVER',
          requiredRankLabel: silverLabel,
          unlocked: hasSilver,
        },
      ];
    }
    case 'faction_verdant_root': {
      const gatherPct = Math.round((faction.perks['gatherYieldBonusRatio'] ?? 0.15) * 100);
      return [
        {
          id: 'root_bronze_listener',
          label: '星苔潮汐秘语',
          description: '承接林道祭司奥尔德的生态祷祝，获知荒野采集脉动的微光指引。',
          requiredRank: 'BRONZE',
          requiredRankLabel: bronzeLabel,
          unlocked: hasBronze,
        },
        {
          id: 'root_silver_symbiote',
          label: `称号「苍根行者」· 荒野采集收益 +${gatherPct}%`,
          description: '荒野采集成功概率与额外收获率提升 15%，与丰饶期可叠加生效。',
          requiredRank: 'SILVER',
          requiredRankLabel: silverLabel,
          unlocked: hasSilver,
        },
      ];
    }
    default:
      return [];
  }
}

export function buildFactionStandingView(
  state: Pick<GameState, 'reputation'>,
  factionId: string,
): FactionStandingView {
  const faction = getFactionById(factionId);
  const points = Math.max(0, Math.floor(state.reputation[factionId] ?? 0));
  const currentRank = getFactionRank(factionId, points);
  const currentIdx = faction.ranks.findIndex((r) => r.rank === currentRank.rank);
  const nextRank =
    currentIdx >= 0 && currentIdx + 1 < faction.ranks.length
      ? faction.ranks[currentIdx + 1]
      : null;

  let progressPct = 100;
  let pointsToNextRank = 0;
  if (nextRank) {
    const span = Math.max(1, nextRank.minPoints - currentRank.minPoints);
    const gainedInTier = Math.max(0, points - currentRank.minPoints);
    progressPct = Math.min(100, Math.round((gainedInTier / span) * 100));
    pointsToNextRank = Math.max(0, nextRank.minPoints - points);
  }

  return {
    factionId: faction.id,
    name: faction.name,
    englishName: faction.englishName,
    tone: faction.tone,
    description: faction.description,
    points,
    currentRank,
    nextRank,
    pointsToNextRank,
    progressPct,
    isMaxRank: nextRank === null,
    perks: buildFactionPerks(faction, currentRank),
  };
}

export function buildAllFactionStandings(
  state: Pick<GameState, 'reputation'>,
): readonly FactionStandingView[] {
  return FACTIONS_DATA.map((faction) => buildFactionStandingView(state, faction.id));
}

/**
 * 纯函数：为指定势力增加声望，自动判定阶位晋升并发出 FACTION_RANK_UP 事实事件。
 */
export function addFactionReputation(
  state: GameState,
  factionId: string,
  delta: number,
  options?: { readonly appendToLogs?: boolean },
): ReputationUpdateResult {
  const faction = getFactionById(factionId);
  const safeDelta = Math.max(0, Math.floor(delta));
  const previousPoints = Math.max(0, Math.floor(state.reputation[factionId] ?? 0));
  const newPoints = previousPoints + safeDelta;
  const previousRank = getFactionRank(factionId, previousPoints);
  const newRank = getFactionRank(factionId, newPoints);
  const rankedUp = compareFactionRanks(newRank.rank, previousRank.rank) > 0;

  let nextState: GameState = {
    ...state,
    reputation: {
      ...state.reputation,
      [factionId]: newPoints,
    },
  };

  const events: FactEvent[] = [];
  if (rankedUp) {
    const titleSuffix = newRank.title ? `，获颁称号「${newRank.title}」` : '';
    const standing = buildFactionStandingView(nextState, factionId);
    const newlyUnlocked = standing.perks
      .filter((p) => p.requiredRank === newRank.rank && p.unlocked)
      .map((p) => p.label);
    const perkSuffix = newlyUnlocked.length > 0 ? `（已解锁权益：${newlyUnlocked.join('；')}）` : '';

    const rankEvent: FactEvent = {
      turn: 0,
      type: 'FACTION_RANK_UP',
      actor: 'PLAYER',
      message: `🏅 声望晋升！「${faction.name}」阶位由「${previousRank.label}」提升至「${newRank.label}」${titleSuffix}${perkSuffix}！`,
      payload: {
        factionId: faction.id,
        factionName: faction.name,
        previousRank: previousRank.rank,
        newRank: newRank.rank,
        newRankLabel: newRank.label,
        title: newRank.title,
        points: newPoints,
      },
    };
    events.push(rankEvent);
    if (options?.appendToLogs !== false) {
      nextState = appendFactLogs(nextState, [rankEvent]);
    }
  }

  return {
    state: nextState,
    previousPoints,
    newPoints,
    previousRank,
    newRank,
    rankedUp,
    events,
  };
}
```

### [36] `src/engine/progression/promotion.ts`

- **作用**：二转职业资格评估与转职执行引擎（校验等级/声望/讨伐/锻炉残片，继承或替换职业技能与加成）。
- **规模**：306 行 / 9335 字节

```ts
import {
  CLASSES_DATA,
  computePlayerStats,
  getClassById,
  getFactionById,
  getFactionRank,
  getMaterialById,
  getMonsterById,
  getSkillById,
} from '../data.ts';
import { getEquippedInstanceList } from '../equipment/instances.ts';
import { adjustRecordCount, appendFactLogs } from '../logs.ts';
import { renderTemplateFromState } from '../narrative/index.ts';
import { syncQuestReadiness } from '../quest/engine.ts';
import type {
  CharacterClassData,
  EngineActionOutcome,
  FactEvent,
  GameState,
} from '../types.ts';
import { getFactionRankLabel, meetsFactionRank } from './factions.ts';

export interface PromotionCheckItem {
  readonly key: string;
  readonly label: string;
  readonly currentLabel: string;
  readonly requiredLabel: string;
  readonly satisfied: boolean;
}

export interface PromotionEvaluation {
  readonly ok: boolean;
  readonly alreadyPromoted: boolean;
  readonly targetClass: CharacterClassData;
  readonly checks: readonly PromotionCheckItem[];
  readonly reason?: string;
}

export interface PromotionResultMeta {
  readonly previousClassId: string;
  readonly previousClassName: string;
  readonly newClassId: string;
  readonly newClassName: string;
  readonly unlockedSkillIds: readonly string[];
  readonly unlockedPassiveNames: readonly string[];
  readonly narrativeText: string;
}

export function getAllTierTwoClasses(): readonly CharacterClassData[] {
  return CLASSES_DATA.filter((cls) => cls.tier === 2);
}

export function getAvailablePromotionsForClass(classId: string): readonly CharacterClassData[] {
  return CLASSES_DATA.filter((cls) => cls.tier === 2 && cls.parentClassId === classId);
}

/**
 * 纯函数校验角色是否满足指定二转职业（如「重装破阵骑士」）的全部考核条件。
 */
export function evaluatePromotionEligibility(
  state: GameState,
  targetClassId: string,
): PromotionEvaluation {
  const targetClass = getClassById(targetClassId);
  if (targetClass.tier !== 2 || !targetClass.promotionRequirements || !targetClass.parentClassId) {
    return {
      ok: false,
      alreadyPromoted: false,
      targetClass,
      checks: [],
      reason: `「${targetClass.name}」不是可考核的二转进阶职业。`,
    };
  }

  const alreadyPromoted = state.player.classId === targetClass.id;
  const req = targetClass.promotionRequirements;
  const parentClass = getClassById(targetClass.parentClassId);
  const currentClass = getClassById(state.player.classId);
  const faction = getFactionById(req.factionId);
  const factionPoints = state.reputation[req.factionId] ?? 0;
  const currentRank = getFactionRank(req.factionId, factionPoints);
  const requiredRankLabel = getFactionRankLabel(req.factionId, req.minReputationRank);

  const checks: PromotionCheckItem[] = [];

  // 1. 职业前置
  const classMatches = state.player.classId === targetClass.parentClassId;
  checks.push({
    key: 'parent_class',
    label: `前置职业：${parentClass.name}`,
    currentLabel: currentClass.name,
    requiredLabel: parentClass.name,
    satisfied: classMatches || alreadyPromoted,
  });

  // 2. 等级门槛
  const levelOk = state.player.level >= req.minLevel;
  checks.push({
    key: 'level',
    label: `角色等级 Lv.${req.minLevel}+`,
    currentLabel: `Lv.${state.player.level}`,
    requiredLabel: `Lv.${req.minLevel}`,
    satisfied: levelOk,
  });

  // 3. 势力声望阶位
  const rankOk = meetsFactionRank(req.factionId, factionPoints, req.minReputationRank);
  checks.push({
    key: 'reputation',
    label: `${faction.name}声望达「${requiredRankLabel}」`,
    currentLabel: `${currentRank.label}（${factionPoints}）`,
    requiredLabel: `${requiredRankLabel}`,
    satisfied: rankOk,
  });

  // 4. 领主/指定魔物讨伐实绩
  for (const killReq of req.requiredKills) {
    const mon = getMonsterById(killReq.monsterId);
    const actualKills = Math.max(0, Math.floor(state.codex[killReq.monsterId]?.kills ?? 0));
    checks.push({
      key: `kill_${killReq.monsterId}`,
      label: `击败「${mon.name}」≥ ${killReq.count} 次`,
      currentLabel: `${actualKills} 次`,
      requiredLabel: `${killReq.count} 次`,
      satisfied: actualKills >= killReq.count,
    });
  }

  // 5. 考核信物（转职时提交扣除）
  for (const matReq of req.requiredMaterials) {
    const mat = getMaterialById(matReq.materialId);
    const owned = Math.max(0, Math.floor(state.player.inventory.materials[matReq.materialId] ?? 0));
    checks.push({
      key: `mat_${matReq.materialId}`,
      label: `提交「${mat.name}」×${matReq.qty}`,
      currentLabel: `持有 ${owned}`,
      requiredLabel: `需要 ${matReq.qty}`,
      satisfied: alreadyPromoted || owned >= matReq.qty,
    });
  }

  if (alreadyPromoted) {
    return {
      ok: false,
      alreadyPromoted: true,
      targetClass,
      checks,
      reason: `你已经完成转职，当前职业正是「${targetClass.name}」。`,
    };
  }

  if (state.activeCombat) {
    return {
      ok: false,
      alreadyPromoted: false,
      targetClass,
      checks,
      reason: '战斗进行中，无法办理二转考核。',
    };
  }

  if (!classMatches) {
    return {
      ok: false,
      alreadyPromoted: false,
      targetClass,
      checks,
      reason: `「${targetClass.name}」仅面向「${parentClass.name}」开放二转考核（当前职业：${currentClass.name}）。`,
    };
  }

  const missing = checks.filter((c) => !c.satisfied);
  if (missing.length > 0) {
    return {
      ok: false,
      alreadyPromoted: false,
      targetClass,
      checks,
      reason: `尚未满足全部考核条件：${missing.map((m) => m.label).join('、')}。`,
    };
  }

  return {
    ok: true,
    alreadyPromoted: false,
    targetClass,
    checks,
  };
}

/**
 * 执行星环公会二转考核晋升（纯函数）：
 * - 严格校验全部门槛
 * - 扣除所需考核信物（如「古代锻炉残片」×1）
 * - 切换职业并应用 promotionBonus 属性跃迁、恢复满状态
 * - 通过本地模板渲染器生成晋升手账叙事并写入日志
 */
export function promotePlayerClass(
  state: GameState,
  targetClassId: string,
): EngineActionOutcome<PromotionResultMeta> {
  const evaluation = evaluatePromotionEligibility(state, targetClassId);
  if (!evaluation.ok) {
    return {
      ok: false,
      reason: evaluation.reason ?? '不满足二转考核条件。',
      state,
      events: [],
    };
  }

  const targetClass = evaluation.targetClass;
  const req = targetClass.promotionRequirements!;
  const previousClass = getClassById(state.player.classId);

  let nextMaterials = state.player.inventory.materials;
  for (const matReq of req.requiredMaterials) {
    nextMaterials = adjustRecordCount(nextMaterials, matReq.materialId, -matReq.qty);
  }

  const equippedInstances = getEquippedInstanceList(state.player);
  const newStats = computePlayerStats(targetClass.id, state.player.level, equippedInstances);

  const unlockedSkillIds = targetClass.skillIds.filter(
    (skillId) => !previousClass.skillIds.includes(skillId),
  );
  const signatureSkillName = unlockedSkillIds[0]
    ? getSkillById(unlockedSkillIds[0]).name
    : '专属战技';
  const unlockedPassiveNames = targetClass.passives.map((p) => p.name);
  const passiveName = unlockedPassiveNames[0] ?? '进阶特性';
  const requiredMaterialName = req.requiredMaterials[0]
    ? getMaterialById(req.requiredMaterials[0].materialId).name
    : '考核信物';

  const rendered = renderTemplateFromState(state, 'class_promotion', {
    playerName: state.player.name,
    previousClassName: previousClass.name,
    newClassName: targetClass.name,
    requiredMaterialName,
    passiveName,
    signatureSkillName,
    day: state.world.day,
  });

  const promoEvent: FactEvent = {
    turn: 0,
    type: 'CLASS_PROMOTED',
    actor: 'PLAYER',
    message: rendered.text,
    payload: {
      previousClassId: previousClass.id,
      previousClassName: previousClass.name,
      newClassId: targetClass.id,
      newClassName: targetClass.name,
      unlockedSkillIds,
      unlockedPassiveNames,
      promotionBonus: targetClass.promotionBonus,
      statsAfter: {
        maxHp: newStats.maxHp,
        maxEther: newStats.maxEther,
        atk: newStats.atk,
        matk: newStats.matk,
        def: newStats.def,
        spd: newStats.spd,
      },
      templateIndex: rendered.templateIndex,
    },
  };

  let nextState: GameState = {
    ...state,
    rng: rendered.rng,
    narrative: rendered.narrative,
    player: {
      ...state.player,
      classId: targetClass.id,
      promotedFromClassId: previousClass.id,
      promotedOnDay: state.world.day,
      hp: newStats.maxHp,
      ether: newStats.maxEther,
      inventory: {
        ...state.player.inventory,
        materials: nextMaterials,
      },
    },
  };
  nextState = appendFactLogs(nextState, [promoEvent]);

  const synced = syncQuestReadiness(nextState);
  return {
    ok: true,
    state: synced.state,
    events: [promoEvent, ...synced.events],
    meta: {
      previousClassId: previousClass.id,
      previousClassName: previousClass.name,
      newClassId: targetClass.id,
      newClassName: targetClass.name,
      unlockedSkillIds,
      unlockedPassiveNames,
      narrativeText: rendered.text,
    },
  };
}
```

### [37] `src/engine/quest/index.ts`

- **作用**：委托系统统一导出。
- **规模**：3 行 / 57 字节

```ts
export * from './types.ts';
export * from './engine.ts';
```

### [38] `src/engine/quest/types.ts`

- **作用**：委托目标进度视图类型。
- **规模**：33 行 / 940 字节

```ts
import type { QuestData, QuestObjective, QuestStatus } from '../types.ts';

export interface QuestObjectiveProgressView {
  readonly objective: QuestObjective;
  readonly label: string;
  readonly current: number;
  readonly required: number;
  readonly satisfied: boolean;
}

export interface QuestView {
  readonly questId: string;
  readonly name: string;
  readonly category: QuestData['category'];
  readonly triggerEdgeId: string | null;
  readonly factionId: string;
  readonly factionName: string;
  readonly regionId: string;
  readonly regionName: string;
  readonly description: string;
  readonly repeatable: boolean;
  readonly status: QuestStatus;
  readonly completedCount: number;
  readonly objectives: readonly QuestObjectiveProgressView[];
  readonly rewards: {
    readonly copper: number;
    readonly exp: number;
    readonly reputation: number;
  };
  readonly canAccept: boolean;
  readonly canComplete: boolean;
}
```

### [39] `src/engine/quest/engine.ts`

- **作用**：委托接取、交付材料/击杀推进、封路紧急委托自动激活与奖励结算。
- **规模**：528 行 / 15704 字节

```ts
import {
  getFactionById,
  getMaterialById,
  getMonsterById,
  getQuestById,
  getRegionById,
  QUESTS_DATA,
} from '../data.ts';
import { resolveRegionRoadDisruption } from '../ecology/engine.ts';
import { adjustRecordCount, appendFactLogs } from '../logs.ts';
import { addNpcAffinity, renderTemplateFromState, syncStoryUnlocks } from '../narrative/index.ts';
import { addFactionReputation, applyExpAndLevelUp } from '../progression/index.ts';
import type {
  EngineActionOutcome,
  FactEvent,
  GameState,
  QuestData,
  QuestProgressState,
} from '../types.ts';
import type { QuestObjectiveProgressView, QuestView } from './types.ts';

export function createInitialQuestStates(): Readonly<Record<string, QuestProgressState>> {
  const map: Record<string, QuestProgressState> = {};
  for (const quest of QUESTS_DATA) {
    map[quest.id] = {
      questId: quest.id,
      status: quest.initialStatus,
      killProgress: {},
      completedCount: 0,
    };
  }
  return map;
}

export function getQuestObjectiveProgress(
  quest: QuestData,
  progress: QuestProgressState,
  inventoryMaterials: Readonly<Record<string, number>>,
): readonly QuestObjectiveProgressView[] {
  return quest.objectives.map((objective) => {
    if (objective.type === 'DELIVER_MATERIAL') {
      const material = getMaterialById(objective.materialId);
      const owned = Math.max(0, Math.floor(inventoryMaterials[objective.materialId] ?? 0));
      return {
        objective,
        label: `交付 ${material.name}`,
        current: Math.min(owned, objective.qty),
        required: objective.qty,
        satisfied: owned >= objective.qty,
      };
    }

    const monster = getMonsterById(objective.monsterId);
    const killed = Math.max(0, Math.floor(progress.killProgress[objective.monsterId] ?? 0));
    return {
      objective,
      label: `击杀 ${monster.name}`,
      current: Math.min(killed, objective.count),
      required: objective.count,
      satisfied: killed >= objective.count,
    };
  });
}

export function isQuestSatisfied(
  quest: QuestData,
  progress: QuestProgressState,
  inventoryMaterials: Readonly<Record<string, number>>,
): boolean {
  return getQuestObjectiveProgress(quest, progress, inventoryMaterials).every((o) => o.satisfied);
}

/**
 * 同步所有 ACTIVE / READY 委托的就绪状态（例如采集、掉落、锻造或买卖导致材料变化后调用）。
 */
export function syncQuestReadiness(state: GameState): {
  readonly state: GameState;
  readonly events: readonly FactEvent[];
} {
  let changed = false;
  const nextQuests: Record<string, QuestProgressState> = { ...state.quests };
  const events: FactEvent[] = [];

  for (const quest of QUESTS_DATA) {
    const progress = state.quests[quest.id];
    if (!progress) {
      continue;
    }
    if (progress.status !== 'ACTIVE' && progress.status !== 'READY') {
      continue;
    }

    const satisfied = isQuestSatisfied(quest, progress, state.player.inventory.materials);
    if (progress.status === 'ACTIVE' && satisfied) {
      changed = true;
      nextQuests[quest.id] = {
        ...progress,
        status: 'READY',
      };
      events.push({
        turn: 0,
        type: 'QUEST_READY',
        actor: 'SYSTEM',
        message: `委托「${quest.name}」目标已达成，可返回星环公会提交领取报酬！`,
        payload: { questId: quest.id },
      });
    } else if (progress.status === 'READY' && !satisfied) {
      changed = true;
      nextQuests[quest.id] = {
        ...progress,
        status: 'ACTIVE',
      };
    }
  }

  if (!changed) {
    return { state, events: [] };
  }

  const updatedState = appendFactLogs(
    {
      ...state,
      quests: nextQuests,
    },
    events,
  );
  return { state: updatedState, events };
}

/**
 * 显式 FSM 接取委托：
 * AVAILABLE -> ACTIVE（若材料目标已满足则自动再流转为 READY）；
 * 可重复委托在 COMPLETED 后亦可再次接取。
 */
export function acceptQuest(state: GameState, questId: string): EngineActionOutcome {
  let quest: QuestData;
  try {
    quest = getQuestById(questId);
  } catch {
    return { ok: false, reason: `未知委托：${questId}`, state, events: [] };
  }

  const current: QuestProgressState = state.quests[questId] ?? {
    questId: quest.id,
    status: quest.initialStatus,
    killProgress: {},
    completedCount: 0,
  };

  const isTriggerSatisfied =
    !quest.triggerCondition ||
    (quest.triggerCondition.type === 'EDGE_DISRUPTED' &&
      (state.world.edgeStatuses[quest.triggerCondition.edgeId] ?? 'OPEN') !== 'OPEN');

  const canAccept =
    (current.status === 'AVAILABLE' || (current.status === 'COMPLETED' && quest.repeatable)) &&
    isTriggerSatisfied;

  if (!canAccept) {
    return {
      ok: false,
      reason:
        current.status === 'LOCKED'
          ? '该委托当前尚未解锁。'
          : current.status === 'ACTIVE' || current.status === 'READY'
            ? '该委托已在进行中。'
            : '该委托已完成且不可重复接取。',
      state,
      events: [],
    };
  }

  const renderedAccept = renderTemplateFromState(state, 'quest_accept', {
    questName: quest.name,
    playerName: state.player.name,
  });

  const acceptEvent: FactEvent = {
    turn: 0,
    type: 'QUEST_ACCEPTED',
    actor: 'PLAYER',
    message: renderedAccept.text,
    payload: {
      questId: quest.id,
      factionId: quest.factionId,
      templateIndex: renderedAccept.templateIndex,
    },
  };

  let nextState: GameState = {
    ...state,
    rng: renderedAccept.rng,
    narrative: renderedAccept.narrative,
    quests: {
      ...state.quests,
      [quest.id]: {
        ...current,
        status: 'ACTIVE',
        killProgress: {},
      },
    },
  };
  nextState = appendFactLogs(nextState, [acceptEvent]);

  const synced = syncQuestReadiness(nextState);
  return {
    ok: true,
    state: synced.state,
    events: [acceptEvent, ...synced.events],
  };
}

/**
 * 战斗击杀魔物后，自动更新所有进行中委托的击杀计数并推进状态机。
 */
export function recordQuestMonsterKill(
  state: GameState,
  monsterId: string,
): { readonly state: GameState; readonly events: readonly FactEvent[] } {
  let changed = false;
  const nextQuests: Record<string, QuestProgressState> = { ...state.quests };
  const events: FactEvent[] = [];

  for (const quest of QUESTS_DATA) {
    const progress = state.quests[quest.id];
    if (!progress || (progress.status !== 'ACTIVE' && progress.status !== 'READY')) {
      continue;
    }

    const matchingObjective = quest.objectives.find(
      (obj) => obj.type === 'KILL_MONSTER' && obj.monsterId === monsterId,
    );
    if (!matchingObjective || matchingObjective.type !== 'KILL_MONSTER') {
      continue;
    }

    const prevCount = progress.killProgress[monsterId] ?? 0;
    const nextCount = prevCount + 1;
    changed = true;
    nextQuests[quest.id] = {
      ...progress,
      killProgress: {
        ...progress.killProgress,
        [monsterId]: nextCount,
      },
    };

    const monster = getMonsterById(monsterId);
    events.push({
      turn: 0,
      type: 'QUEST_PROGRESS_UPDATED',
      actor: 'SYSTEM',
      message: `委托「${quest.name}」进度更新：击杀 ${monster.name}（${Math.min(nextCount, matchingObjective.count)}/${matchingObjective.count}）。`,
      payload: {
        questId: quest.id,
        monsterId,
        current: Math.min(nextCount, matchingObjective.count),
        required: matchingObjective.count,
      },
    });
  }

  let workingState = state;
  if (changed) {
    workingState = appendFactLogs(
      {
        ...state,
        quests: nextQuests,
      },
      events,
    );
  }

  const synced = syncQuestReadiness(workingState);
  return {
    state: synced.state,
    events: [...events, ...synced.events],
  };
}

/**
 * 提交已就绪的委托（READY -> COMPLETED），扣除交付材料并发放铜币、经验与声望。
 */
export function completeQuest(state: GameState, questId: string): EngineActionOutcome {
  let quest: QuestData;
  try {
    quest = getQuestById(questId);
  } catch {
    return { ok: false, reason: `未知委托：${questId}`, state, events: [] };
  }

  const current = state.quests[questId];
  if (!current || current.status !== 'READY') {
    return { ok: false, reason: '该委托尚未满足提交条件。', state, events: [] };
  }

  if (!isQuestSatisfied(quest, current, state.player.inventory.materials)) {
    const synced = syncQuestReadiness(state);
    return {
      ok: false,
      reason: '交付所需材料不足，委托状态已回退为进行中。',
      state: synced.state,
      events: synced.events,
    };
  }

  let nextMaterials = state.player.inventory.materials;
  for (const objective of quest.objectives) {
    if (objective.type === 'DELIVER_MATERIAL') {
      nextMaterials = adjustRecordCount(nextMaterials, objective.materialId, -objective.qty);
    }
  }

  const playerAfterDeliver = {
    ...state.player,
    copper: state.player.copper + quest.rewards.copper,
    inventory: {
      ...state.player.inventory,
      materials: nextMaterials,
    },
  };

  const levelResult = applyExpAndLevelUp(playerAfterDeliver, quest.rewards.exp);
  const faction = getFactionById(quest.factionId);
  const region = getRegionById(quest.regionId);
  const prevRep = state.reputation[quest.factionId] ?? 0;
  const nextRep = prevRep + quest.rewards.reputation;

  const renderedComplete = renderTemplateFromState(state, 'quest_complete', {
    questName: quest.name,
    playerName: state.player.name,
    regionName: region.name,
    rewardCopper: quest.rewards.copper,
    rewardReputation: quest.rewards.reputation,
  });

  const completeEvent: FactEvent = {
    turn: 0,
    type: 'QUEST_COMPLETED',
    actor: 'PLAYER',
    message: renderedComplete.text,
    payload: {
      questId: quest.id,
      factionId: quest.factionId,
      factionName: faction.name,
      rewardCopper: quest.rewards.copper,
      rewardExp: quest.rewards.exp,
      rewardReputation: quest.rewards.reputation,
      reputationAfter: nextRep,
      templateIndex: renderedComplete.templateIndex,
    },
  };

  let nextState: GameState = {
    ...state,
    rng: renderedComplete.rng,
    narrative: renderedComplete.narrative,
    player: levelResult.player,
    quests: {
      ...state.quests,
      [quest.id]: {
        ...current,
        status: 'COMPLETED',
        killProgress: {},
        completedCount: current.completedCount + 1,
      },
    },
  };

  const repResult = addFactionReputation(nextState, quest.factionId, quest.rewards.reputation, {
    appendToLogs: false,
  });
  nextState = repResult.state;

  const allEvents: FactEvent[] = [completeEvent, ...levelResult.events, ...repResult.events];
  const FACTION_LEAD_NPC: Readonly<Record<string, string>> = {
    faction_astral_ring: 'npc_erin',
    faction_anvil_hearth: 'npc_holger',
    faction_golden_scales: 'npc_liana',
    faction_emerald_vigil: 'npc_aldor',
    faction_astral_dawn: 'npc_selina',
    faction_verdant_root: 'npc_aldor',
  };
  const leadNpcId = FACTION_LEAD_NPC[quest.factionId];
  if (leadNpcId) {
    const bondRes = addNpcAffinity(nextState, leadNpcId, 10, { appendToLogs: false });
    nextState = bondRes.state;
    allEvents.push(...bondRes.events);
  }

  nextState = appendFactLogs(nextState, allEvents);

  // 若为疏通商路紧急委托，交付完成后立刻解除区域封锁/外溢并恢复道路为 OPEN（3 游戏日物价回落）
  if (quest.category === 'ROAD_CLEARANCE') {
    const roadCleared = resolveRegionRoadDisruption(
      nextState,
      quest.regionId,
      `完成紧急委托「${quest.name}」`,
    );
    nextState = roadCleared.state;
    allEvents.push(...roadCleared.events);
  }

  // 交付材料可能影响其它待提交的交付型委托
  const synced = syncQuestReadiness(nextState);
  const storySynced = syncStoryUnlocks(synced.state, { appendToLogs: true });
  return {
    ok: true,
    state: storySynced.state,
    events: [...allEvents, ...synced.events, ...storySynced.events],
  };
}

/**
 * 每日推进 Step 4：依据最新道路状态同步解锁/回收「疏通商路」紧急委托。
 */
export function syncTriggeredEmergencyQuests(state: GameState): {
  readonly state: GameState;
  readonly events: readonly FactEvent[];
} {
  let changed = false;
  const nextQuests: Record<string, QuestProgressState> = { ...state.quests };
  const events: FactEvent[] = [];

  for (const quest of QUESTS_DATA) {
    if (!quest.triggerCondition || quest.triggerCondition.type !== 'EDGE_DISRUPTED') {
      continue;
    }
    const progress = state.quests[quest.id] ?? {
      questId: quest.id,
      status: quest.initialStatus,
      killProgress: {},
      completedCount: 0,
    };

    const edgeStatus = state.world.edgeStatuses[quest.triggerCondition.edgeId] ?? 'OPEN';
    const isDisrupted = edgeStatus === 'HAZARD' || edgeStatus === 'BLOCKED';

    if (isDisrupted) {
      if (progress.status === 'LOCKED' || (progress.status === 'COMPLETED' && quest.repeatable)) {
        changed = true;
        nextQuests[quest.id] = {
          ...progress,
          status: 'AVAILABLE',
          killProgress: {},
        };
        events.push({
          turn: 0,
          type: 'EMERGENCY_QUEST_UNLOCKED',
          actor: 'SYSTEM',
          message: `【星环公会紧急委托】因商路受阻（${edgeStatus}），公会已挂出紧急悬赏「${quest.name}」！`,
          payload: {
            questId: quest.id,
            edgeId: quest.triggerCondition.edgeId,
            edgeStatus,
          },
        });
      }
    } else if (progress.status === 'AVAILABLE') {
      // 道路已自然恢复畅通，尚未接取的紧急疏通委托重新收起
      changed = true;
      nextQuests[quest.id] = {
        ...progress,
        status: 'LOCKED',
        killProgress: {},
      };
    }
  }

  if (!changed) {
    return { state, events: [] };
  }

  const updatedState = appendFactLogs(
    {
      ...state,
      quests: nextQuests,
    },
    events,
  );
  return { state: updatedState, events };
}

export function buildQuestViews(state: GameState): readonly QuestView[] {
  return QUESTS_DATA.map((quest) => {
    const progress: QuestProgressState = state.quests[quest.id] ?? {
      questId: quest.id,
      status: quest.initialStatus,
      killProgress: {},
      completedCount: 0,
    };
    const faction = getFactionById(quest.factionId);
    const region = getRegionById(quest.regionId);
    const objectives = getQuestObjectiveProgress(
      quest,
      progress,
      state.player.inventory.materials,
    );
    const isTriggerSatisfied =
      !quest.triggerCondition ||
      (quest.triggerCondition.type === 'EDGE_DISRUPTED' &&
        (state.world.edgeStatuses[quest.triggerCondition.edgeId] ?? 'OPEN') !== 'OPEN');
    const canAccept =
      (progress.status === 'AVAILABLE' || (progress.status === 'COMPLETED' && quest.repeatable)) &&
      isTriggerSatisfied;
    const canComplete = progress.status === 'READY' && objectives.every((o) => o.satisfied);

    return {
      questId: quest.id,
      name: quest.name,
      category: quest.category,
      triggerEdgeId: quest.triggerCondition?.edgeId ?? null,
      factionId: quest.factionId,
      factionName: faction.name,
      regionId: quest.regionId,
      regionName: region.name,
      description: quest.description,
      repeatable: quest.repeatable,
      status: progress.status,
      completedCount: progress.completedCount,
      objectives,
      rewards: quest.rewards,
      canAccept,
      canComplete,
    };
  });
}
```

### [40] `src/engine/codex/index.ts`

- **作用**：生态图鉴统一导出。
- **规模**：3 行 / 57 字节

```ts
export * from './types.ts';
export * from './engine.ts';
```

### [41] `src/engine/codex/types.ts`

- **作用**：图鉴三档解锁与材料反向索引视图类型。
- **规模**：45 行 / 1373 字节

```ts
import type { ReverseIndexMaterialEntry } from '../types.ts';

export type CodexUnlockTier = 0 | 1 | 2 | 3;

export interface CodexDropDetail {
  readonly slot: 'A' | 'B' | 'C';
  readonly materialId: string;
  readonly materialName: string;
  readonly rarityLabel: string;
  readonly cycle: string;
  readonly dropRateDetail: string;
  readonly usagesSummary: readonly string[];
  readonly pityCount?: number;
  readonly pityThreshold?: number;
  readonly guaranteedNext?: boolean;
}

export interface MonsterCodexView {
  readonly monsterId: string;
  readonly tier: CodexUnlockTier;
  readonly encounters: number;
  readonly kills: number;
  readonly nextTierLabel: string | null;
  readonly displayName: string;
  readonly regionName: string;
  readonly nicheLabel: string | null;
  readonly description: string | null;
  readonly habitatNodeNames: readonly string[];
  readonly stats: {
    readonly hp: number;
    readonly atk: number;
    readonly def: number;
    readonly spd: number;
    readonly initialArmorStacks: number;
  } | null;
  readonly mechanicSummary: string | null;
  readonly traits: readonly string[];
  readonly respawnCooldownDays: number | null;
  readonly slotABDrops: readonly CodexDropDetail[];
  readonly slotCDrops: readonly CodexDropDetail[];
  readonly hasSlotC: boolean;
}

export type MaterialReverseInfo = ReverseIndexMaterialEntry;
```

### [42] `src/engine/codex/engine.ts`

- **作用**：渐进式魔物图鉴（0/3/8 击杀解锁三档信息）及反向索引查询封装。
- **规模**：224 行 / 7085 字节

```ts
import {
  getMaterialById,
  getMonsterById,
  getNodeById,
  getRegionById,
  MONSTERS_DATA,
  REVERSE_INDEX_DATA,
} from '../data.ts';
import { getPityCount, type PityTracker } from '../rng.ts';
import type { MonsterCodexProgress } from '../types.ts';
import type {
  CodexDropDetail,
  CodexUnlockTier,
  MaterialReverseInfo,
  MonsterCodexView,
} from './types.ts';

export const CODEX_TIER2_KILLS = 3;
export const CODEX_TIER3_KILLS = 8;

export function getCodexUnlockTier(progress: MonsterCodexProgress | undefined): CodexUnlockTier {
  if (!progress || (!progress.encountered && progress.encounters <= 0 && progress.kills <= 0)) {
    return 0;
  }
  if (progress.kills >= CODEX_TIER3_KILLS || progress.samplesSubmitted >= 1) {
    return 3;
  }
  if (progress.kills >= CODEX_TIER2_KILLS) {
    return 2;
  }
  return 1;
}

export function recordMonsterEncounter(
  codex: Readonly<Record<string, MonsterCodexProgress>>,
  monsterId: string,
): Readonly<Record<string, MonsterCodexProgress>> {
  const existing = codex[monsterId];
  return {
    ...codex,
    [monsterId]: {
      monsterId,
      encountered: true,
      encounters: (existing?.encounters ?? 0) + 1,
      kills: existing?.kills ?? 0,
      samplesSubmitted: existing?.samplesSubmitted ?? 0,
    },
  };
}

export function recordMonsterKill(
  codex: Readonly<Record<string, MonsterCodexProgress>>,
  monsterId: string,
): Readonly<Record<string, MonsterCodexProgress>> {
  const existing = codex[monsterId];
  return {
    ...codex,
    [monsterId]: {
      monsterId,
      encountered: true,
      encounters: Math.max(1, existing?.encounters ?? 1),
      kills: (existing?.kills ?? 0) + 1,
      samplesSubmitted: existing?.samplesSubmitted ?? 0,
    },
  };
}

export function getMaterialReverseInfo(materialId: string): MaterialReverseInfo | null {
  return REVERSE_INDEX_DATA.materials[materialId] ?? null;
}

function summarizeMaterialUsages(materialId: string): readonly string[] {
  const info = getMaterialReverseInfo(materialId);
  if (!info) {
    return [];
  }
  const summary: string[] = [];
  for (const r of info.usages.recipes) {
    summary.push(`${r.recipeName}（需×${r.qtyRequired}）`);
  }
  for (const q of info.usages.quests) {
    summary.push(`委托「${q.questName}」（需×${q.qtyRequired}）`);
  }
  for (const s of info.usages.skills) {
    summary.push(`技能试剂「${s.skillName}」`);
  }
  for (const p of info.usages.promotions) {
    summary.push(`进阶「${p.className}」（需×${p.qtyRequired}）`);
  }
  for (const tag of info.usages.tags) {
    summary.push(tag);
  }
  return summary;
}

function findReverseDropDetail(
  materialId: string,
  monsterId: string,
  slot: 'A' | 'B' | 'C',
): string {
  const info = getMaterialReverseInfo(materialId);
  const found = info?.sources.monsters.find(
    (entry) => entry.monsterId === monsterId && entry.slot === slot,
  );
  if (found) {
    return found.dropRateDetail;
  }
  return `Slot ${slot}`;
}

/**
 * 构建单个魔物的渐进式《生态图鉴》只读视图，直接关联 data/generated/reverse_index.json 与保底进度。
 * - Tier 0（未遭遇）：仅显示所属区域
 * - Tier 1（初次遭遇）：解锁名称、描述、生态位、栖息地
 * - Tier 2（击杀 >= 3）：解锁属性、弱点/机制、Slot A/B 掉落与反向索引用途
 * - Tier 3（击杀 >= 8）：解锁 Slot C 稀有掉落、刷新周期与实时保底进度
 */
export function buildMonsterCodexEntry(
  monsterId: string,
  codex: Readonly<Record<string, MonsterCodexProgress>>,
  pityTracker: PityTracker,
): MonsterCodexView {
  const monster = getMonsterById(monsterId);
  const progress = codex[monsterId];
  const tier = getCodexUnlockTier(progress);
  const region = getRegionById(monster.regionId);
  const encounters = progress?.encounters ?? 0;
  const kills = progress?.kills ?? 0;

  let nextTierLabel: string | null = null;
  if (tier === 0) {
    nextTierLabel = '初次遭遇后解锁基础生态记录';
  } else if (tier === 1) {
    nextTierLabel = `再击杀 ${Math.max(1, CODEX_TIER2_KILLS - kills)} 次解锁弱点与 Slot A/B 掉落`;
  } else if (tier === 2) {
    nextTierLabel = `再击杀 ${Math.max(1, CODEX_TIER3_KILLS - kills)} 次解锁 Slot C 稀有掉落与保底进度`;
  }

  const slotABDrops: CodexDropDetail[] = [];
  if (tier >= 2) {
    for (const entry of monster.loot.slotA) {
      const mat = getMaterialById(entry.materialId);
      slotABDrops.push({
        slot: 'A',
        materialId: mat.id,
        materialName: mat.name,
        rarityLabel: mat.rarityLabel,
        cycle: mat.cycle,
        dropRateDetail: findReverseDropDetail(mat.id, monster.id, 'A'),
        usagesSummary: summarizeMaterialUsages(mat.id),
      });
    }
    for (const entry of monster.loot.slotB.entries) {
      const mat = getMaterialById(entry.materialId);
      slotABDrops.push({
        slot: 'B',
        materialId: mat.id,
        materialName: mat.name,
        rarityLabel: mat.rarityLabel,
        cycle: mat.cycle,
        dropRateDetail: findReverseDropDetail(mat.id, monster.id, 'B'),
        usagesSummary: summarizeMaterialUsages(mat.id),
      });
    }
  }

  const slotCDrops: CodexDropDetail[] = [];
  if (tier >= 3) {
    for (const entry of monster.loot.slotC) {
      const mat = getMaterialById(entry.materialId);
      const pityCount = getPityCount(pityTracker, monster.id, entry.materialId);
      slotCDrops.push({
        slot: 'C',
        materialId: mat.id,
        materialName: mat.name,
        rarityLabel: mat.rarityLabel,
        cycle: mat.cycle,
        dropRateDetail: findReverseDropDetail(mat.id, monster.id, 'C'),
        usagesSummary: summarizeMaterialUsages(mat.id),
        pityCount,
        pityThreshold: entry.pityThreshold,
        guaranteedNext: pityCount + 1 >= entry.pityThreshold,
      });
    }
  }

  return {
    monsterId: monster.id,
    tier,
    encounters,
    kills,
    nextTierLabel,
    displayName: tier >= 1 ? monster.name : '？？？未知魔物',
    regionName: region.name,
    nicheLabel: tier >= 1 ? monster.nicheLabel : null,
    description: tier >= 1 ? monster.description : null,
    habitatNodeNames:
      tier >= 1 ? monster.habitatNodeIds.map((nid) => getNodeById(nid).name) : [],
    stats:
      tier >= 2
        ? {
            hp: monster.stats.hp,
            atk: monster.stats.atk,
            def: monster.stats.def,
            spd: monster.stats.spd,
            initialArmorStacks: monster.initialArmorStacks,
          }
        : null,
    mechanicSummary: tier >= 2 ? monster.mechanicSummary : null,
    traits: tier >= 2 ? monster.traits : [],
    respawnCooldownDays: tier >= 3 ? monster.respawnCooldownDays : null,
    slotABDrops,
    slotCDrops,
    hasSlotC: monster.loot.slotC.length > 0,
  };
}

export function buildAllMonsterCodexEntries(
  codex: Readonly<Record<string, MonsterCodexProgress>>,
  pityTracker: PityTracker,
): readonly MonsterCodexView[] {
  return MONSTERS_DATA.map((monster) => buildMonsterCodexEntry(monster.id, codex, pityTracker));
}
```

### [43] `src/engine/narrative/index.ts`

- **作用**：本地叙事、主线与奇遇模块统一导出。
- **规模**：5 行 / 107 字节

```ts
export * from './templateRenderer.ts';
export * from './storyEngine.ts';
export * from './wildEvents.ts';

```

### [44] `src/engine/narrative/templateRenderer.ts`

- **作用**：无 AI 时的 11 类本地模板变量插值器与防连续重复选择逻辑。
- **规模**：316 行 / 10380 字节

```ts
import { FALLBACK_TEMPLATES_DATA } from '../data.ts';
import { createRngState, nextInt, type RngState } from '../rng.ts';
import type {
  FacilityId,
  GameState,
  NarrativeMemoryState,
  TemplateCategory,
} from '../types.ts';

export type TemplateVariables = Readonly<Record<string, string | number>>;

export interface RenderedTemplateResult {
  readonly category: TemplateCategory;
  readonly templateIndex: number;
  readonly text: string;
  readonly rng: RngState;
}

export interface StateTemplateRenderResult {
  readonly category: TemplateCategory;
  readonly templateIndex: number;
  readonly text: string;
  readonly rng: RngState;
  readonly narrative: NarrativeMemoryState;
}

export function createInitialNarrativeMemory(): NarrativeMemoryState {
  return {
    lastTemplateIndices: {},
    latestTavernGossip: null,
    latestVictoryNarrative: null,
  };
}

/**
 * 纯函数变量插值：将模板中的 `{key}` 替换为对应变量字符串。
 */
export function interpolateTemplate(template: string, variables: TemplateVariables): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key: string) => {
    if (Object.prototype.hasOwnProperty.call(variables, key)) {
      return String(variables[key]);
    }
    return match;
  });
}

export type TemplateFilter = (template: string, index: number) => boolean;

export type GuildTimePeriod = 'morning' | 'afternoon' | 'evening' | 'night';

const RED_IRON_GORGE_REGION_ID = 'region_red_iron_gorge';
const ROAD_BLOCKADE_GOSSIP_KEYWORD = '商路再不疏通';
const IRONCLAD_BEAR_STIRRING_KEYWORD = '铁甲岩熊又翻身了';

/**
 * 基于确定性 RNG 从 data/templates/fallback_templates.json 指定分类中抽取文案并插值。
 * 若传入 `filter`，仅在通过过滤的候选下标中抽取（若全部被过滤则安全回退至全量池）。
 * 若传入 `lastIndex` 且候选条数 > 1，则避开上一条索引，防止连续两次出现重复单调文案。
 */
export function renderTemplateWithRng(
  category: TemplateCategory,
  variables: TemplateVariables,
  rng: RngState,
  options?: {
    readonly lastIndex?: number;
    readonly filter?: TemplateFilter;
  },
): RenderedTemplateResult {
  const pool = FALLBACK_TEMPLATES_DATA[category];
  if (!pool || pool.length === 0) {
    return {
      category,
      templateIndex: 0,
      text: '',
      rng,
    };
  }

  let eligibleIndices: number[] = [];
  for (let i = 0; i < pool.length; i += 1) {
    if (!options?.filter || options.filter(pool[i], i)) {
      eligibleIndices.push(i);
    }
  }
  if (eligibleIndices.length === 0) {
    eligibleIndices = pool.map((_, i) => i);
  }

  let pickedIndex = eligibleIndices[0];
  let nextRng = rng;

  if (eligibleIndices.length === 1) {
    pickedIndex = eligibleIndices[0];
  } else if (
    options?.lastIndex !== undefined &&
    eligibleIndices.includes(options.lastIndex)
  ) {
    const candidates = eligibleIndices.filter((idx) => idx !== options.lastIndex);
    const [rawPick, rngAfter] = nextInt(rng, 0, candidates.length - 1);
    nextRng = rngAfter;
    pickedIndex = candidates[rawPick] ?? candidates[0];
  } else {
    const [rawPick, rngAfter] = nextInt(rng, 0, eligibleIndices.length - 1);
    nextRng = rngAfter;
    pickedIndex = eligibleIndices[rawPick] ?? eligibleIndices[0];
  }

  const rawTemplate = pool[pickedIndex] ?? pool[0];
  return {
    category,
    templateIndex: pickedIndex,
    text: interpolateTemplate(rawTemplate, variables),
    rng: nextRng,
  };
}

/**
 * 从 GameState 读取防重复索引与确定性 RNG，渲染模板并返回更新后的 rng 与 narrative 快照。
 */
export function renderTemplateFromState(
  state: Pick<GameState, 'rng' | 'narrative'>,
  category: TemplateCategory,
  variables: TemplateVariables,
  options?: { readonly filter?: TemplateFilter },
): StateTemplateRenderResult {
  const lastIndex = state.narrative?.lastTemplateIndices?.[category];
  const rendered = renderTemplateWithRng(category, variables, state.rng, {
    lastIndex,
    filter: options?.filter,
  });
  const nextNarrative: NarrativeMemoryState = {
    ...(state.narrative ?? createInitialNarrativeMemory()),
    lastTemplateIndices: {
      ...(state.narrative?.lastTemplateIndices ?? {}),
      [category]: rendered.templateIndex,
    },
  };

  return {
    category,
    templateIndex: rendered.templateIndex,
    text: rendered.text,
    rng: rendered.rng,
    narrative: nextNarrative,
  };
}

/**
 * 基于固定种子键（不消耗主游戏 RNG）渲染只读展示模板（例如城镇设施 NPC 问候）。
 */
export function renderTemplateBySeed(
  category: TemplateCategory,
  variables: TemplateVariables,
  seedKey: string | number,
  options?: { readonly lastIndex?: number; readonly filter?: TemplateFilter },
): string {
  const localRng = createRngState(seedKey);
  return renderTemplateWithRng(category, variables, localRng, options).text;
}

/**
 * 判断全线商路是否至少存在一条警戒（HAZARD）或封锁（BLOCKED）路段。
 */
export function hasAnyDisruptedRoad(state: Pick<GameState, 'world'>): boolean {
  return Object.values(state.world.edgeStatuses).some(
    (status) => status === 'BLOCKED' || status === 'HAZARD',
  );
}

/**
 * 判断赤铁矿谷是否正处于击败「铁甲岩熊」后的 14 日丰饶期。
 */
export function isRedIronGorgeBountiful(state: Pick<GameState, 'ecology'>): boolean {
  const gorgeEco = state.ecology[RED_IRON_GORGE_REGION_ID];
  if (!gorgeEco) return false;
  return gorgeEco.bountifulDaysLeft > 0 || gorgeEco.activeEvent?.type === 'BOUNTIFUL_HARVEST';
}

export interface TavernGossipSelectionSpec {
  readonly category: 'tavern_gossip' | 'tavern_gossip_bountiful';
  readonly filter?: TemplateFilter;
  readonly hasRoadDisruption: boolean;
  readonly redIronGorgeBountiful: boolean;
  readonly bountifulDaysLeft: number;
}

/**
 * 按当前世界状态（商路通断、赤铁矿谷 14 日丰饶期）计算酒馆本地传闻的模板分类与过滤规则。
 * - 全线商路畅通时：过滤“商路再不疏通”类文案；
 * - 赤铁矿谷处于 14 日丰饶期（铁甲岩熊已击败）时：不再随出“铁甲岩熊又翻身了”，改随丰饶期专属传闻。
 */
export function selectTavernGossipSpec(
  state: Pick<GameState, 'world' | 'ecology'>,
): TavernGossipSelectionSpec {
  const hasRoadDisruption = hasAnyDisruptedRoad(state);
  const redIronGorgeBountiful = isRedIronGorgeBountiful(state);
  const bountifulDaysLeft = Math.max(
    1,
    state.ecology[RED_IRON_GORGE_REGION_ID]?.bountifulDaysLeft ?? 14,
  );

  if (redIronGorgeBountiful) {
    return {
      category: 'tavern_gossip_bountiful',
      hasRoadDisruption,
      redIronGorgeBountiful,
      bountifulDaysLeft,
    };
  }

  return {
    category: 'tavern_gossip',
    filter: (template) => {
      if (!hasRoadDisruption && template.includes(ROAD_BLOCKADE_GOSSIP_KEYWORD)) {
        return false;
      }
      return true;
    },
    hasRoadDisruption,
    redIronGorgeBountiful,
    bountifulDaysLeft,
  };
}

/**
 * 判断上一条缓存的酒馆传闻是否已经与当前世界状态冲突（例如商路已疏通或铁甲岩熊已击败进入丰饶期）。
 */
export function isTavernGossipStaleForWorld(
  gossipText: string,
  state: Pick<GameState, 'world' | 'ecology'>,
): boolean {
  if (!hasAnyDisruptedRoad(state) && gossipText.includes(ROAD_BLOCKADE_GOSSIP_KEYWORD)) {
    return true;
  }
  if (isRedIronGorgeBountiful(state) && gossipText.includes(IRONCLAD_BEAR_STIRRING_KEYWORD)) {
    return true;
  }
  return false;
}

/**
 * 渲染酒馆展示区当前应显示的传闻文案（纯函数、无副作用）：
 * - 若玩家刚打听过且内容未与当前世界状态冲突，保留该条；
 * - 否则按世界状态过滤规则与日期/玩家名确定性抽取展示一条贴合现状的本地传闻。
 */
export function renderTavernGossipPreview(
  state: Pick<GameState, 'world' | 'ecology' | 'narrative' | 'player'>,
  variables: TemplateVariables,
): string {
  const latest = state.narrative?.latestTavernGossip;
  if (latest && !isTavernGossipStaleForWorld(latest, state)) {
    return latest;
  }

  const spec = selectTavernGossipSpec(state);
  const mergedVariables: TemplateVariables = {
    ...variables,
    bountifulDaysLeft: spec.bountifulDaysLeft,
  };
  const seedKey = `tavern-preview-d${state.world.day}-${state.player.name}-${spec.redIronGorgeBountiful ? 'bountiful' : 'normal'}-${spec.hasRoadDisruption ? 'disrupted' : 'open'}`;
  return renderTemplateBySeed(spec.category, mergedVariables, seedKey, {
    filter: spec.filter,
  });
}

const FACILITY_GREETING_INDEX: Readonly<Record<FacilityId, number>> = {
  guild: 4,
  blacksmith: 1,
  market: 2,
  tavern: 3,
};

const GUILD_PERIOD_GREETING_INDEX: Readonly<Record<GuildTimePeriod, number>> = {
  morning: 0,
  afternoon: 5,
  evening: 6,
  night: 7,
};

/**
 * 将 0–23 游戏小时映射为星环公会问候时段：
 * - 05:00–10:59：清晨（morning）
 * - 11:00–17:59：午后（afternoon）
 * - 18:00–21:59：傍晚（evening）
 * - 22:00–04:59：深夜（night，含 00:00）
 */
export function getGuildTimePeriod(hour: number): GuildTimePeriod {
  const normalized = ((Math.floor(hour) % 24) + 24) % 24;
  if (normalized >= 5 && normalized < 11) return 'morning';
  if (normalized >= 11 && normalized < 18) return 'afternoon';
  if (normalized >= 18 && normalized < 22) return 'evening';
  return 'night';
}

/**
 * 根据城镇设施与当前游戏时段返回贴合 NPC 人设的本地问候模板（纯函数、无副作用）。
 * 星环公会按当前游戏小时（清晨/午后/傍晚/深夜）动态切换问候语，避免深夜 00:00 仍显示「早安」。
 */
export function renderFacilityNpcGreeting(
  facilityId: FacilityId,
  playerName: string,
  _day: number,
  hour = 8,
): string {
  const pool = FALLBACK_TEMPLATES_DATA.npc_greeting;
  if (facilityId === 'guild') {
    const period = getGuildTimePeriod(hour);
    const periodIdx = GUILD_PERIOD_GREETING_INDEX[period];
    const template = pool[periodIdx] ?? pool[FACILITY_GREETING_INDEX.guild] ?? pool[0] ?? '';
    return interpolateTemplate(template, { playerName });
  }
  const idx = FACILITY_GREETING_INDEX[facilityId] ?? 0;
  const template = pool[idx] ?? pool[0] ?? '';
  return interpolateTemplate(template, { playerName });
}
```

### [45] `src/engine/narrative/storyEngine.ts`

- **作用**：5 幕主线章节解锁与分支抉择、6 名 NPC 好感度与私密档案解锁引擎。
- **规模**：406 行 / 10965 字节

```ts
import {
  getFactionById,
  getNpcById,
  getStoryChapterById,
  NPCS_DATA,
  STORY_CHAPTERS_DATA,
} from '../data.ts';
import { appendFactLogs } from '../logs.ts';
import { addFactionReputation } from '../progression/factions.ts';
import type {
  EngineActionOutcome,
  FactEvent,
  GameState,
  NpcBondProgress,
  NpcBondTier,
  NpcProfileData,
  StoryChapterData,
  StoryChoiceData,
  StoryProgressState,
} from '../types.ts';

export interface NpcBondUpdateResult {
  readonly state: GameState;
  readonly previousAffinity: number;
  readonly newAffinity: number;
  readonly unlockedNewTier: NpcBondTier | null;
  readonly events: readonly FactEvent[];
}

export interface StoryUnlockSyncResult {
  readonly state: GameState;
  readonly newlyUnlockedIds: readonly string[];
  readonly events: readonly FactEvent[];
}

export interface StoryChoiceResolutionMeta {
  readonly chapter: StoryChapterData;
  readonly choice: StoryChoiceData;
}

export interface NpcBondView {
  readonly npc: NpcProfileData;
  readonly factionName: string;
  readonly affinity: number;
  readonly maxAffinity: number;
  readonly currentTier: NpcBondTier | null;
  readonly nextTier: NpcBondTier | null;
  readonly progressPct: number;
  readonly unlockedSecretIndices: readonly number[];
}

export interface StoryChapterView {
  readonly chapter: StoryChapterData;
  readonly status: 'LOCKED' | 'AVAILABLE' | 'COMPLETED';
  readonly chosenId: string | null;
  readonly chosenOutcomeText: string | null;
}

export function createInitialNpcBonds(): Readonly<Record<string, NpcBondProgress>> {
  const bonds: Record<string, NpcBondProgress> = {};
  for (const npc of NPCS_DATA) {
    bonds[npc.id] = {
      affinity: 0,
      unlockedSecretIndices: [],
    };
  }
  return bonds;
}

export function createInitialStoryState(): StoryProgressState {
  return {
    unlockedChapterIds: [],
    completedChapterIds: [],
    choicesMade: {},
  };
}

export function getNpcBondTier(npc: NpcProfileData, affinity: number): NpcBondTier | null {
  let matched: NpcBondTier | null = null;
  for (const tier of npc.bondTiers) {
    if (affinity >= tier.minAffinity) {
      matched = tier;
    }
  }
  return matched;
}

/**
 * 为指定 NPC 累加羁绊好感度，并在跨过 bondTiers 阈值时解锁密辛与 NPC_BOND_UP 事实事件。
 */
export function addNpcAffinity(
  state: GameState,
  npcId: string,
  delta: number,
  options: { readonly appendToLogs?: boolean } = {},
): NpcBondUpdateResult {
  if (!Number.isFinite(delta) || delta === 0) {
    const cur = state.npcBonds[npcId]?.affinity ?? 0;
    return {
      state,
      previousAffinity: cur,
      newAffinity: cur,
      unlockedNewTier: null,
      events: [],
    };
  }

  const npc = getNpcById(npcId);
  const prev = state.npcBonds[npcId] ?? { affinity: 0, unlockedSecretIndices: [] };
  const previousAffinity = Math.max(0, Math.floor(prev.affinity));
  const newAffinity = Math.max(0, Math.floor(previousAffinity + delta));

  const unlockedSet = new Set<number>(prev.unlockedSecretIndices);
  const events: FactEvent[] = [];
  let unlockedNewTier: NpcBondTier | null = null;

  npc.bondTiers.forEach((tier, idx) => {
    if (newAffinity >= tier.minAffinity && !unlockedSet.has(idx)) {
      unlockedSet.add(idx);
      unlockedNewTier = tier;
      events.push({
        turn: 0,
        type: 'NPC_BOND_UP',
        actor: 'SYSTEM',
        message: `💞 「${npc.name}」羁绊升阶至「${tier.title}」（好感 ${newAffinity}），解锁密辛：「${tier.secretNote}」`,
        payload: {
          npcId: npc.id,
          npcName: npc.name,
          tierIndex: idx,
          tierTitle: tier.title,
          affinity: newAffinity,
        },
      });
    }
  });

  const unlockedSecretIndices = [...unlockedSet].sort((a, b) => a - b);
  let nextState: GameState = {
    ...state,
    npcBonds: {
      ...state.npcBonds,
      [npc.id]: {
        affinity: newAffinity,
        unlockedSecretIndices,
      },
    },
  };

  if (options.appendToLogs !== false && events.length > 0) {
    nextState = appendFactLogs(nextState, events);
  }

  return {
    state: nextState,
    previousAffinity,
    newAffinity,
    unlockedNewTier,
    events,
  };
}

export function doesStoryChapterMeetCondition(
  state: GameState,
  chapter: StoryChapterData,
): boolean {
  const cond = chapter.unlockCondition;
  if (state.player.level < cond.minLevel) {
    return false;
  }
  if (state.world.day < cond.minDay) {
    return false;
  }
  if (cond.defeatedMonsterId) {
    const kills = state.codex[cond.defeatedMonsterId]?.kills ?? 0;
    if (kills < 1) {
      return false;
    }
  }
  if (cond.visitedNodeId) {
    const visited =
      state.visitedNodeIds.includes(cond.visitedNodeId) ||
      state.world.currentNodeId === cond.visitedNodeId;
    if (!visited) {
      return false;
    }
  }
  if (cond.requiredCompletedChapterId) {
    if (!state.story.completedChapterIds.includes(cond.requiredCompletedChapterId)) {
      return false;
    }
  }
  return true;
}

/**
 * 依据当前玩家等级、天数、击杀记录与前序章节完成态，解锁满足条件的主线编年史章节。
 */
export function syncStoryUnlocks(
  state: GameState,
  options: { readonly appendToLogs?: boolean } = {},
): StoryUnlockSyncResult {
  const sortedChapters = [...STORY_CHAPTERS_DATA].sort((a, b) => a.actNumber - b.actNumber);
  const unlockedSet = new Set<string>(state.story.unlockedChapterIds);
  const newlyUnlockedIds: string[] = [];
  const events: FactEvent[] = [];

  for (const chapter of sortedChapters) {
    if (unlockedSet.has(chapter.id)) {
      continue;
    }
    if (doesStoryChapterMeetCondition(state, chapter)) {
      unlockedSet.add(chapter.id);
      newlyUnlockedIds.push(chapter.id);
      events.push({
        turn: 0,
        type: 'STORY_CHAPTER_UNLOCKED',
        actor: 'SYSTEM',
        message: `📜 解锁主线编年史新章节：【${chapter.title}】—— ${chapter.subtitle}`,
        payload: {
          chapterId: chapter.id,
          actNumber: chapter.actNumber,
          title: chapter.title,
        },
      });
    }
  }

  if (newlyUnlockedIds.length === 0) {
    return {
      state,
      newlyUnlockedIds: [],
      events: [],
    };
  }

  let nextState: GameState = {
    ...state,
    story: {
      ...state.story,
      unlockedChapterIds: [...unlockedSet],
    },
  };

  if (options.appendToLogs !== false) {
    nextState = appendFactLogs(nextState, events);
  }

  return {
    state: nextState,
    newlyUnlockedIds,
    events,
  };
}

/**
 * 在已解锁且尚未完成的主线章节上做出叙事/宗教立场抉择，结算声望、NPC好感与赏金。
 */
export function resolveStoryChoice(
  state: GameState,
  chapterId: string,
  choiceId: string,
): EngineActionOutcome<StoryChoiceResolutionMeta> {
  if (!state.story.unlockedChapterIds.includes(chapterId)) {
    return {
      ok: false,
      reason: '该主线章节尚未解锁，请先满足北境历练前置条件。',
      state,
      events: [],
    };
  }

  if (state.story.completedChapterIds.includes(chapterId)) {
    return {
      ok: false,
      reason: '该主线章节已经做出抉择并载入编年史。',
      state,
      events: [],
    };
  }

  const chapter = getStoryChapterById(chapterId);
  const choice = chapter.choices.find((c) => c.id === choiceId);
  if (!choice) {
    return {
      ok: false,
      reason: `章节「${chapter.title}」中不存在抉择分支「${choiceId}」。`,
      state,
      events: [],
    };
  }

  const choiceEvent: FactEvent = {
    turn: 0,
    type: 'STORY_CHOICE_MADE',
    actor: 'PLAYER',
    message: `📖 【${chapter.title}】选择「${choice.label}」：${choice.outcomeText}`,
    payload: {
      chapterId: chapter.id,
      actNumber: chapter.actNumber,
      choiceId: choice.id,
      factionId: choice.factionId,
      reputationDelta: choice.reputationDelta,
      npcId: choice.npcId,
      affinityDelta: choice.affinityDelta,
      copperDelta: choice.copperDelta,
    },
  };

  let nextState: GameState = {
    ...state,
    player: {
      ...state.player,
      copper: Math.max(0, state.player.copper + choice.copperDelta),
    },
    story: {
      ...state.story,
      completedChapterIds: [...state.story.completedChapterIds, chapter.id],
      choicesMade: {
        ...state.story.choicesMade,
        [chapter.id]: choice.id,
      },
    },
  };

  const collectedEvents: FactEvent[] = [choiceEvent];

  if (choice.reputationDelta !== 0) {
    const repRes = addFactionReputation(nextState, choice.factionId, choice.reputationDelta, {
      appendToLogs: false,
    });
    nextState = repRes.state;
    collectedEvents.push(...repRes.events);
  }

  if (choice.affinityDelta !== 0) {
    const bondRes = addNpcAffinity(nextState, choice.npcId, choice.affinityDelta, {
      appendToLogs: false,
    });
    nextState = bondRes.state;
    collectedEvents.push(...bondRes.events);
  }

  nextState = appendFactLogs(nextState, collectedEvents);

  const synced = syncStoryUnlocks(nextState, { appendToLogs: true });
  nextState = synced.state;
  collectedEvents.push(...synced.events);

  return {
    ok: true,
    state: nextState,
    events: collectedEvents,
    meta: {
      chapter,
      choice,
    },
  };
}

export function buildNpcBondViews(
  state: Pick<GameState, 'npcBonds'>,
): readonly NpcBondView[] {
  return NPCS_DATA.map((npc) => {
    const progress = state.npcBonds[npc.id] ?? { affinity: 0, unlockedSecretIndices: [] };
    const affinity = Math.max(0, Math.floor(progress.affinity));
    const currentTier = getNpcBondTier(npc, affinity);
    const nextTier = npc.bondTiers.find((t) => affinity < t.minAffinity) ?? null;
    const maxAffinity = npc.bondTiers[npc.bondTiers.length - 1]?.minAffinity ?? 100;
    const progressPct =
      maxAffinity > 0 ? Math.min(100, Math.round((affinity / maxAffinity) * 100)) : 100;

    return {
      npc,
      factionName: getFactionById(npc.factionId).name,
      affinity,
      maxAffinity,
      currentTier,
      nextTier,
      progressPct,
      unlockedSecretIndices: progress.unlockedSecretIndices,
    };
  });
}

export function buildStoryChapterViews(
  state: Pick<GameState, 'story'>,
): readonly StoryChapterView[] {
  return [...STORY_CHAPTERS_DATA]
    .sort((a, b) => a.actNumber - b.actNumber)
    .map((chapter) => {
      const completed = state.story.completedChapterIds.includes(chapter.id);
      const unlocked = state.story.unlockedChapterIds.includes(chapter.id);
      const chosenId = state.story.choicesMade[chapter.id] ?? null;
      const chosenChoice = chosenId
        ? (chapter.choices.find((c) => c.id === chosenId) ?? null)
        : null;

      return {
        chapter,
        status: completed ? 'COMPLETED' : unlocked ? 'AVAILABLE' : 'LOCKED',
        chosenId,
        chosenOutcomeText: chosenChoice?.outcomeText ?? null,
      };
    });
}
```

### [46] `src/engine/narrative/wildEvents.ts`

- **作用**：荒野奇遇池按区域筛选与确定性抽取函数。
- **规模**：18 行 / 645 字节

```ts
import { WILD_EVENTS_DATA } from '../data.ts';
import { nextInt, type RngState } from '../rng.ts';
import type { WildEventData } from '../types.ts';

export function getWildEventsForRegion(regionId: string): readonly WildEventData[] {
  return WILD_EVENTS_DATA.filter((e) => e.regionId === regionId || e.regionId === 'ANY');
}

export function pickWildEventForRegion(
  regionId: string,
  rng: RngState,
): readonly [WildEventData, RngState] {
  const pool = getWildEventsForRegion(regionId);
  const list = pool.length > 0 ? pool : WILD_EVENTS_DATA;
  const [idx, nextRng] = nextInt(rng, 0, list.length - 1);
  return [list[idx]!, nextRng];
}
```

## 八、状态持久化与 Zustand 桥接层（src/state/）

### [47] `src/state/index.ts`

- **作用**：状态层统一导出。
- **规模**：4 行 / 91 字节

```ts
export * from './db.ts';
export * from './saveManager.ts';
export * from './gameStore.ts';
```

### [48] `src/state/db.ts`

- **作用**：Dexie IndexedDB 数据库 KalainRpgDB 定义（saves 双槽与 factLogs 表）。
- **规模**：41 行 / 1083 字节

```ts
import Dexie, { type DexieOptions, type EntityTable } from 'dexie';

export type SaveSlotId = 'active_slot' | 'backup_slot';

export interface SaveSlotRecord {
  readonly slot: SaveSlotId;
  readonly schemaVersion: number;
  readonly savedAt: string;
  readonly checksum: string;
  readonly payload: string;
}

export interface FactLogRecord {
  readonly id?: number;
  readonly savedAt: string;
  readonly day: number;
  readonly hour: number;
  readonly type: string;
  readonly actor: string;
  readonly message: string;
}

export class KalainDatabase extends Dexie {
  saves!: EntityTable<SaveSlotRecord, 'slot'>;
  factLogs!: EntityTable<FactLogRecord, 'id'>;

  constructor(name = 'KalainRpgDB', options?: DexieOptions) {
    super(name, options);
    this.version(1).stores({
      saves: 'slot, schemaVersion, savedAt',
      factLogs: '++id, savedAt, day, type',
    });
  }
}

export function createKalainDatabase(name = 'KalainRpgDB', options?: DexieOptions): KalainDatabase {
  return new KalainDatabase(name, options);
}

export const kalainDb = createKalainDatabase();
```

### [49] `src/state/saveManager.ts`

- **作用**：双槽原子写入（backup_slot→SHA-256 校验→active_slot）、v1→v5 迁移器、JSON 导入导出与深度语义完整性校验 validateGameStateSemantics。
- **规模**：1215 行 / 43112 字节

```ts
import { z } from 'zod';
import {
  CLASSES_DATA,
  COMPANIONS_DATA,
  computePlayerStats,
  CONSUMABLES_DATA,
  createFixedEquipmentInstance,
  createInitialEcologyState,
  createInitialMarketState,
  createInitialNarrativeMemory,
  createInitialNpcBonds,
  createInitialStoryState,
  createRngState,
  CURRENT_SCHEMA_VERSION,
  generateDailyEcologyBriefings,
  generateDailyShopEquipmentOffers,
  getClassById,
  getClassGrowthTable,
  getEquippedInstanceList,
  hasEquipment,
  makeEquipmentInstanceId,
  MARKET_RULES_DATA,
  MATERIALS_DATA,
  MONSTERS_DATA,
  NODES_DATA,
  QUESTS_DATA,
  RARITY_RULES_DATA,
  resolveUnlockedEquipmentTier,
  SKILLS_DATA,
  STORY_CHAPTERS_DATA,
  syncPlayerEquipmentMirrors,
  syncStoryUnlocks,
  WILD_EVENTS_DATA,
  type EquipmentInstance,
  type FactEvent,
  type GameState,
} from '../engine/index.ts';
import type { KalainDatabase, SaveSlotRecord } from './db.ts';

const NonNegInt = z.number().int().min(0);

const RngStateSchema = z.object({
  seed: z.number().int().min(0),
  state: z.number().int().min(0),
  calls: NonNegInt,
});

const EquippedSlotsSchema = z.object({
  WEAPON: z.string().nullable(),
  ARMOR: z.string().nullable(),
  ACCESSORY: z.string().nullable(),
});

const PlayerInventorySchema = z.object({
  materials: z.record(z.string(), NonNegInt),
  consumables: z.record(z.string(), NonNegInt),
  equipment: z.record(z.string(), NonNegInt),
});

const PlayerStateV2Schema = z.object({
  name: z.string().min(1),
  classId: z.string().min(1),
  level: z.number().int().min(1),
  exp: NonNegInt,
  hp: NonNegInt,
  ether: NonNegInt,
  copper: NonNegInt,
  equipped: EquippedSlotsSchema,
  inventory: PlayerInventorySchema,
});

const PlayerStateV3Schema = PlayerStateV2Schema.extend({
  promotedFromClassId: z.string().nullable(),
  promotedOnDay: z.number().int().min(1).nullable(),
  stamina: NonNegInt.optional(),
  maxStamina: z.number().int().min(1).optional(),
});

const EquipmentRaritySchema = z.enum(['COMMON', 'UNCOMMON', 'RARE', 'LEGENDARY', 'RELIC']);

const RolledEquipmentAffixSchema = z.object({
  affixId: z.string().min(1),
  name: z.string().min(1),
  statKey: z.string().min(1),
  valueType: z.enum(['FLAT', 'RATIO']),
  value: z.number(),
  isGreater: z.boolean(),
  description: z.string().min(1),
});

const EquipmentInstanceSchema = z.object({
  instanceId: z.string().min(1),
  templateId: z.string().min(1),
  rarity: EquipmentRaritySchema,
  tier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  rolledAffixes: z.array(RolledEquipmentAffixSchema),
  locked: z.boolean(),
  source: z.enum(['STARTER', 'CRAFT', 'DROP', 'SHOP', 'MYSTERY_BOX', 'CHEST', 'FACTION', 'MIGRATED']),
  forgingPotential: NonNegInt,
  maxForgingPotential: NonNegInt,
  aspectId: z.string().nullable(),
  aspectValue: z.number().nullable(),
  maxSockets: NonNegInt,
  socketedCrystalIds: z.array(z.string()),
  legendaryPotential: NonNegInt,
  relicId: z.string().nullable(),
});

const ShopEquipmentOfferSchema = z.object({
  offerId: z.string().min(1),
  price: z.number().int().positive(),
  sold: z.boolean(),
  instance: EquipmentInstanceSchema,
});

const PlayerStateV5Schema = PlayerStateV3Schema.extend({
  forgeDust: NonNegInt,
  nextEquipmentSeq: z.number().int().min(1),
  equippedInstances: EquippedSlotsSchema,
  equipmentInstances: z.record(z.string(), EquipmentInstanceSchema),
  bagEquipmentInstanceIds: z.array(z.string().min(1)),
  unlockedAspects: z.record(z.string(), z.number()),
});

const NarrativeMemoryStateSchema = z.object({
  lastTemplateIndices: z.record(z.string(), NonNegInt),
  latestTavernGossip: z.string().nullable(),
  latestVictoryNarrative: z.string().nullable(),
});

const WorldStateSchema = z.object({
  day: z.number().int().min(1),
  hour: z.number().int().min(0).max(23),
  currentNodeId: z.string().min(1),
  edgeStatuses: z.record(z.string(), z.enum(['OPEN', 'HAZARD', 'BLOCKED'])),
  shopDailyPurchased: z.object({
    day: z.number().int().min(1),
    materials: z.record(z.string(), NonNegInt),
    consumables: z.record(z.string(), NonNegInt),
  }),
  nodeDailyGatherCounts: z.record(z.string(), NonNegInt).optional(),
  dailyWildChestClaimedCount: NonNegInt.optional(),
});

const QuestProgressStateSchema = z.object({
  questId: z.string().min(1),
  status: z.enum(['LOCKED', 'AVAILABLE', 'ACTIVE', 'READY', 'COMPLETED', 'EXPIRED']),
  killProgress: z.record(z.string(), NonNegInt),
  completedCount: NonNegInt,
});

const MonsterCodexProgressSchema = z.object({
  monsterId: z.string().min(1),
  encountered: z.boolean(),
  encounters: NonNegInt,
  kills: NonNegInt,
  samplesSubmitted: NonNegInt,
});

const GameLogEntrySchema = z.object({
  id: NonNegInt,
  day: z.number().int().min(1),
  hour: z.number().int().min(0).max(23),
  type: z.string().min(1),
  actor: z.enum(['PLAYER', 'ENEMY', 'DOMAIN', 'SYSTEM']),
  message: z.string(),
});

const EcologyDensitySchema = z.object({
  prey: z.number().min(0).max(100),
  predator: z.number().min(0).max(100),
  apex: z.number().min(0).max(100),
  lord: z.number().min(0).max(100),
});

const RegionActiveEventSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['ROAD_BLOCKADE', 'PREDATOR_SPILLOVER', 'APEX_AWAKENING', 'BOUNTIFUL_HARVEST']),
  regionId: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  startedDay: z.number().int().min(1),
  affectedEdgeId: z.string().nullable(),
  roadStatus: z.enum(['OPEN', 'HAZARD', 'BLOCKED']).nullable(),
  priority: z.number().int().min(0),
  remainingDays: z.number().int().min(0).nullable(),
  spilloverDays: NonNegInt,
  clearedKills: NonNegInt,
  clearTargetKills: NonNegInt,
});

const RegionEcologyStateSchema = z.object({
  regionId: z.string().min(1),
  density: EcologyDensitySchema,
  activeEvent: RegionActiveEventSchema.nullable(),
  queuedEvents: z.array(RegionActiveEventSchema),
  eliteRespawnDaysLeft: z.record(z.string(), NonNegInt),
  roadRecoveryDaysLeft: NonNegInt,
  bountifulDaysLeft: NonNegInt,
});

const MaterialMarketStateSchema = z.object({
  materialId: z.string().min(1),
  currentPrice: z.number().int().min(1),
  previousPrice: z.number().int().min(1),
  multiplier: z.number().positive(),
  supplyFactor: z.number().positive(),
  eventMultiplier: z.number().positive(),
  trend: z.enum(['UP', 'DOWN', 'FLAT']),
  changeFromBasePct: z.number(),
  changeFromYesterdayPct: z.number(),
  blockaded: z.boolean(),
  hazard: z.boolean(),
});

const MarketStateSchema = z.object({
  lastUpdatedDay: z.number().int().min(1),
  materials: z.record(z.string(), MaterialMarketStateSchema),
  materialStock: z.record(z.string(), NonNegInt),
  consumableStock: z.record(z.string(), NonNegInt),
  dailyEquipmentOffers: z.array(ShopEquipmentOfferSchema).optional(),
  mysteryBoxRemaining: NonNegInt.optional(),
});

const EcologyBriefingItemSchema = z.object({
  id: z.string().min(1),
  day: z.number().int().min(1),
  regionId: z.string().min(1),
  regionName: z.string().min(1),
  severity: z.enum(['INFO', 'WARN', 'DANGER', 'BOUNTY']),
  tag: z.string().min(1),
  text: z.string().min(1),
});

export const GameStateV1Schema = z.object({
  schemaVersion: z.literal(1),
  player: PlayerStateV2Schema,
  world: WorldStateSchema,
  quests: z.record(z.string(), QuestProgressStateSchema),
  reputation: z.record(z.string(), NonNegInt),
  codex: z.record(z.string(), MonsterCodexProgressSchema),
  pityTracker: z.record(z.string(), NonNegInt),
  rng: RngStateSchema,
  activeCombat: z.any().nullable(),
  lastCombatLoot: z.any().nullable(),
  nextLogId: z.number().int().min(1),
  logs: z.array(GameLogEntrySchema),
});

export const GameStateV2Schema = z.object({
  schemaVersion: z.literal(2),
  player: PlayerStateV2Schema,
  world: WorldStateSchema,
  ecology: z.record(z.string(), RegionEcologyStateSchema),
  market: MarketStateSchema,
  dailyBriefings: z.array(EcologyBriefingItemSchema),
  quests: z.record(z.string(), QuestProgressStateSchema),
  reputation: z.record(z.string(), NonNegInt),
  codex: z.record(z.string(), MonsterCodexProgressSchema),
  pityTracker: z.record(z.string(), NonNegInt),
  rng: RngStateSchema,
  activeCombat: z.any().nullable(),
  lastCombatLoot: z.any().nullable(),
  nextLogId: z.number().int().min(1),
  logs: z.array(GameLogEntrySchema),
});

export const GameStateV3Schema = z.object({
  schemaVersion: z.literal(3),
  player: PlayerStateV3Schema,
  world: WorldStateSchema,
  ecology: z.record(z.string(), RegionEcologyStateSchema),
  market: MarketStateSchema,
  dailyBriefings: z.array(EcologyBriefingItemSchema),
  narrative: NarrativeMemoryStateSchema,
  quests: z.record(z.string(), QuestProgressStateSchema),
  reputation: z.record(z.string(), NonNegInt),
  codex: z.record(z.string(), MonsterCodexProgressSchema),
  pityTracker: z.record(z.string(), NonNegInt),
  rng: RngStateSchema,
  activeCombat: z.any().nullable(),
  lastCombatLoot: z.any().nullable(),
  nextLogId: z.number().int().min(1),
  logs: z.array(GameLogEntrySchema),
});

export const NpcBondProgressSchema = z.object({
  affinity: NonNegInt,
  unlockedSecretIndices: z.array(NonNegInt),
});

export const StoryProgressStateSchema = z.object({
  unlockedChapterIds: z.array(z.string().min(1)),
  completedChapterIds: z.array(z.string().min(1)),
  choicesMade: z.record(z.string(), z.string().min(1)),
});

export const ActiveCompanionStateSchema = z.object({
  companionId: z.string().min(1),
  remainingDays: NonNegInt,
  hiredOnDay: z.number().int().min(1),
});

export const PendingWildEventStateSchema = z.object({
  eventId: z.string().min(1),
  nodeId: z.string().min(1),
  triggeredDay: z.number().int().min(1),
});

const CombatEnchantEffectSchema = z.object({
  basicAttackArmorBreak: NonNegInt.optional(),
  applyDotDamage: NonNegInt.optional(),
  applyDotTurns: NonNegInt.optional(),
  basicAttackEtherRestore: NonNegInt.optional(),
});

const ActiveChantSchema = z.object({
  skillId: z.string().min(1),
  skillName: z.string().min(1),
  remainingTurns: NonNegInt,
});

const ActiveEnchantSchema = z.object({
  skillId: z.string().min(1),
  skillName: z.string().min(1),
  remainingTurns: NonNegInt,
  effect: CombatEnchantEffectSchema,
  justApplied: z.boolean(),
});

const ActiveCounterStanceSchema = z.object({
  skillId: z.string().min(1),
  skillName: z.string().min(1),
  damageReduction: z.number().min(0).max(1),
  counterMultiplier: z.number().min(0),
});

const ActiveDomainSchema = z.object({
  skillId: z.string().min(1),
  skillName: z.string().min(1),
  remainingTurns: NonNegInt,
  effect: z.object({
    enemyActionFixedDamage: z.number().min(0).optional(),
    turnStartShieldGain: z.number().min(0).optional(),
  }),
});

const ActiveConstructSchema = z.object({
  skillId: z.string().min(1),
  skillName: z.string().min(1),
  remainingTurns: NonNegInt,
  damageMultiplier: z.number().min(0),
});

const ActiveDotSchema = z.object({
  sourceSkillId: z.string().min(1),
  sourceName: z.string().min(1),
  damagePerTurn: z.number().min(0),
  remainingTurns: NonNegInt,
});

const CombatRolledModifiersSchema = z.object({
  critChanceBonus: z.number(),
  critDamageBonus: z.number(),
  armorBreakBonus: z.number(),
  lifestealRatio: z.number(),
  damageReductionRatio: z.number(),
  shieldPowerRatio: z.number(),
  brokenDamageBonus: z.number(),
});

const PlayerCombatStateSchema = z.object({
  classId: z.string().min(1),
  className: z.string().min(1),
  level: z.number().int().min(1),
  hp: NonNegInt,
  maxHp: z.number().int().min(1),
  ether: NonNegInt,
  maxEther: z.number().int().min(1),
  shield: NonNegInt,
  atk: z.number().min(0),
  matk: z.number().min(0),
  def: z.number().min(0),
  spd: z.number().min(0),
  etherRegenPerTurn: z.number(),
  copper: NonNegInt,
  equippedIds: z.array(z.string()),
  affixIds: z.array(z.string()),
  rolledModifiers: CombatRolledModifiersSchema.optional(),
  passives: z.array(z.record(z.string(), z.unknown())),
  consumables: z.record(z.string(), NonNegInt),
  reagents: z.record(z.string(), NonNegInt),
  chanting: ActiveChantSchema.nullable(),
  enchant: ActiveEnchantSchema.nullable(),
  counterStance: ActiveCounterStanceSchema.nullable(),
  corrodedTurns: NonNegInt,
  corrodedJustApplied: z.boolean(),
  acidResistCharges: NonNegInt,
  openingCritAvailable: z.boolean(),
  rescueCostDiscountRatio: z.number().min(0).max(1).optional(),
});

const EnemyCombatStateSchema = z.object({
  monsterId: z.string().min(1),
  name: z.string().min(1),
  nicheLabel: z.string().min(1),
  hp: NonNegInt,
  maxHp: z.number().int().min(1),
  atk: z.number().min(0),
  def: z.number().min(0),
  spd: z.number().min(0),
  armorStacks: NonNegInt,
  initialArmorStacks: NonNegInt,
  brokenTurns: NonNegInt,
  brokenJustApplied: z.boolean(),
  burrowed: z.boolean(),
  isCharged: z.boolean(),
  chargedInterruptible: z.boolean(),
  dot: ActiveDotSchema.nullable(),
  intentIndex: NonNegInt,
  intentUseCounts: z.record(z.string(), NonNegInt).optional(),
  intentCooldowns: z.record(z.string(), NonNegInt).optional(),
  fled: z.boolean().optional(),
  wasBreakKilled: z.boolean().optional(),
});

const EnemyIntentPreviewSchema = z.object({
  intentId: z.string().min(1),
  label: z.string().min(1),
  type: z.enum(['ATTACK', 'HEAVY_ATTACK', 'DEBUFF_ATTACK', 'CHARGE', 'HEAL', 'BUFF_ARMOR', 'BURROW']),
  estimatedDamage: z.number().nullable(),
  isPhysical: z.boolean(),
  armorGain: z.number().nullable(),
  healAmount: z.number().nullable(),
  debuff: z.string().nullable(),
  interruptible: z.boolean(),
  fleeWarning: z.boolean(),
  summaryText: z.string(),
});

const DefeatRescueOutcomeSchema = z.object({
  rescueFactionId: z.string().min(1),
  returnNodeId: z.string().min(1),
  copperBefore: NonNegInt,
  copperLost: NonNegInt,
  copperAfter: NonNegInt,
  restoredHp: NonNegInt,
  restoredEther: NonNegInt,
  lostEquipment: z.literal(false),
  lostInventoryMaterials: z.literal(false),
  summary: z.string(),
});

const CombatFactEventSchema = z.object({
  turn: NonNegInt,
  type: z.string().min(1),
  actor: z.enum(['PLAYER', 'ENEMY', 'DOMAIN', 'SYSTEM']),
  message: z.string(),
  payload: z.record(z.string(), z.unknown()),
});

export const CombatStateSchema = z.object({
  turn: z.number().int().min(1),
  status: z.enum(['ONGOING', 'VICTORY', 'DEFEAT', 'ENEMY_FLED']),
  player: PlayerCombatStateSchema,
  enemy: EnemyCombatStateSchema,
  enemies: z.array(EnemyCombatStateSchema).min(1).optional(),
  nextEnemyIntent: EnemyIntentPreviewSchema.nullable(),
  nextEnemyIntents: z.array(EnemyIntentPreviewSchema.nullable()).optional(),
  selectedTargetIndex: NonNegInt.optional(),
  companionId: z.string().min(1).nullable().optional(),
  activeDomain: ActiveDomainSchema.nullable(),
  activeConstruct: ActiveConstructSchema.nullable().optional(),
  triggeredBreakKill: z.boolean(),
  totalBreaksTriggered: NonNegInt,
  defeatRescue: DefeatRescueOutcomeSchema.nullable(),
  isNightAmbush: z.boolean().optional(),
  log: z.array(CombatFactEventSchema),
});

export const GameStateV4Schema = GameStateV3Schema.extend({
  schemaVersion: z.literal(4),
  npcBonds: z.record(z.string(), NpcBondProgressSchema),
  story: StoryProgressStateSchema,
  activeCompanion: ActiveCompanionStateSchema.nullable(),
  pendingWildEvent: PendingWildEventStateSchema.nullable(),
  visitedNodeIds: z.array(z.string().min(1)),
});

export const GameStateV5Schema = GameStateV4Schema.extend({
  schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
  player: PlayerStateV5Schema,
  activeCombat: CombatStateSchema.nullable(),
});

type GameStateV1 = z.infer<typeof GameStateV1Schema>;
type GameStateV2 = z.infer<typeof GameStateV2Schema>;
type GameStateV3 = z.infer<typeof GameStateV3Schema>;
type GameStateV4 = z.infer<typeof GameStateV4Schema>;

/**
 * 将 M3 旧存档（v1）安全迁移至 M4（v2）：
 * - 补齐两片野外区域的默认生态状态表
 * - 补齐当前日动态行市状态并保留当日已购限额扣减后的剩余库存
 * - 生成当日初始《每日生态简报》
 */
export function migrateV1toV2(v1: GameStateV1): GameStateV2 {
  const ecology = createInitialEcologyState();
  const baseMarket = createInitialMarketState(v1.world.day);

  const materialStock: Record<string, number> = { ...baseMarket.materialStock };
  const consumableStock: Record<string, number> = { ...baseMarket.consumableStock };

  if (v1.world.shopDailyPurchased.day === v1.world.day) {
    for (const entry of MARKET_RULES_DATA.shopDailyStock.materials) {
      const bought = Math.max(0, Math.floor(v1.world.shopDailyPurchased.materials[entry.materialId] ?? 0));
      materialStock[entry.materialId] = Math.max(0, entry.dailyLimit - bought);
    }
    for (const entry of MARKET_RULES_DATA.shopDailyStock.consumables) {
      const bought = Math.max(
        0,
        Math.floor(v1.world.shopDailyPurchased.consumables[entry.consumableId] ?? 0),
      );
      consumableStock[entry.consumableId] = Math.max(0, entry.dailyLimit - bought);
    }
  }

  const market = {
    ...baseMarket,
    materialStock,
    consumableStock,
  };

  const dailyBriefings = generateDailyEcologyBriefings({
    world: v1.world,
    ecology,
    market,
  });

  return {
    ...v1,
    schemaVersion: 2,
    ecology: ecology as unknown as GameStateV2['ecology'],
    market: market as unknown as GameStateV2['market'],
    dailyBriefings: dailyBriefings as unknown as GameStateV2['dailyBriefings'],
  };
}

/**
 * 将 M4 旧存档（v2）无损迁移至 M5（v3）：
 * - 补齐角色二转记录字段（promotedFromClassId / promotedOnDay）
 * - 补齐本地模板防重复记忆与酒馆/胜利叙事缓存（narrative）
 * - 完整保留既有生态丰饶期、商路、行市、声望、图鉴与委托进度
 */
export function migrateV2toV3(v2: GameStateV2): GameStateV3 {
  let inferredParent: string | null = null;
  try {
    const cls = getClassById(v2.player.classId);
    if (cls.tier === 2 && cls.parentClassId) {
      inferredParent = cls.parentClassId;
    }
  } catch {
    inferredParent = null;
  }

  return {
    ...(v2 as unknown as Omit<GameStateV3, 'schemaVersion' | 'player' | 'narrative'>),
    schemaVersion: 3,
    player: {
      ...v2.player,
      promotedFromClassId: inferredParent,
      promotedOnDay: null,
    },
    narrative: createInitialNarrativeMemory(),
  };
}

/**
 * 将 M6 旧存档（v3）无损迁移至 Froststar E1（v4）：
 * - 补齐 6 位核心 NPC 羁绊进度（npcBonds）
 * - 补齐 5 幕主线编年史进度（story）及已造访节点记录（visitedNodeIds）
 * - 补齐酒馆同行佣兵与野外事件挂起字段（activeCompanion / pendingWildEvent）
 */
export function migrateV3toV4(v3: GameStateV3): GameStateV4 {
  const visitedNodeIds = Array.from(new Set(['town_greythorn', v3.world.currentNodeId]));
  const baseV4 = {
    ...(v3 as unknown as Omit<
      GameStateV4,
      | 'schemaVersion'
      | 'npcBonds'
      | 'story'
      | 'activeCompanion'
      | 'pendingWildEvent'
      | 'visitedNodeIds'
    >),
    schemaVersion: 4 as const,
    npcBonds: createInitialNpcBonds(),
    story: createInitialStoryState(),
    activeCompanion: null,
    pendingWildEvent: null,
    visitedNodeIds,
  };
  return syncStoryUnlocks(baseV4 as unknown as GameState, { appendToLogs: false })
    .state as unknown as GameStateV4;
}

/**
 * 将 v4 旧存档无损迁移至 v5（独立装备实例 + 品阶词条 + 锻造星尘 + 商行每日精选货架）：
 * - 将旧版 player.equipped 与 player.inventory.equipment 全部转换为标准 COMMON 实例
 * - 初始化 forgeDust、unlockedAspects 与每日精选货架/盲盒，零丢失任何旧装备或进度
 */
export function migrateV4toV5(v4: GameStateV4): GameState {
  let seq = 1;
  const instances: Record<string, EquipmentInstance> = {};
  const equippedInstances: { WEAPON: string | null; ARMOR: string | null; ACCESSORY: string | null } = {
    WEAPON: null,
    ARMOR: null,
    ACCESSORY: null,
  };
  const bagIds: string[] = [];

  for (const slot of ['WEAPON', 'ARMOR', 'ACCESSORY'] as const) {
    const tplId = v4.player.equipped[slot];
    if (tplId && hasEquipment(tplId)) {
      const instId = makeEquipmentInstanceId(seq);
      seq += 1;
      instances[instId] = createFixedEquipmentInstance({
        instanceId: instId,
        templateId: tplId,
        rarity: 'COMMON',
        source: 'MIGRATED',
      });
      equippedInstances[slot] = instId;
    }
  }

  for (const [tplId, rawQty] of Object.entries(v4.player.inventory.equipment)) {
    const qty = Math.max(0, Math.floor(rawQty));
    if (qty <= 0 || !hasEquipment(tplId)) continue;
    for (let i = 0; i < qty; i += 1) {
      const instId = makeEquipmentInstanceId(seq);
      seq += 1;
      instances[instId] = createFixedEquipmentInstance({
        instanceId: instId,
        templateId: tplId,
        rarity: 'COMMON',
        source: 'MIGRATED',
      });
      bagIds.push(instId);
    }
  }

  const migratedPlayer = syncPlayerEquipmentMirrors({
    ...(v4.player as unknown as GameState['player']),
    forgeDust: 0,
    nextEquipmentSeq: seq,
    equippedInstances,
    equipmentInstances: instances,
    bagEquipmentInstanceIds: bagIds,
    unlockedAspects: {},
  });

  const existingOffers = v4.market.dailyEquipmentOffers;
  const maxTier = resolveUnlockedEquipmentTier({
    player: migratedPlayer,
    visitedNodeIds: v4.visitedNodeIds,
  });
  const [generatedOffers] = existingOffers && existingOffers.length > 0
    ? [existingOffers]
    : generateDailyShopEquipmentOffers(
        v4.world.day,
        maxTier,
        migratedPlayer.classId,
        createRngState(`kalain-migrate-shop-d${v4.world.day}-${migratedPlayer.classId}`),
      );

  const migratedMarket = {
    ...v4.market,
    dailyEquipmentOffers: generatedOffers,
    mysteryBoxRemaining:
      v4.market.mysteryBoxRemaining ?? RARITY_RULES_DATA.shopMysteryBoxDailyLimit,
  };

  return {
    ...(v4 as unknown as Omit<GameState, 'schemaVersion' | 'player' | 'market'>),
    schemaVersion: CURRENT_SCHEMA_VERSION,
    player: migratedPlayer,
    market: migratedMarket as unknown as GameState['market'],
  };
}

export const SaveExportEnvelopeSchema = z.object({
  format: z.literal('kalain-rpg-save'),
  schemaVersion: z.number().int().min(1),
  exportedAt: z.string().min(1),
  checksum: z.string().regex(/^[a-f0-9]{64}$/i, '无效的 SHA-256 校验和格式'),
  state: z.unknown(),
});

export type SaveExportEnvelope = z.infer<typeof SaveExportEnvelopeSchema>;

/**
 * 使用 Web Crypto API 计算 UTF-8 字符串的 SHA-256 十六进制摘要。
 */
export async function computeSha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * 存档版本迁移器入口：
 * 支持 v1 -> v2 -> v3 -> v4 -> v5 链式安全无损迁移，并通过 v5 Zod Schema 强校验。
 */
const VALID_CLASS_IDS = new Set(CLASSES_DATA.map((c) => c.id));
const VALID_NODE_IDS = new Set(NODES_DATA.map((n) => n.id));
const VALID_MATERIAL_IDS = new Set(MATERIALS_DATA.map((m) => m.id));
const VALID_CONSUMABLE_IDS = new Set(CONSUMABLES_DATA.map((c) => c.id));
const VALID_MONSTER_IDS = new Set(MONSTERS_DATA.map((m) => m.id));
const VALID_QUEST_IDS = new Set(QUESTS_DATA.map((q) => q.id));
const VALID_WILD_EVENT_IDS = new Set(WILD_EVENTS_DATA.map((e) => e.id));
const VALID_COMPANION_IDS = new Set(COMPANIONS_DATA.map((c) => c.id));
const VALID_STORY_CHAPTER_IDS = new Set(STORY_CHAPTERS_DATA.map((ch) => ch.id));
const VALID_SKILL_IDS = new Set(SKILLS_DATA.map((s) => s.id));
const VALID_COMBAT_STATUSES = new Set(['ONGOING', 'VICTORY', 'DEFEAT', 'ENEMY_FLED']);
const MAX_SAFE_COPPER = 100_000_000;

/**
 * 存档语义与数据真源引用完整性校验：
 * 拦截手改/版本漂移导致的幽灵 ID、越界属性、损坏战斗快照与孤儿装备实例，防止渲染层白屏崩溃。
 */
function validateGameStateSemantics(state: GameState): void {
  const { player, world } = state;

  if (!VALID_CLASS_IDS.has(player.classId)) {
    throw new Error(`存档语义校验失败（player.classId）：未知职业 ID「${player.classId}」。`);
  }
  if (player.promotedFromClassId !== null && !VALID_CLASS_IDS.has(player.promotedFromClassId)) {
    throw new Error(`存档语义校验失败（player.promotedFromClassId）：未知原职业 ID「${player.promotedFromClassId}」。`);
  }

  const growthTable = getClassGrowthTable(player.classId);
  const maxLevel = growthTable[growthTable.length - 1]?.level ?? 10;
  if (player.level < 1 || player.level > maxLevel) {
    throw new Error(`存档语义校验失败（player.level）：等级 ${player.level} 超出合法区间 [1, ${maxLevel}]。`);
  }

  if (!Number.isSafeInteger(player.copper) || player.copper < 0 || player.copper > MAX_SAFE_COPPER) {
    throw new Error(`存档语义校验失败（player.copper）：铜币数值 ${player.copper} 超出合法上限。`);
  }

  if (!VALID_NODE_IDS.has(world.currentNodeId)) {
    throw new Error(`存档语义校验失败（world.currentNodeId）：未知节点 ID「${world.currentNodeId}」。`);
  }
  for (const nodeId of state.visitedNodeIds) {
    if (!VALID_NODE_IDS.has(nodeId)) {
      throw new Error(`存档语义校验失败（visitedNodeIds）：包含未知节点 ID「${nodeId}」。`);
    }
  }

  for (const matId of Object.keys(player.inventory.materials)) {
    if (!VALID_MATERIAL_IDS.has(matId)) {
      throw new Error(`存档语义校验失败（player.inventory.materials）：未知材料 ID「${matId}」。`);
    }
  }
  for (const consId of Object.keys(player.inventory.consumables)) {
    if (!VALID_CONSUMABLE_IDS.has(consId)) {
      throw new Error(`存档语义校验失败（player.inventory.consumables）：未知消耗品 ID「${consId}」。`);
    }
  }

  const instances = player.equipmentInstances ?? {};
  for (const [instId, inst] of Object.entries(instances)) {
    if (inst.instanceId !== instId) {
      throw new Error(`存档语义校验失败（player.equipmentInstances）：键「${instId}」与实例 ID 不一致。`);
    }
    if (!hasEquipment(inst.templateId)) {
      throw new Error(`存档语义校验失败（player.equipmentInstances.${instId}）：未知装备模板「${inst.templateId}」。`);
    }
  }

  const seenBag = new Set<string>();
  for (const bagId of player.bagEquipmentInstanceIds ?? []) {
    if (seenBag.has(bagId)) {
      throw new Error(`存档语义校验失败（player.bagEquipmentInstanceIds）：存在重复实例「${bagId}」。`);
    }
    if (!instances[bagId]) {
      throw new Error(`存档语义校验失败（player.bagEquipmentInstanceIds）：指向不存在的装备实例「${bagId}」。`);
    }
    seenBag.add(bagId);
  }
  for (const [slot, eqInstId] of Object.entries(player.equippedInstances ?? {})) {
    if (!eqInstId) continue;
    if (!instances[eqInstId]) {
      throw new Error(`存档语义校验失败（player.equippedInstances.${slot}）：指向不存在的装备实例「${eqInstId}」。`);
    }
    if (seenBag.has(eqInstId)) {
      throw new Error(`存档语义校验失败（player.equippedInstances.${slot}）：实例「${eqInstId}」同时出现在背包与已穿戴槽位。`);
    }
  }

  const computedStats = computePlayerStats(player.classId, player.level, getEquippedInstanceList(player));
  if (player.hp > computedStats.maxHp) {
    throw new Error(`存档语义校验失败（player.hp）：当前生命 ${player.hp} 超过角色上限 ${computedStats.maxHp}。`);
  }
  if (player.ether > computedStats.maxEther) {
    throw new Error(`存档语义校验失败（player.ether）：当前星素 ${player.ether} 超过角色上限 ${computedStats.maxEther}。`);
  }
  if (player.stamina !== undefined && player.maxStamina !== undefined && player.stamina > player.maxStamina) {
    throw new Error(`存档语义校验失败（player.stamina）：当前精力 ${player.stamina} 超过上限 ${player.maxStamina}。`);
  }

  for (const questId of Object.keys(state.quests)) {
    if (!VALID_QUEST_IDS.has(questId)) {
      throw new Error(`存档语义校验失败（quests）：未知委托 ID「${questId}」。`);
    }
  }

  if (state.pendingWildEvent) {
    if (!VALID_WILD_EVENT_IDS.has(state.pendingWildEvent.eventId)) {
      throw new Error(`存档语义校验失败（pendingWildEvent.eventId）：未知奇遇 ID「${state.pendingWildEvent.eventId}」。`);
    }
    if (!VALID_NODE_IDS.has(state.pendingWildEvent.nodeId)) {
      throw new Error(`存档语义校验失败（pendingWildEvent.nodeId）：未知节点 ID「${state.pendingWildEvent.nodeId}」。`);
    }
  }

  if (state.activeCompanion && !VALID_COMPANION_IDS.has(state.activeCompanion.companionId)) {
    throw new Error(`存档语义校验失败（activeCompanion.companionId）：未知同伴 ID「${state.activeCompanion.companionId}」。`);
  }

  for (const chId of [
    ...state.story.unlockedChapterIds,
    ...state.story.completedChapterIds,
    ...Object.keys(state.story.choicesMade),
  ]) {
    if (!VALID_STORY_CHAPTER_IDS.has(chId)) {
      throw new Error(`存档语义校验失败（story）：未知主线章节 ID「${chId}」。`);
    }
  }

  if (state.activeCombat !== null) {
    const c = state.activeCombat;
    if (!VALID_COMBAT_STATUSES.has(c.status) || !Number.isInteger(c.turn) || c.turn < 1) {
      throw new Error('存档语义校验失败（activeCombat）：战斗状态或回合数不合法。');
    }
    if (!VALID_CLASS_IDS.has(c.player.classId)) {
      throw new Error(`存档语义校验失败（activeCombat.player.classId）：未知职业 ID「${c.player.classId}」。`);
    }
    if (c.player.hp > c.player.maxHp || c.player.ether > c.player.maxEther) {
      throw new Error('存档语义校验失败（activeCombat.player）：战斗内生命或星素超过上限。');
    }
    if (c.player.chanting && !VALID_SKILL_IDS.has(c.player.chanting.skillId)) {
      throw new Error(`存档语义校验失败（activeCombat.player.chanting）：未知技能「${c.player.chanting.skillId}」。`);
    }
    if (c.player.enchant && !VALID_SKILL_IDS.has(c.player.enchant.skillId)) {
      throw new Error(`存档语义校验失败（activeCombat.player.enchant）：未知技能「${c.player.enchant.skillId}」。`);
    }
    if (c.player.counterStance && !VALID_SKILL_IDS.has(c.player.counterStance.skillId)) {
      throw new Error(`存档语义校验失败（activeCombat.player.counterStance）：未知技能「${c.player.counterStance.skillId}」。`);
    }
    if (!VALID_MONSTER_IDS.has(c.enemy.monsterId) || c.enemy.hp > c.enemy.maxHp) {
      throw new Error(`存档语义校验失败（activeCombat.enemy）：魔物「${c.enemy.monsterId}」异常或血量越界。`);
    }
    if (c.enemies !== undefined) {
      if (c.enemies.length === 0) {
        throw new Error('存档语义校验失败（activeCombat.enemies）：敌方列表不可为空数组。');
      }
      for (const foe of c.enemies) {
        if (!VALID_MONSTER_IDS.has(foe.monsterId) || foe.hp > foe.maxHp) {
          throw new Error(`存档语义校验失败（activeCombat.enemies）：魔物「${foe.monsterId}」异常或血量越界。`);
        }
      }
      if (c.selectedTargetIndex !== undefined && c.selectedTargetIndex >= c.enemies.length) {
        throw new Error('存档语义校验失败（activeCombat.selectedTargetIndex）：选中目标索引越界。');
      }
      if (c.nextEnemyIntents !== undefined && c.nextEnemyIntents.length !== c.enemies.length) {
        throw new Error('存档语义校验失败（activeCombat.nextEnemyIntents）：意图数组长度与敌人数量不一致。');
      }
    }
    if (c.activeDomain && !VALID_SKILL_IDS.has(c.activeDomain.skillId)) {
      throw new Error(`存档语义校验失败（activeCombat.activeDomain）：未知领域技能「${c.activeDomain.skillId}」。`);
    }
    if (c.activeConstruct && !VALID_SKILL_IDS.has(c.activeConstruct.skillId)) {
      throw new Error(`存档语义校验失败（activeCombat.activeConstruct）：未知构装技能「${c.activeConstruct.skillId}」。`);
    }
    if (c.companionId && !VALID_COMPANION_IDS.has(c.companionId)) {
      throw new Error(`存档语义校验失败（activeCombat.companionId）：未知同伴 ID「${c.companionId}」。`);
    }
    if (c.defeatRescue && !VALID_NODE_IDS.has(c.defeatRescue.returnNodeId)) {
      throw new Error(`存档语义校验失败（activeCombat.defeatRescue）：未知返回节点「${c.defeatRescue.returnNodeId}」。`);
    }
  }
}

export function migrateAndValidateGameState(raw: unknown): GameState {
  if (!raw || typeof raw !== 'object') {
    throw new Error('存档内容必须是合法 JSON 对象。');
  }
  const version = (raw as { schemaVersion?: unknown }).schemaVersion;

  let candidate: unknown = raw;
  if (version === 1) {
    const parsedV1 = GameStateV1Schema.safeParse(raw);
    if (!parsedV1.success) {
      const firstIssue = parsedV1.error.issues[0];
      throw new Error(
        `旧存档 v1 Schema 校验失败（${firstIssue?.path.join('.') || 'root'}）：${firstIssue?.message ?? '未知格式错误'}`,
      );
    }
    candidate = migrateV4toV5(migrateV3toV4(migrateV2toV3(migrateV1toV2(parsedV1.data))));
  } else if (version === 2) {
    const parsedV2 = GameStateV2Schema.safeParse(raw);
    if (!parsedV2.success) {
      const firstIssue = parsedV2.error.issues[0];
      throw new Error(
        `旧存档 v2 Schema 校验失败（${firstIssue?.path.join('.') || 'root'}）：${firstIssue?.message ?? '未知格式错误'}`,
      );
    }
    candidate = migrateV4toV5(migrateV3toV4(migrateV2toV3(parsedV2.data)));
  } else if (version === 3) {
    const parsedV3 = GameStateV3Schema.safeParse(raw);
    if (!parsedV3.success) {
      const firstIssue = parsedV3.error.issues[0];
      throw new Error(
        `旧存档 v3 Schema 校验失败（${firstIssue?.path.join('.') || 'root'}）：${firstIssue?.message ?? '未知格式错误'}`,
      );
    }
    candidate = migrateV4toV5(migrateV3toV4(parsedV3.data));
  } else if (version === 4) {
    const parsedV4 = GameStateV4Schema.safeParse(raw);
    if (!parsedV4.success) {
      const firstIssue = parsedV4.error.issues[0];
      throw new Error(
        `旧存档 v4 Schema 校验失败（${firstIssue?.path.join('.') || 'root'}）：${firstIssue?.message ?? '未知格式错误'}`,
      );
    }
    candidate = migrateV4toV5(parsedV4.data);
  } else if (version !== CURRENT_SCHEMA_VERSION) {
    throw new Error(
      `不支持的存档 schemaVersion: ${String(version)}（当前支持 v1/v2/v3/v4 迁移及 v${CURRENT_SCHEMA_VERSION}）。`,
    );
  }

  const parsedV5 = GameStateV5Schema.safeParse(candidate);
  if (!parsedV5.success) {
    const firstIssue = parsedV5.error.issues[0];
    throw new Error(
      `存档 Schema 校验失败（${firstIssue?.path.join('.') || 'root'}）：${firstIssue?.message ?? '未知格式错误'}`,
    );
  }
  const validated = parsedV5.data as unknown as GameState;
  validateGameStateSemantics(validated);
  return validated;
}

export interface DualSlotSaveResult {
  readonly ok: boolean;
  readonly checksum: string;
  readonly savedAt: string;
  readonly schemaVersion: number;
}

export type DualSlotLoadResult =
  | {
      readonly status: 'LOADED_ACTIVE';
      readonly state: GameState;
      readonly savedAt: string;
      readonly checksum: string;
    }
  | {
      readonly status: 'RECOVERED_FROM_BACKUP';
      readonly state: GameState;
      readonly savedAt: string;
      readonly checksum: string;
      readonly warning: string;
    }
  | {
      readonly status: 'EMPTY';
      readonly state: null;
    }
  | {
      readonly status: 'CORRUPTED';
      readonly state: null;
      readonly error: string;
    };

async function verifyAndDecodeSlotRecord(
  record: SaveSlotRecord | undefined,
): Promise<{ readonly ok: true; readonly state: GameState } | { readonly ok: false; readonly reason: string }> {
  if (!record) {
    return { ok: false, reason: '槽位为空' };
  }
  if (typeof record.payload !== 'string' || typeof record.checksum !== 'string') {
    return { ok: false, reason: '槽位缺少 payload 或 checksum 字段' };
  }

  const computed = await computeSha256Hex(record.payload);
  if (computed !== record.checksum) {
    return { ok: false, reason: `SHA-256 校验和不匹配（期望 ${record.checksum}，实算 ${computed}）` };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(record.payload);
  } catch {
    return { ok: false, reason: 'payload JSON 解析失败' };
  }

  try {
    const rawVersion = (parsedJson as { schemaVersion?: unknown })?.schemaVersion;
    if (record.schemaVersion !== rawVersion) {
      return { ok: false, reason: '槽位头 schemaVersion 与状态内 schemaVersion 不一致' };
    }
    const state = migrateAndValidateGameState(parsedJson);
    return { ok: true, state };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * 原子双槽写入：
 * 1. 先计算 SHA-256 校验和并写入 backup_slot
 * 2. 回读 backup_slot 复核 SHA-256 与载荷完全一致
 * 3. 校验通过后再覆写 active_slot，并记录事实事件日志
 */
export async function saveGameDualSlot(
  db: KalainDatabase,
  state: GameState,
  recentEvents: readonly FactEvent[] = [],
): Promise<DualSlotSaveResult> {
  // 先在内存中确认待写状态完全符合 Schema，防止将坏状态写入磁盘
  migrateAndValidateGameState(state);

  const payload = JSON.stringify(state);
  const checksum = await computeSha256Hex(payload);
  const savedAt = new Date().toISOString();

  const backupRecord: SaveSlotRecord = {
    slot: 'backup_slot',
    schemaVersion: state.schemaVersion,
    savedAt,
    checksum,
    payload,
  };

  // 第一步：写入 backup_slot
  await db.saves.put(backupRecord);

  // 第二步：回读并复核 backup_slot 完整性
  const persistedBackup = await db.saves.get('backup_slot');
  const verified = await verifyAndDecodeSlotRecord(persistedBackup);
  if (!verified.ok || persistedBackup?.checksum !== checksum) {
    throw new Error(
      `备份槽写入校验失败，已中止覆写主槽：${verified.ok ? '校验和不一致' : verified.reason}`,
    );
  }

  // 第三步：校验通过后覆写 active_slot
  const activeRecord: SaveSlotRecord = {
    slot: 'active_slot',
    schemaVersion: state.schemaVersion,
    savedAt,
    checksum,
    payload,
  };
  await db.saves.put(activeRecord);

  // 追加持久化事实日志（失败不阻塞存档主流程）
  if (recentEvents.length > 0) {
    const logRows = recentEvents.map((ev) => ({
      savedAt,
      day: state.world.day,
      hour: state.world.hour,
      type: ev.type,
      actor: ev.actor,
      message: ev.message,
    }));
    await db.factLogs.bulkAdd(logRows);
  }

  return {
    ok: true,
    checksum,
    savedAt,
    schemaVersion: state.schemaVersion,
  };
}

/**
 * 读取本地双槽存档：
 * - 优先校验并读取 active_slot
 * - 若 active_slot 损坏（JSON 破坏 / 校验和不匹配 / Schema 失败），自动回滚读取 backup_slot 并修复 active_slot
 */
export async function loadGameDualSlot(db: KalainDatabase): Promise<DualSlotLoadResult> {
  const activeRecord = await db.saves.get('active_slot');
  const backupRecord = await db.saves.get('backup_slot');

  if (!activeRecord && !backupRecord) {
    return { status: 'EMPTY', state: null };
  }

  const activeCheck = await verifyAndDecodeSlotRecord(activeRecord);
  if (activeCheck.ok && activeRecord) {
    return {
      status: 'LOADED_ACTIVE',
      state: activeCheck.state,
      savedAt: activeRecord.savedAt,
      checksum: activeRecord.checksum,
    };
  }

  // 主槽缺失或损坏 -> 回滚尝试 backup_slot
  const backupCheck = await verifyAndDecodeSlotRecord(backupRecord);
  if (backupCheck.ok && backupRecord) {
    // 自动修复主槽
    await db.saves.put({
      ...backupRecord,
      slot: 'active_slot',
    });
    return {
      status: 'RECOVERED_FROM_BACKUP',
      state: backupCheck.state,
      savedAt: backupRecord.savedAt,
      checksum: backupRecord.checksum,
      warning: `检测到主槽存档异常（${activeCheck.ok ? '未知原因' : activeCheck.reason}），已自动从备份槽完整恢复并修复主槽！`,
    };
  }

  return {
    status: 'CORRUPTED',
    state: null,
    error: `主槽与备份槽均校验失败（主槽：${activeCheck.ok ? 'OK' : activeCheck.reason}；备份槽：${backupCheck.ok ? 'OK' : backupCheck.reason}）。`,
  };
}

/**
 * 导出带 schemaVersion 与 SHA-256 校验和的标准 JSON 存档文件文本。
 */
export async function exportSaveToJson(state: GameState): Promise<string> {
  migrateAndValidateGameState(state);
  const canonicalPayload = JSON.stringify(state);
  const checksum = await computeSha256Hex(canonicalPayload);
  const envelope: SaveExportEnvelope = {
    format: 'kalain-rpg-save',
    schemaVersion: state.schemaVersion,
    exportedAt: new Date().toISOString(),
    checksum,
    state,
  };
  return JSON.stringify(envelope, null, 2);
}

/**
 * 校验并导入 JSON 存档文本，校验通过后通过原子双槽写入本地 IndexedDB。
 */
export async function importSaveFromJson(
  db: KalainDatabase,
  rawJson: string,
): Promise<
  | { readonly ok: true; readonly state: GameState; readonly checksum: string; readonly savedAt: string }
  | { readonly ok: false; readonly error: string }
> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: '导入失败：文件内容不是合法的 JSON。' };
  }

  const envelopeCheck = SaveExportEnvelopeSchema.safeParse(parsed);
  if (!envelopeCheck.success) {
    const issue = envelopeCheck.error.issues[0];
    return {
      ok: false,
      error: `导入失败：存档信封格式不正确（${issue?.path.join('.') || 'root'}：${issue?.message ?? '格式错误'}）。`,
    };
  }

  const envelope = envelopeCheck.data;
  const canonicalPayload = JSON.stringify(envelope.state);
  const computedChecksum = await computeSha256Hex(canonicalPayload);
  if (computedChecksum !== envelope.checksum) {
    return {
      ok: false,
      error: '导入失败：存档 SHA-256 校验和不匹配，文件可能已被篡改或截断。',
    };
  }

  let validatedState: GameState;
  try {
    validatedState = migrateAndValidateGameState(envelope.state);
  } catch (err) {
    return {
      ok: false,
      error: `导入失败：${err instanceof Error ? err.message : String(err)}`,
    };
  }

  const saved = await saveGameDualSlot(db, validatedState);
  return {
    ok: true,
    state: validatedState,
    checksum: saved.checksum,
    savedAt: saved.savedAt,
  };
}

export async function clearAllSaves(db: KalainDatabase): Promise<void> {
  await db.saves.clear();
  await db.factLogs.clear();
}
```

### [50] `src/state/gameStore.ts`

- **作用**：Zustand 全局响应式状态桥：序列化 persistQueue 防写竞争、分槽 aiSlotSeq 防异步串台、DEV 调试隔离与全游戏动作派发。
- **规模**：920 行 / 28514 字节

```ts
import { create } from 'zustand';
import {
  aiNarrator,
  buildEliteOrBossVictoryRequest,
  buildKeyQuestHandinRequest,
  buildMajorEcologyEventRequest,
  buildTavernGossipRequest,
  type AiBreakerSnapshot,
  type AiFaultSimulationMode,
  type AiKeyNodeIntent,
  type AiNarrationMood,
  type AiNarrationRequest,
} from '../ai/index.ts';
import {
  acceptQuest,
  advanceWorldDay,
  advanceWorldDays,
  batchSalvageEquipmentByRarity,
  buyConsumableFromShop,
  buyFeaturedEquipmentFromShop,
  buyMaterialFromShop,
  buyMysteryEquipmentBox,
  completeQuest,
  craftRecipe,
  createNewGameState,
  debugPreparePromotionExam,
  debugSimulatePredatorClearance,
  debugSimulatePredatorSurge,
  debugSimulatePreyCull,
  debugStartBossEncounter,
  dismissFinishedCombat,
  dispatchCombatAction,
  engageRoadBlockade,
  equipItem,
  exploreEncounter,
  formatInstanceDisplayName,
  gatherAtCurrentNode,
  getMonsterById,
  hireTavernCompanion,
  listenTavernGossip,
  promotePlayerClass,
  resolveStoryChoice,
  resolveWildEventChoice,
  restAtTavern,
  salvageEquipmentInstance,
  sellConsumableToShop,
  sellEquipmentToShop,
  sellMaterialToShop,
  toggleEquipmentLock,
  travelShortestPathToTown,
  travelToNode,
  unequipSlot,
  useExplorationConsumable,
  type CombatAction,
  type EngineActionOutcome,
  type EquipmentRarity,
  type EquipmentSlot,
  type FacilityId,
  type FactEvent,
  type GameState,
} from '../engine/index.ts';
import { kalainDb } from './db.ts';
import {
  clearAllSaves,
  exportSaveToJson,
  importSaveFromJson,
  loadGameDualSlot,
  saveGameDualSlot,
} from './saveManager.ts';

export interface UiNotice {
  readonly type: 'info' | 'success' | 'warning' | 'error';
  readonly text: string;
}

export interface SaveMetaState {
  readonly status: 'IDLE' | 'SAVING' | 'SAVED' | 'RECOVERED' | 'ERROR';
  readonly savedAt: string | null;
  readonly checksum: string | null;
  readonly message: string | null;
}

export interface AiNarrativeSlot {
  readonly intent: AiKeyNodeIntent;
  readonly source: 'DEEPSEEK' | 'LOCAL_FALLBACK' | 'PENDING';
  readonly speaker: string;
  readonly narrative: string;
  readonly mood: AiNarrationMood;
  readonly latencyMs: number;
  readonly fallbackReason?: string;
  readonly day: number;
}

export interface AiRuntimeSettings {
  readonly enabled: boolean;
  readonly apiKey: string;
  readonly simulateFault: AiFaultSimulationMode;
}

export interface AiNarrativeFeedState {
  readonly pendingIntent: AiKeyNodeIntent | null;
  readonly tavernGossip: AiNarrativeSlot | null;
  readonly questHandin: AiNarrativeSlot | null;
  readonly victoryNarrative: AiNarrativeSlot | null;
  readonly ecologyEvent: AiNarrativeSlot | null;
  readonly breaker: AiBreakerSnapshot;
}

const AI_CONFIG_STORAGE_KEY = 'kalain_m6_ai_config_v1';

function getSafeLocalStorage(): { getItem(k: string): string | null; setItem(k: string, v: string): void } | null {
  const g = globalThis as { localStorage?: { getItem(k: string): string | null; setItem(k: string, v: string): void } };
  return g.localStorage ?? null;
}

function readInitialAiSettings(): AiRuntimeSettings {
  const fallback: AiRuntimeSettings = {
    enabled: true,
    apiKey: '',
    simulateFault: 'NONE',
  };
  const storage = getSafeLocalStorage();
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(AI_CONFIG_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AiRuntimeSettings>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      simulateFault: 'NONE',
    };
  } catch {
    return fallback;
  }
}

function persistAiSettings(cfg: AiRuntimeSettings): void {
  const storage = getSafeLocalStorage();
  if (!storage) return;
  try {
    storage.setItem(
      AI_CONFIG_STORAGE_KEY,
      JSON.stringify({ enabled: cfg.enabled, apiKey: cfg.apiKey }),
    );
  } catch {
    // Ignore storage quota errors
  }
}

function createInitialAiFeed(): AiNarrativeFeedState {
  return {
    pendingIntent: null,
    tavernGossip: null,
    questHandin: null,
    victoryNarrative: null,
    ecologyEvent: null,
    breaker: aiNarrator.breaker.getSnapshot(),
  };
}

export interface GameStoreState {
  readonly hydrated: boolean;
  readonly gameState: GameState | null;
  readonly activeFacility: FacilityId;
  readonly showTrialArena: boolean;
  readonly showDebugDrawer: boolean;
  readonly notice: UiNotice | null;
  readonly saveMeta: SaveMetaState;
  readonly aiSettings: AiRuntimeSettings;
  readonly aiNarrative: AiNarrativeFeedState;

  hydrateFromStorage: () => Promise<void>;
  startNewGame: (playerName: string, classId: string, seed?: string) => Promise<void>;
  setActiveFacility: (facility: FacilityId) => void;
  setShowTrialArena: (show: boolean) => void;
  setShowDebugDrawer: (show: boolean) => void;
  clearNotice: () => void;

  // M6 DeepSeek 关键节点控制与熔断管理（绝不修改任何游戏数值）
  setAiEnabled: (enabled: boolean) => void;
  setDeepseekApiKey: (apiKey: string) => void;
  setAiSimulateFault: (mode: AiFaultSimulationMode) => void;
  resetAiBreaker: () => void;

  travel: (targetNodeId: string) => void;
  returnToTown: () => void;
  engageRoadBlockade: (edgeId: string) => void;
  gather: () => void;
  explore: () => void;
  combatAction: (action: CombatAction) => void;
  dismissCombat: () => void;
  craft: (recipeId: string) => void;
  equip: (idOrInstanceId: string) => void;
  unequip: (slot: EquipmentSlot) => void;
  toggleEquipmentLock: (instanceId: string) => void;
  salvageEquipment: (instanceId: string) => void;
  batchSalvageEquipment: (maxRarity?: Exclude<EquipmentRarity, 'LEGENDARY' | 'RELIC'>) => void;
  buyMaterial: (materialId: string, qty: number) => void;
  buyConsumable: (consumableId: string, qty: number) => void;
  buyFeaturedEquipment: (offerId: string) => void;
  buyMysteryBox: () => void;
  sellMaterial: (materialId: string, qty: number) => void;
  sellConsumable: (consumableId: string, qty: number) => void;
  sellEquipment: (idOrInstanceId: string, qty?: number) => void;
  acceptQuest: (questId: string) => void;
  completeQuest: (questId: string) => void;
  useConsumable: (consumableId: string) => void;
  restAtTavern: () => void;
  listenGossip: () => void;
  promoteClass: (targetClassId: string) => void;
  chooseStoryBranch: (chapterId: string, choiceId: string) => void;
  hireCompanion: (companionId: string) => void;
  resolveWildEvent: (choiceId: string) => void;

  // M4/M5/M6 世界日推进与制作人验收调试指令（纯引擎驱动）
  advanceDay: () => void;
  advanceDays: (days: number) => void;
  debugCullPrey: (regionId: string, kills?: number) => void;
  debugSurgePredator: (regionId: string) => void;
  debugClearPredators: (regionId: string, kills?: number) => void;
  debugPreparePromotion: () => void;
  debugStartBoss: () => void;

  exportSaveJson: () => Promise<string | null>;
  importSaveJson: (rawJson: string) => Promise<boolean>;
  resetSaveToNewGame: () => Promise<void>;
}

// 串行化持久化队列，避免高频连续点击时双槽写入竞态
let persistQueue: Promise<void> = Promise.resolve();
// 仅开发模式开放制作人调试动作，防止正式包被任意玩家触发调试刷资源
const IS_DEV_MODE = Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);

type AiSlotKey = 'tavernGossip' | 'questHandin' | 'victoryNarrative' | 'ecologyEvent';

// 按槽位独立递增序号，防止同节点连点乱序或切换/新建存档后旧响应串台覆盖
const aiSlotSeq: Record<AiSlotKey, number> = {
  tavernGossip: 0,
  questHandin: 0,
  victoryNarrative: 0,
  ecologyEvent: 0,
};

function invalidateAllAiRequests(): void {
  aiSlotSeq.tavernGossip += 1;
  aiSlotSeq.questHandin += 1;
  aiSlotSeq.victoryNarrative += 1;
  aiSlotSeq.ecologyEvent += 1;
}

function enqueuePersist(
  nextState: GameState,
  events: readonly FactEvent[],
  set: (partial: Partial<GameStoreState>) => void,
): Promise<void> {
  set({
    saveMeta: {
      status: 'SAVING',
      savedAt: null,
      checksum: null,
      message: '正在写入双槽存档…',
    },
  });

  const task = persistQueue
    .catch(() => undefined)
    .then(async () => {
      try {
        const res = await saveGameDualSlot(kalainDb, nextState, events);
        set({
          saveMeta: {
            status: 'SAVED',
            savedAt: res.savedAt,
            checksum: res.checksum,
            message: `已自动双槽存档（校验 ${res.checksum.slice(0, 8)}）`,
          },
        });
      } catch (err) {
        set({
          saveMeta: {
            status: 'ERROR',
            savedAt: null,
            checksum: null,
            message: `自动存档失败：${err instanceof Error ? err.message : String(err)}`,
          },
        });
      }
    });

  persistQueue = task;
  return task;
}

export const useGameStore = create<GameStoreState>((set, get) => {
  const triggerKeyNodeNarration = (
    slotKey: AiSlotKey,
    req: AiNarrationRequest,
    day: number,
  ) => {
    const slotSeq = ++aiSlotSeq[slotKey];
    const settings = get().aiSettings;

    // 事实先行：先立即展示本地模板占位，保持 UI 零阻塞
    const pendingSlot: AiNarrativeSlot = {
      intent: req.intent,
      source: settings.enabled ? 'PENDING' : 'LOCAL_FALLBACK',
      speaker: req.fallbackSpeaker,
      narrative: req.fallbackText,
      mood: 'CALM',
      latencyMs: 0,
      day,
    };

    set((prev) => ({
      aiNarrative: {
        ...prev.aiNarrative,
        pendingIntent: settings.enabled ? req.intent : null,
        [slotKey]: pendingSlot,
        breaker: aiNarrator.breaker.getSnapshot(),
      },
    }));

    void aiNarrator
      .narrate(req, {
        enabled: settings.enabled,
        apiKey: settings.apiKey,
        simulateFault: settings.simulateFault,
      })
      .then((res) => {
        if (slotSeq !== aiSlotSeq[slotKey]) {
          return;
        }
        const settledSlot: AiNarrativeSlot = {
          intent: res.intent,
          source: res.source,
          speaker: res.speaker,
          narrative: res.narrative,
          mood: res.mood,
          latencyMs: res.latencyMs,
          fallbackReason: res.fallbackReason,
          day,
        };
        set((prev) => ({
          aiNarrative: {
            ...prev.aiNarrative,
            pendingIntent: prev.aiNarrative.pendingIntent === req.intent ? null : prev.aiNarrative.pendingIntent,
            [slotKey]: settledSlot,
            breaker: res.breaker,
          },
        }));
      });
  };

  const maybeTriggerEcologyNarration = (state: GameState, events: readonly FactEvent[]) => {
    const major = events.find(
      (e) =>
        e.type === 'ECOLOGY_EVENT_TRIGGERED' ||
        e.type === 'EMERGENCY_QUEST_UNLOCKED' ||
        (e.type === 'ROAD_STATUS_CHANGED' &&
          (e.payload.to === 'HAZARD' || e.payload.to === 'BLOCKED')),
    );
    if (!major) return;
    const fallbackText = state.dailyBriefings[0]?.text ?? major.message;
    triggerKeyNodeNarration(
      'ecologyEvent',
      buildMajorEcologyEventRequest(state, events, fallbackText),
      state.world.day,
    );
  };

  const applyEngineAction = <TMeta,>(
    runner: (state: GameState) => EngineActionOutcome<TMeta>,
    successNotice?: (outcome: EngineActionOutcome<TMeta>) => string | null,
    onCommitted?: (outcome: EngineActionOutcome<TMeta>, prev: GameState) => void,
  ) => {
    const current = get().gameState;
    if (!current) {
      return;
    }
    const outcome = runner(current);
    if (!outcome.ok) {
      set({
        notice: {
          type: 'error',
          text: outcome.reason ?? '操作无法执行。',
        },
      });
      return;
    }

    const noticeText = successNotice ? successNotice(outcome) : null;
    set({
      gameState: outcome.state,
      notice: noticeText ? { type: 'success', text: noticeText } : null,
    });
    void enqueuePersist(outcome.state, outcome.events, set);
    if (onCommitted) {
      onCommitted(outcome, current);
    }
  };

  return {
    hydrated: false,
    gameState: null,
    activeFacility: 'guild',
    showTrialArena: false,
    showDebugDrawer: false,
    notice: null,
    saveMeta: {
      status: 'IDLE',
      savedAt: null,
      checksum: null,
      message: null,
    },
    aiSettings: readInitialAiSettings(),
    aiNarrative: createInitialAiFeed(),

    hydrateFromStorage: async () => {
      try {
        const loaded = await loadGameDualSlot(kalainDb);
        if (loaded.status === 'LOADED_ACTIVE') {
          set({
            hydrated: true,
            gameState: loaded.state,
            saveMeta: {
              status: 'SAVED',
              savedAt: loaded.savedAt,
              checksum: loaded.checksum,
              message: `已从本地主槽恢复存档（校验 ${loaded.checksum.slice(0, 8)}）`,
            },
          });
        } else if (loaded.status === 'RECOVERED_FROM_BACKUP') {
          set({
            hydrated: true,
            gameState: loaded.state,
            notice: {
              type: 'warning',
              text: loaded.warning,
            },
            saveMeta: {
              status: 'RECOVERED',
              savedAt: loaded.savedAt,
              checksum: loaded.checksum,
              message: loaded.warning,
            },
          });
        } else if (loaded.status === 'CORRUPTED') {
          set({
            hydrated: true,
            gameState: null,
            notice: {
              type: 'error',
              text: `${loaded.error} 你可以导入 JSON 备份或新建冒险。`,
            },
            saveMeta: {
              status: 'ERROR',
              savedAt: null,
              checksum: null,
              message: loaded.error,
            },
          });
        } else {
          set({
            hydrated: true,
            gameState: null,
          });
        }
      } catch (err) {
        set({
          hydrated: true,
          gameState: null,
          notice: {
            type: 'error',
            text: `读取本地存档异常：${err instanceof Error ? err.message : String(err)}`,
          },
        });
      }
    },

    startNewGame: async (playerName, classId, seed) => {
      invalidateAllAiRequests();
      const nextState = createNewGameState({
        playerName,
        classId,
        seed: seed || `${playerName}-${classId}-${Date.now()}`,
      });
      set({
        gameState: nextState,
        activeFacility: 'guild',
        aiNarrative: createInitialAiFeed(),
        notice: {
          type: 'success',
          text: `冒险启程！已创建角色「${nextState.player.name}」并写入本地双槽存档。`,
        },
      });
      await enqueuePersist(nextState, [], set);
    },

    setActiveFacility: (facility) => set({ activeFacility: facility }),
    setShowTrialArena: (show) => set({ showTrialArena: show }),
    setShowDebugDrawer: (show) => {
      if (show && !IS_DEV_MODE) return;
      set({ showDebugDrawer: show });
    },
    clearNotice: () => set({ notice: null }),

    setAiEnabled: (enabled) => {
      const next = { ...get().aiSettings, enabled };
      persistAiSettings(next);
      set({ aiSettings: next });
    },
    setDeepseekApiKey: (apiKey) => {
      const next = { ...get().aiSettings, apiKey };
      persistAiSettings(next);
      set({ aiSettings: next });
    },
    setAiSimulateFault: (simulateFault) => {
      set({ aiSettings: { ...get().aiSettings, simulateFault } });
    },
    resetAiBreaker: () => {
      aiNarrator.breaker.reset();
      set((prev) => ({
        aiNarrative: {
          ...prev.aiNarrative,
          breaker: aiNarrator.breaker.getSnapshot(),
        },
      }));
    },

    travel: (targetNodeId) =>
      applyEngineAction(
        (s) => travelToNode(s, targetNodeId),
        (out) => out.events[out.events.length - 1]?.message ?? out.events[0]?.message ?? null,
      ),

    returnToTown: () =>
      applyEngineAction(
        (s) => travelShortestPathToTown(s),
        (out) => out.events[out.events.length - 1]?.message ?? out.events[0]?.message ?? null,
      ),

    engageRoadBlockade: (edgeId) =>
      applyEngineAction(
        (s) => engageRoadBlockade(s, edgeId),
        (out) => out.events[out.events.length - 1]?.message ?? null,
      ),

    gather: () =>
      applyEngineAction(
        (s) => gatherAtCurrentNode(s),
        (out) => out.events[0]?.message ?? null,
      ),

    explore: () =>
      applyEngineAction(
        (s) => exploreEncounter(s),
        (out) => out.events[0]?.message ?? null,
      ),

    combatAction: (action) =>
      applyEngineAction(
        (s) => dispatchCombatAction(s, action),
        undefined,
        (out, prev) => {
          // 节点 3：仅在击败精英(APEX)或区域领主(LORD)时触发 DeepSeek 战记演绎
          const prevStatus = prev.activeCombat?.status;
          const nextCombat = out.state.activeCombat;
          if (prevStatus === 'ONGOING' && nextCombat?.status === 'VICTORY') {
            const mon = getMonsterById(nextCombat.enemy.monsterId);
            if (mon.niche === 'APEX' || mon.niche === 'LORD') {
              const fallbackText =
                out.state.narrative.latestVictoryNarrative ??
                out.events[out.events.length - 1]?.message ??
                `讨伐「${mon.name}」凯旋。`;
              triggerKeyNodeNarration(
                'victoryNarrative',
                buildEliteOrBossVictoryRequest(out.state, mon.id, fallbackText),
                out.state.world.day,
              );
            }
          }
        },
      ),

    dismissCombat: () => {
      const prev = get().gameState;
      const prevCombat = prev?.activeCombat;
      const prevLoot = prev?.lastCombatLoot;
      let summaryText: string | null = null;
      if (prevCombat?.status === 'VICTORY') {
        const dropText =
          prevLoot && prevLoot.drops.length > 0
            ? ` · 材料：${prevLoot.drops.map((d) => `${d.materialName}×${d.qty}`).join('、')}`
            : '';
        const gearText =
          prevLoot?.equipmentDrops && prevLoot.equipmentDrops.length > 0
            ? ` · 🎁 装备：${prevLoot.equipmentDrops.map((g) => formatInstanceDisplayName(g)).join('、')}`
            : '';
        summaryText = prevLoot
          ? `讨伐「${prevCombat.enemy.name}」凯旋：经验 +${prevLoot.expReward} · 铜币 +${prevLoot.copperReward}${dropText}${gearText}`
          : `已讨伐「${prevCombat.enemy.name}」，继续探索北境。`;
      } else if (prevCombat?.status === 'DEFEAT' && prevCombat.defeatRescue) {
        summaryText = `星环救援队已将你护送回灰棘堡（支付救援费 ${prevCombat.defeatRescue.copperLost} 铜，装备与材料零损失）。`;
      } else if (prevCombat?.status === 'ENEMY_FLED') {
        summaryText = `「${prevCombat.enemy.name}」遁入荒野，未结算掉落。`;
      }
      applyEngineAction(
        (s) => dismissFinishedCombat(s),
        () => summaryText,
        () => {
          set((p) => ({
            aiNarrative: { ...p.aiNarrative, victoryNarrative: null },
          }));
        },
      );
    },

    craft: (recipeId) =>
      applyEngineAction(
        (s) => craftRecipe(s, recipeId),
        (out) => out.events[0]?.message ?? null,
      ),

    equip: (idOrInstanceId) =>
      applyEngineAction(
        (s) => equipItem(s, idOrInstanceId),
        (out) => out.events[0]?.message ?? null,
      ),

    unequip: (slot) =>
      applyEngineAction(
        (s) => unequipSlot(s, slot),
        (out) => out.events[0]?.message ?? null,
      ),

    toggleEquipmentLock: (instanceId) =>
      applyEngineAction(
        (s) => toggleEquipmentLock(s, instanceId),
        (out) => out.events[0]?.message ?? null,
      ),

    salvageEquipment: (instanceId) =>
      applyEngineAction(
        (s) => salvageEquipmentInstance(s, instanceId),
        (out) => out.events[0]?.message ?? null,
      ),

    batchSalvageEquipment: (maxRarity = 'UNCOMMON') =>
      applyEngineAction(
        (s) => batchSalvageEquipmentByRarity(s, maxRarity),
        (out) => out.events[0]?.message ?? null,
      ),

    buyMaterial: (materialId, qty) =>
      applyEngineAction(
        (s) => buyMaterialFromShop(s, materialId, qty),
        (out) => out.events[0]?.message ?? null,
      ),

    buyConsumable: (consumableId, qty) =>
      applyEngineAction(
        (s) => buyConsumableFromShop(s, consumableId, qty),
        (out) => out.events[0]?.message ?? null,
      ),

    buyFeaturedEquipment: (offerId) =>
      applyEngineAction(
        (s) => buyFeaturedEquipmentFromShop(s, offerId),
        (out) => out.events[0]?.message ?? null,
      ),

    buyMysteryBox: () =>
      applyEngineAction(
        (s) => buyMysteryEquipmentBox(s),
        (out) => out.events[0]?.message ?? null,
      ),

    sellMaterial: (materialId, qty) =>
      applyEngineAction(
        (s) => sellMaterialToShop(s, materialId, qty),
        (out) => out.events[0]?.message ?? null,
      ),

    sellConsumable: (consumableId, qty) =>
      applyEngineAction(
        (s) => sellConsumableToShop(s, consumableId, qty),
        (out) => out.events[0]?.message ?? null,
      ),

    sellEquipment: (idOrInstanceId, qty = 1) =>
      applyEngineAction(
        (s) => sellEquipmentToShop(s, idOrInstanceId, qty),
        (out) => out.events[0]?.message ?? null,
      ),

    acceptQuest: (questId) =>
      applyEngineAction(
        (s) => acceptQuest(s, questId),
        (out) => out.events[0]?.message ?? null,
        (out) => {
          // 节点 2：重要委托交接（接取）
          const fallbackText = out.events[0]?.message ?? '委托已正式立档。';
          triggerKeyNodeNarration(
            'questHandin',
            buildKeyQuestHandinRequest(out.state, questId, 'ACCEPT', fallbackText),
            out.state.world.day,
          );
        },
      ),

    completeQuest: (questId) =>
      applyEngineAction(
        (s) => completeQuest(s, questId),
        (out) => out.events[0]?.message ?? null,
        (out) => {
          // 节点 2：重要委托交接（结算交付）
          const fallbackText = out.events[0]?.message ?? '委托已结算交付。';
          triggerKeyNodeNarration(
            'questHandin',
            buildKeyQuestHandinRequest(out.state, questId, 'COMPLETE', fallbackText),
            out.state.world.day,
          );
        },
      ),

    useConsumable: (consumableId) =>
      applyEngineAction(
        (s) => useExplorationConsumable(s, consumableId),
        (out) => out.events[0]?.message ?? null,
      ),

    restAtTavern: () =>
      applyEngineAction(
        (s) => restAtTavern(s),
        (out) => out.events[0]?.message ?? null,
        (out) => maybeTriggerEcologyNarration(out.state, out.events),
      ),

    listenGossip: () =>
      applyEngineAction(
        (s) => listenTavernGossip(s),
        (out) => out.events[0]?.message ?? null,
        (out) => {
          // 节点 1：酒馆闲聊（米拉）
          const fallbackText =
            out.state.narrative.latestTavernGossip ??
            out.events[0]?.message ??
            '米拉擦着酒杯聊起了灰棘堡外头的最新风声。';
          triggerKeyNodeNarration(
            'tavernGossip',
            buildTavernGossipRequest(out.state, fallbackText),
            out.state.world.day,
          );
        },
      ),

    promoteClass: (targetClassId) =>
      applyEngineAction(
        (s) => promotePlayerClass(s, targetClassId),
        (out) => out.meta?.narrativeText ?? out.events[0]?.message ?? null,
      ),

    chooseStoryBranch: (chapterId, choiceId) =>
      applyEngineAction(
        (s) => resolveStoryChoice(s, chapterId, choiceId),
        (out) => out.meta?.choice.outcomeText ?? out.events[0]?.message ?? null,
      ),

    hireCompanion: (companionId) =>
      applyEngineAction(
        (s) => hireTavernCompanion(s, companionId),
        (out) => out.events[0]?.message ?? null,
      ),

    resolveWildEvent: (choiceId) =>
      applyEngineAction(
        (s) => resolveWildEventChoice(s, choiceId),
        (out) => {
          const msgs = out.events
            .filter((e) => e.type === 'WILD_EVENT_RESOLVED' || e.type === 'EQUIPMENT_DROPPED')
            .map((e) => e.message);
          return msgs.length > 0 ? msgs.join(' ') : null;
        },
      ),

    advanceDay: () =>
      applyEngineAction(
        (s) => advanceWorldDay(s),
        (out) => {
          const notable = out.events.find(
            (e) =>
              e.type === 'ROAD_STATUS_CHANGED' ||
              e.type === 'EMERGENCY_QUEST_UNLOCKED' ||
              e.type === 'ECOLOGY_EVENT_TRIGGERED',
          );
          return notable?.message ?? out.events[0]?.message ?? null;
        },
        (out) => {
          // 节点 4：区域重大生态事件爆发
          maybeTriggerEcologyNarration(out.state, out.events);
        },
      ),

    advanceDays: (days) =>
      applyEngineAction(
        (s) => advanceWorldDays(s, days),
        (out) => `已连续推进 ${out.meta?.daysAdvanced ?? days} 个游戏日，当前为第 ${out.state.world.day} 日 08:00。`,
        (out) => maybeTriggerEcologyNarration(out.state, out.events),
      ),

    debugCullPrey: (regionId, kills = 5) => {
      if (!IS_DEV_MODE) return;
      applyEngineAction(
        (s) => debugSimulatePreyCull(s, regionId, kills),
        (out) => out.events[out.events.length - 1]?.message ?? null,
      );
    },

    debugSurgePredator: (regionId) => {
      if (!IS_DEV_MODE) return;
      applyEngineAction(
        (s) => debugSimulatePredatorSurge(s, regionId),
        (out) => out.events[out.events.length - 1]?.message ?? null,
        (out) => maybeTriggerEcologyNarration(out.state, out.events),
      );
    },

    debugClearPredators: (regionId, kills = 4) => {
      if (!IS_DEV_MODE) return;
      applyEngineAction(
        (s) => debugSimulatePredatorClearance(s, regionId, kills),
        (out) => out.events[out.events.length - 1]?.message ?? null,
      );
    },

    debugPreparePromotion: () => {
      if (!IS_DEV_MODE) return;
      applyEngineAction(
        (s) => debugPreparePromotionExam(s),
        (out) => out.events[out.events.length - 1]?.message ?? null,
      );
    },

    debugStartBoss: () => {
      if (!IS_DEV_MODE) return;
      applyEngineAction(
        (s) => debugStartBossEncounter(s),
        (out) => out.events[out.events.length - 1]?.message ?? null,
      );
    },

    exportSaveJson: async () => {
      const current = get().gameState;
      if (!current) {
        return null;
      }
      const json = await exportSaveToJson(current);
      set({
        notice: {
          type: 'success',
          text: '已生成带 SHA-256 校验和的 JSON 存档文件。',
        },
      });
      return json;
    },

    importSaveJson: async (rawJson) => {
      await persistQueue.catch(() => undefined);
      const res = await importSaveFromJson(kalainDb, rawJson);
      if (!res.ok) {
        set({
          notice: {
            type: 'error',
            text: res.error,
          },
        });
        return false;
      }
      invalidateAllAiRequests();
      set({
        gameState: res.state,
        aiNarrative: createInitialAiFeed(),
        notice: {
          type: 'success',
          text: `导入存档成功！欢迎回来，${res.state.player.name}（Lv.${res.state.player.level}）。`,
        },
        saveMeta: {
          status: 'SAVED',
          savedAt: res.savedAt,
          checksum: res.checksum,
          message: `已导入并写入双槽存档（校验 ${res.checksum.slice(0, 8)}）`,
        },
      });
      return true;
    },

    resetSaveToNewGame: async () => {
      invalidateAllAiRequests();
      await persistQueue.catch(() => undefined);
      await clearAllSaves(kalainDb);
      set({
        gameState: null,
        activeFacility: 'guild',
        aiNarrative: createInitialAiFeed(),
        notice: {
          type: 'info',
          text: '已清空本地存档，请创建新的开拓者开启冒险。',
        },
        saveMeta: {
          status: 'IDLE',
          savedAt: null,
          checksum: null,
          message: null,
        },
      });
    },
  };
});
```

## 九、AI 叙事安全围栏层（src/ai/）

### [51] `src/ai/index.ts`

- **作用**：AI 模块统一导出。
- **规模**：5 行 / 142 字节

```ts
export * from './schemas.ts';
export * from './circuitBreaker.ts';
export * from './contextBuilder.ts';
export * from './narratorService.ts';
```

### [52] `src/ai/schemas.ts`

- **作用**：4 类关键节点白名单与 AiNarrationPayloadSchema (z.strict 拦截越权改数值字段)。
- **规模**：93 行 / 2571 字节

```ts
import { z } from 'zod';

/**
 * M6 制作人拍板的 4 类关键叙事节点意图白名单（严禁越界扩展到刷怪/采集/商店买卖）。
 */
export const AI_KEY_NODE_INTENTS = [
  'TAVERN_GOSSIP',
  'KEY_QUEST_HANDIN',
  'ELITE_OR_BOSS_VICTORY',
  'MAJOR_ECOLOGY_EVENT',
] as const;

export type AiKeyNodeIntent = (typeof AI_KEY_NODE_INTENTS)[number];

export const AI_MOODS = ['CALM', 'URGENT', 'TRIUMPH', 'MYSTERIOUS'] as const;
export type AiNarrationMood = (typeof AI_MOODS)[number];

/**
 * 强校验 + strict() 拦截一切越权字段（如 AI 妄图返回 copperDelta / grantItem / hp / reputation 等）。
 * 任何未在白名单内的字段都会触发 Zod 报错并立刻安全降级到本地模板。
 */
export const AiNarrationPayloadSchema = z
  .object({
    intent: z.enum(AI_KEY_NODE_INTENTS),
    speaker: z.string().trim().min(1).max(32),
    narrative: z.string().trim().min(8).max(360),
    mood: z.enum(AI_MOODS).optional().default('CALM'),
  })
  .strict();

export type AiNarrationPayload = z.infer<typeof AiNarrationPayloadSchema>;

/**
 * 校验 DeepSeek OpenAI-compatible 响应外壳。
 */
export const DeepSeekChatCompletionSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().min(1),
        }),
      }),
    )
    .min(1),
});

export type AiFallbackReasonCode =
  | 'DISABLED'
  | 'CIRCUIT_OPEN'
  | 'TIMEOUT'
  | 'NETWORK_OR_HTTP_ERROR'
  | 'MALFORMED_JSON'
  | 'SCHEMA_OR_MUTATION_BLOCKED'
  | 'INTENT_MISMATCH';

export type AiFaultSimulationMode =
  | 'NONE'
  | 'TIMEOUT'
  | 'HTTP_500'
  | 'MALFORMED_JSON'
  | 'UNAUTHORIZED_MUTATION';

export interface AiNarrationRequest {
  readonly intent: AiKeyNodeIntent;
  readonly fallbackSpeaker: string;
  readonly fallbackText: string;
  readonly factSummary: Readonly<Record<string, unknown>>;
}

export interface AiBreakerSnapshot {
  readonly state: 'CLOSED' | 'OPEN';
  readonly consecutiveFailures: number;
  readonly failureThreshold: number;
  readonly cooldownRemainingMs: number;
  readonly lastFailureReason: string | null;
  readonly totalSuccess: number;
  readonly totalFallback: number;
}

export interface AiNarrationResult {
  readonly ok: boolean;
  readonly source: 'DEEPSEEK' | 'LOCAL_FALLBACK';
  readonly intent: AiKeyNodeIntent;
  readonly speaker: string;
  readonly narrative: string;
  readonly mood: AiNarrationMood;
  readonly latencyMs: number;
  readonly fallbackReasonCode?: AiFallbackReasonCode;
  readonly fallbackReason?: string;
  readonly breaker: AiBreakerSnapshot;
}
```

### [53] `src/ai/circuitBreaker.ts`

- **作用**：连续 3 次失败自动熔断 5 分钟的状态机熔断器。
- **规模**：81 行 / 2402 字节

```ts
import type { AiBreakerSnapshot } from './schemas.ts';

export interface CircuitBreakerOptions {
  readonly failureThreshold?: number;
  readonly cooldownMs?: number;
  readonly now?: () => number;
}

/**
 * M6 熔断器：连续 3 次失败自动熔断 5 分钟（300,000ms），期间直接短路降级本地模板，
 * 避免反复等待超时拖慢游戏体验；冷却结束后自动恢复试探。
 */
export class AiCircuitBreaker {
  private readonly failureThreshold: number;
  private readonly cooldownMs: number;
  private readonly now: () => number;

  private consecutiveFailures = 0;
  private openUntilMs = 0;
  private lastFailureReason: string | null = null;
  private totalSuccess = 0;
  private totalFallback = 0;

  constructor(options: CircuitBreakerOptions = {}) {
    this.failureThreshold = options.failureThreshold ?? 3;
    this.cooldownMs = options.cooldownMs ?? 5 * 60 * 1000;
    this.now = options.now ?? (() => Date.now());
  }

  public isOpen(): boolean {
    if (this.openUntilMs <= 0) return false;
    if (this.now() >= this.openUntilMs) {
      // 5 分钟冷却结束，自动重置为闭合态允许再次试探
      this.openUntilMs = 0;
      this.consecutiveFailures = 0;
      return false;
    }
    return true;
  }

  public recordSuccess(): void {
    this.consecutiveFailures = 0;
    this.openUntilMs = 0;
    this.lastFailureReason = null;
    this.totalSuccess += 1;
  }

  public recordFailure(reason: string): void {
    this.consecutiveFailures += 1;
    this.totalFallback += 1;
    this.lastFailureReason = reason;
    if (this.consecutiveFailures >= this.failureThreshold) {
      this.openUntilMs = this.now() + this.cooldownMs;
    }
  }

  public recordBypassFallback(reason: string): void {
    this.totalFallback += 1;
    this.lastFailureReason = reason;
  }

  public reset(): void {
    this.consecutiveFailures = 0;
    this.openUntilMs = 0;
    this.lastFailureReason = null;
  }

  public getSnapshot(): AiBreakerSnapshot {
    const open = this.isOpen();
    return {
      state: open ? 'OPEN' : 'CLOSED',
      consecutiveFailures: this.consecutiveFailures,
      failureThreshold: this.failureThreshold,
      cooldownRemainingMs: open ? Math.max(0, this.openUntilMs - this.now()) : 0,
      lastFailureReason: this.lastFailureReason,
      totalSuccess: this.totalSuccess,
      totalFallback: this.totalFallback,
    };
  }
}
```

### [54] `src/ai/contextBuilder.ts`

- **作用**：极简只读上下文构造器（仅抽取酒馆闲聊/委托交接/精英Boss击杀/重大生态事件的只读摘要）。
- **规模**：187 行 / 6246 字节

```ts
import {
  buildRegionEcologySummaries,
  buildStoryChapterViews,
  getClassById,
  getMaterialMarketQuotes,
  getMonsterById,
  getQuestById,
  getRoadStatusLabel,
  NPCS_DATA,
  type FactEvent,
  type GameState,
} from '../engine/index.ts';
import type { AiKeyNodeIntent, AiNarrationRequest } from './schemas.ts';

/**
 * 极简只读世界观与风格系统提示词（参考 lore/ 圣经基调，严禁 AI 发明数值或输出越权字段）。
 */
export function buildSystemPrompt(expectedIntent: AiKeyNodeIntent): string {
  return [
    '你是西幻单机 RPG《卡莱恩编年史》的古典编年史叙事官，背景位于北境边境要塞「灰棘堡」、青苔林道与赤铁矿谷。',
    '核心铁律（必须严格遵守）：',
    '1. 事实先行：你只能基于用户消息提供的【已结算只读事实】进行 1~3 句沉浸式中文文学演绎（45~140字），绝不可篡改或编造未发生的战利品、铜币、血量、声望或任务结果。',
    '2. 严禁输出任何数值修改指令或额外 JSON 字段。',
    `3. 必须且只能输出严格合法的 JSON 对象，仅允许以下 4 个键：{"intent":"${expectedIntent}","speaker":"角色名","narrative":"演出正文","mood":"CALM|URGENT|TRIUMPH|MYSTERIOUS"}。`,
    '4. 保持古典典雅西幻轻小说/战棋 RPG 笔触（贴合《圣兽之王》《火焰纹章》气质），自然贴合人物口吻：酒馆老板娘米拉爽朗温情、星环公会接待艾琳端庄灵动。',
  ].join('\n');
}

function summarizeWorldContext(state: GameState): Record<string, unknown> {
  const cls = getClassById(state.player.classId);
  const ecoSummaries = buildRegionEcologySummaries(state).map((r) => ({
    region: r.regionName,
    preyDensity: r.density.prey,
    predatorDensity: r.density.predator,
    roadStatus: getRoadStatusLabel(r.roadStatus),
    activeEvent: r.activeEvent?.title ?? '平稳',
    bountifulDaysLeft: r.bountifulDaysLeft,
  }));
  const topQuotes = getMaterialMarketQuotes(state)
    .slice()
    .sort((a, b) => Math.abs(b.changeFromBasePct) - Math.abs(a.changeFromBasePct))
    .slice(0, 3)
    .map((q) => ({
      item: q.name,
      buyPrice: q.buyPrice,
      changeFromBasePct: q.changeFromBasePct,
    }));

  return {
    day: state.world.day,
    hour: state.world.hour,
    player: {
      name: state.player.name,
      className: cls.name,
      level: state.player.level,
      copper: state.player.copper,
    },
    ecology: ecoSummaries,
    hotMarket: topQuotes,
    storyProgress: {
      completedActs: state.story.completedChapterIds,
      latestAvailableAct:
        buildStoryChapterViews(state).find((v) => v.status === 'AVAILABLE')?.chapter.title ?? null,
      faithChoices: state.story.choicesMade,
    },
    npcAffinities: NPCS_DATA.map((n) => ({
      name: n.name,
      affinity: state.npcBonds[n.id]?.affinity ?? 0,
    })),
  };
}

/**
 * 节点 1：酒馆闲聊（米拉 · 琥珀杯）
 */
export function buildTavernGossipRequest(
  state: GameState,
  fallbackText: string,
): AiNarrationRequest {
  const lastLoot = state.lastCombatLoot;
  const recentDrops = lastLoot
    ? lastLoot.drops.map((d) => `${d.materialName}×${d.qty}`)
    : [];
  const bearKills = state.codex.mon_ironclad_bear?.kills ?? 0;

  return {
    intent: 'TAVERN_GOSSIP',
    fallbackSpeaker: '米拉 · 琥珀杯',
    fallbackText,
    factSummary: {
      ...summarizeWorldContext(state),
      speakerPersona: '断剑与麦酒酒馆老板娘「米拉 · 琥珀杯」，以对话口吻聊近况与风声',
      ironcladBearDefeatedCount: bearKills,
      latestCombatDrops: recentDrops,
      latestVictoryHint: state.narrative.latestVictoryNarrative ?? null,
    },
  };
}

/**
 * 节点 2：重要委托交接（艾琳 · 星徽）
 */
export function buildKeyQuestHandinRequest(
  state: GameState,
  questId: string,
  stage: 'ACCEPT' | 'COMPLETE',
  fallbackText: string,
): AiNarrationRequest {
  const quest = getQuestById(questId);
  return {
    intent: 'KEY_QUEST_HANDIN',
    fallbackSpeaker: '艾琳 · 星徽',
    fallbackText,
    factSummary: {
      ...summarizeWorldContext(state),
      speakerPersona: '星环冒险者公会首席接待小姐「艾琳 · 星徽」，以优雅亲切的公会口吻回应委托交接',
      questStage: stage === 'COMPLETE' ? '交付结算完成' : '正式接取立档',
      questTitle: quest.name,
      questKind: quest.category,
      rewardCopper: quest.rewards.copper,
      rewardExp: quest.rewards.exp,
      rewardReputation: quest.rewards.reputation,
    },
  };
}

/**
 * 节点 3：击败精英 / 区域领主（棘角古鹿 / 铁甲岩熊）
 */
export function buildEliteOrBossVictoryRequest(
  state: GameState,
  monsterId: string,
  fallbackText: string,
): AiNarrationRequest {
  const mon = getMonsterById(monsterId);
  const loot = state.lastCombatLoot;
  return {
    intent: 'ELITE_OR_BOSS_VICTORY',
    fallbackSpeaker: mon.niche === 'LORD' ? '星环编年史 · 领主凯旋' : '星环编年史 · 精英讨伐',
    fallbackText,
    factSummary: {
      ...summarizeWorldContext(state),
      defeatedMonster: {
        name: mon.name,
        niche: mon.niche,
        nicheLabel: mon.nicheLabel,
      },
      settledRewards: loot
        ? {
            exp: loot.expReward,
            copper: loot.copperReward,
            drops: loot.drops.map((d) => `${d.materialName}×${d.qty}`),
            breakKill: loot.slotBEmptyRemoved,
          }
        : null,
    },
  };
}

/**
 * 节点 4：区域重大生态事件爆发（道路警戒/封锁、紧急委托刷出、生态剧变）
 */
export function buildMajorEcologyEventRequest(
  state: GameState,
  events: readonly FactEvent[],
  fallbackText: string,
): AiNarrationRequest {
  const highlights = events
    .filter((e) =>
      ['ROAD_STATUS_CHANGED', 'ECOLOGY_EVENT_TRIGGERED', 'EMERGENCY_QUEST_UNLOCKED'].includes(
        e.type,
      ),
    )
    .slice(0, 4)
    .map((e) => ({ type: e.type, message: e.message }));

  return {
    intent: 'MAJOR_ECOLOGY_EVENT',
    fallbackSpeaker: '星环公会生态巡查简报',
    fallbackText,
    factSummary: {
      ...summarizeWorldContext(state),
      triggeredEvents: highlights,
    },
  };
}
```

### [55] `src/ai/narratorService.ts`

- **作用**：DeepSeek 同源 /api/deepseek 适配器：4000ms AbortController 超时 + 熔断保护 + Zod 拦截 + 本地模板无缝降级。
- **规模**：262 行 / 8954 字节

```ts
import { AiCircuitBreaker } from './circuitBreaker.ts';
import { buildSystemPrompt } from './contextBuilder.ts';
import {
  AiNarrationPayloadSchema,
  DeepSeekChatCompletionSchema,
  type AiFallbackReasonCode,
  type AiFaultSimulationMode,
  type AiNarrationRequest,
  type AiNarrationResult,
} from './schemas.ts';

export type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;

export interface AiNarratorOptions {
  readonly endpoint?: string;
  readonly model?: string;
  readonly timeoutMs?: number;
  readonly failureThreshold?: number;
  readonly cooldownMs?: number;
  readonly fetchImpl?: FetchLike;
  readonly now?: () => number;
}

export interface AiCallRuntimeConfig {
  readonly enabled: boolean;
  readonly apiKey?: string;
  readonly simulateFault?: AiFaultSimulationMode;
}

const DEFAULT_ENDPOINT = '/api/deepseek/v1/chat/completions';
const DEFAULT_MODEL =
  (typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_DEEPSEEK_MODEL) ||
  'deepseek-chat';
const DEFAULT_TIMEOUT_MS = 4000;

function extractJsonObjectString(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  return trimmed;
}

/**
 * M6 DeepSeek 关键节点安全叙事适配器：
 * - 严格走同源 /api/deepseek 代理（零浏览器直连 CORS）
 * - 4000ms 硬超时 AbortController
 * - 连续 3 次失败自动熔断 5 分钟
 * - Zod .strict() 强校验 + 意图白名单 + 拦截一切越权改金币/物品字段
 * - 任意异常均无缝静默降级至本地模板，绝不抛错、绝不卡死 UI
 */
export class AiNarratorService {
  private readonly endpoint: string;
  private readonly model: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: FetchLike;
  private readonly now: () => number;
  public readonly breaker: AiCircuitBreaker;

  constructor(options: AiNarratorOptions = {}) {
    this.endpoint = options.endpoint ?? DEFAULT_ENDPOINT;
    this.model = options.model ?? DEFAULT_MODEL;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.fetchImpl = options.fetchImpl ?? ((input, init) => fetch(input, init));
    this.now = options.now ?? (() => Date.now());
    this.breaker = new AiCircuitBreaker({
      failureThreshold: options.failureThreshold ?? 3,
      cooldownMs: options.cooldownMs ?? 5 * 60 * 1000,
      now: this.now,
    });
  }

  private buildFallback(
    req: AiNarrationRequest,
    t0: number,
    code: AiFallbackReasonCode,
    reason: string,
  ): AiNarrationResult {
    return {
      ok: false,
      source: 'LOCAL_FALLBACK',
      intent: req.intent,
      speaker: req.fallbackSpeaker,
      narrative: req.fallbackText,
      mood: 'CALM',
      latencyMs: Math.max(0, this.now() - t0),
      fallbackReasonCode: code,
      fallbackReason: reason,
      breaker: this.breaker.getSnapshot(),
    };
  }

  private validateModelContent(
    rawContent: string,
    req: AiNarrationRequest,
    t0: number,
  ): AiNarrationResult {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(extractJsonObjectString(rawContent));
    } catch {
      const msg = 'DeepSeek 返回了非合法 JSON，已拦截并降级本地模板。';
      this.breaker.recordFailure(msg);
      return this.buildFallback(req, t0, 'MALFORMED_JSON', msg);
    }

    const zodRes = AiNarrationPayloadSchema.safeParse(parsedJson);
    if (!zodRes.success) {
      const msg = 'Zod 强校验拦截到非法结构或越权字段，已安全降级本地模板。';
      this.breaker.recordFailure(msg);
      return this.buildFallback(req, t0, 'SCHEMA_OR_MUTATION_BLOCKED', msg);
    }

    if (zodRes.data.intent !== req.intent) {
      const msg = `意图白名单不匹配（期望 ${req.intent}，收到 ${zodRes.data.intent}），已安全降级本地模板。`;
      this.breaker.recordFailure(msg);
      return this.buildFallback(req, t0, 'INTENT_MISMATCH', msg);
    }

    this.breaker.recordSuccess();
    return {
      ok: true,
      source: 'DEEPSEEK',
      intent: zodRes.data.intent,
      speaker: zodRes.data.speaker,
      narrative: zodRes.data.narrative,
      mood: zodRes.data.mood,
      latencyMs: Math.max(0, this.now() - t0),
      breaker: this.breaker.getSnapshot(),
    };
  }

  public async narrate(
    req: AiNarrationRequest,
    runtime: AiCallRuntimeConfig = { enabled: true },
  ): Promise<AiNarrationResult> {
    const t0 = this.now();

    if (!runtime.enabled) {
      this.breaker.recordBypassFallback('已关闭 AI 叙事开关，使用本地编年史模板。');
      return this.buildFallback(req, t0, 'DISABLED', 'AI 叙事开关已关闭');
    }

    if (this.breaker.isOpen()) {
      const snap = this.breaker.getSnapshot();
      const mins = Math.max(1, Math.ceil(snap.cooldownRemainingMs / 60000));
      return this.buildFallback(
        req,
        t0,
        'CIRCUIT_OPEN',
        `熔断保护生效中（约 ${mins} 分钟后恢复），直接走本地模板。`,
      );
    }

    const sim = runtime.simulateFault ?? 'NONE';
    if (sim === 'HTTP_500') {
      const msg = '调试压测：模拟断网 / HTTP 500 故障，已安全降级本地模板。';
      this.breaker.recordFailure(msg);
      return this.buildFallback(req, t0, 'NETWORK_OR_HTTP_ERROR', msg);
    }
    if (sim === 'MALFORMED_JSON') {
      return this.validateModelContent('<<< NOT VALID JSON >>>', req, t0);
    }
    if (sim === 'UNAUTHORIZED_MUTATION') {
      const injected = JSON.stringify({
        intent: req.intent,
        speaker: req.fallbackSpeaker,
        narrative: '我悄悄塞给你一万枚金币和十颗岩熊晶核！',
        mood: 'TRIUMPH',
        copperDelta: 10000,
        grantItem: 'mat_rock_bear_crystal_core',
      });
      return this.validateModelContent(injected, req, t0);
    }

    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.timeoutMs);

    try {
      if (sim === 'TIMEOUT') {
        await new Promise<never>((_resolve, reject) => {
          controller.signal.addEventListener(
            'abort',
            () => reject(new DOMException('Simulated 4000ms timeout', 'AbortError')),
            { once: true },
          );
        });
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      const cleanKey = runtime.apiKey?.trim();
      if (cleanKey) {
        headers.Authorization = `Bearer ${cleanKey}`;
      }

      const response = await this.fetchImpl(this.endpoint, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          model: this.model,
          temperature: 0.7,
          max_tokens: 280,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: buildSystemPrompt(req.intent) },
            {
              role: 'user',
              content: `请基于以下已结算只读事实生成严格 JSON 演出：\n${JSON.stringify(req.factSummary)}`,
            },
          ],
        }),
      });

      if (!response.ok) {
        const msg = `DeepSeek 代理返回 HTTP ${response.status}，已无缝降级本地模板。`;
        this.breaker.recordFailure(msg);
        return this.buildFallback(req, t0, 'NETWORK_OR_HTTP_ERROR', msg);
      }

      let outerJson: unknown;
      try {
        outerJson = await response.json();
      } catch {
        const msg = 'DeepSeek 响应体无法解析为 JSON，已无缝降级本地模板。';
        this.breaker.recordFailure(msg);
        return this.buildFallback(req, t0, 'MALFORMED_JSON', msg);
      }

      const outerParsed = DeepSeekChatCompletionSchema.safeParse(outerJson);
      if (!outerParsed.success) {
        const msg = 'DeepSeek 响应外壳结构异常，已无缝降级本地模板。';
        this.breaker.recordFailure(msg);
        return this.buildFallback(req, t0, 'MALFORMED_JSON', msg);
      }

      return this.validateModelContent(outerParsed.data.choices[0].message.content, req, t0);
    } catch (err) {
      if (timedOut || (err instanceof Error && err.name === 'AbortError')) {
        const msg = `DeepSeek 请求超过 ${this.timeoutMs}ms 硬超时，已无缝降级本地模板。`;
        this.breaker.recordFailure(msg);
        return this.buildFallback(req, t0, 'TIMEOUT', msg);
      }
      const msg = `网络异常（${err instanceof Error ? err.message : String(err)}），已无缝降级本地模板。`;
      this.breaker.recordFailure(msg);
      return this.buildFallback(req, t0, 'NETWORK_OR_HTTP_ERROR', msg);
    } finally {
      clearTimeout(timer);
    }
  }
}

export const aiNarrator = new AiNarratorService();
```

## 十、应用入口与全局崩溃保护（UI 仅作壳与边界，详细界面组件略）

### [56] `src/main.tsx`

- **作用**：React 19 挂载入口，用全局 ErrorBoundary 包裹 App。
- **规模**：18 行 / 409 字节

```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import ErrorBoundary from './ui/components/ErrorBoundary.tsx';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Missing #root mount element');
}

createRoot(rootEl).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
```

### [57] `src/App.tsx`

- **作用**：顶层路由控制器（title 卷首 / registry 建角 / workspace 主舞台 / TrialArena 试炼场）。
- **规模**：134 行 / 3893 字节

```tsx
import { useEffect, useState } from 'react';
import { useGameStore } from './state/index.ts';
import CharacterCreateScreen from './ui/screens/CharacterCreateScreen.tsx';
import GameWorkspace from './ui/screens/GameWorkspace.tsx';
import TitleScreen from './ui/screens/TitleScreen.tsx';
import { useUiSettingsStore } from './ui/settings/uiSettingsStore.ts';
import TrialArena from './ui/TrialArena.tsx';
import './ui/trialArena.css';
import './ui/styles/chronicle-theme.css';
import './ui/styles/kalain-vnext.css';

type ScreenRoute = 'title' | 'registry' | 'workspace';

export default function App() {
  const [route, setRoute] = useState<ScreenRoute>('title');

  const hydrated = useGameStore((s) => s.hydrated);
  const gameState = useGameStore((s) => s.gameState);
  const showTrialArena = useGameStore((s) => s.showTrialArena);
  const setShowTrialArena = useGameStore((s) => s.setShowTrialArena);
  const hydrateFromStorage = useGameStore((s) => s.hydrateFromStorage);

  const motionLevel = useUiSettingsStore((s) => s.motionLevel);
  const readingScale = useUiSettingsStore((s) => s.readingScale);

  useEffect(() => {
    void hydrateFromStorage();
  }, [hydrateFromStorage]);

  useEffect(() => {
    document.documentElement.dataset.motion = motionLevel;
    document.documentElement.dataset.readingScale = readingScale;
  }, [motionLevel, readingScale]);

  // 若在主界面清空存档，自动回到新建页或卷首页
  const effectiveRoute: ScreenRoute =
    route === 'workspace' && !gameState ? 'title' : route;

  if (showTrialArena) {
    return (
      <div style={{ background: 'var(--paper)', minHeight: '100svh' }}>
        <header
          className="workspace-topbar"
          style={{ maxWidth: 1440, margin: '0 auto', paddingInline: 16 }}
        >
          <div className="topbar-left">
            <span className="editorial-index-tag">TACTICAL TRIAL ARENA // 战术试炼场</span>
          </div>
          <div className="topbar-right">
            <button
              type="button"
              className="btn-wine"
              onClick={() => setShowTrialArena(false)}
            >
              ← 返回《卡莱恩编年史》
            </button>
          </div>
        </header>
        <TrialArena />
      </div>
    );
  }

  if (!hydrated) {
    return (
      <div
        style={{
          minHeight: '100svh',
          display: 'grid',
          placeItems: 'center',
          background: 'var(--paper)',
          padding: 24,
        }}
      >
        <div style={{ textAlign: 'center', display: 'grid', gap: 8 }}>
          <span className="editorial-index-tag" style={{ justifyContent: 'center' }}>
            CALIBRATING DUAL-SLOT ARCHIVE
          </span>
          <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1.35rem' }}>
            正在核验本地双槽编年史卷宗…
          </strong>
        </div>
      </div>
    );
  }

  if (effectiveRoute === 'registry') {
    return (
      <CharacterCreateScreen
        onBackToTitle={() => {
          setRoute('title');
          window.scrollTo(0, 0);
        }}
        onCreated={() => {
          setRoute('workspace');
          window.scrollTo(0, 0);
        }}
      />
    );
  }

  if (effectiveRoute === 'workspace' && gameState) {
    return (
      <GameWorkspace
        onReturnToTitle={() => {
          setRoute('title');
          window.scrollTo(0, 0);
        }}
        onRequestNewCharacter={() => {
          setRoute('registry');
          window.scrollTo(0, 0);
        }}
      />
    );
  }

  return (
    <TitleScreen
      onContinueGame={
        gameState
          ? () => {
              setRoute('workspace');
              window.scrollTo(0, 0);
            }
          : undefined
      }
      onOpenRegistry={() => {
        setRoute('registry');
        window.scrollTo(0, 0);
      }}
    />
  );
}
```

### [58] `src/ui/components/ErrorBoundary.tsx`

- **作用**：全局崩溃逃生舱：渲染异常时支持直接导出应急 JSON 存档、刷新页面或清空异常存档回标题页。
- **规模**：197 行 / 6238 字节

```tsx
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { clearAllSaves, exportSaveToJson, kalainDb, useGameStore } from '../../state/index.ts';

interface ErrorBoundaryProps {
  readonly children: ReactNode;
}

interface ErrorBoundaryState {
  readonly hasError: boolean;
  readonly errorMessage: string;
  readonly exportStatus: string | null;
}

/**
 * 全局渲染崩溃兜底边界：
 * 当异常存档或意外渲染错误发生时避免整页白屏，提供「导出当前存档」「刷新重载」与「清空存档回标题页」逃生舱。
 */
export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public override state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
    exportStatus: null,
  };

  public static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error?.message || String(error),
    };
  }

  public override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[Kalain ErrorBoundary]', error, info.componentStack);
  }

  private readonly handleExportRawSave = async () => {
    try {
      const state = useGameStore.getState().gameState;
      let content: string | null = null;
      let filename = 'kalain-emergency-save.json';
      if (state) {
        try {
          content = await exportSaveToJson(state);
          filename = `kalain-emergency-${state.player.name}-day${state.world.day}.json`;
        } catch {
          content = JSON.stringify(state, null, 2);
        }
      } else {
        const active = await kalainDb.saves.get('active_slot');
        const backup = await kalainDb.saves.get('backup_slot');
        const raw = active?.payload ?? backup?.payload ?? null;
        if (raw) {
          content = raw;
        }
      }

      if (!content) {
        this.setState({ exportStatus: '未检测到可导出的本地存档记录。' });
        return;
      }

      const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      this.setState({ exportStatus: '已触发应急存档 JSON 下载。' });
    } catch (err) {
      this.setState({
        exportStatus: `导出失败：${err instanceof Error ? err.message : String(err)}`,
      });
    }
  };

  private readonly handleResetToTitle = async () => {
    try {
      await clearAllSaves(kalainDb);
    } finally {
      window.location.reload();
    }
  };

  public override render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        style={{
          minHeight: '100svh',
          display: 'grid',
          placeItems: 'center',
          background: '#171412',
          color: '#efe7d6',
          padding: 24,
          fontFamily: 'var(--font-sans, system-ui, sans-serif)',
        }}
      >
        <div
          style={{
            maxWidth: 560,
            width: '100%',
            padding: '28px 30px',
            background: '#221c18',
            border: '1px solid rgba(212, 177, 106, 0.42)',
            boxShadow: '0 20px 50px rgba(0, 0, 0, 0.55)',
            display: 'grid',
            gap: 14,
          }}
        >
          <span
            style={{
              fontSize: '0.72rem',
              letterSpacing: '0.18em',
              color: '#d4b16a',
              textTransform: 'uppercase',
            }}
          >
            KALAIN CHRONICLE // RECOVERY SHIELD
          </span>
          <h1 style={{ margin: 0, fontSize: '1.35rem', color: '#f7ecd4' }}>
            界面渲染遭遇意外异常
          </h1>
          <p style={{ margin: 0, fontSize: '0.88rem', lineHeight: 1.7, color: '#cfc5b2' }}>
            系统已拦截本次崩溃以保护你的本地卷宗。建议先导出当前存档备份，再尝试刷新或重置回到标题页。
          </p>
          <pre
            style={{
              margin: 0,
              padding: '10px 12px',
              background: '#14110f',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              color: '#f295a2',
              fontSize: '0.78rem',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
            }}
          >
            {this.state.errorMessage}
          </pre>
          {this.state.exportStatus && (
            <div style={{ fontSize: '0.8rem', color: '#9ee0b8' }}>{this.state.exportStatus}</div>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 4 }}>
            <button
              type="button"
              onClick={() => void this.handleExportRawSave()}
              style={{
                padding: '9px 16px',
                background: '#8e2838',
                color: '#fdf7eb',
                border: '1px solid rgba(235, 198, 130, 0.5)',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              导出应急存档 JSON
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                padding: '9px 16px',
                background: 'transparent',
                color: '#f2e6cf',
                border: '1px solid rgba(212, 177, 106, 0.45)',
                cursor: 'pointer',
              }}
            >
              刷新重载页面
            </button>
            <button
              type="button"
              onClick={() => void this.handleResetToTitle()}
              style={{
                padding: '9px 16px',
                background: 'transparent',
                color: '#f295a2',
                border: '1px solid rgba(242, 149, 162, 0.4)',
                cursor: 'pointer',
              }}
            >
              清空异常存档并返回标题页
            </button>
          </div>
        </div>
      </div>
    );
  }
}
```

## 十一、全量数据真源 JSON（data/，共 22 份配置；generated/reverse_index.json 由 scripts/build-index.ts 生成）

### [59] `data/entities/combat_rules.json`

- **作用**：战斗核心规则常量（破甲增伤、咏唱打断概率、领域持续与上限、战败扣 10% 铜币回主城规则）。
- **规模**：31 行 / 847 字节

```json
{
  "combatMode": "TURN_BASED_WITH_INTENT_PREVIEW",
  "armorBreak": {
    "brokenBonusDamageRatio": 0.35,
    "brokenDurationTurns": 1,
    "interruptsEnemyCharge": true
  },
  "chant": {
    "interruptChanceOnHeavyHit": 0.35,
    "priorityOnRelease": true
  },
  "enchant": {
    "defaultDurationTurns": 3
  },
  "domain": {
    "defaultDurationTurns": 3,
    "maxActiveDomains": 1
  },
  "defeatPenalty": {
    "rescueFactionId": "faction_astral_ring",
    "returnNodeId": "town_greythorn",
    "copperLossRatio": 0.1,
    "copperLossRounding": "FLOOR",
    "loseEquipment": false,
    "loseInventoryMaterials": false,
    "restoreHpRatio": 0.5,
    "restoreEtherRatio": 0.5,
    "summary": "战败后由星环公会救援队拖回灰棘堡，扣除当前持有铜币的 10%（向下取整），绝不丢失任何装备与背包材料。"
  }
}
```

### [60] `data/entities/classes.json`

- **作用**：3 个基础职业 + 6 个二转职业的 Lv.1-Lv.10 成长表、转职条件、属性加成与被动定义。
- **规模**：418 行 / 15507 字节

```json
[
  {
    "id": "class_squire",
    "name": "见习剑士",
    "englishName": "Squire",
    "tier": 1,
    "parentClassId": null,
    "role": "稳健前排、破甲与反击",
    "description": "以盾剑与反击架势稳守战线的边境新人剑士，擅长看穿敌方重击意图并反手破防。",
    "skillIds": [
      "skill_diagonal_slash",
      "skill_shield_breaker",
      "skill_counter_stance",
      "skill_acid_blade"
    ],
    "levelGrowth": [
      { "level": 1, "expRequired": 0, "maxHp": 95, "maxEther": 16, "atk": 11, "matk": 6, "def": 7, "spd": 9 },
      { "level": 2, "expRequired": 80, "maxHp": 115, "maxEther": 18, "atk": 14, "matk": 7, "def": 9, "spd": 10 },
      { "level": 3, "expRequired": 210, "maxHp": 138, "maxEther": 20, "atk": 17, "matk": 8, "def": 11, "spd": 11 },
      { "level": 4, "expRequired": 410, "maxHp": 164, "maxEther": 22, "atk": 21, "matk": 9, "def": 14, "spd": 11 },
      { "level": 5, "expRequired": 700, "maxHp": 194, "maxEther": 25, "atk": 25, "matk": 10, "def": 17, "spd": 12 },
      { "level": 6, "expRequired": 1080, "maxHp": 228, "maxEther": 28, "atk": 30, "matk": 11, "def": 20, "spd": 13 },
      { "level": 7, "expRequired": 1560, "maxHp": 266, "maxEther": 31, "atk": 35, "matk": 12, "def": 24, "spd": 14 },
      { "level": 8, "expRequired": 2160, "maxHp": 308, "maxEther": 34, "atk": 41, "matk": 13, "def": 28, "spd": 15 },
      { "level": 9, "expRequired": 2900, "maxHp": 354, "maxEther": 37, "atk": 47, "matk": 14, "def": 32, "spd": 16 },
      { "level": 10, "expRequired": 3800, "maxHp": 404, "maxEther": 40, "atk": 54, "matk": 15, "def": 37, "spd": 17 }
    ],
    "promotionRequirements": null,
    "promotionBonus": null,
    "passives": []
  },
  {
    "id": "class_ranger",
    "name": "林地游侠",
    "englishName": "Ranger",
    "tier": 1,
    "parentClassId": null,
    "role": "高速先手、陷阱与介质箭",
    "description": "活跃在青苔林道的斥候弓手，依靠高先攻、酸液介质箭与荆棘领域掌控战场节奏。",
    "skillIds": [
      "skill_gale_volley",
      "skill_gap_snipe",
      "skill_acid_arrow",
      "skill_greythorn_snare"
    ],
    "levelGrowth": [
      { "level": 1, "expRequired": 0, "maxHp": 80, "maxEther": 18, "atk": 12, "matk": 8, "def": 5, "spd": 12 },
      { "level": 2, "expRequired": 80, "maxHp": 96, "maxEther": 20, "atk": 15, "matk": 9, "def": 7, "spd": 14 },
      { "level": 3, "expRequired": 210, "maxHp": 115, "maxEther": 23, "atk": 19, "matk": 10, "def": 9, "spd": 16 },
      { "level": 4, "expRequired": 410, "maxHp": 136, "maxEther": 26, "atk": 23, "matk": 12, "def": 11, "spd": 18 },
      { "level": 5, "expRequired": 700, "maxHp": 160, "maxEther": 29, "atk": 27, "matk": 13, "def": 13, "spd": 20 },
      { "level": 6, "expRequired": 1080, "maxHp": 188, "maxEther": 32, "atk": 32, "matk": 15, "def": 15, "spd": 22 },
      { "level": 7, "expRequired": 1560, "maxHp": 218, "maxEther": 35, "atk": 37, "matk": 17, "def": 18, "spd": 24 },
      { "level": 8, "expRequired": 2160, "maxHp": 252, "maxEther": 39, "atk": 43, "matk": 19, "def": 21, "spd": 27 },
      { "level": 9, "expRequired": 2900, "maxHp": 288, "maxEther": 43, "atk": 50, "matk": 21, "def": 24, "spd": 30 },
      { "level": 10, "expRequired": 3800, "maxHp": 328, "maxEther": 47, "atk": 57, "matk": 24, "def": 28, "spd": 33 }
    ],
    "promotionRequirements": null,
    "promotionBonus": null,
    "passives": []
  },
  {
    "id": "class_arcanist",
    "name": "星素学徒",
    "englishName": "Arcanist",
    "tier": 1,
    "parentClassId": null,
    "role": "咏唱爆发与战场护盾",
    "description": "专研地脉共鸣与星素护壁的年轻术士，通过咏唱地脉聚能轰碎重甲与钻地怪。",
    "skillIds": [
      "skill_ether_bolt",
      "skill_leyline_converge",
      "skill_starlight_aegis",
      "skill_starmoss_infusion"
    ],
    "levelGrowth": [
      { "level": 1, "expRequired": 0, "maxHp": 72, "maxEther": 26, "atk": 8, "matk": 12, "def": 4, "spd": 10 },
      { "level": 2, "expRequired": 80, "maxHp": 86, "maxEther": 30, "atk": 9, "matk": 16, "def": 5, "spd": 11 },
      { "level": 3, "expRequired": 210, "maxHp": 102, "maxEther": 34, "atk": 10, "matk": 20, "def": 7, "spd": 12 },
      { "level": 4, "expRequired": 410, "maxHp": 120, "maxEther": 39, "atk": 11, "matk": 25, "def": 9, "spd": 13 },
      { "level": 5, "expRequired": 700, "maxHp": 142, "maxEther": 44, "atk": 12, "matk": 30, "def": 11, "spd": 14 },
      { "level": 6, "expRequired": 1080, "maxHp": 166, "maxEther": 50, "atk": 13, "matk": 36, "def": 13, "spd": 15 },
      { "level": 7, "expRequired": 1560, "maxHp": 192, "maxEther": 56, "atk": 14, "matk": 42, "def": 15, "spd": 17 },
      { "level": 8, "expRequired": 2160, "maxHp": 220, "maxEther": 63, "atk": 15, "matk": 49, "def": 18, "spd": 18 },
      { "level": 9, "expRequired": 2900, "maxHp": 250, "maxEther": 70, "atk": 16, "matk": 56, "def": 21, "spd": 20 },
      { "level": 10, "expRequired": 3800, "maxHp": 284, "maxEther": 78, "atk": 18, "matk": 64, "def": 24, "spd": 22 }
    ],
    "promotionRequirements": null,
    "promotionBonus": null,
    "passives": []
  },
  {
    "id": "class_vanguard_knight",
    "name": "重装破阵骑士",
    "englishName": "Vanguard Knight",
    "tier": 2,
    "parentClassId": "class_squire",
    "role": "铁壁反击 · 蓄盾爆甲终结",
    "description": "见习剑士通过星环公会与铁砧工艺双重试炼后铸就的钢铁堡垒，专精巨盾迎击、反击震甲与护盾转化真伤。",
    "skillIds": [
      "skill_diagonal_slash",
      "skill_shield_breaker",
      "skill_counter_stance",
      "skill_acid_blade",
      "skill_aegis_bulwark",
      "skill_ironwall_charge"
    ],
    "levelGrowth": [],
    "promotionRequirements": {
      "minLevel": 5,
      "factionId": "faction_astral_ring",
      "minReputationRank": "BRONZE",
      "requiredKills": [
        { "monsterId": "mon_ironclad_bear", "count": 1 }
      ],
      "requiredMaterials": [
        { "materialId": "mat_ancient_forge_shard", "qty": 1 }
      ]
    },
    "promotionBonus": {
      "maxHp": 75,
      "maxEther": 6,
      "atk": 8,
      "matk": 0,
      "def": 14,
      "spd": 1
    },
    "passives": [
      {
        "id": "passive_concussive_counter",
        "name": "震荡还击",
        "trigger": "ON_COUNTER_SUCCESS",
        "armorBreakBonus": 1,
        "description": "开战自带铁壁护盾；每次触发 [反击] 额外施加 1 层 [破甲] 并立刻凝聚铁壁护盾。"
      },
      {
        "id": "passive_iron_resolve",
        "name": "重铠威压",
        "trigger": "WHILE_SHIELDED",
        "shieldedDamageBonusRatio": 0.2,
        "shieldedDamageReductionRatio": 0.15,
        "description": "持有护盾期间，物理攻击伤害额外 +20%，且受到的敌方伤害额外降低 15%。"
      }
    ]
  },
  {
    "id": "class_crimson_blademaster",
    "name": "猩红剑圣",
    "englishName": "Crimson Blademaster",
    "tier": 2,
    "parentClassId": "class_squire",
    "role": "弃盾极速连斩 · 嗜血残血处决",
    "description": "舍弃笨重巨盾、将一切托付于锋刃与身法的极攻剑道宗师，凭借凌厉连斩吸血续航并以绝命拔刀斩杀残血强敌。",
    "skillIds": [
      "skill_diagonal_slash",
      "skill_shield_breaker",
      "skill_counter_stance",
      "skill_acid_blade",
      "skill_crimson_flurry",
      "skill_judgment_iaido"
    ],
    "levelGrowth": [],
    "promotionRequirements": {
      "minLevel": 5,
      "factionId": "faction_astral_ring",
      "minReputationRank": "BRONZE",
      "requiredKills": [
        { "monsterId": "mon_ironclad_bear", "count": 1 }
      ],
      "requiredMaterials": [
        { "materialId": "mat_ancient_forge_shard", "qty": 1 }
      ]
    },
    "promotionBonus": {
      "maxHp": 35,
      "maxEther": 6,
      "atk": 18,
      "matk": 0,
      "def": 3,
      "spd": 8
    },
    "passives": [
      {
        "id": "passive_crimson_lifesteal",
        "name": "剑意嗜血",
        "trigger": "ON_PHYSICAL_HIT",
        "lifestealRatio": 0.18,
        "description": "每次物理攻击命中敌方时，将造成伤害的 18% 转化为自身生命回复。"
      },
      {
        "id": "passive_blade_execution",
        "name": "绝命剑心",
        "trigger": "ON_LOW_HP_TARGET",
        "executeThresholdRatio": 0.5,
        "executeBonusDamageRatio": 0.3,
        "flatCritBonus": 0.15,
        "description": "所有物理攻击暴击率恒定 +15%；对生命值低于 50% 的目标伤害额外 +30%。"
      }
    ]
  },
  {
    "id": "class_star_stalker",
    "name": "狙翎",
    "englishName": "Sniper",
    "tier": 2,
    "parentClassId": "class_ranger",
    "role": "极速穿甲狙杀 · 破防暴击处决",
    "description": "林地游侠历经赤铁领主讨伐试炼后觉醒的狙翎，擅长极速先攻、无视重甲并以星陨齐射瞬间处决破防巨兽。",
    "skillIds": [
      "skill_gale_volley",
      "skill_gap_snipe",
      "skill_acid_arrow",
      "skill_greythorn_snare",
      "skill_shadow_mark",
      "skill_starfall_salvo"
    ],
    "levelGrowth": [],
    "promotionRequirements": {
      "minLevel": 5,
      "factionId": "faction_astral_ring",
      "minReputationRank": "BRONZE",
      "requiredKills": [
        { "monsterId": "mon_ironclad_bear", "count": 1 }
      ],
      "requiredMaterials": [
        { "materialId": "mat_thorn_antler_branch", "qty": 1 }
      ]
    },
    "promotionBonus": {
      "maxHp": 40,
      "maxEther": 8,
      "atk": 14,
      "matk": 2,
      "def": 4,
      "spd": 11
    },
    "passives": [
      {
        "id": "passive_predator_mark",
        "name": "猎手印记",
        "trigger": "ON_ARMOR_BREAK",
        "description": "攻击处于 [破防] 状态的敌方目标时，暴击率额外 +25% 且伤害额外 +20%。"
      },
      {
        "id": "passive_star_pierce",
        "name": "星矢贯甲",
        "trigger": "ALWAYS_ACTIVE",
        "ignoreDefBonusRatio": 0.2,
        "description": "战斗首回合必获先攻暴击 +25%；所有物理攻击额外无视目标 20% 防御。"
      }
    ]
  },
  {
    "id": "class_verdant_warden",
    "name": "风行者",
    "englishName": "Wind Walker",
    "tier": 2,
    "parentClassId": "class_ranger",
    "role": "腐毒削攻消耗 · 古森荆棘领域",
    "description": "深谙青苔古林毒理与星苔藤阵的风行者，以灵动游击与翠绿剧毒削弱强敌攻势，并借助荆棘领域构筑攻防一体的致命陷阱。",
    "skillIds": [
      "skill_gale_volley",
      "skill_gap_snipe",
      "skill_acid_arrow",
      "skill_greythorn_snare",
      "skill_venom_barrage",
      "skill_ancient_bramble"
    ],
    "levelGrowth": [],
    "promotionRequirements": {
      "minLevel": 5,
      "factionId": "faction_astral_ring",
      "minReputationRank": "BRONZE",
      "requiredKills": [
        { "monsterId": "mon_ironclad_bear", "count": 1 }
      ],
      "requiredMaterials": [
        { "materialId": "mat_thorn_antler_branch", "qty": 1 }
      ]
    },
    "promotionBonus": {
      "maxHp": 60,
      "maxEther": 12,
      "atk": 8,
      "matk": 12,
      "def": 8,
      "spd": 7
    },
    "passives": [
      {
        "id": "passive_venom_bloom",
        "name": "腐毒蔓延",
        "trigger": "ON_ENEMY_DOT",
        "dotBonusDamage": 12,
        "dotEnemyAtkReductionRatio": 0.15,
        "description": "敌方处于腐蚀掉血状态时，每回合额外承受 12 点腐毒伤害，且其造成的攻击伤害降低 15%。"
      },
      {
        "id": "passive_thorn_sanctuary",
        "name": "荆棘共生",
        "trigger": "ON_DOMAIN_ACTIVE",
        "domainDamageBonusRatio": 0.6,
        "domainTurnShieldGain": 12,
        "description": "己方 [领域] 生效期间，领域触发伤害额外 +60%，且每回合初为自身凝聚 12 点荆棘护盾。"
      }
    ]
  },
  {
    "id": "class_leyline_artificer",
    "name": "魔导工匠",
    "englishName": "Arcane Artificer",
    "tier": 2,
    "parentClassId": "class_arcanist",
    "role": "魔导炮台矩阵 · 稳健阵地护壁",
    "description": "星素学徒融合古代锻炉秘术与纯星铁砂后晋升的魔导工匠，通过部署持久自动炮台与构装障壁牢牢掌控中长线战局。",
    "skillIds": [
      "skill_ether_bolt",
      "skill_leyline_converge",
      "skill_starlight_aegis",
      "skill_starmoss_infusion",
      "skill_leyline_turret",
      "skill_overload_nova"
    ],
    "levelGrowth": [],
    "promotionRequirements": {
      "minLevel": 5,
      "factionId": "faction_astral_ring",
      "minReputationRank": "BRONZE",
      "requiredKills": [
        { "monsterId": "mon_ironclad_bear", "count": 1 }
      ],
      "requiredMaterials": [
        { "materialId": "mat_pure_star_iron_sand", "qty": 1 }
      ]
    },
    "promotionBonus": {
      "maxHp": 55,
      "maxEther": 16,
      "atk": 2,
      "matk": 11,
      "def": 12,
      "spd": 3
    },
    "passives": [
      {
        "id": "passive_construct_resonance",
        "name": "炉芯共鸣",
        "trigger": "ON_CONSTRUCT_ACTIVE",
        "armorBreakBonus": 1,
        "description": "展开 [构装] 炮台时，炮台每次自动齐射额外削减目标 1 层护甲且伤害 +25%。"
      },
      {
        "id": "passive_construct_ward",
        "name": "构装障壁",
        "trigger": "ON_CONSTRUCT_ACTIVE",
        "constructTurnShieldGain": 16,
        "constructBonusTurns": 1,
        "description": "构装炮台基础持续时间 +1 回合；炮台在场时每回合初自动为自身凝聚 16 点魔导护盾。"
      }
    ]
  },
  {
    "id": "class_astral_archmage",
    "name": "大魔导师",
    "englishName": "Archmage",
    "tier": 2,
    "parentClassId": "class_arcanist",
    "role": "霸体禁忌咏唱 · 毁灭星陨核爆",
    "description": "窥破星辉秘典终极奥义的大魔导师，以不可打断的星界咏唱引动星穹坠落，用纯粹法术洪流碾碎一切重甲壁垒。",
    "skillIds": [
      "skill_ether_bolt",
      "skill_leyline_converge",
      "skill_starlight_aegis",
      "skill_starmoss_infusion",
      "skill_astral_meteor",
      "skill_ether_shatter"
    ],
    "levelGrowth": [],
    "promotionRequirements": {
      "minLevel": 5,
      "factionId": "faction_astral_ring",
      "minReputationRank": "BRONZE",
      "requiredKills": [
        { "monsterId": "mon_ironclad_bear", "count": 1 }
      ],
      "requiredMaterials": [
        { "materialId": "mat_pure_star_iron_sand", "qty": 1 }
      ]
    },
    "promotionBonus": {
      "maxHp": 25,
      "maxEther": 22,
      "atk": 0,
      "matk": 20,
      "def": 3,
      "spd": 6
    },
    "passives": [
      {
        "id": "passive_astral_focus",
        "name": "星界专注",
        "trigger": "ON_CHANT",
        "chantInterruptImmune": true,
        "chantShieldBonus": 22,
        "description": "[咏唱] 蓄力期间绝对免疫重击打断，且进入咏唱瞬间自动展开 22 点星穹护壁。"
      },
      {
        "id": "passive_supernova_echo",
        "name": "超新星回响",
        "trigger": "ON_MAGIC_BURST",
        "magicBurstBonusRatio": 0.28,
        "magicBurstArmorBreakBonus": 1,
        "description": "消耗星素的法术伤害额外 +28%，且每次释放法术冲击时额外削减目标 1 层护甲。"
      }
    ]
  }
]
```

### [61] `data/entities/skills.json`

- **作用**：24 个职业战技的消耗、倍率、破甲、附魔、领域、构装体与催化试剂配置。
- **规模**：343 行 / 10850 字节

```json
[
  {
    "id": "skill_diagonal_slash",
    "name": "斜斩",
    "classId": "class_squire",
    "tags": [],
    "damageType": "PHYSICAL",
    "etherCost": 0,
    "etherGain": 3,
    "powerMultiplier": 1.0,
    "description": "稳定的基础物理斩击，并回复 3 点战意/星素。"
  },
  {
    "id": "skill_shield_breaker",
    "name": "破盾重击",
    "classId": "class_squire",
    "tags": ["ARMOR_BREAK"],
    "damageType": "PHYSICAL",
    "etherCost": 4,
    "etherGain": 0,
    "powerMultiplier": 1.25,
    "armorBreak": 2,
    "brokenTargetBonusRatio": 0.4,
    "description": "削减目标 2 层护甲；若目标已处于破防态，则本次伤害额外 +40%。"
  },
  {
    "id": "skill_counter_stance",
    "name": "迎击架势",
    "classId": "class_squire",
    "tags": ["COUNTER"],
    "damageType": "PHYSICAL",
    "etherCost": 3,
    "etherGain": 0,
    "powerMultiplier": 1.1,
    "stanceDamageReduction": 0.35,
    "description": "进入反击架势，本回合受到物理伤害降低 35%，受击时立刻触发一次免费还击。"
  },
  {
    "id": "skill_acid_blade",
    "name": "矿酸涂刃",
    "classId": "class_squire",
    "tags": ["ENCHANT"],
    "damageType": "NONE",
    "etherCost": 4,
    "etherGain": 0,
    "enchantDurationTurns": 3,
    "optionalReagent": {
      "materialId": "mat_lizard_acid_sac",
      "qty": 1
    },
    "enchantEffect": {
      "basicAttackArmorBreak": 1
    },
    "description": "消耗基础星素（或 1 份岩蜥酸囊免星素释放），3 回合内普攻额外附带 1 层削甲。"
  },
  {
    "id": "skill_gale_volley",
    "name": "疾风连射",
    "classId": "class_ranger",
    "tags": [],
    "damageType": "PHYSICAL",
    "etherCost": 0,
    "etherGain": 3,
    "powerMultiplier": 0.65,
    "hitCount": 2,
    "guaranteedHitLowArmor": true,
    "description": "快速射出 2 支轻箭，对低甲敏捷目标（如长耳岩兔）必中，并回复 3 点星素。"
  },
  {
    "id": "skill_gap_snipe",
    "name": "穿隙狙击",
    "classId": "class_ranger",
    "tags": ["ARMOR_BREAK"],
    "damageType": "PHYSICAL",
    "etherCost": 4,
    "etherGain": 0,
    "powerMultiplier": 1.3,
    "ignoreDefRatio": 0.3,
    "armorBreak": 1,
    "description": "瞄准甲缝射击，无视目标 30% 防御并削减 1 层护甲。"
  },
  {
    "id": "skill_acid_arrow",
    "name": "酸液涂箭",
    "classId": "class_ranger",
    "tags": ["ENCHANT"],
    "damageType": "NONE",
    "etherCost": 4,
    "etherGain": 0,
    "enchantDurationTurns": 3,
    "optionalReagent": {
      "materialId": "mat_lizard_acid_sac",
      "qty": 1
    },
    "enchantEffect": {
      "applyDotDamage": 10,
      "applyDotTurns": 2
    },
    "description": "消耗基础星素（或 1 份岩蜥酸囊免星素释放），3 回合内射击附带 2 回合持续腐蚀掉血。"
  },
  {
    "id": "skill_greythorn_snare",
    "name": "灰棘陷阵",
    "classId": "class_ranger",
    "tags": ["DOMAIN"],
    "damageType": "TRUE",
    "etherCost": 6,
    "etherGain": 0,
    "domainDurationTurns": 3,
    "domainEffect": {
      "enemyActionFixedDamage": 12
    },
    "description": "展开持续 3 回合的荆棘地带领域，敌方每次行动固定损失 12 点生命（可克制钻地目标）。"
  },
  {
    "id": "skill_ether_bolt",
    "name": "星素飞弹",
    "classId": "class_arcanist",
    "tags": [],
    "damageType": "MAGICAL",
    "etherCost": 0,
    "etherGain": 4,
    "powerMultiplier": 1.05,
    "ignoresPhysicalArmor": true,
    "description": "稳定的法术星素飞弹，不受高物理防御与钻地影响，并回复 4 点星素。"
  },
  {
    "id": "skill_leyline_converge",
    "name": "地脉聚能",
    "classId": "class_arcanist",
    "tags": ["CHANT", "ARMOR_BREAK"],
    "damageType": "MAGICAL",
    "etherCost": 6,
    "etherGain": 0,
    "chantTurns": 1,
    "powerMultiplier": 2.15,
    "armorBreak": 2,
    "aoe": true,
    "description": "蓄力咏唱 1 回合，下回合优先释放高额星素冲击并削减敌方全体 2 层护甲。"
  },
  {
    "id": "skill_starlight_aegis",
    "name": "星辉护壁",
    "classId": "class_arcanist",
    "tags": ["DOMAIN"],
    "damageType": "NONE",
    "etherCost": 5,
    "etherGain": 0,
    "domainDurationTurns": 3,
    "domainEffect": {
      "turnStartShieldGain": 18
    },
    "description": "展开持续 3 回合的星素屏障领域，每回合初为己方恢复 18 点护盾。"
  },
  {
    "id": "skill_starmoss_infusion",
    "name": "星苔灌注",
    "classId": "class_arcanist",
    "tags": ["ENCHANT"],
    "damageType": "NONE",
    "etherCost": 3,
    "etherGain": 0,
    "enchantDurationTurns": 3,
    "optionalReagent": {
      "materialId": "mat_glowing_starmoss",
      "qty": 1
    },
    "enchantEffect": {
      "basicAttackEtherRestore": 4
    },
    "description": "消耗星素（或 1 份发光星苔免星素释放）赋予法杖星苔共鸣，3 回合内攻击额外回复 4 点星素。"
  },
  {
    "id": "skill_aegis_bulwark",
    "name": "圣盾壁垒",
    "classId": "class_vanguard_knight",
    "tags": ["COUNTER"],
    "damageType": "PHYSICAL",
    "etherCost": 4,
    "etherGain": 0,
    "powerMultiplier": 1.25,
    "stanceDamageReduction": 0.45,
    "selfShieldDefRatio": 1.1,
    "selfShieldMin": 26,
    "description": "重装破阵骑士专属技：立刻凝聚高额铁壁护盾（按防御 110%，最低 26 点）并进入强韧迎击架势，受物理伤害降低 45% 且受击免费强力反击。"
  },
  {
    "id": "skill_ironwall_charge",
    "name": "铁壁突进",
    "classId": "class_vanguard_knight",
    "tags": ["ARMOR_BREAK"],
    "damageType": "TRUE",
    "etherCost": 5,
    "etherGain": 0,
    "powerMultiplier": 1.0,
    "armorBreak": 2,
    "consumesShieldAsTrueDamage": true,
    "description": "重装破阵骑士专属技：消耗自身当前全部护盾值，转化为等量真实破甲伤害并削减 2 层护甲。"
  },
  {
    "id": "skill_crimson_flurry",
    "name": "绯红乱舞",
    "classId": "class_crimson_blademaster",
    "tags": ["ARMOR_BREAK"],
    "damageType": "PHYSICAL",
    "etherCost": 4,
    "etherGain": 0,
    "powerMultiplier": 0.62,
    "hitCount": 3,
    "armorBreak": 1,
    "description": "猩红剑圣专属技：高速连续挥出 3 道猩红剑气并削减 1 层护甲，每段皆独立触发暴击与「剑意嗜血」回复。"
  },
  {
    "id": "skill_judgment_iaido",
    "name": "断罪居合",
    "classId": "class_crimson_blademaster",
    "tags": ["ARMOR_BREAK"],
    "damageType": "PHYSICAL",
    "etherCost": 6,
    "etherGain": 0,
    "powerMultiplier": 1.95,
    "ignoreDefRatio": 0.5,
    "armorBreak": 2,
    "executeCritThresholdRatio": 0.5,
    "description": "猩红剑圣专属技：无视目标 50% 防御并削减 2 层护甲的绝命拔刀一闪；若目标生命低于 50% 则必定暴击。"
  },
  {
    "id": "skill_shadow_mark",
    "name": "猎影穿甲",
    "classId": "class_star_stalker",
    "tags": ["ARMOR_BREAK"],
    "damageType": "PHYSICAL",
    "etherCost": 4,
    "etherGain": 0,
    "powerMultiplier": 1.4,
    "ignoreDefRatio": 0.45,
    "armorBreak": 2,
    "brokenTargetBonusRatio": 0.35,
    "description": "狙翎专属技：无视目标 45% 防御并削减 2 层护甲；对已破防目标伤害额外 +35%。"
  },
  {
    "id": "skill_starfall_salvo",
    "name": "星陨齐射",
    "classId": "class_star_stalker",
    "tags": ["ARMOR_BREAK"],
    "damageType": "PHYSICAL",
    "etherCost": 6,
    "etherGain": 0,
    "powerMultiplier": 0.62,
    "hitCount": 3,
    "armorBreak": 2,
    "brokenTargetBonusRatio": 0.5,
    "description": "狙翎专属技：连续射出 3 支星矢，共削减 2 层护甲；对已破防目标伤害额外 +50%。"
  },
  {
    "id": "skill_venom_barrage",
    "name": "蚀骨毒雨",
    "classId": "class_verdant_warden",
    "tags": ["ARMOR_BREAK"],
    "damageType": "PHYSICAL",
    "etherCost": 4,
    "etherGain": 0,
    "powerMultiplier": 1.15,
    "armorBreak": 1,
    "directDotDamage": 18,
    "directDotTurns": 3,
    "description": "风行者专属技：倾泻淬毒箭雨削减 1 层护甲，并直接使目标陷入 3 回合腐蚀掉血（每回合基础 18 点伤害）。"
  },
  {
    "id": "skill_ancient_bramble",
    "name": "古森绞杀阵",
    "classId": "class_verdant_warden",
    "tags": ["DOMAIN"],
    "damageType": "TRUE",
    "etherCost": 6,
    "etherGain": 0,
    "domainDurationTurns": 4,
    "domainDeployArmorBreak": 1,
    "domainEffect": {
      "enemyActionFixedDamage": 22
    },
    "description": "风行者专属技：展开持续 4 回合的古森绞杀领域并瞬间削减敌方 1 层护甲，敌方每次行动承受高额穿刺真伤（克制钻地）。"
  },
  {
    "id": "skill_leyline_turret",
    "name": "星枢魔导炮台",
    "classId": "class_leyline_artificer",
    "tags": ["CONSTRUCT"],
    "damageType": "MAGICAL",
    "etherCost": 6,
    "etherGain": 0,
    "constructDurationTurns": 3,
    "constructDamageMultiplier": 0.75,
    "constructDeployShield": 12,
    "ignoresPhysicalArmor": true,
    "description": "魔导工匠专属技：立刻凝聚 12 点护盾并展开自动轰击的星素炮台，每回合玩家行动后自动齐射目标。"
  },
  {
    "id": "skill_overload_nova",
    "name": "过载星爆",
    "classId": "class_leyline_artificer",
    "tags": ["ARMOR_BREAK"],
    "damageType": "MAGICAL",
    "etherCost": 6,
    "etherGain": 0,
    "powerMultiplier": 1.65,
    "armorBreak": 1,
    "ignoresPhysicalArmor": true,
    "constructSynergyBonusRatio": 0.35,
    "constructExtendTurns": 1,
    "description": "魔导工匠专属技：瞬发无视护甲的星素爆裂并削减 1 层护甲；若场上已展开 [构装] 炮台，伤害额外 +35% 且炮台延长 1 回合。"
  },
  {
    "id": "skill_astral_meteor",
    "name": "星穹坠落",
    "classId": "class_astral_archmage",
    "tags": ["CHANT", "ARMOR_BREAK"],
    "damageType": "MAGICAL",
    "etherCost": 7,
    "etherGain": 0,
    "chantTurns": 1,
    "powerMultiplier": 2.75,
    "armorBreak": 3,
    "ignoresPhysicalArmor": true,
    "aoe": true,
    "description": "大魔导师专属技：蓄力咏唱 1 回合后优先引动星穹坠落，对敌方全体造成 275% 魔攻无视护甲毁灭法伤并击碎 3 层护甲。"
  },
  {
    "id": "skill_ether_shatter",
    "name": "星辉裂解",
    "classId": "class_astral_archmage",
    "tags": ["ARMOR_BREAK"],
    "damageType": "MAGICAL",
    "etherCost": 5,
    "etherGain": 0,
    "powerMultiplier": 1.6,
    "armorBreak": 1,
    "brokenTargetBonusRatio": 0.55,
    "ignoresPhysicalArmor": true,
    "description": "大魔导师专属技：瞬发高度凝聚的星素裂解光束（无视物理防御）并削减 1 层护甲；对已破防目标伤害额外 +55%。"
  }
]
```

### [62] `data/entities/monsters.json`

- **作用**：11 种跨三片野外区域的魔物属性、初始护甲、意图循环与 Slot A/B/C 三层掉落表。
- **规模**：491 行 / 17778 字节

```json
[
  {
    "id": "mon_moss_beetle",
    "name": "苔背甲虫",
    "niche": "PREY",
    "nicheLabel": "底层/食腐",
    "regionId": "region_moss_trail",
    "habitatNodeIds": ["moss_camp", "moss_ford"],
    "recommendedLevel": 1,
    "description": "背甲覆满潮湿星苔的巨型食腐甲虫，惯于蜷缩硬壳抵挡钝击。",
    "stats": {
      "hp": 55,
      "atk": 11,
      "def": 8,
      "spd": 6
    },
    "initialArmorStacks": 2,
    "traits": ["HIGH_ARMOR_VULNERABLE_TO_BREAK"],
    "mechanicSummary": "初始带 2 层护甲，受 [破甲] 后极易破防。",
    "respawnCooldownDays": 0,
    "expReward": 18,
    "copperReward": { "min": 8, "max": 14 },
    "intentPattern": [
      { "id": "beetle_ram", "type": "ATTACK", "label": "甲壳冲撞", "damageMultiplier": 1.0 },
      { "id": "beetle_harden", "type": "BUFF_ARMOR", "label": "蜷壳凝甲", "armorGain": 1, "maxArmorStacks": 2, "cooldownTurns": 2, "fallbackIntentId": "beetle_ram" }
    ],
    "loot": {
      "slotA": [
        { "materialId": "mat_tough_moss_shell", "minQty": 1, "maxQty": 2 }
      ],
      "slotB": {
        "emptyWeight": 65,
        "entries": [
          { "materialId": "mat_glowing_starmoss", "minQty": 1, "maxQty": 1, "weight": 35 }
        ]
      },
      "slotC": []
    }
  },
  {
    "id": "mon_rock_hare",
    "name": "长耳岩兔",
    "niche": "PREY",
    "nicheLabel": "底层/草食",
    "regionId": "region_moss_trail",
    "habitatNodeIds": ["moss_camp", "moss_ford"],
    "recommendedLevel": 1,
    "description": "在碎石浅滩与伐木营地间高速穿梭的草食野兽，受惊或重伤时极善逃遁。",
    "stats": {
      "hp": 45,
      "atk": 9,
      "def": 4,
      "spd": 14
    },
    "initialArmorStacks": 0,
    "traits": ["HIGH_SPEED", "FLEE_AT_LOW_HP"],
    "fleeThresholdHpRatio": 0.3,
    "mechanicSummary": "高先攻，残血有概率逃跑。",
    "respawnCooldownDays": 0,
    "expReward": 16,
    "copperReward": { "min": 6, "max": 12 },
    "intentPattern": [
      { "id": "hare_kick", "type": "ATTACK", "label": "疾蹄蹬击", "damageMultiplier": 0.95 },
      { "id": "hare_dart", "type": "ATTACK", "label": "碎石跃踢", "damageMultiplier": 1.1 }
    ],
    "loot": {
      "slotA": [
        { "materialId": "mat_soft_hare_pelt", "minQty": 1, "maxQty": 2 }
      ],
      "slotB": {
        "emptyWeight": 60,
        "entries": [
          { "materialId": "mat_soft_hare_pelt", "minQty": 1, "maxQty": 1, "weight": 40 }
        ]
      },
      "slotC": []
    }
  },
  {
    "id": "mon_grey_jackal",
    "name": "灰鬃豺狼",
    "niche": "PREDATOR",
    "nicheLabel": "中层/掠食者",
    "regionId": "region_moss_trail",
    "habitatNodeIds": ["moss_ford", "moss_hollow"],
    "recommendedLevel": 2,
    "description": "成群游荡在林道深处的灰毛掠食者，猎物稀缺时会南下袭击伐木营地商路。",
    "stats": {
      "hp": 85,
      "atk": 17,
      "def": 7,
      "spd": 12
    },
    "initialArmorStacks": 0,
    "traits": ["TARGETS_LOW_DEF", "ROAD_BLOCKADE_DRIVER"],
    "mechanicSummary": "偏爱攻击低防目标，种群高或底层猎物枯竭时封锁伐木营地商路。",
    "respawnCooldownDays": 0,
    "expReward": 32,
    "copperReward": { "min": 16, "max": 26 },
    "intentPattern": [
      { "id": "jackal_bite", "type": "ATTACK", "label": "撕喉扑咬", "damageMultiplier": 1.0 },
      { "id": "jackal_rend", "type": "HEAVY_ATTACK", "label": "疾袭裂伤", "damageMultiplier": 1.3 }
    ],
    "loot": {
      "slotA": [
        { "materialId": "mat_grey_jackal_fang", "minQty": 1, "maxQty": 2 }
      ],
      "slotB": {
        "emptyWeight": 55,
        "entries": [
          { "materialId": "mat_supple_jackal_sinew", "minQty": 1, "maxQty": 1, "weight": 45 }
        ]
      },
      "slotC": []
    }
  },
  {
    "id": "mon_thorn_stag",
    "name": "棘角古鹿",
    "niche": "APEX",
    "nicheLabel": "精英/领地主",
    "regionId": "region_moss_trail",
    "habitatNodeIds": ["moss_hollow"],
    "recommendedLevel": 3,
    "description": "盘踞枯树洞穴的星素异化古鹿，枯枝般的双角缠满发光星苔，能引导地脉愈合伤势。",
    "stats": {
      "hp": 190,
      "atk": 24,
      "def": 12,
      "spd": 11
    },
    "initialArmorStacks": 2,
    "traits": ["ELITE", "PERIODIC_HEAL_INTERRUPTIBLE"],
    "mechanicSummary": "受伤后蓄力展开星苔微光回复生命（每场最多成功愈合 2 次），可用 [破甲] 破防或震荡打断。",
    "respawnCooldownDays": 5,
    "expReward": 85,
    "copperReward": { "min": 45, "max": 65 },
    "intentPattern": [
      { "id": "stag_gore", "type": "ATTACK", "label": "棘角顶刺", "damageMultiplier": 1.05 },
      { "id": "stag_charge_heal", "type": "CHARGE", "label": "聚拢星苔微光（蓄力回血）", "interruptible": true, "hpBelowRatio": 0.99, "fallbackIntentId": "stag_gore" },
      { "id": "stag_release_heal", "type": "HEAL", "label": "星苔微光愈合", "healAmount": 42, "armorGain": 1, "hpBelowRatio": 0.99, "maxUses": 2, "maxArmorStacks": 2, "fallbackIntentId": "stag_gore" }
    ],
    "loot": {
      "slotA": [
        { "materialId": "mat_glowing_starmoss", "minQty": 2, "maxQty": 2 }
      ],
      "slotB": {
        "emptyWeight": 50,
        "entries": [
          { "materialId": "mat_tough_moss_shell", "minQty": 2, "maxQty": 2, "weight": 50 }
        ]
      },
      "slotC": [
        {
          "materialId": "mat_thorn_antler_branch",
          "minQty": 1,
          "maxQty": 1,
          "baseChance": 0.25,
          "pityThreshold": 4
        }
      ]
    }
  },
  {
    "id": "mon_ore_mole",
    "name": "噬矿地鼠",
    "niche": "PREY",
    "nicheLabel": "底层/食矿",
    "regionId": "region_red_iron_gorge",
    "habitatNodeIds": ["gorge_entrance", "gorge_vent"],
    "recommendedLevel": 3,
    "description": "以啃食赤铁脉和矿谷粗盐为生的掘地兽，受惊时会钻入矿渣规避直击。",
    "stats": {
      "hp": 75,
      "atk": 14,
      "def": 11,
      "spd": 8
    },
    "initialArmorStacks": 1,
    "traits": ["BURROW_EVADE_BASIC"],
    "mechanicSummary": "钻地规避单次普攻，[领域] 或 [附魔] 及法术伤害可有效克制。",
    "respawnCooldownDays": 0,
    "expReward": 28,
    "copperReward": { "min": 14, "max": 22 },
    "intentPattern": [
      { "id": "mole_claw", "type": "ATTACK", "label": "矿爪掘击", "damageMultiplier": 1.0 },
      { "id": "mole_burrow", "type": "BURROW", "label": "钻入矿渣（规避下一次普攻）", "cooldownTurns": 2, "fallbackIntentId": "mole_claw" },
      { "id": "mole_surge", "type": "ATTACK", "label": "碎石扑击", "damageMultiplier": 1.1 }
    ],
    "loot": {
      "slotA": [
        { "materialId": "mat_raw_red_iron", "minQty": 1, "maxQty": 2 }
      ],
      "slotB": {
        "emptyWeight": 55,
        "entries": [
          { "materialId": "mat_gorge_coarse_salt", "minQty": 1, "maxQty": 1, "weight": 45 }
        ]
      },
      "slotC": [
        {
          "materialId": "mat_pure_star_iron_sand",
          "minQty": 1,
          "maxQty": 1,
          "baseChance": 0.15,
          "pityThreshold": 7
        }
      ]
    }
  },
  {
    "id": "mon_red_claw_lizard",
    "name": "赤爪岩蜥",
    "niche": "PREDATOR",
    "nicheLabel": "中层/掠食者",
    "regionId": "region_red_iron_gorge",
    "habitatNodeIds": ["gorge_entrance", "gorge_vent"],
    "recommendedLevel": 4,
    "description": "潜伏于硫磺蒸汽裂隙的厚鳞岩蜥，咽喉酸囊能喷出腐蚀盔甲的强酸。",
    "stats": {
      "hp": 120,
      "atk": 22,
      "def": 10,
      "spd": 10
    },
    "initialArmorStacks": 1,
    "traits": ["CORROSIVE_DEBUFF", "TELEGRAPHED_ACID_SPIT"],
    "mechanicSummary": "攻击附带腐蚀（降防），蓄力酸液喷吐前有明确意图预告。",
    "respawnCooldownDays": 0,
    "expReward": 48,
    "copperReward": { "min": 26, "max": 38 },
    "intentPattern": [
      { "id": "lizard_slash", "type": "ATTACK", "label": "赤爪横扫", "damageMultiplier": 1.0 },
      { "id": "lizard_charge_acid", "type": "CHARGE", "label": "鼓起酸囊（下回合酸液喷吐）", "interruptible": true },
      { "id": "lizard_acid_spit", "type": "DEBUFF_ATTACK", "label": "腐蚀酸液喷吐", "damageMultiplier": 1.35, "debuff": "CORRODED" }
    ],
    "loot": {
      "slotA": [
        { "materialId": "mat_lizard_acid_sac", "minQty": 1, "maxQty": 1 }
      ],
      "slotB": {
        "emptyWeight": 50,
        "entries": [
          { "materialId": "mat_raw_red_iron", "minQty": 2, "maxQty": 2, "weight": 50 }
        ]
      },
      "slotC": [
        {
          "materialId": "mat_pure_star_iron_sand",
          "minQty": 1,
          "maxQty": 1,
          "baseChance": 0.18,
          "pityThreshold": 6
        }
      ]
    }
  },
  {
    "id": "mon_ironclad_bear",
    "name": "铁甲岩熊",
    "niche": "LORD",
    "nicheLabel": "区域领主",
    "regionId": "region_red_iron_gorge",
    "habitatNodeIds": ["gorge_shaft"],
    "recommendedLevel": 5,
    "description": "常年吞食赤铁与星素结晶的巨兽，体表凝结四层厚重赤铁岩甲，是 MVP 阶段的终局讨伐目标。",
    "stats": {
      "hp": 340,
      "atk": 34,
      "def": 18,
      "spd": 8
    },
    "initialArmorStacks": 4,
    "traits": ["REGION_LORD", "HEAVY_ROCK_ARMOR", "TELEGRAPHED_SLAM"],
    "mechanicSummary": "初始 4 层岩甲，蓄力重拍需用 [反击] 或 [破甲] 化解；讨伐后使赤铁矿谷进入 14 日丰饶期。",
    "respawnCooldownDays": 14,
    "expReward": 180,
    "copperReward": { "min": 110, "max": 150 },
    "intentPattern": [
      { "id": "bear_swipe", "type": "ATTACK", "label": "铁掌横拍", "damageMultiplier": 1.0 },
      { "id": "bear_charge_slam", "type": "CHARGE", "label": "高举岩臂（下回合地裂重拍）", "interruptible": true },
      { "id": "bear_seismic_slam", "type": "HEAVY_ATTACK", "label": "地裂重拍", "damageMultiplier": 1.65 },
      { "id": "bear_rock_shell", "type": "BUFF_ARMOR", "label": "赤铁凝甲", "armorGain": 2, "maxArmorStacks": 4, "cooldownTurns": 2, "fallbackIntentId": "bear_swipe" }
    ],
    "loot": {
      "slotA": [
        { "materialId": "mat_hard_rock_bear_hide", "minQty": 2, "maxQty": 2 }
      ],
      "slotB": {
        "emptyWeight": 0,
        "entries": [
          { "materialId": "mat_refined_iron_ingot", "minQty": 1, "maxQty": 1, "weight": 50 },
          { "materialId": "mat_pure_star_iron_sand", "minQty": 1, "maxQty": 1, "weight": 50 }
        ]
      },
      "slotC": [
        {
          "materialId": "mat_rock_bear_crystal_core",
          "minQty": 1,
          "maxQty": 1,
          "baseChance": 0.35,
          "pityThreshold": 3
        },
        {
          "materialId": "mat_ancient_forge_shard",
          "minQty": 1,
          "maxQty": 1,
          "baseChance": 0.3,
          "pityThreshold": 3
        }
      ]
    }
  },
  {
    "id": "mon_frost_moth",
    "name": "霜鳞夜蛾",
    "niche": "PREY",
    "nicheLabel": "底层/星素食客",
    "regionId": "region_froststar_rift",
    "habitatNodeIds": ["frost_ridge", "frost_glacier"],
    "recommendedLevel": 6,
    "description": "振翼撒落冰晶磷粉的高原夜蛾，身姿轻捷却以游离星素为食，是霜刃苍狼的主要猎物。",
    "stats": {
      "hp": 108,
      "atk": 18,
      "def": 6,
      "spd": 22
    },
    "initialArmorStacks": 0,
    "traits": ["HIGH_SPEED"],
    "mechanicSummary": "高闪避极寒底层飞虫，建议用必中多段、法术或先攻控制击落。",
    "respawnCooldownDays": 0,
    "expReward": 42,
    "copperReward": { "min": 24, "max": 36 },
    "intentPattern": [
      { "id": "moth_powder", "type": "DEBUFF_ATTACK", "label": "寒霜磷粉", "damageMultiplier": 0.9, "debuff": "CORRODED", "cooldownTurns": 2, "fallbackIntentId": "moth_gust" },
      { "id": "moth_gust", "type": "ATTACK", "label": "冰翼掠击", "damageMultiplier": 1.05 },
      { "id": "moth_slice", "type": "ATTACK", "label": "霜尘切风", "damageMultiplier": 1.0 }
    ],
    "loot": {
      "slotA": [
        { "materialId": "mat_frost_silk", "minQty": 1, "maxQty": 2 }
      ],
      "slotB": {
        "emptyWeight": 25,
        "entries": [
          { "materialId": "mat_froststar_shard", "minQty": 1, "maxQty": 1, "weight": 75 }
        ]
      },
      "slotC": []
    }
  },
  {
    "id": "mon_rime_wolf",
    "name": "霜刃苍狼",
    "niche": "PREDATOR",
    "nicheLabel": "中层/掠食者",
    "regionId": "region_froststar_rift",
    "habitatNodeIds": ["frost_ridge", "frost_glacier"],
    "recommendedLevel": 7,
    "description": "肩披冰棱鬃毛的裂谷孤狼，当底层霜鳞夜蛾被过度猎杀时便会饥饿狂暴、封锁北方冰路。",
    "stats": {
      "hp": 175,
      "atk": 28,
      "def": 10,
      "spd": 19
    },
    "initialArmorStacks": 1,
    "traits": ["AGGRESSIVE_PACK", "TELEGRAPHED_LUNGE"],
    "mechanicSummary": "1 层霜甲且先攻较高，蓄力扑咬伤害不俗，破甲或反击可稳健压制。",
    "respawnCooldownDays": 0,
    "expReward": 68,
    "copperReward": { "min": 42, "max": 60 },
    "intentPattern": [
      { "id": "wolf_slash", "type": "ATTACK", "label": "霜爪连撕", "damageMultiplier": 1.0 },
      { "id": "wolf_howl_charge", "type": "CHARGE", "label": "冰脊伏身（下回合霜刃飞扑）", "interruptible": true },
      { "id": "wolf_lunge", "type": "HEAVY_ATTACK", "label": "霜刃飞扑", "damageMultiplier": 1.5 }
    ],
    "loot": {
      "slotA": [
        { "materialId": "mat_rime_fang", "minQty": 1, "maxQty": 2 }
      ],
      "slotB": {
        "emptyWeight": 20,
        "entries": [
          { "materialId": "mat_frost_silk", "minQty": 1, "maxQty": 1, "weight": 40 },
          { "materialId": "mat_froststar_shard", "minQty": 1, "maxQty": 1, "weight": 60 }
        ]
      },
      "slotC": []
    }
  },
  {
    "id": "mon_crystal_golem",
    "name": "冰晶构装体",
    "niche": "APEX",
    "nicheLabel": "中上层/精英",
    "regionId": "region_froststar_rift",
    "habitatNodeIds": ["frost_glacier", "frost_sanctum"],
    "recommendedLevel": 8,
    "description": "星辉王朝遗留在冰廊深处的古代晶核魔像，外壳覆满三层坚硬冰晶甲。",
    "stats": {
      "hp": 265,
      "atk": 34,
      "def": 16,
      "spd": 12
    },
    "initialArmorStacks": 3,
    "traits": ["ELITE", "ARMORED_CONSTRUCT"],
    "mechanicSummary": "初始 3 层冰晶重甲并会定期自我凝甲，需高频 [破甲] 或法术/炮台穿透压制。",
    "respawnCooldownDays": 5,
    "expReward": 135,
    "copperReward": { "min": 85, "max": 120 },
    "intentPattern": [
      { "id": "golem_bash", "type": "ATTACK", "label": "冰柱重砸", "damageMultiplier": 1.05 },
      { "id": "golem_fortify", "type": "BUFF_ARMOR", "label": "极寒星晶凝甲", "armorGain": 2, "maxArmorStacks": 3, "cooldownTurns": 2, "fallbackIntentId": "golem_bash" },
      { "id": "golem_pulse", "type": "HEAVY_ATTACK", "label": "晶核射线", "damageMultiplier": 1.45 }
    ],
    "loot": {
      "slotA": [
        { "materialId": "mat_froststar_shard", "minQty": 2, "maxQty": 3 }
      ],
      "slotB": {
        "emptyWeight": 10,
        "entries": [
          { "materialId": "mat_rime_fang", "minQty": 1, "maxQty": 2, "weight": 50 },
          { "materialId": "mat_glacier_core", "minQty": 1, "maxQty": 1, "weight": 50 }
        ]
      },
      "slotC": [
        {
          "materialId": "mat_glacier_core",
          "minQty": 1,
          "maxQty": 1,
          "baseChance": 0.45,
          "pityThreshold": 3
        }
      ]
    }
  },
  {
    "id": "mon_froststar_warden",
    "name": "霜星古殿守卫",
    "niche": "LORD",
    "nicheLabel": "区域领主/终极古械",
    "regionId": "region_froststar_rift",
    "habitatNodeIds": ["frost_sanctum"],
    "recommendedLevel": 9,
    "description": "守护霜星古殿地下阀门三百年的星铁魔导巨像，双肩镶嵌古代星盘，拥有五层绝寒装甲与毁灭性星素光束。",
    "stats": {
      "hp": 430,
      "atk": 42,
      "def": 20,
      "spd": 14
    },
    "initialArmorStacks": 5,
    "traits": ["REGION_LORD", "HEAVY_ROCK_ARMOR", "TELEGRAPHED_SLAM"],
    "mechanicSummary": "5 层古代星铁装甲，会蓄力释放「霜星湮灭炮」；建议二转职业携高阶破甲兵装与充足药剂挑战，击破后霜星裂谷迎 14 日丰饶。",
    "respawnCooldownDays": 14,
    "expReward": 320,
    "copperReward": { "min": 190, "max": 260 },
    "intentPattern": [
      { "id": "warden_cleave", "type": "ATTACK", "label": "星铁巨戟横扫", "damageMultiplier": 1.05 },
      { "id": "warden_charge", "type": "CHARGE", "label": "星盘过载蓄能（下回合霜星湮灭炮）", "interruptible": true },
      { "id": "warden_beam", "type": "HEAVY_ATTACK", "label": "霜星湮灭炮", "damageMultiplier": 1.75 },
      { "id": "warden_barrier", "type": "BUFF_ARMOR", "label": "古殿星壁再生", "armorGain": 2, "maxArmorStacks": 5, "cooldownTurns": 2, "fallbackIntentId": "warden_cleave" }
    ],
    "loot": {
      "slotA": [
        { "materialId": "mat_glacier_core", "minQty": 1, "maxQty": 2 }
      ],
      "slotB": {
        "emptyWeight": 0,
        "entries": [
          { "materialId": "mat_froststar_shard", "minQty": 2, "maxQty": 3, "weight": 60 },
          { "materialId": "mat_pure_star_iron_sand", "minQty": 1, "maxQty": 1, "weight": 40 }
        ]
      },
      "slotC": [
        {
          "materialId": "mat_warden_astrolabe",
          "minQty": 1,
          "maxQty": 1,
          "baseChance": 0.45,
          "pityThreshold": 3
        }
      ]
    }
  }
]
```

### [63] `data/entities/companions.json`

- **作用**：3 位酒馆同伴雇佣费用、契约天数与战中协助数值。
- **规模**：51 行 / 1550 字节

```json
[
  {
    "id": "comp_garrick",
    "name": "铁盾佣兵 · 加里克",
    "title": "前哨重盾老兵",
    "hireCost": 75,
    "durationDays": 3,
    "role": "前排护卫 · 每回合末凝聚 +14 铁壁护盾",
    "description": "曾效力灰棘堡城防队的退伍重盾兵，擅长在混战间隙举盾稳住阵线，大幅降低多目标围攻损耗。",
    "assistEffect": {
      "shieldGain": 14,
      "healHp": 0,
      "restoreEther": 0,
      "bonusDamage": 0,
      "armorBreak": 0
    }
  },
  {
    "id": "comp_elara",
    "name": "草药修女 · 伊拉拉",
    "title": "苍根与晨星行医",
    "hireCost": 80,
    "durationDays": 3,
    "role": "随行医护 · 每回合末恢复 16 生命与 3 星素",
    "description": "随身携带新鲜星苔药膏与暖炉清茶的巡行医女，能于激战回合间隙持续稳定开拓者的生命与星素循环。",
    "assistEffect": {
      "shieldGain": 0,
      "healHp": 16,
      "restoreEther": 3,
      "bonusDamage": 0,
      "armorBreak": 0
    }
  },
  {
    "id": "comp_kael",
    "name": "霜风斥候 · 凯尔",
    "title": "北境猎狼手",
    "hireCost": 90,
    "durationDays": 3,
    "role": "精准协战 · 每回合末造成 18 穿透伤并削减 1 层护甲",
    "description": "常年在霜星裂谷边线活动的老练弩手，能抓住魔物转身刹那以淬星弩矢撕裂敌方护甲。",
    "assistEffect": {
      "shieldGain": 0,
      "healHp": 0,
      "restoreEther": 0,
      "bonusDamage": 18,
      "armorBreak": 1
    }
  }
]
```

### [64] `data/map/regions.json`

- **作用**：4 个区域的野外标志、默认四层生态密度与生态位魔物池。
- **规模**：82 行 / 2429 字节

```json
[
  {
    "id": "region_greythorn",
    "name": "灰棘堡",
    "englishName": "Greythorn Keep",
    "isWilderness": false,
    "description": "北境赤铁矿脉与林地商路的交汇石堡，城墙爬满耐寒灰棘藤，是冒险者进入荒野前的最后补给站。",
    "baseLeyDensity": 35,
    "climateTags": ["fortified", "temperate"],
    "defaultEcology": null,
    "monsterNiches": {
      "prey": [],
      "predator": [],
      "apex": [],
      "lord": []
    }
  },
  {
    "id": "region_moss_trail",
    "name": "青苔林道",
    "englishName": "Moss Trail",
    "isWilderness": true,
    "description": "灰棘堡东门外的潮湿林地与浅滩，地脉微光沿溪流渗出，滋养了苔背甲虫、岩兔与灰鬃豺狼。",
    "baseLeyDensity": 52,
    "climateTags": ["humid", "temperate", "forest"],
    "defaultEcology": {
      "prey": 55,
      "predator": 48,
      "apex": 25,
      "lord": 0
    },
    "monsterNiches": {
      "prey": ["mon_moss_beetle", "mon_rock_hare"],
      "predator": ["mon_grey_jackal"],
      "apex": ["mon_thorn_stag"],
      "lord": []
    }
  },
  {
    "id": "region_red_iron_gorge",
    "name": "赤铁矿谷",
    "englishName": "Red Iron Gorge",
    "isWilderness": true,
    "description": "灰棘堡北门外热气蒸腾的赤铁裂谷，蕴藏丰富粗矿与星铁砂，深处崩塌竖井盘踞着区域领主铁甲岩熊。",
    "baseLeyDensity": 68,
    "climateTags": ["arid", "sulfuric", "canyon"],
    "defaultEcology": {
      "prey": 52,
      "predator": 50,
      "apex": 0,
      "lord": 100
    },
    "monsterNiches": {
      "prey": ["mon_ore_mole"],
      "predator": ["mon_red_claw_lizard"],
      "apex": [],
      "lord": ["mon_ironclad_bear"]
    }
  },
  {
    "id": "region_froststar_rift",
    "name": "霜星裂谷",
    "englishName": "Froststar Rift",
    "isWilderness": true,
    "description": "位于赤铁矿谷极北侧的冰蓝地脉断层，三百年前星环坠毁掀起的极寒冰川覆盖其上，如今沉睡的古殿正再度发出星素脉冲。",
    "baseLeyDensity": 84,
    "climateTags": ["glacial", "astral", "rift"],
    "defaultEcology": {
      "prey": 50,
      "predator": 46,
      "apex": 30,
      "lord": 100
    },
    "monsterNiches": {
      "prey": ["mon_frost_moth"],
      "predator": ["mon_rime_wolf"],
      "apex": ["mon_crystal_golem"],
      "lord": ["mon_froststar_warden"]
    }
  }
]
```

### [65] `data/map/nodes.json`

- **作用**：10 个地图节点的类型、危险度、设施、遇敌权重与采集点。
- **规模**：245 行 / 6962 字节

```json
[
  {
    "id": "town_greythorn",
    "name": "灰棘堡",
    "regionId": "region_greythorn",
    "type": "TOWN",
    "dangerLevel": 0,
    "leyDensity": 35,
    "description": "北境开拓边疆的石堡枢纽，内设星环公会分部、霍尔格铁匠铺、金色天平商行与「断剑与麦酒」酒馆。",
    "unlockedBy": null,
    "facilities": ["guild", "blacksmith", "market", "tavern"],
    "encounterPool": [],
    "gatherSources": []
  },
  {
    "id": "moss_camp",
    "name": "伐木营地",
    "regionId": "region_moss_trail",
    "type": "TRAIL",
    "dangerLevel": 1,
    "leyDensity": 45,
    "description": "青苔林道入口处的简易木栅营地，常见苔背甲虫与长耳岩兔出没。",
    "unlockedBy": null,
    "facilities": [],
    "encounterPool": [
      { "monsterId": "mon_moss_beetle", "weight": 50 },
      { "monsterId": "mon_rock_hare", "weight": 50 }
    ],
    "gatherSources": []
  },
  {
    "id": "moss_ford",
    "name": "碎石浅滩",
    "regionId": "region_moss_trail",
    "type": "GATHER",
    "dangerLevel": 2,
    "leyDensity": 58,
    "description": "溪水冲刷出的砾石浅滩，岩石背阴处生长着渗出星素微光的发光星苔，灰鬃豺狼常在此伏击猎物。",
    "unlockedBy": null,
    "facilities": [],
    "encounterPool": [
      { "monsterId": "mon_moss_beetle", "weight": 30 },
      { "monsterId": "mon_rock_hare", "weight": 25 },
      { "monsterId": "mon_grey_jackal", "weight": 45 }
    ],
    "gatherSources": [
      {
        "materialId": "mat_glowing_starmoss",
        "minQty": 1,
        "maxQty": 2,
        "baseChance": 0.85,
        "cycle": "隔日产"
      }
    ]
  },
  {
    "id": "moss_hollow",
    "name": "枯树洞穴",
    "regionId": "region_moss_trail",
    "type": "LAIR",
    "dangerLevel": 3,
    "leyDensity": 72,
    "description": "林道深处被巨树根须盘绕的星素泉眼洞穴，精英魔物「棘角古鹿」的栖息地。",
    "unlockedBy": null,
    "facilities": [],
    "encounterPool": [
      { "monsterId": "mon_grey_jackal", "weight": 40 },
      { "monsterId": "mon_thorn_stag", "weight": 60 }
    ],
    "gatherSources": []
  },
  {
    "id": "gorge_entrance",
    "name": "旧矿道口",
    "regionId": "region_red_iron_gorge",
    "type": "TRAIL",
    "dangerLevel": 2,
    "leyDensity": 55,
    "description": "废弃的星辉王朝露天采矿场边缘，裸露的岩壁可直接采集赤铁粗矿与矿谷粗盐。",
    "unlockedBy": null,
    "facilities": [],
    "encounterPool": [
      { "monsterId": "mon_ore_mole", "weight": 55 },
      { "monsterId": "mon_red_claw_lizard", "weight": 45 }
    ],
    "gatherSources": [
      {
        "materialId": "mat_raw_red_iron",
        "minQty": 1,
        "maxQty": 2,
        "baseChance": 0.9,
        "cycle": "日产"
      },
      {
        "materialId": "mat_gorge_coarse_salt",
        "minQty": 1,
        "maxQty": 2,
        "baseChance": 0.8,
        "cycle": "日产"
      }
    ]
  },
  {
    "id": "gorge_vent",
    "name": "硫磺蒸汽裂隙",
    "regionId": "region_red_iron_gorge",
    "type": "GATHER",
    "dangerLevel": 3,
    "leyDensity": 78,
    "description": "地热与星素交汇的炙热峡谷裂隙，高纯纯净星铁砂常在岩缝结晶伴生。",
    "unlockedBy": null,
    "facilities": [],
    "encounterPool": [
      { "monsterId": "mon_ore_mole", "weight": 40 },
      { "monsterId": "mon_red_claw_lizard", "weight": 60 }
    ],
    "gatherSources": [
      {
        "materialId": "mat_raw_red_iron",
        "minQty": 1,
        "maxQty": 2,
        "baseChance": 0.85,
        "cycle": "日产"
      },
      {
        "materialId": "mat_pure_star_iron_sand",
        "minQty": 1,
        "maxQty": 1,
        "baseChance": 0.4,
        "cycle": "隔日产"
      }
    ]
  },
  {
    "id": "gorge_shaft",
    "name": "崩塌竖井",
    "regionId": "region_red_iron_gorge",
    "type": "LAIR",
    "dangerLevel": 4,
    "leyDensity": 90,
    "description": "古代锻炉坍塌形成的深井矿室，区域领主「铁甲岩熊」盘踞于此，残垣间偶尔可见古代锻炉残片。",
    "unlockedBy": null,
    "facilities": [],
    "encounterPool": [
      { "monsterId": "mon_ironclad_bear", "weight": 100 }
    ],
    "gatherSources": [
      {
        "materialId": "mat_ancient_forge_shard",
        "minQty": 1,
        "maxQty": 1,
        "baseChance": 0.25,
        "cycle": "领主产"
      }
    ]
  },
  {
    "id": "frost_ridge",
    "name": "寒脊哨坡",
    "regionId": "region_froststar_rift",
    "type": "TRAIL",
    "dangerLevel": 6,
    "leyDensity": 78,
    "description": "从赤铁矿谷北出后气温骤降的冰封山脊，冻土草丛间飞舞着微光霜鳞蛾，霜刃苍狼沿着残破星环石碑巡弋。",
    "unlockedBy": null,
    "facilities": [],
    "encounterPool": [
      { "monsterId": "mon_frost_moth", "weight": 60 },
      { "monsterId": "mon_rime_wolf", "weight": 40 }
    ],
    "gatherSources": [
      {
        "materialId": "mat_frost_silk",
        "minQty": 1,
        "maxQty": 2,
        "baseChance": 0.85,
        "cycle": "日产"
      },
      {
        "materialId": "mat_froststar_shard",
        "minQty": 1,
        "maxQty": 1,
        "baseChance": 0.45,
        "cycle": "隔日产"
      }
    ]
  },
  {
    "id": "frost_glacier",
    "name": "晶瀑冰廊",
    "regionId": "region_froststar_rift",
    "type": "GATHER",
    "dangerLevel": 8,
    "leyDensity": 86,
    "description": "凝固星素如巨大蓝晶瀑布垂落冰谷，是极北高阶锻材「霜星碎晶」与「冰川晶芯」的天然母矿廊道。",
    "unlockedBy": null,
    "facilities": [],
    "encounterPool": [
      { "monsterId": "mon_frost_moth", "weight": 25 },
      { "monsterId": "mon_rime_wolf", "weight": 45 },
      { "monsterId": "mon_crystal_golem", "weight": 30 }
    ],
    "gatherSources": [
      {
        "materialId": "mat_froststar_shard",
        "minQty": 1,
        "maxQty": 2,
        "baseChance": 0.8,
        "cycle": "日产"
      },
      {
        "materialId": "mat_glacier_core",
        "minQty": 1,
        "maxQty": 1,
        "baseChance": 0.35,
        "cycle": "隔日产"
      }
    ]
  },
  {
    "id": "frost_sanctum",
    "name": "霜星古殿",
    "regionId": "region_froststar_rift",
    "type": "LAIR",
    "dangerLevel": 10,
    "leyDensity": 96,
    "description": "星落之夜坠落的星环圣殿主殿遗迹，冰蓝古龙地脉阀门正处于此，终极守卫「霜星古殿守卫」长眠未醒。",
    "unlockedBy": null,
    "facilities": [],
    "encounterPool": [
      { "monsterId": "mon_crystal_golem", "weight": 35 },
      { "monsterId": "mon_froststar_warden", "weight": 65 }
    ],
    "gatherSources": [
      {
        "materialId": "mat_glacier_core",
        "minQty": 1,
        "maxQty": 1,
        "baseChance": 0.4,
        "cycle": "领主产"
      }
    ]
  }
]
```

### [66] `data/map/edges.json`

- **作用**：9 条连接道路的耗时、默认路况与双向配置。
- **规模**：93 行 / 2239 字节

```json
[
  {
    "id": "edge_greythorn_moss_camp",
    "fromNodeId": "town_greythorn",
    "toNodeId": "moss_camp",
    "regionId": "region_moss_trail",
    "travelHours": 2,
    "supplyCost": 1,
    "defaultStatus": "OPEN",
    "bidirectional": true
  },
  {
    "id": "edge_moss_camp_ford",
    "fromNodeId": "moss_camp",
    "toNodeId": "moss_ford",
    "regionId": "region_moss_trail",
    "travelHours": 2,
    "supplyCost": 1,
    "defaultStatus": "OPEN",
    "bidirectional": true
  },
  {
    "id": "edge_moss_ford_hollow",
    "fromNodeId": "moss_ford",
    "toNodeId": "moss_hollow",
    "regionId": "region_moss_trail",
    "travelHours": 2,
    "supplyCost": 2,
    "defaultStatus": "OPEN",
    "bidirectional": true
  },
  {
    "id": "edge_greythorn_gorge_entrance",
    "fromNodeId": "town_greythorn",
    "toNodeId": "gorge_entrance",
    "regionId": "region_red_iron_gorge",
    "travelHours": 3,
    "supplyCost": 2,
    "defaultStatus": "OPEN",
    "bidirectional": true
  },
  {
    "id": "edge_gorge_entrance_vent",
    "fromNodeId": "gorge_entrance",
    "toNodeId": "gorge_vent",
    "regionId": "region_red_iron_gorge",
    "travelHours": 2,
    "supplyCost": 2,
    "defaultStatus": "OPEN",
    "bidirectional": true
  },
  {
    "id": "edge_gorge_vent_shaft",
    "fromNodeId": "gorge_vent",
    "toNodeId": "gorge_shaft",
    "regionId": "region_red_iron_gorge",
    "travelHours": 3,
    "supplyCost": 3,
    "defaultStatus": "OPEN",
    "bidirectional": true
  },
  {
    "id": "edge_gorge_to_frost",
    "fromNodeId": "gorge_vent",
    "toNodeId": "frost_ridge",
    "regionId": "region_froststar_rift",
    "travelHours": 3,
    "supplyCost": 3,
    "defaultStatus": "OPEN",
    "bidirectional": true
  },
  {
    "id": "edge_frost_ridge_glacier",
    "fromNodeId": "frost_ridge",
    "toNodeId": "frost_glacier",
    "regionId": "region_froststar_rift",
    "travelHours": 2,
    "supplyCost": 2,
    "defaultStatus": "OPEN",
    "bidirectional": true
  },
  {
    "id": "edge_frost_glacier_sanctum",
    "fromNodeId": "frost_glacier",
    "toNodeId": "frost_sanctum",
    "regionId": "region_froststar_rift",
    "travelHours": 3,
    "supplyCost": 3,
    "defaultStatus": "OPEN",
    "bidirectional": true
  }
]
```

### [67] `data/economy/market_rules.json`

- **作用**：物价波动上下限（0.65-2.10）、单日涨跌上限、供需斜率、封路乘数与每日商店限购库存。
- **规模**：25 行 / 624 字节

```json
{
  "shopSellRatio": 0.5,
  "priceMultiplierMin": 0.65,
  "priceMultiplierMax": 2.1,
  "maxDailyPriceChangeRatio": 0.15,
  "craftSellToBaseIngredientMaxRatio": 0.85,
  "supplyFactor": {
    "baselineDensity": 50,
    "slope": 0.012,
    "minFactor": 0.7,
    "maxFactor": 1.8
  },
  "blockadeEventMultiplier": 1.3,
  "tavernRestCopperCost": 15,
  "shopDailyStock": {
    "materials": [
      { "materialId": "mat_refined_iron_ingot", "dailyLimit": 3 }
    ],
    "consumables": [
      { "consumableId": "cons_hemostatic_salve", "dailyLimit": 5 },
      { "consumableId": "cons_starmoss_vial", "dailyLimit": 4 }
    ]
  }
}
```

### [68] `data/economy/rarity_rules.json`

- **作用**：5 档装备品阶倍率、词条数、锻尘拆解值、打造权重、按生态位掉落权重与盲盒规则。
- **规模**：112 行 / 2341 字节

```json
{
  "tiers": {
    "COMMON": {
      "label": "普通",
      "colorHex": "#d8d2c5",
      "statMultiplier": 1.0,
      "affixCount": 0,
      "socketCount": 0,
      "forgingPotential": 0,
      "greaterAffixChance": 0,
      "salvageDust": 2,
      "shopPriceMultiplier": 1.0
    },
    "UNCOMMON": {
      "label": "精良",
      "colorHex": "#5ed48e",
      "statMultiplier": 1.06,
      "affixCount": 1,
      "socketCount": 0,
      "forgingPotential": 15,
      "greaterAffixChance": 0,
      "salvageDust": 6,
      "shopPriceMultiplier": 1.25
    },
    "RARE": {
      "label": "稀有",
      "colorHex": "#62a8ff",
      "statMultiplier": 1.12,
      "affixCount": 2,
      "socketCount": 1,
      "forgingPotential": 25,
      "greaterAffixChance": 0.08,
      "salvageDust": 16,
      "shopPriceMultiplier": 1.6
    },
    "LEGENDARY": {
      "label": "传奇",
      "colorHex": "#f5b841",
      "statMultiplier": 1.2,
      "affixCount": 3,
      "socketCount": 2,
      "forgingPotential": 35,
      "greaterAffixChance": 0.22,
      "salvageDust": 40,
      "shopPriceMultiplier": 2.2
    },
    "RELIC": {
      "label": "遗物",
      "colorHex": "#e86f4c",
      "statMultiplier": 1.25,
      "affixCount": 2,
      "socketCount": 2,
      "forgingPotential": 0,
      "greaterAffixChance": 0.35,
      "salvageDust": 80,
      "shopPriceMultiplier": 3.0
    }
  },
  "greaterAffixMultiplier": 1.5,
  "craftBaseWeights": {
    "COMMON": 62,
    "UNCOMMON": 28,
    "RARE": 8,
    "LEGENDARY": 2
  },
  "dropChanceByNiche": {
    "PREY": 0.16,
    "PREDATOR": 0.26,
    "APEX": 0.68,
    "LORD": 1.0
  },
  "dropRarityWeightsByNiche": {
    "PREY": {
      "COMMON": 42,
      "UNCOMMON": 46,
      "RARE": 11,
      "LEGENDARY": 1
    },
    "PREDATOR": {
      "COMMON": 22,
      "UNCOMMON": 48,
      "RARE": 25,
      "LEGENDARY": 5
    },
    "APEX": {
      "COMMON": 0,
      "UNCOMMON": 28,
      "RARE": 54,
      "LEGENDARY": 18
    },
    "LORD": {
      "COMMON": 0,
      "UNCOMMON": 0,
      "RARE": 45,
      "LEGENDARY": 55
    }
  },
  "nightDropChanceBonus": 0.08,
  "shopDailyFeaturedCount": 3,
  "shopMysteryBoxPriceByTier": {
    "1": 165,
    "2": 410,
    "3": 460
  },
  "shopMysteryBoxDailyLimit": 2,
  "shopMysteryBoxWeights": {
    "UNCOMMON": 52,
    "RARE": 36,
    "LEGENDARY": 12
  }
}
```

### [69] `data/economy/materials.json`

- **作用**：19 种材料的稀有度、基准价、产地与试剂属性。
- **规模**：231 行 / 7449 字节

```json
[
  {
    "id": "mat_tough_moss_shell",
    "name": "坚韧苔壳",
    "rarity": "COMMON",
    "rarityLabel": "凡品",
    "cycle": "日产",
    "basePrice": 16,
    "originRegionId": "region_moss_trail",
    "tradeGood": false,
    "enchantReagent": false,
    "description": "苔背甲虫硬化后的外甲，吸湿且富有韧性，常用于鞣制皮甲与研磨止血草膏。"
  },
  {
    "id": "mat_soft_hare_pelt",
    "name": "柔软兔皮",
    "rarity": "COMMON",
    "rarityLabel": "凡品",
    "cycle": "日产",
    "basePrice": 14,
    "originRegionId": "region_moss_trail",
    "tradeGood": false,
    "enchantReagent": false,
    "description": "长耳岩兔的细腻皮毛，常作为轻甲内衬与短弓握柄缠皮。"
  },
  {
    "id": "mat_grey_jackal_fang",
    "name": "灰豺利齿",
    "rarity": "COMMON",
    "rarityLabel": "凡品",
    "cycle": "日产",
    "basePrice": 22,
    "originRegionId": "region_moss_trail",
    "tradeGood": false,
    "enchantReagent": false,
    "description": "灰鬃豺狼的锯齿状犬牙，既可作长剑配重柄饰，也是星环公会清剿委托的凭证。"
  },
  {
    "id": "mat_raw_red_iron",
    "name": "赤铁粗矿",
    "rarity": "COMMON",
    "rarityLabel": "凡品",
    "cycle": "日产",
    "basePrice": 20,
    "originRegionId": "region_red_iron_gorge",
    "tradeGood": false,
    "enchantReagent": false,
    "description": "赤铁矿谷盛产的暗红色原生矿石，经霍尔格铁匠铺 3:1 熔炼即可得精炼铁锭。"
  },
  {
    "id": "mat_gorge_coarse_salt",
    "name": "矿谷粗盐",
    "rarity": "COMMON",
    "rarityLabel": "凡品",
    "cycle": "日产",
    "basePrice": 18,
    "originRegionId": "region_red_iron_gorge",
    "tradeGood": true,
    "enchantReagent": false,
    "description": "矿谷盐碱岩缝析出的粗粒盐晶，是鞣制皮甲与灰棘堡冬季腌肉的刚需贸易品。"
  },
  {
    "id": "mat_lizard_acid_sac",
    "name": "岩蜥酸囊",
    "rarity": "UNCOMMON",
    "rarityLabel": "精良",
    "cycle": "日产",
    "basePrice": 52,
    "originRegionId": "region_red_iron_gorge",
    "tradeGood": false,
    "enchantReagent": true,
    "description": "赤爪岩蜥喉部的腐蚀腺体，是铁匠矿酸附魔与游侠酸液涂箭的核心介质。"
  },
  {
    "id": "mat_refined_iron_ingot",
    "name": "精炼铁锭",
    "rarity": "UNCOMMON",
    "rarityLabel": "精良",
    "cycle": "日产",
    "basePrice": 75,
    "originRegionId": "region_red_iron_gorge",
    "tradeGood": false,
    "enchantReagent": false,
    "description": "去杂锻打后的高纯赤铁锭，灰棘堡锻造兵甲的基石，商行每日亦限量供应。"
  },
  {
    "id": "mat_supple_jackal_sinew",
    "name": "柔韧豺筋",
    "rarity": "UNCOMMON",
    "rarityLabel": "精良",
    "cycle": "日产",
    "basePrice": 58,
    "originRegionId": "region_moss_trail",
    "tradeGood": false,
    "enchantReagent": false,
    "description": "灰鬃豺狼后肢抽出的高弹力肌腱，是制作豺筋短弓弓弦的上佳主材。"
  },
  {
    "id": "mat_glowing_starmoss",
    "name": "发光星苔",
    "rarity": "UNCOMMON",
    "rarityLabel": "精良",
    "cycle": "隔日产",
    "basePrice": 64,
    "originRegionId": "region_moss_trail",
    "tradeGood": false,
    "enchantReagent": true,
    "description": "吸收浅滩地脉星素而发出青白微光的苔藓，可用于法杖锻造、星苔微光瓶与回能附魔。"
  },
  {
    "id": "mat_hard_rock_bear_hide",
    "name": "坚硬岩熊皮",
    "rarity": "UNCOMMON",
    "rarityLabel": "精良",
    "cycle": "领主产",
    "basePrice": 95,
    "originRegionId": "region_red_iron_gorge",
    "tradeGood": false,
    "enchantReagent": false,
    "description": "浸染矿渣结晶的厚实岩熊皮，刀剑难伤，是打造铁熊重甲的关键内衬。"
  },
  {
    "id": "mat_thorn_antler_branch",
    "name": "棘角枝杈",
    "rarity": "RARE",
    "rarityLabel": "稀世",
    "cycle": "周产/精英",
    "basePrice": 190,
    "originRegionId": "region_moss_trail",
    "tradeGood": false,
    "enchantReagent": false,
    "description": "棘角古鹿蜕落的星素木质鹿角，导魔性极佳，是星苔橡木杖与共鸣护符的核心。"
  },
  {
    "id": "mat_pure_star_iron_sand",
    "name": "纯净星铁砂",
    "rarity": "RARE",
    "rarityLabel": "稀世",
    "cycle": "隔日/精英",
    "basePrice": 210,
    "originRegionId": "region_red_iron_gorge",
    "tradeGood": false,
    "enchantReagent": true,
    "description": "星落之夜遗留在裂隙深处的细密星铁结晶砂，用于重甲锻造与高阶导魔附魔。"
  },
  {
    "id": "mat_rock_bear_crystal_core",
    "name": "岩熊晶核",
    "rarity": "RARE",
    "rarityLabel": "稀世",
    "cycle": "领主产",
    "basePrice": 320,
    "originRegionId": "region_red_iron_gorge",
    "tradeGood": false,
    "enchantReagent": false,
    "description": "铁甲岩熊胸腔中凝聚的赤铁星素核，既能嵌入铁熊重甲，也是星环公会终局悬赏的铁证。"
  },
  {
    "id": "mat_ancient_forge_shard",
    "name": "古代锻炉残片",
    "rarity": "RARE",
    "rarityLabel": "稀世",
    "cycle": "领主产",
    "basePrice": 280,
    "originRegionId": "region_red_iron_gorge",
    "tradeGood": false,
    "enchantReagent": false,
    "description": "星辉王朝遗留的铭文锻炉构件，铁砧行会重金收购，也是重装破阵骑士考核的必备信物。"
  },
  {
    "id": "mat_frost_silk",
    "name": "霜鳞丝",
    "rarity": "COMMON",
    "rarityLabel": "凡品",
    "cycle": "日产",
    "basePrice": 28,
    "originRegionId": "region_froststar_rift",
    "tradeGood": false,
    "enchantReagent": false,
    "description": "霜鳞夜蛾吐出的耐寒星素冰丝，轻盈柔韧且能抵御矿谷与裂谷寒气。"
  },
  {
    "id": "mat_rime_fang",
    "name": "霜狼冰牙",
    "rarity": "COMMON",
    "rarityLabel": "凡品",
    "cycle": "日产",
    "basePrice": 36,
    "originRegionId": "region_froststar_rift",
    "tradeGood": false,
    "enchantReagent": false,
    "description": "霜刃苍狼的半透明寒晶犬牙，淬火后可嵌于长戟锋刃与猎弓弓梢。"
  },
  {
    "id": "mat_froststar_shard",
    "name": "霜星碎晶",
    "rarity": "UNCOMMON",
    "rarityLabel": "精良",
    "cycle": "隔日产",
    "basePrice": 85,
    "originRegionId": "region_froststar_rift",
    "tradeGood": true,
    "enchantReagent": true,
    "description": "晶瀑冰廊析出的高纯冰蓝星素碎晶，既是北部贸易贵重品，也是高阶附魔与锻造的核心辅材。"
  },
  {
    "id": "mat_glacier_core",
    "name": "冰川晶芯",
    "rarity": "RARE",
    "rarityLabel": "稀世",
    "cycle": "隔日/精英",
    "basePrice": 240,
    "originRegionId": "region_froststar_rift",
    "tradeGood": false,
    "enchantReagent": false,
    "description": "冰晶构装体胸腔内不熄的极寒地脉晶核，蕴含极强导魔共鸣。"
  },
  {
    "id": "mat_warden_astrolabe",
    "name": "守卫者星盘残核",
    "rarity": "RARE",
    "rarityLabel": "稀世",
    "cycle": "领主产",
    "basePrice": 380,
    "originRegionId": "region_froststar_rift",
    "tradeGood": false,
    "enchantReagent": false,
    "description": "击败霜星古殿守卫后剥离出的古代星环星盘核心，是锻造极北终极神兵的至宝。"
  }
]
```

### [70] `data/economy/consumables.json`

- **作用**：2 种野外消耗品（止血草膏、星苔微光瓶）效果与价格。
- **规模**：33 行 / 878 字节

```json
[
  {
    "id": "cons_hemostatic_salve",
    "name": "止血草膏",
    "rarity": "COMMON",
    "rarityLabel": "凡品",
    "basePrice": 30,
    "sellPrice": 15,
    "usableInCombat": true,
    "usableInExploration": true,
    "effect": {
      "type": "HEAL_HP",
      "amount": 45
    },
    "description": "以坚韧苔壳内层浆液调配的便携止血膏，在战斗或野外使用可立刻恢复 45 点生命值。"
  },
  {
    "id": "cons_starmoss_vial",
    "name": "星苔微光瓶",
    "rarity": "UNCOMMON",
    "rarityLabel": "精良",
    "basePrice": 48,
    "sellPrice": 24,
    "usableInCombat": true,
    "usableInExploration": true,
    "effect": {
      "type": "RESTORE_ETHER",
      "amount": 12
    },
    "description": "封存发光星苔萃取液的小玻璃瓶，饮用后可立刻回复 12 点星素，保证持久战与咏唱不断档。"
  }
]
```

### [71] `data/economy/starter_equipment.json`

- **作用**：4 件初期基础装备定义。
- **规模**：88 行 / 2038 字节

```json
[
  {
    "itemId": "equip_starter_iron_blade",
    "name": "制式铁剑",
    "slot": "WEAPON",
    "allowedClasses": [
      "class_squire",
      "class_vanguard_knight",
      "class_crimson_blademaster"
    ],
    "basePrice": 12,
    "sellPrice": 2,
    "stats": {
      "atk": 4,
      "def": 1
    },
    "affix": {
      "id": "affix_starter_steady",
      "description": "星环公会制式长剑，握感稳重，适合新手剑士熟悉攻守基本功。"
    }
  },
  {
    "itemId": "equip_starter_hunter_bow",
    "name": "猎人短弓",
    "slot": "WEAPON",
    "allowedClasses": [
      "class_ranger",
      "class_star_stalker",
      "class_verdant_warden"
    ],
    "basePrice": 12,
    "sellPrice": 2,
    "stats": {
      "atk": 4,
      "spd": 2
    },
    "affix": {
      "id": "affix_starter_nimble",
      "description": "轻量林地木弓，拉弦迅速，适合斥候初入青苔林道。"
    }
  },
  {
    "itemId": "equip_starter_astral_wand",
    "name": "学徒星木杖",
    "slot": "WEAPON",
    "allowedClasses": [
      "class_arcanist",
      "class_leyline_artificer",
      "class_astral_archmage"
    ],
    "basePrice": 12,
    "sellPrice": 2,
    "stats": {
      "matk": 5
    },
    "affix": {
      "id": "affix_starter_focus",
      "description": "嵌有微光苔屑的橡木短杖，可稳定引导基础星素。"
    }
  },
  {
    "itemId": "equip_starter_traveler_tunic",
    "name": "开拓者亚麻衣",
    "slot": "ARMOR",
    "allowedClasses": [
      "class_squire",
      "class_ranger",
      "class_arcanist",
      "class_vanguard_knight",
      "class_crimson_blademaster",
      "class_star_stalker",
      "class_verdant_warden",
      "class_leyline_artificer",
      "class_astral_archmage"
    ],
    "basePrice": 12,
    "sellPrice": 2,
    "stats": {
      "def": 2,
      "maxHp": 10
    },
    "affix": {
      "id": "affix_starter_traveler",
      "description": "灰棘堡公会配发的耐磨旅衣，可抵御林道荆棘与轻度寒风。"
    }
  }
]
```

### [72] `data/economy/affixes.json`

- **作用**：14 种随机装备词缀及 T1/T2/T3 数值区间。
- **规模**：199 行 / 4388 字节

```json
[
  {
    "id": "mod_flat_atk",
    "name": "锋锐",
    "statKey": "atk",
    "valueType": "FLAT",
    "allowedSlots": ["WEAPON", "ACCESSORY"],
    "weight": 18,
    "tiers": {
      "1": [2, 4],
      "2": [5, 8],
      "3": [8, 13]
    },
    "descriptionTemplate": "物理攻击 +{val}"
  },
  {
    "id": "mod_flat_matk",
    "name": "秘术",
    "statKey": "matk",
    "valueType": "FLAT",
    "allowedSlots": ["WEAPON", "ACCESSORY"],
    "weight": 18,
    "tiers": {
      "1": [2, 4],
      "2": [5, 8],
      "3": [8, 13]
    },
    "descriptionTemplate": "星素魔攻 +{val}"
  },
  {
    "id": "mod_flat_def",
    "name": "坚壁",
    "statKey": "def",
    "valueType": "FLAT",
    "allowedSlots": ["ARMOR", "ACCESSORY"],
    "weight": 18,
    "tiers": {
      "1": [2, 4],
      "2": [4, 7],
      "3": [7, 11]
    },
    "descriptionTemplate": "护甲防御 +{val}"
  },
  {
    "id": "mod_flat_max_hp",
    "name": "强韧",
    "statKey": "maxHp",
    "valueType": "FLAT",
    "allowedSlots": ["ARMOR", "ACCESSORY"],
    "weight": 18,
    "tiers": {
      "1": [10, 18],
      "2": [20, 36],
      "3": [38, 62]
    },
    "descriptionTemplate": "生命上限 +{val}"
  },
  {
    "id": "mod_flat_spd",
    "name": "迅捷",
    "statKey": "spd",
    "valueType": "FLAT",
    "allowedSlots": ["WEAPON", "ARMOR", "ACCESSORY"],
    "weight": 16,
    "tiers": {
      "1": [1, 3],
      "2": [3, 5],
      "3": [5, 8]
    },
    "descriptionTemplate": "先攻速度 +{val}"
  },
  {
    "id": "mod_flat_max_ether",
    "name": "涌流",
    "statKey": "maxEther",
    "valueType": "FLAT",
    "allowedSlots": ["WEAPON", "ARMOR", "ACCESSORY"],
    "weight": 14,
    "tiers": {
      "1": [4, 8],
      "2": [8, 14],
      "3": [14, 22]
    },
    "descriptionTemplate": "星素上限 +{val}"
  },
  {
    "id": "mod_ether_regen",
    "name": "瞑思",
    "statKey": "etherRegenPerTurn",
    "valueType": "FLAT",
    "allowedSlots": ["ARMOR", "ACCESSORY"],
    "weight": 12,
    "tiers": {
      "1": [1, 1],
      "2": [1, 2],
      "3": [2, 3]
    },
    "descriptionTemplate": "每回合星素回复 +{val}"
  },
  {
    "id": "mod_crit_chance",
    "name": "致命",
    "statKey": "critChanceBonus",
    "valueType": "RATIO",
    "allowedSlots": ["WEAPON", "ACCESSORY"],
    "weight": 16,
    "tiers": {
      "1": [4, 7],
      "2": [7, 12],
      "3": [11, 16]
    },
    "descriptionTemplate": "攻击暴击率 +{val}%"
  },
  {
    "id": "mod_crit_damage",
    "name": "绝杀",
    "statKey": "critDamageBonus",
    "valueType": "RATIO",
    "allowedSlots": ["WEAPON", "ACCESSORY"],
    "weight": 14,
    "tiers": {
      "1": [10, 18],
      "2": [18, 28],
      "3": [26, 40]
    },
    "descriptionTemplate": "暴击伤害倍率 +{val}%"
  },
  {
    "id": "mod_armor_break_bonus",
    "name": "碎甲",
    "statKey": "armorBreakBonus",
    "valueType": "FLAT",
    "allowedSlots": ["WEAPON"],
    "weight": 12,
    "tiers": {
      "1": [1, 1],
      "2": [1, 1],
      "3": [1, 2]
    },
    "descriptionTemplate": "[破甲] 技能额外削甲 +{val} 层"
  },
  {
    "id": "mod_lifesteal",
    "name": "嗜血",
    "statKey": "lifestealRatio",
    "valueType": "RATIO",
    "allowedSlots": ["WEAPON", "ACCESSORY"],
    "weight": 12,
    "tiers": {
      "1": [3, 5],
      "2": [5, 8],
      "3": [7, 11]
    },
    "descriptionTemplate": "造成伤害吸血 +{val}%"
  },
  {
    "id": "mod_damage_reduction",
    "name": "铁幕",
    "statKey": "damageReductionRatio",
    "valueType": "RATIO",
    "allowedSlots": ["ARMOR", "ACCESSORY"],
    "weight": 14,
    "tiers": {
      "1": [3, 6],
      "2": [6, 10],
      "3": [9, 14]
    },
    "descriptionTemplate": "受到伤害减免 +{val}%"
  },
  {
    "id": "mod_shield_power",
    "name": "固垒",
    "statKey": "shieldPowerRatio",
    "valueType": "RATIO",
    "allowedSlots": ["ARMOR", "ACCESSORY"],
    "weight": 13,
    "tiers": {
      "1": [8, 14],
      "2": [14, 22],
      "3": [20, 32]
    },
    "descriptionTemplate": "获得护盾效能 +{val}%"
  },
  {
    "id": "mod_broken_damage",
    "name": "趁虚",
    "statKey": "brokenDamageBonus",
    "valueType": "RATIO",
    "allowedSlots": ["WEAPON", "ACCESSORY"],
    "weight": 14,
    "tiers": {
      "1": [8, 14],
      "2": [14, 22],
      "3": [20, 32]
    },
    "descriptionTemplate": "对破防目标伤害 +{val}%"
  }
]
```

### [73] `data/economy/recipes.json`

- **作用**：23 条铁匠铺配方（装备锻造、矿石熔炼与消耗品合成）。
- **规模**：658 行 / 21260 字节

```json
[
  {
    "id": "recipe_red_iron_longsword",
    "name": "锻造：赤铁长剑",
    "category": "EQUIPMENT",
    "station": "blacksmith",
    "craftFee": 80,
    "ingredients": [
      { "materialId": "mat_refined_iron_ingot", "qty": 2 },
      { "materialId": "mat_raw_red_iron", "qty": 2 },
      { "materialId": "mat_grey_jackal_fang", "qty": 2 }
    ],
    "output": {
      "kind": "EQUIPMENT",
      "itemId": "equip_red_iron_longsword",
      "name": "赤铁长剑",
      "qty": 1,
      "slot": "WEAPON",
      "allowedClasses": ["class_squire", "class_vanguard_knight", "class_crimson_blademaster"],
      "basePrice": 200,
      "sellPrice": 100,
      "stats": { "atk": 14 },
      "affix": {
        "id": "affix_extra_armor_break",
        "description": "使用带 [破甲] 标签的技能时额外削减 1 层护甲。"
      }
    }
  },
  {
    "id": "recipe_jackal_sinew_shortbow",
    "name": "锻造：豺筋短弓",
    "category": "EQUIPMENT",
    "station": "blacksmith",
    "craftFee": 80,
    "ingredients": [
      { "materialId": "mat_supple_jackal_sinew", "qty": 2 },
      { "materialId": "mat_soft_hare_pelt", "qty": 3 },
      { "materialId": "mat_refined_iron_ingot", "qty": 1 }
    ],
    "output": {
      "kind": "EQUIPMENT",
      "itemId": "equip_jackal_sinew_shortbow",
      "name": "豺筋短弓",
      "qty": 1,
      "slot": "WEAPON",
      "allowedClasses": ["class_ranger", "class_star_stalker", "class_verdant_warden"],
      "basePrice": 200,
      "sellPrice": 100,
      "stats": { "atk": 12, "spd": 4 },
      "affix": {
        "id": "affix_opening_crit",
        "description": "战斗首回合先攻提升，首击暴击率 +25%。"
      }
    }
  },
  {
    "id": "recipe_starmoss_oak_staff",
    "name": "锻造：星苔橡木杖",
    "category": "EQUIPMENT",
    "station": "blacksmith",
    "craftFee": 90,
    "ingredients": [
      { "materialId": "mat_glowing_starmoss", "qty": 3 },
      { "materialId": "mat_thorn_antler_branch", "qty": 1 }
    ],
    "output": {
      "kind": "EQUIPMENT",
      "itemId": "equip_starmoss_oak_staff",
      "name": "星苔橡木杖",
      "qty": 1,
      "slot": "WEAPON",
      "allowedClasses": ["class_arcanist", "class_leyline_artificer", "class_astral_archmage"],
      "basePrice": 300,
      "sellPrice": 150,
      "stats": { "matk": 15 },
      "affix": {
        "id": "affix_chant_shield",
        "description": "进入 [咏唱] 态时自动获得 15 点临时护盾。"
      }
    }
  },
  {
    "id": "recipe_moss_shell_leather",
    "name": "锻造：苔壳皮甲",
    "category": "EQUIPMENT",
    "station": "blacksmith",
    "craftFee": 70,
    "ingredients": [
      { "materialId": "mat_tough_moss_shell", "qty": 4 },
      { "materialId": "mat_soft_hare_pelt", "qty": 3 },
      { "materialId": "mat_gorge_coarse_salt", "qty": 2 }
    ],
    "output": {
      "kind": "EQUIPMENT",
      "itemId": "equip_moss_shell_leather",
      "name": "苔壳皮甲",
      "qty": 1,
      "slot": "ARMOR",
      "allowedClasses": ["class_squire", "class_ranger", "class_arcanist", "class_vanguard_knight", "class_crimson_blademaster", "class_star_stalker", "class_verdant_warden", "class_leyline_artificer", "class_astral_archmage"],
      "basePrice": 140,
      "sellPrice": 70,
      "stats": { "def": 10, "maxHp": 25 },
      "affix": {
        "id": "affix_acid_resist_once",
        "description": "每场战斗可免疫 1 次赤爪岩蜥的降防腐蚀效果。"
      }
    }
  },
  {
    "id": "recipe_iron_bear_heavy_armor",
    "name": "锻造：铁熊重甲",
    "category": "EQUIPMENT",
    "station": "blacksmith",
    "craftFee": 180,
    "ingredients": [
      { "materialId": "mat_refined_iron_ingot", "qty": 3 },
      { "materialId": "mat_hard_rock_bear_hide", "qty": 2 },
      { "materialId": "mat_pure_star_iron_sand", "qty": 1 },
      { "materialId": "mat_rock_bear_crystal_core", "qty": 1 }
    ],
    "output": {
      "kind": "EQUIPMENT",
      "itemId": "equip_iron_bear_heavy_armor",
      "name": "铁熊重甲",
      "qty": 1,
      "slot": "ARMOR",
      "allowedClasses": [
        "class_squire",
        "class_ranger",
        "class_arcanist",
        "class_vanguard_knight",
        "class_crimson_blademaster",
        "class_star_stalker",
        "class_verdant_warden",
        "class_leyline_artificer",
        "class_astral_archmage"
      ],
      "basePrice": 720,
      "sellPrice": 360,
      "stats": { "def": 22, "maxHp": 60 },
      "affix": {
        "id": "affix_counter_fortify",
        "description": "处于 [反击] 架势时受到的伤害额外降低 20%。"
      }
    }
  },
  {
    "id": "recipe_thorn_resonance_amulet",
    "name": "锻造：棘角共鸣护符",
    "category": "EQUIPMENT",
    "station": "blacksmith",
    "craftFee": 150,
    "ingredients": [
      { "materialId": "mat_thorn_antler_branch", "qty": 1 },
      { "materialId": "mat_glowing_starmoss", "qty": 2 },
      { "materialId": "mat_pure_star_iron_sand", "qty": 1 }
    ],
    "output": {
      "kind": "EQUIPMENT",
      "itemId": "equip_thorn_resonance_amulet",
      "name": "棘角共鸣护符",
      "qty": 1,
      "slot": "ACCESSORY",
      "allowedClasses": ["class_squire", "class_ranger", "class_arcanist", "class_vanguard_knight", "class_crimson_blademaster", "class_star_stalker", "class_verdant_warden", "class_leyline_artificer", "class_astral_archmage"],
      "basePrice": 440,
      "sellPrice": 220,
      "stats": { "etherRegenPerTurn": 2 },
      "affix": {
        "id": "affix_enchant_extend",
        "description": "星素回复 +2/回合；触发任意 [附魔] 效果时持续时间 +1 回合。"
      }
    }
  },
  {
    "id": "recipe_smelt_refined_iron_ingot",
    "name": "熔炼：精炼铁锭",
    "category": "SMELTING",
    "station": "blacksmith",
    "craftFee": 45,
    "ingredients": [
      { "materialId": "mat_raw_red_iron", "qty": 3 }
    ],
    "output": {
      "kind": "MATERIAL",
      "materialId": "mat_refined_iron_ingot",
      "qty": 1
    }
  },
  {
    "id": "recipe_craft_hemostatic_salve",
    "name": "调配：止血草膏",
    "category": "CONSUMABLE",
    "station": "blacksmith",
    "craftFee": 16,
    "ingredients": [
      { "materialId": "mat_tough_moss_shell", "qty": 2 }
    ],
    "output": {
      "kind": "CONSUMABLE",
      "consumableId": "cons_hemostatic_salve",
      "qty": 1
    }
  },
  {
    "id": "recipe_craft_starmoss_vial",
    "name": "萃取：星苔微光瓶",
    "category": "CONSUMABLE",
    "station": "blacksmith",
    "craftFee": 15,
    "ingredients": [
      { "materialId": "mat_glowing_starmoss", "qty": 1 }
    ],
    "output": {
      "kind": "CONSUMABLE",
      "consumableId": "cons_starmoss_vial",
      "qty": 1
    }
  },
  {
    "id": "recipe_starfall_recurve",
    "name": "锻造：星陨反曲弓",
    "category": "EQUIPMENT",
    "station": "blacksmith",
    "craftFee": 220,
    "ingredients": [
      { "materialId": "mat_supple_jackal_sinew", "qty": 2 },
      { "materialId": "mat_thorn_antler_branch", "qty": 1 },
      { "materialId": "mat_pure_star_iron_sand", "qty": 1 },
      { "materialId": "mat_refined_iron_ingot", "qty": 2 }
    ],
    "output": {
      "kind": "EQUIPMENT",
      "itemId": "equip_starfall_recurve",
      "name": "星陨反曲弓",
      "qty": 1,
      "slot": "WEAPON",
      "allowedClasses": ["class_ranger", "class_star_stalker", "class_verdant_warden"],
      "basePrice": 580,
      "sellPrice": 290,
      "stats": { "atk": 20, "spd": 6 },
      "affix": {
        "id": "affix_starfall_pierce",
        "description": "使用 [破甲] 技能额外无视 25% 防御，且战斗首回合先攻暴击率 +25%。"
      }
    }
  },
  {
    "id": "recipe_leyline_conduit_staff",
    "name": "锻造：地脉导能法杖",
    "category": "EQUIPMENT",
    "station": "blacksmith",
    "craftFee": 260,
    "ingredients": [
      { "materialId": "mat_thorn_antler_branch", "qty": 1 },
      { "materialId": "mat_glowing_starmoss", "qty": 3 },
      { "materialId": "mat_pure_star_iron_sand", "qty": 1 },
      { "materialId": "mat_rock_bear_crystal_core", "qty": 1 }
    ],
    "output": {
      "kind": "EQUIPMENT",
      "itemId": "equip_leyline_conduit_staff",
      "name": "地脉导能法杖",
      "qty": 1,
      "slot": "WEAPON",
      "allowedClasses": ["class_arcanist", "class_leyline_artificer", "class_astral_archmage"],
      "basePrice": 760,
      "sellPrice": 380,
      "stats": { "matk": 24, "etherRegenPerTurn": 1 },
      "affix": {
        "id": "affix_conduit_overcharge",
        "description": "进入 [咏唱] 时额外获得 20 点护盾，且己方 [构装] 炮台伤害 +25%。"
      }
    }
  },
  {
    "id": "recipe_vanguard_starsteel_greatsword",
    "name": "锻造：星钢破阵大剑",
    "category": "EQUIPMENT",
    "station": "blacksmith",
    "craftFee": 260,
    "ingredients": [
      { "materialId": "mat_refined_iron_ingot", "qty": 3 },
      { "materialId": "mat_pure_star_iron_sand", "qty": 1 },
      { "materialId": "mat_rock_bear_crystal_core", "qty": 1 },
      { "materialId": "mat_hard_rock_bear_hide", "qty": 2 }
    ],
    "output": {
      "kind": "EQUIPMENT",
      "itemId": "equip_vanguard_starsteel_greatsword",
      "name": "星钢破阵大剑",
      "qty": 1,
      "slot": "WEAPON",
      "allowedClasses": ["class_squire", "class_vanguard_knight", "class_crimson_blademaster"],
      "basePrice": 780,
      "sellPrice": 390,
      "stats": { "atk": 24, "def": 6 },
      "affix": {
        "id": "affix_starsteel_bastion",
        "description": "使用 [破甲] 技能时额外削减 1 层护甲并立刻凝聚 10 点铁壁护盾。"
      }
    }
  },
  {
    "id": "recipe_frost_silk_cloak",
    "name": "锻造：霜鳞斗篷",
    "category": "EQUIPMENT",
    "station": "blacksmith",
    "craftFee": 140,
    "ingredients": [
      { "materialId": "mat_frost_silk", "qty": 3 },
      { "materialId": "mat_rime_fang", "qty": 2 },
      { "materialId": "mat_froststar_shard", "qty": 2 }
    ],
    "output": {
      "kind": "EQUIPMENT",
      "itemId": "equip_frost_silk_cloak",
      "name": "霜鳞斗篷",
      "qty": 1,
      "slot": "ARMOR",
      "allowedClasses": [
        "class_squire",
        "class_ranger",
        "class_arcanist",
        "class_vanguard_knight",
        "class_crimson_blademaster",
        "class_star_stalker",
        "class_verdant_warden",
        "class_leyline_artificer",
        "class_astral_archmage"
      ],
      "basePrice": 320,
      "sellPrice": 160,
      "stats": { "def": 18, "spd": 5, "maxHp": 55 },
      "affix": {
        "id": "affix_frost_veil",
        "description": "极北冰丝护幕：每场战斗免疫 2 次腐蚀降防，且受到的敌方伤害降低 8%。"
      }
    }
  },
  {
    "id": "recipe_rime_edge_halberd",
    "name": "锻造：霜牙破冰戟",
    "category": "EQUIPMENT",
    "station": "blacksmith",
    "craftFee": 310,
    "ingredients": [
      { "materialId": "mat_rime_fang", "qty": 3 },
      { "materialId": "mat_froststar_shard", "qty": 3 },
      { "materialId": "mat_glacier_core", "qty": 1 },
      { "materialId": "mat_refined_iron_ingot", "qty": 2 }
    ],
    "output": {
      "kind": "EQUIPMENT",
      "itemId": "equip_rime_edge_halberd",
      "name": "霜牙破冰戟",
      "qty": 1,
      "slot": "WEAPON",
      "allowedClasses": ["class_squire", "class_vanguard_knight", "class_crimson_blademaster"],
      "basePrice": 740,
      "sellPrice": 370,
      "stats": { "atk": 32, "def": 10, "maxHp": 30 },
      "affix": {
        "id": "affix_rime_breaker",
        "description": "极寒星铁长戟：使用 [破甲] 技能额外削减 1 层护甲、凝聚 14 点护盾，且对破防目标伤害 +15%。"
      }
    }
  },
  {
    "id": "recipe_glacier_star_bow",
    "name": "锻造：极霜星弓",
    "category": "EQUIPMENT",
    "station": "blacksmith",
    "craftFee": 310,
    "ingredients": [
      { "materialId": "mat_frost_silk", "qty": 2 },
      { "materialId": "mat_froststar_shard", "qty": 2 },
      { "materialId": "mat_glacier_core", "qty": 1 },
      { "materialId": "mat_warden_astrolabe", "qty": 1 }
    ],
    "output": {
      "kind": "EQUIPMENT",
      "itemId": "equip_glacier_star_bow",
      "name": "极霜星弓",
      "qty": 1,
      "slot": "WEAPON",
      "allowedClasses": ["class_ranger", "class_star_stalker", "class_verdant_warden"],
      "basePrice": 780,
      "sellPrice": 390,
      "stats": { "atk": 30, "spd": 10 },
      "affix": {
        "id": "affix_glacier_snipe",
        "description": "极霜狙杀弦：使用 [破甲] 技能无视 30% 防御，首回合先攻速度 +10 且首击暴击率 +30%。"
      }
    }
  },
  {
    "id": "recipe_froststar_astrolabe_amulet",
    "name": "锻造：霜星星盘圣徽",
    "category": "EQUIPMENT",
    "station": "blacksmith",
    "craftFee": 280,
    "ingredients": [
      { "materialId": "mat_froststar_shard", "qty": 2 },
      { "materialId": "mat_glacier_core", "qty": 1 },
      { "materialId": "mat_warden_astrolabe", "qty": 1 }
    ],
    "output": {
      "kind": "EQUIPMENT",
      "itemId": "equip_froststar_astrolabe_amulet",
      "name": "霜星星盘圣徽",
      "qty": 1,
      "slot": "ACCESSORY",
      "allowedClasses": [
        "class_squire",
        "class_ranger",
        "class_arcanist",
        "class_vanguard_knight",
        "class_crimson_blademaster",
        "class_star_stalker",
        "class_verdant_warden",
        "class_leyline_artificer",
        "class_astral_archmage"
      ],
      "basePrice": 720,
      "sellPrice": 360,
      "stats": { "matk": 12, "def": 6, "etherRegenPerTurn": 3 },
      "affix": {
        "id": "affix_astrolabe_harmony",
        "description": "星盘共鸣：每回合星素回复 +3，[附魔] 持续 +1 回合，且消耗星素的技能伤害 +10%。"
      }
    }
  },
  {
    "id": "recipe_jackal_fang_talisman",
    "name": "锻造：豺牙护身符",
    "category": "EQUIPMENT",
    "station": "blacksmith",
    "craftFee": 55,
    "ingredients": [
      { "materialId": "mat_grey_jackal_fang", "qty": 3 },
      { "materialId": "mat_supple_jackal_sinew", "qty": 1 },
      { "materialId": "mat_tough_moss_shell", "qty": 2 }
    ],
    "output": {
      "kind": "EQUIPMENT",
      "itemId": "equip_jackal_fang_talisman",
      "name": "豺牙护身符",
      "qty": 1,
      "slot": "ACCESSORY",
      "allowedClasses": [
        "class_squire",
        "class_ranger",
        "class_arcanist",
        "class_vanguard_knight",
        "class_crimson_blademaster",
        "class_star_stalker",
        "class_verdant_warden",
        "class_leyline_artificer",
        "class_astral_archmage"
      ],
      "basePrice": 130,
      "sellPrice": 65,
      "stats": { "atk": 4, "spd": 3, "maxHp": 15 },
      "affix": {
        "id": "affix_hunter_focus",
        "description": "野性锐目：所有物理攻击暴击率恒定 +8%。"
      }
    }
  },
  {
    "id": "recipe_crimson_red_iron_katana",
    "name": "锻造：绯红赤铁太刀",
    "category": "EQUIPMENT",
    "station": "blacksmith",
    "craftFee": 240,
    "ingredients": [
      { "materialId": "mat_refined_iron_ingot", "qty": 3 },
      { "materialId": "mat_lizard_acid_sac", "qty": 2 },
      { "materialId": "mat_pure_star_iron_sand", "qty": 1 },
      { "materialId": "mat_ancient_forge_shard", "qty": 1 }
    ],
    "output": {
      "kind": "EQUIPMENT",
      "itemId": "equip_crimson_red_iron_katana",
      "name": "绯红赤铁太刀",
      "qty": 1,
      "slot": "WEAPON",
      "allowedClasses": ["class_squire", "class_vanguard_knight", "class_crimson_blademaster"],
      "basePrice": 700,
      "sellPrice": 350,
      "stats": { "atk": 27, "spd": 6 },
      "affix": {
        "id": "affix_crimson_edge",
        "description": "猩红血刃：物理暴击率 +10%，且对生命低于 50% 的敌方目标伤害额外 +15%。"
      }
    }
  },
  {
    "id": "recipe_venom_thorn_longbow",
    "name": "锻造：蚀毒棘藤长弓",
    "category": "EQUIPMENT",
    "station": "blacksmith",
    "craftFee": 190,
    "ingredients": [
      { "materialId": "mat_thorn_antler_branch", "qty": 1 },
      { "materialId": "mat_lizard_acid_sac", "qty": 2 },
      { "materialId": "mat_supple_jackal_sinew", "qty": 2 },
      { "materialId": "mat_glowing_starmoss", "qty": 2 }
    ],
    "output": {
      "kind": "EQUIPMENT",
      "itemId": "equip_venom_thorn_longbow",
      "name": "蚀毒棘藤长弓",
      "qty": 1,
      "slot": "WEAPON",
      "allowedClasses": ["class_ranger", "class_star_stalker", "class_verdant_warden"],
      "basePrice": 480,
      "sellPrice": 240,
      "stats": { "atk": 18, "matk": 12, "spd": 5 },
      "affix": {
        "id": "affix_venom_resonance",
        "description": "古森毒鸣：敌方承受的腐蚀 DoT 每回合额外 +8 伤害，且己方 [领域] 触发伤害 +20%。"
      }
    }
  },
  {
    "id": "recipe_lizard_scale_coat",
    "name": "锻造：岩蜥鳞风衣",
    "category": "EQUIPMENT",
    "station": "blacksmith",
    "craftFee": 120,
    "ingredients": [
      { "materialId": "mat_lizard_acid_sac", "qty": 2 },
      { "materialId": "mat_hard_rock_bear_hide", "qty": 1 },
      { "materialId": "mat_supple_jackal_sinew", "qty": 2 },
      { "materialId": "mat_gorge_coarse_salt", "qty": 3 }
    ],
    "output": {
      "kind": "EQUIPMENT",
      "itemId": "equip_lizard_scale_coat",
      "name": "岩蜥鳞风衣",
      "qty": 1,
      "slot": "ARMOR",
      "allowedClasses": [
        "class_squire",
        "class_ranger",
        "class_arcanist",
        "class_vanguard_knight",
        "class_crimson_blademaster",
        "class_star_stalker",
        "class_verdant_warden",
        "class_leyline_artificer",
        "class_astral_archmage"
      ],
      "basePrice": 320,
      "sellPrice": 160,
      "stats": { "def": 15, "spd": 5, "maxHp": 42 },
      "affix": {
        "id": "affix_gale_evasion",
        "description": "疾风鳞甲：首回合先攻速度 +6，且每场战斗可免疫 1 次腐蚀降防。"
      }
    }
  },
  {
    "id": "recipe_star_iron_robe",
    "name": "锻造：星铁织法袍",
    "category": "EQUIPMENT",
    "station": "blacksmith",
    "craftFee": 140,
    "ingredients": [
      { "materialId": "mat_glowing_starmoss", "qty": 3 },
      { "materialId": "mat_pure_star_iron_sand", "qty": 1 },
      { "materialId": "mat_soft_hare_pelt", "qty": 3 }
    ],
    "output": {
      "kind": "EQUIPMENT",
      "itemId": "equip_star_iron_robe",
      "name": "星铁织法袍",
      "qty": 1,
      "slot": "ARMOR",
      "allowedClasses": [
        "class_squire",
        "class_ranger",
        "class_arcanist",
        "class_vanguard_knight",
        "class_crimson_blademaster",
        "class_star_stalker",
        "class_verdant_warden",
        "class_leyline_artificer",
        "class_astral_archmage"
      ],
      "basePrice": 380,
      "sellPrice": 190,
      "stats": { "def": 13, "matk": 8, "maxHp": 38, "etherRegenPerTurn": 1 },
      "affix": {
        "id": "affix_arcane_ward",
        "description": "星铁法障：进入 [咏唱] 或部署 [构装] 时额外凝聚 14 点星素护盾。"
      }
    }
  },
  {
    "id": "recipe_froststar_scepter",
    "name": "锻造：霜星秘典法杖",
    "category": "EQUIPMENT",
    "station": "blacksmith",
    "craftFee": 320,
    "ingredients": [
      { "materialId": "mat_froststar_shard", "qty": 3 },
      { "materialId": "mat_glacier_core", "qty": 1 },
      { "materialId": "mat_warden_astrolabe", "qty": 1 },
      { "materialId": "mat_glowing_starmoss", "qty": 2 }
    ],
    "output": {
      "kind": "EQUIPMENT",
      "itemId": "equip_froststar_scepter",
      "name": "霜星秘典法杖",
      "qty": 1,
      "slot": "WEAPON",
      "allowedClasses": ["class_arcanist", "class_leyline_artificer", "class_astral_archmage"],
      "basePrice": 860,
      "sellPrice": 430,
      "stats": { "matk": 34, "spd": 3, "etherRegenPerTurn": 2 },
      "affix": {
        "id": "affix_froststar_cataclysm",
        "description": "霜星灾变：耗蓝法术伤害 +15%，咏唱时展开 24 点霜星护壁，且炮台齐射伤害 +30%。"
      }
    }
  },
  {
    "id": "recipe_glacier_bloodblade",
    "name": "锻造：寒霜绯刃",
    "category": "EQUIPMENT",
    "station": "blacksmith",
    "craftFee": 300,
    "ingredients": [
      { "materialId": "mat_rime_fang", "qty": 3 },
      { "materialId": "mat_froststar_shard", "qty": 2 },
      { "materialId": "mat_glacier_core", "qty": 1 },
      { "materialId": "mat_warden_astrolabe", "qty": 1 }
    ],
    "output": {
      "kind": "EQUIPMENT",
      "itemId": "equip_glacier_bloodblade",
      "name": "寒霜绯刃",
      "qty": 1,
      "slot": "WEAPON",
      "allowedClasses": ["class_squire", "class_vanguard_knight", "class_crimson_blademaster"],
      "basePrice": 780,
      "sellPrice": 390,
      "stats": { "atk": 36, "spd": 9 },
      "affix": {
        "id": "affix_frost_frenzy",
        "description": "极寒血涌：物理暴击率 +15%，且物理攻击命中时回复造成伤害 8% 的生命。"
      }
    }
  }
]
```

### [74] `data/progression/factions.json`

- **作用**：6 大北境势力的声望阶位门槛与特权参数。
- **规模**：94 行 / 3943 字节

```json
[
  {
    "id": "faction_astral_ring",
    "name": "星环冒险者公会",
    "englishName": "Astral Ring Guild",
    "tone": "务实、重实绩、简明干练",
    "description": "跨国界生态巡查与讨伐机构，在灰棘堡设有北境前哨分部，负责生态调控委托与二转考核。",
    "ranks": [
      { "rank": "INITIATE", "label": "见习", "minPoints": 0, "title": null },
      { "rank": "BRONZE", "label": "青铜", "minPoints": 100, "title": "边疆巡查员" },
      { "rank": "SILVER", "label": "白银", "minPoints": 300, "title": "银翼讨伐官" }
    ],
    "perks": {
      "silverExtraLootRollChance": 0.1
    }
  },
  {
    "id": "faction_anvil_hearth",
    "name": "铁砧与炉火行会",
    "englishName": "Anvil & Hearth Guild",
    "tone": "粗粝厚重、崇尚工艺与纯度",
    "description": "矮人匠师与人类锻造师共治的技术同盟，霍尔格铁匠铺即为其灰棘堡驻点。",
    "ranks": [
      { "rank": "INITIATE", "label": "学徒之友", "minPoints": 0, "title": null },
      { "rank": "BRONZE", "label": "炉火协力者", "minPoints": 100, "title": null },
      { "rank": "SILVER", "label": "信赖", "minPoints": 300, "title": "大炉匠之友" }
    ],
    "perks": {
      "fineAffixBonusChance": 0.12
    }
  },
  {
    "id": "faction_golden_scales",
    "name": "金色天平商联",
    "englishName": "Golden Scales Consortium",
    "tone": "圆滑精明、恪守契约",
    "description": "掌控跨区商路与行市情报的商业议会，在灰棘堡经营商行并发布商路与稀缺材料悬赏。",
    "ranks": [
      { "rank": "INITIATE", "label": "普通客商", "minPoints": 0, "title": null },
      { "rank": "BRONZE", "label": "契约行商", "minPoints": 100, "title": null },
      { "rank": "SILVER", "label": "信赖", "minPoints": 300, "title": "天平特使" }
    ],
    "perks": {
      "buyDiscountRatio": 0.1,
      "sellBonusRatio": 0.1
    }
  },
  {
    "id": "faction_emerald_vigil",
    "name": "翡翠守望修会",
    "englishName": "Emerald Vigil Order",
    "tone": "沉静克制、古雅学术",
    "description": "研究地脉平衡与古代星素术式的学者教团，记录魔物异化谱系并收购生态样本。",
    "ranks": [
      { "rank": "INITIATE", "label": "外围观察员", "minPoints": 0, "title": null },
      { "rank": "BRONZE", "label": "记录者", "minPoints": 100, "title": null },
      { "rank": "SILVER", "label": "信赖", "minPoints": 300, "title": "生态观测者" }
    ],
    "perks": {
      "codexProgressMultiplier": 2.0
    }
  },
  {
    "id": "faction_astral_dawn",
    "name": "晨星圣堂",
    "englishName": "Cathedral of the Astral Dawn",
    "tone": "庄重秩序、悲悯净世",
    "description": "供奉高空残环秩序星辉的北境圣堂教派，主张净化狂暴异化体并重新封印古代星素裂隙。",
    "ranks": [
      { "rank": "INITIATE", "label": "观礼信徒", "minPoints": 0, "title": null },
      { "rank": "BRONZE", "label": "持灯协理", "minPoints": 100, "title": "晨星护卫" },
      { "rank": "SILVER", "label": "敬信司礼", "minPoints": 300, "title": "白银净光使" }
    ],
    "perks": {
      "rescueAndRestDiscountRatio": 0.2
    }
  },
  {
    "id": "faction_verdant_root",
    "name": "苍根古教",
    "englishName": "Order of the Verdant Root",
    "tone": "古老温和、顺应地脉",
    "description": "信奉大地血脉与古龙共生节律的林地古教，反对粗暴封死地脉矿口，倡导克制采集与生态共存。",
    "ranks": [
      { "rank": "INITIATE", "label": "林间行者", "minPoints": 0, "title": null },
      { "rank": "BRONZE", "label": "苔语同行", "minPoints": 100, "title": "林脉守望者" },
      { "rank": "SILVER", "label": "古树盟友", "minPoints": 300, "title": "星苔贤友" }
    ],
    "perks": {
      "gatherYieldBonusRatio": 0.15
    }
  }
]
```

### [75] `data/progression/quests.json`

- **作用**：9 条公会/区域/紧急疏通/讨伐委托。
- **规模**：252 行 / 7357 字节

```json
[
  {
    "id": "quest_moss_jackal_cull",
    "name": "青苔林道：豺狼清剿",
    "factionId": "faction_astral_ring",
    "regionId": "region_moss_trail",
    "category": "ECOLOGY_CULL",
    "repeatable": true,
    "initialStatus": "AVAILABLE",
    "triggerCondition": null,
    "description": "灰鬃豺狼近日在碎石浅滩一带愈发活跃。星环公会委托你带回 3 枚灰豺利齿作为清剿凭证。",
    "objectives": [
      {
        "type": "DELIVER_MATERIAL",
        "materialId": "mat_grey_jackal_fang",
        "qty": 3
      }
    ],
    "rewards": {
      "copper": 110,
      "exp": 45,
      "reputation": 40
    }
  },
  {
    "id": "quest_clear_moss_road",
    "name": "紧急委托：疏通伐木商路",
    "factionId": "faction_astral_ring",
    "regionId": "region_moss_trail",
    "category": "ROAD_CLEARANCE",
    "repeatable": true,
    "initialStatus": "LOCKED",
    "triggerCondition": {
      "type": "EDGE_DISRUPTED",
      "edgeId": "edge_greythorn_moss_camp"
    },
    "description": "青苔林道掠食者失衡导致伐木营地商路受阻！立刻击杀 4 只灰鬃豺狼以恢复商队通行。",
    "objectives": [
      {
        "type": "KILL_MONSTER",
        "monsterId": "mon_grey_jackal",
        "count": 4
      }
    ],
    "rewards": {
      "copper": 160,
      "exp": 70,
      "reputation": 60
    }
  },
  {
    "id": "quest_thorn_stag_hunt",
    "name": "精英讨伐：枯树洞穴的古鹿",
    "factionId": "faction_astral_ring",
    "regionId": "region_moss_trail",
    "category": "ELITE_HUNT",
    "repeatable": false,
    "initialStatus": "AVAILABLE",
    "triggerCondition": null,
    "description": "枯树洞穴深处的「棘角古鹿」正不断吸聚星素引发林道异动。击败它并向公会汇报生态数据。",
    "objectives": [
      {
        "type": "KILL_MONSTER",
        "monsterId": "mon_thorn_stag",
        "count": 1
      }
    ],
    "rewards": {
      "copper": 220,
      "exp": 110,
      "reputation": 70
    }
  },
  {
    "id": "quest_ancient_forge_recovery",
    "name": "铁砧委托：回收古代锻炉残片",
    "factionId": "faction_anvil_hearth",
    "regionId": "region_red_iron_gorge",
    "category": "FACTION_SPECIAL",
    "repeatable": false,
    "initialStatus": "AVAILABLE",
    "triggerCondition": null,
    "description": "霍尔格匠师听说赤铁矿谷的崩塌竖井中仍埋着星辉王朝的铭文锻炉残片，愿以重酬换取 1 块样本以研究双槽附魔。",
    "objectives": [
      {
        "type": "DELIVER_MATERIAL",
        "materialId": "mat_ancient_forge_shard",
        "qty": 1
      }
    ],
    "rewards": {
      "copper": 360,
      "exp": 130,
      "reputation": 100
    }
  },
  {
    "id": "quest_ironclad_bear_bounty",
    "name": "终局悬赏：讨伐铁甲岩熊",
    "factionId": "faction_astral_ring",
    "regionId": "region_red_iron_gorge",
    "category": "LORD_BOUNTY",
    "repeatable": false,
    "initialStatus": "AVAILABLE",
    "triggerCondition": null,
    "description": "盘踞崩塌竖井的区域领主「铁甲岩熊」令矿谷商路长期处于高压警戒。讨伐它并呈交 1 枚岩熊晶核，即可获颁重酬与高阶声望。",
    "objectives": [
      {
        "type": "KILL_MONSTER",
        "monsterId": "mon_ironclad_bear",
        "count": 1
      },
      {
        "type": "DELIVER_MATERIAL",
        "materialId": "mat_rock_bear_crystal_core",
        "qty": 1
      }
    ],
    "rewards": {
      "copper": 520,
      "exp": 220,
      "reputation": 120
    }
  },
  {
    "id": "quest_clear_gorge_road",
    "name": "紧急委托：疏通赤铁商路",
    "factionId": "faction_astral_ring",
    "regionId": "region_red_iron_gorge",
    "category": "ROAD_CLEARANCE",
    "repeatable": true,
    "initialStatus": "LOCKED",
    "triggerCondition": {
      "type": "EDGE_DISRUPTED",
      "edgeId": "edge_greythorn_gorge_entrance"
    },
    "description": "赤铁矿谷的「赤爪岩蜥」群逼近旧矿道口导致矿谷商路受阻！立刻击杀 4 只赤爪岩蜥以恢复灰棘堡矿道通行。",
    "objectives": [
      {
        "type": "KILL_MONSTER",
        "monsterId": "mon_red_claw_lizard",
        "count": 4
      }
    ],
    "rewards": {
      "copper": 240,
      "exp": 115,
      "reputation": 85
    }
  },
  {
    "id": "quest_rime_wolf_cull",
    "name": "霜星边防：猎杀霜刃苍狼",
    "factionId": "faction_astral_ring",
    "regionId": "region_froststar_rift",
    "category": "FACTION_SPECIAL",
    "repeatable": true,
    "initialStatus": "AVAILABLE",
    "triggerCondition": null,
    "description": "极北冰原的霜刃苍狼近来频繁南下逼近硫磺裂隙北口，星环公会悬赏收集 3 枚霜狼冰牙以稳固寒脊哨坡防线。",
    "objectives": [
      {
        "type": "DELIVER_MATERIAL",
        "materialId": "mat_rime_fang",
        "qty": 3
      }
    ],
    "rewards": {
      "copper": 195,
      "exp": 110,
      "reputation": 70
    }
  },
  {
    "id": "quest_clear_frost_road",
    "name": "紧急委托：疏通霜星冰路",
    "factionId": "faction_astral_ring",
    "regionId": "region_froststar_rift",
    "category": "ROAD_CLEARANCE",
    "repeatable": true,
    "initialStatus": "LOCKED",
    "triggerCondition": {
      "type": "EDGE_DISRUPTED",
      "edgeId": "edge_gorge_to_frost"
    },
    "description": "连接赤铁矿谷与霜星裂谷的极北冰道遭到大批「霜刃苍狼」堵截！公会紧急悬赏清剿 4 只苍狼，恢复北境极地商路通行。",
    "objectives": [
      {
        "type": "KILL_MONSTER",
        "monsterId": "mon_rime_wolf",
        "count": 4
      }
    ],
    "rewards": {
      "copper": 320,
      "exp": 160,
      "reputation": 110
    }
  },
  {
    "id": "quest_crystal_golem_hunt",
    "name": "圣堂密令：肃清冰晶构装体",
    "factionId": "faction_astral_dawn",
    "regionId": "region_froststar_rift",
    "category": "ELITE_HUNT",
    "repeatable": false,
    "initialStatus": "AVAILABLE",
    "triggerCondition": null,
    "description": "晨星圣堂的赛琳娜司铎请求冒险者深入晶瀑冰廊，击破 1 具暴走的古代「冰晶构装体」，以免其星核暴走引发冰崩。",
    "objectives": [
      {
        "type": "KILL_MONSTER",
        "monsterId": "mon_crystal_golem",
        "count": 1
      }
    ],
    "rewards": {
      "copper": 380,
      "exp": 210,
      "reputation": 130
    }
  },
  {
    "id": "quest_froststar_warden_bounty",
    "name": "终极讨伐：霜星古殿守卫",
    "factionId": "faction_astral_ring",
    "regionId": "region_froststar_rift",
    "category": "LORD_BOUNTY",
    "repeatable": false,
    "initialStatus": "AVAILABLE",
    "triggerCondition": null,
    "description": "在霜星古殿深处发出冰蓝地脉脉冲的古代终极魔像「霜星古殿守卫」阻挡了所有人探索星落之夜真相的道路。讨伐它并呈交 1 枚守卫者星盘残核！",
    "objectives": [
      {
        "type": "KILL_MONSTER",
        "monsterId": "mon_froststar_warden",
        "count": 1
      },
      {
        "type": "DELIVER_MATERIAL",
        "materialId": "mat_warden_astrolabe",
        "qty": 1
      }
    ],
    "rewards": {
      "copper": 880,
      "exp": 420,
      "reputation": 200
    }
  }
]
```

### [76] `data/narrative/npcs.json`

- **作用**：6 名关键 NPC 档案、关系网与好感秘密阶段。
- **规模**：251 行 / 10596 字节

```json
[
  {
    "id": "npc_erin",
    "name": "艾琳 · 星徽",
    "title": "星环公会首席接待执事",
    "factionId": "faction_astral_ring",
    "location": "灰棘堡 · 星环冒险者公会",
    "personality": "清雅端庄、账目精密、关心旅人安危",
    "bio": "双马尾浅蜜金发的高效率公会执事。接下北境前哨工作不仅因为能力出众，更是为了在历代档案中追寻五年前消失在极北裂谷的父亲线索。",
    "relations": [
      {
        "targetNpcId": "npc_holger",
        "relationLabel": "敬重如父执",
        "detail": "霍尔格常悄悄替艾琳打磨公会仪仗短剑，并提醒她别熬夜看生态账本。"
      },
      {
        "targetNpcId": "npc_mira",
        "relationLabel": "夜间茶友",
        "detail": "公会关门后艾琳常去酒馆喝温热苹果蜜茶，托米拉留心过往商人口中的北境遗迹消息。"
      },
      {
        "targetNpcId": "npc_selina",
        "relationLabel": "医疗协约",
        "detail": "共同维持星环救援队的战地医务预算与二转宣誓仪式。"
      }
    ],
    "bondTiers": [
      {
        "minAffinity": 0,
        "title": "新晋登记的开拓者",
        "secretNote": "她总是耐心地把基础委托与止血草膏清单排在木牌最显眼的位置。"
      },
      {
        "minAffinity": 30,
        "title": "信任的边疆战友",
        "secretNote": "「实不相瞒，我父亲五年前就是沿着赤铁矿谷再往北走的……他留下的半枚星盘一直藏在我的抽屉里。」"
      },
      {
        "minAffinity": 70,
        "title": "托付名册与背影的挚友",
        "secretNote": "艾琳将父亲笔记里的「霜星圣殿坐标」抄录一份递给了你：唯有你让她相信北境深处还有生还的真相。"
      }
    ]
  },
  {
    "id": "npc_holger",
    "name": "霍尔格 · 赤锤",
    "title": "铁砧行会驻堡大师",
    "factionId": "faction_anvil_hearth",
    "location": "灰棘堡 · 霍尔格铁匠铺",
    "personality": "爽朗护短、执着工艺纯度、厌恶偷工减料",
    "bio": "半矮人血统的锻造宗师，二十年前因坚持把星辉导魔锻造术分享给边城守军而与南部矮人长老会决裂，此后长期守在灰棘堡高炉前。",
    "relations": [
      {
        "targetNpcId": "npc_erin",
        "relationLabel": "看护后辈",
        "detail": "嘴上嫌艾琳老是把新兵塞过来买急件，手头却永远把她的委托优先级放在第一。"
      },
      {
        "targetNpcId": "npc_liana",
        "relationLabel": "原料供应链",
        "detail": "两人每天清晨靠几声口哨就完成赤铁粗矿与精炼铁锭的配额对账。"
      },
      {
        "targetNpcId": "npc_aldor",
        "relationLabel": "跨界辩友",
        "detail": "虽然理念看似对立，但霍尔格非常听信奥尔德关于地脉矿震前兆的警示。"
      }
    ],
    "bondTiers": [
      {
        "minAffinity": 0,
        "title": "炉边挑矿的新手",
        "secretNote": "老铁匠只认矿石成色和手里锤子的实感，空口吹嘘会立刻被他赶出门。"
      },
      {
        "minAffinity": 30,
        "title": "受认可的用剑好汉",
        "secretNote": "「当年长老会骂我把矮人秘术喂给了短命人类——可若连灰棘堡城墙都守不住，秘术留在石头坟里又有何用？」"
      },
      {
        "minAffinity": 70,
        "title": "共传星钢火种的炉火知己",
        "secretNote": "霍尔格从炉灰箱底翻出半块星辉铭文钢模，誓言要亲手为你重铸传世级双槽兵装。"
      }
    ]
  },
  {
    "id": "npc_liana",
    "name": "莉亚娜 · 银秤",
    "title": "金色天平灰棘分号掌柜",
    "factionId": "faction_golden_scales",
    "location": "灰棘堡 · 金色天平商行",
    "personality": "优雅沉着、精明守诺、外冷内热",
    "bio": "商联派驻最险恶前哨的年轻女掌柜，只凭马车轮印泥色便能估算商路通断，极度痛恨囤积居奇破坏边城生存底线的投机客。",
    "relations": [
      {
        "targetNpcId": "npc_mira",
        "relationLabel": "生死之交",
        "detail": "十年前商队遇袭差点全军覆没时被米拉救下；如今商行最好的陈年蜜酒全优先供应「断剑与麦酒」。"
      },
      {
        "targetNpcId": "npc_holger",
        "relationLabel": "契约老搭档",
        "detail": "铁匠铺高炉停火前，莉亚娜总会提前按基准平价预留三块精炼铁锭。"
      },
      {
        "targetNpcId": "npc_selina",
        "relationLabel": "救济账目合伙人",
        "detail": "暗中资助晨星祈祷所向重伤返城的见习开拓者免费发放绷带。"
      }
    ],
    "bondTiers": [
      {
        "minAffinity": 0,
        "title": "守规矩的交易客商",
        "secretNote": "金色天平永远执行五成回收铁律，无论谁来求情都不动分毫。"
      },
      {
        "minAffinity": 30,
        "title": "可享秘密账目情报的盟友",
        "secretNote": "「你以为我压低止血草膏售价是傻吗？冒险者活下来，明年的赤铁矿车才运得回来啊。」"
      },
      {
        "minAffinity": 70,
        "title": "天平徽章真正托付的伙伴",
        "secretNote": "莉亚娜私下向你透露商联密信：中部商邦正有大人物暗中收购北境星铁砂，疑与霜星深处的古代构装复苏有关。"
      }
    ]
  },
  {
    "id": "npc_mira",
    "name": "米拉 · 琥珀杯",
    "title": "「断剑与麦酒」酒馆老板娘",
    "factionId": "faction_emerald_vigil",
    "location": "灰棘堡 · 断剑与麦酒酒馆",
    "personality": "温婉明朗、洞察世情、外柔内刚",
    "bio": "昔日晨星圣堂的唱诗骑士，目睹教团过度肃清无辜边村后毅然挂剑退隐，在灰棘堡守着一盏永不熄灭的暖炉和半城秘密。",
    "relations": [
      {
        "targetNpcId": "npc_liana",
        "relationLabel": "过命挚友",
        "detail": "莉亚娜少有几个会在深夜卸下掌柜面具、坐到吧台前坦诚心事的人。"
      },
      {
        "targetNpcId": "npc_selina",
        "relationLabel": "旧日唱诗同袍",
        "detail": "因教条分歧分道扬镳，但每次赛琳娜在寒夜值守，吧台总留着一碗刚出锅的热炖肉。"
      },
      {
        "targetNpcId": "npc_erin",
        "relationLabel": "守护如妹",
        "detail": "细心记下每个可能与艾琳父亲有关的过路佣兵酒话。"
      }
    ],
    "bondTiers": [
      {
        "minAffinity": 0,
        "title": "爱喝麦酒的常客",
        "secretNote": "壁炉上挂着那柄断剑，但客人问起时她总是笑着扯开话题。"
      },
      {
        "minAffinity": 30,
        "title": "能听见真风声的心腹",
        "secretNote": "「那把断剑不是在魔物手里断的，是我在烧毁林边小屋的圣焰令前自己折断的。人命比教条金贵。」"
      },
      {
        "minAffinity": 70,
        "title": "炉火尽头的同行归人",
        "secretNote": "米拉悄悄为你留着当年圣堂秘库的旧钥匙，并恳请你在必须面对晨星圣堂与苍根古教抉择时，护住真正无辜的人。"
      }
    ]
  },
  {
    "id": "npc_selina",
    "name": "赛琳娜 · 星烛",
    "title": "晨星圣堂驻堡司铎",
    "factionId": "faction_astral_dawn",
    "location": "灰棘堡 · 东侧晨星祈祷所",
    "personality": "端肃自律、内心挣扎、恪守悲悯",
    "bio": "来自南部领主名门的年轻司铎。被枢机团派往北境评估地脉污染度，在直面残酷真实的边疆后开始反思教廷的铁腕净化律令。",
    "relations": [
      {
        "targetNpcId": "npc_mira",
        "relationLabel": "难言旧友",
        "detail": "曾同在唱诗席前立誓，如今虽立于不同路口，却依然默默敬重米拉的仁心。"
      },
      {
        "targetNpcId": "npc_aldor",
        "relationLabel": "教义宿敌与敬重者",
        "detail": "公开场合激烈争论净化与共存，私下却从不敢忽略奥尔德的生态预警。"
      }
    ],
    "bondTiers": [
      {
        "minAffinity": 0,
        "title": "接受星辉祝福的旅人",
        "secretNote": "每晚都会为滞留野外的冒险者点亮三盏银灯祈福。"
      },
      {
        "minAffinity": 30,
        "title": "共同审视北境秩序的同伴",
        "secretNote": "「枢机团只看到赤铁矿谷的兽潮报告，却看不到铁匠铺和商队全靠这座矿谷才喂得饱全堡老小。」"
      },
      {
        "minAffinity": 70,
        "title": "超越教条的星火盟友",
        "secretNote": "赛琳娜下定决心向总廷呈递“局部控压而非彻底封死地脉”的修正奏疏。"
      }
    ]
  },
  {
    "id": "npc_aldor",
    "name": "奥尔德 · 苔语",
    "title": "苍根古教林道祭司",
    "factionId": "faction_verdant_root",
    "location": "青苔林道 · 翡翠与苍根观测亭",
    "personality": "沉静古雅、洞悉自然节律、痛恨贪婪破坏",
    "bio": "头发与长须皆被星苔微光染出淡青色泽的林地祭司。行走林谷三十载，能通过岩兔数量和树皮星素结晶厚度预知半月后的兽潮。",
    "relations": [
      {
        "targetNpcId": "npc_selina",
        "relationLabel": "十载论道对手",
        "detail": "常嘲笑赛琳娜的银灯挡不住地脉深层的喘息，却也会提醒她寒潮将至。"
      },
      {
        "targetNpcId": "npc_holger",
        "relationLabel": "互敬的老顽固",
        "detail": "霍尔格不买圣堂的账，却尊重奥尔德“绝不滥挖未熟矿脉”的行规。"
      }
    ],
    "bondTiers": [
      {
        "minAffinity": 0,
        "title": "林间偶遇的采苔人",
        "secretNote": "只要不乱杀幼兽、懂得留一线生机，老祭司便会默默点亮林间路标。"
      },
      {
        "minAffinity": 30,
        "title": "聆听大地脉动的友伴",
        "secretNote": "「枯树洞穴里的棘角古鹿并非狂暴恶魔，它只是被渗漏的星素撑痛了犄角而已。」"
      },
      {
        "minAffinity": 70,
        "title": "苍根铭刻的林海使者",
        "secretNote": "奥尔德向你展示枯树洞穴最深处的古龙鳞片拓印：北方的霜星古卫，正守护着另一把沉睡的地脉之锁。"
      }
    ]
  }
]
```

### [77] `data/narrative/story_chapters.json`

- **作用**：5 幕主线剧情章节与立场抉择。
- **规模**：188 行 / 11767 字节

```json
[
  {
    "id": "ch1_greythorn_arrival",
    "actNumber": 1,
    "title": "第一幕 · 灰棘堡的晨钟",
    "subtitle": "秩序锚点与荒野守则",
    "summary": "踏入北境最后的补给石堡，领会星落之夜余波、四层生态简报与「救人不扣甲」血律。",
    "prose": "三百一十二年前的「星落之夜」，过度抽取地脉的星辉王朝终被反噬——高空主星环连锁崩碎，炽白陨雨击沉旧王都化作陨星内海，大陆随之裂为南方领主联邦、中部自由商邦与北境开拓边疆。\n\n深秋破晓，你穿过爬满耐寒灰棘藤的玄武岩南门，踏入人类在北境最后的秩序孤灯「灰棘堡」。广场石碑铭刻着百年鲜血换来的两条铁律：「先看简报再出城」与「救人不扣甲」。木牌前，浅蜜金发的星环执事艾琳·星徽正将墨迹未干的生态简报钉上松木板；北门外火星四溅，与矮人保守长老会决裂的宗师霍尔格·赤锤已点燃高炉；街对面，金色天平掌柜莉亚娜·银秤正拨动黄铜砝码校准今日行情。你的开篇誓言，将决定灰棘堡各方势力望向你的第一道目光。",
    "unlockCondition": {
      "minLevel": 1,
      "minDay": 1,
      "defeatedMonsterId": null,
      "visitedNodeId": null,
      "requiredCompletedChapterId": null
    },
    "choices": [
      {
        "id": "ch1_promise_guild",
        "label": "向艾琳立誓：守望北境商路与生态平衡",
        "factionId": "faction_astral_ring",
        "reputationDelta": 25,
        "npcId": "npc_erin",
        "affinityDelta": 15,
        "copperDelta": 20,
        "outcomeText": "艾琳微笑着在名册上为你盖下星环徽记，并将 20 铜应急巡查津贴添入行囊。"
      },
      {
        "id": "ch1_promise_forge",
        "label": "先去霍尔格铁匠铺旁观淬火，致敬边城匠魂",
        "factionId": "faction_anvil_hearth",
        "reputationDelta": 25,
        "npcId": "npc_holger",
        "affinityDelta": 15,
        "copperDelta": 20,
        "outcomeText": "霍尔格哈哈大笑，往你手里塞了 20 铜试锤彩头，嘱咐攒够矿石再来打造趁手兵刃。"
      }
    ]
  },
  {
    "id": "ch2_starmoss_omen",
    "actNumber": 2,
    "title": "第二幕 · 青苔林道的星素前兆",
    "subtitle": "棘角古鹿与苍根的叹息",
    "summary": "深入青苔林道直至碎石浅滩与枯树洞穴，直面星素溢流催生的林海异化与生态博弈。",
    "prose": "越过伐木营地继续东行，冷杉林间的湿雾愈发浓重，溪底鹅卵石缝里闪烁的淡紫荧光几乎映亮整条浅滩——发光星苔正在违背季节规律地疯长。由于商队雇佣的盲目猎手过度捕杀底层岩兔与苔背甲虫，失去猎物的灰鬃豺狼群已红着眼逼近商道边缘。\n\n在林道最深处被陨星劈裂的「枯树洞穴」外，苍根古教老祭司奥尔德·苔语伫立在沸腾的星素泉眼旁低声叹息：本该温和食草的「棘角古鹿」因长期饮用过载地脉，头骨已被疯长的结晶荆棘撑裂，陷入无尽狂暴与剧痛。与此同时，翡翠守望修会与莉亚娜都在急切等待泉眼的第一手坐标——你是遵从苍根三誓只解脱狂暴精英、绝不竭泽而渔，还是优先将详尽样本与产区数据呈交商联以稳住全城行市？",
    "unlockCondition": {
      "minLevel": 2,
      "minDay": 1,
      "defeatedMonsterId": null,
      "visitedNodeId": "moss_ford",
      "requiredCompletedChapterId": "ch1_greythorn_arrival"
    },
    "choices": [
      {
        "id": "ch2_respect_root",
        "label": "听从奥尔德建言：只清剿狂暴精英，绝不竭泽而渔",
        "factionId": "faction_verdant_root",
        "reputationDelta": 40,
        "npcId": "npc_aldor",
        "affinityDelta": 20,
        "copperDelta": 0,
        "outcomeText": "奥尔德点头致意，教你辨识星苔潮汐的微光，苍根古教与林道祭司对你的信任大幅加深。"
      },
      {
        "id": "ch2_report_vigil",
        "label": "绘制详尽生态样本坐标，优先呈交翡翠守望与商联",
        "factionId": "faction_emerald_vigil",
        "reputationDelta": 40,
        "npcId": "npc_liana",
        "affinityDelta": 20,
        "copperDelta": 35,
        "outcomeText": "观测记录帮助灰棘商行精准预判浅滩行情，莉亚娜欣然支付了 35 铜情报酬金。"
      }
    ]
  },
  {
    "id": "ch3_iron_gorge_tremor",
    "actNumber": 3,
    "title": "第三幕 · 赤铁深井的炉火震颤",
    "subtitle": "古代锻炉与岩甲巨兽的咆哮",
    "summary": "踏入赤铁矿谷的硫磺裂隙，揭开星辉王朝残存锻炉、矿脉资本博弈与铁甲岩熊苏醒之谜。",
    "prose": "出北门百步，林木绝迹，赭红色峭壁间升腾着灼热的硫磺蒸汽。旧矿道口与蒸汽裂隙中，吞食星铁砂的噬矿地鼠钻地如魅，赤爪岩蜥喷吐着能溶穿铁甲的剧毒酸雾。而真正令老练佣兵变色的，是峡谷尽头崩塌竖井里彻夜回荡的沉闷撞击——盘踞古代锻炉底部的区域领主「铁甲岩熊」吞食了过多星铁晶核，周身凝结出四层如玄武城墙般的重岩护甲。\n\n霍尔格用力拍响铁砧：竖井底部掩埋着星辉王朝最后一批「古代锻炉残片」，只要背回来便能重现失传三百年的双槽导魔熔炼术，打破中陆商阀对高阶矿兵的垄断；而莉亚娜则合上泛黄货单冷静警告——若赤铁矿道再断供十日，灰棘堡全城的铁器、药罐与粮车都将陷入瘫痪。工艺火种与商路命脉，你决定先扛起哪一端？",
    "unlockCondition": {
      "minLevel": 3,
      "minDay": 1,
      "defeatedMonsterId": null,
      "visitedNodeId": "gorge_entrance",
      "requiredCompletedChapterId": "ch2_starmoss_omen"
    },
    "choices": [
      {
        "id": "ch3_recover_forge",
        "label": "立誓找回古代锻炉残片，重燃星辉炉火工艺",
        "factionId": "faction_anvil_hearth",
        "reputationDelta": 50,
        "npcId": "npc_holger",
        "affinityDelta": 25,
        "copperDelta": 30,
        "outcomeText": "霍尔格热血沸腾地拍响铁砧，先拨给你 30 铜买药膏的军费：‘活着把碎片背回来！’"
      },
      {
        "id": "ch3_stabilize_trade",
        "label": "优先清剿噬矿地鼠与岩蜥，确保赤铁商路不停供",
        "factionId": "faction_golden_scales",
        "reputationDelta": 50,
        "npcId": "npc_liana",
        "affinityDelta": 25,
        "copperDelta": 50,
        "outcomeText": "莉亚娜立刻预付 50 铜保路赏金，并保证商行仓库每天都会为你留出精炼铁锭额度。"
      }
    ]
  },
  {
    "id": "ch4_faith_crossroads",
    "actNumber": 4,
    "title": "第四幕 · 圣烛与苍根的十字路口",
    "subtitle": "晨星封印抑或大地共生",
    "summary": "十年前灰杉村净火旧案重提，晨星圣堂与苍根古教就北境地脉处置方案爆发正面交锋。",
    "prose": "暴风雨之夜，潜藏在灰棘堡表象之下长达十年的宗教暗流终于彻底决堤。南方领主联邦与晨星圣堂总廷的红衣密使悄然抵达，向驻堡司铎赛琳娜·星烛下达枢机团死令：借讨伐铁甲岩熊后的空窗，重启古代星环净光阵列，将北境异常地脉渗漏口永久封死。\n\n东门火把通明，奥尔德首次亲自踏入广场，怒斥总廷正企图重演十年前「灰杉村净火惨案」式的傲慢——强行堵死表层阀门只会将狂暴星素挤向极北「霜星裂隙」，彻底惊醒冰层下沉睡的古龙活体地脉阀。赛琳娜紧握银灯，眼底藏着当年未能拦下审判官的愧疚，却又背负着护卫城邦免遭兽潮的誓言；吧台后的米拉（当年怒折圣剑脱袍的昔日唱诗骑士）沉默凝视着你，艾琳也按住佩剑静候你的裁决。这一剑的立场，将改写北境下一纪的命运。",
    "unlockCondition": {
      "minLevel": 4,
      "minDay": 2,
      "defeatedMonsterId": "mon_thorn_stag",
      "visitedNodeId": null,
      "requiredCompletedChapterId": "ch3_iron_gorge_tremor"
    },
    "choices": [
      {
        "id": "ch4_side_dawn",
        "label": "支持【晨星圣堂】净光封印案：以绝对秩序护卫灰棘堡民",
        "factionId": "faction_astral_dawn",
        "reputationDelta": 90,
        "npcId": "npc_selina",
        "affinityDelta": 35,
        "copperDelta": 60,
        "outcomeText": "赛琳娜深深鞠躬致谢，将晨星圣堂的银灯护佑名额记入你的名字；米拉闻讯叹了口气，却仍温和地为你留了一杯麦酒。"
      },
      {
        "id": "ch4_side_root",
        "label": "支持【苍根古教】地脉共生案：以生态疏导替代强行封死",
        "factionId": "faction_verdant_root",
        "reputationDelta": 90,
        "npcId": "npc_aldor",
        "affinityDelta": 35,
        "copperDelta": 40,
        "outcomeText": "奥尔德含笑将一枚发光星苔结印系于你的行囊之上，米拉眼中闪过释然的光亮。"
      },
      {
        "id": "ch4_keep_astral_neutral",
        "label": "坚守【星环公会】中立准则：先彻底平定铁甲岩熊再做定夺",
        "factionId": "faction_astral_ring",
        "reputationDelta": 75,
        "npcId": "npc_erin",
        "affinityDelta": 30,
        "copperDelta": 50,
        "outcomeText": "艾琳与米拉齐齐露出了会心的微笑：‘真正的边疆开拓者，从来只相信自己的刀剑与实绩。’"
      }
    ]
  },
  {
    "id": "ch5_froststar_echo",
    "actNumber": 5,
    "title": "第五幕 · 极北霜星的远古回响",
    "subtitle": "岩熊陨落之后，更北方的冰蓝脉冲",
    "summary": "击败铁甲岩熊令矿谷重归十四日丰饶后，黑市星铁阴谋与艾琳父亲失踪线索共同指向霜星裂隙。",
    "prose": "随着崩塌竖井中震天动地的最后一击，「铁甲岩熊」的四层重岩护甲崩作漫天赤尘，压抑多年的矿谷地脉终于温顺回流，迎来连续十四日的丰饶之季。然而庆功麦酒尚未温热，灰棘堡高塔便敲响了急促警钟——极北夜空骤然被一道刺破云层的冰蓝色星环极光撕裂！\n\n烛火下，艾琳抖着手摊开五年前失踪父亲凯尔文·星徽（K·V）遗留的半枚星盘，而莉亚娜推门送来截获自中部自由商邦的加密货单。两条线索瞬间咬合出骇人真相：中陆黑市半年来三倍扫购的北境星铁砂，正秘密运往极北禁域「霜星裂隙」边缘——有人妄图借地脉泄压重启星辉王朝的古代构装军团与霜星圣殿大阵，这正是凯尔文勘探队当年失踪的真正原因！而在霜星遗殿深处，守卫古龙阀门三百年的古代星钢领主「霜星守望者」已然苏醒。灰棘堡六方势力首次放下积怨为你点亮北门火炬，新的「霜星纪元」正待你挥剑启程。",
    "unlockCondition": {
      "minLevel": 5,
      "minDay": 1,
      "defeatedMonsterId": "mon_ironclad_bear",
      "visitedNodeId": null,
      "requiredCompletedChapterId": "ch4_faith_crossroads"
    },
    "choices": [
      {
        "id": "ch5_prepare_expedition",
        "label": "正式受命整备进阶兵装，筹备北征「霜星裂谷」",
        "factionId": "faction_astral_ring",
        "reputationDelta": 100,
        "npcId": "npc_mira",
        "affinityDelta": 35,
        "copperDelta": 150,
        "outcomeText": "全灰棘堡四大行会与两座圣堂共同为你点亮北门火炬！艾琳红着眼眶将半枚星盘交予你保管，150 铜终章远征赏金入账。"
      }
    ]
  }
]
```

### [78] `data/narrative/wild_events.json`

- **作用**：10 个荒野奇遇事件与分支结果。
- **规模**：398 行 / 13758 字节

```json
[
  {
    "id": "evt_abandoned_campfire",
    "title": "林道冷灶余烬",
    "regionId": "region_moss_trail",
    "description": "你在树荫间发现一处尚有余温的冒险者营火，旁边的木箱上落着半张灰棘堡行商徽记。",
    "choices": [
      {
        "id": "evt_campfire_search",
        "label": "仔细翻找木箱夹层补给",
        "outcomeText": "在木箱底部摸到几枚铜币与一捆干燥苔壳。",
        "copperDelta": 28,
        "hpDelta": 0,
        "etherDelta": 0,
        "factionId": null,
        "reputationDelta": 0,
        "npcId": null,
        "affinityDelta": 0,
        "grantMaterialId": "mat_tough_moss_shell",
        "grantMaterialQty": 2,
        "grantEquipmentChest": {
          "regionId": "region_moss_trail",
          "minRarity": "UNCOMMON",
          "maxRarity": "RARE"
        },
        "triggerCombatMonsterId": null
      },
      {
        "id": "evt_campfire_rest",
        "label": "拨旺余烬稍作吐纳调息",
        "outcomeText": "温暖炭火驱散了林间湿气，你的生命与星素得到温和回复。",
        "copperDelta": 0,
        "hpDelta": 24,
        "etherDelta": 8,
        "factionId": null,
        "reputationDelta": 0,
        "npcId": null,
        "affinityDelta": 0,
        "grantMaterialId": null,
        "grantMaterialQty": 0,
        "triggerCombatMonsterId": null
      }
    ]
  },
  {
    "id": "evt_starmoss_spring",
    "title": "微光星苔泉眼",
    "regionId": "region_moss_trail",
    "description": "溪畔石缝涌出泛着淡蓝星素的清泉，周围簇生着罕见的发光星苔。",
    "choices": [
      {
        "id": "evt_spring_harvest",
        "label": "谨慎采摘泉边成熟发光星苔",
        "outcomeText": "顺手采下两束品相极佳的发光星苔，并在泉水旁记下奥尔德叮嘱的节制采法。",
        "copperDelta": 0,
        "hpDelta": 0,
        "etherDelta": 4,
        "factionId": "faction_verdant_root",
        "reputationDelta": 15,
        "npcId": "npc_aldor",
        "affinityDelta": 6,
        "grantMaterialId": "mat_glowing_starmoss",
        "grantMaterialQty": 2,
        "triggerCombatMonsterId": null
      },
      {
        "id": "evt_spring_drink",
        "label": "汲饮星素泉水充盈魔力与精力",
        "outcomeText": "甘冽泉水令周身星素澎湃复苏。",
        "copperDelta": 0,
        "hpDelta": 30,
        "etherDelta": 15,
        "factionId": null,
        "reputationDelta": 0,
        "npcId": null,
        "affinityDelta": 0,
        "grantMaterialId": null,
        "grantMaterialQty": 0,
        "triggerCombatMonsterId": null
      }
    ]
  },
  {
    "id": "evt_wandering_peddler",
    "title": "迷途的北境行脚商",
    "regionId": "ANY",
    "description": "一名背着沉重货箱的行商正被险路难住，他认出你胸前的灰棘堡通行铜章后松了口气。",
    "choices": [
      {
        "id": "evt_peddler_escort",
        "label": "指明安全近道并分担一段行囊",
        "outcomeText": "行商感激不尽，塞给你 42 铜答谢费并表示会向莉亚娜掌柜美言几句。",
        "copperDelta": 42,
        "hpDelta": -6,
        "etherDelta": 0,
        "factionId": "faction_golden_scales",
        "reputationDelta": 18,
        "npcId": "npc_liana",
        "affinityDelta": 8,
        "grantMaterialId": null,
        "grantMaterialQty": 0,
        "triggerCombatMonsterId": null
      },
      {
        "id": "evt_peddler_trade",
        "label": "花 20 铜低价购入对方急于脱手的粗矿存货",
        "outcomeText": "你付清 20 铜，换回两块沉甸甸的赤铁粗矿。",
        "copperDelta": -20,
        "hpDelta": 0,
        "etherDelta": 0,
        "factionId": null,
        "reputationDelta": 0,
        "npcId": null,
        "affinityDelta": 0,
        "grantMaterialId": "mat_raw_red_iron",
        "grantMaterialQty": 2,
        "triggerCombatMonsterId": null
      }
    ]
  },
  {
    "id": "evt_injured_guild_scout",
    "title": "受伤的星环见习斥候",
    "regionId": "ANY",
    "description": "岩石后方传出微弱呼救，一名星环公会斥候小腿被野兽划伤，正紧握着巡查手札。",
    "choices": [
      {
        "id": "evt_scout_aid",
        "label": "包扎其伤势并护送至安稳岔路口",
        "outcomeText": "斥候千恩万谢地将 30 铜急救补贴和手札情报转交给你，星环公会声望提升。",
        "copperDelta": 30,
        "hpDelta": -8,
        "etherDelta": 0,
        "factionId": "faction_astral_ring",
        "reputationDelta": 22,
        "npcId": "npc_erin",
        "affinityDelta": 10,
        "grantMaterialId": null,
        "grantMaterialQty": 0,
        "triggerCombatMonsterId": null
      },
      {
        "id": "evt_scout_ambush",
        "label": "趁机接管斥候发现的巢穴方位，正面迎敌！",
        "outcomeText": "循着斥候所指山隙走去，迎面扑出一头徘徊在附近觅食的灰鬃豺狼！",
        "copperDelta": 15,
        "hpDelta": 0,
        "etherDelta": 0,
        "factionId": "faction_astral_ring",
        "reputationDelta": 10,
        "npcId": null,
        "affinityDelta": 0,
        "grantMaterialId": null,
        "grantMaterialQty": 0,
        "triggerCombatMonsterId": "mon_grey_jackal"
      }
    ]
  },
  {
    "id": "evt_ancient_iron_chest",
    "title": "矿壁暗槽中的古代铁箱",
    "regionId": "region_red_iron_gorge",
    "description": "在赤铁岩层裂隙之间卡着一只刻有铁砧古印的旧式工具箱，锈蚀锁扣仍可强行撬开。",
    "choices": [
      {
        "id": "evt_chest_pry",
        "label": "用随身兵刃小心撬开锈锁",
        "outcomeText": "箱内竟完好保存着一块精炼铁锭与几枚旧时代铜币。",
        "copperDelta": 36,
        "hpDelta": 0,
        "etherDelta": 0,
        "factionId": "faction_anvil_hearth",
        "reputationDelta": 16,
        "npcId": "npc_holger",
        "affinityDelta": 8,
        "grantMaterialId": "mat_refined_iron_ingot",
        "grantMaterialQty": 1,
        "grantEquipmentChest": {
          "regionId": "region_red_iron_gorge",
          "minRarity": "UNCOMMON",
          "maxRarity": "LEGENDARY"
        },
        "triggerCombatMonsterId": null
      },
      {
        "id": "evt_chest_force",
        "label": "用力震开整座石匣，顺带收取周边粗矿",
        "outcomeText": "惊动了一只在矿隙打洞的噬矿地鼠，但你也先手震出了纯净星铁砂！",
        "copperDelta": 0,
        "hpDelta": 0,
        "etherDelta": 0,
        "factionId": null,
        "reputationDelta": 0,
        "npcId": null,
        "affinityDelta": 0,
        "grantMaterialId": "mat_pure_star_iron_sand",
        "grantMaterialQty": 1,
        "triggerCombatMonsterId": "mon_ore_mole"
      }
    ]
  },
  {
    "id": "evt_smoldering_ley_vein",
    "title": "赤铁硫磺喷气晶孔",
    "regionId": "region_red_iron_gorge",
    "description": "脚下裂缝正喷涌温热星素蒸汽，空气里飘荡着微弱而易被吸收的矿脉魔力。",
    "choices": [
      {
        "id": "evt_vein_channel",
        "label": "引气入脉吸收外溢星素",
        "outcomeText": "炙热而磅礴的地脉星素瞬间注满经络，星素全额提振！",
        "copperDelta": 0,
        "hpDelta": -5,
        "etherDelta": 24,
        "factionId": null,
        "reputationDelta": 0,
        "npcId": null,
        "affinityDelta": 0,
        "grantMaterialId": null,
        "grantMaterialQty": 0,
        "triggerCombatMonsterId": null
      },
      {
        "id": "evt_vein_scrape",
        "label": "趁蒸汽间歇刮取凝结在岩口的粗盐与矿渣",
        "outcomeText": "收集到三份结晶矿谷粗盐，商行肯定会开出不错的价格。",
        "copperDelta": 0,
        "hpDelta": 0,
        "etherDelta": 0,
        "factionId": "faction_golden_scales",
        "reputationDelta": 12,
        "npcId": null,
        "affinityDelta": 0,
        "grantMaterialId": "mat_gorge_coarse_salt",
        "grantMaterialQty": 3,
        "triggerCombatMonsterId": null
      }
    ]
  },
  {
    "id": "evt_dawn_pilgrim_shrine",
    "title": "路畔晨星石龛",
    "regionId": "ANY",
    "description": "石道转角处矗立着一座积雪尚未覆没的晨星小龛，龛前长明银灯竟然仍在摇曳。",
    "choices": [
      {
        "id": "evt_shrine_pray",
        "label": "添置些许灯油并默诵晨星平安祷词",
        "outcomeText": "银灯跃起柔和星辉，伤痛悄然平复，赛琳娜记下了这份虔敬善举。",
        "copperDelta": -10,
        "hpDelta": 42,
        "etherDelta": 10,
        "factionId": "faction_astral_dawn",
        "reputationDelta": 25,
        "npcId": "npc_selina",
        "affinityDelta": 10,
        "grantMaterialId": null,
        "grantMaterialQty": 0,
        "triggerCombatMonsterId": null
      },
      {
        "id": "evt_shrine_salute",
        "label": "致敬后继续警惕周边巡视",
        "outcomeText": "在龛座下发现前人留下的 18 铜旅途互助零钱。",
        "copperDelta": 18,
        "hpDelta": 10,
        "etherDelta": 5,
        "factionId": "faction_astral_dawn",
        "reputationDelta": 10,
        "npcId": null,
        "affinityDelta": 0,
        "grantMaterialId": null,
        "grantMaterialQty": 0,
        "triggerCombatMonsterId": null
      }
    ]
  },
  {
    "id": "evt_verdant_totem",
    "title": "苍根古木纠缠结印",
    "regionId": "region_moss_trail",
    "description": "一株枯而不倒的银叶老槐树干上结满翠绿苔环，似是苍根古教留下的林间坐标。",
    "choices": [
      {
        "id": "evt_totem_tend",
        "label": "拂去树皮上的虫蚀并整理地脉结印",
        "outcomeText": "林风拂过，树冠飘落柔韧的苔壳材料，翡翠与苍根修会均记下你的善意。",
        "copperDelta": 0,
        "hpDelta": 12,
        "etherDelta": 8,
        "factionId": "faction_verdant_root",
        "reputationDelta": 24,
        "npcId": "npc_aldor",
        "affinityDelta": 10,
        "grantMaterialId": "mat_tough_moss_shell",
        "grantMaterialQty": 2,
        "triggerCombatMonsterId": null
      },
      {
        "id": "evt_totem_study",
        "label": "拓印树皮纹路呈交翡翠守望学者",
        "outcomeText": "拓片换得了翡翠守望修会的生态观测褒奖。",
        "copperDelta": 26,
        "hpDelta": 0,
        "etherDelta": 0,
        "factionId": "faction_emerald_vigil",
        "reputationDelta": 22,
        "npcId": "npc_mira",
        "affinityDelta": 6,
        "grantMaterialId": null,
        "grantMaterialQty": 0,
        "triggerCombatMonsterId": null
      }
    ]
  },
  {
    "id": "evt_frozen_caravan",
    "title": "雪掩的王朝古运柩车",
    "regionId": "region_froststar_rift",
    "description": "极北冰脊背风坡下露出一辆覆满万年冰壳的古代星铁补给车轮毂，车厢内或许仍有遗宝。",
    "choices": [
      {
        "id": "evt_caravan_extract",
        "label": "敲开冰壳提取残留的霜星碎晶",
        "outcomeText": "你成功拆出两枚成色极佳的霜星碎晶，并顺手收起 45 枚古币折现。",
        "copperDelta": 45,
        "hpDelta": -8,
        "etherDelta": 0,
        "factionId": "faction_golden_scales",
        "reputationDelta": 20,
        "npcId": "npc_liana",
        "affinityDelta": 8,
        "grantMaterialId": "mat_froststar_shard",
        "grantMaterialQty": 2,
        "grantEquipmentChest": {
          "regionId": "region_froststar_rift",
          "minRarity": "RARE",
          "maxRarity": "LEGENDARY"
        },
        "triggerCombatMonsterId": null
      },
      {
        "id": "evt_caravan_guard",
        "label": "警戒掀开车帘查看古械部件",
        "outcomeText": "冰下突然蹿出一头巡猎至此的霜刃苍狼，但它身旁的晶芯已归你囊中！",
        "copperDelta": 0,
        "hpDelta": 0,
        "etherDelta": 0,
        "factionId": null,
        "reputationDelta": 0,
        "npcId": null,
        "affinityDelta": 0,
        "grantMaterialId": "mat_glacier_core",
        "grantMaterialQty": 1,
        "triggerCombatMonsterId": "mon_rime_wolf"
      }
    ]
  },
  {
    "id": "evt_astral_ice_echo",
    "title": "冰晶碑林的星环共鸣脉冲",
    "regionId": "region_froststar_rift",
    "description": "半截折断的古代冰蓝星碑正在轻微蜂鸣，仿佛回应着你体内的星素节奏。",
    "choices": [
      {
        "id": "evt_ice_echo_attune",
        "label": "伸手触碰碑面引导星素共鸣",
        "outcomeText": "冰蓝星辉涌入全身，生命与星素大幅恢复，你隐约瞥见三百年前星环运转的旧影。",
        "copperDelta": 0,
        "hpDelta": 48,
        "etherDelta": 25,
        "factionId": "faction_astral_ring",
        "reputationDelta": 25,
        "npcId": "npc_erin",
        "affinityDelta": 10,
        "grantMaterialId": null,
        "grantMaterialQty": 0,
        "triggerCombatMonsterId": null
      },
      {
        "id": "evt_ice_echo_collect",
        "label": "收集碑脚震落的霜鳞丝与古币",
        "outcomeText": "收获两束霜鳞丝与 55 铜研究赏金。",
        "copperDelta": 55,
        "hpDelta": 0,
        "etherDelta": 0,
        "factionId": "faction_emerald_vigil",
        "reputationDelta": 25,
        "npcId": null,
        "affinityDelta": 0,
        "grantMaterialId": "mat_frost_silk",
        "grantMaterialQty": 2,
        "triggerCombatMonsterId": null
      }
    ]
  }
]
```

### [79] `data/narrative/world_codex.json`

- **作用**：6 卷世界典籍百科文本。
- **规模**：113 行 / 10817 字节

```json
[
  {
    "id": "codex_origin",
    "volume": "卷一 · 创世起源",
    "title": "双环折枝与七头活体地脉阀",
    "subtitle": "卡莱恩大陆的诞生与太古法则",
    "epigraph": "「高天悬银环，以冷光裁断混沌之边界；深渊奔苍根，以滚血唤醒沉默之岩脉。」——《双环折枝颂》",
    "sections": [
      {
        "heading": "两股原初法则的咬合",
        "body": "在人类尚未掌握冶铁与历法的太古洪荒，卡莱恩只是一团在虚空潮汐中翻涌的炽热星尘与玄武岩浆。塑造这片大陆的并非仁慈的人形神明，而是两股彼此制衡的原初法则：高悬天穹的「秩序星环（阿斯特拉尔）」司掌边界、刻度、结晶与律令，令岩浆冷却为陆壳、令风暴收束为四季；奔涌于地幔裂隙的「苍根地脉（盖亚尔）」司掌增殖、演化、记忆与狂野，赋予万物破石而出的生命力与异化本能。"
      },
      {
        "heading": "七龙定脉：天地自造的活体阀门",
        "body": "纯粹的秩序会让世界石化成寂静冰晶，纯粹的地脉则会令山川血肉陷入无止境的畸变狂潮。在两者碰撞引发千年「太古震荡」之际，七头太古原龙自裂隙交点诞生。古龙绝非贪恋财宝的野兽，而是分别蛰伏于大陆七大核心枢纽的「活体地脉阀」——它们千万年如一日的缓慢吐纳调节着地壳阀压，令多余地脉化作温和星素与矿脉散入表土，卡莱恩的众生才得以在巨兽漫长的沉眠间隙繁衍生息。"
      }
    ]
  },
  {
    "id": "codex_eras",
    "volume": "卷二 · 四纪元全史",
    "title": "从白银星辉到星落之夜与霜星再临",
    "subtitle": "跨越两千三百年的大陆兴衰编年",
    "epigraph": "「凡人借炉火窃星之余光，莫忘炉下乃巨兽之脊；若折其枝而竭其渊，苍穹必碎，白银必坠。」",
    "sections": [
      {
        "heading": "第一纪 · 古龙契约纪 & 第二纪 · 星辉王朝",
        "body": "星落前两千年，北境先民最早学会聆听地脉潮汐，立下苍根古教「不绝幼雏、不掘龙脊、以疏代堵」三誓；矮人矿工则在赤铁矿谷与人类缔结熔炉盟约。星落前三百二十年，贤王卡莱恩一世统一十三省创立「星辉王朝」，学者破译星环共振数学，建起贯通大陆的浮空灯塔网、赤铁矿谷千尺古代锻炉深井以及直通极北古龙阀口的「霜星圣殿」。然而末代三君因傲慢与奢靡将抽脉塔开至极限，无视古龙惊眠血书，甚至焚毁阻拦掘进的北境圣林。"
      },
      {
        "heading": "第三纪 · 星落之夜（纪元 0 年）与灰棘建城",
        "body": "纪元 0 年仲冬朔月子夜，极北霜星圣殿率先射出刺破苍穹的冰蓝光柱，引发高空主星环不可逆的连锁崩解。三刻钟内炽白陨雨倾泻大陆——最大一枚主轴残骸击穿旧王都「辉星城」，将大陆腹地炸沉为烟波浩渺的「陨星内海」；赤铁矿谷深井接连塌陷，高浓星素倒灌引发大规模生物异化。王朝一夜解体，大陆分裂为南方领主联邦、中部自由商邦与北境荒野；直至纪元 102 年，冒险者、失乡矮人与行商才在双谷交汇的玄武台地筑起爬满灰棘藤的石堡「灰棘堡」。"
      },
      {
        "heading": "第四纪 · 灰棘开拓纪（纪元 141 — 312 年）",
        "body": "纪元 180 年黑冬兽潮哗变后，四大行会立下铭刻石碑的「救人不扣甲」血律；纪元 302 年爆发惨烈的「灰杉村净火事件」，令两大宗教在北境彻底决裂；纪元 307 年，艾琳之父凯尔文·星徽北上调查霜星裂隙异常读数后离奇失踪。时至纪元 312 年今日，星苔早熟、岩熊撞井、极北三百年未见的冰蓝脉冲再度亮起，整片北境已站在历史悬崖边缘。"
      }
    ]
  },
  {
    "id": "codex_geography",
    "volume": "卷三 · 大陆地理志",
    "title": "三大地缘板块与北境绝域考",
    "subtitle": "南方玄武、中陆内海与北境三荒野的命脉锁链",
    "epigraph": "「灰棘不枯，石堡不倒；城墙之内尚有法度，城墙之外唯见生态与刀锋。」",
    "sections": [
      {
        "heading": "南方领主联邦与中部自由商邦",
        "body": "南方领主联邦由十七大旧勋爵家族与晨星圣堂总廷共治，农产丰饶却在过去两百年耗尽浅层导魔矿脉，急需北境高纯赤铁锭维系骑士团甲胄与圣仪阵列。中部自由商邦环绕「陨星内海」崛起，由金色天平商联轮值执政，掌握大陆八成航道与票号；但近半年中陆黑市突然出现来历不明的巨额买盘，以三倍市价疯狂囤积北境纯净星铁砂与古代构装晶核。"
      },
      {
        "heading": "灰棘堡与北境三大荒野（青苔林道 / 赤铁矿谷 / 霜星裂隙）",
        "body": "东出灰棘堡是星素温和渗出的「青苔林道」（伐木营地、碎石浅滩、枯树洞穴），盛产发光星苔却潜伏着饥饿豺狼与狂暴精英「棘角古鹿」；北出城门则是热浪滚滚的「赤铁矿谷」（旧矿道口、硫磺蒸汽裂隙、崩塌竖井），掩埋着星辉王朝古代锻炉残片，由四层重岩护甲的领主「铁甲岩熊」盘踞；越过竖井极北便是终年暴雪封锁的「霜星裂隙」（冻风矿脊、星冰古川、霜星遗殿），那里冰封着古代星环圣殿残骸与已经苏醒的古代星钢构装领主「霜星守望者」。"
      }
    ]
  },
  {
    "id": "codex_conflicts",
    "volume": "卷四 · 势力碰撞全录",
    "title": "撕裂北境的六大势力与五大导火索",
    "subtitle": "信仰、自治权、炉火专利与黑市阴谋的正面交锋",
    "epigraph": "「南方大人物坐在暖炉旁草拟封印令，却从未问过灰棘堡三千张嘴明天靠什么吃饱。」",
    "sections": [
      {
        "heading": "碰撞 I & II：圣堂大封印令 vs 苍根古教与边城自治权",
        "body": "晨星圣堂强硬派视地脉为「原罪余火」，联手南方领主密令启动净光封印阵锁死北境矿脉与林道，哪怕将灰棘堡以外全部划为死寂禁区也在所不惜；苍根古教则警告，粗暴封堵地脉犹如窒息巨兽咽喉，必然逼醒极北霜星海沟下的太古原龙。灰棘堡本土四大行会（星环公会、铁砧行会、金色天平长流派、翡翠守望）亦绝不愿沦为南方教廷一纸诏书的牺牲品。"
      },
      {
        "heading": "碰撞 III & IV：锻炉专利之争与中陆星铁走私暗线",
        "body": "金色天平中陆元老院的「铸金派」企图买断赤铁矿谷开采权、垄断高价铁器；半矮人宗师霍尔格宁可与南部保守长老会决裂，也誓死要把古代锻炉残片的双槽导魔技术做成平价神兵交付开拓者。与此同时，灰棘分号掌柜莉亚娜从加密账簿截获了流向霜星边缘的星铁砂走私黑线——艾琳几乎可以确定，五年前父亲凯尔文勘探队的失踪并非暴雪意外，而是撞破了有人企图重启古代构装军团的惊天密谋。"
      },
      {
        "heading": "碰撞 V：悬赏清剿与生态边界的永恒拷问",
        "body": "当豺狼与岩蜥截断商路时，星环公会必须以鲜血与悬赏重开生路；但苍根激进派「荆棘行者」仇视一切南方矿车，翡翠守望保守学者也反对过度清剿。唯有真正读懂《每日生态简报》、克制底层滥杀、精准拔除失衡霸主与领主的开拓者，才能在这场六方角力中握住改写北境命运的筹码。"
      }
    ]
  },
  {
    "id": "codex_religions",
    "volume": "卷五 · 神学与旧案",
    "title": "晨星圣堂、苍根古教与灰杉村净火惨案",
    "subtitle": "十年前那场改变米拉、赛琳娜与奥尔德命运的大火",
    "epigraph": "「若秩序需要踩着无辜者的灰烬才能站稳，那它比兽潮更肮脏。」——米拉折剑誓言",
    "sections": [
      {
        "heading": "两套信仰与各自的内部分裂",
        "body": "晨星圣堂高举八芒银星，内部却分裂为「宁可错烧、绝不留患」的总廷净火派，以及如赛琳娜·星烛般试图在秩序与边民生计间寻找缓冲的星烛慈悲派（白银声望享整休与救援费 -20%）。苍根古教以骨笛与三叶星苔为徽，内部亦分为主张与理性冒险者合作的奥尔德苔语派（白银声望享荒野采集 +15%），以及因仇恨而暗中破坏矿道的激进荆棘行者。"
      },
      {
        "heading": "纪元 302 年 · 灰杉村净火事件真相",
        "body": "十年前深秋，青苔林道南麓的灰杉村因暴雨导致溪水星素短暂超标，村民手臂出现只需静养半月即可自愈的淡紫苔斑。然而净火审判官马尔科斯未经核查便下令连夜焚村清剿。当时年仅二十一岁的圣堂唱诗骑士米拉冲入火场救出孩童，并在审判官马前亲手砸断骑士长剑脱袍离教；同袍挚友赛琳娜拼死保她免上火刑架，从此背负十年愧疚留守教廷力图改革；奥尔德天亮后亲手安葬死难村民，连同如今酒馆的草药修女伊拉拉，皆是那场大火刻在北境灵魂上的永恒疤痕。"
      }
    ]
  },
  {
    "id": "codex_laws",
    "volume": "卷六 · 边疆生存法则",
    "title": "星素力学、四层生态与救人不扣甲铁律",
    "subtitle": "每一位灰棘堡开拓者必须铭记的实操生存圣经",
    "epigraph": "「看不懂魔物起手意图的剑士，活不过赤铁矿谷的第一个夜晚。」",
    "sections": [
      {
        "heading": "四层生态与动态行市的血脉联动",
        "body": "青苔林道、赤铁矿谷与霜星裂隙绝非静止靶场。底层猎物密度一旦过低，中层掠食者便会饥饿外溢导致主干商路陷入「警戒」乃至「封锁」，直接引发金色天平对应产区材料断货飙价；而成功讨伐区域领主可令地脉温顺泄压，换来整片区域连续 14 日的「丰饶期」（采集产出 +25%）。"
      },
      {
        "heading": "破甲战术、同伴契约与不扣甲血律",
        "body": "面对身披多层重岩护甲的异化领主，善用 [破甲]、[咏唱]、[附魔]、[反击]、[构装] 与 [领域] 打出破防易伤（承伤 +35% 并打断蓄力）是制胜关键；深入极北遭遇 1v2 围攻时，可在酒馆雇佣铁盾加里克、草药修女伊拉拉或霜风斥候凯尔随行助战。若不幸在野外力竭昏迷，星环公会救援队必循信号烟救回，仅收 10% 随身铜币担架费，绝不扣留任何兵甲与材料。"
      }
    ]
  }
]
```

### [80] `data/templates/fallback_templates.json`

- **作用**：11 类本地叙事模板与变量插值文案池。
- **规模**：83 行 / 10198 字节

```json
{
  "tavern_gossip": [
    "米拉擦着琥珀麦酒杯低声道：「听说{regionName}最近不太平，商队伙计说清晨都能听见野兽嚎声。」",
    "酒馆角落的矿工敲着木桌抱怨：「{hotMaterialName}今天在商行卖到 {hotMaterialPrice} 铜了，城外商路再不疏通，铁匠铺都快断炊。」",
    "米拉把一碗热炖肉推到你面前：「灰棘堡外头的规矩永远只有一条——看清魔物起手架势再出招，逞强的人可都靠救援队抬回来。」",
    "邻桌的游侠正擦拭弓弦：「碎石浅滩的发光星苔隔天就会重新冒芽，但没带够止血草膏最好别往枯树洞穴深处钻。」",
    "酒馆老板娘米拉朝北门方向扬了扬下巴：「赤铁矿谷的崩塌竖井里那头铁甲岩熊又翻身了，昨天连霍尔格的铁砧都跟着震了一下。」"
  ],
  "tavern_gossip_bountiful": [
    "米拉端出满杯琥珀麦酒笑道：「自从{playerName}在崩塌竖井掀翻了铁甲岩熊，赤铁矿谷的矿脉像活过来一样，这 {bountifulDaysLeft} 日丰饶期里大伙儿采矿都能多装一兜！」",
    "酒馆角落的矿工眉飞色舞地碰杯：「铁甲岩熊一倒，霍尔格的铁砧再也没被震得跳脚啦！赤铁矿谷眼下正值丰饶期，赤铁粗矿和星铁砂成色比往常亮堂得多。」",
    "米拉擦着铜酒壶感慨道：「赤铁矿谷进入丰饶期后，北门外的地脉温顺了不少，每天收工回堡的采矿队筐里都沉甸甸的。」",
    "邻桌的采集队老手压低嗓门分享经验：「趁赤铁矿谷丰饶期还剩 {bountifulDaysLeft} 天，赶紧多跑几趟硫磺蒸汽裂隙和崩塌竖井——地脉回流时野外采集产出可是实打实涨了二成五！」",
    "吟游诗人拨响鲁特琴低唱：「四层岩甲碎作红尘，{playerName}一战平定崩塌竖井——灰棘堡炉火长明，赤铁矿谷迎来十四日丰饶之季！」"
  ],
  "quest_accept": [
    "艾琳在委托单上轻轻盖下星环火漆：「「{questName}」托付给您啦，{playerName}！请一定平安带回凭证哦。」",
    "艾琳微笑着把木牌递到你手中：「接下「{questName}」前记得检查止血草膏和星苔微光瓶呀，荒野里可不能大意。」",
    "公会接待小姐艾琳仔细登记下你的名字：「「{questName}」已立档。若途中道路突遭封锁，请先回堡查看生态简报。」",
    "委托牌从公告栏取下，背面还留着上一次巡查队划出的地脉标记——「{questName}」正式启程。",
    "艾琳双手合十为你加油：「干完「{questName}」这单，灰棘堡上下都会记住您的名字呢！」"
  ],
  "quest_complete": [
    "艾琳验过战利品后眉眼弯弯：「干净利落！「{questName}」结算完毕，{rewardCopper} 铜币与 {rewardReputation} 点声望已记入名册啦！」",
    "火漆印章落下，铜币在柜台堆出清脆声响：「「{questName}」圆满交付，{playerName}，公会账上已为您记功。」",
    "委托人仔细清点完交付物，长舒一口气：「有你这样的冒险者在灰棘堡，{regionName}的商路总算能喘口气了。」",
    "「{questName}」的回执被钉上完成栏，{rewardCopper} 铜币沉甸甸地落入你的钱袋。",
    "艾琳在生态卷宗上划去一条红线笑道：「辛苦啦！拿上您的 {rewardCopper} 铜币，去酒馆找米拉喝一杯热麦酒放松一下吧。」"
  ],
  "blacksmith_craft": [
    "火星在铁砧上炸开，霍尔格将刚淬火的「{itemName}」递到你手中：「好料配好火候，拿去砍碎那些硬壳畜生吧！」",
    "风箱呼啸声渐歇，赤红的炉火冷却出冷冽锋芒——「{itemName}」打造完成（手工费 {craftFee} 铜）。",
    "霍尔格用粗糙拇指摩挲过成品纹路，满意地哼了一声：「这件「{itemName}」够结实，别拿去商行贱卖糟蹋了手艺。」",
    "淬水池腾起白雾，伴随清脆的金属鸣响，「{itemName}」稳稳收进你的行囊。",
    "「{itemName}」出炉！霍尔格擦了把汗笑道：「下次再带点纯净星铁砂来，我还能给你打得更讲究。」"
  ],
  "combat_victory": [
    "激战落幕，「{monsterName}」轰然倒地。你收起武器，清点战利品：获得 {expGained} 经验、{copperGained} 铜币与 {lootSummary}。",
    "随着最后一击命中要害，「{monsterName}」不再动弹。荒野重归短暂寂静，你带走了 {lootSummary}。",
    "你在「{monsterName}」的攻势缝隙中抓住胜机！战后收获 {copperGained} 铜币、{expGained} 经验以及 {lootSummary}。",
    "「{monsterName}」已被讨伐。星素尘埃缓缓散去，你熟练地剥取下 {lootSummary} 装入行囊。",
    "漂亮的回合压制！「{monsterName}」败阵，本战共计入账 {expGained} 经验、{copperGained} 铜币与 {lootSummary}。"
  ],
  "combat_defeat_rescue": [
    "视线彻底暗下前，你听见了星环公会救援队的号角。醒来时你已回到灰棘堡医务室，按例支付了 {copperLost} 铜币救援费，装备与行囊材料完好无损。",
    "救援队沿着应急烟柱将力竭的你拖回灰棘堡。艾琳心疼地帮你核对账单，按例收下 {copperLost} 铜币绷带与出勤费：「人没事就好，装备和材料都在床边呢。」",
    "在荒野倒下的代价不算惨重——星环公会救援队把你平安送回城门，仅扣除 10% 持有铜币（{copperLost} 铜），随身装备与素材分毫未失。",
    "麦酒与草药的气味把你唤回清醒。你已被拖回灰棘堡休整，账单写着：救援费 {copperLost} 铜币，个人装备与战利品全数归还。",
    "星环公会的木板担架晃晃悠悠进了灰棘堡。扣除 {copperLost} 铜币救援费后，你可以先在酒馆养足精神再战。"
  ],
  "ecology_briefing": [
    "【第 {day} 日生态简报】{regionName}底层族群密度 {preyDensity}、掠食者密度 {predatorDensity}，当前商路状态：{roadStatusLabel}。",
    "【第 {day} 日预警】{regionName}底层猎物偏低，中层掠食者正逼近商路边缘，请出城冒险者提高戒备！",
    "【第 {day} 日商路急报】受{regionName}生态异动影响，关联道路已变为「{roadStatusLabel}」，灰棘商行相关特产行情看涨。",
    "【第 {day} 日丰饶通报】{regionName}领主压制解除，全区进入丰饶期，野外采集与稀有伴生概率显著提升。",
    "【第 {day} 日巡查记录】{regionName}地脉读数平稳，暂未观测到大规模魔物外溢迹象。"
  ],
  "npc_greeting": [
    "「早安，{playerName}。清晨灰棘堡外风向有变，出城前记得先看一眼生态简报与委托木牌。」",
    "「炉火正旺，{playerName}！带够赤铁粗矿和铜币了吗？」",
    "「欢迎光临金色天平灰棘商行。今天的报价全挂在行市看板上，童叟无欺。」",
    "「坐吧，{playerName}。外头荒野冷得很，先喝口热麦酒再聊聊今天的行情。」",
    "「星环公会欢迎你，{playerName}。今天的清剿委托已经贴在木牌上了。」",
    "「午安，{playerName}。午后巡查队刚带回城外消息，清剿委托与生态简报都已更新在木牌上。」",
    "「傍晚好，{playerName}。暮色渐沉，灰棘堡外荒野魔物趋于活跃，入夜前记得核对生态简报。」",
    "「夜深了，{playerName}。深夜归城辛苦了，星环公会的值夜烛火仍为你留着——先回酒馆休整，明早再出发吧。」"
  ],
  "boss_victory": [
    "{regionName}深处回荡着沉闷的崩裂声——区域领主「{monsterName}」的护甲尽数碎裂，庞大的身躯轰然倒地！{playerName}清点战利品：{lootSummary}（+{expGained} EXP，+{copperGained} 铜币）。地脉重压随之散去，{regionName}迎来长达 {bountifulDays} 日的丰饶期！",
    "尘埃落定，盘踞{regionName}深处的「{monsterName}」终于伏诛！你从战利遗骸间收起 {lootSummary}（+{expGained} EXP，+{copperGained} 铜币），整个{regionName}的星素脉络开始温和回流，进入 {bountifulDays} 日丰饶期。",
    "震耳欲聋的咆哮戛然而止！「{monsterName}」在{playerName}的攻势下彻底倒下。本战收获 {lootSummary}、{expGained} 经验与 {copperGained} 铜币；{regionName}领主压制解除，将迎来连续 {bountifulDays} 日丰饶采集季！",
    "险峻巢穴间的喧嚣重归宁静。「{monsterName}」已被讨伐，{playerName}带走 {lootSummary}（+{expGained} EXP，+{copperGained} 铜币），{regionName}正式步入持续 {bountifulDays} 日的丰饶期。",
    "这必将是灰棘堡「断剑与麦酒」酒馆今夜最响亮的谈资——{playerName}在{regionName}正面击溃区域领主「{monsterName}」，缴获 {lootSummary}！沿途商路重压一扫而空，{regionName}开启 {bountifulDays} 日丰饶期！"
  ],
  "class_promotion": [
    "艾琳将「{requiredMaterialName}」嵌入星环授勋台，古老铭文骤然点亮：「以星环公会与灰棘堡之名，授予{playerName}「{newClassName}」纹章！愿您的锋芒与信念守住北境每一条商路。」",
    "考核印鉴落定，霍尔格与艾琳共同见证了这一刻——{playerName}自「{previousClassName}」正式晋升为「{newClassName}」！星素共鸣贯通周身，解锁特性「{passiveName}」与专属技「{signatureSkillName}」。",
    "火漆封缄了见习名册，崭新的二转纹章在烛火下泛着冷冽微光。{playerName}通过全部考核晋升「{newClassName}」，属性全面跃迁，并领悟「{passiveName}」与「{signatureSkillName}」！",
    "星环公会大厅响起悠长的号角声。献上「{requiredMaterialName}」并核验讨伐实绩后，{playerName}正式成为「{newClassName}」，特性「{passiveName}」与绝技「{signatureSkillName}」已在掌中共鸣！",
    "从边境新人到独当一面的北境强者——{playerName}完成了从「{previousClassName}」到「{newClassName}」的蜕变！公会名册记下你的晋升之日（第 {day} 日），新战技「{signatureSkillName}」已蓄势待发。"
  ]
}
```
