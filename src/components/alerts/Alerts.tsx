"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "@/components/auth/session";
import { Sheet } from "@/components/ui/Sheet";
import { AssetTile } from "@/components/asset/AssetTile";
import { findAsset } from "@/lib/assets/registry";
import type { Alert, NewAlert } from "@/lib/alerts/rules";

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
/** Shown everywhere alerts are offered: the check runs on a schedule, not live. */
export const ALERT_TIMING = "Checked about every 30 minutes, using CoinGecko and Jupiter data. Each alert fires once, then it's removed.";

function keyBytes(base64: string): Uint8Array<ArrayBuffer> {
  const b64 = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent);
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches;

type Status = "loading" | "signed_out" | "unavailable" | "ready";

/** The user's alerts and this device's push subscription. Permission is only ever asked from a tap (enable). */
export function useAlerts() {
  const session = useSession();
  const [status, setStatus] = useState<Status>("loading");
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [push, setPush] = useState<"unsupported" | "ios_install" | "denied" | "off" | "on" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const call = useCallback(
    async (path: string, init: RequestInit = {}) => {
      const token = await session.getAccessToken();
      if (!token) return null;
      return fetch(path, { ...init, headers: { ...init.headers, "content-type": "application/json", authorization: `Bearer ${token}` } }).catch(() => null);
    },
    [session],
  );

  useEffect(() => {
    if (!session.ready) return;
    let cancelled = false;
    void (async () => {
      if (!session.authenticated) return !cancelled && setStatus("signed_out");
      const res = await call("/api/alerts");
      if (cancelled) return;
      if (!res?.ok || !PUBLIC_KEY) return setStatus(res?.status === 401 ? "signed_out" : "unavailable");
      setAlerts(((await res.json()) as { alerts: Alert[] }).alerts);
      setStatus("ready");
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        return setPush(isIos() && !isStandalone() ? "ios_install" : "unsupported");
      }
      if (Notification.permission === "denied") return setPush("denied");
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (!cancelled) setPush(sub ? "on" : "off");
    })();
    return () => {
      cancelled = true;
    };
  }, [session.ready, session.authenticated, call]);

  /** From a tap: ask permission, subscribe this device and register it. */
  const enable = async () => {
    setError(null);
    if (!PUBLIC_KEY) return;
    if ((await Notification.requestPermission()) !== "granted") return setPush("denied");
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(PUBLIC_KEY) }));
      const res = await call("/api/push", { method: "POST", body: JSON.stringify(sub.toJSON()) });
      if (!res?.ok) throw new Error(`push ${res?.status}`);
      setPush("on");
    } catch (err) {
      console.error("[alerts] couldn't turn on notifications", err);
      setError("Couldn't turn on notifications. Try again.");
    }
  };
  const disable = async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await call("/api/push", { method: "DELETE", body: JSON.stringify({ endpoint: sub.endpoint }) });
      await sub.unsubscribe();
    }
    setPush("off");
  };
  const add = async (a: NewAlert): Promise<boolean> => {
    setError(null);
    const res = await call("/api/alerts", { method: "POST", body: JSON.stringify(a) });
    if (!res?.ok) {
      const body = (await res?.json().catch(() => null)) as { error?: { message?: string } } | null;
      setError(body?.error?.message ?? "Couldn't save the alert. Try again.");
      return false;
    }
    const { alert } = (await res.json()) as { alert: Alert };
    setAlerts((list) => [...list, alert]);
    return true;
  };
  const remove = async (id: string) => {
    const res = await call(`/api/alerts?id=${id}`, { method: "DELETE" });
    if (res?.ok || res?.status === 404) setAlerts((list) => list.filter((a) => a.id !== id));
  };
  return { status, alerts, push, error, enable, disable, add, remove };
}

type Alerts = ReturnType<typeof useAlerts>;

function describe(a: Alert): string {
  if (a.type === "price") return `${a.assetName ?? a.assetId} ${a.direction} $${a.value}`;
  if (a.type === "fx") return `$1 ${a.direction} ₦${a.value.toLocaleString("en-US")}`;
  return `Earn rate moves ${a.value} points from ${a.baseline?.toFixed(2)}%`;
}

/** Turn notifications on for this device, or say why they can't be. */
function PushSwitch({ al }: { al: Alerts }) {
  if (al.push === "on")
    return (
      <p className="text-sm text-muted">
        Notifications are on for this device.{" "}
        <button type="button" onClick={() => void al.disable()} className="font-semibold text-brand underline">
          Turn off
        </button>
      </p>
    );
  if (al.push === "off")
    return (
      <button type="button" onClick={() => void al.enable()} className="min-h-10 w-fit rounded-[10px] bg-ink px-4 text-sm font-semibold text-surface hover:bg-brand">
        Turn on notifications
      </button>
    );
  if (al.push === "ios_install") return <p className="text-sm text-muted">On iPhone, add owó to your Home Screen first (Share → Add to Home Screen), then open it from there to turn on alerts.</p>;
  if (al.push === "denied") return <p className="text-sm text-muted">Notifications are blocked for owó in this browser. Allow them in the browser&apos;s site settings.</p>;
  if (al.push === "unsupported") return <p className="text-sm text-muted">This browser can&apos;t show notifications.</p>;
  return null;
}

/** Profile: every alert, plus naira and Earn-rate alerts (price alerts are set from each asset page). */
export function AlertsPanel() {
  const al = useAlerts();
  const [kind, setKind] = useState<"fx" | "apr">("fx");
  const [direction, setDirection] = useState<"above" | "below">("above");
  const [value, setValue] = useState("");

  if (al.status === "loading") return <span className="block h-24 animate-pulse rounded-xl bg-line" aria-hidden="true" />;
  if (al.status === "unavailable") return <p className="text-sm text-muted">Alerts aren&apos;t set up on this server yet.</p>;
  if (al.status === "signed_out") return <p className="text-sm text-muted">Log in to set alerts.</p>;

  const n = Number(value);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await al.add(kind === "fx" ? { type: "fx", direction, value: n } : { type: "apr", value: n });
    if (ok) setValue("");
  };

  return (
    <div className="flex flex-col gap-3">
      <PushSwitch al={al} />
      {al.alerts.length > 0 && (
        <ul className="flex flex-col divide-y divide-line-soft rounded-xl border border-line">
          {al.alerts.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className="flex items-center gap-2">
                {a.type === "price" && (
                  <AssetTile
                    size="xs"
                    // Catalogue-only assets aren't in the registry: a plain letter tile until the logo loads.
                    asset={findAsset(a.assetId) ?? { id: a.assetId, name: a.assetName ?? a.assetId, tile: { bg: "#101814", fg: "#FFFFFF", mark: (a.assetName ?? a.assetId).slice(0, 1).toUpperCase() } }}
                  />
                )}
                {describe(a)}
              </span>
              <button type="button" onClick={() => void al.remove(a.id)} aria-label={`Delete alert: ${describe(a)}`} className="min-h-9 px-2 text-down">
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-xs text-muted">
          Alert me when
          <select value={kind} onChange={(e) => setKind(e.target.value as "fx" | "apr")} className="min-h-10 rounded-[10px] border border-field bg-surface px-2 text-sm text-ink">
            <option value="fx">$1 in naira is</option>
            <option value="apr">Earn rate moves by</option>
          </select>
        </label>
        {kind === "fx" && (
          <label className="flex flex-col gap-1 text-xs text-muted">
            Direction
            <select value={direction} onChange={(e) => setDirection(e.target.value as "above" | "below")} className="min-h-10 rounded-[10px] border border-field bg-surface px-2 text-sm text-ink">
              <option value="above">above</option>
              <option value="below">below</option>
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1 text-xs text-muted">
          {kind === "fx" ? "Naira (₦)" : "Percentage points"}
          <input
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value.replace(/[^\d.]/g, ""))}
            placeholder={kind === "fx" ? "1400" : "0.5"}
            className="min-h-10 w-28 rounded-[10px] border border-field bg-surface px-3 text-sm text-ink"
          />
        </label>
        <button type="submit" disabled={!(n > 0)} className="min-h-10 rounded-[10px] border border-line-strong px-4 text-sm font-semibold disabled:opacity-40">
          Add alert
        </button>
      </form>
      {al.error && <p role="alert" className="text-sm text-down">{al.error}</p>}
      <p className="text-xs text-muted">Price alerts: use &ldquo;Notify me at…&rdquo; on any stock&apos;s page. {ALERT_TIMING}</p>
    </div>
  );
}

/** Asset page: "Notify me at…" a price above or below, for this asset. */
export function NotifyMeAt({ assetId, name, priceUsd }: { assetId: string; name: string; priceUsd: number | null }) {
  const al = useAlerts();
  const [open, setOpen] = useState(false);
  const [direction, setDirection] = useState<"above" | "below">("above");
  const [value, setValue] = useState("");
  const [saved, setSaved] = useState(false);
  if (al.status !== "ready") return null; // signed out or alerts not set up: nothing to offer here

  const mine = al.alerts.filter((a) => a.type === "price" && a.assetId === assetId);
  const n = Number(value);
  const start = () => {
    setValue(priceUsd ? String(Number(priceUsd.toPrecision(4))) : "");
    setSaved(false);
    setOpen(true);
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await al.add({ type: "price", assetId, direction, value: n })) setSaved(true);
  };

  return (
    <>
      <button type="button" onClick={start} className="min-h-10 w-fit rounded-[10px] border border-line-strong bg-surface px-4 text-sm font-semibold hover:border-ink">
        Notify me at…{mine.length > 0 && <span className="ml-1 text-muted">({mine.length} set)</span>}
      </button>
      <Sheet title={`Alert for ${name}`} open={open} onClose={() => setOpen(false)}>
        {saved ? (
          <p className="mt-3 text-sm">
            Saved. We&apos;ll notify you when {name} is {direction} ${n}.{al.push !== "on" && " Turn on notifications below so it can reach you."}
          </p>
        ) : (
          <form onSubmit={submit} className="mt-3 flex flex-col gap-3">
            <p className="text-sm text-muted">Now {priceUsd === null ? "–" : `$${priceUsd.toLocaleString("en-US", { maximumFractionDigits: 2 })}`} (CoinGecko).</p>
            <div role="group" aria-label="Direction" className="flex gap-2">
              {(["above", "below"] as const).map((d) => (
                <button key={d} type="button" aria-pressed={direction === d} onClick={() => setDirection(d)} className="min-h-10 flex-1 rounded-[10px] border border-line text-sm font-semibold aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-surface">
                  Goes {d}
                </button>
              ))}
            </div>
            <label className="flex flex-col gap-1 text-sm">
              Price (USD)
              <input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d.]/g, ""))} className="min-h-11 rounded-[10px] border border-field px-3" />
            </label>
            <button type="submit" disabled={!(n > 0)} className="min-h-11 rounded-[10px] bg-ink font-semibold text-surface hover:bg-brand disabled:opacity-40">
              Save alert
            </button>
          </form>
        )}
        <div className="mt-4">
          <PushSwitch al={al} />
        </div>
        {al.error && <p role="alert" className="mt-2 text-sm text-down">{al.error}</p>}
        <p className="mt-3 text-xs text-muted">{ALERT_TIMING}</p>
      </Sheet>
    </>
  );
}
