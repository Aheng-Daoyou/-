import {
  buildRegionEcologySummaries,
  buildStoryChapterViews,
  getClassById,
  getMaterialMarketQuotes,
  getMonsterById,
  getQuestById,
  getRoadStatusLabel,
  NPCS_DATA,
  type FactEvent,
  type GameState,
} from '../engine/index.ts';
import type { AiKeyNodeIntent, AiNarrationRequest } from './schemas.ts';

/**
 * 极简只读世界观与风格系统提示词（参考 lore/ 圣经基调，严禁 AI 发明数值或输出越权字段）。
 */
export function buildSystemPrompt(expectedIntent: AiKeyNodeIntent): string {
  return [
    '你是西幻单机 RPG《卡莱恩编年史》的古典编年史叙事官，背景位于北境边境要塞「灰棘堡」、青苔林道与赤铁矿谷。',
    '核心铁律（必须严格遵守）：',
    '1. 事实先行：你只能基于用户消息提供的【已结算只读事实】进行 1~3 句沉浸式中文文学演绎（45~140字），绝不可篡改或编造未发生的战利品、铜币、血量、声望或任务结果。',
    '2. 严禁输出任何数值修改指令或额外 JSON 字段。',
    `3. 必须且只能输出严格合法的 JSON 对象，仅允许以下 4 个键：{"intent":"${expectedIntent}","speaker":"角色名","narrative":"演出正文","mood":"CALM|URGENT|TRIUMPH|MYSTERIOUS"}。`,
    '4. 保持古典典雅西幻轻小说/战棋 RPG 笔触（贴合《圣兽之王》《火焰纹章》气质），自然贴合人物口吻：酒馆老板娘米拉爽朗温情、星环公会接待艾琳端庄灵动。',
  ].join('\n');
}

function summarizeWorldContext(state: GameState): Record<string, unknown> {
  const cls = getClassById(state.player.classId);
  const ecoSummaries = buildRegionEcologySummaries(state).map((r) => ({
    region: r.regionName,
    preyDensity: r.density.prey,
    predatorDensity: r.density.predator,
    roadStatus: getRoadStatusLabel(r.roadStatus),
    activeEvent: r.activeEvent?.title ?? '平稳',
    bountifulDaysLeft: r.bountifulDaysLeft,
  }));
  const topQuotes = getMaterialMarketQuotes(state)
    .slice()
    .sort((a, b) => Math.abs(b.changeFromBasePct) - Math.abs(a.changeFromBasePct))
    .slice(0, 3)
    .map((q) => ({
      item: q.name,
      buyPrice: q.buyPrice,
      changeFromBasePct: q.changeFromBasePct,
    }));

  return {
    day: state.world.day,
    hour: state.world.hour,
    player: {
      name: state.player.name,
      className: cls.name,
      level: state.player.level,
      copper: state.player.copper,
    },
    ecology: ecoSummaries,
    hotMarket: topQuotes,
    storyProgress: {
      completedActs: state.story.completedChapterIds,
      latestAvailableAct:
        buildStoryChapterViews(state).find((v) => v.status === 'AVAILABLE')?.chapter.title ?? null,
      faithChoices: state.story.choicesMade,
    },
    npcAffinities: NPCS_DATA.map((n) => ({
      name: n.name,
      affinity: state.npcBonds[n.id]?.affinity ?? 0,
    })),
  };
}

/**
 * 节点 1：酒馆闲聊（米拉 · 琥珀杯）
 */
export function buildTavernGossipRequest(
  state: GameState,
  fallbackText: string,
): AiNarrationRequest {
  const lastLoot = state.lastCombatLoot;
  const recentDrops = lastLoot
    ? lastLoot.drops.map((d) => `${d.materialName}×${d.qty}`)
    : [];
  const bearKills = state.codex.mon_ironclad_bear?.kills ?? 0;

  return {
    intent: 'TAVERN_GOSSIP',
    fallbackSpeaker: '米拉 · 琥珀杯',
    fallbackText,
    factSummary: {
      ...summarizeWorldContext(state),
      speakerPersona: '断剑与麦酒酒馆老板娘「米拉 · 琥珀杯」，以对话口吻聊近况与风声',
      ironcladBearDefeatedCount: bearKills,
      latestCombatDrops: recentDrops,
      latestVictoryHint: state.narrative.latestVictoryNarrative ?? null,
    },
  };
}

/**
 * 节点 2：重要委托交接（艾琳 · 星徽）
 */
export function buildKeyQuestHandinRequest(
  state: GameState,
  questId: string,
  stage: 'ACCEPT' | 'COMPLETE',
  fallbackText: string,
): AiNarrationRequest {
  const quest = getQuestById(questId);
  return {
    intent: 'KEY_QUEST_HANDIN',
    fallbackSpeaker: '艾琳 · 星徽',
    fallbackText,
    factSummary: {
      ...summarizeWorldContext(state),
      speakerPersona: '星环冒险者公会首席接待小姐「艾琳 · 星徽」，以优雅亲切的公会口吻回应委托交接',
      questStage: stage === 'COMPLETE' ? '交付结算完成' : '正式接取立档',
      questTitle: quest.name,
      questKind: quest.category,
      rewardCopper: quest.rewards.copper,
      rewardExp: quest.rewards.exp,
      rewardReputation: quest.rewards.reputation,
    },
  };
}

/**
 * 节点 3：击败精英 / 区域领主（棘角古鹿 / 铁甲岩熊）
 */
export function buildEliteOrBossVictoryRequest(
  state: GameState,
  monsterId: string,
  fallbackText: string,
): AiNarrationRequest {
  const mon = getMonsterById(monsterId);
  const loot = state.lastCombatLoot;
  return {
    intent: 'ELITE_OR_BOSS_VICTORY',
    fallbackSpeaker: mon.niche === 'LORD' ? '星环编年史 · 领主凯旋' : '星环编年史 · 精英讨伐',
    fallbackText,
    factSummary: {
      ...summarizeWorldContext(state),
      defeatedMonster: {
        name: mon.name,
        niche: mon.niche,
        nicheLabel: mon.nicheLabel,
      },
      settledRewards: loot
        ? {
            exp: loot.expReward,
            copper: loot.copperReward,
            drops: loot.drops.map((d) => `${d.materialName}×${d.qty}`),
            breakKill: loot.slotBEmptyRemoved,
          }
        : null,
    },
  };
}

/**
 * 节点 4：区域重大生态事件爆发（道路警戒/封锁、紧急委托刷出、生态剧变）
 */
export function buildMajorEcologyEventRequest(
  state: GameState,
  events: readonly FactEvent[],
  fallbackText: string,
): AiNarrationRequest {
  const highlights = events
    .filter((e) =>
      ['ROAD_STATUS_CHANGED', 'ECOLOGY_EVENT_TRIGGERED', 'EMERGENCY_QUEST_UNLOCKED'].includes(
        e.type,
      ),
    )
    .slice(0, 4)
    .map((e) => ({ type: e.type, message: e.message }));

  return {
    intent: 'MAJOR_ECOLOGY_EVENT',
    fallbackSpeaker: '星环公会生态巡查简报',
    fallbackText,
    factSummary: {
      ...summarizeWorldContext(state),
      triggeredEvents: highlights,
    },
  };
}
