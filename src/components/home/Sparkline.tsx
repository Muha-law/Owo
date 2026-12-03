import type { PricePoint } from "@/lib/portfolio/value";

/** Plain SVG line + fading area. Stretches to its box; `label` describes it for screen readers. */
export function Sparkline({ points, label, className = "" }: { points: PricePoint[]; label: string; className?: string }) {
  if (points.length < 2) return null;
  const values = points.map(([, v]) => v);
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const t0 = points[0][0];
  const tSpan = points[points.length - 1][0] - t0 || 1;
  const xy = points.map(([t, v]) => `${(((t - t0) / tSpan) * 100).toFixed(2)},${(36 - ((v - min) / span) * 32).toFixed(2)}`);
  const line = `M${xy.join("L")}`;
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label={label} className={className}>
      <defs>
        <linearGradient id="spark-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6FD3A0" stopOpacity="0.35" />
          <stop offset="1" stopColor="#6FD3A0" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line}L100,40L0,40Z`} fill="url(#spark-fill)" />
      <path d={line} fill="none" stroke="#6FD3A0" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}
