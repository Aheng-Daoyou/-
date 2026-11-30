import { useEffect, useRef } from 'react';
import acidEnchantSheet from './sheets/vfx_acid_enchant.webp';
import arcanistBoltSheet from './sheets/vfx_arcanist_bolt.webp';
import astralMeteorSheet from './sheets/vfx_astral_meteor.webp';
import counterGuardSheet from './sheets/vfx_counter_guard.webp';
import crimsonFlurrySheet from './sheets/vfx_crimson_flurry.webp';
import ironwallChargeSheet from './sheets/vfx_ironwall_charge.webp';
import leylineConvergeSheet from './sheets/vfx_leyline_converge.webp';
import leylineTurretSheet from './sheets/vfx_leyline_turret.webp';
import rangerVolleySheet from './sheets/vfx_ranger_volley.webp';
import squireBreakSheet from './sheets/vfx_squire_break.webp';
import squireSlashSheet from './sheets/vfx_squire_slash.webp';
import starfallSalvoSheet from './sheets/vfx_starfall_salvo.webp';
import starlightAegisSheet from './sheets/vfx_starlight_aegis.webp';
import thornSnareSheet from './sheets/vfx_thorn_snare.webp';
import venomBarrageSheet from './sheets/vfx_venom_barrage.webp';
import styles from './SpriteSheetVfx.module.css';

export type SpriteVfxId =
  | 'squire_slash'
  | 'squire_break'
  | 'ranger_volley'
  | 'arcanist_bolt'
  | 'counter_guard'
  | 'acid_enchant'
  | 'thorn_snare'
  | 'starlight_aegis'
  | 'leyline_converge'
  | 'crimson_flurry'
  | 'ironwall_charge'
  | 'starfall_salvo'
  | 'venom_barrage'
  | 'leyline_turret'
  | 'astral_meteor';

interface SpriteSheetSpec {
  readonly url: string;
  readonly cols: number;
  readonly rows: number;
  readonly frameCount: number;
  readonly fps: number;
  readonly blendMode: 'normal' | 'screen';
  readonly isBreakScale?: boolean;
}

const SPRITE_SHEETS: Readonly<Record<SpriteVfxId, SpriteSheetSpec>> = {
  squire_slash: { url: squireSlashSheet, cols: 4, rows: 3, frameCount: 12, fps: 22, blendMode: 'screen', isBreakScale: true },
  squire_break: { url: squireBreakSheet, cols: 4, rows: 4, frameCount: 16, fps: 24, blendMode: 'normal', isBreakScale: true },
  ranger_volley: { url: rangerVolleySheet, cols: 4, rows: 3, frameCount: 12, fps: 24, blendMode: 'normal' },
  arcanist_bolt: { url: arcanistBoltSheet, cols: 4, rows: 3, frameCount: 12, fps: 24, blendMode: 'screen' },
  counter_guard: { url: counterGuardSheet, cols: 4, rows: 4, frameCount: 14, fps: 24, blendMode: 'normal' },
  acid_enchant: { url: acidEnchantSheet, cols: 4, rows: 4, frameCount: 14, fps: 24, blendMode: 'normal' },
  thorn_snare: { url: thornSnareSheet, cols: 4, rows: 4, frameCount: 16, fps: 24, blendMode: 'normal', isBreakScale: true },
  starlight_aegis: { url: starlightAegisSheet, cols: 4, rows: 4, frameCount: 14, fps: 24, blendMode: 'screen' },
  leyline_converge: { url: leylineConvergeSheet, cols: 4, rows: 4, frameCount: 14, fps: 24, blendMode: 'screen', isBreakScale: true },
  crimson_flurry: { url: crimsonFlurrySheet, cols: 4, rows: 4, frameCount: 14, fps: 24, blendMode: 'normal', isBreakScale: true },
  ironwall_charge: { url: ironwallChargeSheet, cols: 4, rows: 4, frameCount: 15, fps: 24, blendMode: 'normal', isBreakScale: true },
  starfall_salvo: { url: starfallSalvoSheet, cols: 4, rows: 4, frameCount: 13, fps: 24, blendMode: 'normal' },
  venom_barrage: { url: venomBarrageSheet, cols: 4, rows: 4, frameCount: 14, fps: 24, blendMode: 'normal' },
  leyline_turret: { url: leylineTurretSheet, cols: 4, rows: 4, frameCount: 14, fps: 24, blendMode: 'screen' },
  astral_meteor: { url: astralMeteorSheet, cols: 4, rows: 4, frameCount: 16, fps: 24, blendMode: 'screen', isBreakScale: true },
};

// Preload all 15 compact WebP sprite sheets once on module evaluation so first strike has zero frame lag.
if (typeof window !== 'undefined' && typeof Image !== 'undefined') {
  for (const spec of Object.values(SPRITE_SHEETS)) {
    const img = new Image();
    img.src = spec.url;
  }
}

export interface SpriteSheetVfxProps {
  readonly vfxId: SpriteVfxId;
  /** Change this value on every new impact to replay cleanly from frame 0. */
  readonly playKey: number | string;
}

/**
 * Lightweight 24fps Blender 5.3 WebP sprite-sheet impact player.
 * Steps CSS background-position directly via rAF ref mutation (zero per-frame React re-renders).
 */
export function SpriteSheetVfx({ vfxId, playKey }: SpriteSheetVfxProps) {
  const spriteRef = useRef<HTMLDivElement | null>(null);
  const spec = SPRITE_SHEETS[vfxId];

  useEffect(() => {
    const el = spriteRef.current;
    if (!el) return;

    const { cols, rows, frameCount, fps } = spec;
    const frameDurationMs = 1000 / fps;
    let startTime = 0;
    let lastFrame = -1;
    let rafId = 0;

    el.style.opacity = '1';
    el.style.backgroundPosition = '0% 0%';

    const tick = (now: number) => {
      if (startTime === 0) startTime = now;
      const frame = Math.floor((now - startTime) / frameDurationMs);
      if (frame >= frameCount) {
        el.style.opacity = '0';
        return;
      }
      if (frame !== lastFrame) {
        lastFrame = frame;
        const col = frame % cols;
        const row = Math.floor(frame / cols);
        const posX = cols > 1 ? (col / (cols - 1)) * 100 : 0;
        const posY = rows > 1 ? (row / (rows - 1)) * 100 : 0;
        el.style.backgroundPosition = `${posX}% ${posY}%`;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [spec, playKey]);

  const cls = [
    styles.sprite,
    spec.blendMode === 'screen' ? styles.spriteScreen : '',
    spec.isBreakScale ? styles.spriteBreak : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={styles.host} aria-hidden="true">
      <div
        ref={spriteRef}
        className={cls}
        style={{
          backgroundImage: `url(${spec.url})`,
          backgroundSize: `${spec.cols * 100}% ${spec.rows * 100}%`,
        }}
      />
    </div>
  );
}
