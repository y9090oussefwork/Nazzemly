import Link from 'next/link';

type SiteBrandProps = {
  compact?: boolean;
  href?: string;
};

export function SiteBrand({ compact = false, href = '/' }: SiteBrandProps) {
  return (
    <Link
      href={href}
      aria-label="Nazzemly نظّملي، الصفحة الرئيسية"
      className="group inline-flex items-center gap-3 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--gl-accent)]"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[var(--gl-accent)] text-base font-extrabold text-[var(--gl-accent-ink)] transition-transform duration-150 group-hover:-translate-y-0.5">
        ن
      </span>
      {!compact ? (
        <span className="leading-none">
          <span className="block font-[family-name:var(--font-geist-sans)] text-[1rem] font-extrabold tracking-[-0.04em] text-[var(--gl-ink)]">
            Nazzemly
          </span>
          <span className="mt-1 block text-xs font-bold text-[var(--gl-muted)]">نظّملي</span>
        </span>
      ) : null}
    </Link>
  );
}
