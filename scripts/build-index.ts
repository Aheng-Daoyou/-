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
