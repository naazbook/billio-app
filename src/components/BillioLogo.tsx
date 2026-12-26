interface BillioLogoProps {
  size?: number;
  className?: string;
}

/**
 * Glossy minimal 3D white receipt icon (folded top-right corner,
 * three horizontal lines, serrated bottom edge) on matte obsidian #09090B.
 */
export function BillioLogo({ size = 64, className = '' }: BillioLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Billio logo"
    >
      <rect width="128" height="128" rx="28" fill="#09090B" />
      <rect
        x="1"
        y="1"
        width="126"
        height="126"
        rx="27"
        stroke="rgba(255,255,255,0.12)"
        strokeWidth="1.5"
      />
      <defs>
        <linearGradient id="bl-body" x1="39" y1="23" x2="89" y2="105" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="65%" stopColor="#F4F4F5" />
          <stop offset="100%" stopColor="#D4D4D8" />
        </linearGradient>
        <linearGradient id="bl-fold" x1="73" y1="23" x2="91" y2="41" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E4E4E7" />
          <stop offset="100%" stopColor="#A1A1AA" />
        </linearGradient>
      </defs>
      <path
        d="M39 30C39 26.134 42.134 23 46 23H73L91 41V99L84.5 104L78 99L71.5 104L65 99L58.5 104L52 99L45.5 104L39 99V30Z"
        fill="url(#bl-body)"
      />
      <path d="M73 23V36C73 38.761 75.239 41 78 41H91L73 23Z" fill="url(#bl-fold)" />
      <rect x="49" y="53" width="30" height="4.5" rx="2.25" fill="#09090B" />
      <rect x="49" y="64" width="24" height="4.5" rx="2.25" fill="#18181B" fillOpacity="0.72" />
      <rect x="49" y="75" width="17" height="4.5" rx="2.25" fill="#18181B" fillOpacity="0.45" />
    </svg>
  );
}
