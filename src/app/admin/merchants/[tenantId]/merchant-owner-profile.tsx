/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import { useCallback, useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Bot,
  Building2,
  CalendarClock,
  CreditCard,
  Edit3,
  FileText,
  Infinity as InfinityIcon,
  KeyRound,
  Loader2,
  LogIn,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { getCurrentUser } from '@/app/actions/auth';
import {
  enterMerchantDashboard,
  getMerchantOwnerProfile,
  getOwnerShellSummary,
  updateMerchantSaaS,
} from '@/app/actions/superadmin';
import { AdminShell, AdminShellBadges, AdminToast } from '@/components/admin/admin-shell';
import { MerchantCredentialsModal } from '@/components/admin/merchant-credentials-modal';
import {
  formatAuditAction,
  formatLimitNumber,
  isUnlimited,
  UNLIMITED_LIMIT,
} from '@/lib/plan-limits';

const formatDate = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

export default function MerchantOwnerProfile({ tenantId }: { tenantId: string }) {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [data, setData] = useState<any>(null);
  const [badges, setBadges] = useState<AdminShellBadges>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<AdminToast | null>(null);
  const [isPending, startTransition] = useTransition();

  const [credentialsModalOpen, setCredentialsModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    storeName: '',
    plan: 'basic',
    status: 'active',
    expiry: '',
    balance: 0,
    useCustomLimits: false,
    maxCustomers: '500',
    maxCustomersUnlimited: false,
    maxUsers: '3',
    maxUsersUnlimited: false,
  });

  const notify = useCallback((type: AdminToast['type'], message: string) => {
    setToast({ type, message });
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    const [profileRes, summaryRes] = await Promise.all([
      getMerchantOwnerProfile(tenantId),
      getOwnerShellSummary(),
    ]);
    if (profileRes.success) {
      setData(profileRes);
      setError('');
    } else {
      setError(profileRes.error || 'تعذر تحميل ملف التاجر.');
    }
    if (summaryRes.success) {
      setBadges(summaryRes.summary);
    }
    setLoading(false);
  }, [tenantId]);

  useEffect(() => {
    void getCurrentUser().then((user) => {
      if (!user || user.role !== 'super_admin') {
        router.replace('/login');
      } else {
        setCurrentUser(user);
        void refresh();
      }
    });
  }, [router, refresh]);

  const openEditModal = () => {
    if (!data?.merchant) return;
    const m = data.merchant;
    const plans: any[] = data.plans || [];
    const matchedPlan = plans.find((p) => p.code === m.saasPlan);
    const hasCustomLimits = Boolean(
      matchedPlan &&
        (matchedPlan.maxCustomers !== m.maxCustomers || matchedPlan.maxUsers !== m.maxUsers),
    );
    const expiryDate = m.saasExpiry ? new Date(m.saasExpiry) : null;
    setEditForm({
      storeName: m.storeName || '',
      plan: m.saasPlan === 'free_trial' && plans.length ? plans[0].code : m.saasPlan,
      status: m.saasStatus,
      expiry: expiryDate && !Number.isNaN(expiryDate.getTime()) ? expiryDate.toISOString().slice(0, 10) : '',
      balance: Number(m.saasBalance || 0),
      useCustomLimits: hasCustomLimits,
      maxCustomers: isUnlimited(m.maxCustomers) ? '500' : String(m.maxCustomers),
      maxCustomersUnlimited: isUnlimited(m.maxCustomers),
      maxUsers: isUnlimited(m.maxUsers) ? '3' : String(m.maxUsers),
      maxUsersUnlimited: isUnlimited(m.maxUsers),
    });
    setEditModalOpen(true);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateMerchantSaaS(tenantId, {
        storeName: editForm.storeName,
        plan: editForm.plan,
        status: editForm.status,
        expiry: editForm.expiry,
        balance: editForm.balance,
        useCustomLimits: editForm.useCustomLimits,
        maxCustomers: editForm.maxCustomersUnlimited ? UNLIMITED_LIMIT : Number(editForm.maxCustomers),
        maxUsers: editForm.maxUsersUnlimited ? UNLIMITED_LIMIT : Number(editForm.maxUsers),
      });
      if (res.success) {
        notify('success', 'تم تحديث بيانات واشتراك المتجر بنجاح.');
        setEditModalOpen(false);
        await refresh();
      } else {
        notify('error', res.error || 'تعذر تحديث المتجر');
      }
    });
  };

  const handleOpenStoreDashboard = () => {
    startTransition(async () => {
      const res = await enterMerchantDashboard(tenantId);
      if (res.success) {
        router.push('/dashboard');
        router.refresh();
      } else {
        notify('error', res.error || 'تعذر فتح لوحة تحكم المتجر');
      }
    });
  };

  const merchant = data?.merchant;
  const plans: any[] = data?.plans || [];
  const planName = plans.find((p) => p.code === merchant?.saasPlan)?.name || merchant?.saasPlan || '—';

  return (
    <AdminShell
      activeSection="merchants"
      title={merchant ? `ملف متجر: ${merchant.storeName}` : 'ملف التاجر'}
      subtitle="إدارة بيانات الدخول، الاشتراك، الحدود، الفواتير، والنشاط التشغيلي."
      username={currentUser?.username}
      badges={badges}
      loading={loading}
      onRefresh={() => void refresh()}
      toast={toast}
      onDismissToast={() => setToast(null)}
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin?tab=merchants"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] px-3 text-xs font-bold text-zinc-200 hover:border-[var(--gl-ink)]/40"
          >
            <ArrowRight className="h-4 w-4" />
            التجار
          </Link>
          {merchant ? (
            <>
              <button
                type="button"
                disabled={isPending}
                onClick={handleOpenStoreDashboard}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[var(--gl-accent)] px-3.5 text-xs font-extrabold text-[var(--gl-accent-ink)] hover:opacity-90 disabled:opacity-50"
              >
                {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
                فتح لوحة تحكم المتجر
              </button>
              <button
                type="button"
                onClick={() => setCredentialsModalOpen(true)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[var(--gl-border)] bg-emerald-400/10 px-3.5 text-xs font-black text-[var(--gl-ink)] hover:bg-[var(--gl-subtle)]"
              >
                <KeyRound className="h-4 w-4" />
                بيانات الدخول ونسخها
              </button>
              <button
                type="button"
                onClick={openEditModal}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] px-3 text-xs font-bold text-white hover:border-[var(--gl-ink)]/40"
              >
                <Edit3 className="h-4 w-4" />
                تعديل الاشتراك
              </button>
            </>
          ) : null}
        </div>
      }
    >
      {error ? (
        <div className="rounded-xl border border-rose-400/35 bg-rose-400/10 p-5 text-sm font-bold text-rose-100">
          {error}
        </div>
      ) : !merchant ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)]" />
            ))}
          </div>
          <div className="h-72 animate-pulse rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)]" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* KPIs */}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-4">
              <div className="flex items-center justify-between text-zinc-400">
                <span className="text-xs font-bold">رصيد المنصة</span>
                <Wallet className="h-4 w-4 text-[var(--gl-success-fg)]" />
              </div>
              <p className="mt-3 text-2xl font-black tabular-nums text-white">
                {Number(merchant.saasBalance).toFixed(2)} <span className="text-xs text-zinc-400">EGP</span>
              </p>
            </div>

            <div className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-4">
              <div className="flex items-center justify-between text-zinc-400">
                <span className="text-xs font-bold">العملاء (الاستهلاك / الحد)</span>
                <Users className="h-4 w-4 text-[var(--gl-success-fg)]" />
              </div>
              <p className="mt-3 text-2xl font-black tabular-nums text-white">
                {merchant._count.customers}{' '}
                <span className="text-sm font-bold text-zinc-400">
                  / {formatLimitNumber(merchant.maxCustomers)}
                </span>
              </p>
            </div>

            <div className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-4">
              <div className="flex items-center justify-between text-zinc-400">
                <span className="text-xs font-bold">الاشتراكات</span>
                <CalendarClock className="h-4 w-4 text-[var(--gl-success-fg)]" />
              </div>
              <p className="mt-3 text-2xl font-black tabular-nums text-white">{merchant._count.subscriptions}</p>
            </div>

            <div className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-4">
              <div className="flex items-center justify-between text-zinc-400">
                <span className="text-xs font-bold">الخدمات والطلبات</span>
                <FileText className="h-4 w-4 text-[var(--gl-success-fg)]" />
              </div>
              <p className="mt-3 text-2xl font-black tabular-nums text-white">
                {merchant._count.services} خدمة · {merchant._count.orders} طلب
              </p>
            </div>
          </div>

          {/* Main Grid */}
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="space-y-5 lg:col-span-2">
              {/* Store & Accounts */}
              <article className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--gl-border)] pb-4">
                  <h2 className="flex items-center gap-2 text-sm font-black text-white">
                    <Building2 className="h-4 w-4 text-[var(--gl-success-fg)]" />
                    بيانات المتجر والاشتراك
                  </h2>
                  <span
                    className={`rounded-md px-2.5 py-1 text-[11px] font-black ${
                      merchant.saasStatus === 'active'
                        ? 'bg-[var(--gl-success-bg)] text-[var(--gl-success-fg)]'
                        : 'bg-rose-400/15 text-rose-200'
                    }`}
                  >
                    {merchant.saasStatus === 'active' ? 'اشتراك نشط' : merchant.saasStatus}
                  </span>
                </div>

                <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
                  <div className="rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] p-3">
                    <dt className="text-zinc-400">الباقة الحالية</dt>
                    <dd className="mt-1 flex items-center gap-1.5 font-black text-white">
                      {isUnlimited(merchant.maxCustomers) ? (
                        <InfinityIcon className="h-4 w-4 text-[var(--gl-success-fg)]" />
                      ) : null}
                      {planName}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] p-3">
                    <dt className="text-zinc-400">تاريخ الانتهاء</dt>
                    <dd className="mt-1 font-bold text-white">{formatDate(merchant.saasExpiry)}</dd>
                  </div>
                  <div className="rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] p-3">
                    <dt className="text-zinc-400">حد الفريق</dt>
                    <dd className="mt-1 font-bold text-white">
                      {merchant._count.users} / {formatLimitNumber(merchant.maxUsers)}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] p-3">
                    <dt className="text-zinc-400">التجديد التلقائي</dt>
                    <dd className="mt-1 font-bold text-white">{merchant.autoRenew ? 'مفعل' : 'غير مفعل'}</dd>
                  </div>
                  <div className="rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] p-3 sm:col-span-2">
                    <dt className="flex items-center gap-1 text-zinc-400">
                      <Bot className="h-3.5 w-3.5" />
                      بوت تيليجرام
                    </dt>
                    <dd className="mt-1 font-bold text-white">
                      {merchant.botSettings?.botUsername
                        ? `@${merchant.botSettings.botUsername} — ${merchant.botSettings.connectionStatus}`
                        : 'لم يتم ربط بوت بعد'}
                    </dd>
                  </div>
                </dl>

                {/* Users Quick Table */}
                <div className="mt-5 border-t border-[var(--gl-border)] pt-4">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <p className="text-xs font-black text-zinc-200">حسابات الدخول الخاصة بالمتجر</p>
                    <button
                      type="button"
                      onClick={() => setCredentialsModalOpen(true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--gl-border)] bg-emerald-400/10 px-2.5 py-1 text-[11px] font-black text-[var(--gl-ink)] hover:bg-[var(--gl-subtle)]"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      نسخ / إعادة تعيين كلمات المرور
                    </button>
                  </div>
                  <div className="divide-y divide-[var(--gl-border)] rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)]">
                    {merchant.users.map((user: any) => (
                      <div
                        key={user.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 text-xs"
                      >
                        <div>
                          <p className="font-black text-white">
                            {user.fullName || user.username}{' '}
                            <span className="font-mono font-semibold text-[var(--gl-success-fg)]" dir="ltr">
                              (@{user.username})
                            </span>
                          </p>
                          <p className="mt-1 text-[11px] text-zinc-400">
                            الدور: {user.role === 'admin' ? 'مدير المتجر' : user.role} · آخر دخول:{' '}
                            {formatDate(user.lastLoginAt)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-black ${
                              user.ownerPassword
                                ? 'bg-[var(--gl-success-bg)] text-[var(--gl-success-fg)]'
                                : 'bg-[var(--gl-subtle)] text-zinc-400'
                            }`}
                          >
                            {user.ownerPassword ? 'كلمة المرور محفوظة للنسخ' : 'تحتاج إعادة تعيين للنسخ'}
                          </span>
                          <span
                            className={`text-[11px] font-black ${
                              user.isActive ? 'text-[var(--gl-success-fg)]' : 'text-rose-300'
                            }`}
                          >
                            {user.isActive ? 'نشط' : 'موقوف'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </article>

              {/* Invoices */}
              <article className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5">
                <h2 className="flex items-center gap-2 text-sm font-black text-white">
                  <CreditCard className="h-4 w-4 text-[var(--gl-success-fg)]" />
                  الفواتير وطلبات الشحن
                </h2>
                <div className="mt-4 overflow-x-auto">
                  <table className="min-w-[560px] w-full text-right text-xs">
                    <thead className="border-b border-[var(--gl-border)] text-zinc-400">
                      <tr>
                        <th className="pb-3">الرقم</th>
                        <th className="pb-3">المبلغ</th>
                        <th className="pb-3">الحالة</th>
                        <th className="pb-3">التاريخ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--gl-border)]">
                      {data.invoices.map((invoice: any) => (
                        <tr key={invoice.id}>
                          <td className="py-3 font-mono font-bold text-white">{invoice.number}</td>
                          <td className="py-3 font-black tabular-nums text-[var(--gl-success-fg)]">
                            {Number(invoice.amount).toFixed(2)} {invoice.currency}
                          </td>
                          <td className="py-3 text-zinc-300">{invoice.status}</td>
                          <td className="py-3 text-zinc-400">{formatDate(invoice.paidAt || invoice.createdAt)}</td>
                        </tr>
                      ))}
                      {!data.invoices.length ? (
                        <tr>
                          <td colSpan={4} className="py-5 text-center text-zinc-400">
                            لا توجد فواتير مسجّلة بعد.
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
              </article>

              {/* Audit Logs */}
              <article className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5">
                <h2 className="flex items-center gap-2 text-sm font-black text-white">
                  <ShieldCheck className="h-4 w-4 text-[var(--gl-success-fg)]" />
                  آخر النشاطات المسجّلة
                </h2>
                <div className="mt-3 divide-y divide-[var(--gl-border)]">
                  {data.auditLogs.slice(0, 20).map((log: any) => (
                    <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs">
                      <div>
                        <p className="font-bold text-white">{formatAuditAction(log.action)}</p>
                        <p className="mt-0.5 text-[11px] text-zinc-400">
                          {log.user?.username ? `@${log.user.username}` : 'النظام'} · {formatDate(log.createdAt)}
                        </p>
                      </div>
                      <span className="rounded bg-[var(--gl-subtle)] px-2 py-0.5 font-mono text-[10px] text-zinc-400">
                        {log.entityType}
                      </span>
                    </div>
                  ))}
                  {!data.auditLogs.length ? (
                    <p className="py-5 text-xs text-zinc-400">لا توجد سجلات نشاط بعد.</p>
                  ) : null}
                </div>
              </article>
            </div>

            {/* Right Sidebar */}
            <aside className="space-y-5">
              <article className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5">
                <h2 className="text-sm font-black text-white">برنامج إحالة التاجر</h2>
                {merchant.referralProgram ? (
                  <div className="mt-4 space-y-2.5 text-xs">
                    <p className="rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] p-3 font-mono font-bold text-[var(--gl-success-fg)]">
                      {merchant.referralProgram.code}
                    </p>
                    <p className="text-zinc-300">
                      النسبة: <b className="text-[var(--gl-success-fg)]">{Number(merchant.referralProgram.commissionRate).toFixed(0)}%</b>
                    </p>
                    <p className="text-zinc-300">
                      المدعوون: <b className="text-white">{merchant.referralProgram._count.attributions}</b>
                    </p>
                    <p className="text-zinc-300">
                      الرصيد المتاح:{' '}
                      <b className="tabular-nums text-white">
                        {Number(merchant.referralProgram.availableBalance).toFixed(2)} EGP
                      </b>
                    </p>
                    <p className="text-zinc-300">
                      طلبات السحب: <b className="text-white">{merchant.referralProgram._count.payoutRequests}</b>
                    </p>
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-zinc-400">لم يُنشأ برنامج إحالة لهذا المتجر بعد.</p>
                )}
              </article>

              <article className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5">
                <h2 className="text-sm font-black text-white">وسائل التواصل والدفع لدى التاجر</h2>
                <div className="mt-3 space-y-2 text-xs">
                  {merchant.contacts.map((item: any, index: number) => (
                    <p key={`c-${index}`} className="rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] p-2.5 text-zinc-300">
                      <b className="text-white">{item.label}:</b> {item.value}
                    </p>
                  ))}
                  {merchant.paymentMethods.map((item: any, index: number) => (
                    <p key={`p-${index}`} className="rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] p-2.5 text-zinc-300">
                      <b className="text-white">{item.label}:</b> {item.accountIdentifier}
                    </p>
                  ))}
                  {!merchant.contacts.length && !merchant.paymentMethods.length ? (
                    <p className="text-zinc-400">لم يضف التاجر وسائل تواصل أو دفع بعد.</p>
                  ) : null}
                </div>
              </article>
            </aside>
          </div>
        </div>
      )}

      {/* Credentials Modal */}
      {credentialsModalOpen && merchant ? (
        <MerchantCredentialsModal
          storeName={merchant.storeName}
          users={merchant.users || []}
          encryptionReady={data?.encryptionReady}
          onClose={() => setCredentialsModalOpen(false)}
          onUpdated={refresh}
          onNotify={notify}
        />
      ) : null}

      {/* Edit Subscription Modal */}
      {editModalOpen && merchant ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5 shadow-2xl sm:p-6">
            <div className="mb-4 flex items-center justify-between border-b border-[var(--gl-border)] pb-3">
              <h3 className="text-base font-black text-white">تعديل اشتراك المتجر</h3>
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-lg border border-[var(--gl-border)] text-zinc-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-zinc-300">الباقة</span>
                  <select
                    value={editForm.plan}
                    onChange={(e) => setEditForm({ ...editForm, plan: e.target.value })}
                    className="w-full rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 py-2.5 text-sm font-bold text-white"
                  >
                    {plans.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.name} ({formatLimitNumber(p.maxCustomers, 'عميل')})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-zinc-300">الحالة</span>
                  <select
                    value={editForm.status}
                    onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                    className="w-full rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 py-2.5 text-sm font-bold text-white"
                  >
                    <option value="active">نشط</option>
                    <option value="suspended">موقوف</option>
                    <option value="expired">منتهي</option>
                  </select>
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-zinc-300">تاريخ الانتهاء</span>
                  <input
                    type="date"
                    value={editForm.expiry}
                    onChange={(e) => setEditForm({ ...editForm, expiry: e.target.value })}
                    className="w-full rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 py-2.5 text-sm font-bold text-white"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-zinc-300">الرصيد (EGP)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={editForm.balance}
                    onChange={(e) => setEditForm({ ...editForm, balance: Number(e.target.value) })}
                    className="w-full rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 py-2.5 text-sm font-bold text-white"
                  />
                </label>
              </div>
              <div className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] p-3">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-black text-zinc-200">
                  <input
                    type="checkbox"
                    checked={editForm.useCustomLimits}
                    onChange={(e) => setEditForm({ ...editForm, useCustomLimits: e.target.checked })}
                    className="h-4 w-4 accent-[var(--gl-accent)]"
                  />
                  تخصيص حدود استثنائية لهذا المتجر
                </label>
                {editForm.useCustomLimits ? (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] p-2.5">
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="text-[11px] font-bold text-zinc-300">العملاء</span>
                        <label className="flex items-center gap-1 text-[10px] font-black text-[var(--gl-success-fg)]">
                          <input
                            type="checkbox"
                            checked={editForm.maxCustomersUnlimited}
                            onChange={(e) =>
                              setEditForm({ ...editForm, maxCustomersUnlimited: e.target.checked })
                            }
                            className="h-3.5 w-3.5 accent-[var(--gl-accent)]"
                          />
                          بلا حدود
                        </label>
                      </div>
                      <input
                        type="number"
                        min="1"
                        disabled={editForm.maxCustomersUnlimited}
                        value={editForm.maxCustomersUnlimited ? '' : editForm.maxCustomers}
                        placeholder="∞"
                        onChange={(e) => setEditForm({ ...editForm, maxCustomers: e.target.value })}
                        className="w-full rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-2.5 py-1.5 text-xs text-white disabled:opacity-50"
                      />
                    </div>
                    <div className="rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] p-2.5">
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="text-[11px] font-bold text-zinc-300">الفريق</span>
                        <label className="flex items-center gap-1 text-[10px] font-black text-[var(--gl-success-fg)]">
                          <input
                            type="checkbox"
                            checked={editForm.maxUsersUnlimited}
                            onChange={(e) =>
                              setEditForm({ ...editForm, maxUsersUnlimited: e.target.checked })
                            }
                            className="h-3.5 w-3.5 accent-[var(--gl-accent)]"
                          />
                          بلا حدود
                        </label>
                      </div>
                      <input
                        type="number"
                        min="1"
                        disabled={editForm.maxUsersUnlimited}
                        value={editForm.maxUsersUnlimited ? '' : editForm.maxUsers}
                        placeholder="∞"
                        onChange={(e) => setEditForm({ ...editForm, maxUsers: e.target.value })}
                        className="w-full rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-2.5 py-1.5 text-xs text-white disabled:opacity-50"
                      />
                    </div>
                  </div>
                ) : null}
              </div>
              <div className="flex gap-2 border-t border-[var(--gl-border)] pt-3">
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--gl-accent)] text-xs font-extrabold text-[var(--gl-accent-ink)]"
                >
                  {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  حفظ التعديلات
                </button>
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="rounded-xl border border-[var(--gl-border)] px-4 text-xs font-bold text-zinc-300"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </AdminShell>
  );
}
