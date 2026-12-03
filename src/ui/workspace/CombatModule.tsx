import { useEffect, useRef, useState } from 'react';
import {
  buildEcologyMarketRipple,
  canExecuteAction,
  computeEquipmentInstanceStats,
  CONSUMABLES_DATA,
  estimatePlayerSkillOutcome,
  formatInstanceDisplayName,
  getClassSkills,
  getCompanionById,
  getEffectivePlayerDef,
  getEquipmentById,
  getEquippedInstanceForSlot,
  getMaterialById,
  getMonsterById,
  getMonsterRespawnCooldownDays,
  getNodeById,
  getPlayerStamina,
  getRarityConfig,
  getSkillById,
  isEquipmentAllowedForClass,
  type CombatAction,
  type SkillData,
  type SkillTag,
} from '../../engine/index.ts';
import { useGameStore } from '../../state/index.ts';
import { playCombatSfx, type CombatSfxKind } from '../audio/soundEngine.ts';
import { ART_ASSET_OVERRIDES, getItemIconUrl } from '../components/ArtSlot.tsx';
import { ArmorCrystalRow, MedievalGlyph } from '../components/ChronicleOrnament.tsx';
import { useUiSettingsStore } from '../settings/uiSettingsStore.ts';
import { SpriteSheetVfx, type SpriteVfxId } from '../vfx/SpriteSheetVfx.tsx';
import styles from './CombatStage.module.css';

/**
 * 原画朝左、需要在战场左侧做水平镜像的职业立绘。
 * 判定依据：逐张核对立绘面孔/武器朝向：
 * 9 大职业中除重装破阵骑士（class_vanguard_knight）头部/护盾微朝左外，其余 8 职业均朝右，
 * 仅对 class_vanguard_knight 的内层 <img> 做 scaleX(-1) 使其统一朝右直面魔物。
 */
const HERO_PLATES_FACING_LEFT: ReadonlySet<string> = new Set(['class_vanguard_knight']);

const TAG_NAMES: Record<SkillTag, string> = {
  ARMOR_BREAK: '破甲',
  CHANT: '咏唱',
  ENCHANT: '附魔',
  COUNTER: '反击',
  CONSTRUCT: '构装',
  DOMAIN: '领域',
};

const INTENT_NAMES: Record<string, string> = {
  ATTACK: '普通攻击',
  HEAVY_ATTACK: '蓄力重击',
  DEBUFF_ATTACK: '腐蚀攻击',
  CHARGE: '蓄力准备',
  HEAL: '回复/凝甲',
  BUFF_ARMOR: '凝结护甲',
  BURROW: '钻地规避',
};

function HeroAuraVfx({
  heroVfx,
  tookHit,
  playKey,
}: {
  readonly heroVfx: SpriteVfxId | null;
  readonly tookHit: boolean;
  readonly playKey: number | string;
}) {
  return (
    <>
      {heroVfx && <SpriteSheetVfx vfxId={heroVfx} playKey={`h-${playKey}-${heroVfx}`} />}
      {tookHit && (
        <svg className="v9-vfx-svg v9-vfx-claw" viewBox="0 0 240 240" aria-hidden="true">
          <path d="M 186 58 Q 126 112 56 168" fill="none" stroke="#ff7c8d" strokeWidth="10" strokeLinecap="round" />
          <path d="M 196 84 Q 138 134 74 188" fill="none" stroke="#ffd4da" strokeWidth="6" strokeLinecap="round" />
        </svg>
      )}
    </>
  );
}

function getSkillCounterHint(
  skill: SkillData,
  intentType: string | undefined,
  enemyArmorStacks: number,
  enemyBrokenTurns: number,
  enemyBurrowed: boolean,
): { readonly label: string; readonly tone: 'gold' | 'crimson' | 'emerald' } | null {
  if ((intentType === 'CHARGE' || intentType === 'HEAVY_ATTACK') && skill.tags.includes('ARMOR_BREAK')) {
    return { label: '可破甲打断', tone: 'crimson' };
  }
  if ((intentType === 'HEAVY_ATTACK' || intentType === 'ATTACK' || intentType === 'DEBUFF_ATTACK') && skill.tags.includes('COUNTER')) {
    return { label: '可架势反击', tone: 'emerald' };
  }
  if (enemyBurrowed && (skill.tags.includes('DOMAIN') || skill.tags.includes('ENCHANT'))) {
    return { label: '克制钻地', tone: 'gold' };
  }
  if ((intentType === 'BUFF_ARMOR' || enemyArmorStacks > 0) && skill.tags.includes('ARMOR_BREAK')) {
    return { label: '削减岩甲', tone: 'gold' };
  }
  if (enemyBrokenTurns > 0 && (skill.powerMultiplier ?? 0) >= 1.2) {
    return { label: '破防增伤', tone: 'crimson' };
  }
  return null;
}

type TurnPhase = 'IDLE' | 'PLAYER_TURN' | 'ENEMY_TURN' | 'COUNTER_BEAT';

interface CombatFxState {
  key: number;
  targetVfx: SpriteVfxId | null;
  heroVfx: SpriteVfxId | null;
  playTargetAlways: boolean;
  sfxKind: CombatSfxKind;
  castName: string;
  enemyActionName: string;
  playerDmg: number;
  enemyDmg: number;
  healAmt: number;
  armorBroken: boolean;
  interrupted: boolean;
  evaded: boolean;
  countered: boolean;
  playerFirst: boolean;
  companionAssisted: boolean;
  companionAssistNote: string;
  label: string;
}

const SKILL_TARGET_VFX: Readonly<Record<string, SpriteVfxId>> = {
  skill_diagonal_slash: 'squire_slash',
  skill_shield_breaker: 'squire_break',
  skill_crimson_flurry: 'crimson_flurry',
  skill_judgment_iaido: 'crimson_flurry',
  skill_ironwall_charge: 'ironwall_charge',
  skill_gale_volley: 'ranger_volley',
  skill_gap_snipe: 'ranger_volley',
  skill_shadow_mark: 'starfall_salvo',
  skill_starfall_salvo: 'starfall_salvo',
  skill_venom_barrage: 'venom_barrage',
  skill_greythorn_snare: 'thorn_snare',
  skill_ancient_bramble: 'thorn_snare',
  skill_ether_bolt: 'arcanist_bolt',
  skill_leyline_converge: 'leyline_converge',
  skill_leyline_turret: 'leyline_turret',
  skill_overload_nova: 'leyline_turret',
  skill_astral_meteor: 'astral_meteor',
  skill_ether_shatter: 'astral_meteor',
};

const SKILL_HERO_VFX: Readonly<Record<string, SpriteVfxId>> = {
  skill_counter_stance: 'counter_guard',
  skill_aegis_bulwark: 'counter_guard',
  skill_acid_blade: 'acid_enchant',
  skill_acid_arrow: 'acid_enchant',
  skill_starlight_aegis: 'starlight_aegis',
  skill_starmoss_infusion: 'starlight_aegis',
};

const SKILL_SFX_MAP: Readonly<Record<string, CombatSfxKind>> = {
  skill_diagonal_slash: 'slash',
  skill_shield_breaker: 'break',
  skill_counter_stance: 'counter',
  skill_acid_blade: 'enchant',
  skill_crimson_flurry: 'slash',
  skill_judgment_iaido: 'slash',
  skill_aegis_bulwark: 'counter',
  skill_ironwall_charge: 'break',
  skill_gale_volley: 'bow',
  skill_gap_snipe: 'bow',
  skill_acid_arrow: 'enchant',
  skill_greythorn_snare: 'enchant',
  skill_shadow_mark: 'bow',
  skill_starfall_salvo: 'bow',
  skill_venom_barrage: 'bow',
  skill_ancient_bramble: 'enchant',
  skill_ether_bolt: 'arcane',
  skill_leyline_converge: 'arcane',
  skill_starlight_aegis: 'arcane',
  skill_starmoss_infusion: 'enchant',
  skill_leyline_turret: 'arcane',
  skill_overload_nova: 'arcane',
  skill_astral_meteor: 'arcane',
  skill_ether_shatter: 'arcane',
};

function resolveSkillPresentation(
  act: CombatAction,
  chantSkillId: string | undefined,
  startedChant: boolean,
  armorBroken: boolean,
): {
  targetVfx: SpriteVfxId | null;
  heroVfx: SpriteVfxId | null;
  playTargetAlways: boolean;
  sfxKind: CombatSfxKind;
} {
  if (act.type === 'USE_CONSUMABLE') {
    return { targetVfx: null, heroVfx: 'starlight_aegis', playTargetAlways: false, sfxKind: 'heal' };
  }
  const activeSkillId = act.type === 'RELEASE_CHANT' ? chantSkillId : act.skillId;
  if (startedChant) {
    return { targetVfx: null, heroVfx: 'starlight_aegis', playTargetAlways: false, sfxKind: 'arcane' };
  }
  const mappedTarget: SpriteVfxId | null = activeSkillId ? (SKILL_TARGET_VFX[activeSkillId] ?? null) : null;
  const mappedHero: SpriteVfxId | null = activeSkillId ? (SKILL_HERO_VFX[activeSkillId] ?? null) : null;
  const targetVfx: SpriteVfxId | null = armorBroken
    ? mappedTarget === 'astral_meteor' || mappedTarget === 'leyline_converge' || mappedTarget === 'ironwall_charge'
      ? mappedTarget
      : 'squire_break'
    : mappedTarget;
  const playTargetAlways = Boolean(
    activeSkillId &&
      ['skill_greythorn_snare', 'skill_ancient_bramble', 'skill_leyline_turret'].includes(activeSkillId),
  );
  const sfxKind: CombatSfxKind = activeSkillId ? (SKILL_SFX_MAP[activeSkillId] ?? 'slash') : 'slash';
  return { targetVfx, heroVfx: mappedHero, playTargetAlways, sfxKind };
}

function getSkillToneClass(skill: SkillData): string {
  if (skill.tags.includes('ARMOR_BREAK')) return 'tone-break';
  if (skill.tags.includes('COUNTER')) return 'tone-counter';
  if (skill.tags.includes('CHANT') || skill.tags.includes('CONSTRUCT')) return 'tone-chant';
  if (skill.tags.includes('ENCHANT')) return 'tone-enchant';
  if (skill.tags.includes('DOMAIN')) return 'tone-domain';
  return 'tone-basic';
}

export default function CombatModule() {
  const gameState = useGameStore((s) => s.gameState);
  const aiNarrative = useGameStore((s) => s.aiNarrative);
  const combatAction = useGameStore((s) => s.combatAction);
  const dismissCombat = useGameStore((s) => s.dismissCombat);
  const reexploreCurrentNode = useGameStore((s) => s.reexploreCurrentNode);
  const equip = useGameStore((s) => s.equip);
  const combatShakeEnabled = useUiSettingsStore((s) => s.combatShakeEnabled);
  const voiceEnabled = useUiSettingsStore((s) => s.voiceEnabled);
  const quickCastSkill = useUiSettingsStore((s) => s.quickCastSkill);
  const setQuickCastSkill = useUiSettingsStore((s) => s.setQuickCastSkill);

  const [selectedIdx, setSelectedIdx] = useState(0);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [targetIdx, setTargetIdx] = useState(0);
  const [preferReagent, setPreferReagent] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [fastMode, setFastMode] = useState(false);
  const [hitFx, setHitFx] = useState<CombatFxState | null>(null);
  const [turnPhase, setTurnPhase] = useState<TurnPhase>('IDLE');
  const [canConfirmSettlement, setCanConfirmSettlement] = useState(false);
  const fxTimersRef = useRef<number[]>([]);

  const playerPhase = turnPhase === 'PLAYER_TURN';
  const enemyPhase = turnPhase === 'ENEMY_TURN';
  const counterPhase = turnPhase === 'COUNTER_BEAT';
  const isTurnBusy = turnPhase !== 'IDLE';

  const combat = gameState?.activeCombat ?? null;
  const classSkills = combat ? getClassSkills(combat.player.classId) : [];

  const enemiesForTrail = combat ? (combat.enemies && combat.enemies.length > 0 ? combat.enemies : [combat.enemy]) : [];
  const trailTargetIdx =
    enemiesForTrail[targetIdx] && enemiesForTrail[targetIdx].hp > 0
      ? targetIdx
      : Math.max(0, enemiesForTrail.findIndex((e) => e.hp > 0));
  const curEnemyHpPct = combat
    ? Math.min(100, Math.round(((enemiesForTrail[trailTargetIdx] ?? combat.enemy).hp / Math.max(1, (enemiesForTrail[trailTargetIdx] ?? combat.enemy).maxHp)) * 100))
    : 100;
  const curPlayerHpPct = combat
    ? Math.min(100, Math.round((combat.player.hp / Math.max(1, combat.player.maxHp)) * 100))
    : 100;

  const [enemyHpTrail, setEnemyHpTrail] = useState(curEnemyHpPct);
  const [playerHpTrail, setPlayerHpTrail] = useState(curPlayerHpPct);

  useEffect(() => {
    const t = window.setTimeout(() => setEnemyHpTrail(curEnemyHpPct), 220);
    return () => window.clearTimeout(t);
  }, [curEnemyHpPct]);

  useEffect(() => {
    const t = window.setTimeout(() => setPlayerHpTrail(curPlayerHpPct), 380);
    return () => window.clearTimeout(t);
  }, [curPlayerHpPct]);

  useEffect(() => {
    if (!combat || combat.status === 'ONGOING') {
      setCanConfirmSettlement(false);
      return;
    }
    if (combat.status === 'VICTORY') {
      playCombatSfx('victory', voiceEnabled);
    } else if (combat.status === 'DEFEAT') {
      playCombatSfx('defeat', voiceEnabled);
    }
    setCanConfirmSettlement(false);
    const guardTimer = window.setTimeout(() => setCanConfirmSettlement(true), 380);
    return () => window.clearTimeout(guardTimer);
  }, [combat?.status, voiceEnabled]);

  useEffect(() => {
    if (!combat || combat.status === 'ONGOING' || !canConfirmSettlement) return;
    const onSettlementKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        dismissCombat();
      } else if ((e.key === 'r' || e.key === 'R') && combat.status === 'VICTORY') {
        e.preventDefault();
        reexploreCurrentNode();
      }
    };
    window.addEventListener('keydown', onSettlementKey);
    return () => window.removeEventListener('keydown', onSettlementKey);
  }, [combat?.status, canConfirmSettlement, dismissCombat, reexploreCurrentNode]);

  useEffect(() => {
    return () => {
      fxTimersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const executeTurn = (act: CombatAction) => {
    if (!combat || isTurnBusy) return;
    const prevLen = combat.log.length;
    const prevPlayerHp = combat.player.hp;
    const activeTargetBefore =
      (combat.enemies && combat.enemies.length > 0 ? combat.enemies[trailTargetIdx] : combat.enemy) ?? combat.enemy;
    const playerFirst = combat.player.spd >= activeTargetBefore.spd;
    const enemyIntentLabel =
      (combat.nextEnemyIntents?.[trailTargetIdx] ?? combat.nextEnemyIntent)?.label ?? '猛击';

    let castName = '';
    if (act.type === 'USE_SKILL') {
      castName = classSkills.find((s) => s.id === act.skillId)?.name ?? '';
    } else if (act.type === 'RELEASE_CHANT') {
      castName = combat.player.chanting?.skillName ?? '星素解放';
    } else if (act.type === 'USE_CONSUMABLE') {
      castName = CONSUMABLES_DATA.find((c) => c.id === act.consumableId)?.name ?? '使用药剂';
    }

    combatAction(act);
    const updated = useGameStore.getState().gameState?.activeCombat;
    if (!updated || updated.log.length <= prevLen) return;
    const newEvents = updated.log.slice(prevLen);
    const playerDmg = newEvents
      .filter((e) => e.type === 'DAMAGE_DEALT' && e.actor === 'PLAYER')
      .reduce((acc, e) => acc + (typeof e.payload.damage === 'number' ? e.payload.damage : 0), 0);
    const enemyDmg = newEvents
      .filter((e) => e.type === 'DAMAGE_DEALT' && e.actor === 'ENEMY')
      .reduce((acc, e) => acc + (typeof e.payload.damage === 'number' ? e.payload.damage : 0), 0);
    const explicitHealAmt = newEvents
      .filter((e) => e.type === 'CONSUMABLE_USED' && e.payload.effectType === 'HEAL_HP')
      .reduce((acc, e) => acc + (typeof e.payload.amount === 'number' ? e.payload.amount : 0), 0);
    const healAmt =
      explicitHealAmt > 0
        ? explicitHealAmt
        : Math.max(0, updated.player.hp - prevPlayerHp + enemyDmg);
    const armorBroken = newEvents.some((e) => e.type === 'ARMOR_BROKEN');
    const interrupted = newEvents.some((e) => e.type === 'ENEMY_CHARGE_INTERRUPTED');
    const evaded = newEvents.some((e) => e.type === 'ATTACK_EVADED' && e.actor === 'PLAYER');
    const countered = newEvents.some((e) => e.type === 'COUNTER_TRIGGERED');
    const companionAssistEvt = newEvents.find((e) => e.type === 'COMPANION_ASSIST');
    const companionAssisted = Boolean(companionAssistEvt);
    const companionAssistNote =
      Array.isArray(companionAssistEvt?.payload.notes)
        ? companionAssistEvt.payload.notes.join(' · ')
        : '';
    const enemyActed =
      enemyDmg > 0 ||
      newEvents.some((e) => e.actor === 'ENEMY' && !['ENEMY_CHARGE_INTERRUPTED'].includes(e.type));

    const startedChant = newEvents.some((e) => e.type === 'CHANT_STARTED');
    const presentation = resolveSkillPresentation(
      act,
      combat.player.chanting?.skillId,
      startedChant,
      armorBroken,
    );

    const notable = newEvents.find((e) =>
      [
        'ENEMY_CHARGE_INTERRUPTED',
        'ARMOR_BROKEN',
        'COUNTER_TRIGGERED',
        'ATTACK_EVADED',
        'CHANT_STARTED',
        'SHIELD_GAINED',
      ].includes(e.type),
    );

    // 严格按先攻顺序进行交替回合演出（先手行动 → 结算停顿 → 后手反击 → 反击追击 → 回到玩家回合）
    fxTimersRef.current.forEach((id) => window.clearTimeout(id));
    fxTimersRef.current = [];

    setHitFx({
      key: updated.log.length,
      targetVfx: presentation.targetVfx,
      heroVfx: presentation.heroVfx,
      playTargetAlways: presentation.playTargetAlways,
      sfxKind: presentation.sfxKind,
      castName,
      enemyActionName: enemyIntentLabel,
      playerDmg,
      enemyDmg,
      healAmt,
      armorBroken,
      interrupted,
      evaded,
      countered,
      playerFirst,
      companionAssisted,
      companionAssistNote,
      label: notable?.message ?? newEvents[0]?.message ?? '',
    });

    const playPlayerSfx = () => {
      if (evaded) playCombatSfx('evade', voiceEnabled);
      else if (armorBroken || interrupted) playCombatSfx('break', voiceEnabled);
      else playCombatSfx(presentation.sfxKind, voiceEnabled);
    };

    const pace = fastMode ? 0.5 : 0.78;
    const ms = (v: number) => Math.round(v * pace);

    if (playerFirst || !enemyActed) {
      // 玩家先手
      setTurnPhase('PLAYER_TURN');
      playPlayerSfx();

      if (enemyActed && updated.status === 'ONGOING') {
        const tEnemy = window.setTimeout(() => {
          setTurnPhase('ENEMY_TURN');
          playCombatSfx(enemyDmg > 0 ? 'enemy_hit' : 'counter', voiceEnabled);
        }, ms(620));
        fxTimersRef.current.push(tEnemy);

        if (countered) {
          const tCounter = window.setTimeout(() => {
            setTurnPhase('COUNTER_BEAT');
            playCombatSfx('slash', voiceEnabled);
          }, ms(1140));
          const tDone = window.setTimeout(() => setTurnPhase('IDLE'), ms(1640));
          fxTimersRef.current.push(tCounter, tDone);
        } else {
          const tDone = window.setTimeout(() => setTurnPhase('IDLE'), ms(1180));
          fxTimersRef.current.push(tDone);
        }
      } else {
        const tDone = window.setTimeout(() => setTurnPhase('IDLE'), ms(680));
        fxTimersRef.current.push(tDone);
      }
    } else {
      // 敌方先手 → 敌方出手 → 玩家接招反打
      setTurnPhase('ENEMY_TURN');
      playCombatSfx(enemyDmg > 0 ? 'enemy_hit' : 'counter', voiceEnabled);

      const tPlayer = window.setTimeout(() => {
        setTurnPhase('PLAYER_TURN');
        playPlayerSfx();
      }, ms(580));
      const tDone = window.setTimeout(() => setTurnPhase('IDLE'), ms(1220));
      fxTimersRef.current.push(tPlayer, tDone);
    }
  };

  useEffect(() => {
    if (!combat || combat.status !== 'ONGOING') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape' && showLog) {
        setShowLog(false);
        return;
      }
      if (!combat.player.chanting) {
        const n = Number(e.key);
        if (n >= 1 && n <= classSkills.length) {
          setSelectedIdx(n - 1);
          return;
        }
      }
      if (e.key === 'Enter') {
        const activeSkill = classSkills[Math.min(selectedIdx, classSkills.length - 1)] ?? classSkills[0];
        const canReag = Boolean(
          preferReagent &&
            activeSkill?.optionalReagent &&
            (combat.player.reagents[activeSkill.optionalReagent.materialId] ?? 0) >=
              activeSkill.optionalReagent.qty,
        );
        const pending: CombatAction = combat.player.chanting
          ? { type: 'RELEASE_CHANT', targetIndex: resolvedTargetIdx }
          : {
              type: 'USE_SKILL',
              skillId: activeSkill.id,
              useReagent: canReag,
              targetIndex: resolvedTargetIdx,
            };
        if (canExecuteAction(combat, pending).ok) {
          executeTurn(pending);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [combat, classSkills, selectedIdx, preferReagent, targetIdx, showLog, fastMode]);

  if (!gameState || !combat) return null;

  const { player } = combat;
  const enemies = combat.enemies && combat.enemies.length > 0 ? combat.enemies : [combat.enemy];
  const resolvedTargetIdx =
    enemies[targetIdx] && enemies[targetIdx].hp > 0
      ? targetIdx
      : Math.max(0, enemies.findIndex((e) => e.hp > 0));
  const enemy = enemies[resolvedTargetIdx] ?? combat.enemy;
  const activeCompanionData = combat.companionId ? getCompanionById(combat.companionId) : null;
  const monsterData = getMonsterById(enemy.monsterId);
  const currentNode = getNodeById(gameState.world.currentNodeId);
  const isBoss = monsterData.niche === 'LORD';
  const arenaBiome: 'frost' | 'boss' | 'gorge' | 'moss' =
    currentNode.regionId === 'region_froststar_rift'
      ? 'frost'
      : isBoss
        ? 'boss'
        : currentNode.regionId === 'region_red_iron_gorge'
          ? 'gorge'
          : 'moss';
  const heroSpriteUrl = ART_ASSET_OVERRIDES[player.classId];
  // 战场立绘朝向修正：主角永远站在战场左侧、魔物在右侧，因此「原画本身朝左」的职业立绘必须镜像。
  // 已按实测原画逐张核对（见 docs/art_audit 记录）：林地游侠与风行者的脸/弓朝向画面左侧，
  // 而见习剑士、星素学徒、猩红剑圣、重装破阵骑士、狙翎、魔导工匠、大魔导师均朝右，不得再翻转。
  const heroPlateFacesLeft = HERO_PLATES_FACING_LEFT.has(player.classId);
  const ongoing = combat.status === 'ONGOING';
  const lastLoot = gameState.lastCombatLoot;
  const effectiveDef = getEffectivePlayerDef(player);

  const activeSkill = classSkills[Math.min(selectedIdx, classSkills.length - 1)] ?? classSkills[0];
  const previewSkill = player.chanting
    ? getSkillById(player.chanting.skillId)
    : classSkills[Math.min(hoveredIdx ?? selectedIdx, classSkills.length - 1)] ?? activeSkill;
  const canUseReagent = Boolean(
    preferReagent &&
      activeSkill?.optionalReagent &&
      (player.reagents[activeSkill.optionalReagent.materialId] ?? 0) >=
        activeSkill.optionalReagent.qty,
  );
  const canPreviewReagent = Boolean(
    preferReagent &&
      previewSkill?.optionalReagent &&
      (player.reagents[previewSkill.optionalReagent.materialId] ?? 0) >=
        previewSkill.optionalReagent.qty,
  );
  const skillPreview = previewSkill
    ? estimatePlayerSkillOutcome(combat, previewSkill.id, canPreviewReagent, resolvedTargetIdx)
    : null;
  const showCombatPreview = Boolean(ongoing && !isTurnBusy && skillPreview);
  const previewDamageRatioPct =
    showCombatPreview &&
    skillPreview &&
    skillPreview.isDamageSkill &&
    !skillPreview.isChantStart &&
    skillPreview.maxDamage > 0
      ? Math.min(enemy.hp, skillPreview.maxDamage) / Math.max(1, enemy.maxHp) * 100
      : 0;
  const enemyRemainingPctAfterPreview = Math.max(
    0,
    (enemy.hp / Math.max(1, enemy.maxHp)) * 100 - previewDamageRatioPct,
  );

  const pendingAction: CombatAction = player.chanting
    ? { type: 'RELEASE_CHANT', targetIndex: resolvedTargetIdx }
    : {
        type: 'USE_SKILL',
        skillId: activeSkill.id,
        useReagent: canUseReagent,
        targetIndex: resolvedTargetIdx,
      };
  const actionCheck = canExecuteAction(combat, pendingAction);

  const enemyHpPct = Math.min(100, Math.round((enemy.hp / Math.max(1, enemy.maxHp)) * 100));
  const playerHpPct = Math.min(100, Math.round((player.hp / Math.max(1, player.maxHp)) * 100));
  const playerEthPct = Math.min(100, Math.round((player.ether / Math.max(1, player.maxEther)) * 100));

  const intent =
    combat.nextEnemyIntents?.[resolvedTargetIdx] ?? combat.nextEnemyIntent;
  const isCalmIntent =
    intent?.type === 'CHARGE' ||
    intent?.type === 'HEAL' ||
    intent?.type === 'BUFF_ARMOR' ||
    intent?.type === 'BURROW';

  const playerActsFirst = player.spd >= enemy.spd;
  const arenaClassMap = {
    gorge: styles.arenaGorge,
    boss: styles.arenaBoss,
    moss: styles.arenaMoss,
    frost: styles.arenaFrost,
  } as const;
  const arenaStyleCls = arenaClassMap[arenaBiome];

  const turnOrder = playerActsFirst
    ? [
        { side: 'hero' as const, name: gameState.player.name, spd: player.spd },
        { side: 'enemy' as const, name: enemy.name, spd: enemy.spd },
      ]
    : [
        { side: 'enemy' as const, name: enemy.name, spd: enemy.spd },
        { side: 'hero' as const, name: gameState.player.name, spd: player.spd },
      ];

  return (
    <section
      className={`v17-combat-shell arena-${arenaBiome} ${
        combatShakeEnabled && playerPhase && hitFx?.armorBroken
          ? styles.breakQuake
          : combatShakeEnabled && playerPhase && hitFx && hitFx.playerDmg > 0
            ? styles.hitShake
            : combatShakeEnabled && enemyPhase && hitFx && hitFx.enemyDmg > 0
              ? styles.hurtShake
              : ''
      }`}
      aria-label="战术战斗舞台"
    >
      {/* 生物群系统一视觉合成 SVG 滤镜：边缘去白边 + 暗部色温匹配 + 环境光包边 (Light Wrap) */}
      <svg className={styles.svgDefs} width="0" height="0" aria-hidden="true">
        <defs>
          <filter id="cbt-comp-gorge" x="-6%" y="-6%" width="112%" height="112%" colorInterpolationFilters="sRGB">
            <feMorphology in="SourceAlpha" operator="erode" radius="0.65" result="cleanAlpha" />
            <feComposite in="SourceGraphic" in2="cleanAlpha" operator="in" result="cleanSprite" />
            <feComponentTransfer in="cleanSprite" result="gradedSprite">
              <feFuncR type="linear" slope="0.96" intercept="0.070" />
              <feFuncG type="linear" slope="0.89" intercept="0.025" />
              <feFuncB type="linear" slope="0.79" intercept="0.008" />
            </feComponentTransfer>
            <feGaussianBlur in="cleanAlpha" stdDeviation="4.4" result="blurredAlpha" />
            <feComposite in="cleanAlpha" in2="blurredAlpha" operator="out" result="innerRimMask" />
            <feFlood floodColor="#ffa44e" floodOpacity="0.54" result="rimColor" />
            <feComposite in="rimColor" in2="innerRimMask" operator="in" result="rimLight" />
            <feBlend in="gradedSprite" in2="rimLight" mode="screen" result="wrapped" />
            <feComposite in="wrapped" in2="cleanAlpha" operator="in" />
          </filter>

          <filter id="cbt-comp-boss" x="-6%" y="-6%" width="112%" height="112%" colorInterpolationFilters="sRGB">
            <feMorphology in="SourceAlpha" operator="erode" radius="0.65" result="cleanAlpha" />
            <feComposite in="SourceGraphic" in2="cleanAlpha" operator="in" result="cleanSprite" />
            <feComponentTransfer in="cleanSprite" result="gradedSprite">
              <feFuncR type="linear" slope="0.97" intercept="0.074" />
              <feFuncG type="linear" slope="0.88" intercept="0.020" />
              <feFuncB type="linear" slope="0.80" intercept="0.012" />
            </feComponentTransfer>
            <feGaussianBlur in="cleanAlpha" stdDeviation="4.6" result="blurredAlpha" />
            <feComposite in="cleanAlpha" in2="blurredAlpha" operator="out" result="innerRimMask" />
            <feFlood floodColor="#ff823e" floodOpacity="0.54" result="rimColor" />
            <feComposite in="rimColor" in2="innerRimMask" operator="in" result="rimLight" />
            <feBlend in="gradedSprite" in2="rimLight" mode="screen" result="wrapped" />
            <feComposite in="wrapped" in2="cleanAlpha" operator="in" />
          </filter>

          <filter id="cbt-comp-moss" x="-6%" y="-6%" width="112%" height="112%" colorInterpolationFilters="sRGB">
            <feMorphology in="SourceAlpha" operator="erode" radius="0.55" result="cleanAlpha" />
            <feComposite in="SourceGraphic" in2="cleanAlpha" operator="in" result="cleanSprite" />
            <feComponentTransfer in="cleanSprite" result="gradedSprite">
              <feFuncR type="linear" slope="0.94" intercept="0.024" />
              <feFuncG type="linear" slope="0.96" intercept="0.036" />
              <feFuncB type="linear" slope="0.88" intercept="0.016" />
            </feComponentTransfer>
            <feGaussianBlur in="cleanAlpha" stdDeviation="3.6" result="blurredAlpha" />
            <feComposite in="cleanAlpha" in2="blurredAlpha" operator="out" result="innerRimMask" />
            <feFlood floodColor="#dce87e" floodOpacity="0.38" result="rimColor" />
            <feComposite in="rimColor" in2="innerRimMask" operator="in" result="rimLight" />
            <feBlend in="gradedSprite" in2="rimLight" mode="screen" result="wrapped" />
            <feComposite in="wrapped" in2="cleanAlpha" operator="in" />
          </filter>

          <filter id="cbt-comp-frost" x="-6%" y="-6%" width="112%" height="112%" colorInterpolationFilters="sRGB">
            <feMorphology in="SourceAlpha" operator="erode" radius="0.55" result="cleanAlpha" />
            <feComposite in="SourceGraphic" in2="cleanAlpha" operator="in" result="cleanSprite" />
            <feComponentTransfer in="cleanSprite" result="gradedSprite">
              <feFuncR type="linear" slope="0.88" intercept="0.018" />
              <feFuncG type="linear" slope="0.94" intercept="0.032" />
              <feFuncB type="linear" slope="1.02" intercept="0.058" />
            </feComponentTransfer>
            <feGaussianBlur in="cleanAlpha" stdDeviation="3.6" result="blurredAlpha" />
            <feComposite in="cleanAlpha" in2="blurredAlpha" operator="out" result="innerRimMask" />
            <feFlood floodColor="#8ec8ff" floodOpacity="0.44" result="rimColor" />
            <feComposite in="rimColor" in2="innerRimMask" operator="in" result="rimLight" />
            <feBlend in="gradedSprite" in2="rimLight" mode="screen" result="wrapped" />
            <feComposite in="wrapped" in2="cleanAlpha" operator="in" />
          </filter>
        </defs>
      </svg>

      {/* 全屏打击反馈光效层：破防金闪 / 受击绯红边缘闪 */}
      {playerPhase && hitFx?.armorBroken && (
        <div key={`brk-${hitFx.key}`} className={styles.breakFlash} aria-hidden="true" />
      )}
      {enemyPhase && hitFx && hitFx.enemyDmg > 0 && (
        <div key={`hrt-${hitFx.key}`} className={styles.hurtVignette} aria-hidden="true" />
      )}

      {/* 1. 顶部极简回合序 + 倍速开关 + 战报圆章 */}
      <div className="v17-top-bar">
        <div className="v17-top-left">
          <div className="v17-turn-ribbon" aria-label="本回合先攻行动顺序">
            <span className="v17-turn-orb v10-num">
              <small>回合</small>
              <b>{combat.turn}</b>
            </span>
            <div className="v17-order-strip">
              {turnOrder.map((unit, idx) => (
                <span key={unit.side} className="v14-timeline-unit-wrap">
                  {idx > 0 && <span className="v17-order-sep">▸</span>}
                  <span className={`v17-order-pill ${unit.side}`}>
                    <strong>{unit.name}</strong>
                    <small className="v10-num">速{unit.spd}</small>
                  </span>
                </span>
              ))}
              {combat.activeDomain && (
                <span className="v8-wax-chip wine" style={{ padding: '2px 9px', fontSize: '0.68rem' }}>
                  [领域 · {combat.activeDomain.skillName}] 余{combat.activeDomain.remainingTurns}
                </span>
              )}
              {combat.activeConstruct && (
                <span className="v8-wax-chip ether" style={{ padding: '2px 9px', fontSize: '0.68rem' }}>
                  [构装 · {combat.activeConstruct.skillName}] 余{combat.activeConstruct.remainingTurns}
                </span>
              )}
            </div>
          </div>

          {hitFx?.label && (
            <div key={`callout-${hitFx.key}`} className="v17-turn-callout">
              ✦ {hitFx.label}
            </div>
          )}
        </div>

        <div className="v21-combat-top-controls">
          <button
            type="button"
            className={`v23-quickcast-btn ${quickCastSkill ? 'active' : ''}`}
            onClick={() => setQuickCastSkill(!quickCastSkill)}
            title={
              quickCastSkill
                ? '当前为「单击速出」模式：悬停即预览伤害，单击可用技能直接出招'
                : '当前为「双击稳妥」模式：单击选中预览，再次点击或 Enter 出招'
            }
          >
            {quickCastSkill ? '⚡ 单击速出' : '◇ 双击稳妥'}
          </button>

          <button
            type="button"
            className={`v21-speed-btn v10-num ${fastMode ? 'is-fast' : ''}`}
            onClick={() => setFastMode((v) => !v)}
            title={fastMode ? '当前 2x 疾速演算，点击切回 1x' : '点击切换 2x 疾速回合演算'}
          >
            {fastMode ? '2x' : '1x'}
          </button>

          <button
            type="button"
            className={`v8-round-crest ${showLog ? 'active' : ''}`}
            onClick={() => setShowLog((v) => !v)}
            title="展开/收起交锋明细 [Esc 关闭]"
          >
            <span className="v8-round-rim" style={{ width: 38, height: 38 }}>
              <MedievalGlyph kind="log" size={16} />
            </span>
            <em>战报 {combat.log.length}</em>
          </button>
        </div>
      </div>

      {/* 顶部羽化无框回合阶段铭文（独立分行于先攻条下方，绝不碰撞重叠） */}
      {ongoing && (
        <div
          key={`phase-${turnPhase}-${hitFx?.key ?? 0}`}
          className={`${styles.phaseBanner} v21-combat-phase-banner ${
            turnPhase === 'PLAYER_TURN'
              ? styles.phasePlayerTurn
              : turnPhase === 'ENEMY_TURN'
                ? styles.phaseEnemyTurn
                : turnPhase === 'COUNTER_BEAT'
                  ? styles.phaseCounterBeat
                  : ''
          }`}
          aria-live="polite"
        >
          <span aria-hidden="true" />
          <strong>
            {turnPhase === 'IDLE'
              ? `第 ${combat.turn} 回合 · 你的回合`
              : turnPhase === 'PLAYER_TURN'
                ? `${gameState.player.name} · ${hitFx?.castName || '发起攻击'}`
                : turnPhase === 'COUNTER_BEAT'
                  ? `精准格挡 · 迎击反斩！`
                  : `敌方回合 · ${enemy.name}「${hitFx?.enemyActionName || '反击'}」`}
          </strong>
          {turnPhase === 'IDLE' && intent && (
            <small>敌方下回合将发动「{intent.label}」· 请见招拆招</small>
          )}
        </div>
      )}

      {/* 2. 共享同一地面图层的对峙舞台：主角与魔物踩在同一条地平线上，吃同一束环境光与脚底接触影 */}
      <div
        className={`${styles.sharedGroundLayer} ${arenaStyleCls} ${
          combatShakeEnabled && playerPhase && hitFx?.armorBroken
            ? 'v21-stage-shake-break'
            : combatShakeEnabled && ((playerPhase && hitFx && hitFx.playerDmg > 0) || (enemyPhase && hitFx && hitFx.enemyDmg > 0))
              ? 'v21-stage-shake-light'
              : ''
        }`}
      >
        {/* 游侠 90ms 疾风/星矢贯穿弹道（主角→敌方） */}
        {playerPhase &&
          hitFx &&
          (hitFx.targetVfx === 'ranger_volley' ||
            hitFx.targetVfx === 'starfall_salvo' ||
            hitFx.targetVfx === 'venom_barrage') && (
            <div
              key={`traj-${hitFx.key}`}
              className={`v21-arrow-trajectory ${hitFx.targetVfx === 'starfall_salvo' ? 'star' : ''}`}
              aria-hidden="true"
            />
          )}

        {/* 随行同伴协战立绘徽章（回合末触发协战时金光微弹） */}
        {activeCompanionData && (
          <div
            key={hitFx?.companionAssisted ? `comp-assist-${hitFx.key}` : 'comp-idle'}
            className={`v24-combat-companion-badge ${hitFx?.companionAssisted ? 'assisting' : ''}`}
            aria-label={`协战同伴：${activeCompanionData.name}`}
          >
            <div className="v24-comp-badge-avatar">
              {ART_ASSET_OVERRIDES[activeCompanionData.id] ? (
                <img src={ART_ASSET_OVERRIDES[activeCompanionData.id]} alt={activeCompanionData.name} />
              ) : (
                <MedievalGlyph kind="guild" size={20} />
              )}
            </div>
            <div className="v24-comp-badge-copy">
              <strong>{activeCompanionData.name}</strong>
              <small>
                {hitFx?.companionAssisted && hitFx.companionAssistNote
                  ? `✦ 协战触发 · ${hitFx.companionAssistNote}`
                  : activeCompanionData.role.replace(/^[^·]+·\s*/, '')}
              </small>
            </div>
          </div>
        )}

        {/* 左侧主角（左前景英雄特写构图，无悬空脚底黑影） */}
        <div
          className={`${styles.groundActor} ${styles.groundActorHero} v23-hero-ground-actor v17-actor-sprite-wrap ${
            playerPhase || counterPhase ? `${styles.heroLunging} v21-lunge-right` : ''
          } ${enemyPhase && hitFx && hitFx.enemyDmg > 0 ? `${styles.heroHit} v21-hit-flash-left` : ''} ${
            turnPhase === 'IDLE' ? styles.heroActiveTurn : ''
          }`}
          aria-hidden="true"
        >
          {/* 星术师 [咏唱] 蓄力脚底旋转几何星轨法阵 */}
          {player.chanting && (
            <div className="v21-chant-circle" aria-hidden="true">
              <svg viewBox="0 0 240 240" fill="none">
                <circle cx="120" cy="120" r="102" stroke="#8ec8ff" strokeWidth="1.8" strokeDasharray="16 8" strokeOpacity="0.85" />
                <circle cx="120" cy="120" r="78" stroke="#e7c986" strokeWidth="1.2" strokeDasharray="6 6" strokeOpacity="0.72" />
                <polygon points="120,24 203,168 37,168" stroke="#8ec8ff" strokeWidth="1.2" strokeOpacity="0.65" />
                <polygon points="120,216 203,72 37,72" stroke="#e7c986" strokeWidth="1.1" strokeOpacity="0.52" />
              </svg>
            </div>
          )}
          <div className={`${styles.castShadow} ${styles.castShadowHero}`} aria-hidden="true" />
          <img
            src={heroSpriteUrl}
            alt={player.className}
            className={`${styles.actorSprite} ${styles.actorSpriteHero} ${heroPlateFacesLeft ? styles.actorSpriteFacingLeft : ''}`}
          />
          <div className={styles.heroGroundVeil} aria-hidden="true" />
          {(playerPhase || enemyPhase || counterPhase) && hitFx && (
            <HeroAuraVfx
              heroVfx={playerPhase ? hitFx.heroVfx : null}
              tookHit={enemyPhase && hitFx.enemyDmg > 0}
              playKey={hitFx.key}
            />
          )}
          {enemyPhase && hitFx && hitFx.enemyDmg > 0 && (
            <div className={styles.heroDmgPop}>−{hitFx.enemyDmg}</div>
          )}
          {playerPhase && hitFx && hitFx.healAmt > 0 && (
            <div className={styles.heroHealPop}>+{hitFx.healAmt}</div>
          )}
          {counterPhase && (
            <div className={styles.breakCallout}>COUNTER! 迎击反斩</div>
          )}
        </div>

        {/* 右侧魔物（爪底精确锚定同一地平线，意图与血条完全去黑框轻盈环绕） */}
        <div className={`${styles.groundActor} ${styles.groundActorEnemy} ${isBoss ? styles.groundActorEnemyBoss : ''}`}>
          {/* 上方：多敌切换芯片 + 羽化无框意图光带 */}
          <div className={styles.enemyOverhead}>
            {enemies.length > 1 && ongoing && (
              <div
                role="radiogroup"
                aria-label="切换战斗锁定目标"
                className={styles.targetChipRow}
              >
                {enemies.map((en, idx) => {
                  const isCurrent = idx === resolvedTargetIdx;
                  const isDead = en.hp <= 0;
                  const enIntent = combat.nextEnemyIntents?.[idx];
                  return (
                    <button
                      key={`${en.monsterId}-${idx}`}
                      type="button"
                      disabled={isDead}
                      onClick={() => setTargetIdx(idx)}
                      className={`v8-wax-chip ${styles.targetChip} ${isCurrent ? `wine ${styles.targetChipCurrent}` : 'gold'} ${isDead ? styles.targetChipDead : ''}`}
                    >
                      {!isDead && isCurrent && <MedievalGlyph kind="sword" size={11} />}
                      <span>
                        {isDead
                          ? `✕ ${en.name} (已倒下)`
                          : `${en.name} ${en.hp}/${en.maxHp}${
                              en.armorStacks > 0 ? ` · 甲${en.armorStacks}` : ''
                            }${enIntent ? ` · ${enIntent.label}` : ''}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {ongoing && intent && (
              <div
                className={`${styles.framelessIntent} v17-enemy-intent-float ${
                  isCalmIntent ? styles.framelessIntentCalm : 'charge'
                }`}
                aria-live="polite"
              >
                <span className={styles.intentKicker}>
                  <MedievalGlyph kind={isCalmIntent ? 'codex' : 'sword'} size={13} />
                  <span>下回合意图 · {INTENT_NAMES[intent.type] ?? intent.type}</span>
                  <em className="v10-num">先攻 {enemy.spd}</em>
                </span>
                <div className={styles.intentMain}>
                  <strong>{intent.label}</strong>
                  <small>{intent.summaryText}</small>
                </div>
              </div>
            )}
          </div>

          {/* 魔物本体（与左侧主角严格齐平站在同一片地面上） */}
          <div
            key={playerPhase && hitFx ? `enemy-fx-${hitFx.key}` : enemyPhase && hitFx ? `enemy-lunge-${hitFx.key}` : 'enemy-idle'}
            className={`${styles.enemyBody} v17-actor-sprite-wrap ${ongoing ? 'v14-grounded-breath' : 'v10-enemy-defeated'} ${
              isBoss ? styles.enemyBodyBoss : ''
            } ${
              playerPhase && hitFx && (hitFx.playerDmg > 0 || hitFx.armorBroken)
                ? `${styles.enemyHitFlash} v21-hit-flash-right`
                : ''
            } ${playerPhase && hitFx && hitFx.evaded ? 'v16-enemy-evade' : ''} ${
              enemyPhase && hitFx && hitFx.enemyDmg > 0 ? `${styles.enemyLunge} v21-lunge-left` : ''
            }`}
          >
            <div className={`${styles.castShadow} ${styles.castShadowEnemy} ${isBoss ? styles.castShadowEnemyBoss : ''}`} aria-hidden="true" />
            <div className={`${styles.contactCrease} ${isBoss ? styles.contactCreaseBoss : ''}`} aria-hidden="true" />
            <img src={ART_ASSET_OVERRIDES[enemy.monsterId]} alt={enemy.name} className={`${styles.actorSprite} ${styles.actorSpriteEnemy}`} />
            <div className={styles.groundBounce} aria-hidden="true" />

            {playerPhase &&
              hitFx &&
              hitFx.targetVfx &&
              (hitFx.playerDmg > 0 || hitFx.armorBroken || hitFx.playTargetAlways) && (
                <SpriteSheetVfx vfxId={hitFx.targetVfx} playKey={`p-${hitFx.key}`} />
              )}
            {playerPhase && hitFx && hitFx.playerDmg > 0 && (
              <div key={`dmg-${hitFx.key}`} className={`${styles.dmgPop} ${hitFx.armorBroken ? styles.dmgPopBreak : ''}`}>
                −{hitFx.playerDmg}
              </div>
            )}
            {playerPhase && hitFx && hitFx.armorBroken && (
              <>
                <div className="v21-armor-shatter-burst" aria-hidden="true">
                  <span className="v21-shatter-shard s1" />
                  <span className="v21-shatter-shard s2" />
                  <span className="v21-shatter-shard s3" />
                  <span className="v21-shatter-shard s4" />
                </div>
                <div className={styles.breakCallout}>
                  {hitFx.interrupted ? 'INTERRUPT! 打断蓄力' : 'BREAK! 破防'}
                </div>
              </>
            )}
            {counterPhase && hitFx && (
              <SpriteSheetVfx
                vfxId={player.classId === 'class_crimson_blademaster' ? 'crimson_flurry' : 'squire_slash'}
                playKey={`c-${hitFx.key}`}
              />
            )}
            {playerPhase && hitFx && hitFx.evaded && (
              <div className="v14-float-status evade">MISS · 闪避</div>
            )}
          </div>

          {/* 魔物脚下完全透明无黑框的刃形血条 + 黄金护甲菱晶 */}
          <div className={`v17-enemy-gauge ${styles.framelessEnemyGauge} ${isBoss ? 'boss' : ''}`}>
            <div className="v17-enemy-head">
              <span className={`v17-shield-diamond v10-num ${enemy.brokenTurns > 0 ? 'broken' : ''}`} title="重岩护甲层数">
                <b>{enemy.brokenTurns > 0 ? '破' : enemy.armorStacks}</b>
              </span>
              <strong className="v17-enemy-name">{enemy.name}</strong>
              <span className={`v8-wax-chip v17-enemy-niche ${isBoss ? 'wine' : ''}`}>
                {isBoss ? '区域领主' : enemy.nicheLabel}
              </span>
              <span className="v17-enemy-hp v10-num">{enemy.hp} / {enemy.maxHp}</span>
            </div>

            <div className="v8-blade-bar hp">
              <div className={`v8-blade-track ${styles.trailTrack}`} style={{ width: '100%', height: 9 }}>
                <div className={styles.hpGhost} style={{ width: `${enemyHpTrail}%` }} />
                <div className="v8-blade-fill hp" style={{ width: `${enemyHpPct}%`, position: 'relative', zIndex: 2 }} />
                {showCombatPreview && previewDamageRatioPct > 0 && (
                  <div
                    className={`v23-hp-preview-slice ${skillPreview?.willKillMax ? 'lethal' : ''}`}
                    style={{
                      left: `${enemyRemainingPctAfterPreview}%`,
                      width: `${previewDamageRatioPct}%`,
                    }}
                    title={`预计伤害 ${skillPreview?.minDamage}~${skillPreview?.maxDamage}`}
                  />
                )}
              </div>
            </div>

            <div className="v17-enemy-foot">
              <ArmorCrystalRow
                stacks={enemy.armorStacks}
                maxDisplay={Math.max(monsterData.initialArmorStacks, 4)}
                brokenTurns={enemy.brokenTurns}
                previewBreakCount={
                  showCombatPreview && skillPreview && !skillPreview.isChantStart
                    ? skillPreview.armorBreakDelta
                    : 0
                }
                willTriggerBreak={Boolean(
                  showCombatPreview && skillPreview && !skillPreview.isChantStart && skillPreview.willTriggerBreak,
                )}
              />
              <div className="ledger-chips">
                {monsterData.traits.includes('HIGH_SPEED') && <span className="v8-wax-chip">高敏易闪避</span>}
                {enemy.burrowed && <span className="v8-wax-chip">钻地规避中</span>}
                {enemy.isCharged && <span className="v8-wax-chip wine">已蓄力（破甲可断）</span>}
                {enemy.dot && (
                  <span className="v8-wax-chip moss">腐蚀 -{enemy.dot.damagePerTurn}({enemy.dot.remainingTurns})</span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 共享前景斜射日光与地尘光雾层：轻扫过主角与魔物周身，把背景、角色、魔物融进同一束光线与空气中 */}
        <div className={styles.stageGodrays} aria-hidden="true" />
        <div className={styles.groundAtmosphere} aria-hidden="true" />
      </div>

      {/* 3. 贴底完全无黑框操作区：左侧无框角色状态 + 紧邻横向雕金技能铭牌 + 药水与施放刃键 */}
      <div className={`v17-player-stage v18-player-stage ${styles.framelessFooter}`}>
        <div
          key={enemyPhase && hitFx ? `hud-hurt-${hitFx.key}` : playerPhase && hitFx ? `hud-act-${hitFx.key}` : 'hud-idle'}
          className={`v16-hero-hud v17-hero-hud ${styles.framelessHeroVitals} ${
            enemyPhase && hitFx && hitFx.enemyDmg > 0 ? styles.heroHurt : ''
          }`}
          aria-label="开拓者战斗状态"
        >
          <div className="v16-blade-gauges">
            <div className="v16-hero-title-line">
              <span className={`${styles.inlineLv} v10-num`}>Lv.{gameState.player.level}</span>
              <strong>{gameState.player.name}</strong>
              <span>{player.className}</span>
            </div>
            <div className={`${styles.heroAttrSub} v10-num`}>
              攻 {player.atk} · 魔 {player.matk} · 防 {effectiveDef} · 速 {player.spd}
            </div>

            <div className="v8-blade-bar hp">
              <div className={`v8-blade-track v16-hp-track ${styles.trailTrack}`}>
                <div className={styles.hpGhost} style={{ width: `${playerHpTrail}%` }} />
                <div className="v8-blade-fill hp" style={{ width: `${playerHpPct}%`, position: 'relative', zIndex: 2 }} />
              </div>
              <span className="v8-blade-val v10-num">{player.hp}/{player.maxHp}</span>
            </div>

            <div className="v8-blade-bar eth">
              <div className="v8-blade-track v16-eth-track">
                <div className="v8-blade-fill eth" style={{ width: `${playerEthPct}%` }} />
              </div>
              <span className="v8-blade-val v10-num">{player.ether}/{player.maxEther}</span>
            </div>

            {(player.shield > 0 ||
              player.chanting ||
              player.enchant ||
              player.counterStance ||
              player.corrodedTurns > 0) && (
              <div className="ledger-chips" style={{ marginTop: 2 }}>
                {player.shield > 0 && <span className="v8-wax-chip moss">护盾 {player.shield}</span>}
                {player.chanting && <span className="v8-wax-chip">[咏唱] {player.chanting.skillName}</span>}
                {player.enchant && (
                  <span className="v8-wax-chip wine">
                    [附魔] {player.enchant.skillName}({player.enchant.remainingTurns})
                  </span>
                )}
                {player.counterStance && (
                  <span className="v8-wax-chip moss">
                    [反击] 减伤{Math.round(player.counterStance.damageReduction * 100)}%
                  </span>
                )}
                {player.corrodedTurns > 0 && <span className="v8-wax-chip wine">腐蚀({player.corrodedTurns})</span>}
              </div>
            )}
          </div>
        </div>

        {ongoing && (
          <div className={`v18-gbf-deck ${styles.framelessDeck}`} aria-label="碧蓝雕金手绘战技铭牌">
            {/* 选中或悬停技策说明 + 实时伤害/破甲策略预判徽记 */}
            <div className={`v18-gbf-brief v17-skill-caption ${styles.framelessBrief}`}>
              <div className="v23-brief-wrap">
                <div className="v18-brief-line">
                  <strong className="v18-brief-name">
                    {player.chanting
                      ? `✦ 咏唱就绪 · ${player.chanting.skillName}`
                      : previewSkill.name}
                  </strong>
                  {!player.chanting && previewSkill.tags.length > 0 && (
                    <span className={`v18-brief-tag ${getSkillToneClass(previewSkill)}`}>
                      {previewSkill.tags.map((t) => TAG_NAMES[t]).join(' · ')}
                    </span>
                  )}
                  <span className="v18-brief-desc">
                    {player.chanting
                      ? '星素已完成共鸣，点击施放或按 Enter 倾泻高阶破甲冲击！'
                      : previewSkill.description}
                  </span>
                  {!player.chanting && previewSkill.optionalReagent && (
                    <label className="v17-reagent-pill">
                      <input
                        type="checkbox"
                        checked={preferReagent}
                        onChange={(e) => setPreferReagent(e.target.checked)}
                      />
                      <span>
                        催化 {getMaterialById(previewSkill.optionalReagent.materialId).name}×
                        {previewSkill.optionalReagent.qty}（持{player.reagents[previewSkill.optionalReagent.materialId] ?? 0}）
                      </span>
                    </label>
                  )}
                </div>

                {showCombatPreview && skillPreview && (
                  <div className="v23-preview-badges" aria-label="招式实时战术预判">
                    {skillPreview.isDamageSkill && (
                      <span className="v23-pv-badge dmg v10-num">
                        {skillPreview.isChantStart ? '蓄力预计 ' : '预计伤害 '}
                        {skillPreview.minDamage === skillPreview.maxDamage
                          ? skillPreview.minDamage
                          : `${skillPreview.minDamage}~${skillPreview.maxDamage}`}
                        {skillPreview.hitCount > 1 ? ` (${skillPreview.hitCount}段)` : ''}
                      </span>
                    )}
                    {skillPreview.willKillMax && (
                      <span className="v23-pv-badge kill">
                        {skillPreview.willKillMin ? '✦ 必杀斩落' : '可斩杀!'}
                      </span>
                    )}
                    {skillPreview.armorBreakDelta > 0 && (
                      <span className={`v23-pv-badge ${skillPreview.willTriggerBreak ? 'break' : 'dmg'}`}>
                        削甲 -{skillPreview.armorBreakDelta}
                        {skillPreview.willTriggerBreak ? ' → 触发破防!' : ''}
                      </span>
                    )}
                    {skillPreview.willInterruptCharge && (
                      <span className="v23-pv-badge break">⚡ 打断蓄力!</span>
                    )}
                    {skillPreview.shieldGain > 0 && (
                      <span className="v23-pv-badge shield">护盾 +{skillPreview.shieldGain}</span>
                    )}
                    {skillPreview.countersBurrow && (
                      <span className="v23-pv-badge hit">破除钻地</span>
                    )}
                    {skillPreview.guaranteedHit && (
                      <span className="v23-pv-badge hit">必中</span>
                    )}
                    {skillPreview.canBeEvaded && (
                      <span className="v23-pv-badge warn">目标高敏可闪避</span>
                    )}
                    {skillPreview.noteTag && (
                      <span className="v23-pv-badge">{skillPreview.noteTag}</span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* 单排紧凑横向：技能铭牌 + 药水 + 施放刃键 */}
            <div className={`v18-gbf-row ${styles.framelessRow}`}>
              {!player.chanting ? (
                <div className="v18-gbf-plates" role="radiogroup" aria-label="战术技能铭牌">
                  {classSkills.map((sk, idx) => {
                    const isSel = idx === selectedIdx;
                    const testAct: CombatAction = {
                      type: 'USE_SKILL',
                      skillId: sk.id,
                      useReagent: Boolean(
                        preferReagent &&
                          sk.optionalReagent &&
                          (player.reagents[sk.optionalReagent.materialId] ?? 0) >= sk.optionalReagent.qty,
                      ),
                      targetIndex: resolvedTargetIdx,
                    };
                    const usable = canExecuteAction(combat, testAct).ok;
                    const costShort = sk.consumesShieldAsTrueDamage
                      ? `${sk.etherCost}+盾`
                      : sk.etherCost > 0
                        ? `-${sk.etherCost}`
                        : `+${sk.etherGain}`;
                    const skillArtUrl = getItemIconUrl(sk.id);
                    const toneCls = getSkillToneClass(sk);
                    const primaryTag = sk.tags[0] ? TAG_NAMES[sk.tags[0]] : null;
                    const counterHint = getSkillCounterHint(
                      sk,
                      intent?.type,
                      enemy.armorStacks,
                      enemy.brokenTurns,
                      enemy.burrowed,
                    );

                    return (
                      <button
                        key={sk.id}
                        type="button"
                        role="radio"
                        aria-checked={isSel}
                        disabled={isTurnBusy}
                        className={`v18-gbf-plate ${toneCls} ${isSel ? 'selected' : ''} ${!usable ? 'lacking' : ''} ${
                          counterHint ? `is-counter-match tone-${counterHint.tone}` : ''
                        }`}
                        onMouseEnter={() => setHoveredIdx(idx)}
                        onMouseLeave={() => setHoveredIdx((prev) => (prev === idx ? null : prev))}
                        onClick={() => {
                          if ((quickCastSkill || isSel) && usable && !isTurnBusy) {
                            setSelectedIdx(idx);
                            executeTurn(testAct);
                          } else {
                            setSelectedIdx(idx);
                          }
                        }}
                      >
                        {counterHint && (
                          <span
                            className={`${styles.counterTip} ${
                              counterHint.tone === 'crimson'
                                ? styles.counterTipCrimson
                                : counterHint.tone === 'emerald'
                                  ? styles.counterTipEmerald
                                  : styles.counterTipGold
                            }`}
                          >
                            ★ {counterHint.label}
                          </span>
                        )}
                        <span className="v18-plate-frame">
                          <span className="v18-plate-accent" aria-hidden="true" />
                          {skillArtUrl ? (
                            <img src={skillArtUrl} alt={sk.name} className="v18-plate-art" />
                          ) : (
                            <span className="v18-plate-fallback">
                              <MedievalGlyph kind="sword" size={24} />
                            </span>
                          )}
                          <span className="v18-plate-inner-rim" aria-hidden="true" />
                          <span className="v18-plate-key v10-num">{idx + 1}</span>
                          {primaryTag && <span className="v18-plate-tag">{primaryTag}</span>}
                          <span className={`v18-plate-cost v10-num ${sk.etherCost > 0 ? 'spend' : 'gain'}`}>
                            {costShort}
                          </span>
                        </span>
                        <span className="v18-plate-nameplate">{sk.name}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="v18-gbf-plate tone-chant selected">
                  <span className="v18-plate-frame">
                    <span className="v18-plate-accent" aria-hidden="true" />
                    {getItemIconUrl(player.chanting.skillId) ? (
                      <img
                        src={getItemIconUrl(player.chanting.skillId)}
                        alt={player.chanting.skillName}
                        className="v18-plate-art"
                      />
                    ) : (
                      <span className="v18-plate-fallback">✦</span>
                    )}
                    <span className="v18-plate-inner-rim" aria-hidden="true" />
                    <span className="v18-plate-tag">咏唱</span>
                  </span>
                  <span className="v18-plate-nameplate">{player.chanting.skillName}</span>
                </div>
              )}

              <div className={`v18-gbf-subbar ${styles.framelessSubbar}`}>
                <div className="v18-gbf-potions">
                  {CONSUMABLES_DATA.map((cons) => {
                    const act: CombatAction = { type: 'USE_CONSUMABLE', consumableId: cons.id };
                    const chk = canExecuteAction(combat, act);
                    const qty = player.consumables[cons.id] ?? 0;
                    const ic = getItemIconUrl(cons.id);
                    return (
                      <button
                        key={cons.id}
                        type="button"
                        className="v18-potion-crest"
                        disabled={!chk.ok}
                        title={chk.ok ? `${cons.name}：${cons.description}` : `${cons.name}（${chk.reason}）`}
                        onClick={() => executeTurn(act)}
                      >
                        {ic && <img src={ic} alt={cons.name} />}
                        <b className="v10-num">{qty}</b>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  className="v17-blade-cast-btn v18-cast-btn"
                  disabled={!actionCheck.ok || isTurnBusy}
                  onClick={() => executeTurn(pendingAction)}
                >
                  <span className="v17-blade-cast-inner">
                    <MedievalGlyph kind="sword" size={17} />
                    <span>
                      <strong>
                        {isTurnBusy
                          ? turnPhase === 'ENEMY_TURN'
                            ? '敌方行动中…'
                            : '招式结算中…'
                          : player.chanting
                            ? '释放咏唱'
                            : `施放「${activeSkill.name}」`}
                      </strong>
                      <small>
                        {isTurnBusy
                          ? '请观战回合交锋'
                          : actionCheck.ok
                            ? quickCastSkill
                              ? '单击速出已开启 · 或按 Enter 出招'
                              : '再次点击技能或 Enter 出招'
                            : actionCheck.reason}
                      </small>
                    </span>
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 居中战果与战利品结算卷轴 */}
      {!ongoing && (() => {
        const levelUpEvents = combat.log.filter((ev) => ev.type === 'PLAYER_LEVELED_UP');
        const notableQuestLogs = gameState.logs
          .slice(0, 5)
          .filter(
            (l) =>
              l.type === 'QUEST_READY' ||
              l.type === 'ROAD_STATUS_CHANGED' ||
              l.type === 'ECOLOGY_EVENT_RESOLVED',
          );
        const defeatedIds = (combat.enemies ?? [combat.enemy])
          .filter((e) => !e.fled)
          .map((e) => e.monsterId);
        const ecoRipple =
          combat.status === 'VICTORY'
            ? buildEcologyMarketRipple(gameState, currentNode.regionId, {
                kind: 'COMBAT',
                defeatedMonsterIds: defeatedIds,
              })
            : null;
        const staminaInfo = getPlayerStamina(gameState.player);
        const availableNodeMonsters = currentNode.encounterPool.filter(
          (entry) => getMonsterRespawnCooldownDays(gameState, entry.monsterId) === 0,
        );
        const canReexplore =
          combat.status === 'VICTORY' &&
          currentNode.encounterPool.length > 0 &&
          availableNodeMonsters.length > 0;
        const reexploreDisableReason =
          currentNode.encounterPool.length === 0
            ? '当前据点无野外巡查池'
            : availableNodeMonsters.length === 0
              ? '区域领主重生冷却中'
              : null;

        return (
          <div className="v10-settlement-backdrop" role="dialog" aria-modal="true" aria-label="战斗结果与战利品结算">
            <div className="v10-settlement-card">
              <div
                className={`v10-settlement-head ${
                  combat.status === 'VICTORY'
                    ? isBoss
                      ? 'boss'
                      : 'victory'
                    : combat.status === 'DEFEAT'
                      ? 'defeat'
                      : ''
                }`}
              >
                <span className="kicker-tag" style={{ color: '#e8d29a' }}>
                  {combat.status === 'VICTORY'
                    ? isBoss
                      ? '区域领主讨伐凯旋'
                      : '荒野交锋凯旋'
                    : combat.status === 'DEFEAT'
                      ? '星环公会紧急救援'
                      : '交锋中断'}
                </span>
                <h2>
                  {combat.status === 'VICTORY'
                    ? isBoss
                      ? `击败领主「${enemy.name}」！`
                      : `讨伐「${enemy.name}」胜利！`
                    : combat.status === 'DEFEAT'
                      ? '力竭获救 · 返回灰棘堡'
                      : `「${enemy.name}」遁入荒野`}
                </h2>
                <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                  <span className="v7-parchment-chip">历时 {combat.turn} 回合</span>
                  {combat.status === 'VICTORY' && combat.triggeredBreakKill && (
                    <span className="v7-parchment-chip danger">破防击杀 · 掉落品质提升</span>
                  )}
                </div>
              </div>

              {combat.status === 'VICTORY' && (
                <>
                  {(aiNarrative.victoryNarrative?.narrative || gameState.narrative.latestVictoryNarrative) && (
                    <div className="v10-settlement-narrative">
                      {aiNarrative.victoryNarrative && (
                        <div style={{ marginBottom: 6 }}>
                          <span
                            className={`status-tag ${
                              aiNarrative.victoryNarrative.source === 'DEEPSEEK' ? 'ether' : 'gold'
                            }`}
                          >
                            {aiNarrative.victoryNarrative.source === 'PENDING'
                              ? '✦ 星环战记演绎中…'
                              : aiNarrative.victoryNarrative.source === 'DEEPSEEK'
                                ? '✦ DeepSeek 现场战记'
                                : '本地编年史模板'}
                          </span>
                        </div>
                      )}
                      <p style={{ margin: 0 }}>
                        {aiNarrative.victoryNarrative?.narrative ?? gameState.narrative.latestVictoryNarrative}
                      </p>
                    </div>
                  )}

                  {lastLoot && (
                    <div className="v10-reward-metrics">
                      <div className="v10-reward-box exp">
                        <span>获得经验值</span>
                        <b className="v10-num">+{lastLoot.expReward} EXP</b>
                      </div>
                      <div className="v10-reward-box copper">
                        <span>获得铜币赏金</span>
                        <b className="v10-num">+{lastLoot.copperReward} 铜</b>
                      </div>
                    </div>
                  )}

                  {levelUpEvents.length > 0 && (
                    <div className="v10-levelup-ribbon">
                      ★ {levelUpEvents.map((e) => e.message).join(' ｜ ')}
                    </div>
                  )}

                  <div className="v10-loot-shelf">
                    <div className="v10-loot-shelf-label">战利品收获（已自动收入行囊）</div>
                    {lastLoot && lastLoot.equipmentDrops && lastLoot.equipmentDrops.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 10 }}>
                        {lastLoot.equipmentDrops.map((inst) => {
                          const tpl = getEquipmentById(inst.templateId);
                          const rCfg = getRarityConfig(inst.rarity);
                          const rarityColor = inst.rarity === 'COMMON' ? '#f4ead4' : rCfg.colorHex;
                          const ic = getItemIconUrl(inst.templateId);
                          const hasGreater = inst.rolledAffixes.some((a) => a.isGreater);
                          const allowed = isEquipmentAllowedForClass(tpl, gameState.player.classId);
                          const isEquippedNow =
                            gameState.player.equippedInstances?.[tpl.slot] === inst.instanceId;
                          const curSlotInst = getEquippedInstanceForSlot(gameState.player, tpl.slot);
                          const newStats = computeEquipmentInstanceStats(inst);
                          const curStats = curSlotInst
                            ? computeEquipmentInstanceStats(curSlotInst)
                            : null;
                          const diffPairs = (
                            [
                              ['ATK', newStats.atk - (curStats?.atk ?? 0)],
                              ['MATK', newStats.matk - (curStats?.matk ?? 0)],
                              ['DEF', newStats.def - (curStats?.def ?? 0)],
                              ['SPD', newStats.spd - (curStats?.spd ?? 0)],
                              ['HP', newStats.maxHp - (curStats?.maxHp ?? 0)],
                            ] as const
                          ).filter(([, delta]) => delta !== 0);

                          return (
                            <div
                              key={inst.instanceId}
                              className="v23-drop-gear-card"
                              style={{
                                borderColor: `${rarityColor}88`,
                                boxShadow: `0 0 12px ${rarityColor}26`,
                              }}
                            >
                              <div className="v23-drop-gear-top">
                                {ic && <img src={ic} alt={tpl.name} />}
                                <div style={{ flex: 1, minWidth: 0 }}>
                                  <strong style={{ color: rarityColor, display: 'block', fontSize: '0.92rem' }}>
                                    {formatInstanceDisplayName(inst)}
                                  </strong>
                                  <small style={{ color: '#cbbba0', fontSize: '0.75rem' }}>
                                    {rCfg.label}装备
                                    {inst.rolledAffixes.length > 0
                                      ? ` · ${inst.rolledAffixes.map((a) => `${a.isGreater ? '★' : ''}${a.name}`).join('/')}`
                                      : ' · 底材成品'}
                                    {hasGreater ? ' · 太古!' : ''}
                                  </small>
                                </div>
                                <button
                                  type="button"
                                  className={`v23-equip-now-btn ${isEquippedNow ? 'equipped' : ''}`}
                                  disabled={isEquippedNow || !allowed}
                                  onClick={() => equip(inst.instanceId)}
                                >
                                  {isEquippedNow
                                    ? '✓ 已穿戴'
                                    : !allowed
                                      ? '他职装备'
                                      : '立即换装'}
                                </button>
                              </div>
                              {!isEquippedNow && diffPairs.length > 0 && (
                                <div className="v23-drop-gear-foot">
                                  <div className="v23-diff-chips">
                                    {diffPairs.map(([label, delta]) => (
                                      <span
                                        key={label}
                                        className={`v23-diff-chip v10-num ${delta > 0 ? 'up' : 'down'}`}
                                      >
                                        {label} {delta > 0 ? `+${delta} ▲` : `${delta} ▼`}
                                      </span>
                                    ))}
                                  </div>
                                  <span style={{ fontSize: '0.7rem', color: '#9c8c72' }}>
                                    {curSlotInst
                                      ? `对比「${formatInstanceDisplayName(curSlotInst)}」`
                                      : '当前槽位空置'}
                                  </span>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {lastLoot && lastLoot.drops.length > 0 ? (
                      <div className="v10-loot-grid">
                        {lastLoot.drops.map((d, idx) => {
                          const ic = getItemIconUrl(d.materialId);
                          const isRare = d.slot === 'C' || d.triggeredPity;
                          return (
                            <div
                              key={`${d.slot}-${d.materialId}-${idx}`}
                              className={`v10-loot-tile ${isRare ? 'rare' : ''}`}
                            >
                              {ic && <img src={ic} alt={d.materialName} />}
                              <div style={{ minWidth: 0 }}>
                                <strong>{d.materialName}</strong>
                                <small className="v10-num">
                                  数量 ×{d.qty}
                                  {d.triggeredPity
                                    ? ' · 稀有保底!'
                                    : d.slot === 'C'
                                      ? ' · 稀有部位'
                                      : d.slot === 'A'
                                        ? ' · 必掉素材'
                                        : ' · 额外解剖'}
                                </small>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div style={{ fontSize: '0.8rem', color: '#c4d2e8', padding: '6px 0' }}>
                        本次未解剖出完整素材，已收下全部铜币与经验。
                      </div>
                    )}
                  </div>

                  {notableQuestLogs.length > 0 && (
                    <div className="v10-settlement-notices">
                      {notableQuestLogs.map((l) => (
                        <div key={l.id}>✦ {l.message}</div>
                      ))}
                    </div>
                  )}

                  {ecoRipple && (
                    <div className={`v23-eco-ripple-banner tone-${ecoRipple.tone}`}>
                      <strong>北境生态与行市涟漪 · {ecoRipple.headline}</strong>
                      <p>{ecoRipple.detail}</p>
                    </div>
                  )}
                </>
              )}

              {combat.status === 'DEFEAT' && combat.defeatRescue && (
                <>
                  <p className="v10-settlement-narrative">{combat.defeatRescue.summary}</p>
                  <div className="v10-reward-metrics">
                    <div className="v10-reward-box">
                      <span>救援队支出</span>
                      <b className="v10-num" style={{ color: '#ff9ea9' }}>
                        -{combat.defeatRescue.copperLost} 铜
                      </b>
                    </div>
                    <div className="v10-reward-box">
                      <span>装备与材料</span>
                      <b style={{ color: '#84eab3' }}>零丢失</b>
                    </div>
                  </div>
                </>
              )}

              {combat.status === 'ENEMY_FLED' && (
                <p className="v10-settlement-narrative">
                  「{enemy.name}」趁隙脱身而去，本场未结算战利品，亦无任何战败损失。
                </p>
              )}

              {combat.status === 'VICTORY' ? (
                <div className="v23-settlement-actions">
                  <button
                    type="button"
                    className="btn-wine"
                    disabled={!canConfirmSettlement || !canReexplore}
                    title={reexploreDisableReason ?? '立即继续巡查当前地点并遭遇下一场战斗 [R]'}
                    onClick={reexploreCurrentNode}
                  >
                    <span className="diamond-mark filled" />
                    <span>
                      {canReexplore
                        ? `继续巡查遇敌（1时 · 余精力 ${staminaInfo.stamina}/${staminaInfo.maxStamina}）[R]`
                        : reexploreDisableReason ?? '当前无法继续巡查'}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="btn-ink-line"
                    disabled={!canConfirmSettlement}
                    onClick={dismissCombat}
                  >
                    <span>收下战利品 · 返回营地 [Enter]</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn-wine"
                  style={{ width: '100%', padding: '11px 18px', fontSize: '0.94rem' }}
                  disabled={!canConfirmSettlement}
                  onClick={dismissCombat}
                >
                  <span className="diamond-mark filled" />
                  <span>
                    {combat.status === 'DEFEAT'
                      ? '回到灰棘堡整顿行装 [Enter]'
                      : '收下战利品 · 返回营地 [Enter]'}
                  </span>
                </button>
              )}
            </div>
          </div>
        );
      })()}

      {showLog && (
        <div
          className="tac-frame"
          style={{
            position: 'absolute',
            top: 124,
            left: 24,
            width: 'min(370px, 38vw)',
            maxHeight: 260,
            padding: 12,
            borderRadius: 10,
            zIndex: 35,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            background: 'rgba(19, 17, 15, 0.95)',
            border: '1px solid rgba(216, 184, 120, 0.56)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="kicker-tag">交锋明细 ({combat.log.length})</span>
            <button type="button" className="btn-quiet" onClick={() => setShowLog(false)}>关闭</button>
          </div>
          <div className="chronicle-log-stream" style={{ maxHeight: 200 }}>
            {[...combat.log].reverse().map((ev, idx) => (
              <div
                key={`${ev.turn}-${idx}`}
                className={`chronicle-log-entry ${
                  ev.type === 'ARMOR_BROKEN' || ev.type === 'COMBAT_VICTORY'
                    ? 'victory'
                    : ev.actor === 'ENEMY' && ev.type === 'DAMAGE_DEALT'
                      ? 'danger'
                      : ''
                }`}
              >
                <time>[R{ev.turn}]</time>
                <span>{ev.message}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
