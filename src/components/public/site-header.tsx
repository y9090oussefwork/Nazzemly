'use client';

import { Menu, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { SiteBrand } from './site-brand';

const navigation = [
  { href: '#features', label: 'المزايا' },
  { href: '#workflow', label: 'كيف يعمل' },
  { href: '#pricing', label: 'الباقات' },
  { href: '#storefront', label: 'موقع التاجر' },
  { href: '#referral', label: 'الإحالة' },
];

export function SiteHeader() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--gl-border)] bg-[var(--gl-bg)]/95 backdrop-blur-sm">
      <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between px-5 sm:px-8 lg:px-10">
        <SiteBrand />
        <nav aria-label="التنقل الرئيسي" className="hidden items-center gap-7 text-sm font-bold text-[var(--gl-muted)] lg:flex">
          {navigation.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="transition-colors hover:text-[var(--gl-ink)]"
            >
              {item.label}
            </a>
          ))}
        </nav>
        <div className="hidden items-center gap-3 sm:flex">
          <Link
            href="/login"
            className="rounded-lg px-3 py-2 text-sm font-bold text-[var(--gl-muted)] transition-colors hover:text-[var(--gl-ink)]"
          >
            تسجيل الدخول
          </Link>
          <Link
            href="/register"
            className="inline-flex min-h-10 items-center rounded-lg bg-[var(--gl-accent)] px-4 text-sm font-extrabold text-[var(--gl-accent-ink)] transition-opacity hover:opacity-90 active:translate-y-px"
          >
            ابدأ مجانًا
          </Link>
        </div>
        <button
          type="button"
          aria-label={isMenuOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
          aria-expanded={isMenuOpen}
          onClick={() => setIsMenuOpen((open) => !open)}
          className="grid size-10 place-items-center rounded-lg border border-[var(--gl-border)] text-[var(--gl-ink)] sm:hidden"
        >
          {isMenuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>
      {isMenuOpen ? (
        <div className="absolute inset-x-0 top-full border-b border-[var(--gl-border)] bg-[var(--gl-surface)] px-5 pb-5 pt-3 shadow-2xl sm:hidden">
          <nav aria-label="التنقل على الهاتف" className="grid gap-1">
            {navigation.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setIsMenuOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-bold text-[var(--gl-ink)] hover:bg-[var(--gl-subtle)]"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-[var(--gl-border)] pt-4">
            <Link
              href="/login"
              onClick={() => setIsMenuOpen(false)}
              className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[var(--gl-border)] px-3 text-sm font-bold text-[var(--gl-ink)]"
            >
              دخول
            </Link>
            <Link
              href="/register"
              onClick={() => setIsMenuOpen(false)}
              className="inline-flex min-h-10 items-center justify-center rounded-lg bg-[var(--gl-accent)] px-3 text-sm font-extrabold text-[var(--gl-accent-ink)]"
            >
              ابدأ مجانًا
            </Link>
          </div>
        </div>
      ) : null}
    </header>
  );
}
