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

/**
 * 基于确定性 RNG 从 data/templates/fallback_templates.json 指定分类中抽取文案并插值。
 * 若传入 `lastIndex` 且模板库条数 > 1，则避开上一条索引，防止连续两次出现重复单调文案。
 */
export function renderTemplateWithRng(
  category: TemplateCategory,
  variables: TemplateVariables,
  rng: RngState,
  options?: { readonly lastIndex?: number },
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

  let pickedIndex = 0;
  let nextRng = rng;

  if (pool.length === 1) {
    pickedIndex = 0;
  } else if (
    options?.lastIndex !== undefined &&
    options.lastIndex >= 0 &&
    options.lastIndex < pool.length
  ) {
    const [rawPick, rngAfter] = nextInt(rng, 0, pool.length - 2);
    nextRng = rngAfter;
    pickedIndex = rawPick >= options.lastIndex ? rawPick + 1 : rawPick;
  } else {
    const [rawPick, rngAfter] = nextInt(rng, 0, pool.length - 1);
    nextRng = rngAfter;
    pickedIndex = rawPick;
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
): StateTemplateRenderResult {
  const lastIndex = state.narrative?.lastTemplateIndices?.[category];
  const rendered = renderTemplateWithRng(category, variables, state.rng, { lastIndex });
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
  options?: { readonly lastIndex?: number },
): string {
  const localRng = createRngState(seedKey);
  return renderTemplateWithRng(category, variables, localRng, options).text;
}

const FACILITY_GREETING_INDEX: Readonly<Record<FacilityId, number>> = {
  guild: 4,
  blacksmith: 1,
  market: 2,
  tavern: 3,
};

/**
 * 根据城镇设施返回贴合 NPC 人设的本地问候模板（纯函数、无副作用）。
 */
export function renderFacilityNpcGreeting(
  facilityId: FacilityId,
  playerName: string,
  day: number,
): string {
  const pool = FALLBACK_TEMPLATES_DATA.npc_greeting;
  if (facilityId === 'guild' && day > 1 && day % 2 === 0 && pool[0]) {
    return interpolateTemplate(pool[0], { playerName });
  }
  const idx = FACILITY_GREETING_INDEX[facilityId] ?? 0;
  const template = pool[idx] ?? pool[0] ?? '';
  return interpolateTemplate(template, { playerName });
}
