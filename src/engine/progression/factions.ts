import { FACTIONS_DATA, getFactionById, getFactionRank } from '../data.ts';
import { appendFactLogs } from '../logs.ts';
import type { FactEvent, FactionData, FactionRankEntry, FactionRankId, GameState } from '../types.ts';

export const ANVIL_BRONZE_CRAFT_BONUS = 0.06;

export const FACTION_RANK_ORDER: Readonly<Record<FactionRankId, number>> = {
  INITIATE: 0,
  BRONZE: 1,
  SILVER: 2,
};

export interface FactionPerkView {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly requiredRank: FactionRankId;
  readonly requiredRankLabel: string;
  readonly unlocked: boolean;
}

export interface FactionStandingView {
  readonly factionId: string;
  readonly name: string;
  readonly englishName: string;
  readonly tone: string;
  readonly description: string;
  readonly points: number;
  readonly currentRank: FactionRankEntry;
  readonly nextRank: FactionRankEntry | null;
  readonly pointsToNextRank: number;
  readonly progressPct: number;
  readonly isMaxRank: boolean;
  readonly perks: readonly FactionPerkView[];
}

export interface ReputationUpdateResult {
  readonly state: GameState;
  readonly previousPoints: number;
  readonly newPoints: number;
  readonly previousRank: FactionRankEntry;
  readonly newRank: FactionRankEntry;
  readonly rankedUp: boolean;
  readonly events: readonly FactEvent[];
}

export function compareFactionRanks(a: FactionRankId, b: FactionRankId): number {
  return FACTION_RANK_ORDER[a] - FACTION_RANK_ORDER[b];
}

export function meetsFactionRank(
  factionId: string,
  points: number,
  minRank: FactionRankId,
): boolean {
  const current = getFactionRank(factionId, points);
  return compareFactionRanks(current.rank, minRank) >= 0;
}

export function getFactionRankLabel(factionId: string, rankId: FactionRankId): string {
  const faction = getFactionById(factionId);
  const entry = faction.ranks.find((r) => r.rank === rankId);
  return entry ? entry.label : rankId;
}

function buildFactionPerks(
  faction: FactionData,
  currentRank: FactionRankEntry,
): readonly FactionPerkView[] {
  const bronzeLabel = faction.ranks.find((r) => r.rank === 'BRONZE')?.label ?? '青铜';
  const silverLabel = faction.ranks.find((r) => r.rank === 'SILVER')?.label ?? '白银';
  const hasBronze = compareFactionRanks(currentRank.rank, 'BRONZE') >= 0;
  const hasSilver = compareFactionRanks(currentRank.rank, 'SILVER') >= 0;

  switch (faction.id) {
    case 'faction_astral_ring': {
      const extraLootPct = Math.round((faction.perks['silverExtraLootRollChance'] ?? 0.1) * 100);
      return [
        {
          id: 'astral_bronze_promotion',
          label: '称号「边疆巡查员」与二转考核资格',
          description: '开放星环公会二转考核登记（满足等级、领主讨伐与锻炉残片条件后可晋升）。',
          requiredRank: 'BRONZE',
          requiredRankLabel: bronzeLabel,
          unlocked: hasBronze,
        },
        {
          id: 'astral_silver_extra_loot',
          label: `称号「银翼讨伐官」· 战斗额外掉落 +${extraLootPct}%`,
          description: `战斗胜利结算战利品时，额外获得 ${extraLootPct}% 概率追加一次 Slot B 掉落判定。`,
          requiredRank: 'SILVER',
          requiredRankLabel: silverLabel,
          unlocked: hasSilver,
        },
      ];
    }
    case 'faction_anvil_hearth': {
      const fineBonusPct = Math.round((faction.perks['fineAffixBonusChance'] ?? 0.12) * 100);
      return [
        {
          id: 'anvil_bronze_friend',
          label: `炉火协力者认证 · 锻造精工暴击 +${Math.round(ANVIL_BRONZE_CRAFT_BONUS * 100)}%`,
          description: '获得霍尔格铁匠铺的认可，优先承接矿谷古代遗珍回收委托。',
          requiredRank: 'BRONZE',
          requiredRankLabel: bronzeLabel,
          unlocked: hasBronze,
        },
        {
          id: 'anvil_silver_masterwork',
          label: `称号「大炉匠之友」· 锻造精工暴击 +${fineBonusPct}%`,
          description: '铁砧行会最高礼遇，后续高阶重铸与双槽附魔的前置认证。',
          requiredRank: 'SILVER',
          requiredRankLabel: silverLabel,
          unlocked: hasSilver,
        },
      ];
    }
    case 'faction_golden_scales': {
      const buyPct = Math.round((faction.perks['buyDiscountRatio'] ?? 0.1) * 100);
      const sellPct = Math.round((faction.perks['sellBonusRatio'] ?? 0.1) * 100);
      return [
        {
          id: 'scales_bronze_partner',
          label: '契约行商名录',
          description: '成为灰棘堡金色天平商行登记客商，掌握每日行市看板风向。',
          requiredRank: 'BRONZE',
          requiredRankLabel: bronzeLabel,
          unlocked: hasBronze,
        },
        {
          id: 'scales_silver_envoy',
          label: `称号「天平特使」· 买入 -${buyPct}% / 卖出 +${sellPct}%`,
          description: `购买商行材料、药剂与精选装备享 ${100 - buyPct}% 折扣价；出售材料与补给享 +${sellPct}% 收购溢价（盲盒、装备回收与防套利底线品除外）。`,
          requiredRank: 'SILVER',
          requiredRankLabel: silverLabel,
          unlocked: hasSilver,
        },
      ];
    }
    case 'faction_emerald_vigil': {
      const codexMult = faction.perks['codexProgressMultiplier'] ?? 2;
      return [
        {
          id: 'emerald_bronze_recorder',
          label: '修会记录者',
          description: '获准查阅北境地脉与魔物生态位分类档案。',
          requiredRank: 'BRONZE',
          requiredRankLabel: bronzeLabel,
          unlocked: hasBronze,
        },
        {
          id: 'emerald_silver_observer',
          label: `称号「生态观测者」· 图鉴解剖进度 ×${codexMult}`,
          description: '战斗击杀魔物时生态图鉴解剖记录速度翻倍。',
          requiredRank: 'SILVER',
          requiredRankLabel: silverLabel,
          unlocked: hasSilver,
        },
      ];
    }
    case 'faction_astral_dawn': {
      const discountPct = Math.round((faction.perks['rescueAndRestDiscountRatio'] ?? 0.2) * 100);
      return [
        {
          id: 'dawn_bronze_vigil',
          label: '圣堂守夜契约',
          description: '获准进入东侧星光礼拜堂祈祷，并查阅星环古教历法与地脉封印记录。',
          requiredRank: 'BRONZE',
          requiredRankLabel: bronzeLabel,
          unlocked: hasBronze,
        },
        {
          id: 'dawn_silver_warden',
          label: `称号「晨星守夜人」· 整休与战败救援费 -${discountPct}%`,
          description: '圣堂祈福使酒馆壁炉整休费用与星环战败救援损耗均降低 20%。',
          requiredRank: 'SILVER',
          requiredRankLabel: silverLabel,
          unlocked: hasSilver,
        },
      ];
    }
    case 'faction_verdant_root': {
      const gatherPct = Math.round((faction.perks['gatherYieldBonusRatio'] ?? 0.15) * 100);
      return [
        {
          id: 'root_bronze_listener',
          label: '星苔潮汐秘语',
          description: '承接林道祭司奥尔德的生态祷祝，获知荒野采集脉动的微光指引。',
          requiredRank: 'BRONZE',
          requiredRankLabel: bronzeLabel,
          unlocked: hasBronze,
        },
        {
          id: 'root_silver_symbiote',
          label: `称号「苍根行者」· 荒野采集收益 +${gatherPct}%`,
          description: '荒野采集成功概率与额外收获率提升 15%，与丰饶期可叠加生效。',
          requiredRank: 'SILVER',
          requiredRankLabel: silverLabel,
          unlocked: hasSilver,
        },
      ];
    }
    default:
      return [];
  }
}

export function buildFactionStandingView(
  state: Pick<GameState, 'reputation'>,
  factionId: string,
): FactionStandingView {
  const faction = getFactionById(factionId);
  const points = Math.max(0, Math.floor(state.reputation[factionId] ?? 0));
  const currentRank = getFactionRank(factionId, points);
  const currentIdx = faction.ranks.findIndex((r) => r.rank === currentRank.rank);
  const nextRank =
    currentIdx >= 0 && currentIdx + 1 < faction.ranks.length
      ? faction.ranks[currentIdx + 1]
      : null;

  let progressPct = 100;
  let pointsToNextRank = 0;
  if (nextRank) {
    const span = Math.max(1, nextRank.minPoints - currentRank.minPoints);
    const gainedInTier = Math.max(0, points - currentRank.minPoints);
    progressPct = Math.min(100, Math.round((gainedInTier / span) * 100));
    pointsToNextRank = Math.max(0, nextRank.minPoints - points);
  }

  return {
    factionId: faction.id,
    name: faction.name,
    englishName: faction.englishName,
    tone: faction.tone,
    description: faction.description,
    points,
    currentRank,
    nextRank,
    pointsToNextRank,
    progressPct,
    isMaxRank: nextRank === null,
    perks: buildFactionPerks(faction, currentRank),
  };
}

export function buildAllFactionStandings(
  state: Pick<GameState, 'reputation'>,
): readonly FactionStandingView[] {
  return FACTIONS_DATA.map((faction) => buildFactionStandingView(state, faction.id));
}

/**
 * 纯函数：为指定势力增加声望，自动判定阶位晋升并发出 FACTION_RANK_UP 事实事件。
 */
export function addFactionReputation(
  state: GameState,
  factionId: string,
  delta: number,
  options?: { readonly appendToLogs?: boolean },
): ReputationUpdateResult {
  const faction = getFactionById(factionId);
  const safeDelta = Math.max(0, Math.floor(delta));
  const previousPoints = Math.max(0, Math.floor(state.reputation[factionId] ?? 0));
  const newPoints = previousPoints + safeDelta;
  const previousRank = getFactionRank(factionId, previousPoints);
  const newRank = getFactionRank(factionId, newPoints);
  const rankedUp = compareFactionRanks(newRank.rank, previousRank.rank) > 0;

  let nextState: GameState = {
    ...state,
    reputation: {
      ...state.reputation,
      [factionId]: newPoints,
    },
  };

  const events: FactEvent[] = [];
  if (rankedUp) {
    const titleSuffix = newRank.title ? `，获颁称号「${newRank.title}」` : '';
    const standing = buildFactionStandingView(nextState, factionId);
    const newlyUnlocked = standing.perks
      .filter((p) => p.requiredRank === newRank.rank && p.unlocked)
      .map((p) => p.label);
    const perkSuffix = newlyUnlocked.length > 0 ? `（已解锁权益：${newlyUnlocked.join('；')}）` : '';

    const rankEvent: FactEvent = {
      turn: 0,
      type: 'FACTION_RANK_UP',
      actor: 'PLAYER',
      message: `🏅 声望晋升！「${faction.name}」阶位由「${previousRank.label}」提升至「${newRank.label}」${titleSuffix}${perkSuffix}！`,
      payload: {
        factionId: faction.id,
        factionName: faction.name,
        previousRank: previousRank.rank,
        newRank: newRank.rank,
        newRankLabel: newRank.label,
        title: newRank.title,
        points: newPoints,
      },
    };
    events.push(rankEvent);
    if (options?.appendToLogs !== false) {
      nextState = appendFactLogs(nextState, [rankEvent]);
    }
  }

  return {
    state: nextState,
    previousPoints,
    newPoints,
    previousRank,
    newRank,
    rankedUp,
    events,
  };
}
