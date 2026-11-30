import { type CSSProperties, useState } from 'react';
import { getClassById, getNodeById } from '../../engine/index.ts';
import { useGameStore } from '../../state/index.ts';
import titleKeyArtUrl from '../art/scenes/title_key_art.webp';
import titleLoopVideoUrl from '../art/scenes/title_loop.webm';
import { AstralSeal, EditorialDrawer } from '../components/ChronicleOrnament.tsx';
import { CloseIcon } from '../components/Icons.tsx';
import { SaveArchiveDrawer, SystemOptionsDrawer } from '../modals/SystemDrawers.tsx';
import AmbientCanvasFX from '../motion/AmbientCanvasFX.tsx';
import { useUiSettingsStore } from '../settings/uiSettingsStore.ts';
import styles from './TitleScreen.module.css';

export interface TitleScreenProps {
  readonly onContinueGame?: () => void;
  readonly onOpenRegistry: () => void;
}

function DiegeticAstrolabeBackdrop() {
  return (
    <div className={styles.astrolabeBackdrop} aria-hidden="true">
      <svg className={styles.astrolabeSvg} viewBox="0 0 400 400" fill="none">
        <defs>
          <linearGradient id="titleBrassGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f5dfa0" stopOpacity="0.85" />
            <stop offset="50%" stopColor="#c99f53" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#8c6830" stopOpacity="0.18" />
          </linearGradient>
        </defs>

        <g className={styles.ringOuter}>
          <circle cx="200" cy="200" r="182" stroke="url(#titleBrassGrad)" strokeWidth="1.2" strokeDasharray="12 6 3 6" />
          <circle cx="200" cy="200" r="170" stroke="url(#titleBrassGrad)" strokeWidth="0.7" strokeOpacity="0.55" />
          <polygon points="200,12 204,24 196,24" fill="#ecd297" fillOpacity="0.7" />
          <polygon points="200,388 204,376 196,376" fill="#ecd297" fillOpacity="0.7" />
          <polygon points="12,200 24,196 24,204" fill="#ecd297" fillOpacity="0.7" />
          <polygon points="388,200 376,196 376,204" fill="#ecd297" fillOpacity="0.7" />
        </g>

        <g className={styles.ringMiddle}>
          <circle cx="200" cy="200" r="136" stroke="url(#titleBrassGrad)" strokeWidth="1.1" strokeDasharray="24 10" />
          <circle cx="200" cy="200" r="126" stroke="#d4b16a" strokeWidth="0.6" strokeOpacity="0.4" />
          <circle cx="200" cy="64" r="3.5" fill="#f5dfa0" fillOpacity="0.75" />
          <circle cx="318" cy="268" r="2.8" fill="#f5dfa0" fillOpacity="0.6" />
          <circle cx="82" cy="268" r="2.8" fill="#f5dfa0" fillOpacity="0.6" />
        </g>

        <g className={styles.ringInner}>
          <circle cx="200" cy="200" r="88" stroke="#e4c27c" strokeWidth="0.85" strokeDasharray="6 6" strokeOpacity="0.65" />
          <path
            d="M200 118 L210 190 L282 200 L210 210 L200 282 L190 210 L118 200 L190 190 Z"
            stroke="#e4c27c"
            strokeWidth="0.8"
            strokeOpacity="0.48"
            fill="rgba(212, 177, 106, 0.04)"
          />
        </g>
      </svg>
    </div>
  );
}

export default function TitleScreen({
  onContinueGame,
  onOpenRegistry,
}: TitleScreenProps) {
  const gameState = useGameStore((s) => s.gameState);
  const saveMeta = useGameStore((s) => s.saveMeta);
  const notice = useGameStore((s) => s.notice);
  const clearNotice = useGameStore((s) => s.clearNotice);
  const setShowTrialArena = useGameStore((s) => s.setShowTrialArena);
  const motionLevel = useUiSettingsStore((s) => s.motionLevel);

  const [drawer, setDrawer] = useState<'save' | 'options' | 'lore' | null>(null);
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);
  const [videoReady, setVideoReady] = useState(false);

  const savedClass = gameState ? getClassById(gameState.player.classId) : null;
  const savedNode = gameState ? getNodeById(gameState.world.currentNodeId) : null;
  const allowVideoMotion = motionLevel !== 'off';

  const delayStyle = (sec: number): CSSProperties =>
    ({ '--stagger-delay': `${sec}s` }) as CSSProperties;

  let navSlot = 0;
  const nextDelay = () => delayStyle(0.7 + navSlot++ * 0.08);

  return (
    <div className="v7-title-screen">
      {/* 100% 本地 MOSS-Image 无人灰棘堡全景 + Wan2.2-I2V-A14B 无缝微动循环背景 */}
      <div className="v7-bg-stage">
        <img
          src={titleKeyArtUrl}
          alt="灰棘堡与卡莱恩北境全景"
          className={`v7-bg-img ${allowVideoMotion && !videoReady ? styles.stillBgDrift : ''}`}
        />
        {allowVideoMotion && (
          <video
            src={titleLoopVideoUrl}
            poster={titleKeyArtUrl}
            autoPlay
            loop
            muted
            playsInline
            onCanPlay={() => setVideoReady(true)}
            className={`${styles.stageVideo} ${videoReady ? styles.stageVideoReady : ''}`}
            aria-hidden="true"
          />
        )}
        <div className="v7-title-scrim" />
        <div className="v21-title-torch-glow" aria-hidden="true" />
        <div className="v21-title-mist-band" aria-hidden="true" />
        <DiegeticAstrolabeBackdrop />
        <AmbientCanvasFX preset="title" />
        <div className={styles.openingCurtain} aria-hidden="true" />
      </div>

      {/* 顶部极简细铜文字边条 */}
      <header className={`v7-title-topbar ${styles.introTopbar}`}>
        <div className="v7-title-brand">
          <AstralSeal size={28} />
          <span>星环公会 · 北境编年史</span>
        </div>

        <div className="v7-title-top-links">
          <button type="button" className="v7-text-link" onClick={() => setDrawer('lore')}>
            边疆风物录
          </button>
          <span className="v7-brass-dot" />
          <button type="button" className="v7-text-link" onClick={() => setDrawer('options')}>
            界面选项
          </button>
          <span className="v7-brass-dot" />
          <span className="v7-vol-mark">卷一</span>
        </div>
      </header>

      {notice && (
        <div role="status" className={`v4-toast tac-frame ${notice.type}`}>
          <span>{notice.text}</span>
          <button type="button" className="btn-quiet" aria-label="关闭通知" onClick={clearNotice}>
            <CloseIcon size={14} />
          </button>
        </div>
      )}

      {/* 左侧编年史卷宗开篇排版 + 右侧纯无人景深与微动要塞 */}
      <main className="v7-title-body">
        <section className="v7-title-column">
          <div className={`v7-title-eyebrow ${styles.introEyebrow}`}>
            <span className={`v7-eyebrow-line ${styles.introEyebrowLine}`} />
            <span>卷一 · 灰棘堡与地脉潮汐</span>
            <span className={`v7-eyebrow-line ${styles.introEyebrowLine}`} />
          </div>

          <h1 className={`v7-title-heading ${styles.introTitle}`}>卡莱恩编年史</h1>
          <p className={`v7-title-latin ${styles.introLatin}`} lang="en">
            THE KALAIN CHRONICLES
          </p>

          <p className={`v7-title-epigraph ${styles.introEpigraph}`}>
            东门的星苔雾还未散尽，北门的赤铁矿车已经压上木栈。
            <br />
            生态潮汐每日更迭，灰棘堡的第一份开拓契约正待落笔。
          </p>

          {gameState && savedClass && savedNode && (
            <div className={`v7-save-folio ${styles.introSaveFolio}`}>
              <div>
                <strong>
                  {gameState.player.name} · {savedClass.name} Lv.{gameState.player.level}
                </strong>
                <small>
                  第 {gameState.world.day} 日 {String(gameState.world.hour).padStart(2, '0')}:00 · 驻留「{savedNode.name}」· {gameState.player.copper} 铜币
                </small>
              </div>
              <span className="status-tag moss">
                {saveMeta.status === 'RECOVERED' ? '备份已恢复' : '卷宗就绪'}
              </span>
            </div>
          )}

          <nav aria-label="卷首菜单" className="v7-title-nav">
            {gameState && onContinueGame && (
              <button
                type="button"
                className={`v7-menu-row primary ${styles.introNavItem}`}
                style={nextDelay()}
                onClick={onContinueGame}
              >
                <span className="v7-menu-seal" />
                <span className="v7-menu-copy">
                  <strong>继续旅途</strong>
                  <small>重返「{savedNode?.name ?? '灰棘堡'}」接续开拓</small>
                </span>
                <span className="v7-menu-caret">›</span>
              </button>
            )}

            <button
              type="button"
              className={`v7-menu-row ${!gameState ? 'primary' : ''} ${styles.introNavItem}`}
              style={nextDelay()}
              onClick={() => {
                if (gameState) setConfirmOverwrite(true);
                else onOpenRegistry();
              }}
            >
              <span className="v7-menu-seal" />
              <span className="v7-menu-copy">
                <strong>开启新篇 · 开拓者建档</strong>
                <small>择定剑士、游侠或星素学徒，签署契约</small>
              </span>
              <span className="v7-menu-caret">›</span>
            </button>

            <button
              type="button"
              className={`v7-menu-row ${styles.introNavItem}`}
              style={nextDelay()}
              onClick={() => setDrawer('save')}
            >
              <span className="v7-menu-seal" />
              <span className="v7-menu-copy">
                <strong>双槽存档卷宗</strong>
                <small>本地原子备份与 JSON 卷宗导入导出</small>
              </span>
              <span className="v7-menu-caret">›</span>
            </button>
          </nav>
        </section>
      </main>

      {confirmOverwrite && gameState && savedClass && savedNode && (
        <EditorialDrawer
          indexCode="星环档案馆 · 覆写确认"
          title="确认开启全新开拓者编年史？"
          subtitle="当前本地已存在一份进行中的冒险卷宗，签署新契约后将覆盖主槽位记录（建议先导出 JSON 备份）。"
          onClose={() => setConfirmOverwrite(false)}
        >
          <div className="ledger-row" style={{ marginBottom: 16 }}>
            <div className="ledger-row-head">
              <strong className="ledger-row-title">
                当前卷宗：{gameState.player.name} · {savedClass.name} Lv.{gameState.player.level}
              </strong>
              <span className="status-tag gold">第 {gameState.world.day} 日</span>
            </div>
            <p className="ledger-row-desc">
              驻留「{savedNode.name}」 · 持有 {gameState.player.copper} 铜币
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-ink-line"
              onClick={() => {
                setConfirmOverwrite(false);
                setDrawer('save');
              }}
            >
              先去导出备份
            </button>
            <button type="button" className="btn-ink-line" onClick={() => setConfirmOverwrite(false)}>
              取消并保留
            </button>
            <button
              type="button"
              className="btn-wine"
              onClick={() => {
                setConfirmOverwrite(false);
                onOpenRegistry();
              }}
            >
              确认开启新篇
            </button>
          </div>
        </EditorialDrawer>
      )}

      {drawer === 'save' && (
        <SaveArchiveDrawer
          onClose={() => setDrawer(null)}
          onStartNewFlow={() => {
            setDrawer(null);
            onOpenRegistry();
          }}
        />
      )}
      {drawer === 'options' && (
        <SystemOptionsDrawer
          initialTab="settings"
          onClose={() => setDrawer(null)}
          onOpenTrialArena={() => {
            setDrawer(null);
            setShowTrialArena(true);
          }}
        />
      )}
      {drawer === 'lore' && (
        <SystemOptionsDrawer initialTab="lore" onClose={() => setDrawer(null)} />
      )}
    </div>
  );
}
