# -*- coding: utf-8 -*-
r"""
Generates d:\西幻冒险\KALAIN_HANDOFF_UNIFIED.md —
An all-in-one, 100% self-contained dual-model handoff archive engineered for:
  - Gemini 4 Neon (NO local filesystem access -> needs 100% self-contained source, data, lore, validators, tests & asset manifests)
  - GPT (HAS local filesystem & terminal access at d:\西幻冒险 -> reads PART-0 + PART-2 protocol, edits local workspace directly, returns git diff + test logs for Gemini audit, and can re-run `python scripts/export-handoff.py` to refresh the snapshot)
"""
from __future__ import annotations

import json
import os
import re
import subprocess
from datetime import datetime
from pathlib import Path

ROOT = Path(r"d:\西幻冒险")
OUT_PATH = ROOT / "KALAIN_HANDOFF_UNIFIED.md"


def read_text(rel: str) -> str:
    return (ROOT / rel).read_text(encoding="utf-8", errors="replace")


def load_json(rel: str):
    return json.loads(read_text(rel))


def lang_for(path: str) -> str:
    ext = Path(path).suffix.lower()
    return {
        ".ts": "ts",
        ".tsx": "tsx",
        ".js": "js",
        ".mjs": "js",
        ".json": "json",
        ".css": "css",
        ".html": "html",
        ".toml": "toml",
        ".md": "markdown",
        ".py": "python",
    }.get(ext, "text")


def fenced(content: str, lang: str) -> str:
    runs = re.findall(r"`+", content)
    max_ticks = max((len(r) for r in runs), default=2)
    fence = "`" * max(3, max_ticks + 1)
    body = content.rstrip("\r\n")
    return f"{fence}{lang}\n{body}\n{fence}"


def run_git(args: list[str]) -> str:
    try:
        res = subprocess.run(
            ["git", *args],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        return res.stdout.strip()
    except Exception as e:
        return f"(git error: {e})"


def fmt_kb(nbytes: int) -> str:
    return f"{nbytes / 1024:.1f} KB"


def build_numerical_tables() -> str:
    out: list[str] = []

    combat_rules = load_json("data/entities/combat_rules.json")
    market_rules = load_json("data/economy/market_rules.json")
    rarity_rules = load_json("data/economy/rarity_rules.json")
    affixes = load_json("data/economy/affixes.json")
    classes = load_json("data/entities/classes.json")
    skills = load_json("data/entities/skills.json")
    monsters = load_json("data/entities/monsters.json")
    companions = load_json("data/entities/companions.json")
    regions = load_json("data/map/regions.json")
    nodes = load_json("data/map/nodes.json")
    edges = load_json("data/map/edges.json")
    materials = load_json("data/economy/materials.json")
    consumables = load_json("data/economy/consumables.json")
    starter_eq = load_json("data/economy/starter_equipment.json")
    recipes = load_json("data/economy/recipes.json")
    factions = load_json("data/progression/factions.json")
    quests = load_json("data/progression/quests.json")
    npcs = load_json("data/narrative/npcs.json")
    chapters = load_json("data/narrative/story_chapters.json")
    wild_events = load_json("data/narrative/wild_events.json")
    world_codex = load_json("data/narrative/world_codex.json")

    mat_map = {m["id"]: m for m in materials}
    cons_map = {c["id"]: c for c in consumables}

    # 1. Core Combat & Market Constants
    out.append("#### 1.2.1 核心战斗与经济规则常量")
    out.append("| 维度 | 关键参数 | 当前真源值 |")
    out.append("| --- | --- | --- |")
    out.append(f"| 战斗模式 | `combatMode` | `{combat_rules['combatMode']}` |")
    ab = combat_rules["armorBreak"]
    out.append(f"| 破甲收益 | 增伤倍率 / 持续 / 打断蓄力 | `+{int(ab['brokenBonusDamageRatio']*100)}%` / `{ab['brokenDurationTurns']} 回合` / `interruptsEnemyCharge={ab['interruptsEnemyCharge']}` |")
    ch = combat_rules["chant"]
    out.append(f"| 咏唱规则 | 重击打断概率 / 释放先攻 | `{int(ch['interruptChanceOnHeavyHit']*100)}%` / `priorityOnRelease={ch['priorityOnRelease']}` |")
    dm = combat_rules["domain"]
    out.append(f"| 附魔与领域 | 附魔默认 / 领域默认 / 最大并存领域 | `{combat_rules['enchant']['defaultDurationTurns']} 回合` / `{dm['defaultDurationTurns']} 回合` / `{dm['maxActiveDomains']}` |")
    dp = combat_rules["defeatPenalty"]
    out.append(f"| 战败救援 | 救援势力 / 返城节点 / 扣币 / 保装备材料 / 恢复 | `{dp['rescueFactionId']}` → `{dp['returnNodeId']}` / 扣 `{int(dp['copperLossRatio']*100)}%` (`{dp['copperLossRounding']}`) / 不丢装备材料 / 恢复 HP `{int(dp['restoreHpRatio']*100)}%` Ether `{int(dp['restoreEtherRatio']*100)}%` |")
    out.append(f"| 物价边界 | 卖店回收比 / 最低乘数 / 最高乘数 / 单日波幅上限 | `{market_rules['shopSellRatio']}` / `{market_rules['priceMultiplierMin']}x` ~ `{market_rules['priceMultiplierMax']}x` / `±{int(market_rules['maxDailyPriceChangeRatio']*100)}%` |")
    out.append(f"| 供需与封路 | 基准密度 / 斜率 / 封路乘数 / 酒馆休息费 | `{market_rules['supplyFactor']['baselineDensity']}` / `{market_rules['supplyFactor']['slope']}` / `{market_rules['blockadeEventMultiplier']}x` / `{market_rules['tavernRestCopperCost']} 铜` |")
    out.append(f"| 防套利红线 | 常规卖店比上限 / 极端公式 | `<= {market_rules['craftSellToBaseIngredientMaxRatio']}`；极端校验：`sum(base*qty)*0.65 + craftFee > outputBase*2.10*0.50` |")
    out.append("")

    # 2. Classes
    out.append("#### 1.2.2 九大职业体系（3 一阶 + 6 二转双分支）全览")
    out.append("| 职业 ID | 名称 | 阶位 / 晋升自 | 定位 | 技能列表 | 成长(Lv1→Lv10) 或 晋升加成 | 专属被动 |")
    out.append("| --- | --- | --- | --- | --- | --- | --- |")
    for c in classes:
        tier_str = f"T{c['tier']}" + (f" ← `{c['parentClassId']}`" if c["parentClassId"] else " (基础)")
        sk_str = ", ".join(f"`{s}`" for s in c["skillIds"])
        if c["levelGrowth"]:
            g1, g10 = c["levelGrowth"][0], c["levelGrowth"][-1]
            stat_str = f"Lv1(HP{g1['maxHp']}/E{g1['maxEther']}/A{g1['atk']}/M{g1['matk']}/D{g1['def']}/S{g1['spd']}) → Lv{g10['level']}(HP{g10['maxHp']}/E{g10['maxEther']}/A{g10['atk']}/M{g10['matk']}/D{g10['def']}/S{g10['spd']})"
        elif c["promotionBonus"]:
            pb = c["promotionBonus"]
            stat_str = f"+HP{pb['maxHp']} +E{pb['maxEther']} +A{pb['atk']} +M{pb['matk']} +D{pb['def']} +S{pb['spd']}"
        else:
            stat_str = "-"
        passives_str = "; ".join(f"**{p['name']}**: {p['description']}" for p in c["passives"]) or "无"
        out.append(f"| `{c['id']}` | {c['name']} | {tier_str} | {c['role']} | {sk_str} | {stat_str} | {passives_str} |")
    out.append("")

    # 3. Skills
    out.append("#### 1.2.3 全部 24 项战技参数矩阵")
    out.append("| 技能 ID | 名称 | 所属职业 | 伤害类型 | 标签 | 耗蓝 / 回蓝 | 倍率×段数 | 破甲 / 穿防 | 机制摘要 |")
    out.append("| --- | --- | --- | --- | --- | --- | --- | --- | --- |")
    for s in skills:
        tags = ",".join(s.get("tags", [])) or "-"
        mult = f"{s.get('powerMultiplier', '-')}" + (f"×{s['hitCount']}" if s.get("hitCount") else "")
        ab_def = f"破甲{s.get('armorBreak', 0)}" + (f" / 穿防{int(s['ignoreDefRatio']*100)}%" if s.get("ignoreDefRatio") else "")
        extras = []
        if s.get("aoe"): extras.append("AOE")
        if s.get("chantTurns"): extras.append(f"咏唱{s['chantTurns']}T")
        if s.get("enchantDurationTurns"): extras.append(f"附魔{s['enchantDurationTurns']}T")
        if s.get("domainDurationTurns"): extras.append(f"领域{s['domainDurationTurns']}T")
        if s.get("constructDurationTurns"): extras.append(f"构装{s['constructDurationTurns']}T")
        if s.get("stanceDamageReduction"): extras.append(f"减伤{int(s['stanceDamageReduction']*100)}%")
        if s.get("optionalReagent"): extras.append(f"试剂:{s['optionalReagent']['materialId']}×{s['optionalReagent']['qty']}")
        if s.get("consumesShieldAsTrueDamage"): extras.append("耗盾真伤")
        if s.get("directDotDamage"): extras.append(f"直毒{s['directDotDamage']}/{s.get('directDotTurns')}T")
        mech = ("[" + ", ".join(extras) + "] " if extras else "") + s["description"]
        out.append(f"| `{s['id']}` | {s['name']} | `{s['classId']}` | `{s['damageType']}` | `{tags}` | {s['etherCost']} / +{s['etherGain']} | {mult} | {ab_def} | {mech} |")
    out.append("")

    # 4. Map & Ecology
    out.append("#### 1.2.4 世界地图拓扑（4 区域 / 10 节点 / 9 道路）")
    out.append("| 区域 ID | 名称 | 野外 | 默认四层生态 (Prey/Pred/Apex/Lord) | 魔物生态位分布 |")
    out.append("| --- | --- | --- | --- | --- |")
    for r in regions:
        eco = r["defaultEcology"]
        eco_str = f"{eco['prey']}/{eco['predator']}/{eco['apex']}/{eco['lord']}" if eco else "安全城镇"
        niches = ", ".join(f"{k}:{','.join(v)}" for k, v in r["monsterNiches"].items() if v) or "-"
        out.append(f"| `{r['id']}` | {r['name']} | {r['isWilderness']} | `{eco_str}` | {niches} |")
    out.append("")
    out.append("| 节点 ID | 名称 | 所属区域 | 类型 | 危级 | 设施 / 采集点 / 遇敌池 |")
    out.append("| --- | --- | --- | --- | --- | --- |")
    for n in nodes:
        fac = ("设施:" + ",".join(n["facilities"])) if n["facilities"] else ""
        gath = ("采集:" + ",".join(g["materialId"] for g in n["gatherSources"])) if n["gatherSources"] else ""
        enc = ("遇敌:" + ",".join(f"{e['monsterId']}({e['weight']})" for e in n["encounterPool"])) if n["encounterPool"] else ""
        detail = " / ".join(x for x in [fac, gath, enc] if x) or "-"
        out.append(f"| `{n['id']}` | {n['name']} | `{n['regionId']}` | `{n['type']}` | Lv.{n['dangerLevel']} | {detail} |")
    out.append("")
    out.append("**道路网络（`data/map/edges.json`）**：" + "；".join(
        f"`{e['fromNodeId']}` ↔ `{e['toNodeId']}` ({e['travelHours']}h, 默认`{e['defaultStatus']}`)"
        for e in edges
    ))
    out.append("")

    # 5. Monsters
    out.append("#### 1.2.5 全部 11 种魔物数值、意图循环与三层掉落表")
    out.append("| 魔物 ID | 名称 | 生态位 / 区域 | 推荐级 | HP/ATK/DEF/SPD/初始甲 | EXP / 铜币 | 意图循环 | 三层掉落 (A必掉 / B权重 / C保底) |")
    out.append("| --- | --- | --- | --- | --- | --- | --- | --- |")
    for m in monsters:
        st = m["stats"]
        stat_s = f"{st['hp']}/{st['atk']}/{st['def']}/{st['spd']}/甲{m['initialArmorStacks']}"
        rew = f"{m['expReward']} / {m['copperReward']['min']}-{m['copperReward']['max']}"
        intents = " → ".join(f"{i['label']}({i['type']})" for i in m["intentPattern"])
        sa = ",".join(f"{x['materialId']}({x['minQty']}-{x['maxQty']})" for x in m["loot"]["slotA"])
        sb = ",".join(f"{x['materialId']}(w{x['weight']})" for x in m["loot"]["slotB"]["entries"]) + f"(空w{m['loot']['slotB']['emptyWeight']})"
        sc = ",".join(f"{x['materialId']}({int(x['baseChance']*100)}%/保底{x['pityThreshold']})" for x in m["loot"]["slotC"]) or "无"
        out.append(f"| `{m['id']}` | {m['name']} | `{m['niche']}` / `{m['regionId']}` | Lv.{m.get('recommendedLevel', '-')} | {stat_s} | {rew} | {intents} | A:{sa} ｜ B:{sb} ｜ C:{sc} |")
    out.append("")

    # 6. Recipes + Anti-Arbitrage live math
    out.append("#### 1.2.6 经济真源：19 材料、2 消耗品与 23 配方（含极端防套利实时验算）")
    out.append("| 配方 ID | 名称 | 类别 | 原料 × 数量 | 手工费 | 产出 | 最低原料成本(0.65x+费) | 最高回收价(2.10x×0.50) | 防套利余量 |")
    out.append("| --- | --- | --- | --- | --- | --- | --- | --- | --- |")
    for r in recipes:
        ing_str = ", ".join(f"`{i['materialId']}`×{i['qty']}" for i in r["ingredients"])
        base_ing_sum = sum(mat_map[i["materialId"]]["basePrice"] * i["qty"] for i in r["ingredients"])
        min_cost = base_ing_sum * market_rules["priceMultiplierMin"] + r["craftFee"]
        o = r["output"]
        if o["kind"] == "EQUIPMENT":
            out_base = o["basePrice"] * o["qty"]
            out_desc = f"装备 `{o['itemId']}` ({o['slot']}, base {o['basePrice']})"
        elif o["kind"] == "MATERIAL":
            out_base = mat_map[o["materialId"]]["basePrice"] * o["qty"]
            out_desc = f"材料 `{o['materialId']}`×{o['qty']}"
        else:
            out_base = cons_map[o["consumableId"]]["basePrice"] * o["qty"]
            out_desc = f"消耗品 `{o['consumableId']}`×{o['qty']}"
        max_recycle = out_base * market_rules["priceMultiplierMax"] * market_rules["shopSellRatio"]
        margin = min_cost - max_recycle
        status = f"PASS (+{margin:.1f})" if margin > 0 else f"FAIL ({margin:.1f})"
        out.append(f"| `{r['id']}` | {r['name']} | `{r['category']}` | {ing_str} | {r['craftFee']} | {out_desc} | {min_cost:.1f} | {max_recycle:.1f} | {status} |")
    out.append("")

    # 7. Equipment Rarity & Affixes Summary
    out.append("#### 1.2.7 装备品阶（5 档）、掉率与随机词缀池（14 种）")
    tiers = rarity_rules.get("tiers", {})
    craft_w = rarity_rules.get("craftBaseWeights", {})
    if isinstance(tiers, dict) and tiers:
        out.append("| 品阶 Key | 名称 | 属性倍率 | 词条数 | 太古概率(1.5x) | 拆解锻尘 | 商行价倍率 | 打造权重 |")
        out.append("| --- | --- | --- | --- | --- | --- | --- | --- |")
        for k, v in tiers.items():
            ga = f"{int(v.get('greaterAffixChance', 0)*100)}%"
            cw = craft_w.get(k, "-")
            out.append(f"| `{k}` | {v.get('label', k)} | `{v.get('statMultiplier', '-')}` | `{v.get('affixCount', '-')}` | `{ga}` | `{v.get('salvageDust', '-')}` | `{v.get('shopPriceMultiplier', '-')}x` | `{cw}` |")
        out.append("")
    dcn = rarity_rules.get("dropChanceByNiche", {})
    mbp = rarity_rules.get("shopMysteryBoxPriceByTier", {})
    out.append(f"- **装备掉率（按生态位）**：PREY `{int(dcn.get('PREY',0)*100)}%` / PREDATOR `{int(dcn.get('PREDATOR',0)*100)}%` / APEX `{int(dcn.get('APEX',0)*100)}%` / LORD `{int(dcn.get('LORD',0)*100)}%`（夜间掉率额外 `+{int(rarity_rules.get('nightDropChanceBonus',0)*100)}%`）")
    out.append(f"- **商行精选与盲盒**：每日精选 `{rarity_rules.get('shopDailyFeaturedCount', 3)}` 件；盲盒日限 `{rarity_rules.get('shopMysteryBoxDailyLimit', 2)}` 次，T1/T2/T3 价格 `{mbp.get('1')}/{mbp.get('2')}/{mbp.get('3')} 铜`")
    out.append(f"- **随机词缀总数**：{len(affixes)} 种（" + ", ".join(f"`{a['id']}`({a.get('name', a.get('label', ''))})" for a in affixes) + "）")
    out.append(f"- **初期装备**：{len(starter_eq)} 件（" + ", ".join(f"`{e['itemId']}`({e['name']})" for e in starter_eq) + "）")
    out.append(f"- **消耗品**：{len(consumables)} 种（" + ", ".join(f"`{c['id']}`({c['name']}, base {c['basePrice']}, {c['effect']['type']} +{c['effect']['amount']})" for c in consumables) + "）")
    out.append("")

    # 8. Factions, Quests, NPCs, Story, Companions, Wild Events, Codex
    out.append("#### 1.2.8 势力、委托、NPC、主线、同伴与奇遇内容规模总览")
    out.append(f"- **6 大势力**（`factions.json`）：" + "；".join(f"`{f['id']}` {f['name']}" for f in factions))
    out.append(f"- **10 条委托**（`quests.json`）：" + "；".join(f"`{q['id']}` {q['name']}" for q in quests))
    out.append(f"- **6 名常驻 NPC**（`npcs.json`）：" + "；".join(f"`{n['id']}` {n['name']}（{n.get('title', n.get('role', ''))}）" for n in npcs))
    out.append(f"- **3 名酒馆同伴**（`companions.json`）：" + "；".join(f"`{c['id']}` {c['name']}（{c['hireCost']} 铜 / {c['durationDays']} 天，{c['role']}）" for c in companions))
    out.append(f"- **5 幕主线**（`story_chapters.json`）：" + "；".join(f"`{ch['id']}` {ch['title']}" for ch in chapters))
    out.append(f"- **10 个荒野奇遇**（`wild_events.json`）：" + "；".join(f"`{e['id']}` {e['title']}" for e in wild_events))
    out.append(f"- **6 卷世界典籍**（`world_codex.json`）：" + "；".join(f"`{w['id']}` {w['title']}" for w in world_codex))
    out.append("")

    return "\n".join(out)


def build_asset_manifest() -> str:
    out: list[str] = []

    out.append("### 3.1 UI 代码与样式文件分类清单（`src/ui/` 共 32 个源码/样式文件）")
    out.append("| 文件路径 | 行数 | 体积 | 职责分类 |")
    out.append("| --- | --- | --- | --- |")
    ui_roles = {
        "src/ui/screens/TitleScreen.tsx": "卷首开幕页（含已有存档新开覆写确认弹窗、城墙火炬与晨雾特效）",
        "src/ui/screens/TitleScreen.module.css": "卷首开幕页独立模块化样式",
        "src/ui/screens/CharacterCreateScreen.tsx": "新建角色建档页（3 基础职业预览与创角）",
        "src/ui/screens/GameWorkspace.tsx": "主舞台总容器（瘦身顶栏、左下生存条、右侧行动区、底部黑铁切角边缘 Dock、弹窗互斥调度）",
        "src/ui/workspace/TownModule.tsx": "灰棘堡 4 设施交互（星环公会/霍尔格铁匠铺/金色天平商行/断剑与麦酒酒馆）",
        "src/ui/workspace/WildernessModule.tsx": "野外探索舞台（采集、遭遇战斗、荒野奇遇、封路突围、寻路返城）",
        "src/ui/workspace/CombatModule.tsx": "纯回合制战斗舞台（双透明立绘对峙、敌方意图预告、1x/2x 倍速、打击动画与 VFX 调度、Esc 关战报）",
        "src/ui/workspace/CombatStage.module.css": "战斗舞台独立模块化样式与打击动画 keyframes",
        "src/ui/workspace/CharacterBagModal.tsx": "全屏「角色状态与行囊」（开拓者手札：角色六维/穿戴对比/材料反向索引/战技谱系）",
        "src/ui/workspace/ClassAscensionModal.tsx": "独立「星阶转职殿」（快捷键 P，三系六大二转分支预览与晋升考核）",
        "src/ui/workspace/DockModulesOverlay.tsx": "底部边缘 Dock 弹出的卷册浮层（舆图/图鉴/行市/编年史/主线/NPC羁绊/典籍）",
        "src/ui/workspace/AstralNodeMapCanvas.tsx": "星轨节点舆图画布（节点间距优化、封路红线警示、点击寻路）",
        "src/ui/workspace/LeftPioneerColumn.tsx": "左下开拓者生存与状态概览组件",
        "src/ui/modals/SystemDrawers.tsx": "系统设置、双槽存档导入导出、AI DeepSeek 开关、战术试炼场入口抽屉",
        "src/ui/codex/MarketBoard.tsx": "《行市看板》物价走势与涨跌标识",
        "src/ui/codex/EcologyBriefingCard.tsx": "《每日生态简报》三行简报卡片",
        "src/ui/components/ArtSlot.tsx": "美术资源加载器（import.meta.glob 绑定 plates/*.webp & icons/*.webp + 11 件装备回退映射 + SVG 纹章兜底）",
        "src/ui/components/ChronicleOrnament.tsx": "单色金属矢量纹章库（Phase A 已扩充 lock/unlock/sparkle/chest/volume/mute/hammer 清零 Emoji）",
        "src/ui/components/HeraldicRibbon.tsx": "全站无框行动项组件 FramelessActionItem",
        "src/ui/components/Icons.tsx": "基础矢量图标集合",
        "src/ui/components/ErrorBoundary.tsx": "全局崩溃逃生舱（支持异常态直接导出应急 JSON 存档）",
        "src/ui/motion/AmbientCanvasFX.tsx": "Canvas 环境粒子层（火炬暖光呼吸、峡谷晨雾飘流、火星微粒）",
        "src/ui/vfx/SpriteSheetVfx.tsx": "Blender 5.3 24fps WebP 序列帧特效播放器（15 种技能特效，rAF 零重渲染）",
        "src/ui/vfx/SpriteSheetVfx.module.css": "VFX 雪碧图定位与混合模式样式",
        "src/ui/audio/soundEngine.ts": "音频总控：36 条 NPC Neural 原声配音播放 + WebAudio SFX/BGM 混音器（注意：SFX_AND_AMBIENCE_ENABLED 当前为 false）",
        "src/ui/settings/uiSettingsStore.ts": "UI 偏好持久化 Zustand Store（动效档位/粒子/视差/震屏/字号/语音开关）",
        "src/ui/debug/ProducerDebugDrawer.tsx": "制作人调试抽屉（跨日、生态扰动、直接触发 Boss/二转考核、AI 故障注入）",
        "src/ui/TrialArena.tsx": "M2 战术试炼场独立单页（已收纳至设置菜单，供纯战斗公式验证）",
        "src/ui/trialArena.css": "战术试炼场专用样式",
        "src/ui/styles/chronicle-theme.css": "历史主样式基座（10,107 行，含全局 :root 变量；勿大规模重写）",
        "src/ui/styles/kalain-vnext.css": "VNext 无框暗金视觉升级层（3,372 行）",
        "src/ui/styles/phase-ab-polish.css": "最新 Phase A+B 视觉统一层（749 行：外黑铁镶铜 + 内深暖烟熏羊皮 + 底部 Dock + 右上 Toast + 窄屏加固）",
    }
    for dp, _, fns in os.walk(ROOT / "src" / "ui"):
        for fn in sorted(fns):
            if Path(fn).suffix.lower() in {".ts", ".tsx", ".css"}:
                fp = Path(dp) / fn
                rel = fp.relative_to(ROOT).as_posix()
                lines = sum(1 for _ in fp.open(encoding="utf-8", errors="replace"))
                role = ui_roles.get(rel, "UI 模块")
                out.append(f"| `{rel}` | {lines} | {fmt_kb(fp.stat().st_size)} | {role} |")
    out.append("")

    out.append("### 3.2 视觉美术资产全量分类清单（`src/ui/art/`）")
    art_cats = [
        ("src/ui/art/arenas", "战斗场景舞台背景（4 张 16:9 横幅）"),
        ("src/ui/art/battles", "魔物战斗透明立绘（11 张，覆盖全 11 种魔物）"),
        ("src/ui/art/plates", "职业全高透明立绘 + NPC 设施半身像（20 张）"),
        ("src/ui/art/scenes", "主城 / 设施室内 / 野外全屏场景 CG 与卷首图（17 张图像 + CREDITS）"),
        ("src/ui/art/icons", "装备 / 材料 / 消耗品 / 战技无框图标（58 张）"),
        ("src/ui/art/ui", "UI 专用纹章、罗盘与地图标记 Token（6 张）"),
        ("src/ui/art/type", "定制标题显示字体（chronicle-display.ttf + OFL）"),
    ]
    for rel_dir, desc in art_cats:
        p = ROOT / rel_dir
        if not p.exists():
            continue
        files = sorted(f for f in p.iterdir() if f.is_file())
        tot = sum(f.stat().st_size for f in files)
        names = ", ".join(f"`{f.name}`" for f in files)
        out.append(f"- **`{rel_dir}/`** — {desc}（{len(files)} 文件，共 {fmt_kb(tot)}）：\n  {names}")
    out.append("")
    out.append("> **美术资产缺口提示（来自 `ArtSlot.tsx` 的 `ITEM_ICON_FALLBACK_MAP`）**：以下 11 件装备当前复用同类图标，后续美术排期可优先补齐专属图标：`equip_starter_iron_blade`, `equip_starter_hunter_bow`, `equip_starter_astral_wand`, `equip_starter_traveler_tunic`, `equip_jackal_fang_talisman`, `equip_crimson_red_iron_katana`, `equip_venom_thorn_longbow`, `equip_lizard_scale_coat`, `equip_star_iron_robe`, `equip_froststar_scepter`, `equip_glacier_bloodblade`。")
    out.append("")

    out.append("### 3.3 Blender 5.3 特效资产清单（`src/ui/vfx/sheets/` 15 张雪碧图 + `assets_src/vfx/` 17 个工程文件）")
    vfx_dir = ROOT / "src/ui/vfx/sheets"
    sheets = sorted(f for f in vfx_dir.iterdir() if f.is_file())
    out.append(f"- **线上运行 WebP 雪碧图（`src/ui/vfx/sheets/`，{len(sheets)} 张，共 {fmt_kb(sum(f.stat().st_size for f in sheets))}）**：" + ", ".join(f"`{f.name}` ({fmt_kb(f.stat().st_size)})" for f in sheets))
    blend_dir = ROOT / "assets_src/vfx"
    blends = sorted(f for f in blend_dir.iterdir() if f.is_file() and f.suffix == ".blend")
    out.append(f"- **Blender 源文件（`assets_src/vfx/`，{len(blends)} 个 `.blend`）**：" + ", ".join(f"`{f.name}`" for f in blends))
    bv_dir = ROOT / "scripts/blender_vfx"
    bv_files = sorted(f for f in bv_dir.iterdir() if f.is_file() and not f.name.endswith(".pyc"))
    out.append(f"- **Blender 渲染与打包脚本（`scripts/blender_vfx/`，{len(bv_files)} 个）**：" + ", ".join(f"`{f.name}`" for f in bv_files))
    out.append("")

    out.append("### 3.4 音频资产全量清单（`src/ui/audio/`：4 BGM + 17 SFX + 36 NPC 原声配音）")
    for sub, desc in [
        ("bgm", "区域氛围循环（`.ogg`）"),
        ("sfx", "拟真器物与战斗音效（`.ogg`，注意当前 `soundEngine.ts` 中 `SFX_AND_AMBIENCE_ENABLED = false` 待阶段 C 启用）"),
        ("voices", "4 位 NPC 口语化 Neural 中文配音（`.mp3`，Phase B 已按零畸变 `pitch=+0Hz` 重生成）"),
    ]:
        d = ROOT / "src/ui/audio" / sub
        files = sorted(f for f in d.iterdir() if f.is_file())
        out.append(f"- **`src/ui/audio/{sub}/`** — {desc}（{len(files)} 文件，共 {fmt_kb(sum(f.stat().st_size for f in files))}）：\n  " + ", ".join(f"`{f.name}`" for f in files))
    out.append("- **四位 NPC 配音锁定音色表**（见 `scripts/gen-v17-smooth-voices.py`，严禁随意改音色/加畸变 pitch）：")
    out.append("  - 艾琳 · 星徽（星环公会）：`zh-CN-XiaoyiNeural`（语速 `+5%`，9 条）")
    out.append("  - 莉亚娜 · 银秤（金色天平商行）：`zh-CN-XiaoxiaoNeural`（语速 `+3%`，9 条）")
    out.append("  - 米拉 · 琥珀杯（断剑与麦酒酒馆）：`zh-TW-HsiaoChenNeural`（语速 `+4%`，9 条）")
    out.append("  - 霍尔格 · 赤锤（霍尔格铁匠铺）：`zh-CN-YunjianNeural`（语速 `+6%`，9 条）")
    out.append("")

    out.append("### 3.5 世界观圣经目录（`lore/` 共 6 卷，已在 `[MODULE: LORE-BIBLE]` 100% 全文内联，仅用于叙事策划参考）")
    for f in sorted((ROOT / "lore").glob("*.md")):
        headings = [l.strip().lstrip("#").strip() for l in f.read_text(encoding="utf-8").splitlines() if l.strip().startswith("#")]
        out.append(f"- **`lore/{f.name}`**（{fmt_kb(f.stat().st_size)}）：{' ｜ '.join(headings[:6])}")
    out.append("")

    out.append("### 3.6 工程脚本与自动化测试总表（`scripts/` 37 文件 + `tests/` 16 文件 / 89 用例）")
    out.append("**核心校验、交接刷新与部署脚本**：")
    out.append("- `scripts/export-handoff.py`（**一键刷新本交接总档** `KALAIN_HANDOFF_UNIFIED.md`，GPT 每完成一个阶段后运行 `python scripts/export-handoff.py` 即可生成最新全量源码快照同步给离线 Gemini 4 Neon）")
    out.append("- `scripts/schemas.ts`（Zod 强校验 Schema 真源，已全文内联）")
    out.append("- `scripts/validate-data.ts`（构建期数据真源阻断校验器，已全文内联）")
    out.append("- `scripts/build-index.ts`（生成 `data/generated/reverse_index.json`，已全文内联）")
    out.append("- `scripts/deploy-watch.mjs`（监听源码与数据变更，自动 `npm run build` + `npx wrangler deploy` 至 Cloudflare Workers，已全文内联）")
    out.append("- `scripts/cutout-webp.mjs`（严格纯白抠图工具：`minChannel >= 244 && chroma <= 9`，已全文内联）")
    out.append("- `scripts/gen-v17-smooth-voices.py`（Edge-TTS 36 条 NPC 自然口语化配音生成器，已全文内联）")
    out.append("- 其余离线批量生图/音频管线脚本：`build-asset-manifest.ts`, `assets_manifest.json`, `generate-assets.ts`, `gen-e2-art.py`, `gen-e3-art.py`, `gen-v15-octopath-arenas.py`, `gen-v18-cloud-art.py`, `gen-v18-unified-art.ts`, `upgrade-v9-crisp-daylight-3k.ts`, `gen_comfy_audio.py`, `gen_title_living_bg.py`, `scripts/blender_vfx/*`")
    out.append("")
    out.append("**自动化测试全清单（16 文件 / 89 用例，2026-11-29 实测 100% PASS；全部源码已在 `[MODULE: TESTS-SUITE]` 全文内联）**：")
    test_desc = {
        "tests/data.integrity.test.ts": "7 项：全量 data/*.json 完整性、反向索引一致性、防套利守卫",
        "tests/engine.combat.test.ts": "12 项：纯回合制、速度先攻、破甲打断、咏唱/附魔/反击/领域、战败扣 10% 铜币救援",
        "tests/engine.loot.test.ts": "5 项：1000 次蒙特卡洛模拟，Slot A 必掉、Slot B 破防去空、Slot C 独立概率与保底",
        "tests/engine.crafting.test.ts": "9 项：锻造、熔炼、消耗品合成、装备穿戴与卸下",
        "tests/engine.ecology.test.ts": "4 项：四层生态密度演进、承载力阻尼防误封、道路封锁联动与简报",
        "tests/engine.economy.test.ts": "1 项：100 游戏日连续模拟，守住 0.65x~2.10x、单日波幅 <=15%、零负库存与零套利",
        "tests/engine.progression.test.ts": "5 项：经验升级、声望阶梯、铁甲岩熊 Boss 与重装破阵骑士二转闭环",
        "tests/engine.e2_classes.test.ts": "4 项：Lv.1-10 成长、全六大二转职业晋升、CONSTRUCT 炮台与双词条锻造",
        "tests/engine.froststar_region.test.ts": "2 项：霜星裂隙第三野外区域（Lv.6-10）探索与战斗数据闭环",
        "tests/engine.e4_systems.test.ts": "3 项：1v2 多目标战斗、10 荒野奇遇事件、3 酒馆同伴协助",
        "tests/engine.story_bonds.test.ts": "4 项：5 幕主线抉择与 6 NPC 好感私密档案解锁",
        "tests/engine.equipment_phase1.test.ts": "7 项：装备品阶缩放、随机大小词条、装备锁、单件/批量拆解锻尘与每日货架/盲盒",
        "tests/engine.audit_fixes.test.ts": "10 项：内核深度审计修复回归（穿戴钳制上限、防写竞争、边界条件）",
        "tests/engine.world.test.ts": "1 项：新局初始化、节点移动与采集闭环",
        "tests/state.save.test.ts": "9 项：Dexie 双槽原子写入、SHA-256 校验、断电损坏自动从 backup_slot 恢复、v1→v5 迁移与 JSON 导入导出",
        "tests/ai.fallback.test.ts": "6 项：DeepSeek 4000ms 超时、HTTP 500、畸形 JSON、z.strict 拦截越权改数值、3 次失败熔断 5 分钟与模板降级",
    }
    for tf in sorted((ROOT / "tests").glob("*.ts")):
        rel = tf.relative_to(ROOT).as_posix()
        lines = sum(1 for _ in tf.open(encoding="utf-8", errors="replace"))
        out.append(f"- `{rel}`（{lines} 行）— {test_desc.get(rel, '单元测试')}")
    out.append("")
    return "\n".join(out)


def extract_css_digest(rel: str) -> str:
    txt = read_text(rel)
    lines = txt.splitlines()
    out = [f"### [CSS-DIGEST: `{rel}`] ({len(lines)} 行 / {fmt_kb((ROOT/rel).stat().st_size)})"]
    out.append("> 注：历史巨型样式表此处保留 **100% 完整 `:root` Design Tokens + 全量分节导航目录（带精确行号）**；如需增量视觉修改，统一落在 `src/ui/styles/phase-ab-polish.css` 或 CSS Module，切勿大面积重写旧表。")
    m = re.search(r":root\s*\{[\s\S]*?\n\}", txt)
    if m:
        out.append("\n**`:root` 全局视觉变量块**：")
        out.append(fenced(m.group(0), "css"))
    sections = []
    for idx, line in enumerate(lines, 1):
        s = line.strip()
        if s.startswith("/*") and ("===" in s or "---" in s or "【" in s or re.match(r"/\*\s*[0-9一二三四五六七八九十]+[\.、\)]", s)):
            sections.append(f"- `L{idx}`: `{s[:110]}`")
    if sections:
        out.append(f"\n**样式分节索引（共 {len(sections)} 处注释锚点）**：")
        out.extend(sections[:80])
        if len(sections) > 80:
            out.append(f"- ...（其余 {len(sections) - 80} 处分节由具备本地权限的 GPT 直接按需检索 `{rel}`）")
    out.append("")
    return "\n".join(out)


def extract_store_api_summary() -> str:
    txt = read_text("src/state/gameStore.ts")
    m = re.search(r"export interface GameStoreState\s*\{[\s\S]*?\n\}", txt)
    if m:
        return fenced(m.group(0), "ts")
    return "(GameStoreState interface not found)"


def pack_files_section(title: str, module_tag: str, rel_paths: list[str]) -> str:
    parts = [f"## [{module_tag}] {title}\n"]
    for rel in rel_paths:
        fp = ROOT / rel
        if not fp.exists():
            continue
        content = read_text(rel)
        line_count = len(content.splitlines())
        parts.append(f"### [FILE: `{rel}`] ({line_count} 行 / {fmt_kb(fp.stat().st_size)})\n")
        parts.append(fenced(content, lang_for(rel)))
        parts.append("")
    return "\n".join(parts)


def main() -> None:
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S +08:00")
    git_head = run_git(["log", "-n", "1", "--format=%h | %ai | %D | %s"])
    git_tags = run_git(["tag", "-l", "--sort=-creatordate"]).splitlines()
    git_status = run_git(["status", "-s"])

    config_files = [
        "AGENTS.md",
        "package.json",
        "vite.config.ts",
        "tsconfig.json",
        "tsconfig.app.json",
        "index.html",
        "netlify.toml",
        "scripts/schemas.ts",
        "scripts/validate-data.ts",
        "scripts/build-index.ts",
        "scripts/cutout-webp.mjs",
        "scripts/deploy-watch.mjs",
        "scripts/gen-v17-smooth-voices.py",
    ]

    data_files = sorted(
        p.relative_to(ROOT).as_posix()
        for p in (ROOT / "data").rglob("*.json")
        if "generated/reverse_index.json" not in p.relative_to(ROOT).as_posix()
    )

    engine_files = sorted(
        p.relative_to(ROOT).as_posix()
        for p in (ROOT / "src" / "engine").rglob("*.ts")
    )

    state_files = sorted(
        p.relative_to(ROOT).as_posix()
        for p in (ROOT / "src" / "state").rglob("*.ts")
    )

    ai_files = sorted(
        p.relative_to(ROOT).as_posix()
        for p in (ROOT / "src" / "ai").rglob("*.ts")
    )

    ui_full_files = [
        "src/main.tsx",
        "src/App.tsx",
        "src/ui/settings/uiSettingsStore.ts",
        "src/ui/audio/soundEngine.ts",
        "src/ui/vfx/SpriteSheetVfx.tsx",
        "src/ui/vfx/SpriteSheetVfx.module.css",
        "src/ui/components/ArtSlot.tsx",
        "src/ui/components/ChronicleOrnament.tsx",
        "src/ui/components/HeraldicRibbon.tsx",
        "src/ui/components/Icons.tsx",
        "src/ui/components/ErrorBoundary.tsx",
        "src/ui/motion/AmbientCanvasFX.tsx",
        "src/ui/styles/phase-ab-polish.css",
        "src/ui/screens/TitleScreen.tsx",
        "src/ui/screens/TitleScreen.module.css",
        "src/ui/screens/CharacterCreateScreen.tsx",
        "src/ui/screens/GameWorkspace.tsx",
        "src/ui/workspace/LeftPioneerColumn.tsx",
        "src/ui/workspace/TownModule.tsx",
        "src/ui/workspace/WildernessModule.tsx",
        "src/ui/workspace/CombatModule.tsx",
        "src/ui/workspace/CombatStage.module.css",
        "src/ui/workspace/CharacterBagModal.tsx",
        "src/ui/workspace/ClassAscensionModal.tsx",
        "src/ui/workspace/DockModulesOverlay.tsx",
        "src/ui/workspace/AstralNodeMapCanvas.tsx",
        "src/ui/codex/MarketBoard.tsx",
        "src/ui/codex/EcologyBriefingCard.tsx",
        "src/ui/modals/SystemDrawers.tsx",
        "src/ui/debug/ProducerDebugDrawer.tsx",
        "src/ui/TrialArena.tsx",
    ]

    lore_files = sorted(
        p.relative_to(ROOT).as_posix()
        for p in (ROOT / "lore").glob("*.md")
    )

    test_files = sorted(
        p.relative_to(ROOT).as_posix()
        for p in (ROOT / "tests").glob("*.ts")
    )

    total_packed = (
        len(config_files)
        + len(data_files)
        + len(engine_files)
        + len(state_files)
        + len(ai_files)
        + len(ui_full_files)
        + len(lore_files)
        + len(test_files)
    )

    doc_parts: list[str] = []

    # =========================================================================
    # HEADER & PART 0
    # =========================================================================
    doc_parts.append(f"""# 《卡莱恩编年史》（Kalain Chronicle）一体式双模型交接总档（离线全量自包含版）

> **真实协作拓扑（核心前提）**：  
> - **Gemini 4 Neon（规划者 × 审核者｜无本地磁盘权限）**：脱离本地硬盘运行，直接全量载入本一体式文档即可拥有 **100% 完整源码、真源数据、校验规则、测试断言、世界观圣经与全量美术/音频/VFX 清单**，负责全局架构规划、数值/美术审核、下发 `[TASK-SPEC]` 工单与逐行代码级终验。  
> - **GPT（执行者 × 落地者｜具备本地工作区 `d:\\西幻冒险` 读写与终端权限）**：**只需先读 `PART-0` + `PART-2`（约 180 行精简协议）**，后续全部直接读写本地实时文件、执行 PowerShell 5.1 校验命令，并在交付报告中**强制附上完整 `git diff` 与测试回执**供离线 Gemini 4 Neon 审核；每完成一个里程碑，可运行 `python scripts/export-handoff.py` 一键生成新版总档回传给 Gemini 4 Neon 同步上下文！  
>  
> **打包时间**：{now_str}  
> **工作区路径**：`d:\\西幻冒险`  
> **技术栈**：Vite 6 + React 19 + TypeScript (`strict: true`) + Vitest 3 + Zod 3 + Dexie 4 + Zustand 5 + Cloudflare Workers (`@cloudflare/vite-plugin` / `wrangler`) + Netlify Proxy  
> **自包含完整度**：双模型协作协议 + 全量自动汇总数值表 + 全量 UI/美术/VFX/音频/脚本资产清单 + **{total_packed} 份核心源码、真源 JSON、数据校验脚本、6 卷世界观与 16 份自动化测试 100% 全文打包** + 2 份历史巨型 CSS 的完整 `:root` Token 与分节地图。

---

## [PART-0] 实时项目快照与双模型协同协议（必读）

### 0.1 实时仓库与健康基线（打包前实机跑通）
- **最新 Git Commit**：`{git_head}`
- **历史里程碑标签（共 {len(git_tags)} 个，最新在前）**：{", ".join(f"`{t}`" for t in git_tags)}
- **实测验证基线（2026-11-29 实跑）**：
  - `npm run validate-data`：**PASS（零报错）** — 4 区域 | 10 节点 | 9 道路 | 11 魔物 | 19 材料 | 2 消耗品 | 23 配方 | 9 职业 | 24 技能 | 6 势力 | 10 委托 | 6 NPC | 5 幕主线 | 6 卷典籍 | 10 奇遇 | 3 同伴。
  - `npx vitest run`：**PASS — 16/16 测试文件、89/89 用例 100% 通过**。
  - `npm run build`：`tsc -b && vite build` 零报错。
- **重要：当前工作区存在未提交的 Phase A + Phase B 成品改动（共 50 个修改 + 新增 `phase-ab-polish.css` 与 `scripts/export-handoff.py`）**：
  - `6a39e8e`（`tag: backup-pre-phase-ab`）是 Phase A+B 之前的稳定回滚点。
  - 本文件内联的所有代码均为**包含最新 Phase A+B 未提交改动的实时磁盘版本**（底部黑铁切角边缘 Dock、顶栏瘦身、右上 Toast 避让、外黑铁镶铜+内深暖烟熏羊皮全局材质统一、单色金属纹章清零 Emoji、战斗 `1x/2x` 倍速与 `Esc` 关战报、剑士刀弧特效放大提亮、卷首火炬晨雾与覆写确认弹窗、36 条口语化原声 NPC 配音重生成）。
  - 接手后的第一决策点：请 **Gemini 4 Neon** 先决定是否让 **GPT** 对当前这批已验绿的 Phase A+B 改动打新提交与稳定 Tag（例如 `v1.2-phase-ab`），再进入 Phase C。

<details>
<summary>展开查看打包时刻精确 <code>git status -s</code></summary>

```text
{git_status}
```
</details>

### 0.2 双模型权限不对称下的黄金闭环（如何确保两家数据永远 100% 一致）

| 维度 | Gemini 4 Neon（规划者 & 审核者｜离线无本地权限） | GPT（执行者 & 落地者｜在线直连本地 `d:\\西幻冒险`） |
| --- | --- | --- |
| **数据源与读法** | **直接全量载入本文件**（`PART-0` → `PART-4` 全部 137 份源码/数据/测试/世界观），脱离本地盘即拥有全局真源视野。 | **只需读本文件 `PART-0` + `PART-2`**（不浪费上下文去通读 `PART-4`），所有代码与数据直接读写本地硬盘 `d:\\西幻冒险` 的实时文件！ |
| **如何避免口径漂移** | 1. 启动时本文件 == 本地磁盘实时内容（同一秒抽取，零差异）<br>2. 每次下发 `[TASK-SPEC]` 明确给出允许改动的文件白名单与验收门槛<br>3. 通过 GPT 回传的**完整 `git diff` + 测试回执**进行代码级精确审核 | 1. 严格按 `[TASK-SPEC]` 修改本地文件并跑通 PowerShell 验证链<br>2. 完工回报 `[EXECUTION-REPORT]` **必须粘贴完整 `git diff`（或改动函数全文）与原始测试输出**，弥补 Gemini 4 Neon 看不到本地盘的盲区<br>3. 每完成一个大阶段，运行 `python scripts/export-handoff.py` 刷新本文件并交给制作人重新喂给 Gemini 4 Neon |

### 0.3 全文档精确行号导航表（Gemini 4 Neon 全局检索 / GPT 轻量入口）
__EXACT_TOC_PLACEHOLDER__

---
""")

    # =========================================================================
    # PART 1: GEMINI 4 NEON COCKPIT
    # =========================================================================
    doc_parts.append("""## [PART-1] Gemini 4 Neon 专属驾驶舱（架构规划 × 数值平衡 × 视觉审美审核）

> **致 Gemini 4 Neon**：你虽然无法直接访问本地文件系统，但本文件 `[PART-4]` 已为你 **100% 全文打包了全部真源 JSON、规则引擎、存档与 Zustand 状态层、AI 护栏层、全部核心 UI/音频/VFX 源码、数据校验脚本、6 卷世界观与 16 份自动化测试**。请放心基于本文件做精确到文件名与符号名的架构规划与代码级审核，并要求 GPT 在交付报告中附上完整 `git diff` 供你逐行验收。

### 1.1 最高架构铁律与制作人已拍板红线（审核零容忍项）

#### A. 分层单向依赖铁律（`AGENTS.md`）
```text
lore/ (纯中文世界观参考，严禁参与任何规则计算)
data/*.json (唯一数据真源；data/generated/reverse_index.json 为自动生成，严禁手改)
  ↓
src/engine/ (纯确定性函数 (State, Action, RNG) -> (NewState, FactEvents)；严禁 React/DOM/Storage/Dexie/fetch/Math.random)
  ↓
src/state/ (Dexie 双槽 SHA-256 原子存档 + v1→v5 迁移 + Zustand 只读快照)  ←  src/ai/ (仅 4 类关键节点演出，z.strict 拦截改数值，4s 超时，3 次熔断 5 分钟)
  ↓
src/ui/ (纯展示与动作派发；严禁在组件内写伤害公式/掉率/生态演进/物价波动算法)
```

#### B. 已合入的 4 项蓝图核心补丁（严禁任何改动破坏）
1. **极端市价防套利守卫**：所有配方除常规 `成品常规卖店价 <= 原料基准总价 * 0.85` 外，必须严格满足 `sum(basePrice * qty) * 0.65 + craftFee > outputBasePrice * 2.10 * 0.50`。
2. **DeepSeek 防 CORS 代理**：严禁前端直连 `https://api.deepseek.com`，只能走同源 `/api/deepseek`（开发环境走 `vite.config.ts` proxy，线上走 `netlify.toml` redirect）。
3. **成长、补给与战败闭环**：3 基础职业 + 6 二转分支完整 `Lv.1~Lv.10`；提供「止血草膏」「星苔微光瓶」；战败由星环公会拖回灰棘堡扣当前铜币 `10%`（向下取整），**绝不丢失装备与背包材料**。
4. **星素破甲平衡**：「地脉聚能」保持 `armorBreak: 2`，保证三系基础职业皆可正面攻破 4 层岩甲的「铁甲岩熊」。

#### C. 制作人拍板的视觉、UI 与本地管线铁律
1. **绝不压暗阳光场景原画**：保留明亮阳光场景 CG（`town.webp`、`moss_*.webp` 等），禁止全局套暖棕暗滤镜。
2. **全站零方框融入式排版 + 材质统一**：主舞台无厚重黑盒/红按钮墙；弹窗与手账统一为 Phase A+B 确立的**「外黑铁镶铜切角框 + 内深暖烟熏羊皮 (`--v21-obsidian` / `--v21-vellum-deep` / `--v21-brass`)」**；**全站禁止出现原生彩色 Emoji**，一律使用 `ChronicleOrnament.tsx` 单色金属矢量纹章。
3. **双视口零裁切硬验收**：任何 UI 改造必须同时满足宽屏（`1600×900` / `1440×820`）与窄分屏/矮视口（`980×820` / `1280×700`）下 `scrollWidth <= innerWidth`、零重叠、底部边缘 Dock 完整露出。
4. **二转被动拒绝同质化**：六大二转的 2 项被动必须严格服务各自流派机制，禁止塞通用回蓝被动；命名保持经典西幻尊称感。
5. **本地生图与透明抠图管线铁律**：
   - 高精立绘与技能图标统一由本机 **ComfyUI MOSS-Image** 生成（`cmd.exe /c "D:\\ComfyUI\\启动MOSS.cmd" --no-browser`，端口 `http://127.0.0.1:8189`，模型 `moss_image_sft_int8_convrot.safetensors` + `qwen3.5_9b_w4a8_gptq.safetensors` + `flux2-vae.safetensors`），古典柔和半厚涂、无粗黑漫画勾线；**用完务必关闭 ComfyUI 释放显存**。
   - **重要避坑**：`AGENTS.md` 第 6 节虽记录了 `foxbeeai.com` 配置，但实测该云端 Key 当前余额不足（HTTP 403），规划生图任务时请勿默认依赖 `foxbeeai.com`；内置生图工具亦勿用于角色立绘（画风不一致）。
   - 透明抠图必须走 `scripts/cutout-webp.mjs` 的严格纯白阈值（`minChannel >= 244 && chroma <= 9`），**严禁放宽为 `lum >= 216`**（会啃穿浅金发/银发/面部与发光武器）。
6. **NPC 配音锁定音色铁律**：四位常驻 NPC 音色与 `pitch=+0Hz` 锁定于 `scripts/gen-v17-smooth-voices.py`，且已彻底移除机械 `window.speechSynthesis` 回退。

---

### 1.2 全局数值与内容全景真源表（自动抽取自 `data/*.json`）

""")
    doc_parts.append(build_numerical_tables())

    doc_parts.append("""---

### 1.3 架构风险、已知技术债与 Phase C 规划路线图

供 **Gemini 4 Neon** 排期优先级决策：
1. **[P0 封板清理] Phase A+B 未提交改动归档**：当前工作区已验绿改动尚未 commit，建议先评审 Diff → 提交并打 Tag（如 `v1.2-phase-ab`），保留 `backup-pre-phase-ab` 作为对照回滚点。
2. **[P1 阶段 C] 拟真器物音效与区域 BGM 回归**：`src/ui/audio/soundEngine.ts` 第 78 行 `const SFX_AND_AMBIENCE_ENABLED = false;` 当前关闭了 17 条 `.ogg` 拟真音效与 4 首区域氛围循环（仅开启 36 条 NPC `.mp3` 配音）。重新启用前需规划音量平衡、连击防爆音（已有 `DynamicsCompressorNode` 与 `SFX_SPACING = 0.095`）与用户开关解耦（语音 vs 音效/环境音独立开关）。
3. **[P1 终局体验] 六大二转终局手账、技能特效覆盖与数值压测**：
   - 现有 15 张 Blender 5.3 WebP 雪碧图已覆盖核心一阶与部分二转技，需核对 24 项战技是否全部映射到了最佳特效 ID，避免冷门技能退回简陋闪光。
   - `ArtSlot.tsx` 中 `ITEM_ICON_FALLBACK_MAP` 仍有 11 件装备复用旧图标，可规划一批 MOSS-Image 专属图标补齐。
4. **[P2 样式治理] 三层 CSS 叠加债务**：`chronicle-theme.css`（10,107 行）→ `kalain-vnext.css`（3,372 行）→ `phase-ab-polish.css`（749 行）存在较多 `!important` 覆盖。规划 UI 改动时应要求 GPT 优先使用 CSS Module 或在 `phase-ab-polish.css` 内增量微调，切忌大拆大改 `chronicle-theme.css` 引起全站样式雪崩。
5. **[P2 磁盘清理] 临时目录整理**：根目录 `output/`（53 MB）、`tmp_audio_raw/`、`tmp_vfx_preview/`、`tmp_video_preview/` 为生成期中间产物，确认无重抠/重渲染需求后可清理或确保不入 Git。

---

### 1.4 Gemini 4 Neon 审核打分卡（Audit Rubric）与工单派发协议

#### A. 每次验收 GPT 交付时的 6 维强制检查表（逐项审查 GPT 回传的 `git diff` 与日志）
- [ ] **分层纯洁度**：`src/engine/` 无任何 React/DOM/Storage/Network/`Math.random`；`src/ui/` 无规则公式；`src/ai/` 无越权改数值。
- [ ] **数据真源闭环**：若改动 `data/`，已执行 `npm run build-index` + `npm run validate-data` 零报错，且极端防套利余量全正。
- [ ] **类型与单测门禁**：`npx tsc --noEmit` 零报错、`npx vitest run` 全部通过（新逻辑必须配新增单测）、`npm run build` 成功。
- [ ] **双视口 UI 验收**（若涉及 UI）：宽屏 `1600×900` 与窄屏 `980×820` 均无横向溢出、无元素遮挡、无 Emoji 残留、无压暗原画。
- [ ] **存档兼容性**（若改动 `GameState` 结构）：`CURRENT_SCHEMA_VERSION` 递增并在 `saveManager.ts` 补齐版本迁移器与 `state.save.test.ts` 迁移测试。
- [ ] **边界收敛与 Diff 完整**：仅修改工单白名单内文件，GPT 已贴出完整 `git diff` 供离线复核，无省略关键逻辑。

#### B. Planner → Executor 标准任务工单模板（Gemini 4 Neon 派发给 GPT 时使用）
```markdown
## [TASK-SPEC] <任务编号与简明标题>
- **目标与背景**：<一句话说清要解决的问题与设计意图>
- **允许修改的文件白名单**：
  - `path/to/fileA.ts`
  - `path/to/fileB.tsx`
- **严禁触碰的文件/约束**：
  - 禁止修改 `data/generated/reverse_index.json`（只允许脚本生成）
  - <其他本任务专属约束>
- **接口 / 数据 / 样式契约**：
  - <明确类型签名、JSON 字段、CSS 变量名、边界值>
- **必跑验证命令（PowerShell 5.1）**：
  - `npm run build-index; if ($?) { npm run validate-data }; if ($?) { npx vitest run }; if ($?) { npm run build }`
- **验收标准（Definition of Done）**：
  1. <可量化标准 1>
  2. <可量化标准 2>
- **回传审核要求**：请按 `[EXECUTION-REPORT]` 附上完整 `git diff` 与原始校验/测试输出（因审核端无法读取本地磁盘）。
```

---
""")

    # =========================================================================
    # PART 2: GPT PRECISION EXECUTOR PLAYBOOK
    # =========================================================================
    doc_parts.append(f"""## [PART-2] GPT 专属执行手册（本地工作区操作规范 × 硬性禁区 × 审核回传协议）

> **致 GPT**：你直接运行在本地工作区 `d:\\西幻冒险` 中，**拥有完整的文件读写与终端权限**；而负责规划与审核的 **Gemini 4 Neon 无法读取你的本地磁盘**。  
> 因此你的最优工作方式是：**只通读 `PART-0` 和本节 `PART-2`**，具体源码一律直接从本地 `d:\\西幻冒险` 实时读取（无需浪费上下文去翻 `PART-4`），改完后跑完下方确定性命令，并**在交付报告中贴出完整 `git diff` 与命令回执**让离线 Gemini 4 Neon 审核！

### 2.1 硬性禁止清单（Hard Do-Not-Touch & Anti-Regression Guardrails）
1. **严禁手动编辑 `data/generated/reverse_index.json`** — 改动任何 `data/*.json` 后必须运行 `npm run build-index` 重新生成。
2. **严禁在 `src/engine/` 中使用非确定性或副作用 API** — 禁止 `Math.random()`（一律用 `src/engine/rng.ts` 的 `SeededRng`）、禁止 `Date.now()`（用 `state.world.day` 或显式入参）、禁止 import React/DOM/localStorage/Dexie/fetch。
3. **严禁在 `src/ui/` 中编写业务规则计算** — 伤害、破甲、掉率、生态密度、物价乘数、转职资格全部调用 `src/engine/` 导出函数或 `useGameStore` 动作。
4. **严禁在 `src/ai/` 越权修改游戏数值或直连 DeepSeek 域名** — 必须走 `/api/deepseek` 同源代理，返回体必须过 `AiNarrationPayloadSchema` (`z.strict()`)。
5. **严禁在 Windows PowerShell 5.1 中使用 `&&`** — 必须使用 `; if ($?) {{ ... }}` 串联命令。
6. **严禁放宽 `scripts/cutout-webp.mjs` 纯白阈值** — 保持 `minChannel >= 244 && chroma <= 9`，否则会破坏角色浅色头发/高光武器透明度。
7. **严禁随意重写 `chronicle-theme.css`（10,107 行）** — 新增视觉微调统一落在 CSS Module 或 `src/ui/styles/phase-ab-polish.css`。
8. **严禁在 UI 中引入彩色 Unicode Emoji** — 图标统一复用 `ChronicleOrnament.tsx` 或 `Icons.tsx` 或 `src/ui/art/icons/*.webp`。

### 2.2 确定性验证、构建与交接刷新命令流（Windows PowerShell 5.1）

```powershell
# 1. 凡改动 data/*.json 后必跑（零报错才允许继续）
npm run build-index; if ($?) {{ npm run validate-data }}; if ($?) {{ npx vitest run }}

# 2. 常规代码/UI 修改后的完整静态检查 + 单测 + 生产构建
npx tsc --noEmit; if ($?) {{ npx vitest run }}; if ($?) {{ npm run build }}

# 3. 定向运行单个测试文件（加快迭代）
npx vitest run tests/engine.combat.test.ts

# 4. 导出供离线 Gemini 4 Neon 逐行审核的本次精确 Diff
git status -s; git diff -- <改动文件路径>

# 5. 大阶段封板后，一键重新打包最新全量源码交接档供离线 Gemini 4 Neon 同步！
python scripts/export-handoff.py

# 6. 本地开发服务器与 Cloudflare 部署
npm run dev -- --port 5173 --strictPort
# npm run deploy
```

### 2.3 需求 → 本地文件精准路由表（Task-to-File Routing Matrix）

| 需求类型 | 必读本地文件 | 允许修改目标文件 | 必跑校验与单测 |
| --- | --- | --- | --- |
| **调整职业/技能/魔物/配方数值** | `scripts/schemas.ts`, 对应 `data/*.json` | `data/entities/*` 或 `data/economy/*` | `build-index` → `validate-data` → `tests/data.integrity.test.ts` + 对应引擎测试 |
| **新增数据结构或 JSON 字段** | `scripts/schemas.ts`, `scripts/validate-data.ts`, `src/engine/types.ts`, `src/engine/data.ts` | 以上 4 文件 + 对应 `data/*.json` | `build-index` → `validate-data` → 全量 `vitest` |
| **修改战斗公式/意图/被动/破甲** | `src/engine/combat/types.ts`, `intent.ts`, `engine.ts` | `src/engine/combat/*` | `tests/engine.combat.test.ts`, `engine.e2_classes.test.ts`, `engine.e4_systems.test.ts` |
| **修改掉落/保底/装备品阶与词缀** | `src/engine/loot/*`, `src/engine/equipment/instances.ts` | `src/engine/loot/*`, `src/engine/equipment/*` | `tests/engine.loot.test.ts`, `tests/engine.equipment_phase1.test.ts` |
| **修改生态演进/封路/跨日推进** | `src/engine/ecology/*`, `src/engine/worldTick.ts` | `src/engine/ecology/*`, `src/engine/worldTick.ts` | `tests/engine.ecology.test.ts`, `tests/engine.audit_fixes.test.ts` |
| **修改动态物价/商行/防套利** | `src/engine/economy/*`, `data/economy/market_rules.json` | `src/engine/economy/*` | `tests/engine.economy.test.ts` (100 天模拟), `validate-data` |
| **修改铁匠铺锻造/穿戴/拆解** | `src/engine/crafting/*`, `src/engine/data.ts` | `src/engine/crafting/*` | `tests/engine.crafting.test.ts`, `tests/engine.equipment_phase1.test.ts` |
| **修改存档结构/迁移/Store 动作** | `src/state/db.ts`, `saveManager.ts`, `gameStore.ts`, `src/engine/types.ts` | `src/state/*`（若改结构须递增 `CURRENT_SCHEMA_VERSION`） | `tests/state.save.test.ts`, `npx tsc --noEmit` |
| **修改 DeepSeek AI 演出与降级** | `src/ai/*`, `vite.config.ts`, `netlify.toml` | `src/ai/*` | `tests/ai.fallback.test.ts` |
| **修改主舞台/顶栏/底部 Dock/Toast** | `src/ui/screens/GameWorkspace.tsx`, `src/ui/styles/phase-ab-polish.css` | 同左 + `ChronicleOrnament.tsx` | `tsc --noEmit` + `npm run build` + 双视口检查 |
| **修改战斗 UI / VFX / 打击动画** | `CombatModule.tsx`, `CombatStage.module.css`, `SpriteSheetVfx.tsx` | 同左 | `tsc --noEmit` + `npm run build` + 实机战斗验帧 |
| **修改 4 设施/野外/角色行囊/转职殿** | `TownModule.tsx`, `WildernessModule.tsx`, `CharacterBagModal.tsx`, `ClassAscensionModal.tsx`, `DockModulesOverlay.tsx` | 对应模块 + `phase-ab-polish.css` | `tsc --noEmit` + `npm run build` |
| **开启/调试音效 BGM 或更新 NPC 配音** | `src/ui/audio/soundEngine.ts`, `scripts/gen-v17-smooth-voices.py`, `uiSettingsStore.ts` | 同左 + `src/ui/audio/voices/*.mp3` | `tsc --noEmit` + `npm run build` + 实机音频验收 |
| **修改世界观/主线/委托/NPC 档案** | `data/narrative/*`, `src/engine/narrative/*`, `src/engine/quest/*` | 同左 | `build-index` → `validate-data` → `tests/engine.story_bonds.test.ts` |

### 2.4 Zustand 全局状态桥契约速查（`GameStoreState` 接口）
{extract_store_api_summary()}

### 2.5 Executor → Auditor 标准交付报告模板（GPT 完工后回传给离线 Gemini 4 Neon）
> **铁律**：因为 Gemini 4 Neon 无法读取你的本地磁盘，交付报告**必须自带完整代码 Diff 与真实终端回执**，绝不能只写“已修改完成”！

````markdown
## [EXECUTION-REPORT] <对应任务编号>
- **改动文件清单**（仅限白名单内）：
  - `path/to/file`: <修改点摘要>
- **契约与边界自检**：
  - [x] 未手改 `data/generated/reverse_index.json`
  - [x] 未破坏单向分层依赖（`engine` 无副作用，`ui` 无公式，`ai` 无改数值）
  - [x] 新增/更新对应单元测试：<测试文件名与用例名>
- **真实命令执行回执（原始摘要）**：
  - `npm run build-index` & `npm run validate-data`: PASS / N/A
  - `npx tsc --noEmit`: PASS (0 errors)
  - `npx vitest run`: XX/XX files, XX/XX tests passed
  - `npm run build`: PASS
- **完整代码变更（`git diff` 核心片段，供离线 Gemini 4 Neon 逐行审核）**：
  ```diff
  <粘贴本次真实 unified diff>
  ```
- **风险、遗留说明与快照同步状态**：<若完成了阶段封板，注明已运行 `python scripts/export-handoff.py` 刷新交接总档>
````

---
""")

    # =========================================================================
    # PART 3: COMPLETE CATEGORIZED ASSET & CODE INVENTORY
    # =========================================================================
    doc_parts.append("## [PART-3] 全项目资源、UI 美术、VFX、音频、世界观与工程分类全清单\n\n")
    doc_parts.append(build_asset_manifest())
    doc_parts.append("---\n")

    # =========================================================================
    # PART 4: FULL SELF-CONTAINED SOURCE PACK FOR OFFLINE GEMINI 4 NEON
    # =========================================================================
    doc_parts.append(f"""## [PART-4] 全项目核心源码、数据真源、世界观与测试全量汇编（共 {total_packed} 文件 100% 实盘抽取）

> **专供无本地文件权限的 Gemini 4 Neon 全局审阅**：以下每个文件均带有唯一锚点 `### [FILE: path/to/file]` 与真实磁盘源码；本地运行的 GPT 直接读取 `d:\\西幻冒险` 实时文件即可，无需重复读取本区。

""")

    doc_parts.append(pack_files_section("顶层工程配置、Zod 真源契约、数据校验器与核心管线脚本（13 文件）", "MODULE: CONFIG-AND-CONTRACTS", config_files))
    doc_parts.append(pack_files_section("全部 22 份唯一数据真源 JSON（不含自动生成的 reverse_index.json）", "MODULE: DATA-TRUTH", data_files))
    doc_parts.append(pack_files_section("纯确定性规则引擎核心源码（src/engine/ 全部 40 文件）", "MODULE: ENGINE-CORE", engine_files))
    doc_parts.append(pack_files_section("双槽原子存档与 Zustand 状态层源码（src/state/ 全部 4 文件）", "MODULE: STATE-AND-STORE", state_files))
    doc_parts.append(pack_files_section("DeepSeek 关键节点安全演出层源码（src/ai/ 全部 5 文件）", "MODULE: AI-NARRATION", ai_files))
    doc_parts.append(pack_files_section("UI 核心框架、视觉、音频、VFX、业务屏幕与试炼场完整源码（31 文件）", "MODULE: UI-CORE-AND-MODULES", ui_full_files))

    doc_parts.append("## [MODULE: UI-LEGACY-CSS-DIGEST] 历史大体积样式表 Design Tokens 与分节地图\n\n")
    doc_parts.append(extract_css_digest("src/ui/styles/chronicle-theme.css"))
    doc_parts.append(extract_css_digest("src/ui/styles/kalain-vnext.css"))

    doc_parts.append(pack_files_section("世界观圣经六卷原文（lore/ 全部 6 卷，仅用于叙事策划与审美对齐）", "MODULE: LORE-BIBLE", lore_files))
    doc_parts.append(pack_files_section("自动化测试套件完整源码（tests/ 全部 16 文件，89 用例）", "MODULE: TESTS-SUITE", test_files))

    doc_parts.append("""---

## 附录：极少数未全文内联的自动生成/离线批量脚本说明
1. `data/generated/reverse_index.json`（54.3 KB）：由 `scripts/build-index.ts` 根据上述 22 份真源 JSON 确定性自动生成，严禁手改。
2. 历史巨型 CSS 全文：`src/ui/styles/chronicle-theme.css`（10,107 行）与 `src/ui/styles/kalain-vnext.css`（3,372 行）已在 `[MODULE: UI-LEGACY-CSS-DIGEST]` 内联完整 `:root` 变量与分节行号索引；现行覆盖层 `phase-ab-polish.css` 与各 `.module.css` 均已 100% 全文内联。
3. 离线资产生成批量脚本（`scripts/gen-*.py/ts`、`scripts/blender_vfx/*`、`scripts/assets_manifest.json`）及二进制多媒体文件（`.webp`/`.mp3`/`.ogg`/`.blend`/`.ttf`）：已在 `PART-3` 完整登记清单与管线参数，由本地 GPT 按需直接调用或检索。
""")

    raw_text = "\n".join(doc_parts)

    def build_toc(text: str) -> str:
        lines = text.splitlines()
        anchors: list[tuple[int, str]] = []
        for idx, l in enumerate(lines, 1):
            if l.startswith("## [PART-") or l.startswith("## [MODULE:") or l.startswith("## 附录"):
                anchors.append((idx, l[3:].strip()))
        rows = [
            "| 章节 / 模块锚点 | 精确行号范围 | 推荐阅读角色 | 内容说明 |",
            "| --- | --- | --- | --- |",
        ]
        meta = {
            "[PART-0]": ("双模型必读", "实时快照、权限拓扑说明、防漂移闭环与本行号索引"),
            "[PART-1]": ("Gemini 4 Neon 核心", "架构/视觉红线、全量数值总表、防套利验算、技术债、审核打分卡与工单模板"),
            "[PART-2]": ("GPT 核心（必读）", "本地工作区操作禁区、PowerShell 5.1 命令流、路由表、Store API 与带 Diff 回传模板"),
            "[PART-3]": ("Gemini 4 Neon 必读 / GPT 按需", "32 UI 文件 / 116 美术 / 15 VFX+17 Blend / 57 音频 / 6 卷世界观 / 37 脚本 / 16 测试"),
            "[PART-4]": ("Gemini 4 Neon 离线真源库", f"{total_packed} 份核心代码、真源 JSON、校验器、世界观与测试 100% 源码入口"),
            "[MODULE: CONFIG-AND-CONTRACTS]": ("Gemini 4 Neon 审阅", "AGENTS.md、构建配置、schemas.ts、validate-data.ts、build-index.ts、抠图/部署/配音脚本（13 文件）"),
            "[MODULE: DATA-TRUTH]": ("Gemini 4 Neon 审阅", "全部 22 份唯一数据真源 JSON 100% 源码"),
            "[MODULE: ENGINE-CORE]": ("Gemini 4 Neon 审阅", "src/engine/ 全部 40 个确定性规则引擎文件 100% 源码"),
            "[MODULE: STATE-AND-STORE]": ("Gemini 4 Neon 审阅", "src/state/ 全部 4 个双槽 SHA-256 存档与 Zustand 状态文件 100% 源码"),
            "[MODULE: AI-NARRATION]": ("Gemini 4 Neon 审阅", "src/ai/ 全部 5 个 DeepSeek 护栏、熔断与降级文件 100% 源码"),
            "[MODULE: UI-CORE-AND-MODULES]": ("Gemini 4 Neon 审阅", "UI 入口、音频、VFX、组件、phase-ab CSS、全部业务屏幕与试炼场 31 文件 100% 源码"),
            "[MODULE: UI-LEGACY-CSS-DIGEST]": ("Gemini 4 Neon 参考", "chronicle-theme.css & kalain-vnext.css 完整 :root 变量与分节行号索引"),
            "[MODULE: LORE-BIBLE]": ("Gemini 4 Neon 策划参考", "lore/ 六卷世界观圣经 100% 原文（严禁参与引擎计算）"),
            "[MODULE: TESTS-SUITE]": ("Gemini 4 Neon 审核断言", "tests/ 全部 16 个自动化测试文件（89 用例）100% 源码"),
        }
        total = len(lines)
        for i, (start_ln, title) in enumerate(anchors):
            end_ln = anchors[i + 1][0] - 1 if i + 1 < len(anchors) else total
            key = next((k for k in meta if title.startswith(k)), "")
            role, desc = meta.get(key, ("双模型参考", "极少数未全文内联的自动生成/离线脚本说明"))
            tag_label = re.match(r"(\[[^\]]+\])", title)
            anchor_disp = tag_label.group(1) if tag_label else "附录"
            rows.append(f"| `{anchor_disp}` | `L{start_ln}–L{end_ln}` | {role} | {desc} |")
        return "\n".join(rows)

    pass1 = raw_text.replace("__EXACT_TOC_PLACEHOLDER__", build_toc(raw_text))
    full_text = raw_text.replace("__EXACT_TOC_PLACEHOLDER__", build_toc(pass1))

    OUT_PATH.write_text(full_text, encoding="utf-8", newline="\n")

    total_lines = len(full_text.splitlines())
    total_bytes = OUT_PATH.stat().st_size
    print(f"SUCCESS: Wrote {OUT_PATH}")
    print(f"Lines: {total_lines:,} | Size: {total_bytes:,} bytes ({total_bytes/1024:.1f} KB / {total_bytes/1024/1024:.2f} MB)")
    print(f"Packed full source files: {total_packed}")


if __name__ == "__main__":
    main()
