import { create } from 'zustand';

export type MotionLevel = 'full' | 'subtle' | 'off';
export type ReadingScale = 'standard' | 'comfortable';
export type CenterStageMode = 'scene' | 'map';

export interface UiSettingsState {
  readonly motionLevel: MotionLevel;
  readonly particlesEnabled: boolean;
  readonly parallaxEnabled: boolean;
  readonly combatShakeEnabled: boolean;
  readonly readingScale: ReadingScale;
  readonly centerStageMode: CenterStageMode;
  readonly voiceEnabled: boolean;

  setMotionLevel: (level: MotionLevel) => void;
  setParticlesEnabled: (enabled: boolean) => void;
  setParallaxEnabled: (enabled: boolean) => void;
  setCombatShakeEnabled: (enabled: boolean) => void;
  setReadingScale: (scale: ReadingScale) => void;
  setCenterStageMode: (mode: CenterStageMode) => void;
  setVoiceEnabled: (enabled: boolean) => void;
  resetDefaults: () => void;
}

const STORAGE_KEY = 'kalain_ui_preferences_v2';

interface PersistedUiPrefs {
  motionLevel: MotionLevel;
  particlesEnabled: boolean;
  parallaxEnabled: boolean;
  combatShakeEnabled: boolean;
  readingScale: ReadingScale;
  centerStageMode: CenterStageMode;
  voiceEnabled: boolean;
}

const DEFAULT_PREFS: PersistedUiPrefs = {
  motionLevel: 'full',
  particlesEnabled: true,
  parallaxEnabled: true,
  combatShakeEnabled: true,
  readingScale: 'standard',
  centerStageMode: 'scene',
  voiceEnabled: true,
};

function readInitialPrefs(): PersistedUiPrefs {
  if (typeof window === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<PersistedUiPrefs>;
    return {
      motionLevel:
        parsed.motionLevel === 'full' || parsed.motionLevel === 'subtle' || parsed.motionLevel === 'off'
          ? parsed.motionLevel
          : DEFAULT_PREFS.motionLevel,
      particlesEnabled:
        typeof parsed.particlesEnabled === 'boolean'
          ? parsed.particlesEnabled
          : DEFAULT_PREFS.particlesEnabled,
      parallaxEnabled:
        typeof parsed.parallaxEnabled === 'boolean'
          ? parsed.parallaxEnabled
          : DEFAULT_PREFS.parallaxEnabled,
      combatShakeEnabled:
        typeof parsed.combatShakeEnabled === 'boolean'
          ? parsed.combatShakeEnabled
          : DEFAULT_PREFS.combatShakeEnabled,
      readingScale:
        parsed.readingScale === 'comfortable' ? 'comfortable' : 'standard',
      centerStageMode:
        parsed.centerStageMode === 'map' ? 'map' : 'scene',
      voiceEnabled:
        typeof parsed.voiceEnabled === 'boolean' ? parsed.voiceEnabled : DEFAULT_PREFS.voiceEnabled,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function writePrefs(prefs: PersistedUiPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export const useUiSettingsStore = create<UiSettingsState>((set, get) => {
  const initial = readInitialPrefs();

  const update = (patch: Partial<PersistedUiPrefs>) => {
    const cur = get();
    const next: PersistedUiPrefs = {
      motionLevel: patch.motionLevel ?? cur.motionLevel,
      particlesEnabled: patch.particlesEnabled ?? cur.particlesEnabled,
      parallaxEnabled: patch.parallaxEnabled ?? cur.parallaxEnabled,
      combatShakeEnabled: patch.combatShakeEnabled ?? cur.combatShakeEnabled,
      readingScale: patch.readingScale ?? cur.readingScale,
      centerStageMode: patch.centerStageMode ?? cur.centerStageMode,
      voiceEnabled: patch.voiceEnabled ?? cur.voiceEnabled,
    };
    writePrefs(next);
    set(next);
  };

  return {
    ...initial,
    setMotionLevel: (motionLevel) => update({ motionLevel }),
    setParticlesEnabled: (particlesEnabled) => update({ particlesEnabled }),
    setParallaxEnabled: (parallaxEnabled) => update({ parallaxEnabled }),
    setCombatShakeEnabled: (combatShakeEnabled) => update({ combatShakeEnabled }),
    setReadingScale: (readingScale) => update({ readingScale }),
    setCenterStageMode: (centerStageMode) => update({ centerStageMode }),
    setVoiceEnabled: (voiceEnabled) => update({ voiceEnabled }),
    resetDefaults: () => {
      writePrefs(DEFAULT_PREFS);
      set(DEFAULT_PREFS);
    },
  };
});
