'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type ReactNode } from 'react';
import { CreditCard, LockKeyhole } from 'lucide-react';

// عندما ينتهي اشتراك التاجر، تظل قناتا التجديد والدعم فقط متاحتين.
const ACCOUNT_ROUTES = new Set(['/dashboard/billing', '/dashboard/support']);

interface AccessGateUser {
  role: string;
  tenantStatus: string;
  tenantExpiry: string | null;
}

export default function DashboardAccessGate({
  user,
  children,
}: {
  user?: AccessGateUser | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const expired = user?.tenantExpiry ? new Date(user.tenantExpiry) <= new Date() : false;
  const inactive = Boolean(
    user && user.role !== 'super_admin' && (user.tenantStatus !== 'active' || expired),
  );

  if (inactive && !ACCOUNT_ROUTES.has(pathname)) {
    return (
      <section className="mx-auto max-w-3xl py-10 text-center" dir="rtl">
        <div
          style={{ backgroundColor: 'var(--gl-warn-bg)', color: 'var(--gl-warn-fg)' }}
          className="rounded-xl border border-[var(--gl-border)] p-8"
        >
          <LockKeyhole className="mx-auto h-9 w-9" />
          <h2 className="mt-4 text-xl font-extrabold text-[var(--gl-ink)]">
            اشتراك المنصة يحتاج إلى تجديد
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-[var(--gl-muted)]">
            تبقى بيانات متجرك محفوظة، لكن أدوات التشغيل متوقفة مؤقتاً حتى يتم التجديد. افتح الحساب والفوترة لتشاهد رصيد المحفظة وتختار الباقة والمدة ثم تجدّد فوراً.
          </p>
          <Link
            href="/dashboard/billing"
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[var(--gl-accent)] px-5 py-2.5 text-sm font-extrabold text-[var(--gl-accent-ink)]"
          >
            <CreditCard className="h-4 w-4" />
            فتح التجديد والمحفظة
          </Link>
        </div>
      </section>
    );
  }

  return <>{children}</>;
}
