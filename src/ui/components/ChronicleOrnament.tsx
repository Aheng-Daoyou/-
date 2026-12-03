import { useEffect, useId, useRef, type ReactNode } from 'react';
import { CloseIcon } from './Icons.tsx';

/**
 * 古典星环纹章（复古锻金 × 暗酒红火漆）
 */
export function AstralSeal({ size = 34 }: { readonly size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className="astral-seal-svg"
    >
      <circle cx="24" cy="24" r="20" stroke="#d4b16a" strokeOpacity="0.72" strokeWidth="1.1" />
      <circle cx="24" cy="24" r="15.5" stroke="#c8a256" strokeOpacity="0.38" strokeWidth="0.8" strokeDasharray="3 3" />
      <path d="M24 3V45M3 24H45" stroke="#c8a256" strokeOpacity="0.28" strokeWidth="0.8" />
      <path
        d="M24 6L27.6 20.4L42 24L27.6 27.6L24 42L20.4 27.6L6 24L20.4 20.4Z"
        fill="#221914"
        stroke="#e5c882"
        strokeWidth="1.25"
      />
      <path
        d="M24 6V24L20.4 20.4ZM42 24H24L27.6 20.4ZM24 42V24L27.6 27.6ZM6 24H24L20.4 27.6Z"
        fill="#8e2838"
      />
      <circle cx="24" cy="24" r="2.5" fill="#f3dfb0" />
    </svg>
  );
}

/**
 * 定制古典西幻设施与导航 SVG 纹章（彻底取代 Emoji 与生硬 Web 字母标签）
 */
export function MedievalGlyph({
  kind,
  size = 18,
}: {
  readonly kind:
    | 'guild'
    | 'blacksmith'
    | 'market'
    | 'tavern'
    | 'map'
    | 'bag'
    | 'codex'
    | 'log'
    | 'sun'
    | 'coin'
    | 'sword'
    | 'lock'
    | 'unlock'
    | 'sparkle'
    | 'chest'
    | 'volume'
    | 'mute'
    | 'hammer';
  readonly size?: number;
}) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.65,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };

  switch (kind) {
    case 'guild':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" strokeOpacity="0.55" />
          <path d="M12 3.5L14 10L20.5 12L14 14L12 20.5L10 14L3.5 12L10 10Z" fill="currentColor" fillOpacity="0.18" />
        </svg>
      );
    case 'blacksmith':
      return (
        <svg {...common}>
          <path d="M4 13h15l2-3h-6V8H7v3l-3 1z" fill="currentColor" fillOpacity="0.16" />
          <path d="M8 13l-1.5 5h11L16 13M6 18h12" />
          <path d="M12 4l4 3" />
        </svg>
      );
    case 'market':
      return (
        <svg {...common}>
          <path d="M12 4v15M8 19h8M5 8h14" />
          <path d="M5 8l-2 5h4l-2-5zM19 8l-2 5h4l-2-5z" fill="currentColor" fillOpacity="0.16" />
          <path d="M3 13a2.5 2.5 0 0 0 4 0M17 13a2.5 2.5 0 0 0 4 0" />
        </svg>
      );
    case 'tavern':
      return (
        <svg {...common}>
          <rect x="6" y="7" width="9" height="12" rx="1.5" fill="currentColor" fillOpacity="0.16" />
          <path d="M15 9h2.5a2 2 0 0 1 0 5H15" />
          <path d="M6 7c1-2.2 3-2.5 4.5-1.2C12 4.5 14.5 5 15 7" />
        </svg>
      );
    case 'map':
      return (
        <svg {...common}>
          <path d="M3 6.5L9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20V6.5z" fill="currentColor" fillOpacity="0.14" />
          <path d="M9 4v13.5M15 6.5V20" />
        </svg>
      );
    case 'bag':
      return (
        <svg {...common}>
          <path d="M6 9h12l1 10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L6 9z" fill="currentColor" fillOpacity="0.16" />
          <path d="M9 9V6.5a3 3 0 0 1 6 0V9M10 13h4" />
        </svg>
      );
    case 'codex':
      return (
        <svg {...common}>
          <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22V5.5z" fill="currentColor" fillOpacity="0.14" />
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20M9 8h6M9 12h4" />
        </svg>
      );
    case 'log':
      return (
        <svg {...common}>
          <path d="M18 4c-5 1-9 5-11 11l-3 5 5-3c6-2 10-6 11-11l-2-2z" fill="currentColor" fillOpacity="0.16" />
          <path d="M11 13l-4 4" />
        </svg>
      );
    case 'sun':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="4" fill="currentColor" fillOpacity="0.2" />
          <path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8" />
        </svg>
      );
    case 'coin':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8" fill="currentColor" fillOpacity="0.18" />
          <path d="M12 7.5L14.5 12L12 16.5L9.5 12Z" />
        </svg>
      );
    case 'lock':
      return (
        <svg {...common}>
          <rect x="5" y="11" width="14" height="10" rx="1.5" fill="currentColor" fillOpacity="0.16" />
          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          <circle cx="12" cy="16" r="1.2" fill="currentColor" />
        </svg>
      );
    case 'unlock':
      return (
        <svg {...common}>
          <rect x="5" y="11" width="14" height="10" rx="1.5" fill="currentColor" fillOpacity="0.12" />
          <path d="M8 11V8a4 4 0 0 1 7.6-1.6" />
        </svg>
      );
    case 'sparkle':
      return (
        <svg {...common}>
          <path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2Z" fill="currentColor" fillOpacity="0.18" />
        </svg>
      );
    case 'chest':
      return (
        <svg {...common}>
          <rect x="3" y="8" width="18" height="12" rx="1.5" fill="currentColor" fillOpacity="0.16" />
          <path d="M3 12h18M9 12v3h6v-3M5 8l1.5-3h11L19 8" />
        </svg>
      );
    case 'volume':
      return (
        <svg {...common}>
          <path d="M5 9.5h3.5L13 5.5v13l-4.5-4H5z" fill="currentColor" fillOpacity="0.18" />
          <path d="M16.5 9a4.5 4.5 0 0 1 0 6M19 6.8a7.5 7.5 0 0 1 0 10.4" />
        </svg>
      );
    case 'mute':
      return (
        <svg {...common}>
          <path d="M5 9.5h3.5L13 5.5v13l-4.5-4H5z" fill="currentColor" fillOpacity="0.12" />
          <path d="M16.5 9.5l4 5M20.5 9.5l-4 5" />
        </svg>
      );
    case 'hammer':
      return (
        <svg {...common}>
          <path d="M14 4l6 6-3 3-6-6 3-3z" fill="currentColor" fillOpacity="0.18" />
          <path d="M12.5 8.5L5 16l3 3 7.5-7.5" />
        </svg>
      );
    case 'sword':
    default:
      return (
        <svg {...common}>
          <path d="M19 4l-9.5 9.5M14 4h5v5" />
          <path d="M6.5 11.5l6 6M5 19l3.5-3.5" />
        </svg>
      );
  }
}

/**
 * 古典星轨衬底（用于建档页与角色画框背景）
 */
export function AstralOrbitRig({ className = '' }: { readonly className?: string }) {
  return (
    <svg
      viewBox="0 0 900 900"
      fill="none"
      aria-hidden="true"
      className={`astral-orbit-rig ${className}`.trim()}
      style={{ width: '100%', height: '100%', pointerEvents: 'none' }}
    >
      <g stroke="rgba(212, 177, 106, 0.28)" strokeWidth="1.1">
        <circle cx="450" cy="450" r="320" strokeDasharray="360 60 160 90" />
        <circle cx="450" cy="450" r="245" stroke="rgba(166, 56, 72, 0.36)" strokeDasharray="220 70 130 60" />
        <circle cx="450" cy="450" r="185" stroke="rgba(243, 234, 216, 0.16)" strokeDasharray="4 8" />
        <line x1="450" y1="60" x2="450" y2="840" strokeOpacity="0.16" />
        <line x1="60" y1="450" x2="840" y2="450" strokeOpacity="0.16" />
      </g>
      <rect x="444" y="124" width="12" height="12" transform="rotate(45 450 130)" fill="#d4b16a" />
      <rect x="688" y="444" width="10" height="10" transform="rotate(45 693 449)" fill="#a83648" />
    </svg>
  );
}

/**
 * 敌方岩甲层数可视化菱形晶体
 */
export function ArmorCrystalRow({
  stacks,
  maxDisplay = 4,
  brokenTurns = 0,
  previewBreakCount = 0,
  willTriggerBreak = false,
}: {
  readonly stacks: number;
  readonly maxDisplay?: number;
  readonly brokenTurns?: number;
  readonly previewBreakCount?: number;
  readonly willTriggerBreak?: boolean;
}) {
  const slots = Math.max(maxDisplay, stacks);
  if (slots <= 0 && brokenTurns <= 0) return null;

  const crackStartIdx = Math.max(0, stacks - Math.max(0, previewBreakCount));

  return (
    <div className="armor-crystal-row" aria-label={`敌方岩甲 ${stacks} 层`}>
      <span style={{ fontSize: '0.72rem', fontFamily: 'var(--font-serif)', letterSpacing: '0.08em', color: 'var(--gold-accent)' }}>
        {brokenTurns > 0
          ? `破防受创（承伤+35% · 余${brokenTurns}回合）`
          : previewBreakCount > 0 && stacks > 0
            ? `重岩护甲 · ${stacks} 层（预计削 -${Math.min(stacks, previewBreakCount)}${willTriggerBreak ? ' → 破防!' : ''}）`
            : `重岩护甲 · ${stacks} 层`}
      </span>
      <div className="armor-crystal-pips">
        {Array.from({ length: Math.max(slots, 1) }, (_, idx) => {
          const isBroken = idx >= stacks || brokenTurns > 0;
          const isPreviewCrack =
            !isBroken && previewBreakCount > 0 && idx >= crackStartIdx && idx < stacks;
          return (
            <span
              key={idx}
              className={`armor-crystal-pip ${isBroken ? 'broken' : ''} ${
                isPreviewCrack ? `is-preview-crack ${willTriggerBreak ? 'is-will-break' : ''}` : ''
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}

/**
 * 古典胡桃木鎏金雕花卷轴浮层（支持 ESC 关闭与焦点管理）
 */
export function EditorialDrawer({
  indexCode,
  title,
  subtitle,
  wide = false,
  dismissible = true,
  onClose,
  children,
}: {
  readonly indexCode: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly wide?: boolean;
  readonly dismissible?: boolean;
  readonly onClose: () => void;
  readonly children: ReactNode;
}) {
  const titleId = useId();
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (dismissible) {
      closeBtnRef.current?.focus();
    }
    const onKey = (e: KeyboardEvent) => {
      if (dismissible && e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dismissible, onClose]);

  return (
    <div
      className="editorial-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (dismissible && e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`editorial-drawer ${wide ? 'wide' : ''}`}>
        <span className="tome-corner tl" aria-hidden="true" />
        <span className="tome-corner tr" aria-hidden="true" />
        <span className="tome-corner bl" aria-hidden="true" />
        <span className="tome-corner br" aria-hidden="true" />
        <div className="editorial-drawer-head">
          <div>
            <span className="kicker-tag">{indexCode}</span>
            <h2 id={titleId}>{title}</h2>
            {subtitle && <p className="editorial-drawer-subtitle">{subtitle}</p>}
          </div>
          {dismissible && (
            <button
              ref={closeBtnRef}
              type="button"
              className="btn-ink-line sm tome-close-btn"
              onClick={onClose}
              aria-label="关闭窗口"
            >
              <CloseIcon size={14} />
              <span>合上卷册</span>
            </button>
          )}
        </div>
        <div className="tome-ornament-rule" aria-hidden="true">
          <span className="tome-rule-diamond" />
        </div>
        <div className="editorial-drawer-body">{children}</div>
      </div>
    </div>
  );
}
