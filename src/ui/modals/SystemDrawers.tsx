import { useRef, useState } from 'react';
import { getClassById, getNodeById, WORLD_CODEX_DATA } from '../../engine/index.ts';
import { useGameStore } from '../../state/index.ts';
import { EditorialDrawer } from '../components/ChronicleOrnament.tsx';
import {
  useUiSettingsStore,
  type MotionLevel,
  type ReadingScale,
} from '../settings/uiSettingsStore.ts';

export function SystemOptionsDrawer({
  initialTab = 'settings',
  onClose,
  onOpenTrialArena,
}: {
  readonly initialTab?: 'settings' | 'lore' | 'mechanics';
  readonly onClose: () => void;
  readonly onOpenTrialArena?: () => void;
}) {
  const [tab, setTab] = useState<'settings' | 'lore' | 'mechanics'>(initialTab);
  const motionLevel = useUiSettingsStore((s) => s.motionLevel);
  const particlesEnabled = useUiSettingsStore((s) => s.particlesEnabled);
  const parallaxEnabled = useUiSettingsStore((s) => s.parallaxEnabled);
  const combatShakeEnabled = useUiSettingsStore((s) => s.combatShakeEnabled);
  const quickCastSkill = useUiSettingsStore((s) => s.quickCastSkill);
  const readingScale = useUiSettingsStore((s) => s.readingScale);

  const setMotionLevel = useUiSettingsStore((s) => s.setMotionLevel);
  const setParticlesEnabled = useUiSettingsStore((s) => s.setParticlesEnabled);
  const setParallaxEnabled = useUiSettingsStore((s) => s.setParallaxEnabled);
  const setCombatShakeEnabled = useUiSettingsStore((s) => s.setCombatShakeEnabled);
  const setQuickCastSkill = useUiSettingsStore((s) => s.setQuickCastSkill);
  const setReadingScale = useUiSettingsStore((s) => s.setReadingScale);
  const resetDefaults = useUiSettingsStore((s) => s.resetDefaults);

  const aiSettings = useGameStore((s) => s.aiSettings);
  const aiNarrative = useGameStore((s) => s.aiNarrative);
  const setAiEnabled = useGameStore((s) => s.setAiEnabled);
  const setDeepseekApiKey = useGameStore((s) => s.setDeepseekApiKey);
  const resetAiBreaker = useGameStore((s) => s.resetAiBreaker);

  const motionOptions: ReadonlyArray<{ id: MotionLevel; label: string; sub: string }> = [
    { id: 'full', label: 'L2 标准灵动', sub: '星轨微旋 · 图层呼吸 · 全动效' },
    { id: 'subtle', label: 'L1 静谧微动', sub: '轻粒子 · 温和过渡' },
    { id: 'off', label: '静止纸页', sub: '关闭持续动画' },
  ];

  const scaleOptions: ReadonlyArray<{ id: ReadingScale; label: string }> = [
    { id: 'standard', label: '标准字级 (100%)' },
    { id: 'comfortable', label: '舒展阅读 (106%)' },
  ];

  return (
    <EditorialDrawer
      indexCode="灰棘堡手账 · 系统与典籍"
      title="系统选项与卡莱恩世界典籍"
      subtitle="视觉动效偏好保存在本地浏览器，随时可调；六卷完整世界观与势力史供旅途翻阅。"
      wide
      onClose={onClose}
    >
      <div className="editorial-tabs">
        <button
          type="button"
          className={`editorial-tab ${tab === 'settings' ? 'active' : ''}`}
          onClick={() => setTab('settings')}
        >
          界面与动效选项
        </button>
        <button
          type="button"
          className={`editorial-tab ${tab === 'lore' ? 'active' : ''}`}
          onClick={() => setTab('lore')}
        >
          卡莱恩风物录
        </button>
        <button
          type="button"
          className={`editorial-tab ${tab === 'mechanics' ? 'active' : ''}`}
          onClick={() => setTab('mechanics')}
        >
          战术与生态法则
        </button>
      </div>

      {tab === 'settings' && (
        <>
          <div className="option-group">
            <div className="option-group-head">
              <strong>全局动效层级</strong>
              <small>控制首页拆分图层呼吸、星环轨道与场景镜头微动</small>
            </div>
            <div className="option-segmented">
              {motionOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`option-seg-btn ${motionLevel === opt.id ? 'active' : ''}`}
                  onClick={() => setMotionLevel(opt.id)}
                >
                  <div>{opt.label}</div>
                  <div style={{ fontSize: '0.68rem', opacity: 0.82, marginTop: 2 }}>{opt.sub}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="option-group">
            <div className="option-group-head">
              <strong>2.5D 景深视差响应</strong>
              <small>首页拆分图层随指针产生空间位移层次</small>
            </div>
            <div className="option-segmented">
              <button
                type="button"
                className={`option-seg-btn ${parallaxEnabled ? 'active' : ''}`}
                onClick={() => setParallaxEnabled(true)}
              >
                开启视差景深
              </button>
              <button
                type="button"
                className={`option-seg-btn ${!parallaxEnabled ? 'active' : ''}`}
                onClick={() => setParallaxEnabled(false)}
              >
                锁定固定机位
              </button>
            </div>
          </div>

          <div className="option-group">
            <div className="option-group-head">
              <strong>环境晶片与花瓣粒子</strong>
              <small>首页棱晶切面、城镇花瓣、林道星苔孢子与炉火火星</small>
            </div>
            <div className="option-segmented">
              <button
                type="button"
                className={`option-seg-btn ${particlesEnabled ? 'active' : ''}`}
                onClick={() => setParticlesEnabled(true)}
              >
                开启环境粒子
              </button>
              <button
                type="button"
                className={`option-seg-btn ${!particlesEnabled ? 'active' : ''}`}
                onClick={() => setParticlesEnabled(false)}
              >
                关闭环境粒子
              </button>
            </div>
          </div>

          <div className="option-group">
            <div className="option-group-head">
              <strong>交锋受击震屏与刀痕演出</strong>
              <small>命中、破甲碎晶与重击时的舞台震动反馈</small>
            </div>
            <div className="option-segmented">
              <button
                type="button"
                className={`option-seg-btn ${combatShakeEnabled ? 'active' : ''}`}
                onClick={() => setCombatShakeEnabled(true)}
              >
                开启战术震屏
              </button>
              <button
                type="button"
                className={`option-seg-btn ${!combatShakeEnabled ? 'active' : ''}`}
                onClick={() => setCombatShakeEnabled(false)}
              >
                仅保留数值跳字
              </button>
            </div>
          </div>

          <div className="option-group">
            <div className="option-group-head">
              <strong>战斗出招交互模式</strong>
              <small>控制点击技能铭牌时先预览再施放，还是悬停预览后单击直接出手</small>
            </div>
            <div className="option-segmented">
              <button
                type="button"
                className={`option-seg-btn ${!quickCastSkill ? 'active' : ''}`}
                onClick={() => setQuickCastSkill(false)}
              >
                双击稳妥（先选中确认）
              </button>
              <button
                type="button"
                className={`option-seg-btn ${quickCastSkill ? 'active' : ''}`}
                onClick={() => setQuickCastSkill(true)}
              >
                单击速出（悬停预览 · 单击即放）
              </button>
            </div>
          </div>

          <div className="option-group">
            <div className="option-group-head">
              <strong>册页文字尺度</strong>
              <small>调整长篇探索与数值对照时的全局字级</small>
            </div>
            <div className="option-segmented">
              {scaleOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`option-seg-btn ${readingScale === opt.id ? 'active' : ''}`}
                  onClick={() => setReadingScale(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="option-group">
            <div className="option-group-head">
              <strong>DeepSeek 关键节点 AI 叙事（M6）</strong>
              <small>
                仅在酒馆闲聊、委托交接、击败精英/领主与重大生态爆发 4 类节点触发，绝不修改金币/掉落数值；4 秒超时或连错 3 次自动熔断 5 分钟并无缝降级本地模板。
              </small>
            </div>
            <div className="option-segmented">
              <button
                type="button"
                className={`option-seg-btn ${aiSettings.enabled ? 'active' : ''}`}
                onClick={() => setAiEnabled(true)}
              >
                开启关键节点演绎
              </button>
              <button
                type="button"
                className={`option-seg-btn ${!aiSettings.enabled ? 'active' : ''}`}
                onClick={() => setAiEnabled(false)}
              >
                纯本地编年史模板
              </button>
            </div>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.74rem', color: 'var(--ink-dim)' }}>
              <span>DeepSeek API Key（可选，仅保存于本机浏览器；需开发服 /api/deepseek 代理或自建反向代理，静态托管无代理时自动降级本地模板）</span>
              <input
                type="password"
                className="v4-input"
                value={aiSettings.apiKey}
                onChange={(e) => setDeepseekApiKey(e.target.value)}
                placeholder="sk-...（仅经同源 /api/deepseek 代理转发，严禁浏览器直连）"
                autoComplete="off"
              />
            </label>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', fontSize: '0.74rem' }}>
              <span style={{ color: aiNarrative.breaker.state === 'OPEN' ? '#ff9eaa' : 'var(--ink-dim)' }}>
                熔断器状态：{aiNarrative.breaker.state === 'OPEN' ? '已熔断（自动走本地模板）' : '闭合正常'} · 连续失败{' '}
                {aiNarrative.breaker.consecutiveFailures}/{aiNarrative.breaker.failureThreshold} · 成功 {aiNarrative.breaker.totalSuccess} / 降级{' '}
                {aiNarrative.breaker.totalFallback}
              </span>
              {aiNarrative.breaker.consecutiveFailures > 0 && (
                <button type="button" className="btn-ink-line sm" onClick={resetAiBreaker}>
                  重置熔断器
                </button>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {onOpenTrialArena ? (
              <button type="button" className="btn-ink-line" onClick={onOpenTrialArena}>
                进入战术试炼场（自由演练）
              </button>
            ) : (
              <span />
            )}
            <button type="button" className="btn-ink-line" onClick={resetDefaults}>
              恢复默认界面选项
            </button>
          </div>
        </>
      )}

      {tab === 'lore' && (
        <div className="ledger-list" style={{ maxHeight: '62vh', overflowY: 'auto', paddingRight: 4 }}>
          {WORLD_CODEX_DATA.map((vol) => (
            <article key={vol.id} className="ledger-row">
              <div className="ledger-row-head">
                <span className="ledger-row-title">
                  <span className="ink-stamp-badge">{vol.volume}</span>
                  {vol.title}
                </span>
                <span style={{ fontSize: '0.73rem', color: 'var(--ink-dim)' }}>{vol.subtitle}</span>
              </div>
              <blockquote className="tome-epigraph" style={{ margin: '8px 0 10px' }}>
                {vol.epigraph}
              </blockquote>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {vol.sections.map((sec) => (
                  <div key={sec.heading}>
                    <div style={{ fontWeight: 700, fontSize: '0.84rem', color: 'var(--gold-hi)', marginBottom: 3 }}>
                      ◆ {sec.heading}
                    </div>
                    <p className="ledger-row-desc" style={{ lineHeight: 1.72 }}>
                      {sec.body}
                    </p>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}

      {tab === 'mechanics' && (
        <div className="ledger-list">
          <article className="ledger-row">
            <div className="ledger-row-title">一、纯回合制与敌方下回合意图预告</div>
            <p className="ledger-row-desc">
              每回合初清晰揭示敌方下一动向（普通攻击 / 蓄力准备 / 蓄力重击 / 凝结护甲 / 钻地规避 / 腐蚀攻击）。玩家从容选择技能或补给后，按双方速度（SPD）决定先后手结算。
            </p>
          </article>
          <article className="ledger-row">
            <div className="ledger-row-title">二、岩甲晶片、破防易伤与破防击杀</div>
            <p className="ledger-row-desc">
              披甲魔物（如 4 层岩甲的铁甲岩熊）在护甲未清零前拥有高额减伤；使用带 [破甲] 标签的技能削空岩甲后，目标陷入「破防」（承受伤害 +35% 且打断蓄力），破防状态下完成击杀还可移除 Slot B 掉落空槽！
            </p>
          </article>
          <article className="ledger-row">
            <div className="ledger-row-title">三、咏唱、附魔、反击与领域</div>
            <p className="ledger-row-desc">
              [咏唱] 跨回合聚能释放高倍破甲与法伤；[附魔] 可消耗矿酸腺体等生物试剂赋予普攻额外效果；[反击] 架势减伤并在受击时立即回敬；[领域] 改变数回合内的全场攻防规则。
            </p>
          </article>
          <article className="ledger-row">
            <div className="ledger-row-title">四、四层生态演进与动态行市联动</div>
            <p className="ledger-row-desc">
              过度猎杀底层猎物会导致中层掠食者饥饿外溢，使主干商路恶化为「警戒 HAZARD」乃至「封锁 BLOCKED」，直接引发灰棘堡对应产地材料断货涨价；讨伐区域领主则可带来 14 日丰饶期（采集产出 +25%）。
            </p>
          </article>
        </div>
      )}
    </EditorialDrawer>
  );
}

export function SaveArchiveDrawer({
  onClose,
  onStartNewFlow,
}: {
  readonly onClose: () => void;
  readonly onStartNewFlow?: () => void;
}) {
  const gameState = useGameStore((s) => s.gameState);
  const saveMeta = useGameStore((s) => s.saveMeta);
  const exportSaveJson = useGameStore((s) => s.exportSaveJson);
  const importSaveJson = useGameStore((s) => s.importSaveJson);
  const resetSaveToNewGame = useGameStore((s) => s.resetSaveToNewGame);

  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleExport = async () => {
    const json = await exportSaveJson();
    if (!json || !gameState) return;
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kalain-save-${gameState.player.name}-day${gameState.world.day}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImport = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const raw = await file.text();
      const ok = await importSaveJson(raw);
      if (ok) {
        onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  const cls = gameState ? getClassById(gameState.player.classId) : null;
  const node = gameState ? getNodeById(gameState.world.currentNodeId) : null;

  return (
    <EditorialDrawer
      indexCode="DUAL-SLOT ARCHIVE // 03"
      title="双槽卷宗与备份管理"
      subtitle="采用 IndexedDB 双槽原子写入（backup_slot → SHA-256 核验 → active_slot），支持跨设备 JSON 迁移。"
      onClose={onClose}
    >
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          void handleImport(e.currentTarget.files?.[0]);
          e.currentTarget.value = '';
        }}
      />

      <div className="option-group">
        <div className="option-group-head">
          <strong>当前本地主槽快照</strong>
          <span
            className={`status-tag ${
              saveMeta.status === 'ERROR'
                ? 'wine'
                : saveMeta.status === 'SAVED'
                  ? 'moss'
                  : ''
            }`}
          >
            {saveMeta.status === 'SAVED'
              ? 'SHA-256 校验通过'
              : saveMeta.status === 'RECOVERED'
                ? '已自备份槽恢复'
                : saveMeta.status === 'SAVING'
                  ? '正在写入…'
                  : saveMeta.status === 'ERROR'
                    ? '校验告警'
                    : '空槽待建档'}
          </span>
        </div>

        {gameState && cls && node ? (
          <div
            style={{
              padding: '12px 14px',
              background: 'rgba(138, 100, 39, 0.10)',
              borderLeft: '3px solid #8b1f2e',
              display: 'grid',
              gap: 4,
            }}
          >
            <div style={{ fontWeight: 700, fontFamily: 'var(--font-serif)', fontSize: '0.96rem', color: 'var(--ink-light)' }}>
              {gameState.player.name} · {cls.name}（Lv.{gameState.player.level}）
            </div>
            <div style={{ fontSize: '0.82rem', color: 'var(--ink-dim)' }}>
              驻留：{node.name} ｜ 第 {gameState.world.day} 日 {String(gameState.world.hour).padStart(2, '0')}:00 ｜ 铜币{' '}
              {gameState.player.copper}
            </div>
            {saveMeta.checksum && (
              <div style={{ fontSize: '0.73rem', fontFamily: 'var(--font-mono)', color: 'var(--ink-faint)' }}>
                CHECKSUM: {saveMeta.checksum.slice(0, 16)}…
              </div>
            )}
          </div>
        ) : (
          <p className="ledger-row-desc">
            当前浏览器尚无进行中的开拓者记录。你可以直接开启新篇，或导入此前导出的 JSON 存档卷宗。
          </p>
        )}
      </div>

      <div className="option-group">
        <div className="option-group-head">
          <strong>跨设备导入与导出</strong>
          <small>导出文件内置完整状态快照与 SHA-256 签名</small>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button
            type="button"
            className="btn-wine"
            disabled={!gameState}
            onClick={() => void handleExport()}
          >
            导出 JSON 存档备份
          </button>
          <button
            type="button"
            className="btn-ink-line"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
          >
            {busy ? '正在校验导入…' : '从本地导入 JSON 卷宗'}
          </button>
        </div>
      </div>

      {gameState && (
        <div className="option-group" style={{ borderBottom: 0 }}>
          <div className="option-group-head">
            <strong>清空卷宗并重新建档</strong>
            <small>不可撤销，建议先导出 JSON 留档</small>
          </div>
          {!confirmReset ? (
            <div>
              <button
                type="button"
                className="btn-ink-line"
                onClick={() => setConfirmReset(true)}
              >
                清空当前双槽存档…
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-wine"
                onClick={() => {
                  setConfirmReset(false);
                  void resetSaveToNewGame().then(() => {
                    onClose();
                    onStartNewFlow?.();
                  });
                }}
              >
                确认清空并前往新建角色
              </button>
              <button
                type="button"
                className="btn-ink-line"
                onClick={() => setConfirmReset(false)}
              >
                取消
              </button>
            </div>
          )}
        </div>
      )}
    </EditorialDrawer>
  );
}
