/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/set-state-in-effect */
'use client';

import { useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  AlertTriangle,
  Bot,
  CalendarClock,
  Check,
  Coins,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  HandCoins,
  Infinity as InfinityIcon,
  KeyRound,
  LifeBuoy,
  Loader2,
  LogIn,
  Plus,
  Search,
  Send,
  Share2,
  ShieldAlert,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  approveSaaSPayment,
  createMerchant,
  enterMerchantDashboard,
  rejectSaaSPayment,
  updateMerchantSaaS,
} from '@/app/actions/superadmin';
import {
  reviewReferralPayout,
  updateReferralSettings,
} from '@/app/actions/referrals';
import { getAdminHomeBundle } from '@/app/actions/admin-bundles';
import { useAdminUser } from '@/components/admin/admin-session-provider';
import { readClientCache, writeClientCache } from '@/lib/client-cache';
import { AdminShell, AdminToast } from '@/components/admin/admin-shell';
import { AdminPlanItem, PlanEditorSection } from '@/components/admin/plan-editor-section';
import { MerchantCredentialsModal } from '@/components/admin/merchant-credentials-modal';
import {
  buildMerchantLoginShareText,
  formatLimitNumber,
  generateStrongPassword,
  isUnlimited,
  UNLIMITED_LIMIT,
} from '@/lib/plan-limits';

type MainTab = 'stats' | 'merchants' | 'plans' | 'payments' | 'referrals';

export default function SuperAdminPage() {
  const router = useRouter();
  const currentUser = useAdminUser();
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<MainTab>('stats');
  const [isPending, startTransition] = useTransition();
  const [toast, setToast] = useState<AdminToast | null>(null);

  // Core data
  const [stats, setStats] = useState<any>(null);
  const [merchants, setMerchants] = useState<any[]>([]);
  const [plans, setPlans] = useState<AdminPlanItem[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [referrals, setReferrals] = useState<any>(null);
  const [encryptionReady, setEncryptionReady] = useState(true);

  // Filters
  const [merchantSearch, setMerchantSearch] = useState('');
  const [merchantStatusFilter, setMerchantStatusFilter] = useState<'all' | 'active' | 'expired' | 'suspended'>('all');
  const [merchantPlanFilter, setMerchantPlanFilter] = useState<string>('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');

  // Referral form
  const [referralForm, setReferralForm] = useState({
    enabled: true,
    rate: 10,
    minimumPayout: 100,
    firstMonthDiscountAmount: 0,
  });

  // Modals
  const [modalType, setModalType] = useState<'create' | 'edit' | 'created_creds' | null>(null);
  const [selectedMerchant, setSelectedMerchant] = useState<any>(null);
  const [credentialsMerchantId, setCredentialsMerchantId] = useState<string | null>(null);
  const [createdCredentials, setCreatedCredentials] = useState<{
    storeName: string;
    username: string;
    password: string;
    savedEncrypted: boolean;
  } | null>(null);

  // Payment / Payout action modals (replaces prompt/confirm)
  const [paymentActionModal, setPaymentActionModal] = useState<{
    id: string;
    storeName: string;
    amount: number;
    mode: 'approve' | 'reject';
  } | null>(null);
  const [paymentActionNote, setPaymentActionNote] = useState('');

  const [payoutActionModal, setPayoutActionModal] = useState<{
    id: string;
    storeName: string;
    amount: number;
    status: 'paid' | 'rejected';
  } | null>(null);
  const [payoutActionNote, setPayoutActionNote] = useState('');

  // Merchant forms
  const [createForm, setCreateForm] = useState({
    storeName: '',
    usernameInput: '',
    passwordInput: '',
    planCode: 'basic',
    trialDays: 14,
    referralCode: '',
  });
  const [showCreatePassword, setShowCreatePassword] = useState(false);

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

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const tab = new URLSearchParams(window.location.search).get('tab');
      if (tab === 'stats' || tab === 'merchants' || tab === 'plans' || tab === 'payments' || tab === 'referrals') {
        setActiveTab(tab);
      }
    }
  }, []);

  const applyBundle = useCallback((bundle: Extract<Awaited<ReturnType<typeof getAdminHomeBundle>>, { success: true }>) => {
    setStats(bundle.stats);
    setMerchants(bundle.merchants);
    setEncryptionReady(bundle.encryptionReady);
    setPlans(bundle.plans);
    setPayments(bundle.payments);
    if (bundle.referrals && bundle.referrals.settings) {
      setReferrals(bundle.referrals);
      setReferralForm({
        enabled: bundle.referrals.settings.enabled,
        rate: bundle.referrals.settings.rate,
        minimumPayout: bundle.referrals.settings.minimumPayout,
        firstMonthDiscountAmount: bundle.referrals.settings.firstMonthDiscountAmount || 0,
      });
    }
  }, []);

  const fetchAdminData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const bundle = await getAdminHomeBundle();
      if (bundle.success) {
        writeClientCache('admin:home', bundle);
        applyBundle(bundle);
      } else {
        notify('error', bundle.error || 'تعذر تحديث بيانات لوحة المالك.');
      }
    } catch (e) {
      console.error('Error loading super admin data:', e);
      notify('error', 'تعذر تحديث بعض بيانات لوحة المالك.');
    } finally {
      setLoading(false);
    }
  }, [applyBundle, notify]);

  const refreshAllData = useCallback(async () => {
    await fetchAdminData(false);
  }, [fetchAdminData]);

  useEffect(() => {
    if (!currentUser) return;
    const cached = readClientCache<Extract<Awaited<ReturnType<typeof getAdminHomeBundle>>, { success: true }>>('admin:home');
    if (cached) {
      applyBundle(cached.data);
      setLoading(false);
      if (cached.isFresh) return;
    }
    void fetchAdminData(Boolean(cached));
  }, [currentUser, applyBundle, fetchAdminData]);

  const planNameMap = useMemo(() => {
    const map = new Map<string, string>();
    map.set('free_trial', 'فترة تجريبية');
    for (const p of plans) {
      map.set(p.code, p.name);
    }
    return map;
  }, [plans]);

  const getPlanLabel = (code: string) => planNameMap.get(code) || code;

  const isMerchantExpired = (m: any) => {
    if (m.saasStatus === 'expired' || m.saasStatus === 'cancelled') return true;
    if (m.saasStatus === 'active' && m.saasExpiry && new Date(m.saasExpiry) <= new Date()) return true;
    return false;
  };

  const filteredMerchants = useMemo(() => {
    const q = merchantSearch.trim().toLowerCase();
    return merchants.filter((m) => {
      if (merchantPlanFilter !== 'all' && m.saasPlan !== merchantPlanFilter) return false;
      if (merchantStatusFilter === 'suspended' && m.saasStatus !== 'suspended') return false;
      if (merchantStatusFilter === 'expired' && !isMerchantExpired(m)) return false;
      if (merchantStatusFilter === 'active' && (m.saasStatus !== 'active' || isMerchantExpired(m))) return false;
      if (!q) return true;
      const usernames = (m.users || []).map((u: any) => String(u.username || '').toLowerCase()).join(' ');
      return (
        String(m.storeName || '').toLowerCase().includes(q) ||
        String(m.slug || '').toLowerCase().includes(q) ||
        usernames.includes(q) ||
        String(m.id || '').toLowerCase().includes(q)
      );
    });
  }, [merchants, merchantSearch, merchantStatusFilter, merchantPlanFilter]);

  const filteredPayments = useMemo(() => {
    if (paymentStatusFilter === 'all') return payments;
    return payments.filter((p) => p.status === paymentStatusFilter);
  }, [payments, paymentStatusFilter]);

  const credentialsMerchant = useMemo(
    () => merchants.find((m) => m.id === credentialsMerchantId) || null,
    [merchants, credentialsMerchantId],
  );

  const toDateInputValue = (expiryDate: string | Date | null | undefined) => {
    if (!expiryDate) return '';
    const date = expiryDate instanceof Date ? expiryDate : new Date(expiryDate);
    return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
  };

  const extendDateByDays = (currentDateStr: string, days: number) => {
    const base = currentDateStr ? new Date(currentDateStr) : new Date();
    const start = Number.isNaN(base.getTime()) || base < new Date() ? new Date() : base;
    const next = new Date(start.getTime() + days * 24 * 60 * 60 * 1000);
    return next.toISOString().slice(0, 10);
  };

  const openEditMerchant = (m: any) => {
    setSelectedMerchant(m);
    const matchedPlan = plans.find((p) => p.code === m.saasPlan);
    const hasCustomLimits = Boolean(
      matchedPlan &&
        (matchedPlan.maxCustomers !== m.maxCustomers || matchedPlan.maxUsers !== m.maxUsers),
    );
    setEditForm({
      storeName: m.storeName || '',
      plan: m.saasPlan === 'free_trial' && plans.length ? plans[0].code : m.saasPlan,
      status: m.saasStatus,
      expiry: toDateInputValue(m.saasExpiry),
      balance: Number(m.saasBalance || 0),
      useCustomLimits: hasCustomLimits,
      maxCustomers: isUnlimited(m.maxCustomers) ? '500' : String(m.maxCustomers),
      maxCustomersUnlimited: isUnlimited(m.maxCustomers),
      maxUsers: isUnlimited(m.maxUsers) ? '3' : String(m.maxUsers),
      maxUsersUnlimited: isUnlimited(m.maxUsers),
    });
    setModalType('edit');
  };

  const handleOpenMerchantDashboard = (tenantId: string) => {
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

  const quickUpgradeToUnlimited = (merchantId: string) => {
    const target = merchants.find((m) => m.id === merchantId);
    const unlimitedPlan = plans.find(
      (p) => p.code === 'unlimited' || (isUnlimited(p.maxCustomers) && isUnlimited(p.maxUsers)),
    );
    if (!target) return;
    if (!unlimitedPlan) {
      setActiveTab('plans');
      notify('info', 'فعّل باقة «بلا حدود» أولاً من قسم الباقات ثم قم بترقية المتجر.');
      return;
    }
    startTransition(async () => {
      const res = await updateMerchantSaaS(target.id, {
        plan: unlimitedPlan.code,
        status: 'active',
        expiry: toDateInputValue(target.saasExpiry),
        balance: Number(target.saasBalance || 0),
        useCustomLimits: false,
      });
      if (res.success) {
        notify('success', `تمت ترقية متجر «${target.storeName}» إلى باقة «${unlimitedPlan.name}» بنجاح.`);
        await refreshAllData();
      } else {
        notify('error', res.error || 'تعذر ترقية المتجر');
      }
    });
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createMerchant(createForm);
      if (res.success && res.credentials) {
        setCreatedCredentials(res.credentials);
        setModalType('created_creds');
        setCreateForm({
          storeName: '',
          usernameInput: '',
          passwordInput: '',
          planCode: plans[0]?.code || 'basic',
          trialDays: 14,
          referralCode: '',
        });
        notify('success', `تم إنشاء متجر «${res.credentials.storeName}» بنجاح — يمكنك نسخ بيانات الدخول الآن.`);
        await refreshAllData();
      } else {
        notify('error', res.error || 'فشل إنشاء المتجر');
      }
    });
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMerchant) return;
    startTransition(async () => {
      const res = await updateMerchantSaaS(selectedMerchant.id, {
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
        notify('success', `تم تحديث اشتراك متجر «${selectedMerchant.storeName}» بنجاح.`);
        setModalType(null);
        await refreshAllData();
      } else {
        notify('error', res.error || 'فشل تحديث المتجر');
      }
    });
  };

  const handleConfirmPaymentAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentActionModal) return;
    startTransition(async () => {
      const res =
        paymentActionModal.mode === 'approve'
          ? await approveSaaSPayment(paymentActionModal.id, paymentActionNote || undefined)
          : await rejectSaaSPayment(paymentActionModal.id, paymentActionNote);
      if (res.success) {
        notify(
          'success',
          paymentActionModal.mode === 'approve'
            ? `تم اعتماد الشحن لمتجر «${paymentActionModal.storeName}» وإضافة ${paymentActionModal.amount.toFixed(2)} EGP.`
            : `تم رفض طلب الشحن وإبلاغ متجر «${paymentActionModal.storeName}».`,
        );
        setPaymentActionModal(null);
        setPaymentActionNote('');
        await refreshAllData();
      } else {
        notify('error', res.error || 'تعذر تنفيذ الإجراء');
      }
    });
  };

  const handleConfirmPayoutAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutActionModal) return;
    startTransition(async () => {
      const res = await reviewReferralPayout(payoutActionModal.id, {
        status: payoutActionModal.status,
        ownerNote: payoutActionNote,
      });
      if (res.success) {
        notify(
          'success',
          payoutActionModal.status === 'paid'
            ? 'تم تسجيل تحويل أرباح الإحالة للتاجر.'
            : 'تم رفض طلب السحب وإعادة الرصيد لمحفظة الإحالة.',
        );
        setPayoutActionModal(null);
        setPayoutActionNote('');
        await refreshAllData();
      } else {
        notify('error', res.error || 'تعذر معالجة طلب السحب');
      }
    });
  };

  const handleSaveReferralSettings = (event: React.FormEvent) => {
    event.preventDefault();
    startTransition(async () => {
      const result = await updateReferralSettings(referralForm);
      if (result.success) {
        notify('success', 'تم حفظ إعدادات برنامج الإحالة بنجاح.');
        await refreshAllData();
      } else {
        notify('error', result.error || 'تعذر حفظ إعدادات الإحالة');
      }
    });
  };

  const formatExpiry = (expiryDate: string | Date | null) => {
    if (!expiryDate) return <span className="text-zinc-500 font-bold">غير محدد</span>;
    const end = new Date(expiryDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const endDay = new Date(end);
    endDay.setHours(0, 0, 0, 0);
    const diff = Math.ceil((endDay.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    if (diff < 0) {
      return <span className="font-bold text-rose-300">منتهي منذ {Math.abs(diff)} يوم</span>;
    }
    if (diff === 0) return <span className="font-bold text-amber-300">ينتهي اليوم</span>;
    if (diff <= 7) {
      return <span className="font-bold text-amber-300">{end.toLocaleDateString('en-GB')} ({diff} يوم)</span>;
    }
    return <span className="font-semibold text-[var(--gl-success-fg)]">{end.toLocaleDateString('en-GB')} ({diff} يوم)</span>;
  };

  const copyQuick = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify('success', `تم نسخ ${label}`);
    } catch {
      notify('error', 'تعذر النسخ التلقائي.');
    }
  };

  const pendingPayments = payments.filter((p) => p.status === 'pending').length;
  const merchantsAtLimitCount = (stats?.alerts?.merchantsNearLimit || []).length;

  const tabMeta: Record<MainTab, { title: string; subtitle: string }> = {
    stats: {
      title: 'نظرة عامة على المنصة',
      subtitle: 'الإيرادات، نمو التجار، صحة البوتات، والتنبيهات التشغيلية الفورية.',
    },
    merchants: {
      title: 'التجار وبيانات الدخول',
      subtitle: 'إدارة المتاجر، الباقات، حدود الاستخدام، ونسخ بيانات الدخول لإرسالها للتاجر.',
    },
    plans: {
      title: 'الباقات والأسعار',
      subtitle: 'تعديل الباقات الحالية، إضافة باقات جديدة، وتفعيل باقة بلا حدود (Unlimited).',
    },
    payments: {
      title: 'طلبات شحن التجار',
      subtitle: 'مراجعة واعتماد حوالات التجار لشحن محافظ المنصة.',
    },
    referrals: {
      title: 'الإحالات والأرباح',
      subtitle: 'إعدادات العمولات، خصم التسجيل، ومراجعة طلبات السحب.',
    },
  };

  if (!currentUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--gl-bg)] text-zinc-100">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
      </div>
    );
  }

  return (
    <AdminShell
      activeSection={activeTab}
      title={tabMeta[activeTab].title}
      subtitle={tabMeta[activeTab].subtitle}
      username={currentUser.username}
      loading={loading}
      onRefresh={() => void refreshAllData()}
      onSelectTab={(tab) => setActiveTab(tab)}
      toast={toast}
      onDismissToast={() => setToast(null)}
      badges={{
        pendingPayments,
        awaitingSupportTickets: stats?.awaitingSupportTickets || 0,
        pendingReferralPayouts: stats?.pendingReferralPayouts || 0,
        merchantsAtLimit: merchantsAtLimitCount,
      }}
      headerActions={
        activeTab === 'merchants' || activeTab === 'stats' ? (
          <button
            type="button"
            onClick={() => {
              setCreateForm({
                storeName: '',
                usernameInput: '',
                passwordInput: generateStrongPassword(12),
                planCode: plans[0]?.code || 'basic',
                trialDays: 14,
                referralCode: '',
              });
              setShowCreatePassword(true);
              setModalType('create');
            }}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[var(--gl-accent)] px-3.5 text-xs font-extrabold text-[var(--gl-accent-ink)] transition-colors hover:opacity-90"
          >
            <Plus className="h-4 w-4" />
            <span>إضافة تاجر</span>
          </button>
        ) : null
      }
    >
      {/* ==================== A. OVERVIEW STATS ==================== */}
      {activeTab === 'stats' && stats ? (
        <div className="space-y-6">
          {/* Encryption Warning Banner if missing */}
          {!stats.encryptionReady ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/35 bg-amber-400/10 p-4 text-xs font-semibold text-amber-100">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <span>
                  تنبيه أمان: متغير <code className="font-mono font-bold">APP_ENCRYPTION_KEY</code> غير مضبوط في بيئة السيرفر. أضفه في <code className="font-mono">.env</code> لتفعيل حفظ بيانات دخول التجار المشفّرة وبوتات تيليجرام.
                </span>
              </div>
            </div>
          ) : null}

          {/* Primary KPIs — Single Hairline Graphite Ledger Strip */}
          <div className="overflow-hidden rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)]">
            <div className="grid divide-y divide-[var(--gl-border)] sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x xl:divide-x-reverse">
              <article className="p-5">
                <div className="flex items-center justify-between text-[var(--gl-muted)]">
                  <span className="text-xs font-bold">إيرادات المنصة الإجمالية</span>
                  <Wallet className="h-4 w-4" />
                </div>
                <p className="gl-num mt-3 text-2xl font-extrabold text-[var(--gl-ink)]">
                  {Number(stats.totalPlatformRevenue || 0).toFixed(2)}{' '}
                  <span className="text-xs font-bold text-[var(--gl-muted)]">EGP</span>
                </p>
                <p className="mt-1.5 text-[11px] font-medium text-[var(--gl-muted)]">
                  MRR: <span className="gl-num">{Number(stats.mrr || 0).toFixed(0)}</span> EGP · ARR:{' '}
                  <span className="gl-num">{Number(stats.arr || 0).toFixed(0)}</span> EGP
                </p>
              </article>

              <article className="p-5">
                <div className="flex items-center justify-between text-[var(--gl-muted)]">
                  <span className="text-xs font-bold">المتاجر المسجّلة</span>
                  <Users className="h-4 w-4" />
                </div>
                <p className="gl-num mt-3 text-2xl font-extrabold text-[var(--gl-ink)]">{stats.totalMerchants}</p>
                <p className="mt-1.5 text-[11px] font-bold text-[var(--gl-muted)]">
                  <span className="text-[var(--gl-success-fg)]">{stats.activeMerchants} نشط</span> ·{' '}
                  <span className="text-[var(--gl-warn-fg)]">{stats.trialing} تجريبي</span> ·{' '}
                  <span className="text-[var(--gl-danger-fg)]">{stats.expiredMerchants + stats.suspendedMerchants} متوقف</span>
                </p>
              </article>

              <article className="p-5">
                <div className="flex items-center justify-between text-[var(--gl-muted)]">
                  <span className="text-xs font-bold">نشاط المنصة الكلي</span>
                  <TrendingUp className="h-4 w-4" />
                </div>
                <p className="gl-num mt-3 text-2xl font-extrabold text-[var(--gl-ink)]">
                  {new Intl.NumberFormat('en-US').format(stats.totalCustomers || 0)}{' '}
                  <span className="text-xs font-bold text-[var(--gl-muted)]">عميل</span>
                </p>
                <p className="mt-1.5 text-[11px] font-medium text-[var(--gl-muted)]">
                  <span className="gl-num">{new Intl.NumberFormat('en-US').format(stats.activeCustomerSubscriptions || 0)}</span>{' '}
                  اشتراك نشط · <span className="gl-num">{stats.activeUsers}</span> مستخدم
                </p>
              </article>

              <article className="p-5">
                <div className="flex items-center justify-between text-[var(--gl-muted)]">
                  <span className="text-xs font-bold">حالة بوتات تيليجرام</span>
                  <Bot className="h-4 w-4" />
                </div>
                <p className="gl-num mt-3 text-2xl font-extrabold text-[var(--gl-ink)]">{stats.activeBots}</p>
                <p className="mt-1.5 text-[11px] font-bold text-[var(--gl-muted)]">
                  {stats.unhealthyBots > 0 ? (
                    <span className="text-[var(--gl-warn-fg)]">{stats.unhealthyBots} بوت يحتاج مراجعة</span>
                  ) : (
                    <span className="text-[var(--gl-success-fg)]">كل البوتات المفعّلة مستقرة</span>
                  )}
                </p>
              </article>
            </div>
          </div>

          {/* Pending Operational Queues */}
          <div className="grid gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => setActiveTab('payments')}
              className="flex items-center justify-between rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-4 text-right transition-colors hover:border-[var(--gl-ink)]/40"
            >
              <div>
                <p className="text-xs font-bold text-zinc-400">طلبات شحن بانتظار الاعتماد</p>
                <p className="mt-1.5 text-xl font-black tabular-nums text-white">{stats.pendingRequests || 0}</p>
              </div>
              <span className="grid h-10 w-10 place-items-center rounded-lg bg-[var(--gl-success-bg)] text-[var(--gl-success-fg)]">
                <Coins className="h-5 w-5" />
              </span>
            </button>

            <Link
              href="/admin/support"
              className="flex items-center justify-between rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-4 text-right transition-colors hover:border-[var(--gl-ink)]/40"
            >
              <div>
                <p className="text-xs font-bold text-zinc-400">تذاكر دعم بانتظار ردك</p>
                <p className="mt-1.5 text-xl font-black tabular-nums text-white">{stats.awaitingSupportTickets || 0}</p>
              </div>
              <span className="grid h-10 w-10 place-items-center rounded-lg bg-rose-400/15 text-rose-300">
                <LifeBuoy className="h-5 w-5" />
              </span>
            </Link>

            <button
              type="button"
              onClick={() => setActiveTab('referrals')}
              className="flex items-center justify-between rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-4 text-right transition-colors hover:border-[var(--gl-ink)]/40"
            >
              <div>
                <p className="text-xs font-bold text-zinc-400">طلبات سحب إحالات معلقة</p>
                <p className="mt-1.5 text-xl font-black tabular-nums text-white">{stats.pendingReferralPayouts || 0}</p>
              </div>
              <span className="grid h-10 w-10 place-items-center rounded-lg bg-amber-400/15 text-amber-300">
                <HandCoins className="h-5 w-5" />
              </span>
            </button>
          </div>

          {/* Smart Alerts Grid */}
          <div className="grid gap-5 lg:grid-cols-2">
            {/* Merchants Near / At Limit */}
            <section className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5">
              <div className="flex items-center justify-between gap-3 border-b border-[var(--gl-border)] pb-3.5">
                <h2 className="flex items-center gap-2 text-sm font-black text-white">
                  <AlertTriangle className="h-4 w-4 text-amber-300" />
                  متاجر اقتربت أو وصلت للحد الأقصى
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('plans')}
                  className="text-xs font-bold text-[var(--gl-success-fg)] hover:underline"
                >
                  إدارة الباقات
                </button>
              </div>
              <div className="mt-3.5 space-y-2.5">
                {stats.alerts?.merchantsNearLimit?.length ? (
                  stats.alerts.merchantsNearLimit.map((item: any) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-400/25 bg-amber-400/5 p-3"
                    >
                      <div>
                        <p className="text-sm font-black text-white">{item.storeName}</p>
                        <p className="mt-0.5 text-xs font-semibold text-amber-200">
                          العملاء: {item.customers} / {formatLimitNumber(item.maxCustomers)} · الباقة:{' '}
                          {getPlanLabel(item.saasPlan)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => quickUpgradeToUnlimited(item.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--gl-accent)] px-3 py-1.5 text-xs font-extrabold text-[var(--gl-accent-ink)] hover:opacity-90 disabled:opacity-50"
                        >
                          <InfinityIcon className="h-3.5 w-3.5" />
                          ترقية لبلا حدود
                        </button>
                        <Link
                          href={`/admin/merchants/${item.id}`}
                          className="rounded-lg border border-[var(--gl-border)] px-2.5 py-1.5 text-xs font-bold text-zinc-200 hover:bg-[var(--gl-subtle)]"
                        >
                          الملف
                        </Link>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="py-6 text-center text-xs font-semibold text-zinc-400">
                    لا توجد متاجر قريبة من الحد الأقصى حالياً.
                  </p>
                )}
              </div>
            </section>

            {/* Expiring Soon */}
            <section className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5">
              <div className="flex items-center justify-between gap-3 border-b border-[var(--gl-border)] pb-3.5">
                <h2 className="flex items-center gap-2 text-sm font-black text-white">
                  <CalendarClock className="h-4 w-4 text-[var(--gl-success-fg)]" />
                  اشتراكات تنتهي خلال 7 أيام
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('merchants')}
                  className="text-xs font-bold text-[var(--gl-success-fg)] hover:underline"
                >
                  كل التجار
                </button>
              </div>
              <div className="mt-3.5 space-y-2.5">
                {stats.alerts?.expiringSoon?.length ? (
                  stats.alerts.expiringSoon.map((item: any) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] p-3"
                    >
                      <div>
                        <p className="text-sm font-black text-white">{item.storeName}</p>
                        <p className="mt-0.5 text-xs text-zinc-400">
                          الباقة: {getPlanLabel(item.saasPlan)} · {formatExpiry(item.saasExpiry)}
                        </p>
                      </div>
                      <Link
                        href={`/admin/merchants/${item.id}`}
                        className="rounded-lg border border-[var(--gl-border)] px-3 py-1.5 text-xs font-bold text-zinc-200 hover:border-[var(--gl-ink)]/40"
                      >
                        مراجعة وتمديد
                      </Link>
                    </div>
                  ))
                ) : (
                  <p className="py-6 text-center text-xs font-semibold text-zinc-400">
                    لا توجد اشتراكات متاجر تنتهي خلال الأيام السبعة القادمة.
                  </p>
                )}
              </div>
            </section>
          </div>
        </div>
      ) : null}

      {/* ==================== B. MERCHANTS MANAGEMENT ==================== */}
      {activeTab === 'merchants' ? (
        <div className="space-y-5">
          {/* Filters Bar */}
          <div className="grid gap-3 rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-4 md:grid-cols-[1fr_auto_auto]">
            <label className="relative block">
              <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                value={merchantSearch}
                onChange={(e) => setMerchantSearch(e.target.value)}
                placeholder="ابحث باسم المتجر، اسم المستخدم، أو المعرف..."
                className="min-h-10 w-full rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] pr-10 pl-3 text-xs font-bold text-white outline-none placeholder:text-zinc-500 focus:border-[var(--gl-ink)]"
              />
            </label>
            <select
              value={merchantStatusFilter}
              onChange={(e) => setMerchantStatusFilter(e.target.value as any)}
              className="min-h-10 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 text-xs font-bold text-white outline-none focus:border-[var(--gl-ink)]"
            >
              <option value="all">كل الحالات ({merchants.length})</option>
              <option value="active">نشط</option>
              <option value="expired">منتهي</option>
              <option value="suspended">موقوف</option>
            </select>
            <select
              value={merchantPlanFilter}
              onChange={(e) => setMerchantPlanFilter(e.target.value)}
              className="min-h-10 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 text-xs font-bold text-white outline-none focus:border-[var(--gl-ink)]"
            >
              <option value="all">كل الباقات</option>
              {plans.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          {/* Merchants Table */}
          <div className="overflow-x-auto rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)]">
            <table className="min-w-[1040px] w-full border-collapse text-right">
              <thead>
                <tr className="border-b border-[var(--gl-border)] bg-[var(--gl-bg)] text-[11px] font-black text-zinc-400">
                  <th className="p-3.5">المتجر والحساب الرئيسي</th>
                  <th className="p-3.5">الباقة</th>
                  <th className="p-3.5">استهلاك الحدود</th>
                  <th className="p-3.5">رصيد المنصة</th>
                  <th className="p-3.5">تاريخ الانتهاء</th>
                  <th className="p-3.5">الحالة</th>
                  <th className="p-3.5">إجراءات سريعة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--gl-border)] text-xs">
                {filteredMerchants.map((m) => {
                  const primaryUser = (m.users || []).find((u: any) => u.role === 'admin') || m.users?.[0];
                  const expired = isMerchantExpired(m);
                  const customerUnlimited = isUnlimited(m.maxCustomers);
                  const customerRatio = customerUnlimited
                    ? 0
                    : m.maxCustomers > 0
                      ? Math.min(100, Math.round((m._count.customers / m.maxCustomers) * 100))
                      : 0;
                  const atCustomerLimit = !customerUnlimited && m._count.customers >= m.maxCustomers;

                  return (
                    <tr key={m.id} className="transition-colors hover:bg-[var(--gl-subtle)]/50">
                      <td className="p-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <Link
                              href={`/admin/merchants/${m.id}`}
                              className="font-black text-white hover:text-[var(--gl-success-fg)]"
                            >
                              {m.storeName}
                            </Link>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
                              {primaryUser ? (
                                <button
                                  type="button"
                                  onClick={() => copyQuick(primaryUser.username, 'اسم المستخدم')}
                                  className="inline-flex items-center gap-1 rounded bg-[var(--gl-subtle)] px-1.5 py-0.5 font-mono font-bold text-[var(--gl-ink)] hover:bg-[var(--gl-subtle)]"
                                  title="نسخ اسم المستخدم"
                                >
                                  @{primaryUser.username}
                                  <Copy className="h-2.5 w-2.5" />
                                </button>
                              ) : null}
                              {primaryUser?.ownerPassword ? (
                                <span className="rounded bg-[var(--gl-success-bg)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--gl-success-fg)]">
                                  كلمة المرور محفوظة
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="p-3.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-black ${
                            customerUnlimited
                              ? 'border border-[var(--gl-border)] bg-[var(--gl-subtle)] text-[var(--gl-ink)]'
                              : 'border border-[var(--gl-border)] bg-[var(--gl-subtle)] text-zinc-200'
                          }`}
                        >
                          {customerUnlimited ? <InfinityIcon className="h-3 w-3" /> : null}
                          {getPlanLabel(m.saasPlan)}
                        </span>
                      </td>

                      <td className="p-3.5">
                        <div className="w-40 space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] font-bold">
                            <span className={atCustomerLimit ? 'text-amber-300' : 'text-zinc-300'}>
                              {m._count.customers} / {formatLimitNumber(m.maxCustomers)} عميل
                            </span>
                            <span className="text-zinc-500">{m._count.subscriptions} اشتراك</span>
                          </div>
                          {!customerUnlimited ? (
                            <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                              <div
                                className={`h-full rounded-full ${
                                  atCustomerLimit
                                    ? 'bg-rose-400'
                                    : customerRatio >= 85
                                      ? 'bg-amber-400'
                                      : 'bg-[var(--gl-ink)]/75'
                                }`}
                                style={{ width: `${customerRatio}%` }}
                              />
                            </div>
                          ) : (
                            <p className="text-[10px] font-bold text-[var(--gl-muted)]">
                              فريق: {m._count.users} / {formatLimitNumber(m.maxUsers)}
                            </p>
                          )}
                        </div>
                      </td>

                      <td className="p-3.5 font-black tabular-nums text-[var(--gl-success-fg)]">
                        {Number(m.saasBalance || 0).toFixed(2)} EGP
                      </td>

                      <td className="p-3.5">{formatExpiry(m.saasExpiry)}</td>

                      <td className="p-3.5">
                        <span
                          className={`rounded-md px-2 py-1 text-[10px] font-black ${
                            m.saasStatus === 'suspended'
                              ? 'bg-rose-400/15 text-rose-200'
                              : expired
                                ? 'bg-amber-400/15 text-amber-200'
                                : 'bg-[var(--gl-success-bg)] text-[var(--gl-success-fg)]'
                          }`}
                        >
                          {m.saasStatus === 'suspended' ? 'موقوف' : expired ? 'منتهي' : 'نشط'}
                        </span>
                      </td>

                      <td className="p-3.5">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleOpenMerchantDashboard(m.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--gl-accent)] px-2.5 py-1.5 text-[11px] font-extrabold text-[var(--gl-accent-ink)] transition-colors hover:opacity-90 disabled:opacity-50"
                            title="الدخول المباشر لإدارة لوحة تحكم هذا المتجر"
                          >
                            <LogIn className="h-3.5 w-3.5" />
                            فتح اللوحة
                          </button>
                          <button
                            type="button"
                            onClick={() => setCredentialsMerchantId(m.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--gl-ink)] transition-colors hover:bg-[var(--gl-subtle)]"
                            title="عرض ونسخ بيانات الدخول"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            بيانات الدخول
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditMerchant(m)}
                            className="grid h-8 w-8 place-items-center rounded-lg border border-[var(--gl-border)] text-zinc-300 hover:border-[var(--gl-ink)]/40 hover:text-white"
                            title="تعديل الباقة والاشتراك"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <Link
                            href={`/admin/merchants/${m.id}`}
                            className="grid h-8 w-8 place-items-center rounded-lg border border-[var(--gl-border)] text-zinc-300 hover:border-[var(--gl-ink)]/40 hover:text-white"
                            title="فتح ملف التاجر الكامل"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!filteredMerchants.length ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-xs font-semibold text-zinc-400">
                      لا توجد متاجر مطابقة لمعايير البحث الحالية.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* ==================== C. PLANS MANAGEMENT ==================== */}
      {activeTab === 'plans' ? (
        <PlanEditorSection
          plans={plans}
          onChanged={refreshAllData}
          onNotify={notify}
        />
      ) : null}

      {/* ==================== D. PAYMENTS QUEUE ==================== */}
      {activeTab === 'payments' ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5 rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-1">
              {(
                [
                  ['all', `الكل (${payments.length})`],
                  ['pending', `معلق (${pendingPayments})`],
                  ['approved', 'مقبول'],
                  ['rejected', 'مرفوض'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPaymentStatusFilter(key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                    paymentStatusFilter === key
                      ? 'bg-[var(--gl-accent)] text-[var(--gl-accent-ink)]'
                      : 'text-zinc-300 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)]">
            <table className="min-w-[900px] w-full border-collapse text-right text-xs">
              <thead>
                <tr className="border-b border-[var(--gl-border)] bg-[var(--gl-bg)] text-[11px] font-black text-zinc-400">
                  <th className="p-3.5">التاريخ</th>
                  <th className="p-3.5">المتجر</th>
                  <th className="p-3.5">المبلغ</th>
                  <th className="p-3.5">طريقة التحويل</th>
                  <th className="p-3.5">بيانات المرسل</th>
                  <th className="p-3.5">ملاحظات</th>
                  <th className="p-3.5">الحالة</th>
                  <th className="p-3.5">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--gl-border)]">
                {filteredPayments.map((p) => (
                  <tr key={p.id} className="hover:bg-[var(--gl-subtle)]/50">
                    <td className="p-3.5 text-zinc-400">{new Date(p.createdAt).toLocaleString('en-GB')}</td>
                    <td className="p-3.5 font-black text-white">{p.tenant.storeName}</td>
                    <td className="p-3.5 font-black tabular-nums text-[var(--gl-success-fg)]">{p.amount.toFixed(2)} EGP</td>
                    <td className="p-3.5 font-bold text-zinc-200">
                      {p.method === 'instapay'
                        ? 'إنستا باي'
                        : p.method === 'bank_transfer'
                          ? 'تحويل بنكي'
                          : 'فودافون كاش'}
                    </td>
                    <td className="p-3.5 font-mono text-zinc-300" dir="ltr">
                      {p.senderIdentifier}
                    </td>
                    <td className="max-w-xs truncate p-3.5 text-zinc-400">{p.notes || '—'}</td>
                    <td className="p-3.5">
                      <span
                        className={`rounded-md px-2 py-1 text-[10px] font-black ${
                          p.status === 'approved'
                            ? 'bg-[var(--gl-success-bg)] text-[var(--gl-success-fg)]'
                            : p.status === 'rejected'
                              ? 'bg-rose-400/15 text-rose-200'
                              : 'bg-amber-400/15 text-amber-200'
                        }`}
                      >
                        {p.status === 'approved' ? 'تم القبول' : p.status === 'rejected' ? 'مرفوض' : 'بانتظار المراجعة'}
                      </span>
                    </td>
                    <td className="p-3.5">
                      {p.status === 'pending' ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setPaymentActionModal({
                                id: p.id,
                                storeName: p.tenant.storeName,
                                amount: p.amount,
                                mode: 'approve',
                              });
                              setPaymentActionNote('تم التحقق من التحويل وشحن رصيد المتجر');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--gl-success-bg)] px-2.5 py-1.5 text-[11px] font-extrabold text-[var(--gl-success-fg)] hover:opacity-85"
                          >
                            <Check className="h-3.5 w-3.5" />
                            قبول
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPaymentActionModal({
                                id: p.id,
                                storeName: p.tenant.storeName,
                                amount: p.amount,
                                mode: 'reject',
                              });
                              setPaymentActionNote('');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-400/15 px-2.5 py-1.5 text-[11px] font-black text-rose-200 hover:bg-rose-400/25"
                          >
                            <X className="h-3.5 w-3.5" />
                            رفض
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-zinc-500">
                          {p.approvedBy?.username ? `بواسطة @${p.approvedBy.username}` : '—'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
                {!filteredPayments.length ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-xs font-semibold text-zinc-400">
                      لا توجد طلبات شحن في هذا القسم حالياً.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* ==================== E. REFERRALS ==================== */}
      {activeTab === 'referrals' ? (
        <div className="space-y-6">
          <div className="grid gap-4 lg:grid-cols-3">
            <form
              onSubmit={handleSaveReferralSettings}
              className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5 lg:col-span-1"
            >
              <h2 className="flex items-center gap-2 text-sm font-black text-white">
                <HandCoins className="h-4 w-4 text-[var(--gl-success-fg)]" />
                إعدادات برنامج الإحالة
              </h2>
              <p className="mt-2 text-xs leading-6 text-zinc-400">
                تُحجز النسبة والخصم وقت إنشاء الرابط والتسجيل لحفظ حقوق التجار السابقين.
              </p>
              <label className="mt-4 flex cursor-pointer items-center gap-2 text-xs font-bold text-zinc-200">
                <input
                  type="checkbox"
                  checked={referralForm.enabled}
                  onChange={(event) => setReferralForm({ ...referralForm, enabled: event.target.checked })}
                  className="h-4 w-4 accent-[var(--gl-accent)]"
                />
                تشغيل نظام الإحالات
              </label>
              <label className="mt-4 block text-xs font-bold text-zinc-300">
                نسبة العمولة الافتراضية (%)
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={referralForm.rate}
                  onChange={(event) => setReferralForm({ ...referralForm, rate: Number(event.target.value) })}
                  className="mt-1.5 w-full rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 py-2.5 text-sm font-bold text-white outline-none focus:border-[var(--gl-ink)]"
                />
              </label>
              <label className="mt-3 block text-xs font-bold text-zinc-300">
                خصم أول اشتراك للمدعو (EGP)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={referralForm.firstMonthDiscountAmount}
                  onChange={(event) =>
                    setReferralForm({ ...referralForm, firstMonthDiscountAmount: Number(event.target.value) })
                  }
                  className="mt-1.5 w-full rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 py-2.5 text-sm font-bold text-white outline-none focus:border-[var(--gl-ink)]"
                />
              </label>
              <label className="mt-3 block text-xs font-bold text-zinc-300">
                الحد الأدنى للسحب (EGP)
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={referralForm.minimumPayout}
                  onChange={(event) => setReferralForm({ ...referralForm, minimumPayout: Number(event.target.value) })}
                  className="mt-1.5 w-full rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 py-2.5 text-sm font-bold text-white outline-none focus:border-[var(--gl-ink)]"
                />
              </label>
              <button
                disabled={isPending}
                className="mt-5 min-h-10 w-full rounded-lg bg-[var(--gl-accent)] px-4 text-xs font-extrabold text-[var(--gl-accent-ink)] hover:opacity-90 disabled:opacity-60"
              >
                حفظ إعدادات الإحالة
              </button>
            </form>

            <div className="grid gap-3 sm:grid-cols-3 lg:col-span-2 lg:content-start">
              <div className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5">
                <p className="text-xs font-bold text-zinc-400">إجمالي عمولات الإحالة</p>
                <p className="mt-3 text-2xl font-black tabular-nums text-[var(--gl-success-fg)]">
                  {Number(referrals?.totals?.commissions || 0).toFixed(2)} EGP
                </p>
              </div>
              <div className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5">
                <p className="text-xs font-bold text-zinc-400">تجار عبر إحالة</p>
                <p className="mt-3 text-2xl font-black tabular-nums text-white">
                  {referrals?.totals?.referrals || 0}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5">
                <p className="text-xs font-bold text-zinc-400">سحوبات بانتظار التحويل</p>
                <p className="mt-3 text-2xl font-black tabular-nums text-amber-300">
                  {Number(referrals?.totals?.pendingPayouts || 0).toFixed(2)} EGP
                </p>
              </div>
            </div>
          </div>

          <section className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5">
            <h2 className="text-sm font-black text-white">طلبات سحب أرباح الإحالة</h2>
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-[760px] w-full text-right text-xs">
                <thead className="border-b border-[var(--gl-border)] text-zinc-400">
                  <tr>
                    <th className="pb-3">التاجر</th>
                    <th className="pb-3">المبلغ</th>
                    <th className="pb-3">طريقة الاستلام</th>
                    <th className="pb-3">البيانات</th>
                    <th className="pb-3">التاريخ</th>
                    <th className="pb-3">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--gl-border)]">
                  {referrals?.payoutRequests?.map((request: any) => (
                    <tr key={request.id}>
                      <td className="py-3 font-bold text-white">{request.tenant.storeName}</td>
                      <td className="py-3 font-black tabular-nums text-[var(--gl-success-fg)]">
                        {Number(request.amount).toFixed(2)} EGP
                      </td>
                      <td className="py-3 text-zinc-300">{request.method}</td>
                      <td className="py-3 font-mono text-zinc-300">{request.accountIdentifier}</td>
                      <td className="py-3 text-zinc-400">
                        {new Date(request.requestedAt).toLocaleDateString('ar-EG')}
                      </td>
                      <td className="py-3">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setPayoutActionModal({
                                id: request.id,
                                storeName: request.tenant.storeName,
                                amount: Number(request.amount),
                                status: 'paid',
                              });
                              setPayoutActionNote('');
                            }}
                            className="rounded-lg bg-[var(--gl-success-bg)] px-2.5 py-1.5 font-extrabold text-[var(--gl-success-fg)] hover:opacity-85"
                          >
                            تم التحويل
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPayoutActionModal({
                                id: request.id,
                                storeName: request.tenant.storeName,
                                amount: Number(request.amount),
                                status: 'rejected',
                              });
                              setPayoutActionNote('');
                            }}
                            className="rounded-lg bg-rose-400/15 px-2.5 py-1.5 font-black text-rose-200 hover:bg-rose-400/25"
                          >
                            رفض
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!referrals?.payoutRequests?.length ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-zinc-400">
                        لا توجد طلبات سحب معلقة.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5">
            <h2 className="text-sm font-black text-white">برامج الإحالة للتجار</h2>
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-[800px] w-full text-right text-xs">
                <thead className="border-b border-[var(--gl-border)] text-zinc-400">
                  <tr>
                    <th className="pb-3">التاجر</th>
                    <th className="pb-3">رمز الإحالة</th>
                    <th className="pb-3">النسبة</th>
                    <th className="pb-3">المدعوون</th>
                    <th className="pb-3">متاح</th>
                    <th className="pb-3">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--gl-border)]">
                  {referrals?.programs?.map((program: any) => (
                    <tr key={program.id}>
                      <td className="py-3 font-bold text-white">{program.tenant.storeName}</td>
                      <td className="py-3 font-mono text-zinc-300">{program.code}</td>
                      <td className="py-3 text-[var(--gl-success-fg)]">{Number(program.commissionRate).toFixed(0)}%</td>
                      <td className="py-3 text-zinc-200">{program._count.attributions}</td>
                      <td className="py-3 tabular-nums text-zinc-200">
                        {Number(program.availableBalance).toFixed(2)} EGP
                      </td>
                      <td className="py-3">
                        <Link
                          href={`/admin/merchants/${program.tenant.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--gl-border)] px-2.5 py-1.5 font-bold text-zinc-100 hover:bg-[var(--gl-subtle)]"
                        >
                          فتح الملف
                          <Send className="h-3 w-3" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : null}

      {/* ==================== MODALS ==================== */}

      {/* 1. Merchant Credentials Modal */}
      {credentialsMerchant ? (
        <MerchantCredentialsModal
          storeName={credentialsMerchant.storeName}
          users={credentialsMerchant.users || []}
          encryptionReady={encryptionReady}
          onClose={() => setCredentialsMerchantId(null)}
          onUpdated={refreshAllData}
          onNotify={notify}
        />
      ) : null}

      {/* 2. Create Merchant Modal */}
      {modalType === 'create' ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            className="max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5 shadow-2xl sm:p-6"
          >
            <div className="mb-5 flex items-center justify-between border-b border-[var(--gl-border)] pb-4">
              <h3 className="flex items-center gap-2 text-base font-black text-white">
                <UserCheck className="h-5 w-5 text-[var(--gl-success-fg)]" />
                إضافة متجر وتاجر جديد
              </h3>
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="grid h-8 w-8 place-items-center rounded-lg border border-[var(--gl-border)] text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-zinc-300">اسم المتجر</span>
                <input
                  required
                  value={createForm.storeName}
                  onChange={(e) => setCreateForm({ ...createForm, storeName: e.target.value })}
                  placeholder="مثال: متجر النجوم الرقمي"
                  className="w-full rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3.5 py-2.5 text-sm font-bold text-white outline-none focus:border-[var(--gl-ink)]"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-zinc-300">اسم المستخدم</span>
                  <input
                    required
                    dir="ltr"
                    value={createForm.usernameInput}
                    onChange={(e) => setCreateForm({ ...createForm, usernameInput: e.target.value })}
                    placeholder="merchant_name"
                    className="w-full rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3.5 py-2.5 font-mono text-sm font-bold text-white outline-none focus:border-[var(--gl-ink)]"
                  />
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-zinc-300">الباقة</span>
                  <select
                    value={createForm.planCode}
                    onChange={(e) => setCreateForm({ ...createForm, planCode: e.target.value })}
                    className="w-full rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 py-2.5 text-sm font-bold text-white outline-none focus:border-[var(--gl-ink)]"
                  >
                    {plans.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.name} ({formatLimitNumber(p.maxCustomers, 'عميل')})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-bold text-zinc-300">كلمة المرور (تُحفظ مشفّرة للنسخ لاحقاً)</span>
                  <button
                    type="button"
                    onClick={() => {
                      setCreateForm({ ...createForm, passwordInput: generateStrongPassword(12) });
                      setShowCreatePassword(true);
                    }}
                    className="text-[11px] font-black text-[var(--gl-success-fg)] hover:underline"
                  >
                    توليد كلمة مرور قوية
                  </button>
                </div>
                <div className="relative">
                  <input
                    required
                    dir="ltr"
                    type={showCreatePassword ? 'text' : 'password'}
                    value={createForm.passwordInput}
                    onChange={(e) => setCreateForm({ ...createForm, passwordInput: e.target.value })}
                    className="w-full rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] py-2.5 pr-3.5 pl-10 font-mono text-sm font-bold text-white outline-none focus:border-[var(--gl-ink)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCreatePassword((s) => !s)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
                  >
                    {showCreatePassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-zinc-300">مدة التفعيل المبدئية (أيام)</span>
                  <input
                    type="number"
                    min="1"
                    max="3650"
                    value={createForm.trialDays}
                    onChange={(e) => setCreateForm({ ...createForm, trialDays: Number(e.target.value) })}
                    className="w-full rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3.5 py-2.5 text-sm font-bold tabular-nums text-white outline-none focus:border-[var(--gl-ink)]"
                  />
                  <div className="mt-1.5 flex gap-1.5">
                    {[14, 30, 90, 365].map((days) => (
                      <button
                        key={days}
                        type="button"
                        onClick={() => setCreateForm({ ...createForm, trialDays: days })}
                        className="rounded border border-[var(--gl-border)] px-2 py-0.5 text-[10px] font-bold text-zinc-300 hover:border-[var(--gl-ink)]/40"
                      >
                        {days === 365 ? 'سنة' : `${days} يوم`}
                      </button>
                    ))}
                  </div>
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-zinc-300">رمز إحالة (اختياري)</span>
                  <input
                    dir="ltr"
                    value={createForm.referralCode}
                    onChange={(e) => setCreateForm({ ...createForm, referralCode: e.target.value.toUpperCase() })}
                    placeholder="NZ-XXXXXXXX"
                    className="w-full rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3.5 py-2.5 font-mono text-sm font-bold text-white outline-none focus:border-[var(--gl-ink)]"
                  />
                </label>
              </div>

              <div className="flex flex-col-reverse gap-2.5 border-t border-[var(--gl-border)] pt-4 sm:flex-row">
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--gl-accent)] text-sm font-extrabold text-[var(--gl-accent-ink)] hover:opacity-90 disabled:opacity-50"
                >
                  {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  إنشاء المتجر وعرض بيانات الدخول
                </button>
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  className="min-h-11 rounded-xl border border-[var(--gl-border)] px-5 text-sm font-bold text-zinc-300 hover:bg-[var(--gl-subtle)]"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* 3. Created Credentials Instant Copy Modal */}
      {modalType === 'created_creds' && createdCredentials ? (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-6 shadow-2xl">
            <h3 className="text-base font-black text-[var(--gl-success-fg)]">تم إنشاء المتجر بنجاح!</h3>
            <p className="mt-1.5 text-xs text-zinc-400">
              انسخ رسالة الدخول الجاهزة وأرسلها مباشرة لصاحب متجر «{createdCredentials.storeName}».
            </p>
            <div className="mt-4 space-y-2 rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] p-4 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-400">اسم المستخدم:</span>
                <span className="font-mono font-black text-white" dir="ltr">
                  {createdCredentials.username}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">كلمة المرور:</span>
                <span className="font-mono font-black text-[var(--gl-success-fg)]" dir="ltr">
                  {createdCredentials.password}
                </span>
              </div>
            </div>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  const loginUrl =
                    typeof window !== 'undefined' ? `${window.location.origin}/login` : '/login';
                  void copyQuick(
                    buildMerchantLoginShareText({
                      storeName: createdCredentials.storeName,
                      username: createdCredentials.username,
                      password: createdCredentials.password,
                      loginUrl,
                    }),
                    'رسالة الدخول الكاملة',
                  );
                }}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--gl-accent)] px-4 text-xs font-extrabold text-[var(--gl-accent-ink)] hover:opacity-90"
              >
                <Share2 className="h-4 w-4" />
                نسخ رسالة الدخول كاملة
              </button>
              <button
                type="button"
                onClick={() => {
                  setModalType(null);
                  setCreatedCredentials(null);
                }}
                className="min-h-10 rounded-xl border border-[var(--gl-border)] text-xs font-bold text-zinc-300 hover:bg-[var(--gl-subtle)]"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 4. Edit Merchant SaaS Modal */}
      {modalType === 'edit' && selectedMerchant ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            className="max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5 shadow-2xl sm:p-6"
          >
            <div className="mb-5 flex items-start justify-between gap-3 border-b border-[var(--gl-border)] pb-4">
              <div>
                <h3 className="text-base font-black text-white">تعديل اشتراك: {selectedMerchant.storeName}</h3>
                <p className="mt-1 font-mono text-[11px] text-zinc-400">{selectedMerchant.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="grid h-8 w-8 place-items-center rounded-lg border border-[var(--gl-border)] text-zinc-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-zinc-300">اسم المتجر</span>
                <input
                  value={editForm.storeName}
                  onChange={(e) => setEditForm({ ...editForm, storeName: e.target.value })}
                  className="w-full rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3.5 py-2.5 text-sm font-bold text-white outline-none focus:border-[var(--gl-ink)]"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-zinc-300">باقة الاشتراك</span>
                  <select
                    value={editForm.plan}
                    onChange={(e) => setEditForm({ ...editForm, plan: e.target.value })}
                    className="w-full rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 py-2.5 text-sm font-bold text-white outline-none focus:border-[var(--gl-ink)]"
                  >
                    {plans.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.name} — {formatLimitNumber(p.maxCustomers, 'عميل')}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-zinc-300">حالة الاشتراك</span>
                  <select
                    value={editForm.status}
                    onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                    className="w-full rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 py-2.5 text-sm font-bold text-white outline-none focus:border-[var(--gl-ink)]"
                  >
                    <option value="active">نشط (مفتوح)</option>
                    <option value="suspended">موقوف</option>
                    <option value="expired">منتهي</option>
                  </select>
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-zinc-300">تاريخ الانتهاء</label>
                  <input
                    type="date"
                    value={editForm.expiry}
                    onChange={(e) => setEditForm({ ...editForm, expiry: e.target.value })}
                    className="w-full rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 py-2.5 text-sm font-bold text-white outline-none focus:border-[var(--gl-ink)]"
                  />
                  <div className="mt-1.5 flex gap-1.5">
                    {[
                      [30, '+30 يوم'],
                      [90, '+3 شهور'],
                      [365, '+سنة'],
                    ].map(([days, label]) => (
                      <button
                        key={String(days)}
                        type="button"
                        onClick={() =>
                          setEditForm((curr) => ({
                            ...curr,
                            expiry: extendDateByDays(curr.expiry, Number(days)),
                          }))
                        }
                        className="rounded border border-[var(--gl-border)] px-2 py-0.5 text-[10px] font-bold text-[var(--gl-ink)] hover:border-[var(--gl-ink)]/40"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-zinc-300">رصيد التاجر (EGP)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={editForm.balance}
                    onChange={(e) => setEditForm({ ...editForm, balance: Number(e.target.value) })}
                    className="w-full rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3.5 py-2.5 text-sm font-bold tabular-nums text-white outline-none focus:border-[var(--gl-ink)]"
                  />
                </label>
              </div>

              {/* Optional Custom Limits Override */}
              <div className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] p-3.5">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-black text-zinc-200">
                  <input
                    type="checkbox"
                    checked={editForm.useCustomLimits}
                    onChange={(e) => setEditForm({ ...editForm, useCustomLimits: e.target.checked })}
                    className="h-4 w-4 accent-[var(--gl-accent)]"
                  />
                  تخصيص حدود استثنائية لهذا المتجر (بدلاً من حدود الباقة)
                </label>

                {editForm.useCustomLimits ? (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] p-2.5">
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="text-[11px] font-bold text-zinc-300">حد العملاء</span>
                        <label className="flex cursor-pointer items-center gap-1 text-[10px] font-black text-[var(--gl-success-fg)]">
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
                        placeholder="∞ بلا حدود"
                        onChange={(e) => setEditForm({ ...editForm, maxCustomers: e.target.value })}
                        className="w-full rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-2.5 py-1.5 text-xs font-bold text-white outline-none disabled:opacity-50"
                      />
                    </div>

                    <div className="rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] p-2.5">
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="text-[11px] font-bold text-zinc-300">حد المستخدمين</span>
                        <label className="flex cursor-pointer items-center gap-1 text-[10px] font-black text-[var(--gl-success-fg)]">
                          <input
                            type="checkbox"
                            checked={editForm.maxUsersUnlimited}
                            onChange={(e) => setEditForm({ ...editForm, maxUsersUnlimited: e.target.checked })}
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
                        placeholder="∞ بلا حدود"
                        onChange={(e) => setEditForm({ ...editForm, maxUsers: e.target.value })}
                        className="w-full rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-2.5 py-1.5 text-xs font-bold text-white outline-none disabled:opacity-50"
                      />
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="flex flex-col-reverse gap-2.5 border-t border-[var(--gl-border)] pt-4 sm:flex-row">
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--gl-accent)] text-sm font-extrabold text-[var(--gl-accent-ink)] hover:opacity-90 disabled:opacity-50"
                >
                  {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  حفظ التعديلات
                </button>
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  className="min-h-11 rounded-xl border border-[var(--gl-border)] px-5 text-sm font-bold text-zinc-300 hover:bg-[var(--gl-subtle)]"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* 5. Payment Approve/Reject Modal */}
      {paymentActionModal ? (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmPaymentAction}
            className="w-full max-w-md rounded-2xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5 shadow-2xl"
          >
            <h3 className="text-base font-black text-white">
              {paymentActionModal.mode === 'approve' ? 'اعتماد طلب الشحن' : 'رفض طلب الشحن'}
            </h3>
            <p className="mt-1.5 text-xs text-zinc-400">
              المتجر: <b className="text-white">{paymentActionModal.storeName}</b> · المبلغ:{' '}
              <b className="text-[var(--gl-success-fg)]">{paymentActionModal.amount.toFixed(2)} EGP</b>
            </p>
            <label className="mt-4 block">
              <span className="mb-1.5 block text-xs font-bold text-zinc-300">
                {paymentActionModal.mode === 'approve' ? 'ملاحظة للتاجر (اختياري)' : 'سبب الرفض (إلزامي)'}
              </span>
              <textarea
                rows={3}
                required={paymentActionModal.mode === 'reject'}
                value={paymentActionNote}
                onChange={(e) => setPaymentActionNote(e.target.value)}
                placeholder={
                  paymentActionModal.mode === 'approve'
                    ? 'تم التحقق وشحن الرصيد...'
                    : 'اكتب سبب الرفض بوضوح ليظهر للتاجر...'
                }
                className="w-full rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] p-3 text-xs text-white outline-none focus:border-[var(--gl-ink)]"
              />
            </label>
            <div className="mt-4 flex gap-2">
              <button
                type="submit"
                disabled={isPending}
                className={`flex-1 rounded-xl py-2.5 text-xs font-black disabled:opacity-50 ${
                  paymentActionModal.mode === 'approve'
                    ? 'bg-[var(--gl-accent)] text-[var(--gl-accent-ink)] hover:opacity-90'
                    : 'bg-rose-500 text-white hover:bg-rose-400'
                }`}
              >
                {paymentActionModal.mode === 'approve' ? 'تأكيد الاعتماد والشحن' : 'تأكيد الرفض'}
              </button>
              <button
                type="button"
                onClick={() => setPaymentActionModal(null)}
                className="flex-1 rounded-xl border border-[var(--gl-border)] py-2.5 text-xs font-bold text-zinc-300 hover:bg-[var(--gl-subtle)]"
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* 6. Referral Payout Review Modal */}
      {payoutActionModal ? (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmPayoutAction}
            className="w-full max-w-md rounded-2xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5 shadow-2xl"
          >
            <h3 className="text-base font-black text-white">
              {payoutActionModal.status === 'paid' ? 'تأكيد تحويل أرباح الإحالة' : 'رفض طلب السحب'}
            </h3>
            <p className="mt-1.5 text-xs text-zinc-400">
              التاجر: <b className="text-white">{payoutActionModal.storeName}</b> · المبلغ:{' '}
              <b className="text-[var(--gl-success-fg)]">{payoutActionModal.amount.toFixed(2)} EGP</b>
            </p>
            <label className="mt-4 block">
              <span className="mb-1.5 block text-xs font-bold text-zinc-300">
                {payoutActionModal.status === 'paid' ? 'مرجع التحويل / ملاحظة (اختياري)' : 'سبب الرفض'}
              </span>
              <textarea
                rows={3}
                required={payoutActionModal.status === 'rejected'}
                value={payoutActionNote}
                onChange={(e) => setPayoutActionNote(e.target.value)}
                className="w-full rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] p-3 text-xs text-white outline-none focus:border-[var(--gl-ink)]"
              />
            </label>
            <div className="mt-4 flex gap-2">
              <button
                type="submit"
                disabled={isPending}
                className={`flex-1 rounded-xl py-2.5 text-xs font-black disabled:opacity-50 ${
                  payoutActionModal.status === 'paid'
                    ? 'bg-[var(--gl-accent)] text-[var(--gl-accent-ink)]'
                    : 'bg-rose-500 text-white'
                }`}
              >
                تأكيد
              </button>
              <button
                type="button"
                onClick={() => setPayoutActionModal(null)}
                className="flex-1 rounded-xl border border-[var(--gl-border)] py-2.5 text-xs font-bold text-zinc-300"
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </AdminShell>
  );
}
