'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { AtSign, Check, CircleAlert, KeyRound, Loader2, Store, Ticket, UserRound } from 'lucide-react';
import { registerMerchantFromReferral } from '@/app/actions/merchant-registration';
import { AuthShell } from '@/components/public/auth-shell';

const REFERRAL_STORAGE_KEY = 'nazzemly_referral_attribution_v1';
const REFERRAL_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function normalizeReferralCode(value: string | null | undefined) {
  const code = value?.trim().toUpperCase() || '';
  return /^NZ-[A-Z0-9]{6,24}$/.test(code) ? code : '';
}

export default function ReferralRegistration({ referralCode }: { referralCode: string }) {
  const [isPending, startTransition] = useTransition();
  const [form, setForm] = useState({ storeName: '', username: '', password: '', email: '', referralCode });
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const directCode = normalizeReferralCode(referralCode);
    let rememberedCode = '';
    try {
      if (directCode) {
        localStorage.setItem(REFERRAL_STORAGE_KEY, JSON.stringify({ code: directCode, expiresAt: Date.now() + REFERRAL_TTL_MS }));
      } else {
        const raw = localStorage.getItem(REFERRAL_STORAGE_KEY);
        const saved = raw ? JSON.parse(raw) : null;
        if (saved && typeof saved.code === 'string' && Number(saved.expiresAt) > Date.now()) {
          rememberedCode = normalizeReferralCode(saved.code);
        } else {
          localStorage.removeItem(REFERRAL_STORAGE_KEY);
        }
      }
    } catch {
      // Storage is only a convenience; server-side code still validates every referral.
    }
    const code = directCode || rememberedCode;
    if (!code) return;
    const timer = window.setTimeout(() => setForm((current) => ({ ...current, referralCode: code })), 0);
    return () => window.clearTimeout(timer);
  }, [referralCode]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setNotice(null);
    startTransition(async () => {
      const result = await registerMerchantFromReferral(form);
      if (result.success) {
        try {
          localStorage.removeItem(REFERRAL_STORAGE_KEY);
        } catch {
          // no-op
        }
        setNotice({ type: 'success', text: 'تم إنشاء متجرك التجريبي بنجاح. ابدأ الآن بتسجيل الدخول.' });
      } else {
        setNotice({ type: 'error', text: result.error || 'تعذر إنشاء المتجر. حاول مرة أخرى.' });
      }
    });
  };

  const referralNote = form.referralCode ? (
    <div className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-4">
      <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--gl-ink)]">
        <Ticket className="size-4 text-[var(--gl-success-fg)]" />
        تم حفظ دعوة صديق
      </div>
      <p className="mt-2 text-xs font-medium leading-6 text-[var(--gl-muted)]">
        سيُطبّق رمز الإحالة تلقائيًا عند إنشاء الحساب. خصم أول اشتراك مدفوع، إن كان متاحًا، تحدده إدارة المنصة.
      </p>
    </div>
  ) : null;

  const fieldInput =
    'min-h-12 w-full rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-4 pr-10 text-sm font-bold text-[var(--gl-ink)] outline-none transition placeholder:text-[var(--gl-muted)] focus:border-[var(--gl-ink)]';

  return (
    <AuthShell mode="register" referralNote={referralNote}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-[-0.02em] text-[var(--gl-ink)]">أنشئ حساب التاجر</h1>
          <p className="mt-2 text-sm font-medium leading-6 text-[var(--gl-muted)]">
            ستحصل على تجربة مجانية لمدة 14 يومًا فورًا.
          </p>
        </div>
        <Link
          href="/login"
          className="shrink-0 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 py-2 text-xs font-bold text-[var(--gl-ink)] transition hover:bg-[var(--gl-subtle)]"
        >
          لدي حساب
        </Link>
      </div>

      {notice ? (
        <div
          role="alert"
          aria-live="polite"
          style={{
            backgroundColor: notice.type === 'success' ? 'var(--gl-success-bg)' : 'var(--gl-danger-bg)',
            color: notice.type === 'success' ? 'var(--gl-success-fg)' : 'var(--gl-danger-fg)',
          }}
          className="mt-6 flex items-start gap-3 rounded-xl border border-[var(--gl-border)] p-4 text-sm font-bold leading-6"
        >
          {notice.type === 'success' ? (
            <Check className="mt-0.5 size-5 shrink-0" />
          ) : (
            <CircleAlert className="mt-0.5 size-5 shrink-0" />
          )}
          <span>
            {notice.text}
            {notice.type === 'success' ? (
              <Link href="/login" className="mr-2 font-extrabold underline underline-offset-4">
                تسجيل الدخول
              </Link>
            ) : null}
          </span>
        </div>
      ) : null}

      <form onSubmit={submit} className="mt-7 grid gap-5">
        <label className="text-sm font-bold text-[var(--gl-ink)]">
          اسم النشاط
          <div className="relative mt-2">
            <Store className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-[var(--gl-muted)]" />
            <input
              required
              value={form.storeName}
              onChange={(event) => setForm({ ...form, storeName: event.target.value })}
              placeholder="مثال: متجر خالد الرقمي"
              className={fieldInput}
            />
          </div>
        </label>

        <div className="grid gap-5 sm:grid-cols-2">
          <label className="text-sm font-bold text-[var(--gl-ink)]">
            اسم المستخدم
            <div className="relative mt-2">
              <UserRound className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-[var(--gl-muted)]" />
              <input
                required
                minLength={3}
                dir="ltr"
                value={form.username}
                onChange={(event) => setForm({ ...form, username: event.target.value })}
                placeholder="khaled_store"
                className={fieldInput}
              />
            </div>
          </label>
          <label className="text-sm font-bold text-[var(--gl-ink)]">
            كلمة المرور
            <div className="relative mt-2">
              <KeyRound className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-[var(--gl-muted)]" />
              <input
                required
                minLength={10}
                type="password"
                dir="ltr"
                value={form.password}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
                placeholder="حروف وأرقام، 10+"
                className={fieldInput}
              />
            </div>
          </label>
        </div>

        <label className="text-sm font-bold text-[var(--gl-ink)]">
          البريد الإلكتروني <span className="font-medium text-[var(--gl-muted)]">اختياري</span>
          <div className="relative mt-2">
            <AtSign className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-[var(--gl-muted)]" />
            <input
              type="email"
              dir="ltr"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              placeholder="name@example.com"
              className={fieldInput}
            />
          </div>
        </label>

        <label className="text-sm font-bold text-[var(--gl-ink)]">
          رمز الإحالة <span className="font-medium text-[var(--gl-muted)]">اختياري</span>
          <div className="relative mt-2">
            <Ticket className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-[var(--gl-muted)]" />
            <input
              dir="ltr"
              value={form.referralCode}
              onChange={(event) => setForm({ ...form, referralCode: event.target.value.toUpperCase() })}
              placeholder="NZ-XXXXXXXX"
              className={`${fieldInput} font-[family-name:var(--font-geist-mono)]`}
            />
          </div>
        </label>

        <button
          disabled={isPending}
          className="mt-1 inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[var(--gl-accent)] px-4 text-sm font-extrabold text-[var(--gl-accent-ink)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 active:translate-y-px"
        >
          {isPending ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              جارٍ إنشاء المتجر
            </>
          ) : (
            <>
              <Store className="size-4" />
              إنشاء المتجر وبدء التجربة
            </>
          )}
        </button>
      </form>

      <p className="mt-5 text-center text-xs font-medium leading-6 text-[var(--gl-muted)]">
        بإنشاء الحساب، تبدأ التجربة المجانية لمدة 14 يومًا. يمكنك التجديد لاحقًا من محفظة المنصة.
      </p>
    </AuthShell>
  );
}
