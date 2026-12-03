import { useState, type FormEvent } from 'react';
import {
  computePlayerStats,
  getBaseClasses,
  getClassSkills,
  getEquippedIdList,
  getMaterialById,
  getStarterEquippedForClass,
  type SkillTag,
} from '../../engine/index.ts';
import { useGameStore } from '../../state/index.ts';
import townSceneUrl from '../art/scenes/town.webp';
import { ART_ASSET_OVERRIDES, getItemIconUrl } from '../components/ArtSlot.tsx';
import { AstralOrbitRig, AstralSeal } from '../components/ChronicleOrnament.tsx';
import { ClassEmblemIcon } from '../components/Icons.tsx';

const BASE_CLASSES = getBaseClasses();

const SKILL_TAG_LABELS: Record<SkillTag, string> = {
  ARMOR_BREAK: '[破甲]',
  CHANT: '[咏唱]',
  ENCHANT: '[附魔]',
  COUNTER: '[反击]',
  CONSTRUCT: '[构装]',
  DOMAIN: '[领域]',
};

export interface CharacterCreateScreenProps {
  readonly onBackToTitle: () => void;
  readonly onCreated: () => void;
}

export default function CharacterCreateScreen({
  onBackToTitle,
  onCreated,
}: CharacterCreateScreenProps) {
  const startNewGame = useGameStore((s) => s.startNewGame);
  const existingSave = useGameStore((s) => s.gameState);

  const [selectedIdx, setSelectedIdx] = useState(0);
  const [selectedSkillIdx, setSelectedSkillIdx] = useState(0);
  const [playerName, setPlayerName] = useState('亚伦');
  const [customSeed, setCustomSeed] = useState('');
  const [busy, setBusy] = useState(false);

  const cls = BASE_CLASSES[selectedIdx] ?? BASE_CLASSES[0];
  const starterEquippedIds = getEquippedIdList(getStarterEquippedForClass(cls.id));
  const lv1Stats = computePlayerStats(cls.id, 1, starterEquippedIds);
  const lv6Stats = computePlayerStats(cls.id, 6, starterEquippedIds);
  const skills = getClassSkills(cls.id);
  const activeSkill = skills[Math.min(selectedSkillIdx, skills.length - 1)] ?? skills[0];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await startNewGame(
        playerName.trim() || '无名开拓者',
        cls.id,
        customSeed.trim() || undefined,
      );
      onCreated();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="v23-reg-sanctuary">
      <div className="v23-reg-bg-photo" aria-hidden="true">
        <img src={townSceneUrl} alt="" />
      </div>

      <div className="asc-orbit-bg" aria-hidden="true">
        <AstralOrbitRig />
      </div>

      <header className="v23-reg-topbar">
        <div className="v7-title-brand">
          <AstralSeal size={30} />
          <div>
            <div style={{ fontSize: '0.96rem', fontWeight: 800, color: '#fff9ee', fontFamily: 'var(--font-display)', letterSpacing: '0.08em' }}>
              星环公会 · 开拓者建档契约
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--gold-accent)', letterSpacing: '0.16em' }}>
              ASTRAL REGISTRY · 灰棘堡分部名册登记
            </div>
          </div>
        </div>

        <button type="button" className="asc-close-btn" onClick={onBackToTitle}>
          ← 返回卷首
        </button>
      </header>

      <main className="v23-reg-stage">
        {/* 左：与星阶转职殿同源的星轨仪 + 无框全高半透明立绘 */}
        <section className="v23-reg-showcase" aria-label="起始职业星姿">
          <div className="asc-figure-aura" aria-hidden="true" />
          <div className="v23-reg-portrait-wrap">
            <img
              key={cls.id}
              src={ART_ASSET_OVERRIDES[cls.id]}
              alt={cls.name}
              className="v23-reg-portrait-img"
            />
          </div>
          <div className="asc-lineage-bar">
            <span className="muted">0{selectedIdx + 1} / 0{BASE_CLASSES.length}</span>
            <strong className="active">{cls.name}</strong>
            <i aria-hidden="true">·</i>
            <span className="muted">{cls.role}</span>
          </div>
          <span style={{ marginTop: 6, fontSize: '0.75rem', color: '#cbb998', letterSpacing: '0.08em' }}>
            Lv.5 可于星阶转职殿择路晋升二转
          </span>
        </section>

        {/* 右：无硬框鎏金底线契约卷宗 */}
        <form className="v23-reg-contract" onSubmit={(e) => void handleSubmit(e)}>
          <nav className="v23-reg-class-tabs" role="tablist" aria-label="基础职业选择">
            {BASE_CLASSES.map((item, idx) => {
              const isSelected = idx === selectedIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`v23-reg-class-tab ${isSelected ? 'active' : ''}`}
                  onClick={() => {
                    setSelectedIdx(idx);
                    setSelectedSkillIdx(0);
                  }}
                >
                  <ClassEmblemIcon classId={item.id} size={17} />
                  <span>{item.name}</span>
                </button>
              );
            })}
          </nav>

          <div>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
              <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.46rem', color: '#fff9ee', letterSpacing: '0.08em' }}>
                {cls.name}
              </h2>
              {lv1Stats.etherRegenPerTurn > 0 && (
                <span style={{ fontSize: '0.76rem', color: '#e6c67c', letterSpacing: '0.08em' }}>
                  每回合自动回星 +{lv1Stats.etherRegenPerTurn}
                </span>
              )}
            </div>
            <p style={{ margin: '6px 0 0', fontSize: '0.82rem', color: '#d4c4a8', lineHeight: 1.6 }}>
              {cls.description}
            </p>
          </div>

          <div className="v23-reg-stats" aria-label="Lv.1 至 Lv.6 成长属性">
            {[
              { label: '生命', val: lv1Stats.maxHp, lv6: lv6Stats.maxHp, maxRef: 240 },
              { label: '星素', val: lv1Stats.maxEther, lv6: lv6Stats.maxEther, maxRef: 50 },
              { label: '物攻', val: lv1Stats.atk, lv6: lv6Stats.atk, maxRef: 42 },
              { label: '魔攻', val: lv1Stats.matk, lv6: lv6Stats.matk, maxRef: 42 },
              { label: '护防', val: lv1Stats.def, lv6: lv6Stats.def, maxRef: 26 },
              { label: '先攻', val: lv1Stats.spd, lv6: lv6Stats.spd, maxRef: 26 },
            ].map((st) => {
              const pct = Math.min(100, Math.round((st.lv6 / st.maxRef) * 100));
              return (
                <div key={st.label} className="v23-reg-stat-col">
                  <span>{st.label}</span>
                  <b className="v10-num">{st.val}</b>
                  <div className="v23-reg-stat-bar">
                    <i style={{ width: `${pct}%` }} />
                  </div>
                  <small className="v10-num">Lv.6 → {st.lv6}</small>
                </div>
              );
            })}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="kicker-tag">起始四技书签检视</span>
              <span style={{ fontSize: '0.72rem', color: '#a8967a' }}>点击下方战技切换查看详情</span>
            </div>
            <div className="v23-reg-skill-tabs">
              {skills.map((sk, idx) => (
                <button
                  key={sk.id}
                  type="button"
                  className={`v23-reg-skill-tab ${idx === selectedSkillIdx ? 'active' : ''}`}
                  onClick={() => setSelectedSkillIdx(idx)}
                >
                  {sk.name}
                </button>
              ))}
            </div>
            {activeSkill && (
              <div className="v23-reg-skill-detail">
                {getItemIconUrl(activeSkill.id) && (
                  <img src={getItemIconUrl(activeSkill.id)} alt={activeSkill.name} />
                )}
                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: '0.9rem', color: '#fff9ee', fontFamily: 'var(--font-display)' }}>
                      {activeSkill.name}{' '}
                      <span style={{ color: '#e6c67c', fontSize: '0.75rem', fontWeight: 600 }}>
                        {activeSkill.tags.map((t) => SKILL_TAG_LABELS[t]).join(' ')}
                      </span>
                    </strong>
                    <span style={{ fontSize: '0.74rem', color: '#9ec4ff', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                      {activeSkill.etherCost > 0
                        ? `耗 ${activeSkill.etherCost} 星素`
                        : `回 +${activeSkill.etherGain} 星素`}
                    </span>
                  </div>
                  <p style={{ margin: 0, fontSize: '0.78rem', color: '#d4c4a8', lineHeight: 1.5 }}>
                    {activeSkill.description}
                  </p>
                  {activeSkill.optionalReagent && (
                    <div style={{ fontSize: '0.72rem', color: '#7ee8b4' }}>
                      试剂催化：可耗「{getMaterialById(activeSkill.optionalReagent.materialId).name} ×
                      {activeSkill.optionalReagent.qty}」免除星素消耗或强化催化。
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="v23-reg-inputs">
            <label className="v23-reg-field">
              <span>开拓者契约署名</span>
              <input
                className="v23-reg-underline-input"
                maxLength={18}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="输入开拓者姓名"
              />
            </label>
            <label className="v23-reg-field">
              <span>地脉随机种子（选填）</span>
              <input
                className="v23-reg-underline-input"
                maxLength={36}
                value={customSeed}
                onChange={(e) => setCustomSeed(e.target.value)}
                placeholder="留空自动生成"
              />
            </label>
          </div>

          {existingSave && (
            <div style={{ fontSize: '0.74rem', color: '#f49ca8' }}>
              提示：签署新契约将覆盖现有卷宗（{existingSave.player.name} · 第 {existingSave.world.day} 日）。
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 4 }}>
            <button type="submit" className="btn-wine" style={{ padding: '10px 22px', fontSize: '0.94rem' }} disabled={busy}>
              <span className="diamond-mark filled" />
              <span>{busy ? '正在封蜡存档…' : '签署契约 · 启程前往灰棘堡'}</span>
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
