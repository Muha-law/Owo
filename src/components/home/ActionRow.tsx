import Link from "next/link";

const BUTTON = "flex min-h-12 flex-1 items-center justify-center rounded-button text-sm font-semibold";

export function ActionRow({ onAddMoney }: { onAddMoney: () => void }) {
  return (
    <div className="flex gap-3">
      <button type="button" onClick={onAddMoney} className={`${BUTTON} bg-ink text-surface`}>
        Add money
      </button>
      <Link href="/explore" className={`${BUTTON} border border-line-strong bg-surface`}>
        Invest
      </Link>
      <button
        type="button"
        disabled
        className={`${BUTTON} gap-1 border border-line bg-surface text-muted disabled:cursor-not-allowed`}
      >
        Withdraw <span className="text-xs font-normal">Soon</span>
      </button>
    </div>
  );
}
