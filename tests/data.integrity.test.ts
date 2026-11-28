import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildReverseIndex, type ReverseIndexDocument } from '../scripts/build-index.ts';
import type { MaterialData, NodeData, RawDataBundle, RecipeData } from '../scripts/schemas.ts';
import {
  formatValidationReport,
  loadRawDataFromDir,
  validateDataBundle,
  validateDataDirectory,
} from '../scripts/validate-data.ts';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(projectRoot, 'data');

function cloneRawBundle(): RawDataBundle {
  const { rawBundle, parseIssues } = loadRawDataFromDir(dataDir);
  expect(parseIssues).toHaveLength(0);
  return structuredClone(rawBundle);
}

describe('M1 数据真源完整性与护栏校验', () => {
  it('真实 data/ 目录应全量通过 Zod、5 项完整性与极端市价防套利校验', () => {
    const result = validateDataDirectory(dataDir);
    if (!result.ok) {
      throw new Error(formatValidationReport(result));
    }

    expect(result.ok).toBe(true);
    expect(result.issues).toHaveLength(0);
    expect(result.summary).toEqual({
      regions: 4,
      nodes: 10,
      edges: 9,
      monsters: 11,
      skills: 24,
      classes: 9,
      materials: 19,
      consumables: 2,
      recipes: 23,
      factions: 6,
      quests: 10,
      npcs: 6,
      storyChapters: 5,
      wildEvents: 10,
      companions: 3,
      worldCodex: 6,
    });
  });

  it('已落实 4 项蓝图补丁（成长表、消耗品、战败惩罚、星素学徒地脉聚能破甲=2）', () => {
    const result = validateDataDirectory(dataDir);
    expect(result.ok).toBe(true);
    const bundle = result.bundle!;

    // 1. 三个基础职业均有完整的 Lv.1 ~ Lv.10 属性成长表
    const tier1Classes = bundle.classes.filter((c) => c.tier === 1);
    expect(tier1Classes).toHaveLength(3);
    for (const cls of tier1Classes) {
      expect(cls.levelGrowth.map((g) => g.level)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    }

    // 2. 星素学徒「地脉聚能」破甲层数调整为 2
    const leyline = bundle.skills.find((s) => s.id === 'skill_leyline_converge');
    expect(leyline).toBeDefined();
    expect(leyline?.armorBreak).toBe(2);

    // 3. 两种基础野外消耗品均已配置
    const consumableIds = bundle.consumables.map((c) => c.id);
    expect(consumableIds).toContain('cons_hemostatic_salve');
    expect(consumableIds).toContain('cons_starmoss_vial');

    // 4. 战败惩罚明确：星环公会拖回灰棘堡，扣 10% 铜币，不丢装备与背包材料
    expect(bundle.combatRules.combatMode).toBe('TURN_BASED_WITH_INTENT_PREVIEW');
    expect(bundle.combatRules.defeatPenalty.rescueFactionId).toBe('faction_astral_ring');
    expect(bundle.combatRules.defeatPenalty.returnNodeId).toBe('town_greythorn');
    expect(bundle.combatRules.defeatPenalty.copperLossRatio).toBe(0.1);
    expect(bundle.combatRules.defeatPenalty.loseEquipment).toBe(false);
    expect(bundle.combatRules.defeatPenalty.loseInventoryMaterials).toBe(false);
  });

  it('生成的 data/generated/reverse_index.json 应与数据真源保持完全同步且支持材料全量反查', () => {
    const result = validateDataDirectory(dataDir);
    expect(result.ok).toBe(true);
    const expectedIndex = buildReverseIndex(result.bundle!);

    const generatedPath = path.join(dataDir, 'generated', 'reverse_index.json');
    expect(fs.existsSync(generatedPath)).toBe(true);
    const diskIndex = JSON.parse(fs.readFileSync(generatedPath, 'utf-8')) as ReverseIndexDocument;
    expect(diskIndex).toEqual(expectedIndex);

    // 抽查反查：赤铁粗矿（采集 + 魔物 Slot A/B；用于熔炼与赤铁长剑）
    const rawIron = diskIndex.materials['mat_raw_red_iron'];
    expect(rawIron).toBeDefined();
    expect(rawIron.originRegionName).toBe('赤铁矿谷');
    expect(rawIron.sources.gatherNodes.length).toBeGreaterThanOrEqual(2);
    expect(rawIron.sources.monsters.some((m) => m.monsterId === 'mon_ore_mole' && m.slot === 'A')).toBe(
      true,
    );
    expect(rawIron.usages.recipes.some((r) => r.recipeId === 'recipe_smelt_refined_iron_ingot')).toBe(
      true,
    );

    // 抽查反查：古代锻炉残片（铁甲岩熊 Slot C + 竖井采集；用于铁砧委托与二转考核）
    const forgeShard = diskIndex.materials['mat_ancient_forge_shard'];
    expect(forgeShard).toBeDefined();
    expect(forgeShard.sources.monsters.some((m) => m.monsterId === 'mon_ironclad_bear' && m.slot === 'C')).toBe(
      true,
    );
    expect(forgeShard.usages.quests.some((q) => q.questId === 'quest_ancient_forge_recovery')).toBe(true);
    expect(forgeShard.usages.promotions.some((p) => p.classId === 'class_vanguard_knight')).toBe(true);
  });

  it('【反向测试 1】把配方中的材料 ID 改错一个字时，必须立即触发死链红字报错', () => {
    const mutated = cloneRawBundle();
    const recipes = mutated.recipes as RecipeData[];
    const swordRecipe = recipes.find((r) => r.id === 'recipe_red_iron_longsword');
    expect(swordRecipe).toBeDefined();
    swordRecipe!.ingredients[0].materialId = 'mat_refined_iron_ingot_TYPO';

    const { rawTexts } = loadRawDataFromDir(dataDir);
    const result = validateDataBundle(mutated, rawTexts);

    expect(result.ok).toBe(false);
    const deadLinkIssue = result.issues.find(
      (i) => i.category === 'DEAD_LINK' && i.entityId === 'recipe_red_iron_longsword',
    );
    expect(deadLinkIssue).toBeDefined();
    expect(deadLinkIssue?.file).toBe('data/economy/recipes.json');
    expect(deadLinkIssue?.message).toContain('mat_refined_iron_ingot_TYPO');
  });

  it('【反向测试 2】压低「3 赤铁粗矿 → 1 精炼铁锭」熔炼手工费制造套利时，必须触发极端市价防刷钱报错', () => {
    const mutated = cloneRawBundle();
    const recipes = mutated.recipes as RecipeData[];
    const smeltRecipe = recipes.find((r) => r.id === 'recipe_smelt_refined_iron_ingot');
    expect(smeltRecipe).toBeDefined();
    // 最低市价买 3 赤铁粗矿 = 60 * 0.65 = 39；若手工费降到 10，总成本 49 < 最高市价卖精炼铁锭 75 * 2.10 * 0.50 = 78.75
    smeltRecipe!.craftFee = 10;

    const result = validateDataBundle(mutated);

    expect(result.ok).toBe(false);
    const arbIssue = result.issues.find(
      (i) => i.category === 'ANTI_ARBITRAGE' && i.entityId === 'recipe_smelt_refined_iron_ingot',
    );
    expect(arbIssue).toBeDefined();
    expect(arbIssue?.file).toBe('data/economy/recipes.json');
    expect(arbIssue?.message).toContain('极端市价防套利失败');
  });

  it('【反向测试 3】抬高装备卖店价构成套利时，必须同时拦截基准防倒挂与极端市价防套利', () => {
    const mutated = cloneRawBundle();
    const recipes = mutated.recipes as RecipeData[];
    const leatherRecipe = recipes.find((r) => r.id === 'recipe_moss_shell_leather');
    expect(leatherRecipe).toBeDefined();
    if (leatherRecipe!.output.kind === 'EQUIPMENT') {
      leatherRecipe!.output.basePrice = 300;
      leatherRecipe!.output.sellPrice = 150;
    }

    const result = validateDataBundle(mutated);

    expect(result.ok).toBe(false);
    const arbIssues = result.issues.filter(
      (i) => i.category === 'ANTI_ARBITRAGE' && i.entityId === 'recipe_moss_shell_leather',
    );
    expect(arbIssues.length).toBeGreaterThanOrEqual(2);
  });

  it('【反向测试 4】新增有来源但无任何用途的孤儿材料时，必须触发孤儿材料报错', () => {
    const mutated = cloneRawBundle();
    const materials = mutated.materials as MaterialData[];
    const nodes = mutated.nodes as NodeData[];

    materials.push({
      id: 'mat_useless_pebble',
      name: '无用碎石',
      rarity: 'COMMON',
      rarityLabel: '凡品',
      cycle: '日产',
      basePrice: 12,
      originRegionId: 'region_moss_trail',
      tradeGood: false,
      enchantReagent: false,
      description: '用于反向单测的孤儿材料。',
    });
    nodes[1].gatherSources.push({
      materialId: 'mat_useless_pebble',
      minQty: 1,
      maxQty: 1,
      baseChance: 0.5,
      cycle: '日产',
    });

    const result = validateDataBundle(mutated);

    expect(result.ok).toBe(false);
    const orphanIssue = result.issues.find(
      (i) => i.category === 'ORPHAN_MATERIAL' && i.entityId === 'mat_useless_pebble',
    );
    expect(orphanIssue).toBeDefined();
    expect(orphanIssue?.file).toBe('data/economy/materials.json');
  });
});
