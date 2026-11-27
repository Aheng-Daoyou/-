import { z } from 'zod';

/**
 * M6 制作人拍板的 4 类关键叙事节点意图白名单（严禁越界扩展到刷怪/采集/商店买卖）。
 */
export const AI_KEY_NODE_INTENTS = [
  'TAVERN_GOSSIP',
  'KEY_QUEST_HANDIN',
  'ELITE_OR_BOSS_VICTORY',
  'MAJOR_ECOLOGY_EVENT',
] as const;

export type AiKeyNodeIntent = (typeof AI_KEY_NODE_INTENTS)[number];

export const AI_MOODS = ['CALM', 'URGENT', 'TRIUMPH', 'MYSTERIOUS'] as const;
export type AiNarrationMood = (typeof AI_MOODS)[number];

/**
 * 强校验 + strict() 拦截一切越权字段（如 AI 妄图返回 copperDelta / grantItem / hp / reputation 等）。
 * 任何未在白名单内的字段都会触发 Zod 报错并立刻安全降级到本地模板。
 */
export const AiNarrationPayloadSchema = z
  .object({
    intent: z.enum(AI_KEY_NODE_INTENTS),
    speaker: z.string().trim().min(1).max(32),
    narrative: z.string().trim().min(8).max(360),
    mood: z.enum(AI_MOODS).optional().default('CALM'),
  })
  .strict();

export type AiNarrationPayload = z.infer<typeof AiNarrationPayloadSchema>;

/**
 * 校验 DeepSeek OpenAI-compatible 响应外壳。
 */
export const DeepSeekChatCompletionSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().min(1),
        }),
      }),
    )
    .min(1),
});

export type AiFallbackReasonCode =
  | 'DISABLED'
  | 'CIRCUIT_OPEN'
  | 'TIMEOUT'
  | 'NETWORK_OR_HTTP_ERROR'
  | 'MALFORMED_JSON'
  | 'SCHEMA_OR_MUTATION_BLOCKED'
  | 'INTENT_MISMATCH';

export type AiFaultSimulationMode =
  | 'NONE'
  | 'TIMEOUT'
  | 'HTTP_500'
  | 'MALFORMED_JSON'
  | 'UNAUTHORIZED_MUTATION';

export interface AiNarrationRequest {
  readonly intent: AiKeyNodeIntent;
  readonly fallbackSpeaker: string;
  readonly fallbackText: string;
  readonly factSummary: Readonly<Record<string, unknown>>;
}

export interface AiBreakerSnapshot {
  readonly state: 'CLOSED' | 'OPEN';
  readonly consecutiveFailures: number;
  readonly failureThreshold: number;
  readonly cooldownRemainingMs: number;
  readonly lastFailureReason: string | null;
  readonly totalSuccess: number;
  readonly totalFallback: number;
}

export interface AiNarrationResult {
  readonly ok: boolean;
  readonly source: 'DEEPSEEK' | 'LOCAL_FALLBACK';
  readonly intent: AiKeyNodeIntent;
  readonly speaker: string;
  readonly narrative: string;
  readonly mood: AiNarrationMood;
  readonly latencyMs: number;
  readonly fallbackReasonCode?: AiFallbackReasonCode;
  readonly fallbackReason?: string;
  readonly breaker: AiBreakerSnapshot;
}
