import { useEffect, useRef } from 'react';
import { useUiSettingsStore } from '../settings/uiSettingsStore.ts';

export type AmbientPreset = 'title' | 'hero' | 'town' | 'forge' | 'moss' | 'gorge' | 'combat';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vRot: number;
  alpha: number;
  phase: number;
  kind: 'shard' | 'petal' | 'spore' | 'ember';
  color: string;
}

function buildPalette(preset: AmbientPreset): {
  count: number;
  spawn: (w: number, h: number, initial: boolean) => Particle;
} {
  switch (preset) {
    case 'title':
      // Gentle sunlit golden dust motes & warm drifting hearth embers along the castle wall
      return {
        count: 30,
        spawn: (w, h, initial) => {
          const isSpark = Math.random() < 0.45;
          return {
            x: initial ? Math.random() * w : w * (0.25 + Math.random() * 0.72),
            y: initial ? Math.random() * h : h + 16,
            vx: 0.22 + Math.random() * 0.34,
            vy: -(0.22 + Math.random() * 0.48),
            size: isSpark ? 2.0 + Math.random() * 2.6 : 1.8 + Math.random() * 2.8,
            rot: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 0.012,
            alpha: isSpark ? 0.36 + Math.random() * 0.38 : 0.22 + Math.random() * 0.28,
            phase: Math.random() * Math.PI * 2,
            kind: isSpark ? 'ember' : 'spore',
            color: isSpark ? '#ffbe6b' : '#f7e5b4',
          };
        },
      };
    case 'hero':
      // 母图力线：从左中上向右下方舒展的硬形晶片切面 + 细小酒绯花瓣
      return {
        count: 26,
        spawn: (w, h, initial) => {
          const isShard = Math.random() < 0.52;
          const colors = isShard
            ? ['#942343', '#30282E', '#B54463', '#65516E']
            : ['#942343', '#C23B5E', '#7A1C37'];
          return {
            x: initial ? Math.random() * w : Math.random() * w * 0.85,
            y: initial ? Math.random() * h : -20 - Math.random() * 60,
            vx: 0.18 + Math.random() * 0.34,
            vy: 0.25 + Math.random() * 0.48,
            size: isShard ? 4 + Math.random() * 6.5 : 3.5 + Math.random() * 5,
            rot: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 0.014,
            alpha: isShard ? 0.22 + Math.random() * 0.36 : 0.28 + Math.random() * 0.42,
            phase: Math.random() * Math.PI * 2,
            kind: isShard ? 'shard' : 'petal',
            color: colors[Math.floor(Math.random() * colors.length)],
          };
        },
      };
    case 'forge':
      return {
        count: 22,
        spawn: (w, h, initial) => ({
          x: Math.random() * w,
          y: initial ? Math.random() * h : h + 12,
          vx: (Math.random() - 0.35) * 0.35,
          vy: -(0.45 + Math.random() * 0.85),
          size: 2 + Math.random() * 3.5,
          rot: Math.random() * Math.PI,
          vRot: 0.02,
          alpha: 0.35 + Math.random() * 0.45,
          phase: Math.random() * Math.PI * 2,
          kind: 'ember',
          color: Math.random() < 0.6 ? '#942343' : '#C95A3C',
        }),
      };
    case 'moss':
      return {
        count: 20,
        spawn: (w, h, initial) => ({
          x: Math.random() * w,
          y: initial ? Math.random() * h : h * (0.3 + Math.random() * 0.7),
          vx: (Math.random() - 0.5) * 0.22,
          vy: -(0.12 + Math.random() * 0.28),
          size: 2.2 + Math.random() * 3.8,
          rot: 0,
          vRot: 0,
          alpha: 0.24 + Math.random() * 0.38,
          phase: Math.random() * Math.PI * 2,
          kind: 'spore',
          color: Math.random() < 0.55 ? '#65516E' : '#426452',
        }),
      };
    case 'gorge':
    case 'combat':
      return {
        count: preset === 'combat' ? 18 : 20,
        spawn: (w, h, initial) => ({
          x: Math.random() * w,
          y: initial ? Math.random() * h : h + 10,
          vx: 0.12 + Math.random() * 0.28,
          vy: -(0.28 + Math.random() * 0.55),
          size: 3 + Math.random() * 4.5,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.018,
          alpha: 0.22 + Math.random() * 0.34,
          phase: Math.random() * Math.PI * 2,
          kind: 'shard',
          color: Math.random() < 0.7 ? '#942343' : '#30282E',
        }),
      };
    case 'town':
    default:
      return {
        count: 16,
        spawn: (w, h, initial) => ({
          x: Math.random() * w,
          y: initial ? Math.random() * h : -12,
          vx: 0.15 + Math.random() * 0.26,
          vy: 0.2 + Math.random() * 0.35,
          size: 3 + Math.random() * 4.2,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.012,
          alpha: 0.2 + Math.random() * 0.32,
          phase: Math.random() * Math.PI * 2,
          kind: 'petal',
          color: Math.random() < 0.75 ? '#942343' : '#65516E',
        }),
      };
  }
}

export default function AmbientCanvasFX({
  preset,
  className = '',
}: {
  readonly preset: AmbientPreset;
  readonly className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const motionLevel = useUiSettingsStore((s) => s.motionLevel);
  const particlesEnabled = useUiSettingsStore((s) => s.particlesEnabled);

  useEffect(() => {
    if (motionLevel === 'off' || !particlesEnabled) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let rafId = 0;
    let tick = 0;

    const cfg = buildPalette(preset);
    const count = motionLevel === 'subtle' ? Math.max(6, Math.floor(cfg.count * 0.45)) : cfg.count;
    const speedMul = motionLevel === 'subtle' ? 0.55 : 1;
    let particles: Particle[] = [];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (particles.length === 0) {
        particles = Array.from({ length: count }, () => cfg.spawn(width, height, true));
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const render = () => {
      tick += 0.016 * speedMul;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += (p.vx + Math.sin(tick + p.phase) * 0.14) * speedMul;
        p.y += p.vy * speedMul;
        p.rot += p.vRot * speedMul;

        const outBottom = p.vy > 0 && p.y > height + 24;
        const outTop = p.vy < 0 && p.y < -24;
        const outSide = p.x > width + 32 || p.x < -32;
        if (outBottom || outTop || outSide) {
          particles[i] = cfg.spawn(width, height, false);
          continue;
        }

        const breath = 0.72 + 0.28 * Math.sin(tick * 1.8 + p.phase);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = p.alpha * breath;
        ctx.fillStyle = p.color;

        if (p.kind === 'shard') {
          // 硬形：菱形切面晶片
          ctx.beginPath();
          ctx.moveTo(0, -p.size * 1.25);
          ctx.lineTo(p.size * 0.62, -p.size * 0.12);
          ctx.lineTo(0, p.size * 1.25);
          ctx.lineTo(-p.size * 0.52, p.size * 0.18);
          ctx.closePath();
          ctx.fill();
        } else if (p.kind === 'petal') {
          // 软形：细弯绯色花瓣丝
          ctx.beginPath();
          ctx.moveTo(-p.size, 0);
          ctx.quadraticCurveTo(0, -p.size * 0.65, p.size * 1.15, 0);
          ctx.quadraticCurveTo(0, p.size * 0.45, -p.size, 0);
          ctx.closePath();
          ctx.fill();
        } else if (p.kind === 'ember') {
          ctx.beginPath();
          ctx.moveTo(0, -p.size);
          ctx.lineTo(p.size * 0.55, 0);
          ctx.lineTo(0, p.size);
          ctx.lineTo(-p.size * 0.55, 0);
          ctx.closePath();
          ctx.fill();
        } else {
          // 星苔微光孢子
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [preset, motionLevel, particlesEnabled]);

  if (motionLevel === 'off' || !particlesEnabled) return null;

  return <canvas ref={canvasRef} className={`ambient-fx-canvas ${className}`.trim()} aria-hidden="true" />;
}
