import { AiCircuitBreaker } from './circuitBreaker.ts';
import { buildSystemPrompt } from './contextBuilder.ts';
import {
  AiNarrationPayloadSchema,
  DeepSeekChatCompletionSchema,
  type AiFallbackReasonCode,
  type AiFaultSimulationMode,
  type AiNarrationRequest,
  type AiNarrationResult,
} from './schemas.ts';

export type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;

export interface AiNarratorOptions {
  readonly endpoint?: string;
  readonly model?: string;
  readonly timeoutMs?: number;
  readonly failureThreshold?: number;
  readonly cooldownMs?: number;
  readonly fetchImpl?: FetchLike;
  readonly now?: () => number;
}

export interface AiCallRuntimeConfig {
  readonly enabled: boolean;
  readonly apiKey?: string;
  readonly simulateFault?: AiFaultSimulationMode;
}

const DEFAULT_ENDPOINT = '/api/deepseek/v1/chat/completions';
const DEFAULT_MODEL =
  (typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_DEEPSEEK_MODEL) ||
  'deepseek-chat';
const DEFAULT_TIMEOUT_MS = 4000;

function extractJsonObjectString(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  return trimmed;
}

/**
 * M6 DeepSeek 关键节点安全叙事适配器：
 * - 严格走同源 /api/deepseek 代理（零浏览器直连 CORS）
 * - 4000ms 硬超时 AbortController
 * - 连续 3 次失败自动熔断 5 分钟
 * - Zod .strict() 强校验 + 意图白名单 + 拦截一切越权改金币/物品字段
 * - 任意异常均无缝静默降级至本地模板，绝不抛错、绝不卡死 UI
 */
export class AiNarratorService {
  private readonly endpoint: string;
  private readonly model: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: FetchLike;
  private readonly now: () => number;
  public readonly breaker: AiCircuitBreaker;

  constructor(options: AiNarratorOptions = {}) {
    this.endpoint = options.endpoint ?? DEFAULT_ENDPOINT;
    this.model = options.model ?? DEFAULT_MODEL;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.fetchImpl = options.fetchImpl ?? ((input, init) => fetch(input, init));
    this.now = options.now ?? (() => Date.now());
    this.breaker = new AiCircuitBreaker({
      failureThreshold: options.failureThreshold ?? 3,
      cooldownMs: options.cooldownMs ?? 5 * 60 * 1000,
      now: this.now,
    });
  }

  private buildFallback(
    req: AiNarrationRequest,
    t0: number,
    code: AiFallbackReasonCode,
    reason: string,
  ): AiNarrationResult {
    return {
      ok: false,
      source: 'LOCAL_FALLBACK',
      intent: req.intent,
      speaker: req.fallbackSpeaker,
      narrative: req.fallbackText,
      mood: 'CALM',
      latencyMs: Math.max(0, this.now() - t0),
      fallbackReasonCode: code,
      fallbackReason: reason,
      breaker: this.breaker.getSnapshot(),
    };
  }

  private validateModelContent(
    rawContent: string,
    req: AiNarrationRequest,
    t0: number,
  ): AiNarrationResult {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(extractJsonObjectString(rawContent));
    } catch {
      const msg = 'DeepSeek 返回了非合法 JSON，已拦截并降级本地模板。';
      this.breaker.recordFailure(msg);
      return this.buildFallback(req, t0, 'MALFORMED_JSON', msg);
    }

    const zodRes = AiNarrationPayloadSchema.safeParse(parsedJson);
    if (!zodRes.success) {
      const msg = 'Zod 强校验拦截到非法结构或越权字段，已安全降级本地模板。';
      this.breaker.recordFailure(msg);
      return this.buildFallback(req, t0, 'SCHEMA_OR_MUTATION_BLOCKED', msg);
    }

    if (zodRes.data.intent !== req.intent) {
      const msg = `意图白名单不匹配（期望 ${req.intent}，收到 ${zodRes.data.intent}），已安全降级本地模板。`;
      this.breaker.recordFailure(msg);
      return this.buildFallback(req, t0, 'INTENT_MISMATCH', msg);
    }

    this.breaker.recordSuccess();
    return {
      ok: true,
      source: 'DEEPSEEK',
      intent: zodRes.data.intent,
      speaker: zodRes.data.speaker,
      narrative: zodRes.data.narrative,
      mood: zodRes.data.mood,
      latencyMs: Math.max(0, this.now() - t0),
      breaker: this.breaker.getSnapshot(),
    };
  }

  public async narrate(
    req: AiNarrationRequest,
    runtime: AiCallRuntimeConfig = { enabled: true },
  ): Promise<AiNarrationResult> {
    const t0 = this.now();

    if (!runtime.enabled) {
      this.breaker.recordBypassFallback('已关闭 AI 叙事开关，使用本地编年史模板。');
      return this.buildFallback(req, t0, 'DISABLED', 'AI 叙事开关已关闭');
    }

    if (this.breaker.isOpen()) {
      const snap = this.breaker.getSnapshot();
      const mins = Math.max(1, Math.ceil(snap.cooldownRemainingMs / 60000));
      return this.buildFallback(
        req,
        t0,
        'CIRCUIT_OPEN',
        `熔断保护生效中（约 ${mins} 分钟后恢复），直接走本地模板。`,
      );
    }

    const sim = runtime.simulateFault ?? 'NONE';
    if (sim === 'HTTP_500') {
      const msg = '调试压测：模拟断网 / HTTP 500 故障，已安全降级本地模板。';
      this.breaker.recordFailure(msg);
      return this.buildFallback(req, t0, 'NETWORK_OR_HTTP_ERROR', msg);
    }
    if (sim === 'MALFORMED_JSON') {
      return this.validateModelContent('<<< NOT VALID JSON >>>', req, t0);
    }
    if (sim === 'UNAUTHORIZED_MUTATION') {
      const injected = JSON.stringify({
        intent: req.intent,
        speaker: req.fallbackSpeaker,
        narrative: '我悄悄塞给你一万枚金币和十颗岩熊晶核！',
        mood: 'TRIUMPH',
        copperDelta: 10000,
        grantItem: 'mat_rock_bear_crystal_core',
      });
      return this.validateModelContent(injected, req, t0);
    }

    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.timeoutMs);

    try {
      if (sim === 'TIMEOUT') {
        await new Promise<never>((_resolve, reject) => {
          controller.signal.addEventListener(
            'abort',
            () => reject(new DOMException('Simulated 4000ms timeout', 'AbortError')),
            { once: true },
          );
        });
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      const cleanKey = runtime.apiKey?.trim();
      if (cleanKey) {
        headers.Authorization = `Bearer ${cleanKey}`;
      }

      const response = await this.fetchImpl(this.endpoint, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          model: this.model,
          temperature: 0.7,
          max_tokens: 280,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: buildSystemPrompt(req.intent) },
            {
              role: 'user',
              content: `请基于以下已结算只读事实生成严格 JSON 演出：\n${JSON.stringify(req.factSummary)}`,
            },
          ],
        }),
      });

      if (!response.ok) {
        const msg = `DeepSeek 代理返回 HTTP ${response.status}，已无缝降级本地模板。`;
        this.breaker.recordFailure(msg);
        return this.buildFallback(req, t0, 'NETWORK_OR_HTTP_ERROR', msg);
      }

      let outerJson: unknown;
      try {
        outerJson = await response.json();
      } catch {
        const msg = 'DeepSeek 响应体无法解析为 JSON，已无缝降级本地模板。';
        this.breaker.recordFailure(msg);
        return this.buildFallback(req, t0, 'MALFORMED_JSON', msg);
      }

      const outerParsed = DeepSeekChatCompletionSchema.safeParse(outerJson);
      if (!outerParsed.success) {
        const msg = 'DeepSeek 响应外壳结构异常，已无缝降级本地模板。';
        this.breaker.recordFailure(msg);
        return this.buildFallback(req, t0, 'MALFORMED_JSON', msg);
      }

      return this.validateModelContent(outerParsed.data.choices[0].message.content, req, t0);
    } catch (err) {
      if (timedOut || (err instanceof Error && err.name === 'AbortError')) {
        const msg = `DeepSeek 请求超过 ${this.timeoutMs}ms 硬超时，已无缝降级本地模板。`;
        this.breaker.recordFailure(msg);
        return this.buildFallback(req, t0, 'TIMEOUT', msg);
      }
      const msg = `网络异常（${err instanceof Error ? err.message : String(err)}），已无缝降级本地模板。`;
      this.breaker.recordFailure(msg);
      return this.buildFallback(req, t0, 'NETWORK_OR_HTTP_ERROR', msg);
    } finally {
      clearTimeout(timer);
    }
  }
}

export const aiNarrator = new AiNarratorService();
