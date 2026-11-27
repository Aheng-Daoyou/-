import { FALLBACK_TEMPLATES_DATA } from '../data.ts';
import { createRngState, nextInt, type RngState } from '../rng.ts';
import type {
  FacilityId,
  GameState,
  NarrativeMemoryState,
  TemplateCategory,
} from '../types.ts';

export type TemplateVariables = Readonly<Record<string, string | number>>;

export interface RenderedTemplateResult {
  readonly category: TemplateCategory;
  readonly templateIndex: number;
  readonly text: string;
  readonly rng: RngState;
}

export interface StateTemplateRenderResult {
  readonly category: TemplateCategory;
  readonly templateIndex: number;
  readonly text: string;
  readonly rng: RngState;
  readonly narrative: NarrativeMemoryState;
}

export function createInitialNarrativeMemory(): NarrativeMemoryState {
  return {
    lastTemplateIndices: {},
    latestTavernGossip: null,
    latestVictoryNarrative: null,
  };
}

/**
 * 纯函数变量插值：将模板中的 `{key}` 替换为对应变量字符串。
 */
export function interpolateTemplate(template: string, variables: TemplateVariables): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key: string) => {
    if (Object.prototype.hasOwnProperty.call(variables, key)) {
      return String(variables[key]);
    }
    return match;
  });
}

export type TemplateFilter = (template: string, index: number) => boolean;

export type GuildTimePeriod = 'morning' | 'afternoon' | 'evening' | 'night';

const RED_IRON_GORGE_REGION_ID = 'region_red_iron_gorge';
const ROAD_BLOCKADE_GOSSIP_KEYWORD = '商路再不疏通';
const IRONCLAD_BEAR_STIRRING_KEYWORD = '铁甲岩熊又翻身了';

/**
 * 基于确定性 RNG 从 data/templates/fallback_templates.json 指定分类中抽取文案并插值。
 * 若传入 `filter`，仅在通过过滤的候选下标中抽取（若全部被过滤则安全回退至全量池）。
 * 若传入 `lastIndex` 且候选条数 > 1，则避开上一条索引，防止连续两次出现重复单调文案。
 */
export function renderTemplateWithRng(
  category: TemplateCategory,
  variables: TemplateVariables,
  rng: RngState,
  options?: {
    readonly lastIndex?: number;
    readonly filter?: TemplateFilter;
  },
): RenderedTemplateResult {
  const pool = FALLBACK_TEMPLATES_DATA[category];
  if (!pool || pool.length === 0) {
    return {
      category,
      templateIndex: 0,
      text: '',
      rng,
    };
  }

  let eligibleIndices: number[] = [];
  for (let i = 0; i < pool.length; i += 1) {
    if (!options?.filter || options.filter(pool[i], i)) {
      eligibleIndices.push(i);
    }
  }
  if (eligibleIndices.length === 0) {
    eligibleIndices = pool.map((_, i) => i);
  }

  let pickedIndex = eligibleIndices[0];
  let nextRng = rng;

  if (eligibleIndices.length === 1) {
    pickedIndex = eligibleIndices[0];
  } else if (
    options?.lastIndex !== undefined &&
    eligibleIndices.includes(options.lastIndex)
  ) {
    const candidates = eligibleIndices.filter((idx) => idx !== options.lastIndex);
    const [rawPick, rngAfter] = nextInt(rng, 0, candidates.length - 1);
    nextRng = rngAfter;
    pickedIndex = candidates[rawPick] ?? candidates[0];
  } else {
    const [rawPick, rngAfter] = nextInt(rng, 0, eligibleIndices.length - 1);
    nextRng = rngAfter;
    pickedIndex = eligibleIndices[rawPick] ?? eligibleIndices[0];
  }

  const rawTemplate = pool[pickedIndex] ?? pool[0];
  return {
    category,
    templateIndex: pickedIndex,
    text: interpolateTemplate(rawTemplate, variables),
    rng: nextRng,
  };
}

/**
 * 从 GameState 读取防重复索引与确定性 RNG，渲染模板并返回更新后的 rng 与 narrative 快照。
 */
export function renderTemplateFromState(
  state: Pick<GameState, 'rng' | 'narrative'>,
  category: TemplateCategory,
  variables: TemplateVariables,
  options?: { readonly filter?: TemplateFilter },
): StateTemplateRenderResult {
  const lastIndex = state.narrative?.lastTemplateIndices?.[category];
  const rendered = renderTemplateWithRng(category, variables, state.rng, {
    lastIndex,
    filter: options?.filter,
  });
  const nextNarrative: NarrativeMemoryState = {
    ...(state.narrative ?? createInitialNarrativeMemory()),
    lastTemplateIndices: {
      ...(state.narrative?.lastTemplateIndices ?? {}),
      [category]: rendered.templateIndex,
    },
  };

  return {
    category,
    templateIndex: rendered.templateIndex,
    text: rendered.text,
    rng: rendered.rng,
    narrative: nextNarrative,
  };
}

/**
 * 基于固定种子键（不消耗主游戏 RNG）渲染只读展示模板（例如城镇设施 NPC 问候）。
 */
export function renderTemplateBySeed(
  category: TemplateCategory,
  variables: TemplateVariables,
  seedKey: string | number,
  options?: { readonly lastIndex?: number; readonly filter?: TemplateFilter },
): string {
  const localRng = createRngState(seedKey);
  return renderTemplateWithRng(category, variables, localRng, options).text;
}

/**
 * 判断全线商路是否至少存在一条警戒（HAZARD）或封锁（BLOCKED）路段。
 */
export function hasAnyDisruptedRoad(state: Pick<GameState, 'world'>): boolean {
  return Object.values(state.world.edgeStatuses).some(
    (status) => status === 'BLOCKED' || status === 'HAZARD',
  );
}

/**
 * 判断赤铁矿谷是否正处于击败「铁甲岩熊」后的 14 日丰饶期。
 */
export function isRedIronGorgeBountiful(state: Pick<GameState, 'ecology'>): boolean {
  const gorgeEco = state.ecology[RED_IRON_GORGE_REGION_ID];
  if (!gorgeEco) return false;
  return gorgeEco.bountifulDaysLeft > 0 || gorgeEco.activeEvent?.type === 'BOUNTIFUL_HARVEST';
}

export interface TavernGossipSelectionSpec {
  readonly category: 'tavern_gossip' | 'tavern_gossip_bountiful';
  readonly filter?: TemplateFilter;
  readonly hasRoadDisruption: boolean;
  readonly redIronGorgeBountiful: boolean;
  readonly bountifulDaysLeft: number;
}

/**
 * 按当前世界状态（商路通断、赤铁矿谷 14 日丰饶期）计算酒馆本地传闻的模板分类与过滤规则。
 * - 全线商路畅通时：过滤“商路再不疏通”类文案；
 * - 赤铁矿谷处于 14 日丰饶期（铁甲岩熊已击败）时：不再随出“铁甲岩熊又翻身了”，改随丰饶期专属传闻。
 */
export function selectTavernGossipSpec(
  state: Pick<GameState, 'world' | 'ecology'>,
): TavernGossipSelectionSpec {
  const hasRoadDisruption = hasAnyDisruptedRoad(state);
  const redIronGorgeBountiful = isRedIronGorgeBountiful(state);
  const bountifulDaysLeft = Math.max(
    1,
    state.ecology[RED_IRON_GORGE_REGION_ID]?.bountifulDaysLeft ?? 14,
  );

  if (redIronGorgeBountiful) {
    return {
      category: 'tavern_gossip_bountiful',
      hasRoadDisruption,
      redIronGorgeBountiful,
      bountifulDaysLeft,
    };
  }

  return {
    category: 'tavern_gossip',
    filter: (template) => {
      if (!hasRoadDisruption && template.includes(ROAD_BLOCKADE_GOSSIP_KEYWORD)) {
        return false;
      }
      return true;
    },
    hasRoadDisruption,
    redIronGorgeBountiful,
    bountifulDaysLeft,
  };
}

/**
 * 判断上一条缓存的酒馆传闻是否已经与当前世界状态冲突（例如商路已疏通或铁甲岩熊已击败进入丰饶期）。
 */
export function isTavernGossipStaleForWorld(
  gossipText: string,
  state: Pick<GameState, 'world' | 'ecology'>,
): boolean {
  if (!hasAnyDisruptedRoad(state) && gossipText.includes(ROAD_BLOCKADE_GOSSIP_KEYWORD)) {
    return true;
  }
  if (isRedIronGorgeBountiful(state) && gossipText.includes(IRONCLAD_BEAR_STIRRING_KEYWORD)) {
    return true;
  }
  return false;
}

/**
 * 渲染酒馆展示区当前应显示的传闻文案（纯函数、无副作用）：
 * - 若玩家刚打听过且内容未与当前世界状态冲突，保留该条；
 * - 否则按世界状态过滤规则与日期/玩家名确定性抽取展示一条贴合现状的本地传闻。
 */
export function renderTavernGossipPreview(
  state: Pick<GameState, 'world' | 'ecology' | 'narrative' | 'player'>,
  variables: TemplateVariables,
): string {
  const latest = state.narrative?.latestTavernGossip;
  if (latest && !isTavernGossipStaleForWorld(latest, state)) {
    return latest;
  }

  const spec = selectTavernGossipSpec(state);
  const mergedVariables: TemplateVariables = {
    ...variables,
    bountifulDaysLeft: spec.bountifulDaysLeft,
  };
  const seedKey = `tavern-preview-d${state.world.day}-${state.player.name}-${spec.redIronGorgeBountiful ? 'bountiful' : 'normal'}-${spec.hasRoadDisruption ? 'disrupted' : 'open'}`;
  return renderTemplateBySeed(spec.category, mergedVariables, seedKey, {
    filter: spec.filter,
  });
}

const FACILITY_GREETING_INDEX: Readonly<Record<FacilityId, number>> = {
  guild: 4,
  blacksmith: 1,
  market: 2,
  tavern: 3,
};

const GUILD_PERIOD_GREETING_INDEX: Readonly<Record<GuildTimePeriod, number>> = {
  morning: 0,
  afternoon: 5,
  evening: 6,
  night: 7,
};

/**
 * 将 0–23 游戏小时映射为星环公会问候时段：
 * - 05:00–10:59：清晨（morning）
 * - 11:00–17:59：午后（afternoon）
 * - 18:00–21:59：傍晚（evening）
 * - 22:00–04:59：深夜（night，含 00:00）
 */
export function getGuildTimePeriod(hour: number): GuildTimePeriod {
  const normalized = ((Math.floor(hour) % 24) + 24) % 24;
  if (normalized >= 5 && normalized < 11) return 'morning';
  if (normalized >= 11 && normalized < 18) return 'afternoon';
  if (normalized >= 18 && normalized < 22) return 'evening';
  return 'night';
}

/**
 * 根据城镇设施与当前游戏时段返回贴合 NPC 人设的本地问候模板（纯函数、无副作用）。
 * 星环公会按当前游戏小时（清晨/午后/傍晚/深夜）动态切换问候语，避免深夜 00:00 仍显示「早安」。
 */
export function renderFacilityNpcGreeting(
  facilityId: FacilityId,
  playerName: string,
  _day: number,
  hour = 8,
): string {
  const pool = FALLBACK_TEMPLATES_DATA.npc_greeting;
  if (facilityId === 'guild') {
    const period = getGuildTimePeriod(hour);
    const periodIdx = GUILD_PERIOD_GREETING_INDEX[period];
    const template = pool[periodIdx] ?? pool[FACILITY_GREETING_INDEX.guild] ?? pool[0] ?? '';
    return interpolateTemplate(template, { playerName });
  }
  const idx = FACILITY_GREETING_INDEX[facilityId] ?? 0;
  const template = pool[idx] ?? pool[0] ?? '';
  return interpolateTemplate(template, { playerName });
}
