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
  const { atk = 0, matk = 0 } = template.stats;
  const excludedAttackStat = template.slot !== 'WEAPON' ? null
    : matk > 0 && atk === 0 ? 'atk'
    : atk > 0 && matk === 0 ? 'matk'
    : null;
  const availablePool = EQUIPMENT_AFFIXES_DATA.filter((affix) =>
    affix.allowedSlots.includes(template.slot) && affix.statKey !== excludedAttackStat,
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
  const shift = Math.max(0, Math.round(fineAffixBonusChance * 100));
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

function getRegionalEquipmentRewardPool(
  regionId: string,
  maxAllowedTier?: EquipmentInstance['tier'],
): readonly EquipmentData[] {
  const regionTier = getRegionEquipmentTier(regionId);
  const effectiveTier =
    maxAllowedTier !== undefined && maxAllowedTier < regionTier ? maxAllowedTier : regionTier;
  const pool = getDropPoolTemplatesForTier(effectiveTier);
  // 目标阶位没有模板时，通用池的回退也不能越过已生效的上限。
  return maxAllowedTier === undefined
    ? pool
    : pool.filter((item) => getEquipmentTemplateTier(item.itemId) <= effectiveTier);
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
    readonly maxAllowedTier?: EquipmentInstance['tier'];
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

  const pool = getRegionalEquipmentRewardPool(monster.regionId, options.maxAllowedTier);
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
    readonly maxAllowedTier?: EquipmentInstance['tier'];
    readonly playerClassId: string;
    readonly instanceId: string;
  },
  rng: RngState,
): readonly [EquipmentInstance, RngState] {
  const pool = getRegionalEquipmentRewardPool(params.regionId, params.maxAllowedTier);
  if (pool.length === 0) {
    throw new Error(`区域「${params.regionId}」没有符合阶位上限的宝箱装备模板。`);
  }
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
  const occupied = new Set([...Object.keys(nextMap), ...nextBagIds]);
  const incomingIds = new Set(newInstances.map((instance) => instance.instanceId));
  let nextSeq = Math.max(nextSeqOverride ?? 0, allocateNextEquipmentSeq(player));
  for (const instance of newInstances) {
    let instanceId = instance.instanceId;
    if (occupied.has(instanceId)) {
      do {
        instanceId = makeEquipmentInstanceId(nextSeq++);
      } while (occupied.has(instanceId) || incomingIds.has(instanceId));
    }
    occupied.add(instanceId);
    nextMap[instanceId] = instanceId === instance.instanceId ? instance : { ...instance, instanceId };
    nextBagIds.push(instanceId);
  }
  nextSeq = allocateNextEquipmentSeq({
    nextEquipmentSeq: Math.max(nextSeq, (player.nextEquipmentSeq ?? 1) + newInstances.length),
    equipmentInstances: nextMap,
  });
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
  const equippedInstances = { ...player.equippedInstances };
  let mutated = false;
  for (const slot of ['WEAPON', 'ARMOR', 'ACCESSORY'] as const) {
    const templateId = player.equipped[slot];
    if (!equippedInstances[slot] && templateId && hasEquipment(templateId) && getEquipmentById(templateId).slot === slot) {
      const instanceId = makeEquipmentInstanceId(seq++);
      instances[instanceId] = createFixedEquipmentInstance({ instanceId, templateId, rarity: 'COMMON', source: 'MIGRATED' });
      equippedInstances[slot] = instanceId;
      mutated = true;
    }
  }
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
    equippedInstances,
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
