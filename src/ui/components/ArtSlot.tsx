import { useState, type ReactNode } from 'react';

export type ArtSlotVariant = 'portrait' | 'facility' | 'banner' | 'monster' | 'codex';

export interface ArtSlotProps {
  readonly variant: ArtSlotVariant;
  readonly artworkKey: string;
  readonly alt: string;
  /**
   * 预留给 public/assets/ 手绘插画的路径标记（方便后续替换）。
   */
  readonly assetPathHint: string;
  /**
   * 实际启用的图片地址；不传或加载失败时展示复古单色 SVG 纹章/剪影占位。
   */
  readonly src?: string;
  readonly className?: string;
  readonly overlay?: ReactNode;
}

/**
 * 后续往 public/assets/ 放入手绘插画后，在此登记 artworkKey -> '/assets/...' 即可自动替换为正式美术资源。
 */
const plates = import.meta.glob<string>('../art/plates/*.webp', {
  eager: true, import: 'default', query: '?url',
});
export const ART_ASSET_OVERRIDES: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(plates).map(([path, url]) => [path.split('/').pop()!.replace(/\.webp$/, ''), url]),
);

const icons = import.meta.glob<string>('../art/icons/*.webp', {
  eager: true, import: 'default', query: '?url',
});
export const ICON_ASSET_OVERRIDES: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(icons).map(([path, url]) => [path.split('/').pop()!.replace(/\.webp$/, ''), url]),
);

const ITEM_ICON_FALLBACK_MAP: Readonly<Record<string, string>> = {
  equip_starter_iron_blade: 'equip_red_iron_longsword',
  equip_starter_hunter_bow: 'equip_jackal_sinew_shortbow',
  equip_starter_astral_wand: 'equip_starmoss_oak_staff',
  equip_starter_traveler_tunic: 'equip_moss_shell_leather',
  equip_jackal_fang_talisman: 'equip_thorn_resonance_amulet',
  equip_crimson_red_iron_katana: 'equip_red_iron_longsword',
  equip_venom_thorn_longbow: 'equip_starfall_recurve',
  equip_lizard_scale_coat: 'equip_moss_shell_leather',
  equip_star_iron_robe: 'equip_frost_silk_cloak',
  equip_froststar_scepter: 'equip_leyline_conduit_staff',
  equip_glacier_bloodblade: 'equip_vanguard_starsteel_greatsword',
};

export function getItemIconUrl(itemId: string): string | undefined {
  return ICON_ASSET_OVERRIDES[itemId] ?? ICON_ASSET_OVERRIDES[ITEM_ICON_FALLBACK_MAP[itemId] ?? ''];
}

function renderFallbackSvg(variant: ArtSlotVariant, artworkKey: string): ReactNode {
  // === 1. 城镇 4 设施横幅纹章 ===
  if (variant === 'facility') {
    switch (artworkKey) {
      case 'guild':
        return (
          <svg viewBox="0 0 320 84" className="art-svg" aria-hidden="true">
            <defs>
              <linearGradient id="guildBg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#2c2217" />
                <stop offset="100%" stopColor="#1b150f" />
              </linearGradient>
            </defs>
            <rect width="320" height="84" fill="url(#guildBg)" />
            <path d="M0 72 Q160 56 320 72 L320 84 L0 84 Z" fill="rgba(202,163,90,0.08)" />
            <g stroke="#caa35a" strokeOpacity="0.45" fill="none">
              <circle cx="256" cy="42" r="28" strokeWidth="1.2" />
              <circle cx="256" cy="42" r="21" strokeDasharray="3 3" strokeWidth="1" />
              <path d="M256 10 L261 37 L288 42 L261 47 L256 74 L251 47 L224 42 L251 37 Z" fill="rgba(202,163,90,0.16)" strokeWidth="1.2" />
              <circle cx="256" cy="42" r="4" fill="#caa35a" fillOpacity="0.55" />
            </g>
            <g stroke="#8b6d3f" strokeOpacity="0.28" fill="none">
              <path d="M18 14 H190 M18 70 H210" strokeWidth="0.9" />
              <path d="M214 22 L222 14 M290 14 L298 22 M214 62 L222 70 M290 70 L298 62" strokeWidth="1" />
            </g>
          </svg>
        );
      case 'blacksmith':
        return (
          <svg viewBox="0 0 320 84" className="art-svg" aria-hidden="true">
            <rect width="320" height="84" fill="#231913" />
            <radialGradient id="forgeGlow" cx="80%" cy="60%" r="45%">
              <stop offset="0%" stopColor="rgba(217,107,39,0.28)" />
              <stop offset="100%" stopColor="rgba(217,107,39,0)" />
            </radialGradient>
            <rect width="320" height="84" fill="url(#forgeGlow)" />
            <g stroke="#caa35a" strokeOpacity="0.55" fill="rgba(202,163,90,0.14)" strokeWidth="1.3">
              {/* 铁砧轮廓 */}
              <path d="M222 44 H284 L296 36 H274 V30 H236 V38 L214 40 Z" />
              <path d="M238 44 L234 62 H276 L272 44 Z" />
              <rect x="226" y="62" width="58" height="6" rx="1" />
              {/* 锻锤 */}
              <path d="M242 26 L262 14 L268 22 L248 34 Z" fill="rgba(217,107,39,0.24)" />
              <path d="M258 26 L278 44" strokeWidth="2.2" strokeLinecap="round" />
            </g>
            <g fill="#f28c38" fillOpacity="0.65">
              <circle cx="232" cy="24" r="1.5" />
              <circle cx="244" cy="14" r="1.2" />
              <circle cx="278" cy="20" r="1.6" />
              <circle cx="288" cy="30" r="1.1" />
            </g>
          </svg>
        );
      case 'market':
        return (
          <svg viewBox="0 0 320 84" className="art-svg" aria-hidden="true">
            <rect width="320" height="84" fill="#241d14" />
            <path d="M0 70 H320" stroke="#8b6d3f" strokeOpacity="0.25" />
            <g stroke="#caa35a" strokeOpacity="0.55" fill="none" strokeWidth="1.3">
              {/* 金色天平 */}
              <path d="M256 16 V66 M240 66 H272 M226 26 H286" strokeLinecap="round" />
              <circle cx="256" cy="14" r="3" fill="rgba(202,163,90,0.3)" />
              <path d="M226 26 L218 46 H234 Z" fill="rgba(202,163,90,0.1)" />
              <path d="M215 46 Q226 55 237 46" fill="rgba(202,163,90,0.22)" />
              <path d="M286 26 L278 46 H294 Z" fill="rgba(202,163,90,0.1)" />
              <path d="M275 46 Q286 55 297 46" fill="rgba(202,163,90,0.22)" />
            </g>
          </svg>
        );
      default:
        // tavern
        return (
          <svg viewBox="0 0 320 84" className="art-svg" aria-hidden="true">
            <rect width="320" height="84" fill="#251b13" />
            <radialGradient id="tavernGlow" cx="78%" cy="45%" r="48%">
              <stop offset="0%" stopColor="rgba(232,184,96,0.22)" />
              <stop offset="100%" stopColor="rgba(232,184,96,0)" />
            </radialGradient>
            <rect width="320" height="84" fill="url(#tavernGlow)" />
            <g stroke="#caa35a" strokeOpacity="0.55" fill="rgba(202,163,90,0.14)" strokeWidth="1.3">
              {/* 麦酒木杯 + 断剑交叉 */}
              <path d="M224 66 L288 18" strokeWidth="1.6" />
              <path d="M276 18 L290 30" strokeWidth="1.4" />
              <rect x="242" y="26" width="26" height="36" rx="3" />
              <path d="M268 34 H276 C280 34 280 52 276 52 H268" fill="none" strokeWidth="1.6" />
              <path d="M240 26 C243 19 251 19 255 23 C259 18 267 20 270 26 Z" fill="rgba(239,229,212,0.22)" />
            </g>
          </svg>
        );
    }
  }

  // === 2. 野外区域/节点横幅剪影 ===
  if (variant === 'banner') {
    const isGorge = artworkKey.startsWith('gorge') || artworkKey === 'region_red_iron_gorge';
    if (isGorge) {
      return (
        <svg viewBox="0 0 420 96" className="art-svg" aria-hidden="true">
          <defs>
            <linearGradient id="gorgeSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2b1b15" />
              <stop offset="100%" stopColor="#18110d" />
            </linearGradient>
          </defs>
          <rect width="420" height="96" fill="url(#gorgeSky)" />
          {/* 远景赤铁峡谷岩壁 */}
          <path d="M0 96 L0 56 L48 34 L94 58 L142 22 L198 62 L248 28 L310 54 L366 18 L420 46 L420 96 Z" fill="rgba(168,74,45,0.2)" />
          <path d="M0 96 L0 70 L78 52 L162 76 L240 48 L328 72 L420 56 L420 96 Z" fill="rgba(202,163,90,0.12)" />
          {/* 矿坑木架与蒸汽纹理 */}
          <g stroke="#caa35a" strokeOpacity="0.45" fill="none" strokeWidth="1.4">
            <path d="M312 86 V42 H368 V86 M312 52 L324 42 M356 42 L368 52" />
            <path d="M268 74 C264 60 276 54 272 40 M284 70 C280 58 292 52 288 38" stroke="#d96b27" strokeOpacity="0.55" strokeDasharray="3 2" />
          </g>
          <g fill="#f28c38" fillOpacity="0.45">
            <circle cx="338" cy="64" r="2" />
            <circle cx="344" cy="58" r="1.4" />
            <circle cx="274" cy="30" r="1.5" />
          </g>
        </svg>
      );
    }

    // 青苔林道
    return (
      <svg viewBox="0 0 420 96" className="art-svg" aria-hidden="true">
        <defs>
          <linearGradient id="mossSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1b241d" />
            <stop offset="100%" stopColor="#15130f" />
          </linearGradient>
        </defs>
        <rect width="420" height="96" fill="url(#mossSky)" />
        {/* 远山与冷杉林剪影 */}
        <path d="M0 96 L0 64 Q105 42 210 62 T420 54 L420 96 Z" fill="rgba(79,138,104,0.18)" />
        <g fill="rgba(202,163,90,0.14)" stroke="#8b6d3f" strokeOpacity="0.32" strokeWidth="0.9">
          <path d="M250 86 L264 38 L278 86 Z" />
          <path d="M282 86 L300 26 L318 86 Z" />
          <path d="M322 86 L338 42 L354 86 Z" />
          <path d="M356 86 L376 30 L396 86 Z" />
        </g>
        {/* 星苔微光萤点 */}
        <g fill="#55d6be" fillOpacity="0.65">
          <circle cx="272" cy="54" r="1.6" />
          <circle cx="312" cy="40" r="1.3" />
          <circle cx="348" cy="62" r="1.8" />
          <circle cx="386" cy="46" r="1.2" />
        </g>
        <path d="M0 84 Q120 74 240 82 T420 78 L420 96 L0 96 Z" fill="rgba(202,163,90,0.09)" />
      </svg>
    );
  }

  // === 3. 角色职业纹章（1:1 头像槽） ===
  if (variant === 'portrait') {
    switch (artworkKey) {
      case 'class_ranger':
        return (
          <svg viewBox="0 0 64 64" className="art-svg" aria-hidden="true">
            <rect width="64" height="64" fill="#1d1812" />
            <circle cx="32" cy="32" r="24" fill="none" stroke="#8b6d3f" strokeOpacity="0.45" strokeWidth="1.2" />
            <g stroke="#d8b673" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              {/* 长弓与箭矢 */}
              <path d="M22 14 C38 20 38 44 22 50" />
              <path d="M22 14 L22 50" strokeWidth="1" strokeOpacity="0.6" />
              <path d="M16 32 H48 M42 26 L48 32 L42 38" />
              <path d="M16 32 L12 28 M16 32 L12 36" strokeWidth="1.3" />
            </g>
          </svg>
        );
      case 'class_arcanist':
        return (
          <svg viewBox="0 0 64 64" className="art-svg" aria-hidden="true">
            <rect width="64" height="64" fill="#181c1a" />
            <circle cx="32" cy="32" r="24" fill="none" stroke="#55d6be" strokeOpacity="0.38" strokeWidth="1.2" />
            <g stroke="#caa35a" fill="none" strokeWidth="1.6" strokeLinecap="round">
              {/* 星素法杖与星环 */}
              <path d="M20 50 L40 24" strokeWidth="2" />
              <circle cx="42" cy="20" r="8" stroke="#55d6be" strokeOpacity="0.85" />
              <path d="M42 10 L44 18 L52 20 L44 22 L42 30 L40 22 L32 20 L40 18 Z" fill="rgba(85,214,190,0.35)" stroke="#55d6be" strokeWidth="1" />
            </g>
          </svg>
        );
      case 'class_vanguard_knight':
        return (
          <svg viewBox="0 0 64 64" className="art-svg" aria-hidden="true">
            <rect width="64" height="64" fill="#211813" />
            <circle cx="32" cy="32" r="24" fill="none" stroke="#caa35a" strokeOpacity="0.5" strokeWidth="1.2" />
            <g stroke="#e8c77b" fill="rgba(202,163,90,0.16)" strokeWidth="1.7" strokeLinejoin="round">
              <path d="M20 16 H44 V34 C44 43 32 50 32 50 C32 50 20 43 20 34 Z" />
              <path d="M32 16 V50 M20 30 H44" strokeWidth="1.2" />
            </g>
          </svg>
        );
      case 'class_squire':
      default:
        // class_squire: 剑盾纹章（独立长剑与盾牌，区分于林地游侠弓箭）
        return (
          <svg viewBox="0 0 64 64" className="art-svg" aria-hidden="true">
            <rect width="64" height="64" fill="#201812" />
            <circle cx="32" cy="32" r="24" fill="none" stroke="#8b6d3f" strokeOpacity="0.45" strokeWidth="1.2" />
            <g strokeLinecap="round" strokeLinejoin="round">
              {/* 背后盾牌轮廓 */}
              <path
                d="M19 20 L32 16 L45 20 V33 C45 41.5 32 48 32 48 C32 48 19 41.5 19 33 Z"
                fill="rgba(202,163,90,0.14)"
                stroke="#b89252"
                strokeWidth="1.5"
              />
              <path
                d="M23 23 L32 20.2 L41 23 V32.5 C41 38.2 32 43.2 32 43.2 C32 43.2 23 38.2 23 32.5 Z"
                fill="none"
                stroke="#8b6d3f"
                strokeOpacity="0.45"
                strokeWidth="1"
              />
              {/* 竖直双刃长剑 */}
              <path
                d="M32 10 L35.5 16.5 L34.6 38.5 H29.4 L28.5 16.5 Z"
                fill="rgba(232,199,123,0.28)"
                stroke="#e8c77b"
                strokeWidth="1.5"
              />
              <path d="M32 15 V37.5" stroke="#e8c77b" strokeOpacity="0.75" strokeWidth="1" />
              {/* 护手、剑柄与配重球 */}
              <rect
                x="23"
                y="38.5"
                width="18"
                height="3.2"
                rx="1.4"
                fill="rgba(232,199,123,0.34)"
                stroke="#e8c77b"
                strokeWidth="1.35"
              />
              <path d="M32 42 V49.5" stroke="#e8c77b" strokeWidth="2.4" />
              <circle
                cx="32"
                cy="51.8"
                r="2.4"
                fill="rgba(232,199,123,0.45)"
                stroke="#e8c77b"
                strokeWidth="1.3"
              />
            </g>
          </svg>
        );
    }
  }

  // === 4. 魔物战斗卡 / 生态图鉴剪影 ===
  switch (artworkKey) {
    case 'mon_moss_beetle':
      return (
        <svg viewBox="0 0 64 64" className="art-svg" aria-hidden="true">
          <rect width="64" height="64" fill="#1c1b14" />
          <g stroke="#caa35a" fill="rgba(116,154,96,0.22)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <ellipse cx="32" cy="36" rx="15" ry="11" />
            <path d="M22 31 C26 24 38 24 42 31" />
            <path d="M32 25 V47" strokeWidth="1.1" />
            <path d="M24 26 L18 16 L24 20 M40 26 L46 16 L40 20" fill="none" />
            <path d="M17 34 L11 32 M17 40 L11 43 M47 34 L53 32 M47 40 L53 43" fill="none" />
          </g>
        </svg>
      );
    case 'mon_rock_hare':
      return (
        <svg viewBox="0 0 64 64" className="art-svg" aria-hidden="true">
          <rect width="64" height="64" fill="#1f1913" />
          <g stroke="#e0c07c" fill="rgba(202,163,90,0.18)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            {/* 长耳疾跃剪影 */}
            <path d="M24 27 L19 11 L28 22 M31 24 L31 10 L37 22" />
            <ellipse cx="33" cy="36" rx="13" ry="9" />
            <circle cx="43" cy="30" r="5" />
            <path d="M12 42 H20 M10 36 H17" stroke="#55d6be" strokeOpacity="0.6" strokeWidth="1.2" />
            <path d="M24 44 L18 51 M39 43 L47 50" fill="none" />
          </g>
        </svg>
      );
    case 'mon_grey_jackal':
      return (
        <svg viewBox="0 0 64 64" className="art-svg" aria-hidden="true">
          <rect width="64" height="64" fill="#211713" />
          <g stroke="#d8a566" fill="rgba(180,96,60,0.2)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            {/* 豺狼利耳尖吻侧影 */}
            <path d="M18 46 L22 24 L26 14 L32 24 L39 14 L42 26 L51 33 L45 39 L40 38 L37 48 Z" />
            <circle cx="38" cy="30" r="1.4" fill="#f28c38" stroke="none" />
          </g>
        </svg>
      );
    case 'mon_thorn_stag':
      return (
        <svg viewBox="0 0 64 64" className="art-svg" aria-hidden="true">
          <rect width="64" height="64" fill="#18201b" />
          <g stroke="#caa35a" fill="rgba(85,214,190,0.16)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            {/* 棘角古鹿 */}
            <path d="M26 26 C20 18 14 17 11 11 M18 19 L14 24 M22 18 L24 11" fill="none" />
            <path d="M38 26 C44 18 50 17 53 11 M46 19 L50 24 M42 18 L40 11" fill="none" />
            <path d="M25 28 L32 24 L39 28 L37 46 L32 52 L27 46 Z" />
            <circle cx="32" cy="18" r="2.2" fill="#55d6be" stroke="none" />
          </g>
        </svg>
      );
    case 'mon_ore_mole':
      return (
        <svg viewBox="0 0 64 64" className="art-svg" aria-hidden="true">
          <rect width="64" height="64" fill="#201813" />
          <g stroke="#caa35a" fill="rgba(202,163,90,0.18)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            {/* 钻地矿爪 */}
            <path d="M14 48 Q32 38 50 48" fill="none" strokeOpacity="0.6" />
            <path d="M20 44 C20 26 44 26 44 44 Z" />
            <path d="M18 44 L12 38 M22 45 L16 48 M46 44 L52 38 M42 45 L48 48" fill="none" />
            <polygon points="32,14 37,22 27,22" fill="rgba(217,107,39,0.35)" />
          </g>
        </svg>
      );
    case 'mon_red_claw_lizard':
      return (
        <svg viewBox="0 0 64 64" className="art-svg" aria-hidden="true">
          <rect width="64" height="64" fill="#231612" />
          <g stroke="#e09a56" fill="rgba(201,70,61,0.22)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            {/* 岩蜥鳞脊与酸滴 */}
            <path d="M14 46 C22 24 38 22 50 32 L44 38 L50 42 C40 46 26 48 14 46 Z" />
            <path d="M24 27 L27 20 L31 25 L35 19 L38 25" fill="none" />
            <circle cx="48" cy="48" r="2.2" fill="#55d6be" stroke="none" />
          </g>
        </svg>
      );
    case 'mon_ironclad_bear':
      return (
        <svg viewBox="0 0 64 64" className="art-svg" aria-hidden="true">
          <rect width="64" height="64" fill="#251511" />
          <g stroke="#e8c77b" fill="rgba(217,107,39,0.22)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            {/* 铁甲岩熊重甲轮廓 */}
            <path d="M14 50 L17 28 L23 18 L28 22 H36 L41 18 L47 28 L50 50 Z" />
            <path d="M17 32 L32 38 L47 32 M22 44 H42" fill="none" />
            <circle cx="26" cy="28" r="1.6" fill="#f28c38" stroke="none" />
            <circle cx="38" cy="28" r="1.6" fill="#f28c38" stroke="none" />
          </g>
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 64 64" className="art-svg" aria-hidden="true">
          <rect width="64" height="64" fill="#1d1711" />
          <circle cx="32" cy="32" r="21" fill="none" stroke="#8b6d3f" strokeDasharray="3 3" strokeOpacity="0.45" />
          <text
            x="32"
            y="38"
            textAnchor="middle"
            fill="#8b6d3f"
            fontSize="20"
            fontFamily="serif"
            fontWeight="700"
          >
            ?
          </text>
        </svg>
      );
  }
}

export default function ArtSlot({
  variant,
  artworkKey,
  alt,
  assetPathHint,
  src,
  className = '',
  overlay,
}: ArtSlotProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const resolvedSrc = src ?? ART_ASSET_OVERRIDES[artworkKey];
  const showImage = Boolean(resolvedSrc) && !imgFailed;

  return (
    <div
      className={`art-slot art-slot-${variant} ${className}`.trim()}
      data-asset-slot={assetPathHint}
      title={alt}
    >
      {showImage ? (
        <img
          src={resolvedSrc}
          alt={alt}
          className="art-slot-img"
          onError={() => setImgFailed(true)}
        />
      ) : (
        renderFallbackSvg(variant, artworkKey)
      )}
      {overlay && <div className="art-slot-overlay">{overlay}</div>}
    </div>
  );
}
