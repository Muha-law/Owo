import Link from "next/link";

const TILE = "flex h-[72px] flex-col items-center justify-center gap-1.5 rounded-2xl text-[13px] font-semibold";

function Icon({ d, stroke = "#0B6B45" }: { d: string[]; stroke?: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {d.map((p) => (
        <path key={p} d={p} />
      ))}
    </svg>
  );
}

/** Mobile action tiles (Home.dc.html). Desktop puts Add money / Withdraw in the page header instead. */
export function ActionRow({ onAddMoney }: { onAddMoney: () => void }) {
  return (
    <div className="grid grid-cols-3 gap-2.5 md:hidden">
      <button type="button" onClick={onAddMoney} className={`${TILE} border border-line bg-surface`}>
        <Icon d={["M12 5v14M5 12h14"]} />
        Add money
      </button>
      <Link href="/explore" className={`${TILE} bg-brand text-surface`}>
        <Icon d={["M3 17l6-6 4 4 8-8", "M15 7h6v6"]} stroke="currentColor" />
        Invest
      </Link>
      <button type="button" disabled title="Coming soon" className={`${TILE} border border-line bg-surface disabled:cursor-not-allowed`}>
        <Icon d={["M12 19V5M6 11l6-6 6 6"]} />
        <span>
          Withdraw <span className="text-[11px] font-normal text-muted">Soon</span>
        </span>
      </button>
    </div>
  );
}
