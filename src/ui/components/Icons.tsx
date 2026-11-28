export function CloseIcon({ size = 14 }: { readonly size?: number }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M3.5 3.5L12.5 12.5M12.5 3.5L3.5 12.5"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function DebugArenaIcon({ size = 13 }: { readonly size?: number }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M3 13L11.5 4.5M9.5 3H13V6.5M4.5 9.5L6.5 11.5M2.5 11.5L4.5 13.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function HomeReturnIcon({ size = 14 }: { readonly size?: number }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M2.5 7.5L8 2.75L13.5 7.5M4.25 6.8V13H11.75V6.8M6.75 13V9.5H9.25V13"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function DebugSlidersIcon({ size = 13 }: { readonly size?: number }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M2.5 4.5H13.5M2.5 8H13.5M2.5 11.5H13.5"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <circle cx="5.5" cy="4.5" r="1.4" fill="currentColor" />
      <circle cx="10.5" cy="8" r="1.4" fill="currentColor" />
      <circle cx="6.5" cy="11.5" r="1.4" fill="currentColor" />
    </svg>
  );
}

export function SelectedStarIcon({ size = 13 }: { readonly size?: number }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M8 1.5L9.75 6.25L14.5 8L9.75 9.75L8 14.5L6.25 9.75L1.5 8L6.25 6.25L8 1.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function ClassEmblemIcon({
  classId,
  size = 15,
}: {
  readonly classId: string;
  readonly size?: number;
}) {
  switch (classId) {
    case 'class_ranger':
    case 'class_star_stalker':
    case 'class_verdant_warden':
      return (
        <svg
          viewBox="0 0 16 16"
          width={size}
          height={size}
          fill="none"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M4.5 2.5C9.5 4.2 9.5 11.8 4.5 13.5M4.5 2.5V13.5"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
          <path
            d="M2.5 8H13.5M10.8 5.5L13.5 8L10.8 10.5"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'class_arcanist':
    case 'class_leyline_artificer':
    case 'class_astral_archmage':
      return (
        <svg
          viewBox="0 0 16 16"
          width={size}
          height={size}
          fill="none"
          aria-hidden="true"
          focusable="false"
        >
          <circle cx="10" cy="5.5" r="3.2" stroke="currentColor" strokeWidth="1.3" />
          <path
            d="M10 1.4V3M10 8V9.6M5.9 5.5H7.5M12.5 5.5H14.1"
            stroke="currentColor"
            strokeWidth="1.1"
            strokeLinecap="round"
          />
          <path
            d="M2.8 13.5L7.6 8.3"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'class_vanguard_knight':
    case 'class_crimson_blademaster':
      return (
        <svg
          viewBox="0 0 16 16"
          width={size}
          height={size}
          fill="none"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M3.2 2.5H12.8V7.8C12.8 11.1 8 13.8 8 13.8C8 13.8 3.2 11.1 3.2 7.8V2.5Z"
            stroke="currentColor"
            strokeWidth="1.45"
            strokeLinejoin="round"
          />
          <path
            d="M8 2.8V13.4M3.5 6.8H12.5"
            stroke="currentColor"
            strokeWidth="1.15"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'class_squire':
    default:
      // class_squire: 长剑纹章
      return (
        <svg
          viewBox="0 0 16 16"
          width={size}
          height={size}
          fill="none"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M8 1.6L9.9 4.5V10H6.1V4.5L8 1.6Z"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
          <path
            d="M4.4 10H11.6M8 10V13.8M6.6 14H9.4"
            stroke="currentColor"
            strokeWidth="1.45"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}
