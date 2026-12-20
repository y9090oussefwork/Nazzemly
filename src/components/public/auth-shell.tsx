import type { ReactNode } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import Link from 'next/link';
import { SiteBrand } from './site-brand';

type AuthShellProps = {
  children: ReactNode;
  mode: 'login' | 'register';
  referralNote?: ReactNode;
};

const sellingPoints = [
  'متابعة كل عميل واشتراك من مكان واحد.',
  'طلبات وتنفيذ واضحان دون رسائل متفرقة.',
  'تنبيهات وتجديدات قبل أن تؤثر على المبيعات.',
];

export function AuthShell({ children, mode, referralNote }: AuthShellProps) {
  const isLogin = mode === 'login';
  const title = isLogin ? 'رجوعك للعمل يجب أن يكون بسيطًا.' : 'ابدأ تشغيل متجرك بطريقة مرتبة.';
  const body = isLogin
    ? 'ادخل إلى مساحة تشغيل خدماتك الرقمية وواصل من آخر خطوة وصلت إليها.'
    : 'أنشئ متجرك التجريبي، ثم ابدأ بتجهيز خدماتك وعملائك بالترتيب الذي يناسبك.';

  return (
    <main dir="rtl" className="public-shell min-h-dvh bg-[var(--gl-bg)] px-4 py-4 text-[var(--gl-ink)] sm:px-6 sm:py-8">
      <div className="mx-auto grid min-h-[calc(100dvh-2rem)] max-w-6xl overflow-hidden rounded-2xl border border-[var(--gl-border)] bg-[var(--gl-surface)] sm:min-h-[calc(100dvh-4rem)] lg:grid-cols-[0.9fr_1.1fr]">
        <aside className="relative flex flex-col border-b border-[var(--gl-border)] bg-[var(--gl-bg)] p-6 sm:p-9 lg:border-b-0 lg:border-l lg:p-12">
          <div className="flex items-center justify-between gap-4">
            <SiteBrand />
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--gl-muted)] transition-colors hover:text-[var(--gl-ink)]"
            >
              <ArrowRight className="size-4" />
              الموقع
            </Link>
          </div>

          <div className="my-auto py-12 lg:py-16">
            <p className="max-w-md text-3xl font-extrabold leading-[1.2] tracking-[-0.02em] text-[var(--gl-ink)] sm:text-4xl">
              {title}
            </p>
            <p className="mt-4 max-w-md text-sm font-medium leading-7 text-[var(--gl-muted)]">{body}</p>
            <div className="mt-8 grid gap-3.5 border-t border-[var(--gl-border)] pt-6 text-sm font-bold text-[var(--gl-ink)]">
              {sellingPoints.map((item) => (
                <p key={item} className="flex items-start gap-3">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border border-[var(--gl-border)] bg-[var(--gl-surface)] text-[var(--gl-success-fg)]">
                    <Check className="size-3.5" strokeWidth={2.5} />
                  </span>
                  {item}
                </p>
              ))}
            </div>
          </div>

          {referralNote}
          <p className="mt-7 text-xs font-bold text-[var(--gl-muted)]">منصة تشغيل للتجارة الرقمية</p>
        </aside>

        <section className="flex items-center bg-[var(--gl-surface)] p-6 sm:p-9 lg:p-12">
          <div className="mx-auto w-full max-w-md">{children}</div>
        </section>
      </div>
    </main>
  );
}
