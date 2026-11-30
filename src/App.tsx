import { useEffect, useState } from 'react';
import { useGameStore } from './state/index.ts';
import CharacterCreateScreen from './ui/screens/CharacterCreateScreen.tsx';
import GameWorkspace from './ui/screens/GameWorkspace.tsx';
import TitleScreen from './ui/screens/TitleScreen.tsx';
import { useUiSettingsStore } from './ui/settings/uiSettingsStore.ts';
import TrialArena from './ui/TrialArena.tsx';
import './ui/trialArena.css';
import './ui/styles/chronicle-theme.css';
import './ui/styles/kalain-vnext.css';
import './ui/styles/phase-ab-polish.css';

type ScreenRoute = 'title' | 'registry' | 'workspace';

export default function App() {
  const [route, setRoute] = useState<ScreenRoute>('title');

  const hydrated = useGameStore((s) => s.hydrated);
  const gameState = useGameStore((s) => s.gameState);
  const showTrialArena = useGameStore((s) => s.showTrialArena);
  const setShowTrialArena = useGameStore((s) => s.setShowTrialArena);
  const hydrateFromStorage = useGameStore((s) => s.hydrateFromStorage);

  const motionLevel = useUiSettingsStore((s) => s.motionLevel);
  const readingScale = useUiSettingsStore((s) => s.readingScale);

  useEffect(() => {
    void hydrateFromStorage();
  }, [hydrateFromStorage]);

  useEffect(() => {
    document.documentElement.dataset.motion = motionLevel;
    document.documentElement.dataset.readingScale = readingScale;
  }, [motionLevel, readingScale]);

  // 若在主界面清空存档，自动回到新建页或卷首页
  const effectiveRoute: ScreenRoute =
    route === 'workspace' && !gameState ? 'title' : route;

  if (showTrialArena) {
    return (
      <div style={{ background: 'var(--paper)', minHeight: '100svh' }}>
        <header
          className="workspace-topbar"
          style={{ maxWidth: 1440, margin: '0 auto', paddingInline: 16 }}
        >
          <div className="topbar-left">
            <span className="editorial-index-tag">TACTICAL TRIAL ARENA // 战术试炼场</span>
          </div>
          <div className="topbar-right">
            <button
              type="button"
              className="btn-wine"
              onClick={() => setShowTrialArena(false)}
            >
              ← 返回《卡莱恩编年史》
            </button>
          </div>
        </header>
        <TrialArena />
      </div>
    );
  }

  if (!hydrated) {
    return (
      <div
        style={{
          minHeight: '100svh',
          display: 'grid',
          placeItems: 'center',
          background: '#13100d',
          color: '#f6ead2',
          padding: 24,
        }}
      >
        <div style={{ textAlign: 'center', display: 'grid', gap: 8 }}>
          <span
            className="editorial-index-tag"
            style={{ justifyContent: 'center', color: '#dfc07b' }}
          >
            CALIBRATING DUAL-SLOT ARCHIVE
          </span>
          <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1.35rem', color: '#fff8e6' }}>
            正在核验本地双槽编年史卷宗…
          </strong>
        </div>
      </div>
    );
  }

  if (effectiveRoute === 'registry') {
    return (
      <CharacterCreateScreen
        onBackToTitle={() => {
          setRoute('title');
          window.scrollTo(0, 0);
        }}
        onCreated={() => {
          setRoute('workspace');
          window.scrollTo(0, 0);
        }}
      />
    );
  }

  if (effectiveRoute === 'workspace' && gameState) {
    return (
      <GameWorkspace
        onReturnToTitle={() => {
          setRoute('title');
          window.scrollTo(0, 0);
        }}
        onRequestNewCharacter={() => {
          setRoute('registry');
          window.scrollTo(0, 0);
        }}
      />
    );
  }

  return (
    <TitleScreen
      onContinueGame={
        gameState
          ? () => {
              setRoute('workspace');
              window.scrollTo(0, 0);
            }
          : undefined
      }
      onOpenRegistry={() => {
        setRoute('registry');
        window.scrollTo(0, 0);
      }}
    />
  );
}
