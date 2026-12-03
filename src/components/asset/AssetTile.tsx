"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import type { Asset } from "@/lib/assets/registry";

// Sizes from docs/design: sm 34px (desktop table), row 40px (lists, welcome), md 44px (Explore), lg 56px (asset header).
const SIZES = {
  sm: { px: 34, className: "size-[34px] rounded-[10px] text-xs" },
  row: { px: 40, className: "size-10 rounded-xl text-sm" },
  md: { px: 44, className: "size-11 rounded-button text-sm" },
  lg: { px: 56, className: "size-14 rounded-card text-base" },
} as const;

/** One request per page load for every tile: assetId → CoinGecko logo URL (empty when unavailable). */
let imagesPromise: Promise<Record<string, string>> | null = null;
const loadImages = () =>
  (imagesPromise ??= fetch("/api/assets/images")
    .then((r) => (r.ok ? r.json() : { images: {} }))
    .then((j: { images?: Record<string, string> }) => j.images ?? {})
    .catch((): Record<string, string> => ({})));

/** CoinGecko's logo for the asset; the coloured letter tile while it loads, or if it's missing or fails. */
export function AssetTile({ asset, size = "md" }: { asset: Pick<Asset, "id" | "name" | "tile">; size?: keyof typeof SIZES }) {
  const { px, className } = SIZES[size];
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void loadImages().then((images) => !cancelled && setSrc(images[asset.id] ?? null));
    return () => {
      cancelled = true;
    };
  }, [asset.id]);

  const showImage = src && !failed;
  // The letter tile stays underneath until the logo has painted (logos can have transparent corners, so it's
  // removed then rather than left behind).
  return (
    <span
      aria-hidden="true"
      className={`relative flex shrink-0 items-center justify-center overflow-hidden font-display font-extrabold ${className}`}
      style={loaded ? undefined : { backgroundColor: asset.tile.bg, color: asset.tile.fg }}
    >
      {!loaded && asset.tile.mark}
      {showImage && (
        <Image
          src={src}
          alt=""
          width={px}
          height={px}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`absolute inset-0 size-full object-cover ${loaded ? "" : "opacity-0"}`}
        />
      )}
    </span>
  );
}
