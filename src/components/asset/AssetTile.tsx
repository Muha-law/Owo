import type { Asset } from "@/lib/assets/registry";

// Sizes from docs/design: sm 34px (desktop table), row 40px (lists, welcome), md 44px (Explore), lg 56px (asset header).
const SIZES = {
  sm: "size-[34px] rounded-[10px] text-xs",
  row: "size-10 rounded-xl text-sm",
  md: "size-11 rounded-button text-sm",
  lg: "size-14 rounded-card text-base",
} as const;

export function AssetTile({ tile, size = "md" }: { tile: Asset["tile"]; size?: keyof typeof SIZES }) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center font-display font-extrabold ${SIZES[size]}`}
      style={{ backgroundColor: tile.bg, color: tile.fg }}
    >
      {tile.mark}
    </span>
  );
}
