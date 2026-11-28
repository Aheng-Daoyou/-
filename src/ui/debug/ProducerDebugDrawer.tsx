import {
  buildRegionEcologySummaries,
  formatWorldClock,
  getMonsterById,
  getRoadStatusLabel,
} from '../../engine/index.ts';
import { useGameStore } from '../../state/index.ts';
import { CloseIcon } from '../components/Icons.tsx';

export default function ProducerDebugDrawer() {
  const gameState = useGameStore((s) => s.gameState);
  const showDebugDrawer = useGameStore((s) => s.showDebugDrawer);
  const setShowDebugDrawer = useGameStore((s) => s.setShowDebugDrawer);
  const advanceDay = useGameStore((s) => s.advanceDay);
  const advanceDays = useGameStore((s) => s.advanceDays);
  const debugCullPrey = useGameStore((s) => s.debugCullPrey);
  const debugSurgePredator = useGameStore((s) => s.debugSurgePredator);
  const debugClearPredators = useGameStore((s) => s.debugClearPredators);
  const debugPreparePromotion = useGameStore((s) => s.debugPreparePromotion);
  const debugStartBoss = useGameStore((s) => s.debugStartBoss);
  const listenGossip = useGameStore((s) => s.listenGossip);
  const aiSettings = useGameStore((s) => s.aiSettings);
  const aiNarrative = useGameStore((s) => s.aiNarrative);
  const setAiSimulateFault = useGameStore((s) => s.setAiSimulateFault);
  const resetAiBreaker = useGameStore((s) => s.resetAiBreaker);

  if (!import.meta.env.DEV || !showDebugDrawer || !gameState) {
    return null;
  }

  const summaries = buildRegionEcologySummaries(gameState);
  const inCombat = Boolean(gameState.activeCombat);

  return (
    <div
      className="debug-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="制作人验收调试抽屉"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setShowDebugDrawer(false);
        }
      }}
    >
      <aside className="debug-drawer">
        <div className="debug-drawer-head">
          <div>
            <div className="debug-drawer-title">🛠️ 制作人验收调试抽屉（M6）</div>
            <div className="muted" style={{ fontSize: 11 }}>
              当前时钟：{formatWorldClock(gameState.world.day, gameState.world.hour)} · 全操作均走纯引擎
            </div>
          </div>
          <button
            type="button"
            className="notice-close"
            onClick={() => setShowDebugDrawer(false)}
            aria-label="关闭调试抽屉"
          >
            <CloseIcon size={15} />
          </button>
        </div>

        {/* 1. 世界日推进 */}
        <section className="debug-section">
          <div className="debug-section-title">⏩ 世界日推进（worldTick）</div>
          <div className="debug-btn-row">
            <button
              type="button"
              className="mini-btn primary"
              disabled={inCombat}
              onClick={advanceDay}
            >
              推进 1 天（→ 第 {gameState.world.day + 1} 日）
            </button>
            <button
              type="button"
              className="mini-btn"
              disabled={inCombat}
              onClick={() => advanceDays(3)}
            >
              推进 3 天（观测价格回落）
            </button>
          </div>
          {inCombat && (
            <div className="muted" style={{ fontSize: 11 }}>
              战斗进行中，请先结束当前战斗再推进世界日。
            </div>
          )}
        </section>

        {/* 1.2 M6 DeepSeek 降级与熔断压测 */}
        <section className="debug-section">
          <div className="debug-section-title">🤖 M6 DeepSeek 关键节点降级与熔断压测</div>
          <div className="muted" style={{ fontSize: 11, lineHeight: 1.45 }}>
            当前注入模式：<strong>{aiSettings.simulateFault}</strong> ｜ 熔断器：
            <strong>{aiNarrative.breaker.state === 'OPEN' ? 'OPEN（5分钟保护）' : 'CLOSED'}</strong>（连续失败{' '}
            {aiNarrative.breaker.consecutiveFailures}/{aiNarrative.breaker.failureThreshold}，成功{' '}
            {aiNarrative.breaker.totalSuccess} / 降级 {aiNarrative.breaker.totalFallback}）
          </div>
          {aiNarrative.breaker.lastFailureReason && (
            <div className="muted" style={{ fontSize: 11, color: '#f0b89a' }}>
              最近降级原因：{aiNarrative.breaker.lastFailureReason}
            </div>
          )}
          <div className="debug-btn-grid">
            {(
              [
                ['NONE', '✅ 正常代理模式'],
                ['TIMEOUT', '⏱️ 模拟 4s 超时'],
                ['HTTP_500', '🌐 模拟断网 / 500'],
                ['UNAUTHORIZED_MUTATION', '🛡️ 模拟越权改金币 JSON'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                className={`mini-btn ${aiSettings.simulateFault === mode ? 'primary' : ''}`}
                onClick={() => setAiSimulateFault(mode)}
              >
                {label}
              </button>
            ))}
            <button type="button" className="mini-btn" disabled={inCombat} onClick={listenGossip}>
              🍺 触发酒馆闲聊实测
            </button>
            <button type="button" className="mini-btn success" onClick={resetAiBreaker}>
              🔄 重置 5 分钟熔断器
            </button>
          </div>
        </section>

        {/* 1.5 M5 终局 Boss 与二转快捷验收 */}
        <section className="debug-section">
          <div className="debug-section-title">👑 M5 终局 Boss 战与二转快捷验收</div>
          <div className="muted" style={{ fontSize: 11, lineHeight: 1.45 }}>
            推荐 M5 验收路径：① 点击「模拟升至 Lv.5 + 青铜声望 + 锻炉残片」→ ② 点击「快捷进入铁甲岩熊 Boss 战」击败领主触发 14 日丰饶期 → ③ 回灰棘堡星环公会「声望阶梯与二转考核」晋升「重装破阵骑士」→ ④ 再次进战斗体验「震荡还击」反击破甲与「铁壁突进」消耗护盾真伤。
          </div>
          <div className="debug-btn-grid">
            <button
              type="button"
              className="mini-btn primary"
              disabled={inCombat}
              onClick={debugPreparePromotion}
            >
              🎖️ 模拟升至 Lv.5 + 达青铜声望 + 发放锻炉残片
            </button>
            <button
              type="button"
              className="mini-btn danger"
              disabled={inCombat}
              onClick={() => {
                debugStartBoss();
                setShowDebugDrawer(false);
              }}
            >
              🐻 快捷进入「铁甲岩熊」Boss 战（崩塌竖井）
            </button>
          </div>
        </section>

        {/* 2. 快捷验收连锁触发 */}
        <section className="debug-section">
          <div className="debug-section-title">🧪 快捷连锁反应验收</div>
          <div className="muted" style={{ fontSize: 11, lineHeight: 1.45 }}>
            推荐 1 分钟验收路径：① 点「模拟清剿青苔底层怪」→ ② 点「推进 1 天」看外溢/警戒/疏通委托 → ③ 再「推进 1 天」看升级封锁与涨价 → ④ 接取公会疏通委托并点「模拟清剿 4 只灰鬃豺狼」后提交 → ⑤ 连续「推进 3 天」看价格回落。
          </div>
          <div className="debug-btn-grid">
            <button
              type="button"
              className="mini-btn"
              disabled={inCombat}
              onClick={() => debugCullPrey('region_moss_trail', 5)}
            >
              🐰 模拟清剿青苔底层怪（岩兔×5）
            </button>
            <button
              type="button"
              className="mini-btn"
              disabled={inCombat}
              onClick={() => debugCullPrey('region_red_iron_gorge', 5)}
            >
              ⛏️ 模拟清剿矿谷底层怪（地鼠×5）
            </button>
            <button
              type="button"
              className="mini-btn danger"
              disabled={inCombat}
              onClick={() => debugSurgePredator('region_moss_trail')}
            >
              🐺 青苔掠食者激增（≥80）
            </button>
            <button
              type="button"
              className="mini-btn danger"
              disabled={inCombat}
              onClick={() => debugSurgePredator('region_red_iron_gorge')}
            >
              🦎 矿谷掠食者激增（≥80）
            </button>
            <button
              type="button"
              className="mini-btn success"
              disabled={inCombat}
              onClick={() => debugClearPredators('region_moss_trail', 4)}
            >
              ⚔️ 模拟清剿青苔掠食者（豺狼×4）
            </button>
            <button
              type="button"
              className="mini-btn success"
              disabled={inCombat}
              onClick={() => debugClearPredators('region_red_iron_gorge', 4)}
            >
              ⚔️ 模拟清剿矿谷掠食者（岩蜥×4）
            </button>
          </div>
        </section>

        {/* 3. 三片野外区域 4 层生态实时监控 */}
        <section className="debug-section">
          <div className="debug-section-title">🌿 三片野外区域四层生态位与互斥事件槽</div>
          <div className="card-stack">
            {summaries.map((region) => {
              const roadPillCls =
                region.roadStatus === 'BLOCKED'
                  ? 'danger'
                  : region.roadStatus === 'HAZARD'
                    ? 'warn'
                    : 'safe';
              const respawnEntries = Object.entries(region.eliteRespawnDaysLeft);

              return (
                <div key={region.regionId} className="item-card debug-eco-card">
                  <div className="item-card-head">
                    <span className="item-card-title">{region.regionName}</span>
                    <span className={`pill ${roadPillCls}`}>
                      商路：{getRoadStatusLabel(region.roadStatus)}
                    </span>
                  </div>

                  <div className="debug-niche-bars">
                    {(
                      [
                        { label: '底层 Prey', value: region.density.prey, cls: 'prey' },
                        { label: '中层 Predator', value: region.density.predator, cls: 'predator' },
                        { label: '精英 Apex', value: region.density.apex, cls: 'apex' },
                        { label: '领主 Lord', value: region.density.lord, cls: 'lord' },
                      ] as const
                    ).map((row) => (
                      <div key={row.label} className="debug-niche-row">
                        <div className="bar-label" style={{ fontSize: 11 }}>
                          <span>{row.label}</span>
                          <strong>{row.value} / 100</strong>
                        </div>
                        <div className="bar-track" style={{ height: 6 }}>
                          <div
                            className={`debug-bar-fill ${row.cls}`}
                            style={{ width: `${row.value}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="debug-event-slot">
                    <div>
                      <span className="muted">主控事件槽（互斥 ≤1）：</span>
                      {region.activeEvent ? (
                        <strong>
                          {region.activeEvent.title}（{region.activeEvent.type} · 优先级{' '}
                          {region.activeEvent.priority}）
                        </strong>
                      ) : (
                        <span className="muted">空闲（稳态）</span>
                      )}
                    </div>
                    <div className="muted" style={{ fontSize: 11 }}>
                      排队事件：{region.queuedEventCount} · 价格回落倒计时：{region.roadRecoveryDaysLeft} 日
                      {region.bountifulDaysLeft > 0 ? ` · 丰饶期余 ${region.bountifulDaysLeft} 日` : ''}
                    </div>
                    {respawnEntries.length > 0 && (
                      <div className="muted" style={{ fontSize: 11 }}>
                        重生冷却：
                        {respawnEntries
                          .map(([monId, days]) => `${getMonsterById(monId).name}(余 ${days} 日)`)
                          .join('、')}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </aside>
    </div>
  );
}
