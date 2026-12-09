"use client";

import { useEffect, useRef, useState } from "react";
import { AssetTile } from "@/components/asset/AssetTile";
import type { CatalogRow } from "@/lib/assets/quotes";
import { REGISTRY, type Asset } from "@/lib/assets/registry";
import { formatNgn, formatUsd } from "@/lib/format";
import { pollWhileVisible } from "@/lib/poll";

// Right panel of the Welcome page (design_handoff_welcome/Owo Welcome.dc.html), ported with real data only:
// prices and 24h changes come from /api/assets, and a price flashes only when a refresh really moved it. The design's
// fake activity (random price ticks, "Orders settled today", "+$25 NVDA" bubbles, filled orders, seeded sparklines)
// is left out; the centre card is a labelled example worked out from the live price.

export type Live = Record<string, { price: number | null; pct: number | null; ngn: number | null }>;
type Flash = Record<string, "up" | "down">;

const byId = Object.fromEntries(REGISTRY.map((a) => [a.id, a])) as Record<string, Asset>;
const COLS = [
  ["apple", "gold", "sp500", "meta"],
  ["nvidia", "microsoft", "usdc", "amazon"],
  ["tesla", "alphabet", "nasdaq100", "apple"],
];
const EXAMPLES: [string, number][] = [
  ["apple", 25],
  ["gold", 10],
  ["nvidia", 50],
  ["sp500", 100],
  ["tesla", 15],
];
const CARD_W = 260;
const CARD_H = 64;
const REFRESH_MS = 30_000;

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Live quotes for the curated assets, refreshed every 30s while visible, plus which ones moved on the last refresh. */
export function useLivePrices(): { live: Live; flash: Flash } {
  const [live, setLive] = useState<Live>({});
  const [flash, setFlash] = useState<Flash>({});
  useEffect(() => {
    let cancelled = false;
    let clear: ReturnType<typeof setTimeout> | undefined;
    let last: Live = {};
    const refresh = async () => {
      try {
        const res = await fetch("/api/assets");
        if (!res.ok || cancelled) return;
        const rows = (await res.json()).assets as CatalogRow[];
        const next: Live = {};
        const moved: Flash = {};
        for (const r of rows) {
          if (!byId[r.id]) continue;
          next[r.id] = { price: r.quote.priceUsd, pct: r.quote.change24hPct, ngn: r.quote.priceNgn };
          const before = last[r.id]?.price;
          if (before != null && r.quote.priceUsd != null && r.quote.priceUsd !== before) moved[r.id] = r.quote.priceUsd > before ? "up" : "down";
        }
        if (cancelled) return;
        last = next;
        setLive(next);
        setFlash(moved);
        clearTimeout(clear);
        clear = setTimeout(() => setFlash({}), 800);
      } catch {
        // Offline or blocked: the cards keep their last prices (or a dash).
      }
    };
    const stop = pollWhileVisible(() => void refresh(), REFRESH_MS);
    return () => {
      cancelled = true;
      clearTimeout(clear);
      stop();
    };
  }, []);
  return { live, flash };
}

const pctText = (pct: number | null) => (pct === null ? "" : `${pct >= 0 ? "+" : "−"}${Math.abs(pct).toFixed(1)}%`);

function Card({
  asset,
  q,
  dir,
  onDown,
  dim,
  lifted,
}: {
  asset: Asset;
  q: Live[string] | undefined;
  dir?: "up" | "down";
  onDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
  dim?: boolean;
  lifted?: boolean;
}) {
  const [hov0, setHov] = useState(false);
  const hov = (hov0 && !dim) || lifted;
  const cash = asset.kind === "cash";
  const up = (q?.pct ?? 0) >= 0;
  const tint = dir === "up" ? "rgba(14,107,69,.14)" : dir === "down" ? "rgba(179,54,31,.12)" : "transparent";
  return (
    <div
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      onPointerDown={onDown}
      className="relative flex items-center gap-3 rounded-2xl bg-surface py-3 pr-3.5 pl-3 text-ink select-none"
      style={{
        zIndex: hov ? 2 : 1,
        width: CARD_W,
        height: CARD_H,
        cursor: onDown ? (lifted ? "grabbing" : "grab") : "default",
        touchAction: "pan-y",
        opacity: dim ? 0.18 : 1,
        transform: lifted ? "scale(1.06)" : hov ? "translateX(-6px) scale(1.045)" : "none",
        boxShadow: lifted
          ? "0 0 0 2px #7EE0AC, 0 40px 80px rgba(0,0,0,.55)"
          : hov
            ? "0 0 0 2px #7EE0AC, 0 22px 48px rgba(0,0,0,.42)"
            : "0 12px 32px rgba(0,0,0,.28)",
        transition: "transform 280ms cubic-bezier(.2,.8,.2,1), box-shadow 280ms, opacity 200ms",
      }}
    >
      <AssetTile asset={asset} size="card" />
      <span className="flex min-w-0 flex-1 flex-col gap-px">
        <span className="text-sm font-semibold tracking-[-0.01em]">{asset.name}</span>
        <span className="truncate text-xs text-muted">{asset.ticker}</span>
      </span>
      {hov && !cash ? (
        <span className="inline-flex flex-none items-center gap-1.5 rounded-chip bg-brand px-3 py-[7px] text-xs font-semibold whitespace-nowrap text-surface">
          Try $10
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </span>
      ) : (
        <span className="flex flex-none flex-col items-end leading-tight tabular-nums">
          <span className="-mr-1 rounded-[5px] px-1 text-[13px] font-semibold" style={{ background: tint, transition: "background 600ms ease" }}>
            {q?.price == null ? "–" : formatUsd(q.price)}
          </span>
          <span className={`text-[11px] font-medium ${cash || q?.pct == null ? "text-subtle" : up ? "text-brand" : "text-down"}`}>
            {cash ? "stable" : pctText(q?.pct ?? null)}
          </span>
          {q?.ngn != null && <span className="text-[11px] text-muted">≈ {formatNgn(q.ngn)}</span>}
        </span>
      )}
    </div>
  );
}

function Column({
  ids,
  duration,
  reverse,
  outerRef,
  col,
  live,
  flash,
  onDown,
  dragSrc,
}: {
  ids: string[];
  duration: number;
  reverse: boolean;
  outerRef: React.RefObject<HTMLDivElement | null>;
  col: number;
  live: Live;
  flash: Flash;
  onDown: (id: string, src: string) => (e: React.PointerEvent<HTMLDivElement>) => void;
  dragSrc: string | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const anim = useRef<Animation | null>(null);
  const raf = useRef(0);
  useEffect(() => {
    if (reducedMotion() || !ref.current) return;
    const kf = [{ transform: "translateY(0)" }, { transform: "translateY(-50%)" }];
    anim.current = ref.current.animate(reverse ? kf.reverse() : kf, { duration, iterations: Infinity, easing: "linear" });
    return () => {
      anim.current?.cancel();
      cancelAnimationFrame(raf.current);
    };
  }, [duration, reverse]);
  // Hovering a column eases its scroll to 10% over 500ms, and back.
  const glide = (to: number) => {
    cancelAnimationFrame(raf.current);
    const an = anim.current;
    if (!an) return;
    const from = an.playbackRate;
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / 500);
      an.playbackRate = from + (to - from) * (1 - Math.pow(1 - p, 3));
      if (p < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  };
  const list = [...ids, ...ids, ...ids, ...ids];
  return (
    <div ref={outerRef} onMouseEnter={() => glide(0.1)} onMouseLeave={() => glide(1)} className="will-change-transform">
      <div ref={ref} className="flex flex-col gap-16 will-change-transform">
        {list.map((id, i) => {
          const src = `${col}-${i}`;
          return <Card key={src} asset={byId[id]} q={live[id]} dir={flash[id]} onDown={onDown(id, src)} dim={dragSrc === src} />;
        })}
      </div>
    </div>
  );
}

type Order = { id: string; amt: number; n: number; user: boolean };

function OrderCard({ o, q }: { o: Order; q: Live[string] | undefined }) {
  const ref = useRef<HTMLDivElement>(null);
  const check = useRef<SVGPathElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion()) return;
    el.animate([{ opacity: 0, transform: "translateY(16px) scale(.96)" }, { opacity: 1, transform: "none" }], {
      duration: 420,
      easing: "cubic-bezier(.2,.8,.2,1.1)",
      fill: "both",
    });
    check.current?.animate([{ strokeDashoffset: 24 }, { strokeDashoffset: 0 }], { duration: 380, delay: 260, easing: "ease-out", fill: "both" });
    const out = setTimeout(
      () => el.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-10px) scale(.98)" }], { duration: 320, easing: "ease-in", fill: "both" }),
      o.user ? 3800 : 3300,
    );
    return () => clearTimeout(out);
  }, [o.user]);
  const a = byId[o.id];
  return (
    <div
      ref={ref}
      className="flex min-w-[300px] items-center gap-3.5 rounded-[18px] bg-surface py-4 pr-5 pl-4 text-ink"
      style={{ boxShadow: "0 24px 60px rgba(0,0,0,.45), 0 0 0 1px rgba(255,255,255,.06)" }}
    >
      <span className="flex size-11 flex-none items-center justify-center rounded-full bg-brand">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path ref={check} d="M5 12l5 5 9-10" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="24" />
        </svg>
      </span>
      <span className="flex flex-col gap-0.5">
        <span className="font-mono text-[11px] tracking-[0.06em] text-brand uppercase">{o.user ? "Your preview" : "Example order"}</span>
        <span className="text-base font-semibold tracking-[-0.02em]">
          Buy ${o.amt} of {a.name}
        </span>
        <span className="text-xs text-muted tabular-nums">
          {q?.price ? `≈ ${(o.amt / q.price).toFixed(4)} ${a.ticker} at ${formatUsd(q.price)}` : `${a.ticker} · fractions from $0.50`}
        </span>
      </span>
    </div>
  );
}

// Decorative background (no data): drifting colour blobs, faint rules, an abstract line, dot grid, spotlight, grain.
const BLOBS = [
  { c: "rgba(14,107,69,.6)", s: 75, x: -18, y: -20, path: [[0, 0], [22, 14], [8, 30]], d: 22000 },
  { c: "rgba(31,58,138,.5)", s: 65, x: 50, y: 48, path: [[0, 0], [-20, -12], [-6, -26]], d: 26000 },
  { c: "rgba(126,224,172,.22)", s: 50, x: 38, y: -8, path: [[0, 0], [-14, 18], [12, 10]], d: 19000 },
  { c: "rgba(201,162,39,.16)", s: 40, x: -8, y: 62, path: [[0, 0], [18, -10], [26, 8]], d: 24000 },
];

function Blob({ b }: { b: (typeof BLOBS)[number] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (reducedMotion() || !ref.current) return;
    const a = ref.current.animate(
      [...b.path, b.path[0]].map(([x, y]) => ({ transform: `translate(${x}%, ${y}%)` })),
      { duration: b.d, iterations: Infinity, easing: "ease-in-out" },
    );
    return () => a.cancel();
  }, [b]);
  return (
    <div
      ref={ref}
      className="absolute aspect-square rounded-full blur-[30px] will-change-transform"
      style={{ left: `${b.x}%`, top: `${b.y}%`, width: `${b.s}%`, background: `radial-gradient(circle, ${b.c}, transparent 65%)` }}
    />
  );
}

const BG_LINE = (() => {
  let s = 11;
  let y = 170;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const pts: number[] = [];
  for (let i = 0; i <= 60; i++) {
    y = Math.max(40, Math.min(270, y + (r() - 0.48) * 42));
    pts.push(y);
  }
  pts[60] = pts[0];
  const seg = (off: number, first: boolean) => pts.map((v, i) => `${i === 0 && first ? "M" : "L"}${off + i * 20} ${v.toFixed(1)}`).join(" ");
  return `${seg(0, true)} ${seg(1200, false)}`;
})();

function BgLine() {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (reducedMotion() || !ref.current) return;
    const a = ref.current.animate([{ transform: "translateX(0)" }, { transform: "translateX(-50%)" }], { duration: 60000, iterations: Infinity });
    return () => a.cancel();
  }, []);
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-[6%] h-[42%] overflow-hidden">
      <svg ref={ref} viewBox="0 0 2400 300" preserveAspectRatio="none" className="block h-full w-[200%]">
        <defs>
          <linearGradient id="owoBgFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="rgba(126,224,172,.16)" />
            <stop offset="1" stopColor="rgba(126,224,172,0)" />
          </linearGradient>
        </defs>
        <path d={`${BG_LINE} L2400 300 L0 300 Z`} fill="url(#owoBgFill)" />
        <path d={BG_LINE} fill="none" stroke="rgba(126,224,172,.32)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

const GRAIN = `url("data:image/svg+xml;utf8,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>",
)}")`;

type Pin = { k: number; id: string; x: number; y: number; rot: number; rest: number };

function Pinned({ p, q, dir, onDown }: { p: Pin; q: Live[string] | undefined; dir?: "up" | "down"; onDown: (e: React.PointerEvent<HTMLDivElement>) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const bob = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.animate([{ transform: `rotate(${p.rot}deg) scale(1.06)` }, { transform: `rotate(${p.rest}deg) scale(1)` }], {
      duration: 650,
      easing: "cubic-bezier(.3,1.5,.5,1)",
      fill: "forwards",
    });
    const a = bob.current?.animate([{ transform: "translateY(0)" }, { transform: "translateY(-6px)" }], {
      duration: 2400 + ((p.k * 900) % 900),
      direction: "alternate",
      iterations: Infinity,
      easing: "ease-in-out",
    });
    return () => a?.cancel();
  }, [p]);
  return (
    <div className="absolute z-[4]" style={{ left: p.x, top: p.y }}>
      <div ref={ref}>
        <div ref={bob}>
          <Card asset={byId[p.id]} q={q} dir={dir} onDown={onDown} />
        </div>
      </div>
    </div>
  );
}

type Drag = { id: string; src: string; x: number; y: number; rot: number };
type DragState = Drag & { sx: number; sy: number; started: boolean; ox: number; oy: number; tx: number; ty: number; cx: number; cy: number; pcx: number };

export function Showcase({ live, flash }: { live: Live; flash: Flash }) {
  const [order, setOrder] = useState<Order>({ id: EXAMPLES[0][0], amt: EXAMPLES[0][1], n: 0, user: false });
  const autoIdx = useRef(0);
  const root = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const spot = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const dragEl = useRef<HTMLDivElement>(null);
  const overRef = useRef(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [pinned, setPinned] = useState<Pin[]>([]);
  const [over, setOver] = useState(false);
  const col0 = useRef<HTMLDivElement>(null);
  const col1 = useRef<HTMLDivElement>(null);
  const col2 = useRef<HTMLDivElement>(null);

  // Example orders cycle every 3.7s (4.2s after your own preview). Reduced motion: one static example.
  useEffect(() => {
    if (reducedMotion()) return;
    const t = setTimeout(
      () => {
        autoIdx.current = (autoIdx.current + 1) % EXAMPLES.length;
        const [id, amt] = EXAMPLES[autoIdx.current];
        setOrder((o) => ({ id, amt, n: o.n + 1, user: false }));
      },
      order.user ? 4200 : 3700,
    );
    return () => clearTimeout(t);
  }, [order.n, order.user]);

  // Parallax, cursor spotlight and the dragged card, eased per frame.
  useEffect(() => {
    const el = root.current;
    // Touch only taps (no parallax, no drag), so no frame loop there. Reduced motion keeps drag but not parallax.
    if (!el || !window.matchMedia("(pointer: fine)").matches) return;
    const still = reducedMotion();
    const cols = [col0, col1, col2];
    let tx = 0;
    let ty = 0;
    let x = 0;
    let y = 0;
    let id = 0;
    const move = (e: MouseEvent) => {
      const r = el.getBoundingClientRect();
      tx = (e.clientX - r.left) / r.width - 0.5;
      ty = (e.clientY - r.top) / r.height - 0.5;
      spot.current?.style.setProperty("--x", `${e.clientX - r.left}px`);
      spot.current?.style.setProperty("--y", `${e.clientY - r.top}px`);
      if (spot.current) spot.current.style.opacity = "1";
    };
    const leave = () => {
      tx = 0;
      ty = 0;
      if (spot.current) spot.current.style.opacity = "0";
    };
    const loop = () => {
      if (!still) {
        x += (tx - x) * 0.07;
        y += (ty - y) * 0.07;
        cols.forEach((c, i) => {
          const d = [22, 36, 28][i];
          if (c.current) c.current.style.transform = `translate(${(-x * d).toFixed(2)}px,${(-y * d).toFixed(2)}px)`;
        });
        if (grid.current) grid.current.style.transform = `translate(${(x * 12).toFixed(2)}px,${(y * 12).toFixed(2)}px)`;
      }
      const d = dragRef.current;
      if (d && d.started && dragEl.current) {
        d.cx += (d.tx - d.cx) * 0.35;
        d.cy += (d.ty - d.cy) * 0.35;
        const vx = d.cx - d.pcx;
        d.pcx = d.cx;
        d.rot += (Math.max(-14, Math.min(14, vx * 0.8)) - d.rot) * 0.15;
        dragEl.current.style.transform = `translate(${d.cx.toFixed(1)}px, ${d.cy.toFixed(1)}px) rotate(${d.rot.toFixed(2)}deg)`;
      }
      id = requestAnimationFrame(loop);
    };
    loop();
    el.addEventListener("mousemove", move);
    el.addEventListener("mouseleave", leave);
    return () => {
      cancelAnimationFrame(id);
      el.removeEventListener("mousemove", move);
      el.removeEventListener("mouseleave", leave);
    };
  }, []);

  const preview = (id: string) => setOrder((o) => ({ id, amt: 10, n: o.n + 1, user: true }));

  // Press-and-hold (200ms) or move >5px picks a card up; a plain tap previews a $10 buy. Touch only taps, so the
  // page still scrolls on phones.
  const onDown = (id: string, src: string) => (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !root.current) return;
    const cash = byId[id].kind === "cash";
    if (e.pointerType === "touch") {
      // A touch that becomes a scroll ends in pointercancel: drop both listeners either way.
      const end = (ev: PointerEvent) => {
        window.removeEventListener("pointerup", end);
        window.removeEventListener("pointercancel", end);
        if (ev.type === "pointerup" && !cash) preview(id);
      };
      window.addEventListener("pointerup", end);
      window.addEventListener("pointercancel", end);
      return;
    }
    e.preventDefault();
    const r = root.current.getBoundingClientRect();
    const cr = e.currentTarget.getBoundingClientRect();
    const fromPin = src.startsWith("p");
    const cx = cr.left + cr.width / 2 - r.left;
    const cy = cr.top + cr.height / 2 - r.top;
    const d: DragState = {
      id,
      src,
      sx: e.clientX,
      sy: e.clientY,
      started: false,
      rot: fromPin ? 0 : -8,
      ox: e.clientX - r.left - (cx - CARD_W / 2),
      oy: e.clientY - r.top - (cy - CARD_H / 2),
      tx: cx - CARD_W / 2,
      ty: cy - CARD_H / 2,
      cx: cx - CARD_W / 2,
      cy: cy - CARD_H / 2,
      pcx: cx - CARD_W / 2,
      x: 0,
      y: 0,
    };
    dragRef.current = d;
    const begin = () => {
      if (d.started) return;
      d.started = true;
      if (fromPin) setPinned((ps) => ps.filter((p) => `p${p.k}` !== src));
      setDrag({ id, src, x: d.cx, y: d.cy, rot: d.rot });
    };
    const hold = setTimeout(begin, 200);
    const move = (ev: PointerEvent) => {
      if (!d.started && Math.hypot(ev.clientX - d.sx, ev.clientY - d.sy) > 5) begin();
      const rr = root.current!.getBoundingClientRect();
      d.tx = ev.clientX - rr.left - d.ox;
      d.ty = ev.clientY - rr.top - d.oy;
      if (d.started) {
        const o = Math.abs(d.tx + CARD_W / 2 - rr.width / 2) < 190 && Math.abs(d.ty + CARD_H / 2 - rr.height / 2) < 85 && !cash;
        if (o !== overRef.current) {
          overRef.current = o;
          setOver(o);
        }
      }
    };
    const up = () => {
      clearTimeout(hold);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (!d.started) {
        dragRef.current = null;
        if (!cash) preview(id);
        return;
      }
      const dropped = overRef.current;
      overRef.current = false;
      setOver(false);
      if (dropped) {
        preview(id);
        d.started = false;
        const rr = root.current!.getBoundingClientRect();
        const el2 = dragEl.current;
        const done = () => {
          dragRef.current = null;
          setDrag(null);
        };
        const an = el2?.animate(
          [
            { transform: el2.style.transform, opacity: 1 },
            { transform: `translate(${rr.width / 2 - CARD_W / 2}px, ${rr.height / 2 - CARD_H / 2}px) rotate(0deg) scale(.4)`, opacity: 0 },
          ],
          { duration: 320, easing: "cubic-bezier(.5,0,.2,1)", fill: "forwards" },
        );
        if (an) void an.finished.then(done);
        else done();
      } else {
        const k = Date.now() + Math.random();
        setPinned((ps) => [...ps.slice(-4), { k, id, x: d.cx, y: d.cy, rot: d.rot, rest: ((k * 7919) % 8) - 4 }]);
        dragRef.current = null;
        setDrag(null);
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const fade = "linear-gradient(to bottom, transparent 0%, #000 18%, #000 78%, transparent 100%)";
  return (
    <div ref={root} className="absolute inset-0 select-none">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {BLOBS.map((b, i) => (
          <Blob key={i} b={b} />
        ))}
      </div>
      <div
        className="pointer-events-none absolute inset-0"
        style={{ backgroundImage: "repeating-linear-gradient(to bottom, rgba(255,255,255,.035) 0 1px, transparent 1px 64px)" }}
      />
      <BgLine />
      <div
        ref={grid}
        className="absolute -inset-6 will-change-transform"
        style={{ backgroundImage: "radial-gradient(rgba(255,255,255,.07) 1px, transparent 1px)", backgroundSize: "22px 22px" }}
      />
      <div
        ref={spot}
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-[400ms]"
        style={{ background: "radial-gradient(circle 280px at var(--x, 50%) var(--y, 50%), rgba(126,224,172,.16), transparent 70%)" }}
      />
      <div className="pointer-events-none absolute inset-0 opacity-[0.09] mix-blend-overlay" style={{ backgroundImage: GRAIN, backgroundSize: "160px" }} />
      <div
        className="absolute flex justify-center gap-14 opacity-[0.94]"
        style={{ inset: "-20% -10%", transform: "rotate(-8deg)", WebkitMaskImage: fade, maskImage: fade }}
      >
        {COLS.map((ids, i) => (
          <Column
            key={i}
            ids={ids}
            duration={[60000, 72000, 66000][i]}
            reverse={i === 1}
            outerRef={[col0, col1, col2][i]}
            col={i}
            live={live}
            flash={flash}
            onDown={onDown}
            dragSrc={drag?.src ?? null}
          />
        ))}
      </div>
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse 50% 38% at 50% 50%, rgba(11,20,16,.6), transparent 70%)" }} />
      <div
        className="pointer-events-none absolute top-1/2 left-1/2 z-[1] -mt-[65px] -ml-[190px] flex h-[130px] w-[380px] items-end justify-center rounded-[26px] border-2 border-dashed border-brand-bright"
        style={{
          background: over ? "rgba(126,224,172,.14)" : "transparent",
          opacity: drag ? (over ? 1 : 0.5) : 0,
          transform: over ? "scale(1.05)" : "scale(1)",
          transition: "opacity 250ms, transform 250ms, background 250ms",
        }}
      >
        <span className="translate-y-[30px] font-mono text-[11px] tracking-[0.06em] text-brand-bright uppercase">
          {over ? "Release to preview $10" : "Drop here to preview $10"}
        </span>
      </div>
      {pinned.map((p) => (
        <Pinned key={p.k} p={p} q={live[p.id]} dir={flash[p.id]} onDown={onDown(p.id, `p${p.k}`)} />
      ))}
      <div className="pointer-events-none absolute inset-0 z-[2] flex items-center justify-center">
        <OrderCard key={order.n} o={order} q={live[order.id]} />
      </div>
      <div className="pointer-events-none absolute top-6 left-[clamp(20px,3vw,40px)] z-[3] hidden items-center gap-2 rounded-chip border border-[#24342C] bg-[rgba(15,26,21,.7)] px-3 py-[7px] font-mono text-[11px] text-night-muted backdrop-blur-[6px] sm:inline-flex">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#7EE0AC" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 4l7 17 2.5-7.5L21 11z" />
        </svg>
        Hold & drag any card · drop it on the order to preview a buy
      </div>
      {drag && (
        <div
          ref={dragEl}
          className="pointer-events-none absolute top-0 left-0 z-[6] will-change-transform"
          style={{ transform: `translate(${drag.x}px, ${drag.y}px) rotate(${drag.rot}deg)` }}
        >
          <Card asset={byId[drag.id]} q={live[drag.id]} dir={flash[drag.id]} lifted />
        </div>
      )}
    </div>
  );
}

/** Ticker tape beside the logo: real prices and 24h changes, 32s loop, slows to 25% on hover. */
export function Tape({ live }: { live: Live }) {
  const ref = useRef<HTMLDivElement>(null);
  const an = useRef<Animation | null>(null);
  const items = REGISTRY.filter((a) => a.kind !== "cash" && live[a.id]?.price != null);
  const ready = items.length > 0;
  useEffect(() => {
    if (!ready || reducedMotion() || !ref.current) return;
    an.current = ref.current.animate([{ transform: "translateX(0)" }, { transform: "translateX(-50%)" }], { duration: 32000, iterations: Infinity });
    return () => an.current?.cancel();
  }, [ready]);
  const fadeX = "linear-gradient(90deg, transparent, #000 14%, #000 86%, transparent)";
  return (
    <div
      aria-hidden="true"
      onMouseEnter={() => an.current && (an.current.playbackRate = 0.25)}
      onMouseLeave={() => an.current && (an.current.playbackRate = 1)}
      className="hidden max-w-[440px] min-w-0 flex-1 overflow-hidden sm:block"
      style={{ WebkitMaskImage: fadeX, maskImage: fadeX }}
    >
      <div ref={ref} className="flex w-max gap-[22px] will-change-transform">
        {[...items, ...items].map((a, i) => {
          const pct = live[a.id].pct;
          return (
            <span key={i} className="inline-flex items-baseline gap-1.5 text-xs whitespace-nowrap tabular-nums">
              <span className="font-mono text-[11px] text-muted">{a.ticker}</span>
              <span className="font-medium">{formatUsd(live[a.id].price)}</span>
              {pct !== null && (
                <span className={`text-[11px] font-medium ${pct < 0 ? "text-down" : "text-brand"}`}>
                  {pct < 0 ? "▾" : "▴"} {Math.abs(pct).toFixed(1)}%
                </span>
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}
