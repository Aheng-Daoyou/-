import { getNodeById } from '../../engine/data.ts';
import { useGameStore } from '../../state/gameStore.ts';
import { useUiSettingsStore } from '../settings/uiSettingsStore.ts';

export type NpcVoiceKey =
  | 'guild_greet_1'
  | 'guild_greet_2'
  | 'guild_greet_3'
  | 'guild_accept'
  | 'guild_complete'
  | 'guild_promote'
  | 'guild_chat_1'
  | 'guild_chat_2'
  | 'guild_chat_3'
  | 'market_greet_1'
  | 'market_greet_2'
  | 'market_greet_3'
  | 'market_buy'
  | 'market_sell'
  | 'market_board'
  | 'market_chat_1'
  | 'market_chat_2'
  | 'market_chat_3'
  | 'tavern_greet_1'
  | 'tavern_greet_2'
  | 'tavern_greet_3'
  | 'tavern_rest'
  | 'tavern_gossip'
  | 'tavern_chat_1'
  | 'tavern_chat_2'
  | 'tavern_chat_3'
  | 'tavern_chat_4'
  | 'blacksmith_greet_1'
  | 'blacksmith_greet_2'
  | 'blacksmith_greet_3'
  | 'blacksmith_craft'
  | 'blacksmith_smelt'
  | 'blacksmith_chat_1'
  | 'blacksmith_chat_2'
  | 'blacksmith_chat_3'
  | 'blacksmith_chat_4';

export type CombatSfxKind =
  | 'slash' | 'hit_armor' | 'break' | 'arcane' | 'counter' | 'enemy_hit' | 'heal'
  | 'evade' | 'victory' | 'defeat' | 'bow' | 'enchant' | 'quest' | 'quest_complete' | 'travel'
  | 'ui_open' | 'ui_click' | 'forge' | 'coin';

type SfxSlot =
  | 'ui_open_1' | 'ui_click_1' | 'slash_1' | 'bow_1' | 'hit_armor_1' | 'break_1'
  | 'counter_1' | 'arcane_1' | 'enchant_1' | 'enemy_hit_1' | 'evade_1' | 'heal_1'
  | 'forge_hammer_1' | 'coin_1' | 'quest_accept_1' | 'quest_complete_1' | 'travel_1';
type RegionLoop = 'town' | 'moss' | 'gorge' | 'frost';

const SFX: Readonly<Record<CombatSfxKind, SfxSlot | null>> = {
  slash: 'slash_1', hit_armor: 'hit_armor_1', break: 'break_1', arcane: 'arcane_1',
  counter: 'counter_1', enemy_hit: 'enemy_hit_1', heal: 'heal_1', evade: 'evade_1',
  victory: 'quest_complete_1', defeat: null, bow: 'bow_1', enchant: 'enchant_1',
  quest: 'quest_accept_1', quest_complete: 'quest_complete_1', travel: 'travel_1',
  ui_open: 'ui_open_1', ui_click: 'ui_click_1', forge: 'forge_hammer_1', coin: 'coin_1',
};
const REGION_LOOPS: Readonly<Partial<Record<string, RegionLoop>>> = {
  region_greythorn: 'town', region_moss_trail: 'moss',
  region_red_iron_gorge: 'gorge', region_froststar_rift: 'frost',
};
const TOWN_ACTIONS: Partial<Record<NpcVoiceKey, CombatSfxKind>> = {
  blacksmith_craft: 'forge', blacksmith_smelt: 'forge', market_buy: 'coin', market_sell: 'coin',
  guild_accept: 'quest', guild_complete: 'quest_complete',
};
const AUDIO_URLS = import.meta.glob(['./sfx/*.ogg', './bgm/*.ogg'], {
  eager: true,
  import: 'default',
}) as Record<string, string>;
const VOICE_URL_MAP = import.meta.glob('./voices/*.mp3', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

const SFX_AND_AMBIENCE_ENABLED = false;
const SFX_SPACING = 0.095;
const AMBIENCE_FADE = 0.28;
const AMBIENCE_NOMINAL = 0.46;
const AMBIENCE_DUCKED = 0.16;
const WORKSPACE_SELECTOR = '.v7-stage-root';
let activeAudio: HTMLAudioElement | null = null;
let mixer: {
  ctx: AudioContext;
  bus: DynamicsCompressorNode;
  sfxBus: GainNode;
  ambienceBus: GainNode;
} | null = null;
const decoded = new Map<string, Promise<AudioBuffer>>();
const playing = new Set<AudioBufferSourceNode>();
let queue = Promise.resolve();
let nextSfxTime = 0;
let muteRevision = 0;
let desiredLoop: RegionLoop | null = null;
let activeLoop: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
let townActionCommitted = false;

function getMixer() {
  if (typeof window === 'undefined') return null;
  const Context = window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) return null;
  if (!mixer) {
    const ctx = new Context();
    const bus = ctx.createDynamicsCompressor();
    bus.threshold.value = -15;
    bus.knee.value = 12;
    bus.ratio.value = 5;
    bus.attack.value = 0.003;
    bus.release.value = 0.16;
    bus.connect(ctx.destination);

    const sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.92;
    sfxBus.connect(bus);

    const ambienceBus = ctx.createGain();
    ambienceBus.gain.value = 1.0;
    ambienceBus.connect(bus);

    mixer = { ctx, bus, sfxBus, ambienceBus };
  }
  if (mixer.ctx.state === 'suspended') void mixer.ctx.resume().catch(() => {});
  return mixer;
}

function setAmbienceDucked(ducked: boolean): void {
  if (!mixer) return;
  const { ctx, ambienceBus } = mixer;
  const now = ctx.currentTime;
  const target = ducked ? AMBIENCE_DUCKED / AMBIENCE_NOMINAL : 1.0;
  ambienceBus.gain.cancelScheduledValues(now);
  ambienceBus.gain.setTargetAtTime(target, now, ducked ? 0.08 : 0.22);
}

function loadBuffer(ctx: AudioContext, url: string): Promise<AudioBuffer> {
  const cached = decoded.get(url);
  if (cached) return cached;
  const pending = fetch(url).then((response) => {
    if (!response.ok) throw new Error(`Audio unavailable (${response.status}): ${url}`);
    return response.arrayBuffer();
  }).then((bytes) => ctx.decodeAudioData(bytes)).catch((error: unknown) => {
    decoded.delete(url);
    throw error;
  });
  decoded.set(url, pending);
  return pending;
}

/** Plays a single sampled cue. Consecutive cues keep their order and spacing. */
export function playCombatSfx(kind: CombatSfxKind, enabled = true): void {
  if (!SFX_AND_AMBIENCE_ENABLED) return;
  const slot = SFX[kind];
  if (!enabled || !useUiSettingsStore.getState().voiceEnabled || !slot) return;
  const url = AUDIO_URLS[`./sfx/${slot}.ogg`];
  if (!url) return;
  const audio = getMixer();
  if (!audio) return;
  const { ctx, sfxBus } = audio;
  const revision = muteRevision;
  const ready = loadBuffer(ctx, url).catch(() => null);
  queue = queue.then(async () => {
    const buffer = await ready;
    if (!buffer || revision !== muteRevision) return;
    const start = Math.max(ctx.currentTime + 0.006, nextSfxTime);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 0.95 + Math.random() * 0.10;
    source.connect(sfxBus);
    source.onended = () => {
      source.disconnect();
      playing.delete(source);
    };
    source.start(start);
    playing.add(source);
    nextSfxTime = start + SFX_SPACING;
  }).catch(() => {});
}

function syncAmbience(): void {
  if (!SFX_AND_AMBIENCE_ENABLED) return;
  const { gameState } = useGameStore.getState();
  const enabled = useUiSettingsStore.getState().voiceEnabled;
  const node = gameState?.world.currentNodeId;
  const next = enabled && node && document.querySelector(`#root > ${WORKSPACE_SELECTOR}`)
    ? REGION_LOOPS[getNodeById(node).regionId] ?? null
    : null;
  if (next === desiredLoop || !mixer) return;
  desiredLoop = next;
  const { ctx, ambienceBus } = mixer;
  if (activeLoop) {
    const { gain, source } = activeLoop;
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setTargetAtTime(0, ctx.currentTime, AMBIENCE_FADE / 5);
    source.stop(ctx.currentTime + AMBIENCE_FADE);
    activeLoop = null;
  }
  const url = next && AUDIO_URLS[`./bgm/${next}.ogg`];
  if (!url) return;
  void loadBuffer(ctx, url).then((buffer) => {
    if (desiredLoop !== next || activeLoop) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(AMBIENCE_NOMINAL, ctx.currentTime + AMBIENCE_FADE);
    source.connect(gain).connect(ambienceBus);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    source.start();
    activeLoop = { source, gain };
  }).catch(() => {
    if (desiredLoop === next) desiredLoop = null;
  });
}

function bindGameAudio(): void {
  if (!SFX_AND_AMBIENCE_ENABLED) return;
  const root = document.getElementById('root');
  if (!root) return;
  // The route lives in App, outside the store. Observe only the workspace
  // mount, not its contents, so a loaded save is silent on the title screen.
  const routeObserver = new MutationObserver(syncAmbience);
  routeObserver.observe(root, { childList: true });
  const unlock = () => {
    if (useUiSettingsStore.getState().voiceEnabled && getMixer()) syncAmbience();
  };
  const onClick = (event: MouseEvent) => {
    unlock();
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest('button:enabled');
    if (!button?.closest(WORKSPACE_SELECTOR)) return;
    if (button.matches('.zen-nav-btn:not(.is-day):not(.active)')) playCombatSfx('ui_open');
    if (button.matches('.zen-sys-btn, .zen-nav-btn.is-day')) playCombatSfx('ui_click');
  };
  document.addEventListener('click', onClick, true);
  document.addEventListener('keydown', unlock, true);
  const stopGame = useGameStore.subscribe((state, previous) => {
    if (state.gameState !== previous.gameState && state.gameState && state.notice?.type === 'success') {
      // The facility commits its action just before starting the NPC line.
      // A manual replay of that line must not replay the transaction foley.
      townActionCommitted = true;
      queueMicrotask(() => { townActionCommitted = false; });
    }
    if (state.gameState?.world.currentNodeId !== previous.gameState?.world.currentNodeId) {
      if (state.gameState?.world.currentNodeId && previous.gameState?.world.currentNodeId) {
        playCombatSfx('travel');
      }
      syncAmbience();
    }
  });
  const stopPrefs = useUiSettingsStore.subscribe((state, previous) => {
    if (state.voiceEnabled === previous.voiceEnabled) return;
    if (!state.voiceEnabled) {
      muteRevision++;
      queue = Promise.resolve();
      nextSfxTime = 0;
      for (const source of playing) source.stop();
      playing.clear();
    } else {
      unlock();
    }
    syncAmbience();
  });
  import.meta.hot?.dispose(() => {
    routeObserver.disconnect();
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('keydown', unlock, true);
    stopGame();
    stopPrefs();
    void mixer?.ctx.close().catch(() => {});
  });
}

if (typeof document !== 'undefined') bindGameAudio();

export function stopNpcVoice(): void {
  setAmbienceDucked(false);
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export function playNpcVoice(
  key: NpcVoiceKey,
  options?: {
    readonly enabled?: boolean;
    readonly fallbackText?: string;
    readonly onStart?: () => void;
    readonly onEnd?: () => void;
  },
): void {
  if (options?.enabled === false) {
    options.onEnd?.();
    return;
  }

  stopNpcVoice();

  const cue = TOWN_ACTIONS[key];
  if (cue && townActionCommitted) {
    townActionCommitted = false;
    playCombatSfx(cue);
  }

  const url = VOICE_URL_MAP[`./voices/${key}.mp3`];
  if (url && typeof Audio !== 'undefined') {
    const audio = new Audio(url);
    audio.volume = 0.9;
    activeAudio = audio;
    audio.onplay = () => {
      setAmbienceDucked(true);
      options?.onStart?.();
    };
    audio.onended = () => {
      if (activeAudio === audio) activeAudio = null;
      setAmbienceDucked(false);
      options?.onEnd?.();
    };
    audio.onerror = () => {
      if (activeAudio === audio) activeAudio = null;
      setAmbienceDucked(false);
      options?.onEnd?.();
    };
    void audio.play().catch(() => {
      setAmbienceDucked(false);
      options?.onEnd?.();
    });
    return;
  }

  if (options?.fallbackText && typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      const utter = new SpeechSynthesisUtterance(options.fallbackText);
      utter.lang = 'zh-CN';
      utter.onstart = () => {
        setAmbienceDucked(true);
        options?.onStart?.();
      };
      utter.onend = () => {
        setAmbienceDucked(false);
        options?.onEnd?.();
      };
      utter.onerror = () => {
        setAmbienceDucked(false);
        options?.onEnd?.();
      };
      window.speechSynthesis.speak(utter);
    } catch {
      setAmbienceDucked(false);
      options?.onEnd?.();
    }
  } else {
    options?.onEnd?.();
  }
}
