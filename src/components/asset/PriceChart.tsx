"use client";

import { useEffect, useRef } from "react";
import type { IChartApi, ISeriesApi, MouseEventParams, Time, UTCTimestamp } from "lightweight-charts";
import { formatUsd } from "@/lib/format";

export type ChartPoint = [number, number]; // [unix ms, USD]

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const dateTimeFmt = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/** lightweight-charts needs strictly ascending seconds; CoinGecko's last point can repeat a timestamp. */
function toSeries(points: ChartPoint[]) {
  const out: { time: UTCTimestamp; value: number }[] = [];
  for (const [ms, value] of points) {
    const time = Math.floor(ms / 1000) as UTCTimestamp;
    if (out.length && time <= out[out.length - 1].time) continue;
    out.push({ time, value });
  }
  return out;
}

// Updated directly on the DOM: crosshair events fire on every mouse move.
function moveTooltip(
  param: MouseEventParams<Time>,
  series: ISeriesApi<"Area">,
  tip: HTMLDivElement | null,
  box: HTMLDivElement | null,
  intraday: boolean
) {
  const data = param.seriesData.get(series) as { value?: number } | undefined;
  if (!tip || !box || !param.point || param.time === undefined || data?.value === undefined) {
    if (tip) tip.style.display = "none";
    return;
  }
  const date = new Date((param.time as number) * 1000);
  tip.textContent = `${formatUsd(data.value)} · ${(intraday ? dateTimeFmt : dateFmt).format(date)}`;
  tip.style.display = "block";
  const left = Math.min(Math.max(param.point.x - tip.offsetWidth / 2, 0), box.clientWidth - tip.offsetWidth);
  tip.style.transform = `translateX(${left}px)`;
}

export function PriceChart({ points, intraday }: { points: ChartPoint[]; intraday: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Area"> | null>(null);
  const intradayRef = useRef(intraday);
  const pointsRef = useRef(points);

  useEffect(() => {
    intradayRef.current = intraday;
  }, [intraday]);

  // Create the chart once. Loaded dynamically so the library never runs on the server.
  useEffect(() => {
    let disposed = false;
    import("lightweight-charts").then(({ createChart, AreaSeries, ColorType }) => {
      const el = containerRef.current;
      if (disposed || !el) return;
      const chart = createChart(el, {
        autoSize: true,
        layout: {
          background: { type: ColorType.Solid, color: "transparent" },
          textColor: "#5B655F",
          fontFamily: "var(--font-inter), system-ui, sans-serif",
          attributionLogo: false, // the licence's link requirement is met by "Charts by TradingView" in the page footer
        },
        grid: { vertLines: { visible: false }, horzLines: { visible: false } },
        rightPriceScale: { borderVisible: false },
        timeScale: { borderVisible: false, fixLeftEdge: true, fixRightEdge: true },
        crosshair: {
          horzLine: { visible: false, labelVisible: false },
          vertLine: { color: "#D5D9D2", labelVisible: false },
        },
        handleScroll: false,
        handleScale: false,
      });
      const series = chart.addSeries(AreaSeries, {
        lineColor: "#0B6B45",
        topColor: "#E6F2EC",
        bottomColor: "rgba(230, 242, 236, 0)",
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      chart.subscribeCrosshairMove((param: MouseEventParams<Time>) =>
        moveTooltip(param, series, tooltipRef.current, containerRef.current, intradayRef.current)
      );
      chartRef.current = chart;
      seriesRef.current = series;
      series.setData(toSeries(pointsRef.current));
      chart.timeScale().fitContent();
    });
    return () => {
      disposed = true;
      chartRef.current?.remove();
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, []);

  useEffect(() => {
    pointsRef.current = points;
    if (!seriesRef.current || !chartRef.current) return;
    seriesRef.current.setData(toSeries(points));
    chartRef.current.timeScale().fitContent();
  }, [points]);

  return (
    <div className="relative h-56 md:h-72">
      <div ref={containerRef} className="absolute inset-0" />
      <div
        ref={tooltipRef}
        role="presentation"
        className="pointer-events-none absolute top-0 left-0 z-10 hidden rounded-button bg-ink px-2 py-1 text-xs font-semibold whitespace-nowrap text-surface tabular-nums"
      />
    </div>
  );
}
