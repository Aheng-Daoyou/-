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
