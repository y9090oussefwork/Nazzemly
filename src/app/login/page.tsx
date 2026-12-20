'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { CircleAlert, KeyRound, Loader2, LogIn, ShieldCheck, User, UserPlus } from 'lucide-react';
import { loginMerchant } from '@/app/actions/auth';
import { AuthShell } from '@/components/public/auth-shell';

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const isLocalDemo = process.env.NODE_ENV !== 'production';

  const fillDemoAccount = (account: 'owner' | 'merchant') => {
    setUsername(account === 'owner' ? 'test_owner' : 'test_merchant');
    setPassword(account === 'owner' ? 'TestOwner!2026' : 'TestMerchant!2026');
    setError(null);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!username || !password) {
      setError('اكتب اسم المستخدم وكلمة المرور أولًا.');
      return;
    }

    startTransition(async () => {
      const result = await loginMerchant(username, password);
      if (result.success) {
        router.push(result.role === 'super_admin' ? '/admin' : '/dashboard');
        return;
      }
      setError(result.error || 'تعذر تسجيل الدخول الآن. تأكد من البيانات ثم حاول مرة أخرى.');
    });
  };

  return (
    <AuthShell mode="login">
      <div className="flex items-start justify-between gap-5">
        <div>
          <h1 className="text-3xl font-extrabold tracking-[-0.02em] text-[var(--gl-ink)]">تسجيل الدخول</h1>
          <p className="mt-2 text-sm font-medium leading-6 text-[var(--gl-muted)]">
            اكتب بيانات حسابك للوصول إلى مساحة تشغيل متجرك.
          </p>
        </div>
        <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] text-[var(--gl-ink)]">
          <ShieldCheck className="size-5" />
        </span>
      </div>

      {error ? (
        <div
          role="alert"
          aria-live="polite"
          style={{ backgroundColor: 'var(--gl-danger-bg)', color: 'var(--gl-danger-fg)' }}
          className="mt-6 flex items-start gap-3 rounded-xl border border-[var(--gl-border)] p-4 text-sm font-bold leading-6"
        >
          <CircleAlert className="mt-0.5 size-5 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {isLocalDemo ? (
        <div className="mt-6 rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] p-4">
          <p className="text-sm font-extrabold text-[var(--gl-ink)]">بيانات اختبار محلية</p>
          <p className="mt-1 text-xs font-medium leading-6 text-[var(--gl-muted)]">
            هذه الأزرار تظهر في بيئة التطوير فقط ولن تظهر للتجار في الموقع المنشور.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => fillDemoAccount('owner')}
              className="min-h-10 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] px-3 text-xs font-bold text-[var(--gl-ink)] transition hover:bg-[var(--gl-subtle)]"
            >
              حساب المالك
            </button>
            <button
              type="button"
              onClick={() => fillDemoAccount('merchant')}
              className="min-h-10 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] px-3 text-xs font-bold text-[var(--gl-ink)] transition hover:bg-[var(--gl-subtle)]"
            >
              حساب تاجر
            </button>
          </div>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-7 space-y-5">
        <div>
          <label htmlFor="username" className="mb-2 block text-sm font-bold text-[var(--gl-ink)]">
            اسم المستخدم
          </label>
          <div className="relative">
            <User className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-[var(--gl-muted)]" />
            <input
              id="username"
              name="username"
              autoComplete="username"
              dir="ltr"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              disabled={isPending}
              placeholder="اسم المستخدم"
              className="min-h-12 w-full rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-4 pr-11 text-sm font-bold text-[var(--gl-ink)] outline-none transition placeholder:text-[var(--gl-muted)] focus:border-[var(--gl-ink)] disabled:cursor-not-allowed disabled:opacity-60"
            />
          </div>
        </div>

        <div>
          <label htmlFor="password" className="mb-2 block text-sm font-bold text-[var(--gl-ink)]">
            كلمة المرور
          </label>
          <div className="relative">
            <KeyRound className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-[var(--gl-muted)]" />
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              dir="ltr"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={isPending}
              placeholder="كلمة المرور"
              className="min-h-12 w-full rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-4 pr-11 text-sm font-bold text-[var(--gl-ink)] outline-none transition placeholder:text-[var(--gl-muted)] focus:border-[var(--gl-ink)] disabled:cursor-not-allowed disabled:opacity-60"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[var(--gl-accent)] px-5 text-sm font-extrabold text-[var(--gl-accent-ink)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 active:translate-y-px"
        >
          {isPending ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              جارٍ تسجيل الدخول
            </>
          ) : (
            <>
              <LogIn className="size-4" />
              تسجيل الدخول
            </>
          )}
        </button>
      </form>

      <div className="mt-8 border-t border-[var(--gl-border)] pt-6">
        <p className="text-sm font-medium text-[var(--gl-muted)]">ليس لديك متجر بعد؟</p>
        <Link
          href="/register"
          className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-4 text-sm font-bold text-[var(--gl-ink)] transition hover:bg-[var(--gl-subtle)]"
        >
          <UserPlus className="size-4" />
          أنشئ متجرًا مجانًا لمدة 14 يومًا
        </Link>
      </div>
    </AuthShell>
  );
}
