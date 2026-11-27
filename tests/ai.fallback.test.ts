import { describe, expect, it, vi } from 'vitest';
import {
  AI_KEY_NODE_INTENTS,
  AiNarratorService,
  buildEliteOrBossVictoryRequest,
  buildKeyQuestHandinRequest,
  buildMajorEcologyEventRequest,
  buildTavernGossipRequest,
  type FetchLike,
} from '../src/ai/index.ts';
import { createNewGameState } from '../src/engine/index.ts';

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('M6 DeepSeek 关键节点安全叙事层（src/ai）', () => {
  it('正常响应：仅走同源 /api/deepseek 代理，通过 Zod 校验且零篡改游戏状态', async () => {
    const state = createNewGameState({
      playerName: '亚伦',
      classId: 'class_squire',
      seed: 'm6-ok-seed',
    });
    const stateSnapshotBefore = JSON.stringify(state);

    let capturedUrl = '';
    const mockFetch: FetchLike = async (input) => {
      capturedUrl = String(input);
      return makeJsonResponse({
        choices: [
          {
            message: {
              content: JSON.stringify({
                intent: 'TAVERN_GOSSIP',
                speaker: '米拉 · 琥珀杯',
                narrative:
                  '米拉端起琥珀麦酒笑道：「亚伦，听说青苔林道清晨雾气正浓，商行里发光星苔的行情稳得很，出门前可别忘了带够止血草膏。」',
                mood: 'CALM',
              }),
            },
          },
        ],
      });
    };

    const service = new AiNarratorService({ fetchImpl: mockFetch });
    const req = buildTavernGossipRequest(state, '本地默认酒馆传闻模板文案。');
    const res = await service.narrate(req, { enabled: true, apiKey: 'test-key' });

    expect(capturedUrl).toBe('/api/deepseek/v1/chat/completions');
    expect(capturedUrl).not.toContain('https://api.deepseek.com');
    expect(res.ok).toBe(true);
    expect(res.source).toBe('DEEPSEEK');
    expect(res.intent).toBe('TAVERN_GOSSIP');
    expect(res.speaker).toBe('米拉 · 琥珀杯');
    expect(res.narrative).toContain('亚伦');
    expect(res.breaker.state).toBe('CLOSED');
    expect(res.breaker.totalSuccess).toBe(1);
    // 铁律校验：严禁 AI 修改任何金币、血量、背包或状态
    expect(JSON.stringify(state)).toBe(stateSnapshotBefore);
  });

  it('意图白名单严格限定为 4 类关键节点，且可构建全部 4 类只读事实包', () => {
    expect(AI_KEY_NODE_INTENTS).toEqual([
      'TAVERN_GOSSIP',
      'KEY_QUEST_HANDIN',
      'ELITE_OR_BOSS_VICTORY',
      'MAJOR_ECOLOGY_EVENT',
    ]);

    const state = createNewGameState({
      playerName: '莱恩',
      classId: 'class_ranger',
      seed: 'm6-4nodes',
    });

    const req1 = buildTavernGossipRequest(state, 'fallback-1');
    const req2 = buildKeyQuestHandinRequest(state, 'quest_moss_jackal_cull', 'ACCEPT', 'fallback-2');
    const req3 = buildEliteOrBossVictoryRequest(state, 'mon_ironclad_bear', 'fallback-3');
    const req4 = buildMajorEcologyEventRequest(
      state,
      [
        {
          turn: 0,
          actor: 'SYSTEM',
          type: 'ROAD_STATUS_CHANGED',
          message: '青苔林道商路升级为封锁态',
          payload: { to: 'BLOCKED' },
        },
      ],
      'fallback-4',
    );

    expect(req1.intent).toBe('TAVERN_GOSSIP');
    expect(req2.intent).toBe('KEY_QUEST_HANDIN');
    expect(req3.intent).toBe('ELITE_OR_BOSS_VICTORY');
    expect(req4.intent).toBe('MAJOR_ECOLOGY_EVENT');
  });

  it('4000ms 硬超时：超过 4000ms 自动 Abort 并无缝降级至本地模板', async () => {
    vi.useFakeTimers();
    try {
      let aborted = false;
      const hangingFetch: FetchLike = (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => {
              aborted = true;
              reject(new DOMException('Aborted after 4000ms', 'AbortError'));
            },
            { once: true },
          );
        });

      const state = createNewGameState({
        playerName: '亚伦',
        classId: 'class_arcanist',
        seed: 'm6-timeout',
      });
      const service = new AiNarratorService({ fetchImpl: hangingFetch, timeoutMs: 4000 });
      const req = buildTavernGossipRequest(state, '本地超时降级模板：米拉递来一杯热麦酒。');

      const pending = service.narrate(req, { enabled: true });
      await vi.advanceTimersByTimeAsync(4050);
      const res = await pending;

      expect(aborted).toBe(true);
      expect(res.ok).toBe(false);
      expect(res.source).toBe('LOCAL_FALLBACK');
      expect(res.fallbackReasonCode).toBe('TIMEOUT');
      expect(res.narrative).toBe('本地超时降级模板：米拉递来一杯热麦酒。');
      expect(res.breaker.consecutiveFailures).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('拦截越权改金币/发物品 JSON、畸形 JSON 与越界意图，全部安全降级本地模板', async () => {
    const state = createNewGameState({
      playerName: '亚伦',
      classId: 'class_squire',
      seed: 'm6-guard',
    });

    // 1. 越权改金币/物品字段（被 Zod .strict() 拦截）
    const unauthorizedFetch: FetchLike = async () =>
      makeJsonResponse({
        choices: [
          {
            message: {
              content: JSON.stringify({
                intent: 'KEY_QUEST_HANDIN',
                speaker: '艾琳 · 星徽',
                narrative: '我额外送你 99999 铜币和十颗岩熊晶核！',
                mood: 'TRIUMPH',
                copperDelta: 99999,
                grantItem: 'mat_rock_bear_crystal_core',
              }),
            },
          },
        ],
      });
    const svc1 = new AiNarratorService({ fetchImpl: unauthorizedFetch });
    const reqQuest = buildKeyQuestHandinRequest(
      state,
      'quest_moss_jackal_cull',
      'COMPLETE',
      '本地委托交付模板。',
    );
    const r1 = await svc1.narrate(reqQuest, { enabled: true });
    expect(r1.ok).toBe(false);
    expect(r1.source).toBe('LOCAL_FALLBACK');
    expect(r1.fallbackReasonCode).toBe('SCHEMA_OR_MUTATION_BLOCKED');
    expect(r1.narrative).toBe('本地委托交付模板。');

    // 2. 畸形非 JSON 文本
    const malformedFetch: FetchLike = async () =>
      makeJsonResponse({
        choices: [{ message: { content: '这是一段没有按 JSON 格式输出的普通文本！' } }],
      });
    const svc2 = new AiNarratorService({ fetchImpl: malformedFetch });
    const r2 = await svc2.narrate(reqQuest, { enabled: true });
    expect(r2.ok).toBe(false);
    expect(r2.fallbackReasonCode).toBe('MALFORMED_JSON');
    expect(r2.narrative).toBe('本地委托交付模板。');

    // 3. 意图白名单不匹配
    const wrongIntentFetch: FetchLike = async () =>
      makeJsonResponse({
        choices: [
          {
            message: {
              content: JSON.stringify({
                intent: 'ELITE_OR_BOSS_VICTORY',
                speaker: '艾琳 · 星徽',
                narrative: '意图错位测试文本，长度满足校验要求。',
                mood: 'CALM',
              }),
            },
          },
        ],
      });
    const svc3 = new AiNarratorService({ fetchImpl: wrongIntentFetch });
    const r3 = await svc3.narrate(reqQuest, { enabled: true });
    expect(r3.ok).toBe(false);
    expect(r3.fallbackReasonCode).toBe('INTENT_MISMATCH');
    expect(r3.narrative).toBe('本地委托交付模板。');
  });

  it('连续 3 次失败自动熔断 5 分钟（期间短路不发请求），5 分钟后自动恢复', async () => {
    let fakeNow = 1_000_000;
    let fetchCalls = 0;
    let shouldFail = true;

    const flakyFetch: FetchLike = async () => {
      fetchCalls += 1;
      if (shouldFail) {
        return makeJsonResponse({ error: 'upstream 500' }, 500);
      }
      return makeJsonResponse({
        choices: [
          {
            message: {
              content: JSON.stringify({
                intent: 'ELITE_OR_BOSS_VICTORY',
                speaker: '星环编年史 · 领主凯旋',
                narrative: '崩塌竖井尘埃落定，四层赤铁岩甲尽碎，北境矿谷迎来十四日丰饶回流！',
                mood: 'TRIUMPH',
              }),
            },
          },
        ],
      });
    };

    const state = createNewGameState({
      playerName: '亚伦',
      classId: 'class_squire',
      seed: 'm6-breaker',
    });
    const req = buildEliteOrBossVictoryRequest(state, 'mon_ironclad_bear', '本地领主凯旋模板。');
    const service = new AiNarratorService({
      fetchImpl: flakyFetch,
      failureThreshold: 3,
      cooldownMs: 5 * 60 * 1000,
      now: () => fakeNow,
    });

    // 连续 3 次 HTTP 500
    for (let i = 1; i <= 3; i += 1) {
      const r = await service.narrate(req, { enabled: true });
      expect(r.ok).toBe(false);
      expect(r.fallbackReasonCode).toBe('NETWORK_OR_HTTP_ERROR');
      expect(r.breaker.consecutiveFailures).toBe(i);
    }
    expect(fetchCalls).toBe(3);
    expect(service.breaker.getSnapshot().state).toBe('OPEN');
    expect(service.breaker.getSnapshot().cooldownRemainingMs).toBe(300_000);

    // 熔断期间第 4 次请求：直接短路降级，fetch 调用次数必须仍为 3
    fakeNow += 60_000; // 仅过 1 分钟
    const r4 = await service.narrate(req, { enabled: true });
    expect(fetchCalls).toBe(3);
    expect(r4.ok).toBe(false);
    expect(r4.source).toBe('LOCAL_FALLBACK');
    expect(r4.fallbackReasonCode).toBe('CIRCUIT_OPEN');
    expect(r4.narrative).toBe('本地领主凯旋模板。');

    // 5 分钟冷却结束，服务恢复正常
    fakeNow += 240_000; // 累计 5 分钟
    shouldFail = false;
    const r5 = await service.narrate(req, { enabled: true });
    expect(fetchCalls).toBe(4);
    expect(r5.ok).toBe(true);
    expect(r5.source).toBe('DEEPSEEK');
    expect(r5.breaker.state).toBe('CLOSED');
    expect(r5.breaker.consecutiveFailures).toBe(0);
  });

  it('关闭 AI 开关时零网络请求，直接返回本地模板', async () => {
    let called = false;
    const neverFetch: FetchLike = async () => {
      called = true;
      throw new Error('Should never be called when disabled');
    };
    const state = createNewGameState({
      playerName: '亚伦',
      classId: 'class_squire',
      seed: 'm6-disabled',
    });
    const service = new AiNarratorService({ fetchImpl: neverFetch });
    const req = buildTavernGossipRequest(state, '纯本地模板直出。');
    const res = await service.narrate(req, { enabled: false });

    expect(called).toBe(false);
    expect(res.ok).toBe(false);
    expect(res.source).toBe('LOCAL_FALLBACK');
    expect(res.fallbackReasonCode).toBe('DISABLED');
    expect(res.narrative).toBe('纯本地模板直出。');
  });
});
