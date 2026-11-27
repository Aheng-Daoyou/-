import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  buildAllFactionStandings,
  buildQuestViews,
  canCraftRecipe,
  COMPANIONS_DATA,
  CONSUMABLES_DATA,
  evaluatePromotionEligibility,
  getAdjacentConnections,
  getAllTierTwoClasses,
  getClassById,
  getConsumableById,
  getConsumableMarketQuotes,
  getEquipmentById,
  getEquipmentSellPrice,
  getMaterialById,
  getMaterialMarketQuotes,
  getMaterialReverseInfo,
  getSkillById,
  MARKET_RULES_DATA,
  RECIPES_DATA,
  type EquipmentData,
  type FacilityId,
  type RecipeCategory,
} from '../../engine/index.ts';
import { useGameStore } from '../../state/index.ts';
import blacksmithSceneUrl from '../art/scenes/blacksmith.webp';
import guildSceneUrl from '../art/scenes/guild.webp';
import marketSceneUrl from '../art/scenes/market.webp';
import tavernSceneUrl from '../art/scenes/tavern.webp';
import {
  playNpcVoice,
  stopNpcVoice,
  type NpcVoiceKey,
} from '../audio/soundEngine.ts';
import EcologyBriefingCard from '../codex/EcologyBriefingCard.tsx';
import MarketBoard from '../codex/MarketBoard.tsx';
import { getItemIconUrl } from '../components/ArtSlot.tsx';
import { MedievalGlyph } from '../components/ChronicleOrnament.tsx';
import { ClassEmblemIcon, CloseIcon } from '../components/Icons.tsx';
import AmbientCanvasFX from '../motion/AmbientCanvasFX.tsx';
import { useUiSettingsStore } from '../settings/uiSettingsStore.ts';

type TownOverlay = FacilityId | null;

interface NpcLineEntry {
  readonly voiceKey: NpcVoiceKey;
  readonly text: string;
}

const FACILITY_INFO: Record<
  FacilityId,
  {
    code: string;
    name: string;
    npcName: string;
    npcTitle: string;
    subtitle: string;
    banner: string;
    ambient: 'town' | 'gorge' | 'moss';
    greets: readonly NpcLineEntry[];
    chatLines: readonly NpcLineEntry[];
  }
> = {
  guild: {
    code: '星环分部',
    name: '星环冒险者公会',
    npcName: '艾琳 · 星徽',
    npcTitle: '首席接待小姐',
    subtitle: '悬赏委任 · 声望阶梯 · 二转考核',
    banner: guildSceneUrl,
    ambient: 'town',
    greets: [
      {
        voiceKey: 'guild_greet_1',
        text: '「欢迎来到星环冒险者公会！今天想接哪一份悬赏委托呢？我都按危级帮您整理好啦。」',
      },
      {
        voiceKey: 'guild_greet_2',
        text: '「呀，您回来啦！我刚才正整理北境的生态简报呢，快来看看有没有合心意的新委托吧。」',
      },
      {
        voiceKey: 'guild_greet_3',
        text: '「辛苦啦，开拓者！不管是交讨伐凭证，还是打听二转考核，艾琳都可以帮您办理哦。」',
      },
    ],
    chatLines: [
      {
        voiceKey: 'guild_chat_1',
        text: '「悄悄跟您说哦，每次有人急着去打铁甲岩熊，却忘了带止血草膏，最后都得麻烦救援队抬回来呢。」',
      },
      {
        voiceKey: 'guild_chat_2',
        text: '「青苔林道和赤铁矿谷的生态，每天都在悄悄变化呢。要是商路被掠食者封住了，公会也会马上贴出清剿悬赏的。」',
      },
      {
        voiceKey: 'guild_chat_3',
        text: '「只要攒够公会声望，再集齐考核凭证，就能来我这儿申请二转晋升哦，我可期待那一天啦！」',
      },
    ],
  },
  blacksmith: {
    code: '铁砧工坊',
    name: '霍尔格铁匠铺',
    npcName: '霍尔格 · 赤锤',
    npcTitle: '铁砧匠师',
    subtitle: '高炉熔炼 · 导魔兵装 · 战地药膏',
    banner: blacksmithSceneUrl,
    ambient: 'gorge',
    greets: [
      {
        voiceKey: 'blacksmith_greet_1',
        text: '「哈哈，来得正好！炉火正旺着呢，带够赤铁粗矿和铜币了吗？想打什么家伙，尽管开口！」',
      },
      {
        voiceKey: 'blacksmith_greet_2',
        text: '「瞧你这一身风尘，刚从荒野回来吧？把好矿石拿出来，老霍尔格替你锻把称手的兵刃！」',
      },
      {
        voiceKey: 'blacksmith_greet_3',
        text: '「铁砧可不等人，矿石进了高炉就得趁热打铁。先挑蓝图吧，每一件都是我的得意手艺。」',
      },
    ],
    chatLines: [
      {
        voiceKey: 'blacksmith_chat_1',
        text: '「好铁得配好汉！缺什么原料就看蓝图底下标着的产地，赤铁矿谷的岩壁上多着呢。」',
      },
      {
        voiceKey: 'blacksmith_chat_2',
        text: '「我这把赤锤敲了二十年星钢，告诉你个秘诀，赤铁长剑配破甲招式，打重甲怪就像切黄油一样痛快！」',
      },
      {
        voiceKey: 'blacksmith_chat_3',
        text: '「要是哪天你从崩塌竖井里挖出古代锻炉残片，一定拿来给我瞧瞧，那可是星辉王朝留下的宝贝。」',
      },
      {
        voiceKey: 'blacksmith_chat_4',
        text: '「别光顾着打武器，忘了护甲！苔壳皮甲轻便耐打，攒够岩熊皮，我还能给你锻一身重甲呢。」',
      },
    ],
  },
  market: {
    code: '天平分号',
    name: '金色天平商行',
    npcName: '莉亚娜 · 银秤',
    npcTitle: '灰棘掌柜',
    subtitle: '实时生态行市收售物资',
    banner: marketSceneUrl,
    ambient: 'town',
    greets: [
      {
        voiceKey: 'market_greet_1',
        text: '「欢迎光临金色天平商行。今天北境各地的行市报价，我都誊在账簿上了，您请随意过目。」',
      },
      {
        voiceKey: 'market_greet_2',
        text: '「哟，稀客呢。看您行囊沉甸甸的，是带回了矿谷的新鲜矿石，还是想补几瓶趁手的药剂？」',
      },
      {
        voiceKey: 'market_greet_3',
        text: '「别拘束，金色天平向来童叟无欺。只要看准行情，在这里赚第一桶金，可一点不难。」',
      },
    ],
    chatLines: [
      {
        voiceKey: 'market_chat_1',
        text: '「可别小看我手里这架黄金天平，哪块矿石掺了杂质、哪瓶星苔纯度最高，一掂便知。」',
      },
      {
        voiceKey: 'market_chat_2',
        text: '「赤铁矿谷的商路一旦封锁，精炼铁锭马上就会断货涨价。精明的冒险者，总会提前备上几块。」',
      },
      {
        voiceKey: 'market_chat_3',
        text: '「要是手头宽裕了，不妨多带两瓶星苔微光瓶在身上。关键时刻多放一次破甲，往往就能反败为胜呢。」',
      },
    ],
  },
  tavern: {
    code: '北境旅宿',
    name: '断剑与麦酒酒馆',
    npcName: '米拉 · 琥珀杯',
    npcTitle: '酒馆老板娘',
    subtitle: '炉火整休 · 打探边疆风声',
    banner: tavernSceneUrl,
    ambient: 'gorge',
    greets: [
      {
        voiceKey: 'tavern_greet_1',
        text: '「欢迎回来呀，快坐下烤烤炉火吧！刚出桶的琥珀麦酒还冒着泡呢，今天是先歇歇脚，还是听听边疆传闻？」',
      },
      {
        voiceKey: 'tavern_greet_2',
        text: '「外头北风这么冷，快进来暖暖身子吧！炉子上正炖着热腾腾的岩兔肉汤呢。」',
      },
      {
        voiceKey: 'tavern_greet_3',
        text: '「哎呀，这不是灰棘堡最勤快的开拓者嘛！累了就上楼好好睡一觉，明天又是精神满满的一天。」',
      },
    ],
    chatLines: [
      {
        voiceKey: 'tavern_chat_1',
        text: '「别看我这小酒馆地方不大，灰棘堡一半的风声都是从酒杯里流出来的，比公会的文书还灵通呢。」',
      },
      {
        voiceKey: 'tavern_chat_2',
        text: '「老佣兵们总说，遇到披着重岩甲的魔物可千万别硬砍，先用破甲招式敲碎它的硬壳才痛快！」',
      },
      {
        voiceKey: 'tavern_chat_3',
        text: '「不管在外面受了多重的伤，只要回到断剑与麦酒，这盏炉火和这杯热麦酒，永远替你留着。」',
      },
      {
        voiceKey: 'tavern_chat_4',
        text: '「听说青苔林道深处的枯树洞穴里，藏着发光的星素泉眼，有机会真想听你讲讲里面的风景呢。」',
      },
    ],
  },
};

const QUEST_STATE_META: Record<string, { label: string; tone: string }> = {
  LOCKED: { label: '未挂牌', tone: '' },
  AVAILABLE: { label: '可接取', tone: 'gold' },
  ACTIVE: { label: '执行中', tone: 'ether' },
  READY: { label: '可交付', tone: 'moss' },
  COMPLETED: { label: '已办结', tone: '' },
  EXPIRED: { label: '已逾时', tone: 'wine' },
};

function formatEqStats(eq: EquipmentData): string {
  const parts: string[] = [];
  if (eq.stats.atk) parts.push(`ATK+${eq.stats.atk}`);
  if (eq.stats.matk) parts.push(`MATK+${eq.stats.matk}`);
  if (eq.stats.def) parts.push(`DEF+${eq.stats.def}`);
  if (eq.stats.spd) parts.push(`SPD+${eq.stats.spd}`);
  if (eq.stats.maxHp) parts.push(`HP+${eq.stats.maxHp}`);
  if (eq.stats.etherRegenPerTurn) parts.push(`回星+${eq.stats.etherRegenPerTurn}`);
  return parts.join(' · ');
}

function getRecipeIconId(rec: (typeof RECIPES_DATA)[number]): string {
  if (rec.output.kind === 'EQUIPMENT') return rec.output.itemId;
  if (rec.output.kind === 'CONSUMABLE') return rec.output.consumableId;
  return rec.output.materialId;
}

export interface TownModuleProps {
  readonly onOverlayStateChange?: (open: boolean) => void;
  readonly onOpenMap?: () => void;
}

export default function TownModule({
  onOverlayStateChange,
  onOpenMap,
}: TownModuleProps) {
  const gameState = useGameStore((s) => s.gameState);
  const aiNarrative = useGameStore((s) => s.aiNarrative);
  const setActiveFacility = useGameStore((s) => s.setActiveFacility);
  const acceptQuest = useGameStore((s) => s.acceptQuest);
  const completeQuest = useGameStore((s) => s.completeQuest);
  const promoteClass = useGameStore((s) => s.promoteClass);
  const craft = useGameStore((s) => s.craft);
  const buyMaterial = useGameStore((s) => s.buyMaterial);
  const buyConsumable = useGameStore((s) => s.buyConsumable);
  const sellMaterial = useGameStore((s) => s.sellMaterial);
  const sellConsumable = useGameStore((s) => s.sellConsumable);
  const sellEquipment = useGameStore((s) => s.sellEquipment);
  const listenGossip = useGameStore((s) => s.listenGossip);
  const restAtTavern = useGameStore((s) => s.restAtTavern);
  const hireCompanion = useGameStore((s) => s.hireCompanion);

  const voiceEnabled = useUiSettingsStore((s) => s.voiceEnabled);
  const setVoiceEnabled = useUiSettingsStore((s) => s.setVoiceEnabled);

  const [overlay, setOverlay] = useState<TownOverlay>(null);
  const [guildSub, setGuildSub] = useState<'quests' | 'promotion'>('quests');
  const [craftFilter, setCraftFilter] = useState<'ALL' | RecipeCategory>('ALL');
  const [onlyCraftable, setOnlyCraftable] = useState(false);
  const [selectedRecipeId, setSelectedRecipeId] = useState<string>(RECIPES_DATA[0]?.id ?? '');
  const [marketSub, setMarketSub] = useState<'buy' | 'sell' | 'board'>('buy');

  // V12 丰富轻小说台词轮换 + 纯净神经配音（零合成噪音）
  const [npcLine, setNpcLine] = useState<NpcLineEntry | null>(null);
  const [typedLen, setTypedLen] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [reactTick, setReactTick] = useState(0);
  const [greetCursor, setGreetCursor] = useState<Record<FacilityId, number>>({
    guild: 0,
    blacksmith: 0,
    market: 0,
    tavern: 0,
  });
  const [chatCursor, setChatCursor] = useState<Record<FacilityId, number>>({
    guild: 0,
    blacksmith: 0,
    market: 0,
    tavern: 0,
  });

  const triggerNpcSpeech = (entry: NpcLineEntry, overrideEnabled?: boolean) => {
    const useVoice = overrideEnabled ?? voiceEnabled;
    setNpcLine(entry);
    setTypedLen(0);
    setReactTick((n) => n + 1);
    playNpcVoice(entry.voiceKey, {
      enabled: useVoice,
      fallbackText: entry.text.replace(/[「」]/g, ''),
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
    });
  };

  const triggerNextChat = (fid: FacilityId) => {
    const meta = FACILITY_INFO[fid];
    const pool = [...meta.chatLines, ...meta.greets];
    const idx = chatCursor[fid] % pool.length;
    setChatCursor((prev) => ({ ...prev, [fid]: idx + 1 }));
    triggerNpcSpeech(pool[idx] ?? meta.greets[0]);
  };

  useEffect(() => {
    onOverlayStateChange?.(overlay !== null);
    if (!overlay) {
      stopNpcVoice();
      setSpeaking(false);
    }
    return () => {
      onOverlayStateChange?.(false);
      stopNpcVoice();
    };
  }, [overlay, onOverlayStateChange]);

  useEffect(() => {
    if (!npcLine) return;
    const total = npcLine.text.length;
    if (typedLen >= total) return;
    const timer = window.setTimeout(() => {
      setTypedLen((prev) => Math.min(total, prev + 2));
    }, 24);
    return () => window.clearTimeout(timer);
  }, [npcLine, typedLen]);

  useEffect(() => {
    if (!overlay) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopNpcVoice();
        setOverlay(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [overlay]);

  if (!gameState) return null;

  const { player, world } = gameState;
  const adjacent = getAdjacentConnections(world.currentNodeId);
  const quests = buildQuestViews(gameState);
  const readyQuestsCount = quests.filter((q) => q.status === 'READY').length;
  const availableQuestsCount = quests.filter((q) => q.status === 'AVAILABLE').length;
  const craftableCount = RECIPES_DATA.filter((r) => canCraftRecipe(gameState, r.id).ok).length;

  const matQuotes = getMaterialMarketQuotes(gameState);
  const consQuotes = getConsumableMarketQuotes(gameState);
  const hottestQuote = [...matQuotes].sort(
    (a, b) => Math.abs(b.multiplier - 1) - Math.abs(a.multiplier - 1),
  )[0];
  const hotDeltaPct = hottestQuote ? Math.round((hottestQuote.multiplier - 1) * 100) : 0;

  const openFacility = (id: FacilityId) => {
    setActiveFacility(id);
    setOverlay(id);
    const meta = FACILITY_INFO[id];
    const idx = greetCursor[id] % meta.greets.length;
    setGreetCursor((prev) => ({ ...prev, [id]: idx + 1 }));
    triggerNpcSpeech(meta.greets[idx] ?? meta.greets[0]);
  };

  const closeFacility = () => {
    stopNpcVoice();
    setSpeaking(false);
    setOverlay(null);
  };

  const getBadge = (id: FacilityId): { text: string; tone: string } | null => {
    if (id === 'guild') {
      if (readyQuestsCount > 0) return { text: `可交付 ×${readyQuestsCount}`, tone: 'moss' };
      if (availableQuestsCount > 0) return { text: `新委托 ×${availableQuestsCount}`, tone: 'gold' };
      return null;
    }
    if (id === 'blacksmith') {
      return craftableCount > 0 ? { text: `可锻造 ×${craftableCount}`, tone: 'gold' } : null;
    }
    if (id === 'market') {
      if (hottestQuote && hotDeltaPct !== 0) {
        return {
          text: `${hottestQuote.name} ${hotDeltaPct > 0 ? '+' : ''}${hotDeltaPct}%`,
          tone: hotDeltaPct > 0 ? 'wine' : 'moss',
        };
      }
      return { text: '平盘', tone: 'gold' };
    }
    return { text: '整休', tone: 'moss' };
  };

  const renderFacilityStage = () => {
    if (!overlay) return null;

    const meta = FACILITY_INFO[overlay];
    const currentLine = npcLine ?? meta.greets[0];
    const shownText = currentLine.text.slice(0, Math.max(typedLen, 1));
    const standings = buildAllFactionStandings(gameState);
    const tierTwoClasses = getAllTierTwoClasses();
    const filteredRecipes = RECIPES_DATA.filter((r) => {
      if (craftFilter !== 'ALL' && r.category !== craftFilter) return false;
      if (onlyCraftable && !canCraftRecipe(gameState, r.id).ok) return false;
      return true;
    });
    const sellableMats = Object.entries(player.inventory.materials).filter(([, qty]) => qty > 0);
    const sellableCons = Object.entries(player.inventory.consumables).filter(([, qty]) => qty > 0);
    const sellableEquips = Object.entries(player.inventory.equipment).filter(([, qty]) => qty > 0);

    return createPortal(
      <div
        className="v11-facility-stage v13-integrated-facility"
        role="dialog"
        aria-modal="true"
        aria-label={meta.name}
      >
        <div className={`v11-facility-bg v13-facility-bg ${speaking ? 'speaking' : ''}`}>
          <img
            key={`scene-${overlay}`}
            src={meta.banner}
            alt={`${meta.name} · ${meta.npcName}`}
            className={`v13-facility-canvas ${reactTick > 1 ? 'v13-canvas-react' : ''}`}
          />
          <div className="v11-facility-scrim v13-facility-scrim" />
          <AmbientCanvasFX preset={meta.ambient} />
        </div>

        <header className="v11-facility-topbar">
          <div className="v11-facility-brand">
            <span className="v11-brand-emblem">
              <MedievalGlyph kind={overlay} size={20} />
            </span>
            <div>
              <div className="v11-brand-kicker">
                {meta.code} · {meta.npcName}（{meta.npcTitle}）
              </div>
              <h2>{meta.name}</h2>
            </div>
          </div>

          <div className="v11-facility-top-actions">
            <div className="v8-coin-badge v10-num" title="当前持有铜币">
              <MedievalGlyph kind="coin" size={16} />
              <b>{player.copper}</b>
              <span>铜</span>
            </div>

            <button
              type="button"
              className={`v11-voice-toggle ${voiceEnabled ? 'on' : ''}`}
              onClick={() => {
                const next = !voiceEnabled;
                setVoiceEnabled(next);
                if (!next) {
                  stopNpcVoice();
                  setSpeaking(false);
                } else {
                  triggerNpcSpeech(currentLine, true);
                }
              }}
              title={voiceEnabled ? '点击静音 NPC 语音' : '点击开启 NPC 语音'}
            >
              <span>{voiceEnabled ? '🔊 语音开' : '🔇 已静音'}</span>
            </button>

            <button type="button" className="btn-ink-line" onClick={closeFacility}>
              <CloseIcon size={14} /> 返回灰棘堡广场
            </button>
          </div>
        </header>

        <div className="v11-facility-grid v13-facility-grid">
          <section className="v11-npc-column v13-npc-column" aria-label={`${meta.npcName}对话区`}>
            {/* 一体画布上的无遮挡交互热区：直接点击画面中的 NPC 即可触发闲聊与语音，零抠图贴片 */}
            <button
              type="button"
              className="v13-npc-hotspot"
              onClick={() => triggerNextChat(overlay)}
              title={`点击与${meta.npcName}闲聊`}
              aria-label={`与${meta.npcName}闲聊`}
            >
              <span className="v13-hotspot-hint">点击与{meta.npcName.split(' ')[0]}闲聊</span>
            </button>

            <div className={`v11-npc-dialogue v13-npc-dialogue ${speaking ? 'speaking' : ''}`}>
              <div className="v11-dialogue-head">
                <div className="v11-dialogue-nameplate">
                  <strong>{meta.npcName}</strong>
                  <span>{meta.npcTitle}</span>
                </div>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <button
                    type="button"
                    className="v11-replay-voice"
                    onClick={() => triggerNextChat(overlay)}
                    title="换一句闲聊台词"
                  >
                    <span>闲聊一句</span>
                  </button>
                  <button
                    type="button"
                    className="v11-replay-voice"
                    onClick={() => triggerNpcSpeech(currentLine, true)}
                    title="重播本句语音"
                  >
                    {speaking ? (
                      <span className="v11-voice-wave" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                      </span>
                    ) : null}
                    <span>{speaking ? '配音中' : '重播'}</span>
                  </button>
                </div>
              </div>
              <p className="v11-dialogue-text">
                {shownText}
                {typedLen < currentLine.text.length && <span className="v11-caret">▍</span>}
              </p>
            </div>
          </section>

          <section className="v11-work-glass" aria-label={`${meta.name}交互台`}>
            {overlay === 'guild' && (
              <>
                <div className="editorial-tabs">
                  <button
                    type="button"
                    className={`editorial-tab ${guildSub === 'quests' ? 'active' : ''}`}
                    onClick={() => setGuildSub('quests')}
                  >
                    悬赏委托（{quests.filter((q) => q.status !== 'LOCKED').length}）
                  </button>
                  <button
                    type="button"
                    className={`editorial-tab ${guildSub === 'promotion' ? 'active' : ''}`}
                    onClick={() => setGuildSub('promotion')}
                  >
                    势力声望与二转考核
                  </button>
                </div>

                {aiNarrative.questHandin && (
                  <div className="v4-module-card tone-gold" style={{ padding: '9px 13px' }} aria-live="polite">
                    <div className="ledger-row-head">
                      <span className="kicker-tag">公会交接纪要 · {aiNarrative.questHandin.speaker}</span>
                      <span className={`status-tag ${aiNarrative.questHandin.source === 'DEEPSEEK' ? 'ether' : 'gold'}`}>
                        {aiNarrative.questHandin.source === 'PENDING'
                          ? '✦ 星环传讯演绎中…'
                          : aiNarrative.questHandin.source === 'DEEPSEEK'
                            ? '✦ DeepSeek 演绎'
                            : '本地编年史模板'}
                      </span>
                    </div>
                    <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: 'var(--ink-light)', lineHeight: 1.58 }}>
                      {aiNarrative.questHandin.narrative}
                    </p>
                  </div>
                )}

                {guildSub === 'quests' ? (
                  <div className="v4-card-grid">
                    {quests
                      .filter((q) => q.status !== 'LOCKED')
                      .map((q) => {
                        const stMeta = QUEST_STATE_META[q.status] ?? { label: q.status, tone: '' };
                        const progText = q.objectives
                          .map((o) => `${o.label} ${o.current}/${o.required}`)
                          .join(' · ');
                        return (
                          <div
                            key={q.questId}
                            className={`v4-module-card ${
                              q.status === 'READY'
                                ? 'tone-emerald'
                                : q.category === 'ROAD_CLEARANCE' || q.category === 'LORD_BOUNTY'
                                  ? 'tone-crimson'
                                  : 'tone-gold'
                            }`}
                          >
                            <div className="ledger-row-head">
                              <strong style={{ color: 'var(--ink-light)', fontSize: '0.94rem' }}>{q.name}</strong>
                              <span className={`status-tag ${stMeta.tone}`}>{stMeta.label}</span>
                            </div>
                            <p className="ledger-row-desc">{q.description}</p>
                            <div style={{ fontSize: '0.76rem', color: 'var(--gold-hi)', fontWeight: 600 }}>
                              {progText} · 赏金 {q.rewards.copper} 铜 · 经验 {q.rewards.exp}
                            </div>
                            <div style={{ marginTop: 'auto', paddingTop: 6 }}>
                              {q.canAccept && (
                                <button
                                  type="button"
                                  className="btn-wine"
                                  style={{ width: '100%', padding: '7px 12px', fontSize: '0.8rem' }}
                                  onClick={() => {
                                    acceptQuest(q.questId);
                                    triggerNpcSpeech({
                                      voiceKey: 'guild_accept',
                                      text: `「好的，已经为您盖上「${q.name}」的星环火漆啦！野外魔物不好对付，请一定要平安凯旋哦。」`,
                                    });
                                  }}
                                >
                                  接取委任
                                </button>
                              )}
                              {q.canComplete && (
                                <button
                                  type="button"
                                  className="btn-ink-line moss"
                                  style={{ width: '100%' }}
                                  onClick={() => {
                                    completeQuest(q.questId);
                                    triggerNpcSpeech({
                                      voiceKey: 'guild_complete',
                                      text: `「哇，您真的办到了！「${q.name}」的赏金和公会声望都已经登记进名册啦，您真是越来越可靠了呢！」`,
                                    });
                                  }}
                                >
                                  交付并领取赏金
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div className="v4-card-grid">
                      {standings.map((st) => (
                        <div key={st.factionId} className="v4-module-card tone-gold">
                          <div className="ledger-row-head">
                            <strong style={{ color: 'var(--ink-light)' }}>{st.name}</strong>
                            <span className="status-tag gold">
                              {st.currentRank.label} ({st.points})
                            </span>
                          </div>
                          <p className="ledger-row-desc">{st.description}</p>
                        </div>
                      ))}
                    </div>

                    <div className="v4-card-grid">
                      {tierTwoClasses.map((t2) => {
                        const evalRes = evaluatePromotionEligibility(gameState, t2.id);
                        const baseCls = t2.parentClassId ? getClassById(t2.parentClassId) : null;
                        return (
                          <div key={t2.id} className="v4-module-card tone-ether">
                            <div className="ledger-row-head">
                              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--ink-light)' }}>
                                <ClassEmblemIcon classId={t2.id} size={16} />
                                {t2.name}（二转）
                              </strong>
                              <span className={`status-tag ${evalRes.ok ? 'moss' : 'ether'}`}>
                                {evalRes.ok ? '满足考核' : `前置：${baseCls?.name ?? '基础职业'}`}
                              </span>
                            </div>
                            <p className="ledger-row-desc">{t2.description}</p>
                            <div className="ledger-chips">
                              {t2.skillIds.map((sid) => (
                                <span key={sid} className="status-tag">{getSkillById(sid).name}</span>
                              ))}
                            </div>
                            {evalRes.checks.map((chk) => (
                              <div
                                key={chk.key}
                                style={{ fontSize: '0.74rem', color: chk.satisfied ? 'var(--emerald)' : 'var(--ink-dim)' }}
                              >
                                {chk.satisfied ? '✓' : '○'} {chk.label}（{chk.currentLabel} / {chk.requiredLabel}）
                              </div>
                            ))}
                            <button
                              type="button"
                              className="btn-wine"
                              disabled={!evalRes.ok}
                              onClick={() => {
                                promoteClass(t2.id);
                                triggerNpcSpeech({
                                  voiceKey: 'guild_promote',
                                  text: `「恭喜您正式通过二转考核！以星环公会之名，为您授予「${t2.name}」高阶纹章！」`,
                                });
                              }}
                            >
                              {evalRes.ok ? `晋升为「${t2.name}」` : (evalRes.reason ?? '暂未达成晋升条件')}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}

            {overlay === 'blacksmith' && (() => {
              const activeRecipe =
                filteredRecipes.find((r) => r.id === selectedRecipeId) ?? filteredRecipes[0] ?? null;
              const activeCheck = activeRecipe ? canCraftRecipe(gameState, activeRecipe.id) : null;
              const activeEq = activeRecipe && activeRecipe.output.kind === 'EQUIPMENT' ? activeRecipe.output : null;
              const activeCons =
                activeRecipe && activeRecipe.output.kind === 'CONSUMABLE'
                  ? getConsumableById(activeRecipe.output.consumableId)
                  : null;
              const activeMat =
                activeRecipe && activeRecipe.output.kind === 'MATERIAL'
                  ? getMaterialById(activeRecipe.output.materialId)
                  : null;
              const activeDesc = activeEq
                ? `${activeEq.slot === 'WEAPON' ? '主手兵刃' : activeEq.slot === 'ARMOR' ? '护身甲胄' : '星素饰品'} · 锻造完成后直接存入行囊，可随时穿戴提升六维属性。`
                : activeCons
                  ? activeCons.description
                  : activeMat
                    ? activeMat.description
                    : '';
              const missingIngCount = activeRecipe
                ? activeRecipe.ingredients.filter(
                    (ing) => (player.inventory.materials[ing.materialId] ?? 0) < ing.qty,
                  ).length
                : 0;
              const copperShort = activeRecipe ? player.copper < activeRecipe.craftFee : false;

              return (
                <>
                  <div className="v10-forge-toolbar">
                    <div className="editorial-tabs" style={{ borderBottom: 'none', paddingBottom: 0 }}>
                      {(
                        [
                          ['ALL', `全部蓝图 (${RECIPES_DATA.length})`],
                          ['SMELTING', '高炉熔炼'],
                          ['EQUIPMENT', '武器与防具'],
                          ['CONSUMABLE', '战地补给'],
                        ] as const
                      ).map(([cat, label]) => (
                        <button
                          key={cat}
                          type="button"
                          className={`editorial-tab ${craftFilter === cat ? 'active' : ''}`}
                          onClick={() => {
                            setCraftFilter(cat);
                            const nextList = cat === 'ALL' ? RECIPES_DATA : RECIPES_DATA.filter((r) => r.category === cat);
                            if (nextList[0]) setSelectedRecipeId(nextList[0].id);
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      className={`v10-filter-pill ${onlyCraftable ? 'active' : ''}`}
                      onClick={() => setOnlyCraftable((v) => !v)}
                    >
                      仅看可开炉 ({craftableCount})
                    </button>
                  </div>

                  <div className="v10-forge-bench">
                    <div className="v10-forge-list" role="listbox" aria-label="铁匠铺蓝图清单">
                      {filteredRecipes.length === 0 ? (
                        <div className="bag-empty-hint" style={{ padding: '28px 14px' }}>
                          当前筛选下暂无可直接开炉的蓝图，可取消「仅看可开炉」查看原料产地。
                        </div>
                      ) : (
                        filteredRecipes.map((rec) => {
                          const check = canCraftRecipe(gameState, rec.id);
                          const eqOut = rec.output.kind === 'EQUIPMENT' ? rec.output : null;
                          const outIcon = getItemIconUrl(getRecipeIconId(rec));
                          const isSelected = activeRecipe?.id === rec.id;
                          const subText = eqOut
                            ? formatEqStats(eqOut)
                            : rec.category === 'SMELTING'
                              ? `高炉熔炼 · 产出 ×${rec.output.qty}`
                              : `战地补给 · 产出 ×${rec.output.qty}`;
                          return (
                            <button
                              key={rec.id}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              className={`v10-forge-row ${isSelected ? 'active' : ''}`}
                              onClick={() => setSelectedRecipeId(rec.id)}
                            >
                              <span className={`v10-forge-thumb ${eqOut ? 'rare' : ''}`}>
                                {outIcon && <img src={outIcon} alt={rec.name} />}
                              </span>
                              <span className="v10-forge-row-meta">
                                <strong>{rec.name}</strong>
                                <small>{subText}</small>
                              </span>
                              <span className={`v10-forge-state v10-num ${check.ok ? 'ready' : 'wait'}`}>
                                {check.ok ? '可开炉' : `${rec.craftFee} 铜`}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>

                    {activeRecipe && activeCheck && (
                      <div className="v10-forge-inspector">
                        <div className="v10-inspector-head">
                          <div className="v10-inspector-art">
                            {getItemIconUrl(getRecipeIconId(activeRecipe)) && (
                              <img src={getItemIconUrl(getRecipeIconId(activeRecipe))} alt={activeRecipe.name} />
                            )}
                          </div>
                          <div className="v10-inspector-title">
                            <span className="kicker-tag">
                              {activeRecipe.category === 'SMELTING'
                                ? '高炉精炼'
                                : activeRecipe.category === 'EQUIPMENT'
                                  ? '精钢兵装'
                                  : '战地调配'}
                              {' · '}产出 ×{activeRecipe.output.qty}
                            </span>
                            <h3>{activeRecipe.name}</h3>
                            <div className="v10-inspector-stats">
                              {activeEq ? (
                                formatEqStats(activeEq)
                                  .split(' · ')
                                  .filter(Boolean)
                                  .map((st) => (
                                    <span key={st} className="status-tag moss">{st}</span>
                                  ))
                              ) : (
                                <span className="status-tag gold">工费 {activeRecipe.craftFee} 铜</span>
                              )}
                              {activeEq?.affix && (
                                <span className="status-tag ether">{activeEq.affix.description}</span>
                              )}
                            </div>
                          </div>
                        </div>

                        <p className="v10-inspector-lore">{activeDesc}</p>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          <div className="kicker-tag">所需原料与匠师工费</div>
                          <div className="v10-ing-list">
                            {activeRecipe.ingredients.map((ing) => {
                              const mat = getMaterialById(ing.materialId);
                              const rev = getMaterialReverseInfo(ing.materialId);
                              const owned = player.inventory.materials[ing.materialId] ?? 0;
                              const met = owned >= ing.qty;
                              const ingIc = getItemIconUrl(ing.materialId);
                              const originHints = rev
                                ? [
                                    ...rev.sources.gatherNodes.map((g) => `${g.nodeName}采集`),
                                    ...rev.sources.monsters.slice(0, 2).map((m) => `${m.monsterName}掉落`),
                                    ...rev.sources.recipes.map((r) => `铁匠铺${r.recipeName}`),
                                    ...(rev.sources.shop.available ? ['商行购买'] : []),
                                  ].slice(0, 2)
                                : [];

                              return (
                                <div key={ing.materialId} className={`v10-ing-row ${met ? 'met' : ''}`}>
                                  <span className="v10-ing-left">
                                    {ingIc && <img src={ingIc} alt={mat.name} />}
                                    <span className="v10-ing-name-wrap">
                                      <strong>{mat.name}</strong>
                                      <span className="v10-ing-source">
                                        来源：{originHints.join(' / ') || '北境探索'}
                                      </span>
                                    </span>
                                  </span>
                                  <span className="v10-ing-qty v10-num">
                                    {owned} / {ing.qty} {met ? '✓' : ''}
                                  </span>
                                </div>
                              );
                            })}

                            <div className={`v10-ing-row ${!copperShort ? 'met' : ''}`}>
                              <span className="v10-ing-left">
                                <span className="v9-coin-dot" />
                                <span className="v10-ing-name-wrap">
                                  <strong>霍尔格铁砧工费</strong>
                                  <span className="v10-ing-source">当前持有 {player.copper} 铜币</span>
                                </span>
                              </span>
                              <span className="v10-ing-qty v10-num">
                                {activeRecipe.craftFee} 铜 {!copperShort ? '✓' : ''}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="v9-inspector-footer">
                          <button
                            type="button"
                            className={activeCheck.ok ? 'btn-wine' : 'btn-ink-line'}
                            style={{ width: '100%', padding: '11px 16px' }}
                            disabled={!activeCheck.ok}
                            onClick={() => {
                              craft(activeRecipe.id);
                              if (activeRecipe.category === 'SMELTING') {
                                triggerNpcSpeech({
                                  voiceKey: 'blacksmith_smelt',
                                  text: `「高炉火候拿捏得刚刚好，「${activeRecipe.name}」出炉了，拿稳点，可别烫着手！」`,
                                });
                              } else {
                                triggerNpcSpeech({
                                  voiceKey: 'blacksmith_craft',
                                  text: `「听这清脆的钢鸣！「${activeRecipe.name}」成色绝佳，快收进包里装上，包你劈开铁甲岩熊的硬壳！」`,
                                });
                              }
                            }}
                          >
                            {activeCheck.ok
                              ? `开炉锻造 · ${activeRecipe.name}`
                              : copperShort && missingIngCount > 0
                                ? `尚缺 ${missingIngCount} 项原料与 ${activeRecipe.craftFee - player.copper} 铜工费`
                                : missingIngCount > 0
                                  ? `尚缺 ${missingIngCount} 项原料（可按上方产地采集或购入）`
                                  : `工费不足（还差 ${activeRecipe.craftFee - player.copper} 铜）`}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              );
            })()}

            {overlay === 'market' && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div className="editorial-tabs" style={{ borderBottom: 'none', paddingBottom: 0 }}>
                    <button
                      type="button"
                      className={`editorial-tab ${marketSub === 'buy' ? 'active' : ''}`}
                      onClick={() => setMarketSub('buy')}
                    >
                      买入物资与补给
                    </button>
                    <button
                      type="button"
                      className={`editorial-tab ${marketSub === 'sell' ? 'active' : ''}`}
                      onClick={() => setMarketSub('sell')}
                    >
                      出售行囊存货 ({sellableMats.length + sellableCons.length + sellableEquips.length})
                    </button>
                    <button
                      type="button"
                      className={`editorial-tab ${marketSub === 'board' ? 'active' : ''}`}
                      onClick={() => {
                        setMarketSub('board');
                        triggerNpcSpeech({
                          voiceKey: 'market_board',
                          text: '「生态潮汐牵动着每一份物价。丰饶期低价囤些精料，等商路紧俏时再出手，才是行商的门道。」',
                        });
                      }}
                    >
                      今日行市全货架
                    </button>
                  </div>
                  <span className="status-tag gold v10-num">
                    收购税率 {Math.round(MARKET_RULES_DATA.shopSellRatio * 100)}%
                  </span>
                </div>

                {marketSub === 'buy' && (
                  <div className="v10-trade-grid">
                    {consQuotes.map((q) => {
                      const cons = getConsumableById(q.consumableId);
                      const owned = player.inventory.consumables[cons.id] ?? 0;
                      const ic = getItemIconUrl(cons.id);
                      return (
                        <div key={cons.id} className="v10-trade-card">
                          <div className="v10-trade-card-top">
                            <div className="stall-icon-frame item-rarity-uncommon">
                              {ic && <img src={ic} alt={cons.name} />}
                              {owned > 0 && <span className="stall-owned-badge">持 {owned}</span>}
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div className="ledger-row-head">
                                <strong style={{ color: 'var(--ink-light)', fontSize: '0.94rem' }}>{cons.name}</strong>
                                <span className="status-tag gold v10-num">{q.buyPrice} 铜</span>
                              </div>
                              <p className="ledger-row-desc" style={{ marginTop: 4 }}>{cons.description}</p>
                            </div>
                          </div>
                          <div className="v10-trade-card-actions">
                            <span style={{ fontSize: '0.73rem', color: 'var(--emerald)', fontWeight: 600 }}>战地常备补给</span>
                            <button
                              type="button"
                              className="btn-wine"
                              style={{ padding: '5px 14px', fontSize: '0.78rem' }}
                              disabled={player.copper < q.buyPrice}
                              onClick={() => {
                                buyConsumable(cons.id, 1);
                                triggerNpcSpeech({
                                  voiceKey: 'market_buy',
                                  text: `「好眼光呢。「${cons.name}」已经为您妥帖包好，祝您此行满载而归。」`,
                                });
                              }}
                            >
                              买入 ×1
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {matQuotes
                      .filter((q) => q.shopBuyable)
                      .map((q) => {
                        const owned = player.inventory.materials[q.materialId] ?? 0;
                        const deltaPct = q.changeFromBasePct;
                        const ic = getItemIconUrl(q.materialId);
                        return (
                          <div key={q.materialId} className="v10-trade-card">
                            <div className="v10-trade-card-top">
                              <div className="stall-icon-frame item-rarity-common">
                                {ic && <img src={ic} alt={q.name} />}
                                {owned > 0 && <span className="stall-owned-badge">持 {owned}</span>}
                              </div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div className="ledger-row-head">
                                  <strong style={{ color: 'var(--ink-light)', fontSize: '0.94rem' }}>{q.name}</strong>
                                  <span className={`status-tag v10-num ${deltaPct > 0 ? 'wine' : deltaPct < 0 ? 'moss' : 'gold'}`}>
                                    {q.buyPrice} 铜 {deltaPct !== 0 ? `(${deltaPct > 0 ? '+' : ''}${deltaPct}%)` : ''}
                                  </span>
                                </div>
                                <p className="ledger-row-desc" style={{ marginTop: 4 }}>
                                  基准 {q.basePrice} 铜 · {q.originRegionName} · {q.stockStatusLabel}
                                </p>
                              </div>
                            </div>
                            <div className="v10-trade-card-actions">
                              <span style={{ fontSize: '0.73rem', color: q.stockHaltedByBlockade ? '#f295a2' : 'var(--ink-dim)' }}>
                                {q.stockHaltedByBlockade ? '商路封锁断货' : '现价购入'}
                              </span>
                              <div style={{ display: 'flex', gap: 6 }}>
                                <button
                                  type="button"
                                  className="btn-ink-line gold sm"
                                  disabled={player.copper < q.buyPrice || q.stockHaltedByBlockade}
                                  onClick={() => {
                                    buyMaterial(q.materialId, 1);
                                    triggerNpcSpeech({
                                      voiceKey: 'market_buy',
                                      text: `「好眼光呢。「${q.name}」已经为您妥帖包好，祝您此行满载而归。」`,
                                    });
                                  }}
                                >
                                  买 ×1
                                </button>
                                <button
                                  type="button"
                                  className="btn-ink-line sm"
                                  disabled={player.copper < q.buyPrice * 3 || q.stockHaltedByBlockade}
                                  onClick={() => {
                                    buyMaterial(q.materialId, 3);
                                    triggerNpcSpeech({
                                      voiceKey: 'market_buy',
                                      text: `「三份「${q.name}」已经为您备妥，祝您此行满载而归。」`,
                                    });
                                  }}
                                >
                                  买 ×3
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}

                {marketSub === 'sell' && (
                  <div className="v10-trade-grid">
                    {sellableMats.map(([matId, qty]) => {
                      const quote = matQuotes.find((q) => q.materialId === matId);
                      const mat = getMaterialById(matId);
                      const sellPrice = quote?.sellPrice ?? Math.floor(mat.basePrice * 0.5);
                      const ic = getItemIconUrl(matId);
                      return (
                        <div key={matId} className="v10-trade-card">
                          <div className="v10-trade-card-top">
                            <div className="stall-icon-frame item-rarity-common">
                              {ic && <img src={ic} alt={mat.name} />}
                              <span className="stall-owned-badge">×{qty}</span>
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <strong style={{ color: 'var(--ink-light)', display: 'block', fontSize: '0.94rem' }}>{mat.name}</strong>
                              <span className="status-tag gold v10-num" style={{ marginTop: 4 }}>收购 {sellPrice} 铜/个</span>
                            </div>
                          </div>
                          <div className="v10-trade-card-actions">
                            <span style={{ fontSize: '0.73rem', color: 'var(--ink-dim)' }}>共值 {sellPrice * qty} 铜</span>
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button
                                type="button"
                                className="btn-ink-line gold sm"
                                onClick={() => {
                                  sellMaterial(matId, 1);
                                  triggerNpcSpeech({
                                    voiceKey: 'market_sell',
                                    text: `「成色很不错嘛。收购「${mat.name}」的铜币已经全数点清，下次有稀有素材记得优先拿来给我哦。」`,
                                  });
                                }}
                              >
                                卖 ×1
                              </button>
                              {qty > 1 && (
                                <button
                                  type="button"
                                  className="btn-wine"
                                  style={{ padding: '5px 11px', fontSize: '0.75rem' }}
                                  onClick={() => {
                                    sellMaterial(matId, qty);
                                    triggerNpcSpeech({
                                      voiceKey: 'market_sell',
                                      text: `「全数收下了！${sellPrice * qty} 铜已经按今日行市点清，欢迎常来哦。」`,
                                    });
                                  }}
                                >
                                  全售 (+{sellPrice * qty}铜)
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    {sellableCons.map(([cid, qty]) => {
                      const quote = consQuotes.find((q) => q.consumableId === cid);
                      const cons = CONSUMABLES_DATA.find((c) => c.id === cid);
                      if (!cons) return null;
                      const sellPrice = quote?.sellPrice ?? Math.floor(cons.basePrice * 0.5);
                      const ic = getItemIconUrl(cid);
                      return (
                        <div key={cid} className="v10-trade-card">
                          <div className="v10-trade-card-top">
                            <div className="stall-icon-frame item-rarity-uncommon">
                              {ic && <img src={ic} alt={cons.name} />}
                              <span className="stall-owned-badge">×{qty}</span>
                            </div>
                            <div style={{ flex: 1 }}>
                              <strong style={{ color: 'var(--ink-light)', display: 'block', fontSize: '0.94rem' }}>{cons.name}</strong>
                              <span className="status-tag gold v10-num" style={{ marginTop: 4 }}>收购 {sellPrice} 铜/个</span>
                            </div>
                          </div>
                          <div className="v10-trade-card-actions">
                            <span style={{ fontSize: '0.73rem', color: 'var(--ink-dim)' }}>补给物资</span>
                            <button
                              type="button"
                              className="btn-ink-line sm"
                              onClick={() => {
                                sellConsumable(cid, 1);
                                triggerNpcSpeech({
                                  voiceKey: 'market_sell',
                                  text: '「成色很不错嘛。铜币已经按今日行市全数点清，欢迎常来哦。」',
                                });
                              }}
                            >
                              卖 ×1
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {sellableEquips.map(([eqId, qty]) => {
                      const eq = getEquipmentById(eqId);
                      const price = getEquipmentSellPrice(eqId);
                      const ic = getItemIconUrl(eqId);
                      return (
                        <div key={eqId} className="v10-trade-card">
                          <div className="v10-trade-card-top">
                            <div className="stall-icon-frame item-rarity-rare">
                              {ic && <img src={ic} alt={eq.name} />}
                              <span className="stall-owned-badge">×{qty}</span>
                            </div>
                            <div style={{ flex: 1 }}>
                              <strong style={{ color: 'var(--ink-light)', display: 'block', fontSize: '0.94rem' }}>{eq.name}</strong>
                              <span className="status-tag gold v10-num" style={{ marginTop: 4 }}>收购 {price} 铜</span>
                            </div>
                          </div>
                          <div className="v10-trade-card-actions">
                            <span style={{ fontSize: '0.73rem', color: 'var(--ink-dim)' }}>{formatEqStats(eq)}</span>
                            <button
                              type="button"
                              className="btn-ink-line sm"
                              onClick={() => {
                                sellEquipment(eqId, 1);
                                triggerNpcSpeech({
                                  voiceKey: 'market_sell',
                                  text: `「这件「${eq.name}」品相极佳，${price} 铜已经全数点清啦。」`,
                                });
                              }}
                            >
                              卖 ×1
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {sellableMats.length === 0 && sellableCons.length === 0 && sellableEquips.length === 0 && (
                      <div className="bag-empty-hint" style={{ gridColumn: '1 / -1' }}>
                        行囊中暂无可出售物资，前往青苔林道或赤铁矿谷采集与讨伐后再来变现吧。
                      </div>
                    )}
                  </div>
                )}

                {marketSub === 'board' && (
                  <MarketBoard day={world.day} quotes={matQuotes} ownedMaterials={player.inventory.materials} />
                )}
              </>
            )}

            {overlay === 'tavern' && (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <div className="v4-module-card tone-emerald">
                    <strong style={{ color: 'var(--ink-light)', fontSize: '1rem' }}>炉火整休</strong>
                    <p className="ledger-row-desc">在暖炉与麦酒旁充分休整，恢复全部生命与星素，准备次日探索。</p>
                    <button
                      type="button"
                      className="btn-wine"
                      onClick={() => {
                        restAtTavern();
                        triggerNpcSpeech({
                          voiceKey: 'tavern_rest',
                          text: '「客房已经铺好暖烘烘的毛毯啦，安心睡个好觉吧，明早我会把热早餐准备好的。」',
                        });
                      }}
                    >
                      炉火整休 · 恢复全状态
                    </button>
                  </div>
                  <div className="v4-module-card tone-ether">
                    <strong style={{ color: 'var(--ink-light)', fontSize: '1rem' }}>打探边疆传闻</strong>
                    <p className="ledger-row-desc">听取行商与老兵关于青苔林道、赤铁矿谷与岩熊领主的最新风声。</p>
                    <button
                      type="button"
                      className="btn-ink-line gold"
                      onClick={() => {
                        listenGossip();
                        const latest = useGameStore.getState().gameState?.narrative.latestTavernGossip;
                        triggerNpcSpeech({
                          voiceKey: 'tavern_gossip',
                          text: latest
                            ? `「${latest}」`
                            : '「嘻嘻，凑近一点！刚才那桌跑商的佣兵喝多了，可是把矿谷和林道里的新鲜事全抖出来了。」',
                        });
                      }}
                    >
                      请酒打探传闻
                    </button>
                  </div>
                </div>
                {(aiNarrative.tavernGossip || gameState.narrative.latestTavernGossip) && (
                  <div className="v4-module-card tone-gold" aria-live="polite">
                    <div className="ledger-row-head">
                      <span className="kicker-tag">最新酒馆风声</span>
                      {aiNarrative.tavernGossip && (
                        <span
                          className={`status-tag ${
                            aiNarrative.tavernGossip.source === 'DEEPSEEK' ? 'ether' : 'gold'
                          }`}
                        >
                          {aiNarrative.tavernGossip.source === 'PENDING'
                            ? '✦ 星环传讯演绎中…'
                            : aiNarrative.tavernGossip.source === 'DEEPSEEK'
                              ? '✦ DeepSeek 现场演绎'
                              : '本地编年史模板'}
                        </span>
                      )}
                    </div>
                    <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--ink-light)', lineHeight: 1.68 }}>
                      {aiNarrative.tavernGossip?.narrative ?? gameState.narrative.latestTavernGossip}
                    </p>
                  </div>
                )}
                <div className="v4-module-card tone-gold" style={{ marginTop: 12 }}>
                  <div className="ledger-row-head" style={{ marginBottom: 8 }}>
                    <strong style={{ color: 'var(--ink-light)', fontSize: '0.96rem' }}>
                      酒馆佣兵招募 · 三日同行契约
                    </strong>
                    {gameState.activeCompanion ? (
                      <span className="status-tag moss">
                        当前同行：{COMPANIONS_DATA.find((c) => c.id === gameState.activeCompanion?.companionId)?.name}（余 {gameState.activeCompanion.remainingDays} 日）
                      </span>
                    ) : (
                      <span className="status-tag">未招募同行伙伴</span>
                    )}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
                    {COMPANIONS_DATA.map((comp) => {
                      const isActive = gameState.activeCompanion?.companionId === comp.id;
                      const canAfford = player.copper >= comp.hireCost;
                      return (
                        <div key={comp.id} className="v4-module-card tone-ether">
                          <div className="ledger-row-head">
                            <strong style={{ color: 'var(--ink-light)' }}>{comp.name}</strong>
                            <span className="status-tag gold v10-num">
                              {comp.hireCost} 铜 / {comp.durationDays}日
                            </span>
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--emerald)', marginBottom: 4 }}>
                            {comp.role}
                          </div>
                          <p className="ledger-row-desc" style={{ marginBottom: 8 }}>{comp.description}</p>
                          <button
                            type="button"
                            className="btn-ink-line sm"
                            disabled={isActive || !canAfford}
                            onClick={() => {
                              hireCompanion(comp.id);
                              triggerNpcSpeech({
                                voiceKey: 'tavern_greet_1',
                                text: `「${comp.name} 可是一位信得过的好手，接下来的荒野旅途就请多互相照应啦！」`,
                              });
                            }}
                          >
                            {isActive
                              ? `随行中（余 ${gameState.activeCompanion?.remainingDays} 日）`
                              : canAfford
                                ? `雇佣同行（-${comp.hireCost} 铜）`
                                : `铜币不足（需 ${comp.hireCost} 铜）`}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <EcologyBriefingCard
                  day={world.day}
                  items={gameState.dailyBriefings}
                  aiDispatch={aiNarrative.ecologyEvent}
                />
              </>
            )}
          </section>
        </div>
      </div>,
      document.body,
    );
  };

  return (
    <>
      <div className="v8-pennant-stack">
        {(['guild', 'blacksmith', 'market', 'tavern'] as const).map((fid) => {
          const info = FACILITY_INFO[fid];
          const badge = getBadge(fid);
          return (
            <button
              key={fid}
              type="button"
              className="v8-heraldic-pennant"
              onClick={() => openFacility(fid)}
            >
              <span className="v8-pennant-crest">
                <MedievalGlyph kind={fid} size={18} />
              </span>
              <span className="v8-pennant-body">
                <span className="v8-pennant-head">
                  <strong>{info.name}</strong>
                  {badge && <em className={`v8-wax-chip ${badge.tone}`}>{badge.text}</em>}
                </span>
                <small>{info.subtitle}</small>
              </span>
            </button>
          );
        })}

        <button
          type="button"
          className="v8-heraldic-pennant expedition"
          onClick={() => onOpenMap?.()}
        >
          <span className="v8-pennant-crest">
            <MedievalGlyph kind="map" size={20} />
          </span>
          <span className="v8-pennant-body">
            <span className="v8-pennant-head">
              <strong>启程出城 · 展开舆图</strong>
            </span>
            <small>{adjacent.length} 条北境古道待行军</small>
          </span>
        </button>
      </div>

      {renderFacilityStage()}
    </>
  );
}
