import { useState } from 'react';
import { getClassById, getNodeById } from '../../engine/index.ts';
import { useGameStore } from '../../state/index.ts';
import titleKeyArtUrl from '../art/scenes/title_key_art.webp';
import { AstralSeal } from '../components/ChronicleOrnament.tsx';
import { CloseIcon } from '../components/Icons.tsx';
import { SaveArchiveDrawer, SystemOptionsDrawer } from '../modals/SystemDrawers.tsx';
import AmbientCanvasFX from '../motion/AmbientCanvasFX.tsx';

export interface TitleScreenProps {
  readonly onContinueGame?: () => void;
  readonly onOpenRegistry: () => void;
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

  const [drawer, setDrawer] = useState<'save' | 'options' | 'lore' | null>(null);

  const savedClass = gameState ? getClassById(gameState.player.classId) : null;
  const savedNode = gameState ? getNodeById(gameState.world.currentNodeId) : null;

  return (
    <div className="v7-title-screen">
      {/* 2K 一体绘制主视觉原画（原生清晰度铺满，绝不 CSS 放大模糊，绝不叠加僵硬贴纸立绘！） */}
      <div className="v7-bg-stage">
        <img
          src={titleKeyArtUrl}
          alt="卡莱恩编年史主视觉"
          className="v7-bg-img"
        />
        <div className="v7-title-scrim" />
        <AmbientCanvasFX preset="town" />
      </div>

      {/* 顶部极简细铜文字边条 */}
      <header className="v7-title-topbar">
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

      {/* 左侧优雅去框古典标题与缎带指令，右侧整片 2K 城垛与剑士完整呼吸 */}
      <main className="v7-title-body">
        <section className="v7-title-column">
          <div className="v7-title-eyebrow">
            <span className="v7-eyebrow-line" />
            <span>卷一 · 灰棘堡与地脉潮汐</span>
            <span className="v7-eyebrow-line" />
          </div>

          <h1 className="v7-title-heading">卡莱恩编年史</h1>
          <p className="v7-title-latin" lang="en">
            THE KALAIN CHRONICLES
          </p>

          <p className="v7-title-epigraph">
            东门的星苔雾还未散尽，北门的赤铁矿车已经压上木栈。
            <br />
            生态潮汐每日更迭，灰棘堡的第一份开拓契约正待落笔。
          </p>

          {gameState && savedClass && savedNode && (
            <div className="v7-save-folio">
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

          {/* 无厚重黑盒的古典鎏金线条菜单 */}
          <nav aria-label="卷首菜单" className="v7-title-nav">
            {gameState && onContinueGame && (
              <button type="button" className="v7-menu-row primary" onClick={onContinueGame}>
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
              className={`v7-menu-row ${!gameState ? 'primary' : ''}`}
              onClick={onOpenRegistry}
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
              className="v7-menu-row"
              onClick={() => setShowTrialArena(true)}
            >
              <span className="v7-menu-seal" />
              <span className="v7-menu-copy">
                <strong>战术试炼场</strong>
                <small>自由演练纯回合破甲、咏唱、附魔与反击</small>
              </span>
              <span className="v7-menu-caret">›</span>
            </button>

            <button
              type="button"
              className="v7-menu-row"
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
        <SystemOptionsDrawer initialTab="settings" onClose={() => setDrawer(null)} />
      )}
      {drawer === 'lore' && (
        <SystemOptionsDrawer initialTab="lore" onClose={() => setDrawer(null)} />
      )}
    </div>
  );
}
