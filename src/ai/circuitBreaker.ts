import type { AiBreakerSnapshot } from './schemas.ts';

export interface CircuitBreakerOptions {
  readonly failureThreshold?: number;
  readonly cooldownMs?: number;
  readonly now?: () => number;
}

/**
 * M6 熔断器：连续 3 次失败自动熔断 5 分钟（300,000ms），期间直接短路降级本地模板，
 * 避免反复等待超时拖慢游戏体验；冷却结束后自动恢复试探。
 */
export class AiCircuitBreaker {
  private readonly failureThreshold: number;
  private readonly cooldownMs: number;
  private readonly now: () => number;

  private consecutiveFailures = 0;
  private openUntilMs = 0;
  private lastFailureReason: string | null = null;
  private totalSuccess = 0;
  private totalFallback = 0;

  constructor(options: CircuitBreakerOptions = {}) {
    this.failureThreshold = options.failureThreshold ?? 3;
    this.cooldownMs = options.cooldownMs ?? 5 * 60 * 1000;
    this.now = options.now ?? (() => Date.now());
  }

  public isOpen(): boolean {
    if (this.openUntilMs <= 0) return false;
    if (this.now() >= this.openUntilMs) {
      // 5 分钟冷却结束，自动重置为闭合态允许再次试探
      this.openUntilMs = 0;
      this.consecutiveFailures = 0;
      return false;
    }
    return true;
  }

  public recordSuccess(): void {
    this.consecutiveFailures = 0;
    this.openUntilMs = 0;
    this.lastFailureReason = null;
    this.totalSuccess += 1;
  }

  public recordFailure(reason: string): void {
    this.consecutiveFailures += 1;
    this.totalFallback += 1;
    this.lastFailureReason = reason;
    if (this.consecutiveFailures >= this.failureThreshold) {
      this.openUntilMs = this.now() + this.cooldownMs;
    }
  }

  public recordBypassFallback(reason: string): void {
    this.totalFallback += 1;
    this.lastFailureReason = reason;
  }

  public reset(): void {
    this.consecutiveFailures = 0;
    this.openUntilMs = 0;
    this.lastFailureReason = null;
  }

  public getSnapshot(): AiBreakerSnapshot {
    const open = this.isOpen();
    return {
      state: open ? 'OPEN' : 'CLOSED',
      consecutiveFailures: this.consecutiveFailures,
      failureThreshold: this.failureThreshold,
      cooldownRemainingMs: open ? Math.max(0, this.openUntilMs - this.now()) : 0,
      lastFailureReason: this.lastFailureReason,
      totalSuccess: this.totalSuccess,
      totalFallback: this.totalFallback,
    };
  }
}
