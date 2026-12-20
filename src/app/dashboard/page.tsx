/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/set-state-in-effect, react-hooks/exhaustive-deps, @next/next/no-img-element */
'use client';

import { FormEvent, Suspense, useEffect, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ClipboardCheck,
  FileImage,
  ImageOff,
  LoaderCircle,
  MessageCircle,
  Plus,
  RotateCcw,
  Settings2,
  X,
} from 'lucide-react';
import {
  addCustomer,
  addSubscription,
  getCustomers,
  getServices,
} from '@/app/actions/merchant';
import { approvePayment, rejectPayment } from '@/app/actions/payments';
import { getDashboardHomeBundle } from '@/app/actions/dashboard-bundles';
import { invalidateClientCache, readClientCache, writeClientCache } from '@/lib/client-cache';
import { useDashboardUser } from './dashboard-shell';
import AnalyticsDashboard from './analytics-dashboard';
import TodayControlCenter from './today-control-center';
import { CustomerCombobox } from '@/components/ui/customer-combobox';
import { SearchableSelect } from '@/components/ui/searchable-select';

type Screen = 'today' | 'customers' | 'requests';
type Modal = 'customer' | 'subscription' | null;
type DiscountType = 'none' | 'percentage' | 'fixed';

const todayDate = () => new Date().toISOString().slice(0, 10);
const initialSubscriptionForm = () => ({
  customerId: '',
  serviceId: '',
  servicePlanId: '',
  startDate: todayDate(),
  discountType: 'none' as DiscountType,
  discountValue: '',
});

const prefetchedReceiptIds = new Set<string>();

function DashboardWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const dashboardUser = useDashboardUser();
  const cacheKey = `${dashboardUser?.tenantId || 'tenant'}:home`;
  const [screen, setScreen] = useState<Screen>('today');
  const [modal, setModal] = useState<Modal>(null);
  const [receiptPayment, setReceiptPayment] = useState<any | null>(null);
  const [receiptStatus, setReceiptStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [receiptAttempt, setReceiptAttempt] = useState(0);
  const [rejectModalPayment, setRejectModalPayment] = useState<any | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [whatsappCustomer, setWhatsappCustomer] = useState<any | null>(null);
  const [whatsappMessage, setWhatsappMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [isPending, startTransition] = useTransition();
  const [currency, setCurrency] = useState(dashboardUser?.currency || 'EGP');
  const [analyticsData, setAnalyticsData] = useState<any>(null);
  const [attentionItems, setAttentionItems] = useState<any[] | undefined>(undefined);
  const [notificationItems, setNotificationItems] = useState<any[] | undefined>(undefined);
  const [customers, setCustomers] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [customersLoaded, setCustomersLoaded] = useState(false);
  const [recentSubscriptions, setRecentSubscriptions] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [openTasks, setOpenTasks] = useState<any[]>([]);
  const [customerForm, setCustomerForm] = useState({ name: '', phone: '', company: '', notes: '' });
  const [subscriptionForm, setSubscriptionForm] = useState(initialSubscriptionForm);

  const receiptUrl = (paymentId: string, attempt = 0) =>
    `/api/payment-receipts/${paymentId}${attempt ? `?retry=${attempt}` : ''}`;

  const prefetchReceipt = (payment: any) => {
    if (!payment?.id || prefetchedReceiptIds.has(payment.id)) return;
    prefetchedReceiptIds.add(payment.id);
    const image = new window.Image();
    image.src = receiptUrl(payment.id);
    image.decode().catch(() => prefetchedReceiptIds.delete(payment.id));
  };

  const openReceipt = (payment: any) => {
    setReceiptStatus('loading');
    setReceiptAttempt(0);
    setReceiptPayment(payment);
  };

  const retryReceipt = () => {
    setReceiptStatus('loading');
    setReceiptAttempt((current) => current + 1);
  };

  useEffect(() => {
    const requested = searchParams.get('screen');
    if (requested && ['today', 'customers', 'requests'].includes(requested)) {
      setScreen(requested as Screen);
    } else {
      setScreen('today');
    }
  }, [searchParams]);

  const applyBundle = (bundle: any) => {
    if (bundle.currency) setCurrency(bundle.currency);
    setAnalyticsData(bundle.analytics ?? null);
    setAttentionItems(bundle.attention ?? []);
    setNotificationItems(bundle.notifications ?? []);
    setPayments(bundle.payments ?? []);
    setRecentSubscriptions(bundle.recentSubscriptions ?? []);
    setOpenTasks(bundle.openTasks ?? []);
  };

  const fetchHomeBundle = async (silent = false) => {
    if (!silent) setLoading(true);
    const bundle = await getDashboardHomeBundle('thisMonth');
    if (bundle.success) {
      applyBundle(bundle);
      writeClientCache(cacheKey, bundle);
      setNotice('');
    } else if (bundle.error) {
      setNotice(bundle.error);
    }
    setLoading(false);
  };

  const refresh = async () => {
    invalidateClientCache(cacheKey);
    await fetchHomeBundle(false);
  };

  const ensurePickerData = async () => {
    if (customersLoaded && services.length) return { customersList: customers, servicesList: services };
    const [custRes, srvRes] = await Promise.all([getCustomers({ pageSize: 100 }), getServices()]);
    const nextCustomers = custRes.success ? custRes.customers : customers;
    const nextServices = srvRes.success ? srvRes.services : services;
    if (custRes.success) {
      setCustomers(nextCustomers);
      setCustomersLoaded(true);
    }
    if (srvRes.success) setServices(nextServices);
    return { customersList: nextCustomers, servicesList: nextServices };
  };

  useEffect(() => {
    const cached = readClientCache<any>(cacheKey);
    if (cached) {
      applyBundle(cached.data);
      setLoading(false);
      if (cached.isFresh) return;
    }
    void fetchHomeBundle(Boolean(cached));
  }, [cacheKey]);

  useEffect(() => {
    if (screen === 'customers' && !customersLoaded) {
      void ensurePickerData();
    }
  }, [screen, customersLoaded]);

  const visibleCustomers = useMemo(
    () =>
      customers.filter((item) => {
        const keyword = search.trim().toLowerCase();
        return (
          !keyword ||
          item.name.toLowerCase().includes(keyword) ||
          item.phone.includes(keyword) ||
          item.company?.toLowerCase().includes(keyword)
        );
      }),
    [customers, search],
  );

  const selectedService = useMemo(
    () => services.find((item) => item.id === subscriptionForm.serviceId),
    [services, subscriptionForm.serviceId],
  );
  const selectedPlan = useMemo(
    () => selectedService?.plans?.find((item: any) => item.id === subscriptionForm.servicePlanId),
    [selectedService, subscriptionForm.servicePlanId],
  );
  const basePrice = Number(selectedPlan?.price || selectedService?.defaultSellingPrice || 0);
  const discountValue = Math.max(0, Number(subscriptionForm.discountValue || 0));
  const discountAmount =
    subscriptionForm.discountType === 'percentage'
      ? Math.min(basePrice, (basePrice * Math.min(100, discountValue)) / 100)
      : subscriptionForm.discountType === 'fixed'
        ? Math.min(basePrice, discountValue)
        : 0;
  const finalPrice = Math.max(0, basePrice - discountAmount);
  const selectedPlanUnavailable = Boolean(selectedPlan?.trackInventory && selectedPlan.stockQuantity <= 0);

  const [returnToSubscription, setReturnToSubscription] = useState(false);

  const submitCustomer = (event: FormEvent) => {
    event.preventDefault();
    startTransition(async () => {
      const result = await addCustomer({ ...customerForm, stage: 'customer' });
      if (result.success) {
        const created = result.customer as any;
        setNotice('تمت إضافة العميل بنجاح.');
        setCustomerForm({ name: '', phone: '', company: '', notes: '' });
        if (created?.id) {
          setCustomers((prev) => [created, ...prev.filter((c) => c.id !== created.id)]);
        } else {
          setCustomersLoaded(false);
        }
        if (returnToSubscription && created?.id) {
          setReturnToSubscription(false);
          setSubscriptionForm((prev) => ({ ...prev, customerId: created.id }));
          setModal('subscription');
        } else {
          setReturnToSubscription(false);
          setModal(null);
        }
        await refresh();
      } else {
        setNotice(result.error || 'تعذر إضافة العميل.');
      }
    });
  };

  const submitSubscription = (event: FormEvent) => {
    event.preventDefault();
    if (!subscriptionForm.customerId) {
      setNotice('اختر العميل أولاً قبل حفظ الاشتراك.');
      return;
    }
    if (!subscriptionForm.serviceId) {
      setNotice('اختر الخدمة أولاً قبل حفظ الاشتراك.');
      return;
    }
    startTransition(async () => {
      const result = await addSubscription({
        customerId: subscriptionForm.customerId,
        serviceId: subscriptionForm.serviceId,
        servicePlanId: subscriptionForm.servicePlanId || undefined,
        startDate: subscriptionForm.startDate,
        discountType: subscriptionForm.discountType,
        discountValue,
      });
      if (result.success) {
        setNotice('تمت إضافة الاشتراك بالسعر والمدة المحفوظين.');
        setModal(null);
        await refresh();
      } else {
        setNotice(result.error || 'تعذر إضافة الاشتراك.');
      }
    });
  };

  const approve = (payment: any) => {
    startTransition(async () => {
      const result = await approvePayment(payment.id, payment.transactionId || undefined);
      setNotice(result.success ? 'تم اعتماد الطلب وشحن الرصيد.' : result.error || 'تعذر اعتماد الطلب.');
      if (result.success) await refresh();
    });
  };

  const submitRejectPayment = (event: FormEvent) => {
    event.preventDefault();
    if (!rejectModalPayment) return;
    startTransition(async () => {
      const result = await rejectPayment(rejectModalPayment.id, rejectReason.trim() || 'لم يتم تأكيد التحويل');
      setNotice(result.success ? 'تم رفض الطلب وإبلاغ العميل.' : result.error || 'تعذر رفض الطلب.');
      setRejectModalPayment(null);
      setRejectReason('');
      if (result.success) await refresh();
    });
  };

  const openWhatsAppModal = (customer: any) => {
    const rawPhone = String(customer.phone || '').replace(/\D/g, '');
    const phone = rawPhone.startsWith('0') ? `20${rawPhone.slice(1)}` : rawPhone;
    if (phone.length < 7) {
      setNotice('رقم العميل غير صالح لواتساب.');
      return;
    }
    const greeting = new Date().getHours() < 12 ? 'صباح الخير' : 'مساء الخير';
    setWhatsappCustomer({ ...customer, normalizedPhone: phone });
    setWhatsappMessage(`${greeting} ${customer.name}، نتمنى أن تكون بخير. كيف يمكننا مساعدتك اليوم؟`);
  };

  const sendWhatsAppMessage = (event: FormEvent) => {
    event.preventDefault();
    if (!whatsappCustomer || !whatsappMessage.trim()) return;
    window.open(
      `https://wa.me/${whatsappCustomer.normalizedPhone}?text=${encodeURIComponent(whatsappMessage.trim())}`,
      '_blank',
      'noopener,noreferrer',
    );
    setWhatsappCustomer(null);
  };

  const startSubscription = (customerId = '') => {
    setModal('subscription');
    void ensurePickerData().then(({ customersList, servicesList }) => {
      const service = servicesList[0];
      const plan =
        service?.plans?.find((item: any) => !item.trackInventory || item.stockQuantity > 0) ||
        service?.plans?.[0];
      setSubscriptionForm({
        customerId: customerId || customersList[0]?.id || '',
        serviceId: service?.id || '',
        servicePlanId: plan?.id || '',
        startDate: todayDate(),
        discountType: 'none',
        discountValue: '',
      });
    });
  };

  const formatMoney = (value: number) =>
    `${Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency || 'EGP'}`;

  const subscriptionStatusBadge = (sub: any) => {
    const now = new Date();
    const end = sub.endDate ? new Date(sub.endDate) : null;
    const daysLeft = end ? Math.ceil((end.getTime() - now.getTime()) / 86400000) : null;

    if (sub.status === 'expired' || (end && daysLeft !== null && daysLeft < 0)) {
      return {
        label: 'منتهي',
        subLabel: daysLeft !== null ? `منذ ${Math.abs(daysLeft)} يوم` : '',
        bg: 'var(--gl-danger-bg)',
        fg: 'var(--gl-danger-fg)',
        dot: 'var(--gl-danger-dot)',
      };
    }
    if (sub.status !== 'active') {
      return {
        label: sub.status === 'paused' ? 'موقوف' : sub.status === 'refunded' ? 'مسترد' : sub.status,
        subLabel: '',
        bg: 'var(--gl-subtle)',
        fg: 'var(--gl-muted)',
        dot: 'var(--gl-muted)',
      };
    }
    if (daysLeft !== null && daysLeft <= 3) {
      return {
        label: daysLeft === 0 ? 'ينتهي اليوم' : `ينتهي خلال ${daysLeft} يوم`,
        subLabel: end ? end.toLocaleDateString('en-GB') : '',
        bg: 'var(--gl-warn-bg)',
        fg: 'var(--gl-warn-fg)',
        dot: 'var(--gl-warn-dot)',
      };
    }
    return {
      label: 'نشط',
      subLabel: daysLeft !== null ? `${daysLeft} يوم متبقي` : '',
      bg: 'var(--gl-success-bg)',
      fg: 'var(--gl-success-fg)',
      dot: 'var(--gl-success-dot)',
    };
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl animate-pulse space-y-5" dir="rtl">
        <div className="h-12 rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)]" />
        <div className="h-32 rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)]" />
        <div className="h-72 rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)]" />
      </div>
    );
  }

  return (
    <section dir="rtl" className="mx-auto max-w-6xl space-y-5">
      {/* Top Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => startSubscription()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--gl-accent)] px-3.5 py-2 text-xs font-extrabold text-[var(--gl-accent-ink)] transition-opacity hover:opacity-90"
          >
            <Plus className="h-4 w-4" />
            اشتراك جديد
          </button>
          <button
            type="button"
            onClick={() => setModal('customer')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] px-3.5 py-2 text-xs font-bold text-[var(--gl-ink)] transition-colors hover:bg-[var(--gl-subtle)]"
          >
            <Plus className="h-4 w-4" />
            عميل جديد
          </button>
        </div>

        <button
          type="button"
          onClick={() => router.push('/dashboard/setup')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] px-3 py-2 text-xs font-bold text-[var(--gl-muted)] transition-colors hover:text-[var(--gl-ink)]"
        >
          <Settings2 className="h-3.5 w-3.5" />
          إعداد المتجر
        </button>
      </div>

      {/* Inline Status Notice */}
      {notice ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] px-4 py-3 text-xs font-bold text-[var(--gl-ink)]"
        >
          <span>
            {notice === 'TENANT_SUBSCRIPTION_INACTIVE'
              ? 'اشتراك متجرك منتهي أو غير نشط. يمكنك التجديد الآن من رصيد المحفظة.'
              : notice}
          </span>
          <div className="flex items-center gap-2.5">
            {notice === 'TENANT_SUBSCRIPTION_INACTIVE' ? (
              <button
                type="button"
                onClick={() => router.push('/dashboard/billing')}
                className="rounded-lg bg-[var(--gl-accent)] px-3 py-1.5 text-xs font-extrabold text-[var(--gl-accent-ink)]"
              >
                فتح التجديد
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setNotice('')}
              aria-label="إغلاق الرسالة"
              className="text-[var(--gl-muted)] hover:text-[var(--gl-ink)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}

      {/* ==================== TODAY SCREEN (Graphite Ledger) ==================== */}
      {screen === 'today' ? (
        <div className="space-y-6">
          <AnalyticsDashboard initialData={analyticsData} />
          <TodayControlCenter
            initialAttention={attentionItems}
            initialNotifications={notificationItems}
          />

          {/* Asymmetric Bottom Operational Split: Subscriptions Table + Open Tasks */}
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(19rem,0.85fr)]">
            {/* Latest Subscriptions Hairline Table */}
            <section className="overflow-hidden rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)]">
              <div className="flex items-center justify-between gap-3 border-b border-[var(--gl-border)] px-5 py-4">
                <div>
                  <h2 className="text-sm font-extrabold text-[var(--gl-ink)]">أحدث الاشتراكات وحالة التجديد</h2>
                  <p className="mt-0.5 text-xs text-[var(--gl-muted)]">
                    آخر الاشتراكات المسجّلة مع حالة المدة وإجراءات التواصل السريع
                  </p>
                </div>
                <Link
                  href="/dashboard/orders"
                  className="inline-flex items-center gap-1 text-xs font-bold text-[var(--gl-muted)] hover:text-[var(--gl-ink)]"
                >
                  عرض الكل
                  <ArrowLeft className="h-3.5 w-3.5" />
                </Link>
              </div>

              {recentSubscriptions.length ? (
                <div className="overflow-x-auto">
                  <table className="min-w-[560px] w-full text-right text-xs">
                    <thead>
                      <tr className="border-b border-[var(--gl-border)] text-[var(--gl-muted)]">
                        <th className="px-5 py-2.5 font-bold">العميل</th>
                        <th className="px-3 py-2.5 font-bold">الخدمة</th>
                        <th className="px-3 py-2.5 font-bold">القيمة</th>
                        <th className="px-3 py-2.5 font-bold">الحالة</th>
                        <th className="px-5 py-2.5 font-bold">إجراء</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--gl-border)]">
                      {recentSubscriptions.map((sub: any) => {
                        const badge = subscriptionStatusBadge(sub);
                        return (
                          <tr
                            key={sub.id}
                            className="group transition-colors hover:bg-[var(--gl-subtle)]/60"
                          >
                            <td className="px-5 py-3">
                              <p className="font-extrabold text-[var(--gl-ink)]">
                                {sub.customer?.name || 'عميل'}
                              </p>
                              {sub.customer?.phone ? (
                                <p className="gl-num mt-0.5 text-[11px] text-[var(--gl-muted)]" dir="ltr">
                                  {sub.customer.phone}
                                </p>
                              ) : null}
                            </td>
                            <td className="px-3 py-3">
                              <p className="font-bold text-[var(--gl-ink)]">{sub.service?.name || 'خدمة'}</p>
                              <p className="mt-0.5 text-[11px] text-[var(--gl-muted)]">{badge.subLabel || '—'}</p>
                            </td>
                            <td className="gl-num px-3 py-3 font-extrabold text-[var(--gl-ink)]">
                              {formatMoney(sub.sellingPrice)}
                            </td>
                            <td className="px-3 py-3">
                              <span
                                className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 font-bold"
                                style={{ backgroundColor: badge.bg, color: badge.fg }}
                              >
                                <span
                                  className="h-1.5 w-1.5 rounded-full"
                                  style={{ backgroundColor: badge.dot }}
                                />
                                {badge.label}
                              </span>
                            </td>
                            <td className="px-5 py-3">
                              <div className="flex items-center gap-1.5">
                                {sub.customer ? (
                                  <button
                                    type="button"
                                    onClick={() => openWhatsAppModal(sub.customer)}
                                    className="rounded-md border border-[var(--gl-border)] bg-[var(--gl-bg)] px-2 py-1 text-[11px] font-bold text-[var(--gl-ink)] hover:bg-[var(--gl-subtle)]"
                                  >
                                    واتساب
                                  </button>
                                ) : null}
                                <Link
                                  href="/dashboard/orders"
                                  className="rounded-md border border-[var(--gl-border)] px-2 py-1 text-[11px] font-bold text-[var(--gl-muted)] hover:text-[var(--gl-ink)]"
                                >
                                  تفاصيل
                                </Link>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-8 text-center">
                  <p className="text-xs font-bold text-[var(--gl-muted)]">لا توجد اشتراكات مسجّلة حتى الآن.</p>
                  <button
                    type="button"
                    onClick={() => startSubscription()}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[var(--gl-accent)] px-3.5 py-2 text-xs font-extrabold text-[var(--gl-accent-ink)]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    إضافة أول اشتراك
                  </button>
                </div>
              )}
            </section>

            {/* Open Tasks Hairline Panel */}
            <section className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5">
              <div className="flex items-center justify-between border-b border-[var(--gl-border)] pb-3.5">
                <div>
                  <h2 className="text-sm font-extrabold text-[var(--gl-ink)]">المهام المفتوحة</h2>
                  <p className="mt-0.5 text-xs text-[var(--gl-muted)]">{openTasks.length} مهمة قيد المتابعة</p>
                </div>
                <Link
                  href="/dashboard/operations?tab=crm"
                  className="text-xs font-bold text-[var(--gl-muted)] hover:text-[var(--gl-ink)]"
                >
                  إدارة المهام
                </Link>
              </div>
              {openTasks.length ? (
                <div className="mt-2 divide-y divide-[var(--gl-border)]">
                  {openTasks.slice(0, 6).map((task: any) => (
                    <div key={task.id} className="py-3 first:pt-2 last:pb-0">
                      <p className="text-xs font-extrabold text-[var(--gl-ink)]">{task.title}</p>
                      <p className="mt-1 text-[11px] text-[var(--gl-muted)]">
                        {task.customer?.name || 'مهمة عامة'}
                        {task.dueAt ? ` · ${new Date(task.dueAt).toLocaleDateString('ar-EG')}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-10 text-center text-xs text-[var(--gl-muted)]">
                  لا توجد مهام مفتوحة حالياً.
                </div>
              )}
            </section>
          </div>
        </div>
      ) : null}

      {/* ==================== CUSTOMERS QUICK SCREEN ==================== */}
      {screen === 'customers' ? (
        <section className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-base font-extrabold text-[var(--gl-ink)]">العملاء</h2>
              <p className="mt-0.5 text-xs text-[var(--gl-muted)]">إضافة، متابعة، رسالة، أو اشتراك من مكان واحد.</p>
            </div>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="w-full rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] px-3.5 py-2 text-xs text-[var(--gl-ink)] outline-none sm:w-72"
              placeholder="ابحث بالاسم أو رقم الهاتف..."
            />
          </div>

          {visibleCustomers.length ? (
            <div className="overflow-hidden rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] divide-y divide-[var(--gl-border)]">
              {visibleCustomers.map((customer) => (
                <article
                  key={customer.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-[var(--gl-subtle)]/50"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-extrabold text-[var(--gl-ink)]">{customer.name}</h3>
                      <span className="gl-num rounded-md bg-[var(--gl-subtle)] px-2 py-0.5 text-[11px] font-bold text-[var(--gl-muted)]">
                        {customer._count?.subscriptions || 0} اشتراك
                      </span>
                    </div>
                    <p className="gl-num mt-0.5 text-xs text-[var(--gl-muted)]" dir="ltr">
                      {customer.phone}
                      {customer.company ? ` · ${customer.company}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openWhatsAppModal(customer)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 py-1.5 text-xs font-bold text-[var(--gl-ink)] hover:bg-[var(--gl-subtle)]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      رسالة
                    </button>
                    <button
                      type="button"
                      onClick={() => startSubscription(customer.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--gl-accent)] px-3 py-1.5 text-xs font-extrabold text-[var(--gl-accent-ink)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      اشتراك
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <Empty text="لا يوجد عملاء مطابقون. أضف أول عميل لتبدأ." action="إضافة عميل" onAction={() => setModal('customer')} />
          )}
        </section>
      ) : null}

      {/* ==================== TOPUP REQUESTS SCREEN ==================== */}
      {screen === 'requests' ? (
        <section className="space-y-4">
          <div>
            <h2 className="text-base font-extrabold text-[var(--gl-ink)]">طلبات شحن العملاء</h2>
            <p className="mt-0.5 text-xs text-[var(--gl-muted)]">
              راجع بيانات التحويل وصورة الإيصال ثم اعتمد الطلب يدوياً.
            </p>
          </div>
          {payments.length ? (
            <div className="overflow-hidden rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] divide-y divide-[var(--gl-border)]">
              {payments.map((payment) => {
                const expectedAmount = payment.amount + payment.fraction;
                const methodLabel =
                  payment.paymentMethod?.label ||
                  (payment.method === 'instapay'
                    ? 'InstaPay'
                    : payment.method === 'wallet'
                      ? 'محفظة إلكترونية'
                      : payment.method);
                return (
                  <article
                    key={payment.id}
                    className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-extrabold text-[var(--gl-ink)]">{payment.customer.name}</h3>
                        <span
                          className="rounded-md px-2 py-0.5 text-[11px] font-bold"
                          style={{ backgroundColor: 'var(--gl-warn-bg)', color: 'var(--gl-warn-fg)' }}
                        >
                          بانتظار المراجعة
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-[var(--gl-muted)]">
                        {methodLabel} · المطلوب:{' '}
                        <span className="gl-num font-extrabold text-[var(--gl-ink)]">
                          {formatMoney(expectedAmount)}
                        </span>
                      </p>
                      {payment.reportedAmount ? (
                        <p className="mt-1 text-xs font-bold text-[var(--gl-muted)]">
                          المبلغ الذي سجله العميل: <span className="gl-num">{formatMoney(payment.reportedAmount)}</span>
                        </p>
                      ) : null}
                      <p className="mt-1 text-xs text-[var(--gl-muted)]">
                        التحويل من: {payment.senderIdentifier || 'غير مسجل'} · رقم العملية:{' '}
                        {payment.transactionId || 'غير مسجل'}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {payment.screenshotUrl ? (
                        <button
                          type="button"
                          onPointerEnter={() => prefetchReceipt(payment)}
                          onFocus={() => prefetchReceipt(payment)}
                          onClick={() => openReceipt(payment)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 py-2 text-xs font-bold text-[var(--gl-ink)] hover:bg-[var(--gl-subtle)]"
                        >
                          <FileImage className="h-3.5 w-3.5" />
                          عرض الإيصال
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => approve(payment)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--gl-accent)] px-3.5 py-2 text-xs font-extrabold text-[var(--gl-accent-ink)] disabled:opacity-50"
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        اعتماد وشحن الرصيد
                      </button>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => {
                          setRejectModalPayment(payment);
                          setRejectReason('');
                        }}
                        className="rounded-lg border border-[var(--gl-border)] px-3.5 py-2 text-xs font-bold text-[var(--gl-danger-fg)] hover:bg-[var(--gl-danger-bg)] disabled:opacity-50"
                      >
                        رفض
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <Empty text="لا توجد طلبات شحن معلقة الآن." />
          )}
        </section>
      ) : null}

      {/* ==================== ADD CUSTOMER / SUBSCRIPTION MODAL ==================== */}
      {modal ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/70 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={modal === 'customer' ? submitCustomer : submitSubscription}
            className="w-full max-w-md rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--gl-border)] pb-3.5">
              <h2 className="text-base font-extrabold text-[var(--gl-ink)]">
                {modal === 'customer' ? 'إضافة عميل جديد' : 'إضافة اشتراك جديد'}
              </h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label="إغلاق"
                className="text-[var(--gl-muted)] hover:text-[var(--gl-ink)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modal === 'customer' ? (
              <div className="mt-4 space-y-3.5">
                <Field label="اسم العميل">
                  <input
                    required
                    value={customerForm.name}
                    onChange={(event) => setCustomerForm({ ...customerForm, name: event.target.value })}
                    className={inputClass}
                  />
                </Field>
                <Field label="رقم الهاتف">
                  <input
                    required
                    value={customerForm.phone}
                    onChange={(event) => setCustomerForm({ ...customerForm, phone: event.target.value })}
                    className={inputClass}
                    dir="ltr"
                  />
                </Field>
                <Field label="الشركة (اختياري)">
                  <input
                    value={customerForm.company}
                    onChange={(event) => setCustomerForm({ ...customerForm, company: event.target.value })}
                    className={inputClass}
                  />
                </Field>
                <Field label="ملاحظات (اختياري)">
                  <textarea
                    value={customerForm.notes}
                    onChange={(event) => setCustomerForm({ ...customerForm, notes: event.target.value })}
                    className={`${inputClass} min-h-20`}
                  />
                </Field>
              </div>
            ) : (
              <div className="mt-4 space-y-3.5">
                <div>
                  <span className="mb-1.5 block text-xs font-bold text-[var(--gl-muted)]">العميل</span>
                  <CustomerCombobox
                    customers={customers}
                    value={subscriptionForm.customerId}
                    onChange={(customerId) => setSubscriptionForm({ ...subscriptionForm, customerId })}
                    onCreateNew={() => {
                      setReturnToSubscription(true);
                      setModal('customer');
                    }}
                  />
                </div>
                <div>
                  <span className="mb-1.5 block text-xs font-bold text-[var(--gl-muted)]">الخدمة</span>
                  <SearchableSelect
                    options={services.map((service) => ({
                      value: service.id,
                      label: service.name,
                      badge: service.plans?.length ? `${service.plans.length} باقة` : undefined,
                      searchText: service.name,
                    }))}
                    value={subscriptionForm.serviceId}
                    onChange={(nextServiceId) => {
                      const service = services.find((item) => item.id === nextServiceId);
                      const plan =
                        service?.plans?.find((item: any) => !item.trackInventory || item.stockQuantity > 0) ||
                        service?.plans?.[0];
                      setSubscriptionForm({
                        ...subscriptionForm,
                        serviceId: nextServiceId,
                        servicePlanId: plan?.id || '',
                      });
                    }}
                    placeholder="اختر الخدمة..."
                    searchPlaceholder="ابحث باسم الخدمة..."
                    emptyText="لا توجد خدمة مطابقة."
                    ariaLabel="اختيار الخدمة"
                  />
                </div>
                <div>
                  <span className="mb-1.5 block text-xs font-bold text-[var(--gl-muted)]">الباقة والمدة</span>
                  <SearchableSelect
                    options={
                      selectedService?.plans?.length
                        ? selectedService.plans.map((plan: any) => ({
                            value: plan.id,
                            label: `${plan.name} · ${plan.durationDays} يوم`,
                            sublabel: formatMoney(plan.price),
                            badge: plan.trackInventory
                              ? plan.stockQuantity > 0
                                ? `متاح ${plan.stockQuantity}`
                                : 'نفد المخزون'
                              : undefined,
                            disabled: Boolean(plan.trackInventory && plan.stockQuantity <= 0),
                          }))
                        : [{ value: '', label: 'الخطة الافتراضية للخدمة' }]
                    }
                    value={subscriptionForm.servicePlanId}
                    onChange={(servicePlanId) =>
                      setSubscriptionForm({ ...subscriptionForm, servicePlanId })
                    }
                    placeholder="اختر الباقة..."
                    searchPlaceholder="ابحث باسم الباقة أو المدة..."
                    emptyText="لا توجد باقة مطابقة."
                    ariaLabel="اختيار الباقة والمدة"
                  />
                </div>
                <Field label="تاريخ البداية">
                  <input
                    required
                    type="date"
                    value={subscriptionForm.startDate}
                    onChange={(event) => setSubscriptionForm({ ...subscriptionForm, startDate: event.target.value })}
                    className={inputClass}
                  />
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="الخصم (اختياري)">
                    <select
                      value={subscriptionForm.discountType}
                      onChange={(event) =>
                        setSubscriptionForm({
                          ...subscriptionForm,
                          discountType: event.target.value as DiscountType,
                          discountValue: event.target.value === 'none' ? '' : subscriptionForm.discountValue,
                        })
                      }
                      className={inputClass}
                    >
                      <option value="none">بدون خصم</option>
                      <option value="percentage">نسبة مئوية</option>
                      <option value="fixed">مبلغ ثابت</option>
                    </select>
                  </Field>
                  {subscriptionForm.discountType !== 'none' ? (
                    <Field
                      label={subscriptionForm.discountType === 'percentage' ? 'نسبة الخصم %' : 'قيمة الخصم'}
                    >
                      <input
                        required
                        type="number"
                        min="0"
                        max={subscriptionForm.discountType === 'percentage' ? 100 : basePrice}
                        step="0.01"
                        value={subscriptionForm.discountValue}
                        onChange={(event) =>
                          setSubscriptionForm({ ...subscriptionForm, discountValue: event.target.value })
                        }
                        className={inputClass}
                      />
                    </Field>
                  ) : null}
                </div>
                <div className="rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] p-3.5 text-xs">
                  <div className="flex justify-between text-[var(--gl-muted)]">
                    <span>سعر الباقة</span>
                    <span className="gl-num">{formatMoney(basePrice)}</span>
                  </div>
                  {discountAmount > 0 ? (
                    <div className="mt-1.5 flex justify-between text-[var(--gl-warn-fg)]">
                      <span>الخصم</span>
                      <span className="gl-num">-{formatMoney(discountAmount)}</span>
                    </div>
                  ) : null}
                  <div className="mt-2.5 flex justify-between border-t border-[var(--gl-border)] pt-2.5 font-extrabold text-[var(--gl-ink)]">
                    <span>المطلوب من العميل</span>
                    <span className="gl-num">{formatMoney(finalPrice)}</span>
                  </div>
                  {selectedPlanUnavailable ? (
                    <p className="mt-2 font-bold text-[var(--gl-danger-fg)]">
                      هذه الباقة غير متاحة حالياً بسبب نفاد المخزون.
                    </p>
                  ) : null}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={
                isPending ||
                (modal === 'subscription' && (!services.length || !customers.length || selectedPlanUnavailable))
              }
              className="mt-5 w-full rounded-lg bg-[var(--gl-accent)] px-4 py-2.5 text-xs font-extrabold text-[var(--gl-accent-ink)] disabled:opacity-50"
            >
              {isPending ? 'جارٍ الحفظ...' : 'حفظ'}
            </button>
          </form>
        </div>
      ) : null}

      {/* ==================== REJECT PAYMENT MODAL (No prompt) ==================== */}
      {rejectModalPayment ? (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4">
          <form
            onSubmit={submitRejectPayment}
            className="w-full max-w-md rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5 shadow-2xl"
          >
            <h2 className="text-base font-extrabold text-[var(--gl-ink)]">رفض طلب الشحن</h2>
            <p className="mt-1 text-xs text-[var(--gl-muted)]">العميل: {rejectModalPayment.customer?.name}</p>
            <textarea
              required
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="اكتب سبب الرفض لإبلاغ العميل به..."
              className={`${inputClass} mt-3`}
            />
            <div className="mt-4 flex gap-2">
              <button
                type="submit"
                disabled={isPending}
                className="flex-1 rounded-lg bg-rose-500 py-2 text-xs font-extrabold text-white disabled:opacity-50"
              >
                تأكيد الرفض
              </button>
              <button
                type="button"
                onClick={() => setRejectModalPayment(null)}
                className="flex-1 rounded-lg border border-[var(--gl-border)] py-2 text-xs font-bold text-[var(--gl-ink)]"
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* ==================== WHATSAPP MESSAGE MODAL (No prompt) ==================== */}
      {whatsappCustomer ? (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4">
          <form
            onSubmit={sendWhatsAppMessage}
            className="w-full max-w-md rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--gl-border)] pb-3">
              <h2 className="text-sm font-extrabold text-[var(--gl-ink)]">
                إرسال رسالة واتساب إلى {whatsappCustomer.name}
              </h2>
              <button
                type="button"
                onClick={() => setWhatsappCustomer(null)}
                className="text-[var(--gl-muted)] hover:text-[var(--gl-ink)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <textarea
              required
              rows={4}
              value={whatsappMessage}
              onChange={(e) => setWhatsappMessage(e.target.value)}
              className={`${inputClass} mt-3`}
            />
            <div className="mt-4 flex gap-2">
              <button
                type="submit"
                className="flex-1 rounded-lg bg-[var(--gl-accent)] py-2 text-xs font-extrabold text-[var(--gl-accent-ink)]"
              >
                فتح واتساب
              </button>
              <button
                type="button"
                onClick={() => setWhatsappCustomer(null)}
                className="rounded-lg border border-[var(--gl-border)] px-4 py-2 text-xs font-bold text-[var(--gl-ink)]"
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* ==================== RECEIPT PREVIEW MODAL ==================== */}
      {receiptPayment ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="receipt-title"
          className="fixed inset-0 z-[60] grid place-items-center bg-black/80 p-4"
        >
          <div className="w-full max-w-2xl rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="receipt-title" className="text-base font-extrabold text-[var(--gl-ink)]">
                  إيصال {receiptPayment.customer.name}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--gl-muted)]">راجع الصورة ورقم العملية قبل الاعتماد.</p>
              </div>
              <button
                type="button"
                onClick={() => setReceiptPayment(null)}
                className="grid h-8 w-8 place-items-center rounded-lg text-[var(--gl-muted)] hover:bg-[var(--gl-subtle)]"
                aria-label="إغلاق"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div
              aria-busy={receiptStatus === 'loading'}
              className="relative mt-4 flex max-h-[65vh] min-h-80 items-center justify-center overflow-auto rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] p-3"
            >
              {receiptStatus === 'loading' ? (
                <div role="status" aria-live="polite" className="absolute inset-0 z-10 grid place-items-center bg-[var(--gl-bg)]/95">
                  <div className="text-center">
                    <LoaderCircle className="mx-auto h-7 w-7 animate-spin text-[var(--gl-muted)]" />
                    <p className="mt-2.5 text-xs font-bold text-[var(--gl-ink)]">جارٍ تحميل الإيصال...</p>
                  </div>
                </div>
              ) : null}
              {receiptStatus === 'error' ? (
                <div role="alert" className="z-10 max-w-sm text-center">
                  <ImageOff className="mx-auto h-7 w-7 text-[var(--gl-danger-fg)]" />
                  <p className="mt-2.5 text-sm font-extrabold text-[var(--gl-ink)]">تعذر تحميل الإيصال</p>
                  <button
                    type="button"
                    onClick={retryReceipt}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[var(--gl-accent)] px-3.5 py-2 text-xs font-extrabold text-[var(--gl-accent-ink)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    إعادة المحاولة
                  </button>
                </div>
              ) : null}
              <img
                key={`${receiptPayment.id}-${receiptAttempt}`}
                src={receiptUrl(receiptPayment.id, receiptAttempt)}
                alt={`إيصال دفع ${receiptPayment.customer.name}`}
                loading="eager"
                decoding="async"
                fetchPriority="high"
                onLoad={() => setReceiptStatus('loaded')}
                onError={() => setReceiptStatus('error')}
                className={`max-h-[60vh] max-w-full rounded-md object-contain transition-opacity duration-200 ${
                  receiptStatus === 'loaded' ? 'opacity-100' : 'pointer-events-none absolute opacity-0'
                }`}
              />
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <p className="text-[var(--gl-muted)]">
                المبلغ:{' '}
                <span className="gl-num font-extrabold text-[var(--gl-ink)]">
                  {formatMoney(receiptPayment.amount + receiptPayment.fraction)}
                </span>{' '}
                · العملية: {receiptPayment.transactionId || 'غير مسجل'}
              </p>
              <a
                href={receiptUrl(receiptPayment.id)}
                target="_blank"
                rel="noreferrer"
                className="font-bold text-[var(--gl-ink)] underline"
              >
                فتح بالحجم الكامل
              </a>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

const inputClass =
  'w-full rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 py-2 text-xs text-[var(--gl-ink)] outline-none transition-colors focus:border-[var(--gl-ink)]';

function Empty({ text, action, onAction }: { text: string; action?: string; onAction?: () => void }) {
  return (
    <div className="rounded-xl border border-dashed border-[var(--gl-border)] bg-[var(--gl-surface)] p-8 text-center">
      <p className="text-xs font-medium text-[var(--gl-muted)]">{text}</p>
      {action && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[var(--gl-accent)] px-3.5 py-2 text-xs font-extrabold text-[var(--gl-accent-ink)]"
        >
          <Plus className="h-3.5 w-3.5" />
          {action}
        </button>
      ) : null}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-bold text-[var(--gl-muted)]">{label}</span>
      {children}
    </label>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl animate-pulse space-y-5">
          <div className="h-12 rounded-xl bg-[var(--gl-surface)]" />
          <div className="h-44 rounded-xl bg-[var(--gl-surface)]" />
        </div>
      }
    >
      <DashboardWorkspace />
    </Suspense>
  );
}
