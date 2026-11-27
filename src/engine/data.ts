import classesRaw from '../../data/entities/classes.json';
import combatRulesRaw from '../../data/entities/combat_rules.json';
import companionsRaw from '../../data/entities/companions.json';
import monstersRaw from '../../data/entities/monsters.json';
import skillsRaw from '../../data/entities/skills.json';
import consumablesRaw from '../../data/economy/consumables.json';
import marketRulesRaw from '../../data/economy/market_rules.json';
import materialsRaw from '../../data/economy/materials.json';
import recipesRaw from '../../data/economy/recipes.json';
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
  CombatRulesData,
  CompanionData,
  ComputedPlayerStats,
  ConsumableData,
  EdgeData,
  EquipmentData,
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
  RecipeData,
  RegionData,
  ReverseIndexData,
  SkillData,
  StoryChapterData,
  WildEventData,
  WorldCodexVolumeData,
} from './types.ts';

export const CURRENT_SCHEMA_VERSION = 4;

export const CLASSES_DATA: readonly CharacterClassData[] = classesRaw as CharacterClassData[];
export const SKILLS_DATA: readonly SkillData[] = skillsRaw as SkillData[];
export const MONSTERS_DATA: readonly MonsterData[] = monstersRaw as MonsterData[];
export const COMBAT_RULES_DATA: CombatRulesData = combatRulesRaw as CombatRulesData;
export const CONSUMABLES_DATA: readonly ConsumableData[] = consumablesRaw as ConsumableData[];
export const MATERIALS_DATA: readonly MaterialData[] = materialsRaw as MaterialData[];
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

export const EQUIPMENT_DATA: readonly EquipmentData[] = RECIPES_DATA.filter(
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

/**
 * 纯函数计算指定职业、等级与穿戴装备后的完整战斗属性。
 * 自动按部位去重并过滤该职业不可穿戴的装备。
 */
export function computePlayerStats(
  classId: string,
  level: number,
  equippedIds: readonly string[] = [],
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
  let etherRegenPerTurn = 0;

  const slotMap = new Map<EquipmentSlot, EquipmentData>();
  for (const equipId of equippedIds) {
    const equip = equipmentById.get(equipId);
    if (!equip) {
      continue;
    }
    if (!isEquipmentAllowedForClass(equip, classId)) {
      continue;
    }
    slotMap.set(equip.slot, equip);
  }

  const equippedItems = Array.from(slotMap.values());
  const affixIds: string[] = [];

  for (const equip of equippedItems) {
    maxHp += equip.stats.maxHp ?? 0;
    atk += equip.stats.atk ?? 0;
    matk += equip.stats.matk ?? 0;
    def += equip.stats.def ?? 0;
    spd += equip.stats.spd ?? 0;
    etherRegenPerTurn += equip.stats.etherRegenPerTurn ?? 0;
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
    affixIds,
    passives: cls.passives,
  };
}
