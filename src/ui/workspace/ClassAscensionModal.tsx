import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  computePlayerStats,
  evaluatePromotionEligibility,
  getAllTierTwoClasses,
  getClassById,
  getEquippedInstanceList,
  getSkillById,
  type SkillTag,
} from '../../engine/index.ts';
import { useGameStore } from '../../state/index.ts';
import { playCombatSfx, playNpcVoice } from '../audio/soundEngine.ts';
import { ART_ASSET_OVERRIDES, getItemIconUrl } from '../components/ArtSlot.tsx';
import { AstralOrbitRig, MedievalGlyph } from '../components/ChronicleOrnament.tsx';
import { CloseIcon } from '../components/Icons.tsx';
import { useUiSettingsStore } from '../settings/uiSettingsStore.ts';

const TAG_NAMES: Record<SkillTag, string> = {
  ARMOR_BREAK: '破甲',
  CHANT: '咏唱',
  ENCHANT: '附魔',
  COUNTER: '反击',
  CONSTRUCT: '构装',
  DOMAIN: '领域',
};

const LINEAGES = [
  { baseId: 'class_squire', label: '剑士系' },
  { baseId: 'class_ranger', label: '游侠系' },
  { baseId: 'class_arcanist', label: '星素系' },
] as const;

type DossierTab = 'evolution' | 'trials';

export interface ClassAscensionModalProps {
  readonly onClose: () => void;
}

/**
 * 星阶转职殿（Class Ascension Sanctuary — 三系双分支精炼画廊舞台）
 * 顶栏：三系血脉页签（剑士系 / 游侠系 / 星素系）；
 * 右侧顶部：双分支鲜明对照切换（如重装破阵骑士 vs 猩红剑圣）；
 * 左侧：单幅全高所选分支星姿立绘（支持一键对比一阶原貌）；
 * 右侧主体：晋升质变（属性跃迁 + 2项专属觉醒特性 + 2枚专属战技）与试炼考核双页签。
 */
export default function ClassAscensionModal({ onClose }: ClassAscensionModalProps) {
  const gameState = useGameStore((s) => s.gameState);
  const promoteClass = useGameStore((s) => s.promoteClass);
  const voiceEnabled = useUiSettingsStore((s) => s.voiceEnabled);

  const tierTwoClasses = getAllTierTwoClasses();
  const currentClassId = gameState?.player.classId ?? 'class_squire';
  const currentClassData = getClassById(currentClassId);
  const playerBaseClassId =
    currentClassData.tier === 2 && currentClassData.parentClassId
      ? currentClassData.parentClassId
      : currentClassData.id;

  const defaultLineageIdx = Math.max(
    0,
    LINEAGES.findIndex((l) => l.baseId === playerBaseClassId),
  );
  const defaultBranches = tierTwoClasses.filter((c) => c.parentClassId === LINEAGES[defaultLineageIdx].baseId);
  const defaultBranchIdx = Math.max(
    0,
    defaultBranches.findIndex((c) => c.id === currentClassId),
  );

  const [lineageIdx, setLineageIdx] = useState(defaultLineageIdx);
  const [branchIdx, setBranchIdx] = useState(defaultBranchIdx);
  const [activeTab, setActiveTab] = useState<DossierTab>('evolution');
  const [compareBasePortrait, setCompareBasePortrait] = useState(false);
  const [ceremonyBurst, setCeremonyBurst] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!gameState) return null;

  const { player } = gameState;
  const activeLineage = LINEAGES[Math.min(lineageIdx, LINEAGES.length - 1)] ?? LINEAGES[0];
  const branches = tierTwoClasses.filter((c) => c.parentClassId === activeLineage.baseId);
  const activeT2 = branches[Math.min(branchIdx, branches.length - 1)] ?? branches[0] ?? tierTwoClasses[0];
  const baseCls = getClassById(activeLineage.baseId);
  const evalRes = evaluatePromotionEligibility(gameState, activeT2.id);

  const isAlreadyThisT2 = player.classId === activeT2.id;
  const isAlreadyPromotedInLine =
    currentClassData.tier === 2 && currentClassData.parentClassId === activeLineage.baseId;
  const isOwnLine = playerBaseClassId === activeLineage.baseId;

  // 真实属性跃迁对比（同等级 + 当前穿戴装备）
  const equippedInstances = getEquippedInstanceList(player);
  const previewLevel = Math.max(player.level, activeT2.promotionRequirements?.minLevel ?? 5);
  const baseStats = computePlayerStats(baseCls.id, previewLevel, equippedInstances);
  const t2Stats = computePlayerStats(activeT2.id, previewLevel, equippedInstances);

  const allStatDeltas = [
    { label: '生命', before: baseStats.maxHp, after: t2Stats.maxHp },
    { label: '星素', before: baseStats.maxEther, after: t2Stats.maxEther },
    { label: '物攻', before: baseStats.atk, after: t2Stats.atk },
    { label: '魔攻', before: baseStats.matk, after: t2Stats.matk },
    { label: '防御', before: baseStats.def, after: t2Stats.def },
    { label: '先攻', before: baseStats.spd, after: t2Stats.spd },
  ].filter((row) => row.after > row.before);

  const baseSkillSet = new Set(baseCls.skillIds);
  const newSignatureSkills = activeT2.skillIds
    .filter((sid) => !baseSkillSet.has(sid))
    .map((sid) => getSkillById(sid));

  const satisfiedCount = evalRes.checks.filter((c) => c.satisfied).length;
  const totalChecks = evalRes.checks.length;
  const remainingChecks = Math.max(0, totalChecks - satisfiedCount);

  const portraitId = compareBasePortrait ? baseCls.id : activeT2.id;
  const portraitName = compareBasePortrait ? baseCls.name : activeT2.name;

  const handleSelectLineage = (idx: number) => {
    setLineageIdx(idx);
    const nextBranches = tierTwoClasses.filter((c) => c.parentClassId === LINEAGES[idx].baseId);
    const ownedIdx = nextBranches.findIndex((c) => c.id === player.classId);
    setBranchIdx(ownedIdx >= 0 ? ownedIdx : 0);
    setCompareBasePortrait(false);
  };

  const handleSelectBranch = (idx: number) => {
    setBranchIdx(idx);
    setCompareBasePortrait(false);
  };

  const handleAscend = () => {
    if (!evalRes.ok) return;
    promoteClass(activeT2.id);
    setCompareBasePortrait(false);
    setCeremonyBurst(activeT2.name);
    playCombatSfx('victory', voiceEnabled);
    playNpcVoice('guild_promote', { enabled: voiceEnabled });
    window.setTimeout(() => setCeremonyBurst(null), 2600);
  };

  return createPortal(
    <div
      className={`asc-sanctuary ${ceremonyBurst ? 'is-ascending' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="星阶转职殿"
    >
      <div className="asc-orbit-bg" aria-hidden="true">
        <AstralOrbitRig />
      </div>

      {ceremonyBurst && (
        <div className="asc-ceremony-flash" aria-live="polite">
          <span>✦ 星 阶 晋 升 达 成 ✦</span>
          <strong>{ceremonyBurst}</strong>
        </div>
      )}

      {/* 极简无框顶栏：殿堂名 / 三系职业谱系 / 退出 */}
      <header className="asc-topbar">
        <div className="asc-title-group">
          <span className="asc-kicker">ASTRAL ASCENSION · 二阶双分支择路</span>
          <h2>星阶转职殿</h2>
        </div>

        <nav className="asc-path-tabs" aria-label="基础职业谱系">
          {LINEAGES.map((lin, idx) => {
            const linBranches = tierTwoClasses.filter((c) => c.parentClassId === lin.baseId);
            const anyReady = linBranches.some((b) => evaluatePromotionEligibility(gameState, b.id).ok);
            const isPlayerLineage = playerBaseClassId === lin.baseId;
            return (
              <button
                key={lin.baseId}
                type="button"
                className={`asc-path-tab ${idx === lineageIdx ? 'active' : ''}`}
                onClick={() => handleSelectLineage(idx)}
              >
                <span>{lin.label}</span>
                {anyReady && <em className="asc-ready-dot">可晋升</em>}
                {!anyReady && isPlayerLineage && <em className="asc-own-tag">本职</em>}
              </button>
            );
          })}
        </nav>

        <button type="button" className="asc-close-btn" onClick={onClose}>
          <CloseIcon size={15} />
          <span>离开</span>
        </button>
      </header>

      {/* 核心精炼双栏：左单幅主视觉立绘 / 右二转双分支手札 */}
      <main className="asc-gallery-stage">
        <section className="asc-hero-showcase" aria-label="职业星姿预览">
          <div className={`asc-figure-aura ${compareBasePortrait ? 'is-base' : ''}`} aria-hidden="true" />
          <div className="asc-hero-figure-wrap">
            <img
              key={portraitId}
              src={ART_ASSET_OVERRIDES[portraitId]}
              alt={portraitName}
              className={`asc-portrait-img ${compareBasePortrait ? 'is-base-preview' : 'ascended'}`}
            />
          </div>

          <div className="asc-lineage-bar">
            <span className={!compareBasePortrait ? 'muted' : 'active'}>{baseCls.name}</span>
            <i aria-hidden="true">⟶</i>
            <strong className={compareBasePortrait ? 'muted' : 'active'}>{activeT2.name}</strong>
          </div>

          <button
            type="button"
            className="asc-compare-toggle"
            onClick={() => setCompareBasePortrait((v) => !v)}
          >
            {compareBasePortrait ? `✦ 切回二阶星姿「${activeT2.name}」` : `⇄ 对比一阶原貌「${baseCls.name}」`}
          </button>
        </section>

        <section className="asc-dossier" aria-label="二转分支质变详情">
          {/* 二转双分支路线切换（零方框，纯细线雕文双列择路） */}
          <div className="asc-branch-switcher" role="tablist" aria-label="二转双分支路线">
            {branches.map((br, idx) => {
              const isSel = idx === branchIdx;
              const isOwned = player.classId === br.id;
              return (
                <button
                  key={br.id}
                  type="button"
                  role="tab"
                  aria-selected={isSel}
                  className={`asc-branch-choice ${isSel ? 'active' : ''}`}
                  onClick={() => handleSelectBranch(idx)}
                >
                  <span className="asc-branch-kicker">
                    分支 {idx === 0 ? 'Ⅰ' : 'Ⅱ'}
                    {isOwned && <b> · 当前已就职</b>}
                  </span>
                  <strong>{br.name}</strong>
                  <small>{br.role}</small>
                </button>
              );
            })}
          </div>

          <div className="asc-dossier-head">
            <div className="asc-subtabs" role="tablist" aria-label="转职信息切换">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'evolution'}
                className={`asc-subtab ${activeTab === 'evolution' ? 'active' : ''}`}
                onClick={() => setActiveTab('evolution')}
              >
                ✦ 晋升质变
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'trials'}
                className={`asc-subtab ${activeTab === 'trials' ? 'active' : ''}`}
                onClick={() => setActiveTab('trials')}
              >
                ◇ 试炼考核
                <em className={satisfiedCount === totalChecks ? 'done' : ''}>
                  {satisfiedCount}/{totalChecks}
                </em>
              </button>
              <span className="asc-preview-lv">Lv.{previewLevel} 数值对照</span>
            </div>
          </div>

          {activeTab === 'evolution' ? (
            <div className="asc-dossier-body" role="tabpanel">
              {/* 1. 核心属性跃迁（紧凑单行数据带，突出分支流派差异） */}
              <div className="asc-block">
                <div className="asc-block-head">
                  <span>属性大幅跃迁</span>
                  <small>{activeT2.role}</small>
                </div>
                <div className="asc-stat-strip">
                  {allStatDeltas.map((row) => {
                    const diff = row.after - row.before;
                    const pct = row.before > 0 ? Math.round((diff / row.before) * 100) : 0;
                    return (
                      <div key={row.label} className="asc-stat-cell">
                        <span className="asc-stat-name">{row.label}</span>
                        <div className="asc-stat-nums">
                          <b>{row.after}</b>
                          <em className="asc-stat-up">+{diff}</em>
                        </div>
                        <small className="asc-stat-sub">
                          {row.before} → {pct > 0 ? `+${pct}%` : `+${diff}`}
                        </small>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 2. 二阶觉醒特性（100% 契合分支自身流派，零通用回蓝） */}
              <div className="asc-block">
                <div className="asc-block-head">
                  <span>觉醒职业特性</span>
                  <small>转职永久生效</small>
                </div>
                <div className="asc-passive-list">
                  {activeT2.passives.map((passive) => (
                    <div key={passive.id} className="asc-passive-row">
                      <span className="asc-passive-star" aria-hidden="true">✦</span>
                      <div className="asc-passive-copy">
                        <strong>{passive.name}</strong>
                        <p>{passive.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 3. 二阶专属战技（只展示 2 枚分支专属质变战技） */}
              <div className="asc-block">
                <div className="asc-block-head">
                  <span>解锁专属战技</span>
                  <small>另完整继承 {baseCls.name} 全部 {baseCls.skillIds.length} 项基础技</small>
                </div>
                <div className="asc-signature-skills">
                  {newSignatureSkills.map((skill) => {
                    const iconUrl = getItemIconUrl(skill.id);
                    return (
                      <div key={skill.id} className="asc-sig-skill">
                        <div className="asc-skill-icon is-sig">
                          {iconUrl ? (
                            <img src={iconUrl} alt={skill.name} />
                          ) : (
                            <MedievalGlyph kind="sword" size={20} />
                          )}
                          <span className="asc-skill-new">专属</span>
                        </div>
                        <div className="asc-skill-copy">
                          <div className="asc-skill-name-row">
                            <strong>{skill.name}</strong>
                            {skill.tags.length > 0 && (
                              <small>{skill.tags.map((t) => TAG_NAMES[t]).join(' · ')}</small>
                            )}
                            <em className="asc-skill-cost">
                              {skill.etherCost > 0 ? `${skill.etherCost} 星素` : '无消耗'}
                            </em>
                          </div>
                          <p>{skill.description}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="asc-dossier-body is-trials" role="tabpanel">
              <p className="asc-trials-intro">{activeT2.description}</p>
              <div className="asc-trial-list">
                {evalRes.checks.map((chk) => (
                  <div key={chk.key} className={`asc-trial-row ${chk.satisfied ? 'done' : ''}`}>
                    <span className="asc-trial-mark">{chk.satisfied ? '✦' : '○'}</span>
                    <span className="asc-trial-label">{chk.label}</span>
                    <span className="asc-trial-progress">
                      {chk.currentLabel} / {chk.requiredLabel}
                    </span>
                  </div>
                ))}
              </div>
              {!isOwnLine && (
                <div className="asc-line-notice">
                  当前为「{currentClassData.name}」路线，此二转分支仅面向「{baseCls.name}」开放考核。
                </div>
              )}
            </div>
          )}

          {/* 底部精简仪式区 */}
          <footer className="asc-dossier-footer">
            <button
              type="button"
              className="asc-trial-summary-link"
              onClick={() => setActiveTab(activeTab === 'trials' ? 'evolution' : 'trials')}
            >
              {isAlreadyThisT2
                ? '✦ 已登临此二阶星位'
                : isAlreadyPromotedInLine
                  ? `已择路「${currentClassData.name}」`
                  : evalRes.ok
                    ? '✦ 试炼条件全部达标 · 可二选一晋升'
                    : activeTab === 'trials'
                      ? '← 返回查看晋升质变'
                      : `试炼进度 ${satisfiedCount}/${totalChecks} · 查看缺口 →`}
            </button>

            {isAlreadyThisT2 ? (
              <span className="asc-completed-note">✦ 当前已就职「{activeT2.name}」</span>
            ) : isAlreadyPromotedInLine ? (
              <button type="button" className="asc-ritual-btn" disabled>
                <span>已选定「{currentClassData.name}」</span>
              </button>
            ) : evalRes.ok ? (
              <button
                type="button"
                className="asc-ritual-btn ready"
                onClick={handleAscend}
              >
                <span className="asc-ritual-star" aria-hidden="true">✦</span>
                <span>晋升为「{activeT2.name}」</span>
              </button>
            ) : !isOwnLine ? (
              <button type="button" className="asc-ritual-btn" disabled>
                <span>仅限「{baseCls.name}」晋升</span>
              </button>
            ) : (
              <button
                type="button"
                className="asc-ritual-btn inspect"
                onClick={() => setActiveTab('trials')}
              >
                <span>尚缺 {remainingChecks} 项试炼条件</span>
              </button>
            )}
          </footer>
        </section>
      </main>
    </div>,
    document.body,
  );
}
