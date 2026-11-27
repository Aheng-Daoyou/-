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
