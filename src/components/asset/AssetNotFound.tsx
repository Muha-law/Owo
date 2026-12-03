import Link from "next/link";

export function AssetNotFound() {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p aria-hidden="true" className="font-display text-5xl font-extrabold text-line-strong">
        404
      </p>
      <h1 className="mt-4 font-display text-2xl font-extrabold">We can&apos;t find that</h1>
      <p className="mt-2 text-muted">
        If you were looking for an asset, we may not offer it yet. See what you can buy today.
      </p>
      <Link
        href="/explore"
        className="mt-6 inline-flex min-h-12 items-center rounded-button bg-ink px-6 font-semibold text-surface"
      >
        Go to Explore
      </Link>
    </div>
  );
}
