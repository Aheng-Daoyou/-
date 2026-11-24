import classesRaw from '../../data/entities/classes.json';
import combatRulesRaw from '../../data/entities/combat_rules.json';
import monstersRaw from '../../data/entities/monsters.json';
import skillsRaw from '../../data/entities/skills.json';
import consumablesRaw from '../../data/economy/consumables.json';
import materialsRaw from '../../data/economy/materials.json';
import recipesRaw from '../../data/economy/recipes.json';
import type {
  CharacterClassData,
  CombatRulesData,
  ComputedPlayerStats,
  ConsumableData,
  EquipmentData,
  EquipmentSlot,
  MaterialData,
  MonsterData,
  SkillData,
} from './types.ts';

export const CLASSES_DATA: readonly CharacterClassData[] = classesRaw as CharacterClassData[];
export const SKILLS_DATA: readonly SkillData[] = skillsRaw as SkillData[];
export const MONSTERS_DATA: readonly MonsterData[] = monstersRaw as MonsterData[];
export const COMBAT_RULES_DATA: CombatRulesData = combatRulesRaw as CombatRulesData;
export const CONSUMABLES_DATA: readonly ConsumableData[] = consumablesRaw as ConsumableData[];
export const MATERIALS_DATA: readonly MaterialData[] = materialsRaw as MaterialData[];

interface RawRecipe {
  readonly output:
    | ({ readonly kind: 'EQUIPMENT' } & EquipmentData)
    | { readonly kind: 'MATERIAL' }
    | { readonly kind: 'CONSUMABLE' };
}

export const EQUIPMENT_DATA: readonly EquipmentData[] = (recipesRaw as RawRecipe[])
  .filter(
    (recipe): recipe is { readonly output: { readonly kind: 'EQUIPMENT' } & EquipmentData } =>
      recipe.output.kind === 'EQUIPMENT',
  )
  .map((recipe) => {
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
const equipmentById = new Map<string, EquipmentData>(EQUIPMENT_DATA.map((e) => [e.itemId, e]));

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

export function getEquipmentById(equipmentId: string): EquipmentData {
  const found = equipmentById.get(equipmentId);
  if (!found) {
    throw new Error(`Unknown equipmentId: ${equipmentId}`);
  }
  return found;
}

export function getClassSkills(classId: string): readonly SkillData[] {
  const cls = getClassById(classId);
  return cls.skillIds.map((id) => getSkillById(id));
}

export function isEquipmentAllowedForClass(equipment: EquipmentData, classId: string): boolean {
  return equipment.allowedClasses.includes(classId);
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
  const growthSource =
    cls.levelGrowth.length > 0
      ? cls
      : cls.parentClassId
        ? getClassById(cls.parentClassId)
        : cls;

  const clampedLevel = Math.max(
    1,
    Math.min(
      growthSource.levelGrowth[growthSource.levelGrowth.length - 1]?.level ?? 1,
      Math.floor(level),
    ),
  );
  const growth =
    growthSource.levelGrowth.find((g) => g.level === clampedLevel) ?? growthSource.levelGrowth[0];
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
