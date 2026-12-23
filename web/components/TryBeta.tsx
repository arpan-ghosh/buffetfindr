import Link from "next/link";

const BADGE = "rounded-full bg-brand-500 px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none tracking-wide text-white";
const PILL = "items-center gap-1.5 rounded-full border border-[var(--border)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--text)] shadow-sm transition-colors hover:bg-brand-50";
const STYLES = {
  pill: `hidden lg:flex ${PILL}`,
  header: `ml-auto hidden flex-shrink-0 sm:inline-flex ${PILL}`,
  // Phones: page headers have no room for the pill, so it goes under them.
  strip: "flex min-h-11 items-center justify-center gap-1.5 border-b border-[var(--border)] bg-brand-50 text-xs font-semibold text-[var(--text)] sm:hidden",
  menu: "flex w-full items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3 text-sm font-semibold text-[var(--text)] hover:bg-brand-50",
};

/** Link from the current site to the same page in the redesign being tested at /v2. */
export function TryBeta({ href, look }: { href: string; look: keyof typeof STYLES }) {
  return (
    <Link href={href} prefetch={false} className={STYLES[look]}>
      Try our new design <span className={BADGE}>Beta</span>
    </Link>
  );
}
