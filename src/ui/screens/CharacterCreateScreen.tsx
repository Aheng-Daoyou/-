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
import { AstralSeal } from '../components/ChronicleOrnament.tsx';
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
    <div className="v4-registry-screen">
      <div className="v7-bg-stage">
        <img
          src={townSceneUrl}
          alt=""
          aria-hidden="true"
          className="v7-bg-img"
          style={{ filter: 'brightness(0.42) blur(5px) saturate(0.92)', transform: 'scale(1.06)' }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'radial-gradient(circle at 28% 50%, rgba(212, 177, 106, 0.12) 0%, rgba(18, 13, 9, 0.84) 74%)',
          }}
        />
      </div>

      <header
        style={{
          position: 'relative',
          zIndex: 15,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 28px 6px',
        }}
      >
        <div className="v7-title-brand">
          <AstralSeal size={30} />
          <div>
            <div style={{ fontSize: '0.94rem', fontWeight: 800, color: '#fff9ee' }}>星环公会 · 开拓者建档契约</div>
            <div style={{ fontSize: '0.7rem', color: 'var(--gold-accent)', letterSpacing: '0.16em' }}>
              灰棘堡分部名册登记
            </div>
          </div>
        </div>

        <button type="button" className="btn-ink-line" onClick={onBackToTitle}>
          ← 返回卷首
        </button>
      </header>

      <main className="v4-registry-main">
        {/* 左：V13 镶金编年史画框 · 一体光影职业定妆肖像（零抠图漂浮） */}
        <figure className="v13-registry-figure">
          <div className="v13-class-frame">
            <img
              key={cls.id}
              src={ART_ASSET_OVERRIDES[cls.id]}
              alt={cls.name}
              className="v13-class-art"
            />
            <div className="v13-class-frame-vignette" aria-hidden="true" />
            <div className="v13-class-top-badges">
              <span className="status-tag wine">0{selectedIdx + 1} / 0{BASE_CLASSES.length}</span>
              <span className="status-tag gold">{cls.role}</span>
            </div>
            <figcaption className="v13-class-caption">
              <strong>{cls.name}</strong>
              <span>Lv.5 可于星环公会晋升二转</span>
            </figcaption>
          </div>
        </figure>

        {/* 右：古典羊皮典籍契约卷册 */}
        <form
          className="tac-frame v10-registry-form"
          style={{ padding: '16px 20px', borderRadius: 8, display: 'flex', flexDirection: 'column', gap: 10 }}
          onSubmit={(e) => void handleSubmit(e)}
        >
          <div>
            <span className="kicker-tag">择定起始职业</span>
            <div
              role="tablist"
              aria-label="基础职业选择"
              style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginTop: 8 }}
            >
              {BASE_CLASSES.map((item, idx) => {
                const isSelected = idx === selectedIdx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={`bento-mod ${isSelected ? 'bento-hero' : ''}`}
                    style={{ padding: '9px 12px', display: 'flex', alignItems: 'center', gap: 8 }}
                    onClick={() => {
                      setSelectedIdx(idx);
                      setSelectedSkillIdx(0);
                    }}
                  >
                    <ClassEmblemIcon classId={item.id} size={17} />
                    <span style={{ fontWeight: 700, fontSize: '0.88rem', color: '#fff9ee', fontFamily: 'var(--font-display)' }}>
                      {item.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.38rem', color: '#fff9ee' }}>
              {cls.name}
            </h2>
            <p style={{ margin: '5px 0 0', fontSize: '0.81rem', color: 'var(--ink-dim)', lineHeight: 1.55 }}>
              {cls.description}
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 8 }}>
            {[
              { label: '生命', val: lv1Stats.maxHp, lv6: lv6Stats.maxHp, color: '#ee8896' },
              { label: '星素', val: lv1Stats.maxEther, lv6: lv6Stats.maxEther, color: '#cab8f2' },
              { label: '物攻', val: lv1Stats.atk, lv6: lv6Stats.atk, color: '#fff9ee' },
              { label: '魔攻', val: lv1Stats.matk, lv6: lv6Stats.matk, color: '#fff9ee' },
              { label: '护防', val: lv1Stats.def, lv6: lv6Stats.def, color: '#fff9ee' },
              { label: '先攻', val: lv1Stats.spd, lv6: lv6Stats.spd, color: '#78cf9e' },
            ].map((st) => (
              <div key={st.label} className="v4-stat-mini-cell">
                <span>{st.label}</span>
                <b style={{ color: st.color }}>{st.val}</b>
                <span style={{ marginTop: 3, fontSize: '0.62rem', color: 'var(--gold-accent)' }}>→ {st.lv6}</span>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="kicker-tag">起始四技</span>
              <span style={{ fontSize: '0.72rem', color: 'var(--ink-dim)' }}>
                每回合自动回星 +{lv1Stats.etherRegenPerTurn}
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 7 }}>
              {skills.map((sk, idx) => (
                <button
                  key={sk.id}
                  type="button"
                  className={`editorial-tab ${idx === selectedSkillIdx ? 'active' : ''}`}
                  style={{ textAlign: 'left', padding: '6px 9px' }}
                  onClick={() => setSelectedSkillIdx(idx)}
                >
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {sk.name}
                  </div>
                </button>
              ))}
            </div>
            {activeSkill && (
              <div className="v4-module-card tone-gold" style={{ padding: '9px 13px', display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                {getItemIconUrl(activeSkill.id) && (
                  <img
                    src={getItemIconUrl(activeSkill.id)}
                    alt={activeSkill.name}
                    style={{
                      width: 50,
                      height: 50,
                      borderRadius: 8,
                      border: '1.5px solid #d9be7e',
                      objectFit: 'cover',
                      flexShrink: 0,
                      boxShadow: '0 4px 12px rgba(8, 6, 4, 0.65)',
                    }}
                  />
                )}
                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: '0.88rem', color: '#fff9ee' }}>
                      {activeSkill.name}{' '}
                      <span style={{ color: 'var(--gold-accent)', fontSize: '0.75rem' }}>
                        {activeSkill.tags.map((t) => SKILL_TAG_LABELS[t]).join(' ')}
                      </span>
                    </strong>
                    <span className="status-tag ether">
                      {activeSkill.etherCost > 0
                        ? `耗 ${activeSkill.etherCost} 星素`
                        : `回 +${activeSkill.etherGain} 星素`}
                    </span>
                  </div>
                  <p style={{ margin: 0, fontSize: '0.76rem', color: 'var(--ink-dim)' }}>{activeSkill.description}</p>
                  {activeSkill.optionalReagent && (
                    <div style={{ fontSize: '0.72rem', color: 'var(--emerald)' }}>
                      试剂催化：可耗「{getMaterialById(activeSkill.optionalReagent.materialId).name} ×
                      {activeSkill.optionalReagent.qty}」免除星素消耗或强化催化。
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.74rem', color: 'var(--ink-dim)' }}>
              <span>开拓者契约署名</span>
              <input
                className="v4-input"
                maxLength={18}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="输入开拓者姓名"
              />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.74rem', color: 'var(--ink-dim)' }}>
              <span>地脉随机种子（选填）</span>
              <input
                className="v4-input"
                maxLength={36}
                value={customSeed}
                onChange={(e) => setCustomSeed(e.target.value)}
                placeholder="留空自动生成"
              />
            </label>
          </div>

          {existingSave && (
            <div style={{ fontSize: '0.73rem', color: '#f09aa6' }}>
              提示：签署新契约将覆盖现有卷宗（{existingSave.player.name} · 第 {existingSave.world.day} 日）。
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 2 }}>
            <button type="submit" className="btn-wine" disabled={busy}>
              <span className="diamond-mark filled" />
              <span>{busy ? '正在封蜡存档…' : '签署契约 · 启程前往灰棘堡'}</span>
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
