# 《卡莱恩编年史》会话交接文档（HANDOFF）

> 更新时间：2026-11-28 14:04（UTC+8）  
> 工作区：`d:\西幻冒险`  
> 技术栈：Vite 6 + React 19 + TypeScript (`strict: true`) + Vitest + Zod + Dexie + Zustand  
> 架构铁律：严格遵守 [AGENTS.md](file:///d:/西幻冒险/AGENTS.md) 单向分层（`data/` → `src/engine/` → `src/state/` → `src/ui/`），每次改动 `data/` 后必须依次执行 `npm run build-index`、`npm run validate-data`、`npx vitest run`。

---

## 1. 制作人拍板的视觉与设计红线（严禁违背）

1. **绝不压暗原画**：保留原版明亮阳光场景原画（`town.webp`、`moss_*.webp` 等），**严禁加暖棕滤镜或暗化整体色调**。
2. **全站零方框融入式 UI**：主城、野外、设施室内、转职殿、角色与行囊均采用**无厚重矩形色块/黑盒/圆圈底色**的通透排版（纯衬线排版 + 细金分割线 + 柔和悬停下划线与微光），严禁重新堆回“方框套方框”或大红按钮墙。
3. **适配窄分屏与矮视口**：制作人常在 IDE 分屏（约 `960×760` / `1280×700`）与常规 `1440×820` 下预览，所有全屏界面与右侧操作区必须保证零裁切、零重叠、底栏完整露出。
4. **二转机制与命名原则**：
   - 严禁给不同职业塞“同质化回蓝被动”，每个二转分支的 2 项被动必须 100% 契合自身核心流派。
   - 职业命名必须**简洁直观、经典西幻 RPG 尊称感**，避免中二堆砌词。
5. **本地生图画风铁律（重要）**：
   - 项目所有高精原画立绘与技能图标均由**本机 ComfyUI MOSS-Image** 生成，画风为古典柔和半厚涂（无粗黑漫画勾线）。
   - 启动命令：`cmd.exe /c "D:\ComfyUI\启动MOSS.cmd" --no-browser`（默认端口 `http://127.0.0.1:8189`，模型 `moss_image_sft_int8_convrot.safetensors` + `qwen3.5_9b_w4a8_gptq.safetensors` + `flux2-vae.safetensors`）。
   - **用完务必关闭 ComfyUI 后台进程以释放显存**。
   - `foxbeeai.com` 云端 Key 当前余额不足（HTTP 403），勿默认调用；内置生图工具画风不一致，勿用于角色立绘。
   - 透明抠图必须使用已修复的 [scripts/cutout-webp.mjs](file:///d:/西幻冒险/scripts/cutout-webp.mjs)（严格纯白判定 `minChannel >= 244 && chroma <= 9`，**严禁恢复宽泛 `lum >= 216`**，否则会啃穿浅金发/银发/脸部与发光武器）；若有弓弦、法杖星环、头后光环等封闭白底，需用严格纯白内区泛洪单独清除并在深黑底图上复核。
6. **Shell 注意**：Windows PowerShell 5.1 **不支持 `&&`**，链式命令一律使用 `; if ($?) { ... }`。

---

## 2. 本轮已完成的核心改造与现状

### A. 全站零方框 UI 与城镇/野外视觉重构
- 恢复全部明亮阳光场景原画；[index.html](file:///d:/西幻冒险/index.html) 引入 `Noto Serif SC` + `Cinzel`。
- 新增无框行动组件 [HeraldicRibbon.tsx](file:///d:/西幻冒险/src/ui/components/HeraldicRibbon.tsx)（`FramelessActionItem`），[GameWorkspace.tsx](file:///d:/西幻冒险/src/ui/screens/GameWorkspace.tsx)、[TownModule.tsx](file:///d:/西幻冒险/src/ui/workspace/TownModule.tsx)、[WildernessModule.tsx](file:///d:/西幻冒险/src/ui/workspace/WildernessModule.tsx) 全部去黑盒与圆底；系统项（双槽存档、系统选项、返回卷首、战术试炼场、制作人调试）收拢至右上角齿轮菜单。
- 星环冒险者公会（`TownModule.tsx`）重构为无框单列悬赏名册，彻底移除旧版 6 个红块按钮墙，并将二转迁出至独立殿堂。
- 全部增量样式沉淀于 [kalain-vnext.css](file:///d:/西幻冒险/src/ui/styles/kalain-vnext.css)（已于 [App.tsx](file:///d:/西幻冒险/src/App.tsx) 引入）。

### B. 交互式顺序回合制战斗与打击反馈
- [CombatModule.tsx](file:///d:/西幻冒险/src/ui/workspace/CombatModule.tsx) + [soundEngine.ts](file:///d:/西幻冒险/src/ui/audio/soundEngine.ts)：
  - 主角手绘透明立绘站上战场左侧与右侧魔物面对面对峙，按速度先后顺序演进 `IDLE → PLAYER_TURN → ENEMY_TURN / COUNTER_BEAT`，顶部展示回合阶段横幅。
  - 新增冲锋突进、受击白闪击退、破防金闪与震屏、受击绯红边缘闪、延迟追赶白金血条拖尾、动态见招拆招推荐角标（破甲打断/架势反击/克制钻地），以及 Web Audio 程序化战斗音效。

### C. 三系双分支六大二转体系（数据 + 引擎 + 美术 + 界面全闭环）
修改 [classes.json](file:///d:/西幻冒险/data/entities/classes.json)、[skills.json](file:///d:/西幻冒险/data/entities/skills.json)、[recipes.json](file:///d:/西幻冒险/data/economy/recipes.json)、[schemas.ts](file:///d:/西幻冒险/scripts/schemas.ts)、[types.ts](file:///d:/西幻冒险/src/engine/types.ts)、[data.ts](file:///d:/西幻冒险/src/engine/data.ts)、[engine.ts](file:///d:/西幻冒险/src/engine/combat/engine.ts)：

| 谱系 | 分支 Ⅰ（ID） | 分支 Ⅱ（ID） |
| --- | --- | --- |
| **剑士系（男）** | **重装破阵骑士** (`class_vanguard_knight`)<br>铁壁护盾、反击破甲叠盾、持盾增伤+20%/减伤15%<br>专属技：「圣盾壁垒」「铁壁突进」 | **猩红剑圣** (`class_crimson_blademaster`)<br>高攻高速、物理吸血18%、常驻暴击+15%、残血增伤+30%<br>专属技：「绯红乱舞」「断罪居合」 |
| **游侠系（女）** | **狙翎** (`class_star_stalker`)<br>极速穿甲20%、首击暴击+25%、破防暴击+25%增伤+20%<br>专属技：「猎影穿甲」「星陨齐射」 | **风行者** (`class_verdant_warden`)<br>剧毒每回合+12伤且降敌攻15%、领域伤+60%且每回合凝聚12盾<br>专属技：「蚀骨毒雨」「古森绞杀阵」 |
| **星素系（女）** | **魔导工匠** (`class_leyline_artificer`)<br>炮台齐射破甲+1增伤+25%、炮台持续+1回合且每回合凝聚16盾<br>专属技：「星枢魔导炮台」「过载星爆」 | **大魔导师** (`class_astral_archmage`)<br>咏唱免疫打断且展22盾、耗蓝法术增伤+28%且额外破1甲<br>专属技：「星穹坠落」「星辉裂解」 |

- **独立「星阶转职殿」**（[ClassAscensionModal.tsx](file:///d:/西幻冒险/src/ui/workspace/ClassAscensionModal.tsx)，快捷键 `P`）：顶栏三系谱系切换、右侧双分支对照切换、左侧单幅全高立绘（支持一键对比一阶原貌）、右侧「晋升质变 / 试炼考核」双页签，零冗余旧技能墙。
- **本地 MOSS-Image 配套资产**：
  - 6 张二转立绘全部画风与性别统一、头部/面部/武器完整无缺、封闭白底已清透：
    - `class_vanguard_knight.webp`、`class_crimson_blademaster.webp`
    - `class_star_stalker.webp`、`class_verdant_warden.webp`
    - `class_leyline_artificer.webp`、`class_astral_archmage.webp`
  - 新增 9 枚无边框专属技能图标：`skill_aegis_bulwark`、`skill_shadow_mark`、`skill_overload_nova`、`skill_crimson_flurry`、`skill_judgment_iaido`、`skill_venom_barrage`、`skill_ancient_bramble`、`skill_astral_meteor`、`skill_ether_shatter`。

### D. 全屏无框「角色状态与行囊」（开拓者手札）
- 新增 [CharacterBagModal.tsx](file:///d:/西幻冒险/src/ui/workspace/CharacterBagModal.tsx) 并接入 [GameWorkspace.tsx](file:///d:/西幻冒险/src/ui/screens/GameWorkspace.tsx) 与 [DockModulesOverlay.tsx](file:///d:/西幻冒险/src/ui/workspace/DockModulesOverlay.tsx)：
  - **入口**：点击左下角主角头像圆章 / 顶栏「角色」(`H`) 直达「角色状态」；顶栏「行囊」(`B`/`I`) 直达「兵甲与行囊」。
  - **左侧常驻**：主角全高立绘 + 生命/星素/经验条 + 穿戴兵甲 3 槽（点击直达详情或一键卸下）。
  - **右侧三页签**：
    1. `✦ 角色状态`：六维战力明细（总值 + 基础/装备拆解）、觉醒特性、已激活装备词缀、北境声望与开拓履历。
    2. `◇ 兵甲与行囊`：顶部随身补给快捷带 + 分类物品格 + 右侧详尽档案（装备同槽位属性 `▲/▼` 实时对比与换装；材料今日行市收购价、产出魔物/采集点、锻造/委托/二转/催化用途反向索引）。
    3. `⚔ 战技谱系`：全部已掌握战技（图标、快捷键、标签、消耗、倍率/削甲/穿防、附魔试剂库存）。

### E. V22 美术统一改造（本次全部落地，证据见 `docs/art_audit/`）
- **场景 OKLab 色域校准**（`npm run calibrate-scenes`）：16 张场景逐图网格搜索软拐点，`p90` 饱和度 `0.937~0.996 → 0.65~0.71`，
  `town` 通道截断率 `24.7% → 3.3%`，`meanLum` 全部不降反升（`town 0.541 → 0.556`）；
  8 张超重场景 `14.31 MB → 5.06 MB（−9.24 MB）`，16 张合计 `17.85 → 8.31 MB`。
- **图标去黑方底 + VFX 双色流光**（`npm run upgrade-icons-vfx`）：12 枚黑方底装备/材料图标重建 alpha（实测透明化 39.5%~77.8%），
  15 套战斗序列帧注入「白金核心 + 流派外焰」（`meanSat 0.000~0.33 → 0.46~0.79`）。
- **战场立绘朝向**：新增 `.actorSpriteFacingLeft` + 把主角关键帧改为 `translate/scale/rotate` 独立属性，
  仅镜像 `class_verdant_warden`（风行者）；实测 `class_crimson_blademaster`、`class_vanguard_knight` 本身朝右，镜像会适得其反，已剔除。
- **图鉴生态微缩舞台**：移除 `battles/mon_*.webp`（11 张 / 4.23 MB），新建 `DockCodexStage.module.css`，
  改为 `plates/mon_*.webp` + 区域柔焦战斗背景 + 贴地阴影，未遭遇态重度虚化 + `?` 印章。
- **23 项 MOSS 收口补绘**（`npm run gen-v22-art`）：4 设施 + 4 职业 + 4 魔物（出图后镜像对齐朝左）+ 11 枚补齐装备图标，
  原始成图留档 `output/v22_moss/raw/`，可断点续跑；严格纯白免抠支持「封闭白底平涂区」清除（长弓箭面/法杖星环）。
- **工程与安全**：清除全部硬编码 `sk-...`（改 `.env` 注入）；开启战斗音效与环境 BGM；`App.tsx` 路由级 `React.lazy`，
  主入口 `1,039 kB → 776 kB`。

---

## 3. 当前验证基线与运行环境
- `npm run build-index`：通过（19 材料 / 2 消耗品反向索引同步）
- `npm run validate-data`：通过（9 职业 / 24 技能 / 23 配方，零报错、零死链、防套利全绿）
- `npx vitest run`：**17/17 测试文件（158/158 项测试）全绿**
- `npm run build`：`tsc -b && vite build` 零报错通过（主入口 776 kB，`GameWorkspace` 独立分包 183 kB）
- 本地开发服：`npm run dev -- --port 5173 --strictPort`（验收用的 5199 端口实例已随本轮结束关闭）
- 本地 ComfyUI：**已关闭**（显存已释放）

---

## 4. 下一步建议推进项（按制作人优先级选用）

1. **商行 / 酒馆 / 铁匠铺室内去框精修**：新生成的 4 张设施场景已带右侧 55% 柔焦呼吸区，可据此把零方框暗金质感同步到 `TownModule.tsx`。
2. **立绘朝向回归守则**：日后任何立绘重绘后，必须复核 `docs/art_audit/README.md` 的朝向表并同步 `HERO_PLATES_FACING_LEFT`，否则会再次「背对魔物」。
3. **标题页与创角页精修**：让新开局创角与封面页与当前主城/转职殿质感完全一致。
4. **提交前清理**：`output/`（含 `v22_moss/raw`、`vfx_originals`、`cdp-profile*`）已被 `.gitignore` 忽略，可按需清理释放磁盘。

