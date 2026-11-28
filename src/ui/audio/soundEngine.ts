/**
 * 《卡莱恩编年史》音频引擎：
 * 1. NPC 本地神经中文语音 MP3 播放（缺失时温和回退 speechSynthesis）
 * 2. 战斗打击拟音引擎（Web Audio 滤波噪声 + 低频冲击 + 破甲碎裂 + 魔法共鸣 + 胜利号角）
 *    使用多层次包络与带通滤波，告别单调刺耳蜂鸣，给予清脆厚重的回合击打反馈。
 */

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
  | 'slash'
  | 'break'
  | 'arcane'
  | 'counter'
  | 'enemy_hit'
  | 'heal'
  | 'evade'
  | 'victory'
  | 'defeat';

const VOICE_URL_MAP = import.meta.glob('./voices/*.mp3', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

let activeAudio: HTMLAudioElement | null = null;
let sharedAudioCtx: AudioContext | null = null;
let noiseBufferCache: AudioBuffer | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBufferCache && noiseBufferCache.sampleRate === ctx.sampleRate) {
    return noiseBufferCache;
  }
  const length = Math.floor(ctx.sampleRate * 0.5);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBufferCache = buffer;
  return buffer;
}

function triggerNoiseBurst(
  ctx: AudioContext,
  now: number,
  duration: number,
  filterType: BiquadFilterType,
  freqStart: number,
  freqEnd: number,
  q: number,
  peakGain: number,
): void {
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(freqStart, now);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(peakGain, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(now);
  src.stop(now + duration + 0.02);
}

function triggerTone(
  ctx: AudioContext,
  now: number,
  duration: number,
  type: OscillatorType,
  freqStart: number,
  freqEnd: number,
  peakGain: number,
): void {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);
  }
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(peakGain, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/**
 * 播放战斗打击与反馈音效（短促、厚重、分层次，零刺耳蜂鸣）
 */
export function playCombatSfx(kind: CombatSfxKind, enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  try {
    switch (kind) {
      case 'slash': {
        // 刀锋破空 + 厚重斩击低频落点
        triggerNoiseBurst(ctx, now, 0.14, 'bandpass', 2600, 720, 1.8, 0.24);
        triggerTone(ctx, now + 0.02, 0.14, 'triangle', 175, 58, 0.28);
        triggerTone(ctx, now + 0.01, 0.09, 'sine', 920, 320, 0.09);
        break;
      }
      case 'break': {
        // 破防重击：低音冲击 + 岩甲碎裂清脆高频共振
        triggerTone(ctx, now, 0.28, 'sine', 130, 36, 0.42);
        triggerNoiseBurst(ctx, now, 0.24, 'highpass', 1800, 650, 1.2, 0.30);
        triggerTone(ctx, now + 0.03, 0.24, 'triangle', 1240, 620, 0.14);
        triggerTone(ctx, now + 0.06, 0.28, 'sine', 1680, 940, 0.11);
        break;
      }
      case 'arcane': {
        // 星素奥术爆发：柔和五度共鸣和弦 + 能量扩散
        triggerNoiseBurst(ctx, now, 0.26, 'bandpass', 900, 2400, 2.2, 0.15);
        triggerTone(ctx, now, 0.30, 'sine', 440, 660, 0.14);
        triggerTone(ctx, now + 0.03, 0.32, 'triangle', 659.25, 880, 0.10);
        break;
      }
      case 'counter': {
        // 举盾/架势金属清响
        triggerTone(ctx, now, 0.22, 'triangle', 520, 390, 0.18);
        triggerTone(ctx, now + 0.01, 0.18, 'sine', 1040, 780, 0.10);
        break;
      }
      case 'enemy_hit': {
        // 敌方利爪/重击闷响
        triggerTone(ctx, now, 0.19, 'sine', 110, 42, 0.34);
        triggerNoiseBurst(ctx, now, 0.15, 'lowpass', 780, 180, 1.0, 0.26);
        break;
      }
      case 'heal': {
        // 温润竖琴上行三音
        triggerTone(ctx, now, 0.24, 'sine', 523.25, 523.25, 0.11);
        triggerTone(ctx, now + 0.07, 0.24, 'sine', 659.25, 659.25, 0.11);
        triggerTone(ctx, now + 0.14, 0.30, 'sine', 783.99, 783.99, 0.12);
        break;
      }
      case 'evade': {
        triggerNoiseBurst(ctx, now, 0.12, 'bandpass', 1400, 3200, 2.4, 0.14);
        break;
      }
      case 'victory': {
        // 凯旋/晋升三和弦号角铃音
        triggerTone(ctx, now, 0.35, 'triangle', 440, 440, 0.12);
        triggerTone(ctx, now + 0.1, 0.38, 'triangle', 554.37, 554.37, 0.12);
        triggerTone(ctx, now + 0.2, 0.55, 'triangle', 659.25, 659.25, 0.15);
        triggerTone(ctx, now + 0.2, 0.55, 'sine', 880, 880, 0.09);
        break;
      }
      case 'defeat': {
        triggerTone(ctx, now, 0.38, 'triangle', 261.63, 196, 0.14);
        triggerTone(ctx, now + 0.18, 0.48, 'sine', 196, 146.83, 0.12);
        break;
      }
    }
  } catch {
    // 忽略浏览器音频策略异常
  }
}

export function stopNpcVoice(): void {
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

  const url = VOICE_URL_MAP[`./voices/${key}.mp3`];
  if (url && typeof Audio !== 'undefined') {
    const audio = new Audio(url);
    audio.volume = 0.9;
    activeAudio = audio;
    audio.onplay = () => options?.onStart?.();
    audio.onended = () => {
      if (activeAudio === audio) activeAudio = null;
      options?.onEnd?.();
    };
    audio.onerror = () => {
      if (activeAudio === audio) activeAudio = null;
      options?.onEnd?.();
    };
    void audio.play().catch(() => {
      options?.onEnd?.();
    });
    return;
  }

  if (options?.fallbackText && typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      const utter = new SpeechSynthesisUtterance(options.fallbackText);
      utter.lang = 'zh-CN';
      utter.onstart = () => options?.onStart?.();
      utter.onend = () => options?.onEnd?.();
      utter.onerror = () => options?.onEnd?.();
      window.speechSynthesis.speak(utter);
    } catch {
      options?.onEnd?.();
    }
  } else {
    options?.onEnd?.();
  }
}
