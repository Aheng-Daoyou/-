/**
 * 纯确定性伪随机数生成器（Mulberry32）与持久化保底计数器（PityTracker）。
 * 严禁使用 Math.random() 或 Date.now()，确保固定 Seed 完全可复现。
 */

export interface RngState {
  readonly seed: number;
  readonly state: number;
  readonly calls: number;
}

/**
 * 将字符串或数字归一化为 32 位无符号整数 Seed。
 */
export function normalizeSeed(seed: number | string): number {
  if (typeof seed === 'number') {
    if (!Number.isFinite(seed)) {
      return 0x9e3779b9;
    }
    return Math.trunc(seed) >>> 0;
  }
  // FNV-1a 32-bit hash
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function createRngState(seed: number | string): RngState {
  const normalized = normalizeSeed(seed);
  return {
    seed: normalized,
    state: normalized,
    calls: 0,
  };
}

/**
 * 执行一次 Mulberry32 步进，返回 [0, 1) 区间浮点数与不可变的新 RngState。
 */
export function nextFloat(rng: RngState): readonly [number, RngState] {
  const nextState = (rng.state + 0x6d2b79f5) | 0;
  let t = Math.imul(nextState ^ (nextState >>> 15), 1 | nextState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [
    value,
    {
      seed: rng.seed,
      state: nextState >>> 0,
      calls: rng.calls + 1,
    },
  ] as const;
}

/**
 * 生成闭区间 [min, max] 内的均匀分布整数。
 */
export function nextInt(rng: RngState, min: number, max: number): readonly [number, RngState] {
  const low = Math.ceil(Math.min(min, max));
  const high = Math.floor(Math.max(min, max));
  if (low === high) {
    // 仍消费一次步进以保持跨配置调用次数稳定性？不，区间退化直接返回常量且不额外扭曲流。
    return [low, rng] as const;
  }
  const [f, next] = nextFloat(rng);
  const value = low + Math.floor(f * (high - low + 1));
  return [Math.min(high, value), next] as const;
}

/**
 * 生成 [min, max] 区间内的均匀分布浮点数。
 */
export function nextRangeFloat(
  rng: RngState,
  min: number,
  max: number,
): readonly [number, RngState] {
  const [f, next] = nextFloat(rng);
  return [min + f * (max - min), next] as const;
}

/**
 * 按概率 chance ∈ [0, 1] 进行一次伯努利判定。
 */
export function rollChance(rng: RngState, chance: number): readonly [boolean, RngState] {
  if (chance <= 0) {
    return [false, rng] as const;
  }
  if (chance >= 1) {
    return [true, rng] as const;
  }
  const [f, next] = nextFloat(rng);
  return [f < chance, next] as const;
}

export interface WeightedCandidate<T> {
  readonly item: T;
  readonly weight: number;
}

/**
 * 按权重抽取一个候选项；若总权重 <= 0 则返回 null。
 */
export function pickWeighted<T>(
  rng: RngState,
  candidates: readonly WeightedCandidate<T>[],
): readonly [T | null, RngState] {
  let totalWeight = 0;
  for (const candidate of candidates) {
    if (candidate.weight > 0) {
      totalWeight += candidate.weight;
    }
  }
  if (totalWeight <= 0) {
    return [null, rng] as const;
  }

  const [f, next] = nextFloat(rng);
  let cursor = f * totalWeight;
  let lastValid: T | null = null;
  for (const candidate of candidates) {
    if (candidate.weight <= 0) {
      continue;
    }
    lastValid = candidate.item;
    cursor -= candidate.weight;
    if (cursor < 0) {
      return [candidate.item, next] as const;
    }
  }
  return [lastValid, next] as const;
}

/**
 * 持久化保底计数记录，键格式为 `${monsterId}::${itemId}`。
 */
export type PityTracker = Readonly<Record<string, number>>;

export function makePityKey(monsterId: string, itemId: string): string {
  return `${monsterId}::${itemId}`;
}

export function createPityTracker(initial?: Readonly<Record<string, number>>): PityTracker {
  if (!initial) {
    return {};
  }
  const copy: Record<string, number> = {};
  for (const [key, value] of Object.entries(initial)) {
    copy[key] = Math.max(0, Math.floor(value));
  }
  return copy;
}

export function getPityCount(tracker: PityTracker, monsterId: string, itemId: string): number {
  const key = makePityKey(monsterId, itemId);
  return Math.max(0, Math.floor(tracker[key] ?? 0));
}

export function setPityCount(
  tracker: PityTracker,
  monsterId: string,
  itemId: string,
  count: number,
): PityTracker {
  const key = makePityKey(monsterId, itemId);
  return {
    ...tracker,
    [key]: Math.max(0, Math.floor(count)),
  };
}

export function incrementPityCount(
  tracker: PityTracker,
  monsterId: string,
  itemId: string,
): PityTracker {
  const current = getPityCount(tracker, monsterId, itemId);
  return setPityCount(tracker, monsterId, itemId, current + 1);
}

export function resetPityCount(
  tracker: PityTracker,
  monsterId: string,
  itemId: string,
): PityTracker {
  return setPityCount(tracker, monsterId, itemId, 0);
}
