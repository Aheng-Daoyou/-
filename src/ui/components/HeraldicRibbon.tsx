import type { ReactNode } from 'react';

export interface FramelessActionItemProps {
  readonly icon?: ReactNode;
  readonly title: string;
  readonly meta?: string;
  readonly metaTone?: 'gold' | 'crimson' | 'forest';
  readonly highlightBadge?: string;
  readonly primary?: boolean;
  readonly disabled?: boolean;
  readonly onClick: () => void;
}

/**
 * 极净无框浮空行动项（Zero-Box Frameless Game Action）
 * 彻底去除背景色块框、圆圈底色与彩色药丸：
 * - 常态：纯衬线文字 + 极细线性图标 + 柔和自然文字微影，完全融入游戏场景原画
 * - 悬停：亮起金色菱形星芒 + 底部极细金线顺滑展开 + 轻盈微移
 */
export function FramelessActionItem({
  icon,
  title,
  meta,
  metaTone = 'gold',
  highlightBadge,
  primary = false,
  disabled = false,
  onClick,
}: FramelessActionItemProps) {
  return (
    <button
      type="button"
      className={`zen-action-item ${primary ? 'is-primary' : ''}`}
      disabled={disabled}
      onClick={onClick}
    >
      <span className="zen-action-main">
        <span className="zen-action-diamond" aria-hidden="true" />
        <strong className="zen-action-title">{title}</strong>
        {icon && (
          <span className="zen-action-icon" aria-hidden="true">
            {icon}
          </span>
        )}
      </span>
      {highlightBadge ? (
        <span className="v24-action-guide-note">
          <span>{highlightBadge}</span>
          <i className="v24-guide-dot" aria-hidden="true" />
        </span>
      ) : (
        meta && <span className={`zen-action-meta tone-${metaTone}`}>{meta}</span>
      )}
      <span className="zen-action-rule" aria-hidden="true" />
    </button>
  );
}
