import type { Asset } from "@/lib/assets/registry";

export function AssetTile({ tile, size = "md" }: { tile: Asset["tile"]; size?: "md" | "lg" }) {
  const box = size === "lg" ? "size-14 text-base rounded-card" : "size-11 text-sm rounded-button";
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center font-display font-extrabold ${box}`}
      style={{ backgroundColor: tile.bg, color: tile.fg }}
    >
      {tile.mark}
    </span>
  );
}
