'use client';

import { useState, useTransition } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LockOpen,
  Power,
  RefreshCw,
  Share2,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  resetMerchantUserPassword,
  toggleMerchantUserActive,
  unlockMerchantUser,
} from '@/app/actions/superadmin';
import { buildMerchantLoginShareText, generateStrongPassword } from '@/lib/plan-limits';

export interface MerchantCredentialUser {
  id: string;
  username: string;
  fullName?: string | null;
  email?: string | null;
  role: string;
  isActive: boolean;
  lastLoginAt?: string | Date | null;
  lockedUntil?: string | Date | null;
  failedLoginAttempts?: number;
  hasSavedPassword?: boolean;
  ownerPassword?: string | null;
}

interface MerchantCredentialsModalProps {
  storeName: string;
  users: MerchantCredentialUser[];
  encryptionReady?: boolean;
  onClose: () => void;
  onUpdated: () => Promise<void> | void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function MerchantCredentialsModal({
  storeName,
  users,
  encryptionReady = true,
  onClose,
  onUpdated,
  onNotify,
}: MerchantCredentialsModalProps) {
  const [isPending, startTransition] = useTransition();
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [resetUserId, setResetUserId] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [freshPasswords, setFreshPasswords] = useState<Record<string, string>>({});

  const loginUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/login` : '/login';

  const copyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify('success', `تم نسخ ${label}`);
      setTimeout(() => setCopiedKey((current) => (current === key ? null : current)), 2200);
    } catch {
      onNotify('error', 'تعذر النسخ التلقائي — انسخ النص يدوياً.');
    }
  };

  const handleResetSubmit = (userId: string) => {
    if (!newPassword.trim()) return;
    startTransition(async () => {
      const res = await resetMerchantUserPassword(userId, newPassword.trim());
      if (res.success && res.credentials) {
        setFreshPasswords((curr) => ({ ...curr, [userId]: res.credentials!.password }));
        setRevealed((curr) => ({ ...curr, [userId]: true }));
        setResetUserId(null);
        setNewPassword('');
        onNotify(
          'success',
          res.credentials.savedEncrypted
            ? `تم تعيين كلمة مرور جديدة للحساب @${res.credentials.username} وحفظها مشفّرة للنسخ.`
            : `تم تعيين كلمة مرور جديدة للحساب @${res.credentials.username}. (ملاحظة: أضف APP_ENCRYPTION_KEY في السيرفر لحفظها تلقائياً لاحقاً)`,
        );
        await onUpdated();
      } else {
        onNotify('error', res.error || 'تعذر تحديث كلمة المرور');
      }
    });
  };

  const handleUnlock = (userId: string) => {
    startTransition(async () => {
      const res = await unlockMerchantUser(userId);
      if (res.success) {
        onNotify('success', 'تم فك قفل الحساب بنجاح.');
        await onUpdated();
      } else {
        onNotify('error', res.error || 'تعذر فك قفل الحساب');
      }
    });
  };

  const handleToggleActive = (user: MerchantCredentialUser) => {
    startTransition(async () => {
      const res = await toggleMerchantUserActive(user.id, !user.isActive);
      if (res.success) {
        onNotify('success', !user.isActive ? `تم تفعيل حساب @${user.username}` : `تم إيقاف حساب @${user.username}`);
        await onUpdated();
      } else {
        onNotify('error', res.error || 'تعذر تحديث حالة الحساب');
      }
    });
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        className="max-h-[calc(100dvh-2rem)] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5 shadow-2xl sm:p-6"
      >
        <div className="mb-5 flex items-start justify-between gap-4 border-b border-[var(--gl-border)] pb-4">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 text-base font-black text-white">
              <KeyRound className="h-5 w-5 text-[var(--gl-success-fg)]" />
              بيانات دخول متجر: {storeName}
            </h3>
            <p className="mt-1 text-xs font-semibold text-zinc-400">
              انسخ بيانات الدخول وأرسلها للتاجر مباشرة في حال نسيانها، أو أنشئ له كلمة مرور جديدة.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[var(--gl-border)] text-zinc-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Login URL Box */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="text-[10px] font-bold text-zinc-400">رابط تسجيل الدخول</p>
            <p className="truncate font-mono text-xs font-bold text-[var(--gl-success-fg)]" dir="ltr">
              {loginUrl}
            </p>
          </div>
          <button
            type="button"
            onClick={() => copyText('url', loginUrl, 'رابط الدخول')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--gl-border)] px-2.5 py-1.5 text-xs font-bold text-zinc-200 hover:border-[var(--gl-ink)]/40"
          >
            {copiedKey === 'url' ? <Check className="h-3.5 w-3.5 text-[var(--gl-success-fg)]" /> : <Copy className="h-3.5 w-3.5" />}
            نسخ الرابط
          </button>
        </div>

        {!encryptionReady ? (
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-400/35 bg-amber-400/10 p-3 text-xs font-semibold leading-6 text-amber-100">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <span>
              مفتاح التشفير <code className="font-mono">APP_ENCRYPTION_KEY</code> غير مضبوط في بيئة السيرفر حالياً، لذلك لا تُحفظ كلمات المرور المشفّرة للعرض لاحقاً حتى يتم ضبطه في ملف <code className="font-mono">.env</code>.
            </span>
          </div>
        ) : null}

        {/* Users List */}
        <div className="space-y-3">
          {users.map((user) => {
            const effectivePassword = freshPasswords[user.id] ?? user.ownerPassword ?? null;
            const isShown = Boolean(revealed[user.id]);
            const isLocked = Boolean(user.lockedUntil && new Date(user.lockedUntil) > new Date());
            const shareText = buildMerchantLoginShareText({
              storeName,
              username: user.username,
              password: effectivePassword,
              loginUrl,
            });

            return (
              <div
                key={user.id}
                className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--gl-border)] pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-black text-white" dir="ltr">
                        {user.username}
                      </span>
                      <span className="rounded-md bg-[var(--gl-subtle)] px-2 py-0.5 text-[10px] font-bold text-zinc-300">
                        {user.role === 'admin' ? 'مدير المتجر' : user.role}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-black ${
                          user.isActive
                            ? 'bg-[var(--gl-success-bg)] text-[var(--gl-success-fg)]'
                            : 'bg-rose-400/15 text-rose-200'
                        }`}
                      >
                        {user.isActive ? 'نشط' : 'موقوف'}
                      </span>
                      {isLocked ? (
                        <span className="rounded-md bg-amber-400/15 px-2 py-0.5 text-[10px] font-black text-amber-200">
                          مقفول مؤقتاً
                        </span>
                      ) : null}
                    </div>
                    {user.fullName || user.email ? (
                      <p className="mt-1 text-xs text-zinc-400">
                        {[user.fullName, user.email].filter(Boolean).join(' · ')}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {isLocked ? (
                      <button
                        type="button"
                        onClick={() => handleUnlock(user.id)}
                        disabled={isPending}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-400/10 px-2.5 py-1.5 text-[11px] font-black text-amber-200 hover:bg-amber-400/20"
                      >
                        <LockOpen className="h-3.5 w-3.5" />
                        فك القفل
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => handleToggleActive(user)}
                      disabled={isPending}
                      title={user.isActive ? 'إيقاف الحساب' : 'تفعيل الحساب'}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--gl-border)] px-2.5 py-1.5 text-[11px] font-bold text-zinc-300 hover:bg-[var(--gl-subtle)]"
                    >
                      <Power className="h-3.5 w-3.5" />
                      {user.isActive ? 'إيقاف' : 'تفعيل'}
                    </button>
                  </div>
                </div>

                {/* Credentials rows */}
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold text-zinc-400">اسم المستخدم</p>
                      <p className="truncate font-mono text-xs font-bold text-white select-all" dir="ltr">
                        {user.username}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(`u-${user.id}`, user.username, 'اسم المستخدم')}
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-[var(--gl-border)] text-zinc-300 hover:text-[var(--gl-success-fg)]"
                      title="نسخ اسم المستخدم"
                    >
                      {copiedKey === `u-${user.id}` ? <Check className="h-3.5 w-3.5 text-[var(--gl-success-fg)]" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold text-zinc-400">كلمة المرور</p>
                      {effectivePassword ? (
                        <p className="truncate font-mono text-xs font-bold text-[var(--gl-ink)] select-all" dir="ltr">
                          {isShown ? effectivePassword : '••••••••••••'}
                        </p>
                      ) : (
                        <p className="text-[11px] font-semibold text-amber-200/80">
                          مشفّرة أحادياً — ستُحفظ تلقائياً عند أول دخول للتاجر
                        </p>
                      )}
                    </div>
                    {effectivePassword ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setRevealed((curr) => ({ ...curr, [user.id]: !curr[user.id] }))}
                          className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-[var(--gl-border)] text-zinc-300 hover:text-white"
                          title={isShown ? 'إخفاء' : 'إظهار'}
                        >
                          {isShown ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => copyText(`p-${user.id}`, effectivePassword, 'كلمة المرور')}
                          className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-[var(--gl-border)] text-zinc-300 hover:text-[var(--gl-success-fg)]"
                          title="نسخ كلمة المرور"
                        >
                          {copiedKey === `p-${user.id}` ? <Check className="h-3.5 w-3.5 text-[var(--gl-success-fg)]" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* Action buttons */}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => copyText(`share-${user.id}`, shareText, 'رسالة بيانات الدخول الجاهزة')}
                    className="inline-flex min-h-9 flex-1 items-center justify-center gap-2 rounded-lg bg-[var(--gl-accent)] px-3 text-xs font-extrabold text-[var(--gl-accent-ink)] transition-colors hover:opacity-90"
                  >
                    {copiedKey === `share-${user.id}` ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <Share2 className="h-3.5 w-3.5" />
                    )}
                    {effectivePassword ? 'نسخ رسالة الدخول كاملة (للإرسال)' : 'نسخ الرابط واسم المستخدم'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (resetUserId === user.id) {
                        setResetUserId(null);
                      } else {
                        setResetUserId(user.id);
                        setNewPassword(generateStrongPassword(12));
                      }
                    }}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--gl-border)] px-3 text-xs font-bold text-zinc-200 hover:border-[var(--gl-ink)]/40 hover:text-white"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {effectivePassword ? 'تغيير كلمة المرور' : 'تعيين كلمة مرور جديدة وحفظها'}
                  </button>
                </div>

                {/* Reset password inline panel */}
                {resetUserId === user.id ? (
                  <div className="mt-3 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-subtle)] p-3">
                    <p className="text-xs font-bold text-[var(--gl-ink)]">
                      تعيين كلمة مرور جديدة لـ <span className="font-mono">@{user.username}</span> (ستُحفظ مشفّرة لتتمكن من نسخها لاحقاً)
                    </p>
                    <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                      <input
                        dir="ltr"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="10 أحرف على الأقل (حروف وأرقام)"
                        className="flex-1 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 py-2 font-mono text-xs font-bold text-white outline-none focus:border-[var(--gl-ink)]"
                      />
                      <button
                        type="button"
                        onClick={() => setNewPassword(generateStrongPassword(12))}
                        className="rounded-lg border border-[var(--gl-border)] px-3 py-2 text-xs font-bold text-zinc-200 hover:bg-[var(--gl-subtle)]"
                      >
                        توليد عشوائي
                      </button>
                      <button
                        type="button"
                        disabled={isPending || newPassword.trim().length < 10}
                        onClick={() => handleResetSubmit(user.id)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--gl-accent)] px-4 py-2 text-xs font-extrabold text-[var(--gl-accent-ink)] hover:opacity-90 disabled:opacity-50"
                      >
                        {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                        حفظ الآن
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}

          {!users.length ? (
            <p className="rounded-xl border border-dashed border-[var(--gl-border)] p-6 text-center text-xs text-zinc-400">
              لا توجد حسابات مرتبطة بهذا المتجر.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
