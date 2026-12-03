import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  buildQuestViews,
  canCraftRecipe,
  COMPANIONS_DATA,
  computeEquipmentInstanceStats,
  CONSUMABLES_DATA,
  formatInstanceDisplayName,
  getAdjacentConnections,
  getBlacksmithCraftBonusChance,
  getClassById,
  getConsumableById,
  getConsumableMarketQuotes,
  getEquipmentById,
  getEquipmentSellPrice,
  getEquippedInstanceForSlot,
  getGoldenScalesTradePerks,
  getMaterialById,
  getMaterialMarketQuotes,
  getMaterialReverseInfo,
  getMysteryBoxPriceForTier,
  getPlayerConsumableTradePrices,
  getPlayerFeaturedEquipmentPrice,
  getPlayerMaterialTradePrices,
  getRarityConfig,
  getRarityRank,
  getTavernRestCost,
  isEquipmentAllowedForClass,
  MARKET_RULES_DATA,
  NODES_DATA,
  RARITY_RULES_DATA,
  RECIPES_DATA,
  resolveUnlockedEquipmentTier,
  scoreEquipmentInstance,
  type EquipmentData,
  type EquipmentInstance,
  type FacilityId,
  type QuestView,
  type RecipeCategory,
} from '../../engine/index.ts';
import { useGameStore } from '../../state/index.ts';
import blacksmithSceneUrl from '../art/scenes/blacksmith.webp';
import guildSceneUrl from '../art/scenes/guild.webp';
import marketSceneUrl from '../art/scenes/market.webp';
import tavernSceneUrl from '../art/scenes/tavern.webp';

// 预载四座城镇设施画布，打开瞬间零解码闪烁与底层透影
if (typeof window !== 'undefined' && typeof Image !== 'undefined') {
  for (const url of [blacksmithSceneUrl, guildSceneUrl, marketSceneUrl, tavernSceneUrl]) {
    const pre = new Image();
    pre.src = url;
  }
}
import {
  playNpcVoice,
  stopNpcVoice,
  type NpcVoiceKey,
} from '../audio/soundEngine.ts';
import EcologyBriefingCard from '../codex/EcologyBriefingCard.tsx';
import MarketBoard from '../codex/MarketBoard.tsx';
import { ART_ASSET_OVERRIDES, getItemIconUrl } from '../components/ArtSlot.tsx';
import { MedievalGlyph } from '../components/ChronicleOrnament.tsx';
import { FramelessActionItem } from '../components/HeraldicRibbon.tsx';
import { CloseIcon } from '../components/Icons.tsx';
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
    npcPlateKey: string;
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
    npcPlateKey: 'npc_erin',
    npcName: '艾琳 · 星徽',
    npcTitle: '首席接待小姐',
    subtitle: '悬赏委任 · 讨伐通缉 · 赏金交付',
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
    npcPlateKey: 'npc_holger',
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
    npcPlateKey: 'npc_liana',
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
    npcPlateKey: 'npc_mira',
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

const STAT_COMPARE_KEYS: readonly {
  key: 'atk' | 'matk' | 'def' | 'spd' | 'maxHp' | 'maxEther' | 'etherRegenPerTurn';
  label: string;
}[] = [
  { key: 'atk', label: 'ATK' },
  { key: 'matk', label: 'MATK' },
  { key: 'def', label: 'DEF' },
  { key: 'spd', label: 'SPD' },
  { key: 'maxHp', label: 'HP' },
  { key: 'maxEther', label: '星素' },
  { key: 'etherRegenPerTurn', label: '回星' },
];

function buildEquipmentCompareRows(
  target: EquipmentData,
  currentInstance: EquipmentInstance | null,
): readonly { label: string; nextVal: number; curVal: number; delta: number }[] {
  const curStats = currentInstance ? computeEquipmentInstanceStats(currentInstance) : null;
  const rows: { label: string; nextVal: number; curVal: number; delta: number }[] = [];
  for (const { key, label } of STAT_COMPARE_KEYS) {
    const nextVal = key === 'maxEther' ? 0 : (target.stats[key] ?? 0);
    const curVal = curStats ? curStats[key] : 0;
    if (nextVal !== 0 || curVal !== 0) {
      rows.push({ label, nextVal, curVal, delta: nextVal - curVal });
    }
  }
  return rows;
}

function formatAllowedLineageLabel(allowedClasses: readonly string[]): string {
  if (allowedClasses.length >= 9) return '全职业通用';
  const names = allowedClasses
    .map((id) => {
      try {
        return getClassById(id).name;
      } catch {
        return id;
      }
    });
  return names.slice(0, 3).join(' / ');
}

function getRecipeIconId(rec: (typeof RECIPES_DATA)[number]): string {
  if (rec.output.kind === 'EQUIPMENT') return rec.output.itemId;
  if (rec.output.kind === 'CONSUMABLE') return rec.output.consumableId;
  return rec.output.materialId;
}

function getQuestRecommendedLevel(q: QuestView): number {
  if (q.questId === 'quest_moss_jackal_cull') return 1;
  if (q.questId === 'quest_clear_moss_road') return 2;
  if (q.questId === 'quest_thorn_stag_hunt') return 3;
  if (q.regionId === 'region_red_iron_gorge') {
    return q.category === 'LORD_BOUNTY' ? 5 : 4;
  }
  if (q.regionId === 'region_froststar_rift') {
    return q.category === 'LORD_BOUNTY' || q.category === 'ELITE_HUNT' ? 6 : 5;
  }
  return 1;
}

function getMaterialProducerNodeId(materialId: string): string | null {
  const rev = getMaterialReverseInfo(materialId);
  if (rev?.sources.gatherNodes[0]?.nodeId) {
    return rev.sources.gatherNodes[0].nodeId;
  }
  const monId = rev?.sources.monsters[0]?.monsterId;
  if (monId) {
    const node = NODES_DATA.find((n) =>
      n.encounterPool.some((ep) => ep.monsterId === monId),
    );
    if (node) return node.id;
  }
  return null;
}

export interface TownExternalOpenRequest {
  readonly facility: FacilityId;
  readonly recipeId?: string;
  readonly nonce: number;
}

export interface TownModuleProps {
  readonly onOverlayStateChange?: (open: boolean) => void;
  readonly onOpenMap?: (focusNodeId?: string) => void;
  readonly externalOpenRequest?: TownExternalOpenRequest | null;
}

export default function TownModule({
  onOverlayStateChange,
  onOpenMap,
  externalOpenRequest,
}: TownModuleProps) {
  const gameState = useGameStore((s) => s.gameState);
  const aiNarrative = useGameStore((s) => s.aiNarrative);
  const setActiveFacility = useGameStore((s) => s.setActiveFacility);
  const acceptQuest = useGameStore((s) => s.acceptQuest);
  const completeQuest = useGameStore((s) => s.completeQuest);
  const craft = useGameStore((s) => s.craft);
  const equip = useGameStore((s) => s.equip);
  const toggleEquipmentLock = useGameStore((s) => s.toggleEquipmentLock);
  const salvageEquipment = useGameStore((s) => s.salvageEquipment);
  const batchSalvageEquipment = useGameStore((s) => s.batchSalvageEquipment);
  const buyMaterial = useGameStore((s) => s.buyMaterial);
  const buyConsumable = useGameStore((s) => s.buyConsumable);
  const buyFeaturedEquipment = useGameStore((s) => s.buyFeaturedEquipment);
  const buyMysteryBox = useGameStore((s) => s.buyMysteryBox);
  const sellMaterial = useGameStore((s) => s.sellMaterial);
  const sellConsumable = useGameStore((s) => s.sellConsumable);
  const sellEquipment = useGameStore((s) => s.sellEquipment);
  const listenGossip = useGameStore((s) => s.listenGossip);
  const restAtTavern = useGameStore((s) => s.restAtTavern);
  const hireCompanion = useGameStore((s) => s.hireCompanion);

  const voiceEnabled = useUiSettingsStore((s) => s.voiceEnabled);
  const setVoiceEnabled = useUiSettingsStore((s) => s.setVoiceEnabled);
  const pinnedRecipeId = useUiSettingsStore((s) => s.pinnedRecipeId);
  const setPinnedRecipeId = useUiSettingsStore((s) => s.setPinnedRecipeId);

  const [overlay, setOverlay] = useState<TownOverlay>(null);
  const [guildFilter, setGuildFilter] = useState<'active' | 'available' | 'completed'>('available');
  const [blacksmithMode, setBlacksmithMode] = useState<'forge' | 'salvage'>('forge');
  const [craftFilter, setCraftFilter] = useState<'ALL' | RecipeCategory>('ALL');
  const [onlyMyClass, setOnlyMyClass] = useState(true);
  const [onlyCraftable, setOnlyCraftable] = useState(false);
  const [selectedRecipeId, setSelectedRecipeId] = useState<string>('');
  const [marketSub, setMarketSub] = useState<'featured' | 'buy' | 'sell' | 'board'>('buy');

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

  useEffect(() => {
    if (!externalOpenRequest || !externalOpenRequest.nonce) return;
    const { facility, recipeId } = externalOpenRequest;
    setActiveFacility(facility);
    if (facility === 'blacksmith' && recipeId) {
      setBlacksmithMode('forge');
      setCraftFilter('ALL');
      setOnlyMyClass(false);
      setOnlyCraftable(false);
      setSelectedRecipeId(recipeId);
    }
    setOverlay(facility);
  }, [externalOpenRequest?.nonce]);

  if (!gameState) return null;

  const { player, world } = gameState;
  const adjacent = getAdjacentConnections(world.currentNodeId);
  const quests = buildQuestViews(gameState);
  const readyQuestsCount = quests.filter((q) => q.status === 'READY').length;
  const availableQuestsCount = quests.filter((q) => q.status === 'AVAILABLE').length;
  const craftableCount = RECIPES_DATA.filter((r) => {
    if (r.output.kind === 'EQUIPMENT' && !isEquipmentAllowedForClass(r.output, player.classId)) {
      return false;
    }
    return canCraftRecipe(gameState, r.id).ok;
  }).length;

  const matQuotes = getMaterialMarketQuotes(gameState);
  const consQuotes = getConsumableMarketQuotes(gameState);
  const hottestQuote = [...matQuotes].sort(
    (a, b) => Math.abs(b.multiplier - 1) - Math.abs(a.multiplier - 1),
  )[0];
  const hotDeltaPct = hottestQuote ? Math.round((hottestQuote.multiplier - 1) * 100) : 0;

  const openFacility = (id: FacilityId) => {
    setActiveFacility(id);
    if (id === 'guild') {
      setGuildFilter(readyQuestsCount > 0 ? 'active' : 'available');
    }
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

  const getBadge = (id: FacilityId): { text: string; tone: 'crimson' | 'gold' | 'forest' } | null => {
    if (id === 'guild') {
      if (readyQuestsCount > 0) return { text: `可交付 ${readyQuestsCount}`, tone: 'forest' };
      if (availableQuestsCount > 0) return { text: `${availableQuestsCount} 项悬赏`, tone: 'crimson' };
      return null;
    }
    if (id === 'blacksmith') {
      return craftableCount > 0 ? { text: `可锻造 ${craftableCount}`, tone: 'gold' } : null;
    }
    if (id === 'market') {
      if (hottestQuote && Math.abs(hotDeltaPct) >= 15) {
        return {
          text: `${hottestQuote.name} ${hotDeltaPct > 0 ? '+' : ''}${hotDeltaPct}%`,
          tone: hotDeltaPct > 0 ? 'crimson' : 'forest',
        };
      }
      return null;
    }
    return null;
  };

  const renderFacilityStage = () => {
    if (!overlay) return null;

    const meta = FACILITY_INFO[overlay];
    const currentLine = npcLine ?? meta.greets[0];
    const shownText = currentLine.text.slice(0, Math.max(typedLen, 1));
    const filteredRecipes = RECIPES_DATA.filter((r) => {
      if (craftFilter !== 'ALL' && r.category !== craftFilter) return false;
      if (
        onlyMyClass &&
        r.output.kind === 'EQUIPMENT' &&
        !isEquipmentAllowedForClass(r.output, player.classId)
      ) {
        return false;
      }
      if (onlyCraftable && !canCraftRecipe(gameState, r.id).ok) return false;
      return true;
    });
    const sellableMats = Object.entries(player.inventory.materials).filter(([, qty]) => qty > 0);
    const sellableCons = Object.entries(player.inventory.consumables).filter(([, qty]) => qty > 0);
    const bagEquipmentInstances: readonly EquipmentInstance[] = (player.bagEquipmentInstanceIds ?? [])
      .map((instId) => player.equipmentInstances?.[instId])
      .filter((inst): inst is EquipmentInstance => Boolean(inst))
      .sort((a, b) => scoreEquipmentInstance(b) - scoreEquipmentInstance(a));
    const dailyOffers = gameState.market.dailyEquipmentOffers ?? [];
    const availableOffersCount = dailyOffers.filter((o) => !o.sold).length;
    const mysteryBoxRemaining =
      gameState.market.mysteryBoxRemaining ?? RARITY_RULES_DATA.shopMysteryBoxDailyLimit;
    const unlockedShopTier = resolveUnlockedEquipmentTier(gameState);
    const mysteryBoxPrice = getMysteryBoxPriceForTier(unlockedShopTier);
    const tradePerks = getGoldenScalesTradePerks(gameState);
    const tavernRestCost = getTavernRestCost(gameState);
    const craftBonusChance = getBlacksmithCraftBonusChance(gameState);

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
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <MedievalGlyph kind={voiceEnabled ? 'volume' : 'mute'} size={14} />
                {voiceEnabled ? '语音开' : '已静音'}
              </span>
            </button>

            <button type="button" className="btn-ink-line" onClick={closeFacility}>
              <CloseIcon size={14} /> 返回灰棘堡广场
            </button>
          </div>
        </header>

        <div className="v11-facility-grid v13-facility-grid">
          <section className="v11-npc-column v13-npc-column" aria-label={`${meta.npcName}对话区`}>
            {/* JRPG 立绘本位舞台：纯净无人手绘室内前景之上伫立高清透明底日系半身立绘 */}
            <div className="v24-facility-npc-stage">
              {ART_ASSET_OVERRIDES[meta.npcPlateKey] && (
                <img
                  key={`npc-${meta.npcPlateKey}`}
                  src={ART_ASSET_OVERRIDES[meta.npcPlateKey]}
                  alt={`${meta.npcName}（${meta.npcTitle}）`}
                  className={`v24-facility-npc-tachie ${speaking ? 'speaking' : ''}`}
                />
              )}
              <div className="v24-facility-npc-aura" aria-hidden="true" />
              <button
                type="button"
                className="v13-npc-hotspot v24-npc-hotspot"
                onClick={() => triggerNextChat(overlay)}
                title={`点击与${meta.npcName}闲聊`}
                aria-label={`与${meta.npcName}闲聊`}
              >
                <span className="v13-hotspot-hint">点击与{meta.npcName.split(' ')[0]}闲聊</span>
              </button>
            </div>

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
            {overlay === 'guild' && (() => {
              const unlockedQuests = quests.filter((q) => q.status !== 'LOCKED');
              const availableList = unlockedQuests.filter((q) => q.status === 'AVAILABLE');
              const inProgressList = unlockedQuests.filter((q) => q.status === 'ACTIVE' || q.status === 'READY');
              const doneList = unlockedQuests.filter((q) => q.status === 'COMPLETED' || q.status === 'EXPIRED');
              const shownQuests =
                guildFilter === 'active'
                  ? inProgressList
                  : guildFilter === 'completed'
                    ? doneList
                    : availableList;

              return (
                <>
                  <div className="editorial-tabs">
                    <button
                      type="button"
                      className={`editorial-tab ${guildFilter === 'available' ? 'active' : ''}`}
                      onClick={() => setGuildFilter('available')}
                    >
                      可接悬赏（{availableList.length}）
                    </button>
                    <button
                      type="button"
                      className={`editorial-tab ${guildFilter === 'active' ? 'active' : ''}`}
                      onClick={() => setGuildFilter('active')}
                    >
                      进行与可交付（{inProgressList.length}）
                    </button>
                    <button
                      type="button"
                      className={`editorial-tab ${guildFilter === 'completed' ? 'active' : ''}`}
                      onClick={() => setGuildFilter('completed')}
                    >
                      已办结（{doneList.length}）
                    </button>
                  </div>

                  {aiNarrative.questHandin && (
                    <div className="zen-guild-dispatch" aria-live="polite">
                      <span className="zen-dispatch-speaker">
                        ✦ {aiNarrative.questHandin.speaker}
                      </span>
                      <p>{aiNarrative.questHandin.narrative}</p>
                    </div>
                  )}

                  <div className="zen-bounty-ledger">
                    {shownQuests.length === 0 ? (
                      <div className="zen-bounty-empty">
                        {guildFilter === 'active'
                          ? '当前尚未接取悬赏委托，可切回「悬赏委托」挑选任务。'
                          : '暂无对应委托记录。'}
                      </div>
                    ) : (() => {
                      const renderQuestRow = (q: QuestView, recommendedLv?: number) => {
                        const stMeta = QUEST_STATE_META[q.status] ?? { label: q.status, tone: '' };
                        const progText = q.objectives
                          .map((o) => `${o.label} ${o.current}/${o.required}`)
                          .join(' · ');
                        const isPriority = q.category === 'ROAD_CLEARANCE' || q.category === 'LORD_BOUNTY';
                        const isHighRisk =
                          recommendedLv !== undefined && player.level < recommendedLv;

                        return (
                          <article
                            key={q.questId}
                            className={`zen-bounty-row ${q.status === 'READY' ? 'is-ready' : ''} ${isPriority ? 'is-priority' : ''}`}
                          >
                            <div className="zen-bounty-copy">
                              <div className="zen-bounty-head">
                                <strong>{q.name}</strong>
                                <span className={`zen-bounty-state tone-${stMeta.tone || 'gold'}`}>
                                  {stMeta.label}
                                </span>
                                {isHighRisk && (
                                  <span className="zen-bounty-state tone-wine">
                                    建议 Lv.{recommendedLv}+
                                  </span>
                                )}
                              </div>
                              <p className="zen-bounty-desc">{q.description}</p>
                              <div className="zen-bounty-meta">
                                <span>{progText}</span>
                                <em>赏金 {q.rewards.copper} 铜 · 经验 {q.rewards.exp}</em>
                              </div>
                            </div>

                            <div className="zen-bounty-action">
                              {q.canAccept && (
                                <button
                                  type="button"
                                  className="zen-inline-cta"
                                  onClick={() => {
                                    acceptQuest(q.questId);
                                    triggerNpcSpeech({
                                      voiceKey: 'guild_accept',
                                      text: `「好的，已经为您盖上「${q.name}」的星环火漆啦！野外魔物不好对付，请一定要平安凯旋哦。」`,
                                    });
                                  }}
                                >
                                  <span>接取委任</span>
                                  <i aria-hidden="true">→</i>
                                </button>
                              )}
                              {q.canComplete && (
                                <button
                                  type="button"
                                  className="zen-inline-cta ready"
                                  onClick={() => {
                                    completeQuest(q.questId);
                                    triggerNpcSpeech({
                                      voiceKey: 'guild_complete',
                                      text: `「哇，您真的办到了！「${q.name}」的赏金和公会声望都已经登记进名册啦，您真是越来越可靠了呢！」`,
                                    });
                                  }}
                                >
                                  <span>交付领赏</span>
                                  <i aria-hidden="true">✦</i>
                                </button>
                              )}
                              {!q.canAccept && !q.canComplete && (
                                <span className="zen-bounty-passive">
                                  {q.status === 'ACTIVE' ? '追踪中' : stMeta.label}
                                </span>
                              )}
                            </div>
                          </article>
                        );
                      };

                      if (guildFilter === 'available') {
                        const recommendedQuests = shownQuests.filter(
                          (q) => player.level >= getQuestRecommendedLevel(q),
                        );
                        const highRiskQuests = shownQuests.filter(
                          (q) => player.level < getQuestRecommendedLevel(q),
                        );
                        return (
                          <>
                            {recommendedQuests.length > 0 && (
                              <>
                                <div className="v23-guild-group-head">
                                  <span>✦ 当前战力推荐委任</span>
                                  <span>Lv.{player.level} 适宜承接</span>
                                </div>
                                {recommendedQuests.map((q) =>
                                  renderQuestRow(q, getQuestRecommendedLevel(q)),
                                )}
                              </>
                            )}
                            {highRiskQuests.length > 0 && (
                              <>
                                <div className="v23-guild-group-head highrisk">
                                  <span>高危远征委任（建议晋升或强装后承接）</span>
                                  <span>越级挑战</span>
                                </div>
                                {highRiskQuests.map((q) =>
                                  renderQuestRow(q, getQuestRecommendedLevel(q)),
                                )}
                              </>
                            )}
                          </>
                        );
                      }

                      return shownQuests.map((q) => renderQuestRow(q));
                    })()}
                  </div>
                </>
              );
            })()}

            {overlay === 'blacksmith' && (() => {
              const activeRecipe =
                filteredRecipes.find((r) => r.id === selectedRecipeId) ?? filteredRecipes[0] ?? null;
              const activeCheck = activeRecipe ? canCraftRecipe(gameState, activeRecipe.id) : null;
              const activeEq = activeRecipe && activeRecipe.output.kind === 'EQUIPMENT' ? activeRecipe.output : null;
              const activeEqAllowed = activeEq
                ? isEquipmentAllowedForClass(activeEq, player.classId)
                : true;
              const currentSlotInst = activeEq ? getEquippedInstanceForSlot(player, activeEq.slot) : null;
              const currentSlotEq = currentSlotInst ? getEquipmentById(currentSlotInst.templateId) : null;
              const isAlreadyEquipped = Boolean(activeEq && currentSlotInst?.templateId === activeEq.itemId);
              const bestBagMatch = activeEq
                ? bagEquipmentInstances.find((inst) => inst.templateId === activeEq.itemId) ?? null
                : null;
              const hasUpgradeInBag = Boolean(
                bestBagMatch &&
                  (!currentSlotInst || scoreEquipmentInstance(bestBagMatch) > scoreEquipmentInstance(currentSlotInst)),
              );
              const ownedInBagQty = activeEq ? (player.inventory.equipment[activeEq.itemId] ?? 0) : 0;
              const compareRows = activeEq
                ? buildEquipmentCompareRows(activeEq, currentSlotInst)
                : [];
              const activeCons =
                activeRecipe && activeRecipe.output.kind === 'CONSUMABLE'
                  ? getConsumableById(activeRecipe.output.consumableId)
                  : null;
              const activeMat =
                activeRecipe && activeRecipe.output.kind === 'MATERIAL'
                  ? getMaterialById(activeRecipe.output.materialId)
                  : null;
              const activeDesc = activeEq
                ? `${activeEq.slot === 'WEAPON' ? '主手兵刃' : activeEq.slot === 'ARMOR' ? '护身甲胄' : '星素饰品'} · 适用：${formatAllowedLineageLabel(activeEq.allowedClasses)}`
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

              const salvageableLowGear = bagEquipmentInstances.filter(
                (inst) => !inst.locked && getRarityRank(inst.rarity) <= getRarityRank('UNCOMMON'),
              );
              const salvageLowDust = salvageableLowGear.reduce(
                (sum, inst) => sum + getRarityConfig(inst.rarity).salvageDust,
                0,
              );

              return (
                <>
                  <div className="v10-forge-toolbar">
                    <div className="editorial-tabs" style={{ borderBottom: 'none', paddingBottom: 0 }}>
                      <button
                        type="button"
                        className={`editorial-tab ${blacksmithMode === 'forge' ? 'active' : ''}`}
                        onClick={() => setBlacksmithMode('forge')}
                      >
                        锻造蓝图 ({RECIPES_DATA.length})
                      </button>
                      <button
                        type="button"
                        className={`editorial-tab ${blacksmithMode === 'salvage' ? 'active' : ''}`}
                        onClick={() => setBlacksmithMode('salvage')}
                      >
                        装备拆解台 ({bagEquipmentInstances.length})
                      </button>
                      {blacksmithMode === 'forge' && (
                        <>
                          <span className="v10-forge-tab-sep" aria-hidden="true" />
                          {(
                            [
                              ['ALL', '全部'],
                              ['SMELTING', '熔炼'],
                              ['EQUIPMENT', '兵甲'],
                              ['CONSUMABLE', '补给'],
                            ] as const
                          ).map(([cat, label]) => (
                            <button
                              key={cat}
                              type="button"
                              className={`v10-filter-pill ${craftFilter === cat ? 'active' : ''}`}
                              onClick={() => {
                                setCraftFilter(cat);
                                setSelectedRecipeId('');
                              }}
                            >
                              {label}
                            </button>
                          ))}
                        </>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span className="status-tag gold v10-num" title="拆解装备获得的锻造星尘" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <MedievalGlyph kind="sparkle" size={13} /> 星尘 {player.forgeDust ?? 0}
                      </span>
                      <span
                        className="status-tag ether v10-num"
                        title="锻炉兄弟会声望可提高打造时暴击升阶至精良/稀有/传奇的概率"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      >
                        <MedievalGlyph kind="hammer" size={13} /> 精工暴击 +{Math.round(craftBonusChance * 100)}%
                      </span>
                      {blacksmithMode === 'forge' && (
                        <>
                          <button
                            type="button"
                            className={`v10-filter-pill ${onlyMyClass ? 'active' : ''}`}
                            onClick={() => {
                              setOnlyMyClass((v) => !v);
                              setSelectedRecipeId('');
                            }}
                          >
                            仅看本职业
                          </button>
                          <button
                            type="button"
                            className={`v10-filter-pill ${onlyCraftable ? 'active' : ''}`}
                            onClick={() => setOnlyCraftable((v) => !v)}
                          >
                            仅看可开炉 ({craftableCount})
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {blacksmithMode === 'salvage' ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <span style={{ fontSize: '0.84rem', color: 'var(--ink-dim)' }}>
                          拆解行囊中闲置的未锁定装备可回收「锻造星尘」（不产铜币）；已锁定装备会被自动跳过保护。
                        </span>
                        <button
                          type="button"
                          className="btn-gold"
                          disabled={salvageableLowGear.length === 0}
                          onClick={() => batchSalvageEquipment('UNCOMMON')}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                        >
                          <MedievalGlyph kind="sparkle" size={14} />
                          <span>一键拆解白/绿装 ({salvageableLowGear.length} 件 → +{salvageLowDust} 星尘)</span>
                        </button>
                      </div>

                      {bagEquipmentInstances.length === 0 ? (
                        <div className="bag-empty-hint" style={{ padding: '28px 14px' }}>
                          行囊中暂无未穿戴的闲置装备。前往野外讨伐魔物、开宝箱或逛商行精选货架获取装备后再来拆解吧。
                        </div>
                      ) : (
                        <div className="v10-trade-grid">
                          {bagEquipmentInstances.map((inst) => {
                            const tpl = getEquipmentById(inst.templateId);
                            const rCfg = getRarityConfig(inst.rarity);
                            const ic = getItemIconUrl(inst.templateId);
                            const s = computeEquipmentInstanceStats(inst);
                            const statSummary = [
                              s.atk ? `物攻+${s.atk}` : '',
                              s.matk ? `魔攻+${s.matk}` : '',
                              s.def ? `防御+${s.def}` : '',
                              s.spd ? `先攻+${s.spd}` : '',
                              s.maxHp ? `生命+${s.maxHp}` : '',
                            ]
                              .filter(Boolean)
                              .join(' · ');
                            return (
                              <div
                                key={inst.instanceId}
                                className="v10-trade-card"
                                style={{ borderColor: `${rCfg.colorHex}66` }}
                              >
                                <div className="v10-trade-card-top">
                                  <div
                                    className="stall-icon-frame"
                                    style={{ borderColor: rCfg.colorHex }}
                                  >
                                    {ic && <img src={ic} alt={tpl.name} />}
                                  </div>
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <strong style={{ color: rCfg.colorHex, display: 'block', fontSize: '0.94rem' }}>
                                      {formatInstanceDisplayName(inst)}
                                    </strong>
                                    <p className="ledger-row-desc" style={{ marginTop: 3 }}>
                                      {statSummary || formatEqStats(tpl)}
                                    </p>
                                    {inst.rolledAffixes.length > 0 && (
                                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                                        {inst.rolledAffixes.map((aff, i) => (
                                          <span
                                            key={`${aff.affixId}-${i}`}
                                            className={`status-tag ${aff.isGreater ? 'gold' : 'ether'}`}
                                          >
                                            {aff.isGreater ? '★' : ''}
                                            {aff.description}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <div className="v10-trade-card-actions">
                                  <button
                                    type="button"
                                    className="btn-ink-line sm"
                                    onClick={() => toggleEquipmentLock(inst.instanceId)}
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                  >
                                    <MedievalGlyph kind={inst.locked ? 'unlock' : 'lock'} size={12} />
                                    <span>{inst.locked ? '解锁' : '锁定'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-wine"
                                    style={{ padding: '5px 12px', fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                    disabled={inst.locked}
                                    onClick={() => salvageEquipment(inst.instanceId)}
                                  >
                                    {inst.locked ? (
                                      '已锁定'
                                    ) : (
                                      <>
                                        <MedievalGlyph kind="sparkle" size={12} />
                                        <span>拆解 (+{rCfg.salvageDust}星尘)</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
                  <div className="v10-forge-bench">
                    <div className="v10-forge-list" role="listbox" aria-label="铁匠铺蓝图清单">
                      {filteredRecipes.length === 0 ? (
                        <div className="bag-empty-hint" style={{ padding: '28px 14px' }}>
                          当前筛选下暂无蓝图，可关闭「仅看可开炉」或「仅看本职业」查看全部配方。
                        </div>
                      ) : (
                        filteredRecipes.map((rec) => {
                          const check = canCraftRecipe(gameState, rec.id);
                          const eqOut = rec.output.kind === 'EQUIPMENT' ? rec.output : null;
                          const eqAllowed = eqOut
                            ? isEquipmentAllowedForClass(eqOut, player.classId)
                            : true;
                          const eqEquipped = Boolean(eqOut && player.equipped[eqOut.slot] === eqOut.itemId);
                          const eqBagCount = eqOut ? (player.inventory.equipment[eqOut.itemId] ?? 0) : 0;
                          const outIcon = getItemIconUrl(getRecipeIconId(rec));
                          const isSelected = activeRecipe?.id === rec.id;
                          const subText = eqOut
                            ? `${formatEqStats(eqOut)}${eqEquipped ? ' · 已穿戴' : eqBagCount > 0 ? ` · 包内×${eqBagCount}` : !eqAllowed ? ' · 他职' : ''}`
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
                              style={!eqAllowed ? { opacity: 0.68 } : undefined}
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
                                {eqEquipped ? '已穿戴' : check.ok ? '可开炉' : `${rec.craftFee} 铜`}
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
                              {isAlreadyEquipped ? ' · 已穿戴' : ownedInBagQty > 0 ? ` · 行囊已有 ×${ownedInBagQty}` : ''}
                            </span>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                              <h3 style={{ margin: 0 }}>{activeRecipe.name}</h3>
                              <button
                                type="button"
                                className={`v10-filter-pill ${pinnedRecipeId === activeRecipe.id ? 'active' : ''}`}
                                onClick={() =>
                                  setPinnedRecipeId(
                                    pinnedRecipeId === activeRecipe.id ? null : activeRecipe.id,
                                  )
                                }
                                title="钉选后将在主界面左上角持续追踪所需原料进度"
                              >
                                {pinnedRecipeId === activeRecipe.id ? '★ 已钉选追踪' : '☆ 钉选追踪原料'}
                              </button>
                            </div>
                            <div className="v10-inspector-stats">
                              {activeEq && !activeEqAllowed && (
                                <span className="status-tag wine">当前职业不可穿戴</span>
                              )}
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

                        {activeEq && compareRows.length > 0 && (
                          <div
                            style={{
                              padding: '8px 10px',
                              borderTop: '1px solid rgba(202, 163, 90, 0.25)',
                              borderBottom: '1px solid rgba(202, 163, 90, 0.25)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 6,
                            }}
                          >
                            <div className="kicker-tag" style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span>
                                {isAlreadyEquipped && currentSlotInst
                                  ? `对比当前已穿戴「${formatInstanceDisplayName(currentSlotInst)}」（以下为普通底材基准）`
                                  : currentSlotInst
                                    ? `对比当前已穿戴「${formatInstanceDisplayName(currentSlotInst)}」（以下为普通底材基准）`
                                    : '当前该槽位空置（穿戴后直接提升）'}
                              </span>
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                              {compareRows.map((row) => (
                                <span
                                  key={row.label}
                                  className={`status-tag ${row.delta > 0 ? 'moss' : row.delta < 0 ? 'wine' : 'gold'}`}
                                >
                                  {row.label} {row.curVal}→{row.nextVal}
                                  {row.delta > 0 ? ` ▲+${row.delta}` : row.delta < 0 ? ` ▼${row.delta}` : ' ='}
                                </span>
                              ))}
                            </div>
                            {currentSlotEq && !isAlreadyEquipped && currentSlotEq.affix.id !== activeEq.affix.id && (
                              <div style={{ fontSize: '0.76rem', color: 'var(--ink-dim)' }}>
                                替换旧词缀：{currentSlotEq.affix.description}
                              </div>
                            )}
                          </div>
                        )}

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
                                ? Array.from(
                                    new Set([
                                      ...rev.sources.gatherNodes.map((g) => `${g.nodeName}采集`),
                                      ...rev.sources.monsters.map((m) => `${m.monsterName}掉落`),
                                      ...rev.sources.recipes.map((r) => `铁匠铺${r.recipeName}`),
                                      ...(rev.sources.shop.available ? ['商行购买'] : []),
                                    ]),
                                  ).slice(0, 2)
                                : [];

                              const producerNodeId = !met
                                ? getMaterialProducerNodeId(ing.materialId)
                                : null;

                              return (
                                <div
                                  key={ing.materialId}
                                  className={`v10-ing-row ${met ? 'met' : ''} ${
                                    producerNodeId && onOpenMap ? 'is-clickable' : ''
                                  }`}
                                  role={producerNodeId && onOpenMap ? 'button' : undefined}
                                  tabIndex={producerNodeId && onOpenMap ? 0 : undefined}
                                  title={
                                    producerNodeId && onOpenMap
                                      ? `点击打开北境舆图并定位「${mat.name}」产地`
                                      : undefined
                                  }
                                  onClick={() => {
                                    if (producerNodeId && onOpenMap) {
                                      closeFacility();
                                      onOpenMap(producerNodeId);
                                    }
                                  }}
                                  onKeyDown={(e) => {
                                    if (
                                      producerNodeId &&
                                      onOpenMap &&
                                      (e.key === 'Enter' || e.key === ' ')
                                    ) {
                                      e.preventDefault();
                                      closeFacility();
                                      onOpenMap(producerNodeId);
                                    }
                                  }}
                                >
                                  <span className="v10-ing-left">
                                    {ingIc && <img src={ingIc} alt={mat.name} />}
                                    <span className="v10-ing-name-wrap">
                                      <strong>{mat.name}</strong>
                                      <span className="v10-ing-source">
                                        来源：{originHints.join(' / ') || '北境探索'}
                                        {producerNodeId && onOpenMap ? ' · 点击定位舆图 →' : ''}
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

                        <div className="v9-inspector-footer" style={{ display: 'flex', gap: 8 }}>
                          <button
                            type="button"
                            className={activeCheck.ok ? 'btn-wine' : 'btn-ink-line'}
                            style={{ flex: 1, padding: '11px 16px' }}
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
                                  text: `「听这清脆的钢鸣！「${activeRecipe.name}」成色绝佳，快装上试试手！」`,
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

                          {activeEq && activeEqAllowed && bestBagMatch && (!isAlreadyEquipped || hasUpgradeInBag) && (
                            <button
                              type="button"
                              className="btn-gold"
                              style={{ padding: '11px 16px', whiteSpace: 'nowrap' }}
                              onClick={() => equip(bestBagMatch.instanceId)}
                            >
                              {isAlreadyEquipped
                                ? `换上更好 (${formatInstanceDisplayName(bestBagMatch)})`
                                : '立即穿戴'}
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                  )}
                </>
              );
            })()}

            {overlay === 'market' && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div className="editorial-tabs" style={{ borderBottom: 'none', paddingBottom: 0 }}>
                    <button
                      type="button"
                      className={`editorial-tab ${marketSub === 'featured' ? 'active' : ''}`}
                      onClick={() => setMarketSub('featured')}
                    >
                      精选装备与盲盒 ({availableOffersCount + mysteryBoxRemaining})
                    </button>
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
                      出售行囊存货 ({sellableMats.length + sellableCons.length + bagEquipmentInstances.length})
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
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    {tradePerks.active && (
                      <span className="status-tag moss v10-num">
                        天平特使 · 买-{Math.round(tradePerks.buyDiscountRatio * 100)}% / 卖+{Math.round(tradePerks.sellBonusRatio * 100)}%
                      </span>
                    )}
                    <span className="status-tag gold v10-num">
                      收购税率 {Math.round(MARKET_RULES_DATA.shopSellRatio * 100)}%
                    </span>
                  </div>
                </div>

                {marketSub === 'featured' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div
                      className="v10-trade-card"
                      style={{
                        borderColor: 'rgba(245, 184, 65, 0.55)',
                        background: 'linear-gradient(120deg, rgba(44, 34, 20, 0.85), rgba(22, 20, 26, 0.9))',
                      }}
                    >
                      <div className="v10-trade-card-top">
                        <div className="stall-icon-frame item-rarity-rare" style={{ borderColor: '#f5b841' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', color: 'var(--gold-accent)' }}>
                          <MedievalGlyph kind="chest" size={22} />
                        </span>
                        </div>
                        <div style={{ flex: 1 }}>
                          <div className="ledger-row-head">
                            <strong style={{ color: '#ffd97d', fontSize: '1rem' }}>
                              尘封铁箱（T{unlockedShopTier}）· 神秘装备盲盒
                            </strong>
                            <span className="status-tag gold v10-num">
                              {mysteryBoxPrice} 铜 · 今日余 {mysteryBoxRemaining}/{RARITY_RULES_DATA.shopMysteryBoxDailyLimit}
                            </span>
                          </div>
                          <p className="ledger-row-desc" style={{ marginTop: 4 }}>
                            莉亚娜从北境旧商队收来的未拆封铁箱：开启必得「精良 / 稀有 / 传奇」实例化装备，并有机会开出 ★ 太古满值词条！
                          </p>
                        </div>
                      </div>
                      <div className="v10-trade-card-actions">
                        <span style={{ fontSize: '0.75rem', color: '#f5b841' }}>
                          当前商店已解锁 T{unlockedShopTier} 装备池 · 次日清晨补货
                        </span>
                        <button
                          type="button"
                          className="btn-wine"
                          style={{ padding: '7px 16px', fontSize: '0.82rem' }}
                          disabled={
                            mysteryBoxRemaining <= 0 ||
                            player.copper < mysteryBoxPrice
                          }
                          onClick={() => {
                            buyMysteryBox();
                            triggerNpcSpeech({
                              voiceKey: 'market_buy',
                              text: '「咔嗒——铁箱锁扣弹开了！快瞧瞧里头藏着什么成色的宝贝！」',
                            });
                          }}
                        >
                          {mysteryBoxRemaining <= 0
                            ? '今日已售罄'
                            : `撬开铁箱 (${mysteryBoxPrice} 铜)`}
                        </button>
                      </div>
                    </div>

                    <div className="v10-trade-grid">
                      {dailyOffers.map((offer) => {
                        const inst = offer.instance;
                        const tpl = getEquipmentById(inst.templateId);
                        const rCfg = getRarityConfig(inst.rarity);
                        const ic = getItemIconUrl(inst.templateId);
                        const allowed = isEquipmentAllowedForClass(tpl, player.classId);
                        const effectiveOfferPrice = getPlayerFeaturedEquipmentPrice(gameState, offer.price);
                        const s = computeEquipmentInstanceStats(inst);
                        const statSummary = [
                          s.atk ? `物攻+${s.atk}` : '',
                          s.matk ? `魔攻+${s.matk}` : '',
                          s.def ? `防御+${s.def}` : '',
                          s.spd ? `先攻+${s.spd}` : '',
                          s.maxHp ? `生命+${s.maxHp}` : '',
                          s.maxEther ? `星素+${s.maxEther}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ');

                        return (
                          <div
                            key={offer.offerId}
                            className="v10-trade-card"
                            style={{
                              borderColor: offer.sold ? 'rgba(160,160,160,0.22)' : `${rCfg.colorHex}88`,
                              opacity: offer.sold ? 0.58 : 1,
                            }}
                          >
                            <div className="v10-trade-card-top">
                              <div
                                className="stall-icon-frame"
                                style={{ borderColor: rCfg.colorHex }}
                              >
                                {ic && <img src={ic} alt={tpl.name} />}
                              </div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div className="ledger-row-head">
                                  <strong style={{ color: rCfg.colorHex, fontSize: '0.94rem' }}>
                                    {formatInstanceDisplayName(inst)}
                                  </strong>
                                  <span className="status-tag gold v10-num">
                                    {effectiveOfferPrice} 铜
                                    {effectiveOfferPrice < offer.price ? ` (原 ${offer.price})` : ''}
                                  </span>
                                </div>
                                <p className="ledger-row-desc" style={{ marginTop: 4 }}>
                                  {statSummary} · {allowed ? '本职可用' : '他职兵装'}
                                </p>
                                {inst.rolledAffixes.length > 0 && (
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 5 }}>
                                    {inst.rolledAffixes.map((aff, i) => (
                                      <span
                                        key={`${aff.affixId}-${i}`}
                                        className={`status-tag ${aff.isGreater ? 'gold' : 'ether'}`}
                                      >
                                        {aff.isGreater ? '★' : ''}
                                        {aff.description}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="v10-trade-card-actions">
                              <span style={{ fontSize: '0.73rem', color: 'var(--ink-dim)' }}>
                                ✦ {tpl.affix.description}
                              </span>
                              <button
                                type="button"
                                className="btn-wine"
                                style={{ padding: '5px 14px', fontSize: '0.78rem', flexShrink: 0 }}
                                disabled={offer.sold || player.copper < effectiveOfferPrice}
                                onClick={() => {
                                  buyFeaturedEquipment(offer.offerId);
                                  triggerNpcSpeech({
                                    voiceKey: 'market_buy',
                                    text: `「这件「${formatInstanceDisplayName(inst)}」可是今日商队头号好货，已经为您收入行囊啦！」`,
                                  });
                                }}
                              >
                                {offer.sold ? '已售罄' : '购入装备'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {marketSub === 'buy' && (
                  <div className="v10-trade-grid">
                    {consQuotes.map((q) => {
                      const cons = getConsumableById(q.consumableId);
                      const owned = player.inventory.consumables[cons.id] ?? 0;
                      const ic = getItemIconUrl(cons.id);
                      const effectiveConsBuy = getPlayerConsumableTradePrices(gameState, cons.id).buyPrice;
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
                                <span className="status-tag gold v10-num">
                                  {effectiveConsBuy} 铜{effectiveConsBuy < q.buyPrice ? ` (原 ${q.buyPrice})` : ''}
                                </span>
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
                              disabled={player.copper < effectiveConsBuy}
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
                        const effectiveMatBuy = getPlayerMaterialTradePrices(gameState, q.materialId).buyPrice;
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
                                    {effectiveMatBuy} 铜{effectiveMatBuy < q.buyPrice ? ` (原 ${q.buyPrice})` : ''} {deltaPct !== 0 ? `(${deltaPct > 0 ? '+' : ''}${deltaPct}%)` : ''}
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
                                  disabled={player.copper < effectiveMatBuy || q.stockHaltedByBlockade}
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
                                  disabled={player.copper < effectiveMatBuy * 3 || q.stockHaltedByBlockade}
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
                      const mat = getMaterialById(matId);
                      const sellPrice = getPlayerMaterialTradePrices(gameState, matId).sellPrice;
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
                      const cons = CONSUMABLES_DATA.find((c) => c.id === cid);
                      if (!cons) return null;
                      const sellPrice = getPlayerConsumableTradePrices(gameState, cid).sellPrice;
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
                    {bagEquipmentInstances.map((inst) => {
                      const eq = getEquipmentById(inst.templateId);
                      const rCfg = getRarityConfig(inst.rarity);
                      const price = getEquipmentSellPrice(eq.itemId);
                      const ic = getItemIconUrl(eq.itemId);
                      return (
                        <div
                          key={inst.instanceId}
                          className="v10-trade-card"
                          style={{ borderColor: `${rCfg.colorHex}66` }}
                        >
                          <div className="v10-trade-card-top">
                            <div
                              className="stall-icon-frame"
                              style={{ borderColor: rCfg.colorHex }}
                            >
                              {ic && <img src={ic} alt={eq.name} />}
                            </div>
                            <div style={{ flex: 1 }}>
                              <strong style={{ color: rCfg.colorHex, display: 'block', fontSize: '0.94rem' }}>
                                {formatInstanceDisplayName(inst)}
                              </strong>
                              <span className="status-tag gold v10-num" style={{ marginTop: 4, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                收购 {price} 铜 {inst.locked ? '· 已锁定' : ''}
                              </span>
                            </div>
                          </div>
                          <div className="v10-trade-card-actions">
                            <span style={{ fontSize: '0.73rem', color: 'var(--ink-dim)' }}>
                              {inst.rolledAffixes.length > 0
                                ? `${inst.rolledAffixes.length} 条随机词条（建议去铁匠铺拆解星尘）`
                                : formatEqStats(eq)}
                            </span>
                            <button
                              type="button"
                              className="btn-ink-line sm"
                              disabled={inst.locked}
                              onClick={() => {
                                sellEquipment(inst.instanceId, 1);
                                triggerNpcSpeech({
                                  voiceKey: 'market_sell',
                                  text: `「这件『${formatInstanceDisplayName(inst)}』品相极佳，${price} 铜已经全数点清啦。」`,
                                });
                              }}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                            >
                              {inst.locked ? (
                                <>
                                  <MedievalGlyph kind="lock" size={12} />
                                  <span>锁定</span>
                                </>
                              ) : (
                                `售出 (+${price}铜)`
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {sellableMats.length === 0 && sellableCons.length === 0 && bagEquipmentInstances.length === 0 && (
                      <div className="bag-empty-hint" style={{ gridColumn: '1 / -1' }}>
                        行囊中暂无可出售物资，前往青苔林道、赤铁矿谷或霜星裂谷采集与讨伐后再来变现吧。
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
                    <p className="ledger-row-desc">
                      花费 {tavernRestCost} 铜在暖炉与麦酒旁休整一夜，回满全部生命、星素与精力，并推进至次日清晨 08:00
                      {tavernRestCost < MARKET_RULES_DATA.tavernRestCopperCost ? '（已享晨星圣堂 8 折）' : ''}。
                    </p>
                    <button
                      type="button"
                      className="btn-wine"
                      disabled={player.copper < tavernRestCost}
                      onClick={() => {
                        restAtTavern();
                        triggerNpcSpeech({
                          voiceKey: 'tavern_rest',
                          text: '「客房已经铺好暖烘烘的毛毯啦，安心睡个好觉吧，明早我会把热早餐准备好的。」',
                        });
                      }}
                    >
                      {player.copper < tavernRestCost
                        ? `铜币不足（需 ${tavernRestCost} 铜）`
                        : `炉火整休 · 恢复全状态（${tavernRestCost} 铜）`}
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
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10, alignItems: 'stretch' }}>
                    {COMPANIONS_DATA.map((comp) => {
                      const isActive = gameState.activeCompanion?.companionId === comp.id;
                      const canAfford = player.copper >= comp.hireCost;
                      const compArtUrl = ART_ASSET_OVERRIDES[comp.id];
                      return (
                        <div key={comp.id} className="v4-module-card tone-ether tavern-comp-card">
                          <div className="v24-comp-card-row">
                            {compArtUrl && (
                              <div className="v24-comp-bust">
                                <img src={compArtUrl} alt={comp.name} />
                              </div>
                            )}
                            <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                              <div className="ledger-row-head" style={{ marginBottom: 2 }}>
                                <strong style={{ color: 'var(--ink-light)' }}>{comp.name}</strong>
                                <span className="status-tag gold v10-num">
                                  {comp.hireCost} 铜 / {comp.durationDays}日
                                </span>
                              </div>
                              <div style={{ fontSize: '0.75rem', color: 'var(--emerald)' }}>
                                {comp.role}
                              </div>
                            </div>
                          </div>
                          <p className="ledger-row-desc" style={{ marginBottom: 8, flex: '1 1 auto' }}>{comp.description}</p>
                          <button
                            type="button"
                            className="btn-ink-line sm tavern-comp-cta"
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
      <div className="zen-action-list">
        {(['guild', 'blacksmith', 'market', 'tavern'] as const).map((fid) => {
          const info = FACILITY_INFO[fid];
          const badge = getBadge(fid);
          const hasAnyQuestProgress = quests.some(
            (q) => q.status === 'ACTIVE' || q.status === 'READY' || q.status === 'COMPLETED',
          );
          const showNewbieGuide =
            fid === 'guild' && world.day === 1 && !hasAnyQuestProgress;
          return (
            <FramelessActionItem
              key={fid}
              icon={<MedievalGlyph kind={fid} size={18} />}
              title={info.name}
              highlightBadge={showNewbieGuide ? '新手首站 · 接取拓荒悬赏' : undefined}
              meta={badge ? badge.text : info.subtitle}
              metaTone={badge ? badge.tone : 'gold'}
              onClick={() => openFacility(fid)}
            />
          );
        })}

        <div className="zen-action-sep" aria-hidden="true" />

        <FramelessActionItem
          primary
          icon={<MedievalGlyph kind="map" size={19} />}
          title="启程出城 · 展开舆图"
          meta={`${adjacent.length} 条北境古道`}
          metaTone="gold"
          onClick={() => onOpenMap?.()}
        />
      </div>

      {renderFacilityStage()}
    </>
  );
}
