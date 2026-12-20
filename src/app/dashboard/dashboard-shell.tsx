'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, useEffect, useState, useTransition } from 'react';
import {
  ArrowRight,
  BellRing,
  Boxes,
  BriefcaseBusiness,
  ClipboardList,
  ChevronLeft,
  CircleDollarSign,
  LayoutDashboard,
  LifeBuoy,
  Loader2,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Search,
  Settings2,
  ShieldCheck,
  Store,
  Sun,
  UsersRound,
  WalletCards,
  X,
} from 'lucide-react';
import { getCurrentUser, logoutMerchant } from '@/app/actions/auth';
import { getMerchantOnboardingState } from '@/app/actions/merchant-profile';
import { getGlobalSearchResults, getOperationsCenter } from '@/app/actions/operations-center';
import {
  enterMerchantDashboard,
  exitMerchantDashboard,
  getImpersonationSwitchList,
} from '@/app/actions/superadmin';
import DashboardAccessGate from './dashboard-access-gate';

const THEME_STORAGE_KEY = 'nazzemly_dashboard_theme';

const navGroups = [
  {
    label: 'التشغيل اليومي',
    items: [
      { href: '/dashboard', label: 'نظرة اليوم', icon: LayoutDashboard, badgeKey: null },
      { href: '/dashboard/orders', label: 'الطلبات والاشتراكات', icon: ClipboardList, badgeKey: 'orders' },
      { href: '/dashboard?screen=requests', label: 'طلبات الشحن', icon: WalletCards, badgeKey: 'payments' },
      { href: '/dashboard/renewals', label: 'التجديدات', icon: BellRing, badgeKey: 'renewals' },
      { href: '/dashboard/warranties', label: 'الضمان والاستبدال', icon: LifeBuoy, badgeKey: 'warranties' },
    ],
  },
  {
    label: 'العملاء والمبيعات',
    items: [
      { href: '/dashboard/customers', label: 'العملاء', icon: UsersRound, badgeKey: null },
      { href: '/dashboard/operations?tab=crm', label: 'الصفقات والمتابعة', icon: BriefcaseBusiness, badgeKey: null },
      { href: '/dashboard/messages', label: 'قوالب الرسائل', icon: Megaphone, badgeKey: null },
    ],
  },
  {
    label: 'الكتالوج والمال',
    items: [
      { href: '/dashboard/services', label: 'الخدمات والمخزون', icon: Boxes, badgeKey: 'stock' },
      { href: '/dashboard/expenses', label: 'المصروفات المتكررة', icon: CircleDollarSign, badgeKey: null },
      { href: '/dashboard/manage?tab=ads', label: 'الإعلانات', icon: Megaphone, badgeKey: null },
      { href: '/dashboard/billing', label: 'الحساب والفوترة', icon: WalletCards, badgeKey: null },
    ],
  },
  {
    label: 'إدارة المتجر',
    items: [
      { href: '/dashboard/settings', label: 'بيانات المتجر والبوت', icon: Settings2, badgeKey: null },
      { href: '/dashboard/support', label: 'الدعم والمساعدة', icon: LifeBuoy, badgeKey: null },
    ],
  },
] as const;

const routeTitles: Record<string, string> = {
  '/dashboard': 'نظرة اليوم',
  '/dashboard/orders': 'الطلبات والاشتراكات',
  '/dashboard/operations': 'المبيعات والتواصل',
  '/dashboard/renewals': 'التجديدات القريبة',
  '/dashboard/warranties': 'الضمان والاستبدال',
  '/dashboard/customers': 'العملاء',
  '/dashboard/messages': 'قوالب الرسائل',
  '/dashboard/setup': 'إعداد المتجر',
  '/dashboard/settings': 'بيانات المتجر والبوت والدفع',
  '/dashboard/billing': 'الحساب والفوترة',
  '/dashboard/expenses': 'المصروفات المتكررة',
  '/dashboard/manage': 'إدارة المتجر',
  '/dashboard/services': 'الخدمات والمخزون',
  '/dashboard/bot': 'إعداد بوت المتجر',
  '/dashboard/data': 'نقل البيانات',
  '/dashboard/support': 'الدعم والمساعدة',
};

interface ActiveSessionInfo {
  role: string;
  tenantId: string;
  storeName: string;
  tenantStatus: string;
  tenantExpiry: string | Date | null;
  isImpersonating: boolean;
}

type SearchResultRow = { title: string; subtitle: string; href: string };

export default function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sessionInfo, setSessionInfo] = useState<ActiveSessionInfo | null>(null);
  const [switchStores, setSwitchStores] = useState<Array<{ id: string; storeName: string; saasStatus: string }>>([]);
  const [navCounts, setNavCounts] = useState<Record<string, number>>({});
  const [switching, startSwitch] = useTransition();

  // Command Search (Ctrl+K)
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchRows, setSearchRows] = useState<SearchResultRow[]>([]);
  const [searchError, setSearchError] = useState('');
  const [searchSearched, setSearchSearched] = useState(false);
  const [searching, startSearch] = useTransition();

  // Load persisted theme without blocking hydration
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
        if (saved === 'light' || saved === 'dark') {
          setTheme(saved);
        }
      } catch {
        // Ignore storage access failures in private browsing.
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  };

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((open) => !open);
      } else if (event.key === 'Escape') {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Load user session, owner impersonation list, and sidebar operational badge counts
  useEffect(() => {
    let live = true;
    void getCurrentUser().then(async (user) => {
      if (!live) return;
      if (user) {
        setSessionInfo({
          role: user.role,
          tenantId: user.tenantId,
          storeName: user.storeName,
          tenantStatus: user.tenantStatus,
          tenantExpiry: user.tenantExpiry,
          isImpersonating: Boolean(user.isImpersonating),
        });
        if (user.role === 'super_admin' && user.isImpersonating) {
          const listRes = await getImpersonationSwitchList();
          if (live && listRes.success) setSwitchStores(listRes.stores);
        } else {
          const onboarding = await getMerchantOnboardingState();
          if (!live) return;
          const allowed = pathname === '/dashboard/setup' || pathname === '/dashboard/support';
          if (onboarding.success && !onboarding.completed && !allowed) {
            router.replace('/dashboard/setup');
            return;
          }
        }
        const ops = await getOperationsCenter();
        if (live && ops.success && Array.isArray(ops.attention)) {
          const counts: Record<string, number> = {};
          for (const item of ops.attention as Array<{ key: string; count: number; href?: string }>) {
            const href = item.href || '';
            if (href.includes('/orders') || item.key.includes('order')) counts.orders = (counts.orders || 0) + item.count;
            else if (href.includes('requests') || item.key.includes('payment')) counts.payments = (counts.payments || 0) + item.count;
            else if (href.includes('/renewals') || item.key.includes('renew') || item.key.includes('expir')) counts.renewals = (counts.renewals || 0) + item.count;
            else if (href.includes('/warranties') || item.key.includes('warrant')) counts.warranties = (counts.warranties || 0) + item.count;
            else if (href.includes('/services') || item.key.includes('stock')) counts.stock = (counts.stock || 0) + item.count;
          }
          setNavCounts(counts);
        }
      }
    });
    return () => {
      live = false;
    };
  }, [pathname, router]);

  const handleGlobalSearch = (event: FormEvent) => {
    event.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchError('اكتب حرفين على الأقل للبحث.');
      setSearchRows([]);
      setSearchSearched(true);
      return;
    }
    setSearchError('');
    startSearch(async () => {
      try {
        const res = await getGlobalSearchResults(q);
        setSearchSearched(true);
        if (!res.success) {
          setSearchError('تعذر إتمام البحث الآن.');
          setSearchRows([]);
          return;
        }
        const rows: SearchResultRow[] = [
          ...(res.customers || []).map((item) => ({
            title: item.name,
            subtitle: `${item.phone || item.email || ''} · عميل`.replace(/^ · /, ''),
            href: `/dashboard/customers/${item.id}`,
          })),
          ...(res.orders || []).map((item) => ({
            title: item.orderNo,
            subtitle: `${item.customer?.name || ''} · طلب`,
            href: '/dashboard/orders',
          })),
          ...(res.subscriptions || []).map((item) => ({
            title: item.orderNo || item.service?.name || 'اشتراك',
            subtitle: `${item.customer?.name || ''} · اشتراك`,
            href: '/dashboard/orders',
          })),
          ...(res.services || []).map((item) => ({
            title: item.name,
            subtitle: 'خدمة في الكتالوج',
            href: '/dashboard/services',
          })),
        ];
        setSearchRows(rows.slice(0, 12));
      } catch {
        setSearchError('تعذر إتمام البحث الآن.');
      }
    });
  };

  const handleSwitchStore = (nextTenantId: string) => {
    if (!nextTenantId || nextTenantId === sessionInfo?.tenantId) return;
    startSwitch(async () => {
      const res = await enterMerchantDashboard(nextTenantId);
      if (res.success) {
        window.location.assign(new URL('/dashboard', window.location.origin).toString());
      }
    });
  };

  const handleExitImpersonation = () => {
    startSwitch(async () => {
      await exitMerchantDashboard();
      router.push('/admin?tab=merchants');
      router.refresh();
    });
  };

  const pageTitle = routeTitles[pathname] || 'لوحة التشغيل';
  const isImpersonating = Boolean(sessionInfo?.isImpersonating);
  const isTenantInactive = Boolean(
    sessionInfo &&
      (sessionInfo.tenantStatus !== 'active' ||
        (sessionInfo.tenantExpiry && new Date(sessionInfo.tenantExpiry) <= new Date())),
  );

  const todayFormatted = new Intl.DateTimeFormat('ar-EG', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());

  const isActive = (href: string) => {
    const [targetPath, targetQuery = ''] = href.split('?');
    if (targetPath !== pathname) return false;
    if (!targetQuery) return targetPath === '/dashboard/settings' ? true : !searchParams.toString();
    const expected = new URLSearchParams(targetQuery);
    return [...expected.entries()].every(([key, value]) => searchParams.get(key) === value);
  };

  const navigation = (compact = false) => (
    <nav aria-label="القائمة الرئيسية" className={compact ? 'space-y-1' : 'space-y-5'}>
      {navGroups.map((group) => (
        <section key={group.label}>
          {!compact ? (
            <p className="mb-1.5 px-2.5 text-[11px] font-bold tracking-wide text-[var(--gl-muted)]">
              {group.label}
            </p>
          ) : null}
          <div className="space-y-0.5">
            {group.items.map(({ href, label, icon: Icon, badgeKey }) => {
              const active = isActive(href);
              const badgeCount = badgeKey ? navCounts[badgeKey] || 0 : 0;
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-bold transition-colors duration-150 ${
                    active
                      ? 'bg-[var(--gl-accent-soft)] text-[var(--gl-ink)]'
                      : 'text-[var(--gl-muted)] hover:bg-[var(--gl-subtle)] hover:text-[var(--gl-ink)]'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-[var(--gl-ink)]' : 'text-[var(--gl-muted)]'
                    }`}
                    strokeWidth={1.85}
                  />
                  <span className="min-w-0 flex-1 truncate">{label}</span>
                  {badgeCount > 0 ? (
                    <span className="gl-num rounded-md bg-[var(--gl-subtle)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--gl-ink)]">
                      {badgeCount}
                    </span>
                  ) : compact ? (
                    <ChevronLeft className="h-4 w-4 opacity-40" />
                  ) : null}
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </nav>
  );

  return (
    <div
      dir="rtl"
      data-dashboard-theme={theme}
      className="dashboard-shell min-h-[100dvh] bg-[var(--gl-bg)] text-[var(--gl-ink)]"
    >
      {/* Desktop Graphite Sidebar */}
      <aside className="fixed inset-y-0 right-0 z-30 hidden w-60 flex-col border-l border-[var(--gl-border)] bg-[var(--gl-surface)] px-3.5 py-4 md:flex">
        <Link
          href="/dashboard"
          className="flex items-center gap-2.5 border-b border-[var(--gl-border)] px-1.5 pb-4"
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[var(--gl-accent)] text-sm font-extrabold text-[var(--gl-accent-ink)]">
            ن
          </span>
          <span className="min-w-0">
            <b className="block truncate text-sm font-extrabold text-[var(--gl-ink)]">
              {sessionInfo?.storeName || 'نظام نظّملي'}
            </b>
            <small className="block truncate text-[11px] font-medium text-[var(--gl-muted)]">
              {isImpersonating ? 'وضع إدارة المالك' : 'مساحة تشغيل المتجر'}
            </small>
          </span>
        </Link>

        <div className="mt-4 min-h-0 flex-1 overflow-y-auto pl-0.5">{navigation()}</div>

        <div className="mt-3 space-y-2 border-t border-[var(--gl-border)] pt-3">
          <button
            type="button"
            onClick={toggleTheme}
            className="flex w-full items-center justify-between rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 py-2 text-xs font-bold text-[var(--gl-ink)] transition-colors hover:bg-[var(--gl-subtle)]"
          >
            <span className="inline-flex items-center gap-2">
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span>{theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن'}</span>
            </span>
            <span className="text-[11px] text-[var(--gl-muted)]">
              {theme === 'dark' ? 'داكن' : 'فاتح'}
            </span>
          </button>

          {isImpersonating ? (
            <button
              type="button"
              disabled={switching}
              onClick={handleExitImpersonation}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--gl-accent)] px-3 py-2 text-xs font-extrabold text-[var(--gl-accent-ink)] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              العودة للوحة المالك
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void logoutMerchant().then(() => router.replace('/login'))}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-bold text-[var(--gl-muted)] transition-colors hover:bg-[var(--gl-danger-bg)] hover:text-[var(--gl-danger-fg)]"
            >
              <LogOut className="h-4 w-4" />
              تسجيل الخروج
            </button>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="min-w-0 md:mr-60">
        {/* Owner Impersonation Bar (Graphite Restrained) */}
        {isImpersonating && sessionInfo ? (
          <div className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--gl-border)] bg-[var(--gl-subtle)] px-4 py-2 text-xs sm:px-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--gl-accent)] px-2 py-0.5 text-[11px] font-extrabold text-[var(--gl-accent-ink)]">
                <ShieldCheck className="h-3.5 w-3.5" />
                وضع إدارة المالك
              </span>
              <span className="font-bold text-[var(--gl-ink)]">
                متجر: <b>{sessionInfo.storeName}</b>
              </span>
              {isTenantInactive ? (
                <span className="rounded-md bg-[var(--gl-warn-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--gl-warn-fg)]">
                  اشتراك منتهي (متاح لك كمالك)
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {switchStores.length > 1 ? (
                <label className="inline-flex items-center gap-1.5">
                  <Store className="h-3.5 w-3.5 text-[var(--gl-muted)]" />
                  <select
                    aria-label="التبديل إلى متجر آخر"
                    disabled={switching}
                    value={sessionInfo.tenantId}
                    onChange={(e) => handleSwitchStore(e.target.value)}
                    className="rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] px-2.5 py-1 text-xs font-bold text-[var(--gl-ink)] outline-none disabled:opacity-50"
                  >
                    {switchStores.map((store) => (
                      <option key={store.id} value={store.id}>
                        {store.storeName}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              <Link
                href={`/admin/merchants/${sessionInfo.tenantId}`}
                className="rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] px-2.5 py-1 text-xs font-bold text-[var(--gl-ink)] hover:bg-[var(--gl-bg)]"
              >
                ملف المتجر
              </Link>

              <button
                type="button"
                disabled={switching}
                onClick={handleExitImpersonation}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--gl-accent)] px-3 py-1 text-xs font-extrabold text-[var(--gl-accent-ink)] hover:opacity-90 disabled:opacity-50"
              >
                {switching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowRight className="h-3.5 w-3.5" />}
                العودة للوحة المالك
              </button>
            </div>
          </div>
        ) : null}

        {/* Quiet Chrome Header */}
        <header
          className={`sticky ${isImpersonating ? 'top-[45px]' : 'top-0'} z-20 flex min-h-14 items-center justify-between gap-3 border-b border-[var(--gl-border)] bg-[var(--gl-surface)]/95 px-4 backdrop-blur sm:px-6`}
        >
          <div className="min-w-0">
            <p className="truncate text-[11px] font-medium text-[var(--gl-muted)]">{todayFormatted}</p>
            <h1 className="truncate text-base font-extrabold leading-tight text-[var(--gl-ink)] sm:text-lg">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {/* Global Ctrl+K Command Trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 text-xs font-semibold text-[var(--gl-muted)] transition-colors hover:border-[var(--gl-ink)]/30 hover:text-[var(--gl-ink)]"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">بحث سريع في المتجر...</span>
              <kbd className="gl-num hidden rounded border border-[var(--gl-border)] px-1.5 py-0.5 text-[10px] font-bold sm:inline">
                Ctrl+K
              </kbd>
            </button>

            {/* Quick Theme Switcher */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'}
              title={theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن'}
              className="grid h-9 w-9 place-items-center rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] text-[var(--gl-ink)] transition-colors hover:bg-[var(--gl-subtle)]"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="grid h-9 w-9 place-items-center rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] text-[var(--gl-ink)] md:hidden"
              aria-label="فتح القائمة"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="px-4 py-5 sm:px-6 lg:px-8">
          <DashboardAccessGate>{children}</DashboardAccessGate>
        </main>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="قائمة التنقل">
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="absolute inset-0 bg-black/60"
            aria-label="إغلاق القائمة"
          />
          <aside className="absolute inset-y-0 right-0 flex w-[min(86vw,20rem)] flex-col border-l border-[var(--gl-border)] bg-[var(--gl-surface)] p-4 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[var(--gl-border)] pb-3.5">
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--gl-accent)] text-sm font-extrabold text-[var(--gl-accent-ink)]">
                  ن
                </span>
                <b className="text-sm font-extrabold text-[var(--gl-ink)]">
                  {sessionInfo?.storeName || 'نظام نظّملي'}
                </b>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-lg text-[var(--gl-muted)] hover:bg-[var(--gl-subtle)]"
                aria-label="إغلاق"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">{navigation(true)}</div>
            <div className="mt-3 flex gap-2 border-t border-[var(--gl-border)] pt-3">
              <button
                type="button"
                onClick={toggleTheme}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-[var(--gl-border)] py-2 text-xs font-bold text-[var(--gl-ink)]"
              >
                {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                {theme === 'dark' ? 'فاتح' : 'داكن'}
              </button>
              {isImpersonating ? (
                <button
                  type="button"
                  onClick={handleExitImpersonation}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--gl-accent)] py-2 text-xs font-extrabold text-[var(--gl-accent-ink)]"
                >
                  لوحة المالك
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void logoutMerchant().then(() => router.replace('/login'))}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--gl-border)] py-2 text-xs font-bold text-[var(--gl-danger-fg)]"
                >
                  خروج
                </button>
              )}
            </div>
          </aside>
        </div>
      ) : null}

      {/* Global Command Search Modal (Ctrl+K) */}
      {searchOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="البحث السريع"
          className="fixed inset-0 z-[70] flex items-start justify-center bg-black/60 p-4 pt-16 backdrop-blur-xs"
        >
          <button
            type="button"
            aria-label="إغلاق البحث"
            onClick={() => setSearchOpen(false)}
            className="absolute inset-0"
          />
          <div className="relative z-10 w-full max-w-xl overflow-hidden rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] shadow-2xl">
            <form
              onSubmit={handleGlobalSearch}
              className="flex items-center gap-2 border-b border-[var(--gl-border)] px-4 py-3"
            >
              <Search className="h-4 w-4 shrink-0 text-[var(--gl-muted)]" />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث باسم العميل، رقم الهاتف، رقم الطلب، الاشتراك، أو الخدمة..."
                className="min-w-0 flex-1 bg-transparent text-sm text-[var(--gl-ink)] outline-none placeholder:text-[var(--gl-muted)]"
              />
              <button
                type="submit"
                disabled={searching}
                className="rounded-lg bg-[var(--gl-accent)] px-3 py-1.5 text-xs font-extrabold text-[var(--gl-accent-ink)] disabled:opacity-50"
              >
                {searching ? 'بحث...' : 'بحث'}
              </button>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-lg text-[var(--gl-muted)] hover:bg-[var(--gl-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </form>

            <div className="max-h-80 overflow-y-auto">
              {searchError ? (
                <p className="px-4 py-5 text-center text-xs font-bold text-[var(--gl-warn-fg)]">
                  {searchError}
                </p>
              ) : searchRows.length ? (
                <div className="divide-y divide-[var(--gl-border)]">
                  {searchRows.map((row, idx) => (
                    <Link
                      key={`${row.href}-${idx}`}
                      href={row.href}
                      onClick={() => setSearchOpen(false)}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-xs transition-colors hover:bg-[var(--gl-subtle)]"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-extrabold text-[var(--gl-ink)]">{row.title}</p>
                        <p className="mt-0.5 truncate text-[var(--gl-muted)]">{row.subtitle}</p>
                      </div>
                      <ChevronLeft className="h-4 w-4 shrink-0 text-[var(--gl-muted)]" />
                    </Link>
                  ))}
                </div>
              ) : searchSearched ? (
                <p className="px-4 py-8 text-center text-xs font-medium text-[var(--gl-muted)]">
                  لا توجد نتائج مطابقة لبحثك.
                </p>
              ) : (
                <p className="px-4 py-6 text-center text-xs text-[var(--gl-muted)]">
                  اكتب اسم العميل أو رقم هاتفه أو اسم الخدمة ثم اضغط Enter.
                </p>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
