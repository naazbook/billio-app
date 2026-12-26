/**
 * Delicate concentric hairline arcs curving off the top-right corner
 * of Billio's emerald-obsidian cards (matches updated Figma visual system).
 * Pure SVG — zero blur cost, 60fps safe.
 */
export function ObsidianArcs() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 320 220"
      fill="none"
      className="pointer-events-none absolute right-0 top-0 h-52 w-72 select-none opacity-80"
    >
      <circle cx="290" cy="18" r="92" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
      <circle cx="290" cy="18" r="136" stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
      <circle cx="290" cy="18" r="180" stroke="rgba(34,197,94,0.07)" strokeWidth="1" />
      <circle cx="290" cy="18" r="224" stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
    </svg>
  );
}
