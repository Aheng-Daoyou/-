import { useEffect } from 'react';
import { useGameStore } from './state/index.ts';
import CharacterCreate from './ui/CharacterCreate.tsx';
import GameShell from './ui/GameShell.tsx';
import TrialArena from './ui/TrialArena.tsx';
import './ui/trialArena.css';
import './ui/game.css';

export default function App() {
  const hydrated = useGameStore((s) => s.hydrated);
  const gameState = useGameStore((s) => s.gameState);
  const showTrialArena = useGameStore((s) => s.showTrialArena);
  const setShowTrialArena = useGameStore((s) => s.setShowTrialArena);
  const hydrateFromStorage = useGameStore((s) => s.hydrateFromStorage);

  useEffect(() => {
    void hydrateFromStorage();
  }, [hydrateFromStorage]);

  if (showTrialArena) {
    return (
      <div>
        <div
          style={{
            maxWidth: 1440,
            margin: '10px auto 0',
            padding: '0 16px',
            display: 'flex',
            justifyContent: 'flex-end',
          }}
        >
          <button
            type="button"
            className="primary-btn"
            onClick={() => setShowTrialArena(false)}
          >
            ← 返回《卡莱恩编年史》主游戏
          </button>
        </div>
        <TrialArena />
      </div>
    );
  }

  if (!hydrated) {
    return (
      <div className="create-shell">
        <section className="panel">
          <div className="panel-title">正在读取本地双槽存档…</div>
          <div className="muted" style={{ fontSize: 13 }}>
            正在校验 IndexedDB active_slot / backup_slot SHA-256 完整性，请稍候。
          </div>
        </section>
      </div>
    );
  }

  if (!gameState) {
    return <CharacterCreate />;
  }

  return <GameShell />;
}
