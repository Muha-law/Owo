"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import type { Asset } from "@/lib/assets/registry";

// Sizes from Owo App.dc.html: sm 32px (holdings table, trade rail), row 36px (lists), md 36px (Explore), lg 44px (asset header).
const SIZES = {
  xs: { px: 24, className: "size-6 rounded-md text-[10px]" }, // headers and inline mentions (trade, Earn, alerts, recap)
  sm: { px: 32, className: "size-8 rounded-lg text-[11px]" },
  row: { px: 36, className: "size-9 rounded-[9px] text-[11px]" },
  md: { px: 36, className: "size-9 rounded-[9px] text-[11px]" },
  card: { px: 40, className: "size-10 rounded-[11px] text-[13px]" }, // Welcome showcase cards
  lg: { px: 44, className: "size-11 rounded-[11px] text-[13px]" },
} as const;

/** One request per page load for every tile: assetId → CoinGecko logo URL (empty when unavailable). */
let imagesPromise: Promise<Record<string, string>> | null = null;
const loadImages = () =>
  (imagesPromise ??= fetch("/api/assets/images")
    .then((r) => (r.ok ? r.json() : { images: {} }))
    .then((j: { images?: Record<string, string> }) => j.images ?? {})
    .catch((): Record<string, string> => ({}))
    .then((images) => {
      if (!Object.keys(images).length) imagesPromise = null; // nothing came back: tiles mounted later ask again
      return images;
    }));

/**
 * CoinGecko's logo for the asset; the coloured letter tile while it loads, or if it's missing or fails.
 * Decorative (alt="") by default, since the name sits next to it; `alone` when nothing nearby names the asset.
 */
export function AssetTile({
  asset,
  size = "md",
  alone = false,
}: {
  asset: Pick<Asset, "id" | "name" | "tile"> & { ticker?: string };
  size?: keyof typeof SIZES;
  alone?: boolean;
}) {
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
      className={`relative flex shrink-0 items-center justify-center overflow-hidden font-display font-semibold ${className}`}
      style={loaded ? undefined : { backgroundColor: asset.tile.bg, color: asset.tile.fg }}
    >
      {!loaded && <span aria-hidden="true">{asset.tile.mark}</span>}
      {showImage && (
        <Image
          src={src}
          alt={alone ? `${asset.name}${asset.ticker ? ` (${asset.ticker})` : ""} logo` : ""}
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
