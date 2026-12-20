'use client';

import { FormEvent, useState, useTransition } from 'react';
import {
  Check,
  Edit3,
  Infinity as InfinityIcon,
  Layers,
  Loader2,
  Plus,
  Power,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  deletePlan,
  ensureUnlimitedPlan,
  savePlan,
  togglePlanActive,
} from '@/app/actions/superadmin';
import {
  formatFeatureLabel,
  formatLimitNumber,
  isUnlimited,
  PLAN_FEATURE_OPTIONS,
  UNLIMITED_LIMIT,
} from '@/lib/plan-limits';

export interface AdminPlanItem {
  id: string;
  code: string;
  name: string;
  priceMonthly: number;
  priceYearly: number | null;
  maxUsers: number;
  maxCustomers: number;
  maxMessages: number;
  features: string[];
  isActive: boolean;
  merchantCount?: number;
  subscriptionCount?: number;
}

interface PlanEditorSectionProps {
  plans: AdminPlanItem[];
  onChanged: () => Promise<void> | void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

interface PlanFormState {
  id?: string;
  code: string;
  name: string;
  priceMonthly: string;
  priceYearly: string;
  maxUsers: string;
  maxUsersUnlimited: boolean;
  maxCustomers: string;
  maxCustomersUnlimited: boolean;
  maxMessages: string;
  maxMessagesUnlimited: boolean;
  features: string[];
  customFeature: string;
  isActive: boolean;
  syncExistingTenants: boolean;
}

const EMPTY_FORM: PlanFormState = {
  code: '',
  name: '',
  priceMonthly: '200',
  priceYearly: '',
  maxUsers: '5',
  maxUsersUnlimited: false,
  maxCustomers: '1000',
  maxCustomersUnlimited: false,
  maxMessages: '10000',
  maxMessagesUnlimited: false,
  features: ['crm', 'tasks', 'telegram_bot', 'payments', 'reports'],
  customFeature: '',
  isActive: true,
  syncExistingTenants: true,
};

export function PlanEditorSection({ plans, onChanged, onNotify }: PlanEditorSectionProps) {
  const [isPending, startTransition] = useTransition();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<PlanFormState>(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState<AdminPlanItem | null>(null);

  const hasUnlimitedPlan = plans.some(
    (p) => p.code === 'unlimited' || (isUnlimited(p.maxCustomers) && isUnlimited(p.maxUsers)),
  );

  const openCreate = (presetUnlimited = false) => {
    if (presetUnlimited) {
      setForm({
        code: 'unlimited',
        name: 'بلا حدود',
        priceMonthly: '600',
        priceYearly: '6000',
        maxUsers: '100',
        maxUsersUnlimited: true,
        maxCustomers: '10000',
        maxCustomersUnlimited: true,
        maxMessages: '100000',
        maxMessagesUnlimited: true,
        features: PLAN_FEATURE_OPTIONS.map((f) => f.code),
        customFeature: '',
        isActive: true,
        syncExistingTenants: true,
      });
    } else {
      setForm(EMPTY_FORM);
    }
    setModalOpen(true);
  };

  const openEdit = (plan: AdminPlanItem) => {
    setForm({
      id: plan.id,
      code: plan.code,
      name: plan.name,
      priceMonthly: String(plan.priceMonthly),
      priceYearly: plan.priceYearly ? String(plan.priceYearly) : '',
      maxUsers: isUnlimited(plan.maxUsers) ? '10' : String(plan.maxUsers),
      maxUsersUnlimited: isUnlimited(plan.maxUsers),
      maxCustomers: isUnlimited(plan.maxCustomers) ? '1000' : String(plan.maxCustomers),
      maxCustomersUnlimited: isUnlimited(plan.maxCustomers),
      maxMessages: isUnlimited(plan.maxMessages) ? '10000' : String(plan.maxMessages),
      maxMessagesUnlimited: isUnlimited(plan.maxMessages),
      features: Array.isArray(plan.features) ? [...plan.features] : [],
      customFeature: '',
      isActive: plan.isActive,
      syncExistingTenants: true,
    });
    setModalOpen(true);
  };

  const toggleFeature = (code: string) => {
    setForm((current) => ({
      ...current,
      features: current.features.includes(code)
        ? current.features.filter((f) => f !== code)
        : [...current.features, code],
    }));
  };

  const addCustomFeature = () => {
    const val = form.customFeature.trim();
    if (!val) return;
    setForm((current) => ({
      ...current,
      features: current.features.includes(val) ? current.features : [...current.features, val],
      customFeature: '',
    }));
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    startTransition(async () => {
      const result = await savePlan({
        id: form.id,
        code: form.code,
        name: form.name,
        priceMonthly: Number(form.priceMonthly),
        priceYearly: form.priceYearly.trim() ? Number(form.priceYearly) : null,
        maxUsers: form.maxUsersUnlimited ? UNLIMITED_LIMIT : Number(form.maxUsers),
        maxCustomers: form.maxCustomersUnlimited ? UNLIMITED_LIMIT : Number(form.maxCustomers),
        maxMessages: form.maxMessagesUnlimited ? UNLIMITED_LIMIT : Number(form.maxMessages),
        features: form.features,
        isActive: form.isActive,
        syncExistingTenants: form.syncExistingTenants,
      });

      if (result.success) {
        const syncedNote =
          form.id && result.syncedTenants
            ? ` وتم تحديث حدود ${result.syncedTenants} متجر مشترك بها.`
            : '';
        onNotify('success', `${form.id ? 'تم تحديث الباقة بنجاح' : 'تم إنشاء الباقة بنجاح'}${syncedNote}`);
        setModalOpen(false);
        await onChanged();
      } else {
        onNotify('error', result.error || 'تعذر حفظ الباقة');
      }
    });
  };

  const handleToggleActive = (plan: AdminPlanItem) => {
    startTransition(async () => {
      const res = await togglePlanActive(plan.id, !plan.isActive);
      if (res.success) {
        onNotify('success', !plan.isActive ? `تم تفعيل باقة «${plan.name}»` : `تم إيقاف باقة «${plan.name}»`);
        await onChanged();
      } else {
        onNotify('error', res.error || 'تعذر تغيير حالة الباقة');
      }
    });
  };

  const handleEnsureUnlimited = () => {
    startTransition(async () => {
      const res = await ensureUnlimitedPlan();
      if (res.success) {
        onNotify('success', 'تم تفعيل باقة «بلا حدود (Unlimited)» وهي جاهزة الآن للتجار.');
        await onChanged();
      } else {
        onNotify('error', res.error || 'تعذر إنشاء باقة بلا حدود');
      }
    });
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    startTransition(async () => {
      const res = await deletePlan(deleteTarget.id);
      if (res.success) {
        onNotify('success', `تم حذف باقة «${deleteTarget.name}» بنجاح.`);
        setDeleteTarget(null);
        await onChanged();
      } else {
        onNotify('error', res.error || 'تعذر حذف الباقة');
        setDeleteTarget(null);
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-base font-black text-white">
            <Layers className="h-5 w-5 text-[var(--gl-success-fg)]" />
            باقات المنصة والتسعير
          </h2>
          <p className="mt-1 text-xs font-semibold text-zinc-400">
            يمكنك تعديل أي باقة، تفعيل حدود «بلا حدود ∞»، ومزامنة التعديلات تلقائياً مع التجار الحاليين.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!hasUnlimitedPlan ? (
            <button
              type="button"
              onClick={handleEnsureUnlimited}
              disabled={isPending}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-subtle)] px-3.5 text-xs font-extrabold text-[var(--gl-ink)] transition-colors hover:bg-[var(--gl-accent-soft)] disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              إضافة باقة «بلا حدود» فوراً
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => openCreate(false)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--gl-accent)] px-4 text-xs font-extrabold text-[var(--gl-accent-ink)] transition-colors hover:opacity-90"
          >
            <Plus className="h-4 w-4" />
            باقة جديدة
          </button>
        </div>
      </div>

      {/* Plans Grid */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {plans.map((plan) => {
          const allUnlimited =
            isUnlimited(plan.maxCustomers) && isUnlimited(plan.maxUsers) && isUnlimited(plan.maxMessages);
          return (
            <article
              key={plan.id}
              className={`flex flex-col rounded-xl border p-5 transition-colors ${
                allUnlimited
                  ? 'border-[var(--gl-ink)]/40 bg-[var(--gl-subtle)]'
                  : plan.isActive
                    ? 'border-[var(--gl-border)] bg-[var(--gl-surface)]'
                    : 'border-[var(--gl-border)] bg-[var(--gl-bg)] opacity-75'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-black text-white">{plan.name}</h3>
                    {allUnlimited ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[var(--gl-accent)] px-2 py-0.5 text-[10px] font-extrabold text-[var(--gl-accent-ink)]">
                        <InfinityIcon className="h-3 w-3" />
                        بلا حدود
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 font-mono text-[11px] font-bold text-zinc-400">{plan.code}</p>
                </div>
                <span
                  className={`shrink-0 rounded-md px-2.5 py-1 text-[10px] font-black ${
                    plan.isActive
                      ? 'bg-[var(--gl-success-bg)] text-[var(--gl-success-fg)] border border-emerald-400/25'
                      : 'bg-zinc-800 text-zinc-400 border border-[var(--gl-border)]'
                  }`}
                >
                  {plan.isActive ? 'نشطة' : 'موقوفة'}
                </span>
              </div>

              <div className="mt-5 flex items-baseline gap-2 border-b border-[var(--gl-border)] pb-4">
                <span className="text-3xl font-black tabular-nums text-white">
                  {Number(plan.priceMonthly).toFixed(0)}
                </span>
                <span className="text-xs font-bold text-zinc-400">EGP / شهرياً</span>
                {plan.priceYearly ? (
                  <span className="mr-auto rounded-md bg-[var(--gl-subtle)] px-2 py-1 text-[11px] font-bold tabular-nums text-[var(--gl-ink)]">
                    سنوياً: {Number(plan.priceYearly).toFixed(0)} EGP
                  </span>
                ) : null}
              </div>

              {/* Limits Grid */}
              <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] p-2.5">
                  <dt className="text-[10px] font-bold text-zinc-400">العملاء</dt>
                  <dd className={`mt-1 text-xs font-black tabular-nums ${isUnlimited(plan.maxCustomers) ? 'text-[var(--gl-success-fg)]' : 'text-white'}`}>
                    {formatLimitNumber(plan.maxCustomers)}
                  </dd>
                </div>
                <div className="rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] p-2.5">
                  <dt className="text-[10px] font-bold text-zinc-400">المستخدمون</dt>
                  <dd className={`mt-1 text-xs font-black tabular-nums ${isUnlimited(plan.maxUsers) ? 'text-[var(--gl-success-fg)]' : 'text-white'}`}>
                    {formatLimitNumber(plan.maxUsers)}
                  </dd>
                </div>
                <div className="rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] p-2.5">
                  <dt className="text-[10px] font-bold text-zinc-400">الرسائل</dt>
                  <dd className={`mt-1 text-xs font-black tabular-nums ${isUnlimited(plan.maxMessages) ? 'text-[var(--gl-success-fg)]' : 'text-white'}`}>
                    {formatLimitNumber(plan.maxMessages)}
                  </dd>
                </div>
              </dl>

              {/* Features */}
              <div className="mt-4 flex flex-wrap gap-1.5">
                {plan.features.slice(0, 6).map((feature) => (
                  <span
                    key={feature}
                    className="rounded-md border border-[var(--gl-border)] bg-[var(--gl-subtle)] px-2 py-1 text-[10px] font-bold text-zinc-300"
                  >
                    {formatFeatureLabel(feature)}
                  </span>
                ))}
                {plan.features.length > 6 ? (
                  <span className="rounded-md px-2 py-1 text-[10px] font-bold text-zinc-400">
                    +{plan.features.length - 6} أخرى
                  </span>
                ) : null}
              </div>

              {/* Footer stats + actions */}
              <div className="mt-auto pt-5">
                <div className="mb-3 flex items-center justify-between text-xs font-bold text-zinc-400">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-[var(--gl-success-fg)]" />
                    المتاجر المشتركة:
                  </span>
                  <span className="tabular-nums text-white">{plan.merchantCount ?? 0}</span>
                </div>

                <div className="flex items-center gap-2 border-t border-[var(--gl-border)] pt-3">
                  <button
                    type="button"
                    onClick={() => openEdit(plan)}
                    className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--gl-subtle)] px-3 text-xs font-extrabold text-[var(--gl-ink)] transition-colors hover:bg-[var(--gl-accent-soft)]"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    تعديل الباقة
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleActive(plan)}
                    disabled={isPending}
                    title={plan.isActive ? 'إيقاف الباقة' : 'تفعيل الباقة'}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[var(--gl-border)] text-zinc-300 transition-colors hover:border-amber-400/40 hover:text-amber-200 disabled:opacity-50"
                  >
                    <Power className="h-3.5 w-3.5" />
                  </button>
                  {(plan.merchantCount ?? 0) === 0 && (plan.subscriptionCount ?? 0) === 0 ? (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(plan)}
                      disabled={isPending}
                      title="حذف الباقة"
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[var(--gl-border)] text-zinc-400 transition-colors hover:border-rose-400/40 hover:text-rose-200 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Create / Edit Plan Modal */}
      {modalOpen ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            className="max-h-[calc(100dvh-2rem)] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5 shadow-2xl sm:p-6"
          >
            <div className="mb-5 flex items-start justify-between gap-4 border-b border-[var(--gl-border)] pb-4">
              <div>
                <h3 className="text-base font-black text-white">
                  {form.id ? `تعديل باقة: ${form.name}` : 'إنشاء باقة جديدة'}
                </h3>
                <p className="mt-1 text-xs font-semibold text-zinc-400">
                  يمكنك تحديد أرقام مخصصة أو تفعيل خيار «بلا حدود ∞» لأي حد.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="grid h-9 w-9 place-items-center rounded-lg border border-[var(--gl-border)] text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-zinc-300">اسم الباقة</span>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="مثال: بلا حدود / الاحترافية"
                    className="w-full rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3.5 py-2.5 text-sm font-bold text-white outline-none focus:border-[var(--gl-ink)]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-zinc-300">رمز الباقة (Code)</span>
                  <input
                    required
                    dir="ltr"
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toLowerCase() })}
                    placeholder="unlimited"
                    className="w-full rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3.5 py-2.5 font-mono text-sm font-bold text-white outline-none focus:border-[var(--gl-ink)]"
                  />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-zinc-300">السعر الشهري (EGP)</span>
                  <input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.priceMonthly}
                    onChange={(e) => setForm({ ...form, priceMonthly: e.target.value })}
                    className="w-full rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3.5 py-2.5 text-sm font-bold tabular-nums text-white outline-none focus:border-[var(--gl-ink)]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-zinc-300">السعر السنوي (اختياري)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.priceYearly}
                    onChange={(e) => setForm({ ...form, priceYearly: e.target.value })}
                    placeholder="اتركه فارغاً للحساب التلقائي"
                    className="w-full rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3.5 py-2.5 text-sm font-bold tabular-nums text-white outline-none focus:border-[var(--gl-ink)]"
                  />
                </label>
              </div>

              {/* Limits with Unlimited toggles */}
              <div className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-black text-white">حدود الاستخدام</p>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((curr) => ({
                        ...curr,
                        maxUsersUnlimited: true,
                        maxCustomersUnlimited: true,
                        maxMessagesUnlimited: true,
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--gl-border)] bg-[var(--gl-subtle)] px-2.5 py-1 text-[11px] font-extrabold text-[var(--gl-ink)] hover:bg-[var(--gl-accent-soft)]"
                  >
                    <InfinityIcon className="h-3.5 w-3.5" />
                    تعيين الكل بلا حدود
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  {/* Max Customers */}
                  <div className="rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-bold text-zinc-300">حد العملاء</span>
                      <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-black text-[var(--gl-success-fg)]">
                        <input
                          type="checkbox"
                          checked={form.maxCustomersUnlimited}
                          onChange={(e) => setForm({ ...form, maxCustomersUnlimited: e.target.checked })}
                          className="h-3.5 w-3.5 accent-[var(--gl-accent)]"
                        />
                        بلا حدود
                      </label>
                    </div>
                    <input
                      type="number"
                      min="1"
                      disabled={form.maxCustomersUnlimited}
                      value={form.maxCustomersUnlimited ? '' : form.maxCustomers}
                      placeholder={form.maxCustomersUnlimited ? '∞ بلا حدود' : '500'}
                      onChange={(e) => setForm({ ...form, maxCustomers: e.target.value })}
                      className="w-full rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 py-2 text-sm font-bold tabular-nums text-white outline-none focus:border-[var(--gl-ink)] disabled:opacity-50"
                    />
                  </div>

                  {/* Max Users */}
                  <div className="rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-bold text-zinc-300">حد الفريق</span>
                      <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-black text-[var(--gl-success-fg)]">
                        <input
                          type="checkbox"
                          checked={form.maxUsersUnlimited}
                          onChange={(e) => setForm({ ...form, maxUsersUnlimited: e.target.checked })}
                          className="h-3.5 w-3.5 accent-[var(--gl-accent)]"
                        />
                        بلا حدود
                      </label>
                    </div>
                    <input
                      type="number"
                      min="1"
                      disabled={form.maxUsersUnlimited}
                      value={form.maxUsersUnlimited ? '' : form.maxUsers}
                      placeholder={form.maxUsersUnlimited ? '∞ بلا حدود' : '3'}
                      onChange={(e) => setForm({ ...form, maxUsers: e.target.value })}
                      className="w-full rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 py-2 text-sm font-bold tabular-nums text-white outline-none focus:border-[var(--gl-ink)] disabled:opacity-50"
                    />
                  </div>

                  {/* Max Messages */}
                  <div className="rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-bold text-zinc-300">حد الرسائل</span>
                      <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-black text-[var(--gl-success-fg)]">
                        <input
                          type="checkbox"
                          checked={form.maxMessagesUnlimited}
                          onChange={(e) => setForm({ ...form, maxMessagesUnlimited: e.target.checked })}
                          className="h-3.5 w-3.5 accent-[var(--gl-accent)]"
                        />
                        بلا حدود
                      </label>
                    </div>
                    <input
                      type="number"
                      min="0"
                      disabled={form.maxMessagesUnlimited}
                      value={form.maxMessagesUnlimited ? '' : form.maxMessages}
                      placeholder={form.maxMessagesUnlimited ? '∞ بلا حدود' : '5000'}
                      onChange={(e) => setForm({ ...form, maxMessages: e.target.value })}
                      className="w-full rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 py-2 text-sm font-bold tabular-nums text-white outline-none focus:border-[var(--gl-ink)] disabled:opacity-50"
                    />
                  </div>
                </div>
              </div>

              {/* Feature Chips */}
              <div>
                <span className="mb-2 block text-xs font-bold text-zinc-300">مزايا الباقة</span>
                <div className="flex flex-wrap gap-2">
                  {PLAN_FEATURE_OPTIONS.map((option) => {
                    const selected = form.features.includes(option.code);
                    return (
                      <button
                        key={option.code}
                        type="button"
                        onClick={() => toggleFeature(option.code)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                          selected
                            ? 'border-[var(--gl-ink)] bg-[var(--gl-accent-soft)] text-[var(--gl-ink)]'
                            : 'border-[var(--gl-border)] bg-[var(--gl-bg)] text-zinc-400 hover:text-white'
                        }`}
                      >
                        {selected ? <Check className="h-3.5 w-3.5" /> : null}
                        {option.label}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 flex gap-2">
                  <input
                    value={form.customFeature}
                    onChange={(e) => setForm({ ...form, customFeature: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addCustomFeature();
                      }
                    }}
                    placeholder="إضافة ميزة مخصصة..."
                    className="flex-1 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 py-2 text-xs text-white outline-none focus:border-[var(--gl-ink)]"
                  />
                  <button
                    type="button"
                    onClick={addCustomFeature}
                    className="rounded-lg border border-[var(--gl-border)] px-3 text-xs font-bold text-zinc-200 hover:bg-[var(--gl-subtle)]"
                  >
                    إضافة
                  </button>
                </div>
              </div>

              {/* Toggles */}
              <div className="space-y-2.5 rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] p-3.5 text-xs font-bold text-zinc-200">
                <label className="flex cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    className="h-4 w-4 accent-[var(--gl-accent)]"
                  />
                  الباقة نشطة ومتاحة للتجار
                </label>
                {form.id ? (
                  <label className="flex cursor-pointer items-center gap-2.5 text-[var(--gl-ink)]">
                    <input
                      type="checkbox"
                      checked={form.syncExistingTenants}
                      onChange={(e) => setForm({ ...form, syncExistingTenants: e.target.checked })}
                      className="h-4 w-4 accent-[var(--gl-accent)]"
                    />
                    تطبيق الحدود الجديدة تلقائياً على جميع المتاجر المشتركة حالياً في هذه الباقة
                  </label>
                ) : null}
              </div>

              <div className="flex flex-col-reverse gap-2.5 border-t border-[var(--gl-border)] pt-4 sm:flex-row">
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--gl-accent)] px-5 text-sm font-extrabold text-[var(--gl-accent-ink)] hover:opacity-90 disabled:opacity-60"
                >
                  {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  {form.id ? 'حفظ تعديلات الباقة' : 'إنشاء الباقة'}
                </button>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-11 rounded-xl border border-[var(--gl-border)] px-5 text-sm font-bold text-zinc-300 hover:bg-[var(--gl-subtle)]"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Delete Confirmation Modal */}
      {deleteTarget ? (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5 shadow-2xl">
            <h3 className="text-base font-black text-white">حذف باقة «{deleteTarget.name}»؟</h3>
            <p className="mt-2 text-xs leading-6 text-zinc-400">
              سيتم حذف الباقة نهائياً لأنها غير مرتبطة بأي تاجر حالياً.
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={confirmDelete}
                disabled={isPending}
                className="flex-1 rounded-xl bg-rose-500 py-2.5 text-xs font-black text-white hover:bg-rose-400 disabled:opacity-50"
              >
                تأكيد الحذف
              </button>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="flex-1 rounded-xl border border-[var(--gl-border)] py-2.5 text-xs font-bold text-zinc-300 hover:bg-[var(--gl-subtle)]"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
