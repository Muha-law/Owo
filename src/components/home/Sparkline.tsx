import type { PricePoint } from "@/lib/portfolio/value";

/** Plain SVG line (+ optional fill) stretched to its box; `label` describes it for screen readers. */
export function Sparkline({
  points,
  label,
  fill,
  className = "",
}: {
  points: PricePoint[];
  label: string;
  /** Area colour under the line (desktop design: #16302A). */
  fill?: string;
  className?: string;
}) {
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
      {fill && <path d={`${line}L100,40L0,40Z`} fill={fill} />}
      <path
        d={line}
        fill="none"
        stroke="#6FD3A0"
        strokeWidth="2.5"
        vectorEffect="non-scaling-stroke"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
