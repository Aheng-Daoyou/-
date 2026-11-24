import { useRef, useState, type ReactNode } from 'react';
import {
  formatWorldClock,
  getNodeById,
  getRegionById,
  type GameLogEntry,
} from '../engine/index.ts';
import { useGameStore } from '../state/index.ts';
import CodexPanel from './codex/CodexPanel.tsx';
import { CloseIcon, DebugArenaIcon, DebugSlidersIcon } from './components/Icons.tsx';
import ProducerDebugDrawer from './debug/ProducerDebugDrawer.tsx';
import CombatPanel from './panels/CombatPanel.tsx';
import InventoryPanel from './panels/InventoryPanel.tsx';
import LeftSidebar from './panels/LeftSidebar.tsx';
import TownPanel from './panels/TownPanel.tsx';
import WildernessPanel from './panels/WildernessPanel.tsx';

export interface GameShellProps {
  /**
   * 预留扩展插槽：供后续里程碑将中栏平滑升级为交互式 SVG 节点地图画布或顶部事件栏。
   */
  readonly centerStageSlot?: ReactNode;
}

function getAdventureLogClass(entry: GameLogEntry): string {
  switch (entry.type) {
    case 'COMBAT_VICTORY':
    case 'LOOT_RESOLVED':
    case 'ECOLOGY_EVENT_RESOLVED':
      return 'victory';
    case 'BOSS_DEFEATED':
      return 'boss';
    case 'CLASS_PROMOTED':
    case 'FACTION_RANK_UP':
      return 'promotion';
    case 'COMBAT_DEFEAT_RESCUE':
    case 'ROAD_STATUS_CHANGED':
    case 'ECOLOGY_EVENT_TRIGGERED':
      return 'danger';
    case 'QUEST_ACCEPTED':
    case 'QUEST_READY':
    case 'QUEST_COMPLETED':
    case 'QUEST_PROGRESS_UPDATED':
    case 'EMERGENCY_QUEST_UNLOCKED':
      return 'quest';
    case 'CRAFT_COMPLETED':
    case 'EQUIP_CHANGED':
    case 'MARKET_BUY':
    case 'MARKET_SELL':
    case 'MARKET_PRICES_UPDATED':
    case 'TAVERN_GOSSIP_HEARD':
      return 'craft';
    case 'PLAYER_LEVELED_UP':
      return 'level';
    default:
      return '';
  }
}

export default function GameShell({ centerStageSlot }: GameShellProps) {
  const gameState = useGameStore((s) => s.gameState);
  const notice = useGameStore((s) => s.notice);
  const saveMeta = useGameStore((s) => s.saveMeta);
  const clearNotice = useGameStore((s) => s.clearNotice);
  const exportSaveJson = useGameStore((s) => s.exportSaveJson);
  const importSaveJson = useGameStore((s) => s.importSaveJson);
  const resetSaveToNewGame = useGameStore((s) => s.resetSaveToNewGame);
  const setShowTrialArena = useGameStore((s) => s.setShowTrialArena);
  const setShowDebugDrawer = useGameStore((s) => s.setShowDebugDrawer);

  const [rightTab, setRightTab] = useState<'INVENTORY' | 'CODEX'>('INVENTORY');
  const [confirmNewGame, setConfirmNewGame] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!gameState) return null;

  const { world, activeCombat, logs } = gameState;
  const currentNode = getNodeById(world.currentNodeId);
  const currentRegion = getRegionById(currentNode.regionId);
  const isInTown = currentNode.type === 'TOWN';

  const handleExport = async () => {
    const json = await exportSaveJson();
    if (!json) return;
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kalain-save-${gameState.player.name}-day${world.day}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    await importSaveJson(text);
  };

  return (
    <div className="game-root">
      {/* 顶部栏 */}
      <header className="game-topbar">
        <div className="game-brand">
          <h1>卡莱恩编年史</h1>
          <span className="pill accent">
            {currentRegion.name} · {currentNode.name}
          </span>
          <span className="pill">{formatWorldClock(world.day, world.hour)}</span>
        </div>

        <div className="game-topbar-meta">
          <span
            className={`pill ${
              saveMeta.status === 'ERROR'
                ? 'danger'
                : saveMeta.status === 'RECOVERED'
                  ? 'warn'
                  : 'safe'
            }`}
            title={saveMeta.message ?? '本地 IndexedDB 双槽自动存档'}
          >
            {saveMeta.status === 'SAVING'
              ? '⏳ 正在双槽存档…'
              : saveMeta.status === 'ERROR'
                ? '⚠️ 存档异常'
                : saveMeta.status === 'RECOVERED'
                  ? '🛡️ 已从备份槽恢复'
                  : `💾 双槽存档就绪${saveMeta.checksum ? ` (${saveMeta.checksum.slice(0, 6)})` : ''}`}
          </span>

          <button
            type="button"
            className="debug-link-btn"
            onClick={() => setShowDebugDrawer(true)}
            title="制作人验收调试抽屉：推进世界日、监控四层生态密度与触发连锁反应"
          >
            <DebugSlidersIcon />
            <span>制作人调试</span>
          </button>

          <button
            type="button"
            className="debug-link-btn"
            onClick={() => setShowTrialArena(true)}
            title="调试入口：切换至 M2 战斗与三层掉落试炼场"
          >
            <DebugArenaIcon />
            <span>M2 试炼场</span>
          </button>
        </div>
      </header>

      {/* 操作提示条 */}
      {notice && (
        <div className={`notice-bar ${notice.type}`}>
          <span>{notice.text}</span>
          <button
            type="button"
            className="notice-close"
            onClick={clearNotice}
            aria-label="关闭通知"
            title="关闭"
          >
            <CloseIcon size={14} />
          </button>
        </div>
      )}

      {/* 三栏文字冒险主界面 */}
      <div className="three-col-layout">
        {/* 左栏：角色状态 + 城镇设施入口 + 野外节点导航树 */}
        <LeftSidebar />

        {/* 中栏：主交互面板 + 中文行动与战报日志流 */}
        <main className="center-column">
          {centerStageSlot}

          {activeCombat ? (
            <CombatPanel />
          ) : isInTown ? (
            <TownPanel />
          ) : (
            <WildernessPanel />
          )}

          {/* 中文行动与战报日志流 */}
          <section className="panel">
            <div className="panel-title">
              <span>📜 冒险行动与战报日志（最近 {logs.length} 条）</span>
              <span className="muted" style={{ fontSize: 11 }}>
                按最新倒序排列 · 关键动作自动落盘
              </span>
            </div>
            <div className="adventure-log-list">
              {[...logs].reverse().map((entry) => (
                <div
                  key={entry.id}
                  className={`adventure-log-row ${getAdventureLogClass(entry)}`}
                >
                  <span className="log-time">
                    [D{entry.day} {String(entry.hour).padStart(2, '0')}:00]
                  </span>
                  <span>{entry.message}</span>
                </div>
              ))}
            </div>
          </section>
        </main>

        {/* 右栏：背包 / 渐进式《生态图鉴》 + 常驻存档管理 */}
        <aside className="right-column">
          <section className="panel">
            <div className="tab-strip">
              <button
                type="button"
                className={`tab-btn ${rightTab === 'INVENTORY' ? 'active' : ''}`}
                onClick={() => setRightTab('INVENTORY')}
              >
                🎒 背包与装备
              </button>
              <button
                type="button"
                className={`tab-btn ${rightTab === 'CODEX' ? 'active' : ''}`}
                onClick={() => setRightTab('CODEX')}
              >
                📖 生态图鉴
              </button>
            </div>

            {rightTab === 'INVENTORY' ? <InventoryPanel /> : <CodexPanel />}
          </section>

          {/* 常驻存档管理 */}
          <section className="panel save-footer">
            <div className="panel-title" style={{ marginBottom: 4 }}>
              <span>💾 双槽存档管理（Schema v{gameState.schemaVersion}）</span>
            </div>
            <div className="muted" style={{ fontSize: 11 }}>
              每次行动自动执行「写 backup_slot → SHA-256 复核 → 覆写 active_slot」，刷新页面零进度丢失。
            </div>
            <div className="save-btn-row">
              <button type="button" className="mini-btn primary" onClick={() => void handleExport()}>
                导出 JSON 存档
              </button>
              <button
                type="button"
                className="mini-btn"
                onClick={() => fileInputRef.current?.click()}
              >
                导入 JSON 存档
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                style={{ display: 'none' }}
                onChange={(e) => {
                  void handleImportFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              {!confirmNewGame ? (
                <button
                  type="button"
                  className="mini-btn danger"
                  onClick={() => setConfirmNewGame(true)}
                >
                  新开档
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="mini-btn danger"
                    onClick={() => {
                      setConfirmNewGame(false);
                      void resetSaveToNewGame();
                    }}
                  >
                    确认清空重开
                  </button>
                  <button
                    type="button"
                    className="mini-btn"
                    onClick={() => setConfirmNewGame(false)}
                  >
                    取消
                  </button>
                </>
              )}
            </div>
          </section>
        </aside>
      </div>

      {/* 制作人验收调试抽屉（收纳在右上角低调入口） */}
      <ProducerDebugDrawer />
    </div>
  );
}
