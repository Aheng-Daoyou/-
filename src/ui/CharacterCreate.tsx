import { useRef, useState } from 'react';
import {
  computePlayerStats,
  getBaseClasses,
  getClassSkills,
  type SkillTag,
} from '../engine/index.ts';
import { useGameStore } from '../state/index.ts';
import ArtSlot from './components/ArtSlot.tsx';
import {
  ClassEmblemIcon,
  CloseIcon,
  DebugArenaIcon,
  SelectedStarIcon,
} from './components/Icons.tsx';

const BASE_CLASSES = getBaseClasses();

const TAG_LABELS: Record<SkillTag, string> = {
  ARMOR_BREAK: '[破甲]',
  CHANT: '[咏唱]',
  ENCHANT: '[附魔]',
  COUNTER: '[反击]',
  CONSTRUCT: '[构装]',
  DOMAIN: '[领域]',
};

export default function CharacterCreate() {
  const startNewGame = useGameStore((s) => s.startNewGame);
  const importSaveJson = useGameStore((s) => s.importSaveJson);
  const setShowTrialArena = useGameStore((s) => s.setShowTrialArena);
  const notice = useGameStore((s) => s.notice);
  const clearNotice = useGameStore((s) => s.clearNotice);

  const [playerName, setPlayerName] = useState('亚伦');
  const [selectedClassId, setSelectedClassId] = useState(BASE_CLASSES[0].id);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleStart = async () => {
    setSubmitting(true);
    try {
      await startNewGame(playerName.trim() || '无名开拓者', selectedClassId);
    } finally {
      setSubmitting(false);
    }
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    await importSaveJson(text);
  };

  return (
    <div className="create-shell">
      <header className="game-topbar">
        <div className="game-brand">
          <h1>卡莱恩编年史 — 灰棘堡开拓序章</h1>
          <span className="pill accent">M5 无 AI 完整可玩版</span>
        </div>
        <div className="game-topbar-meta">
          <button
            type="button"
            className="mini-btn"
            onClick={() => fileInputRef.current?.click()}
          >
            📂 导入 JSON 存档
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
          <button
            type="button"
            className="debug-link-btn"
            onClick={() => setShowTrialArena(true)}
            title="调试入口：打开原 M2 战斗与三层掉落试炼场"
          >
            <DebugArenaIcon />
            <span>M2 试炼场</span>
          </button>
        </div>
      </header>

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

      <section className="panel">
        <div className="panel-title">
          <span>🧭 创建你的边境开拓者</span>
          <span className="muted">开局位于灰棘堡 · 初始携带 100 铜币与基础补给 · 全程本地双槽自动存档</span>
        </div>

        <div className="control-row" style={{ marginBottom: 14 }}>
          <label htmlFor="player-name-input" className="control-label">
            角色姓名
          </label>
          <input
            id="player-name-input"
            className="text-input"
            style={{ width: 240, fontSize: 14, padding: '6px 10px' }}
            maxLength={18}
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            placeholder="请输入开拓者姓名"
          />
          <span className="muted" style={{ fontSize: 12 }}>
            将用于星环公会委托登记与灰棘堡冒险日志
          </span>
        </div>

        <div className="class-choice-grid">
          {BASE_CLASSES.map((cls) => {
            const stats = computePlayerStats(cls.id, 1, []);
            const skills = getClassSkills(cls.id);
            const selected = selectedClassId === cls.id;
            return (
              <button
                key={cls.id}
                type="button"
                className={`class-choice-card ${selected ? 'selected' : ''}`}
                onClick={() => setSelectedClassId(cls.id)}
              >
                <div className="stat-card-top">
                  <ArtSlot
                    variant="portrait"
                    className="create-avatar"
                    artworkKey={cls.id}
                    alt={cls.name}
                    assetPathHint={`/assets/portraits/${cls.id}.webp`}
                  />
                  <div className="stat-card-top-body">
                    <div className="item-card-head">
                      <span className="item-card-title class-title-inline">
                        <span className="class-emblem-wrap">
                          <ClassEmblemIcon classId={cls.id} size={15} />
                        </span>
                        <span>{cls.name}</span>
                        {selected && (
                          <span className="class-selected-star" title="当前已选职业">
                            <SelectedStarIcon size={12} />
                          </span>
                        )}
                      </span>
                      <span className="pill accent">{cls.englishName}</span>
                    </div>
                    <div className="class-card-role">{cls.role}</div>
                  </div>
                </div>
                <div className="item-card-desc">{cls.description}</div>

                <div className="stat-grid-compact">
                  <div className="stat-box">
                    <span className="muted">生命</span>
                    <strong>{stats.maxHp}</strong>
                  </div>
                  <div className="stat-box">
                    <span className="muted">星素</span>
                    <strong>{stats.maxEther}</strong>
                  </div>
                  <div className="stat-box">
                    <span className="muted">物攻/法攻</span>
                    <strong>
                      {stats.atk}/{stats.matk}
                    </strong>
                  </div>
                  <div className="stat-box">
                    <span className="muted">防御/速度</span>
                    <strong>
                      {stats.def}/{stats.spd}
                    </strong>
                  </div>
                </div>

                <div style={{ marginTop: 4 }}>
                  <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>
                    初始技能：
                  </div>
                  <div className="ingredient-list">
                    {skills.map((sk) => (
                      <span key={sk.id} className="ing-chip" title={sk.description}>
                        {sk.name}
                        {sk.tags.map((t) => TAG_LABELS[t]).join('')}
                      </span>
                    ))}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button
            type="button"
            className="primary-btn"
            style={{ padding: '10px 22px', fontSize: 14 }}
            disabled={submitting}
            onClick={() => void handleStart()}
          >
            {submitting ? '正在建档…' : '踏入灰棘堡，开始冒险 →'}
          </button>
        </div>
      </section>
    </div>
  );
}
