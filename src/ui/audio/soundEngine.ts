/**
 * 《卡莱恩编年史》V12 纯净 NPC 神经中文配音播放引擎
 * - 彻底移除合成 WebAudio 蜂鸣噪音，仅播放干净、贴合立绘人设的本地神经中文语音 MP3
 * - 缺失时温和回退至浏览器中文 speechSynthesis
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

const VOICE_URL_MAP = import.meta.glob('./voices/*.mp3', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

let activeAudio: HTMLAudioElement | null = null;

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
