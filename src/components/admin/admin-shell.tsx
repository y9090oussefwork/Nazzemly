'use client';

import { ReactNode, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  Coins,
  HandCoins,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  ScrollText,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { logoutMerchant } from '@/app/actions/auth';

const THEME_STORAGE_KEY = 'nazzemly_dashboard_theme';

export type AdminSectionKey =
  | 'stats'
  | 'merchants'
  | 'plans'
  | 'payments'
  | 'referrals'
  | 'support'
  | 'operations';

export interface AdminShellBadges {
  pendingPayments?: number;
  awaitingSupportTickets?: number;
  pendingReferralPayouts?: number;
  merchantsAtLimit?: number;
}

export interface AdminToast {
  type: 'success' | 'error' | 'info';
  message: string;
}

interface AdminShellProps {
  activeSection: AdminSectionKey;
  title: string;
  subtitle?: string;
  username?: string;
  badges?: AdminShellBadges;
  loading?: boolean;
  onRefresh?: () => void;
  onSelectTab?: (tab: 'stats' | 'merchants' | 'plans' | 'payments' | 'referrals') => void;
  headerActions?: ReactNode;
  toast?: AdminToast | null;
  onDismissToast?: () => void;
  children: ReactNode;
}

export function AdminShell({
  activeSection,
  title,
  subtitle,
  username,
  badges,
  loading,
  onRefresh,
  onSelectTab,
  headerActions,
  toast,
  onDismissToast,
  children,
}: AdminShellProps) {
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
        if (saved === 'light' || saved === 'dark') setTheme(saved);
      } catch {
        // Ignore storage errors.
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

  useEffect(() => {
    if (!toast || !onDismissToast) return;
    const timer = setTimeout(() => onDismissToast(), 5500);
    return () => clearTimeout(timer);
  }, [toast, onDismissToast]);

  const handleLogout = async () => {
    await logoutMerchant();
    router.push('/login');
  };

  const navItems: Array<{
    key: AdminSectionKey;
    label: string;
    icon: typeof LayoutDashboard;
    href: string;
    badge?: number;
    inMainTabs?: 'stats' | 'merchants' | 'plans' | 'payments' | 'referrals';
  }> = [
    { key: 'stats', label: 'نظرة عامة', icon: LayoutDashboard, href: '/admin?tab=stats', inMainTabs: 'stats' },
    {
      key: 'merchants',
      label: 'التجار وبيانات الدخول',
      icon: Users,
      href: '/admin?tab=merchants',
      badge: badges?.merchantsAtLimit,
      inMainTabs: 'merchants',
    },
    { key: 'plans', label: 'الباقات والأسعار', icon: Layers, href: '/admin?tab=plans', inMainTabs: 'plans' },
    {
      key: 'payments',
      label: 'طلبات شحن التجار',
      icon: Coins,
      href: '/admin?tab=payments',
      badge: badges?.pendingPayments,
      inMainTabs: 'payments',
    },
    {
      key: 'referrals',
      label: 'الإحالات والأرباح',
      icon: HandCoins,
      href: '/admin?tab=referrals',
      badge: badges?.pendingReferralPayouts,
      inMainTabs: 'referrals',
    },
    {
      key: 'support',
      label: 'دعم التجار',
      icon: LifeBuoy,
      href: '/admin/support',
      badge: badges?.awaitingSupportTickets,
    },
    {
      key: 'operations',
      label: 'سجل التدقيق والحوكمة',
      icon: ScrollText,
      href: '/admin/operations',
    },
  ];

  const renderNavItem = (item: (typeof navItems)[number], compact = false) => {
    const Icon = item.icon;
    const active = activeSection === item.key;

    const className = `group flex w-full items-center gap-2.5 rounded-lg px-2.5 ${
      compact ? 'min-h-11 text-sm' : 'min-h-9 text-[13px]'
    } font-bold transition-colors ${
      active
        ? 'bg-[var(--gl-accent-soft)] text-[var(--gl-ink)]'
        : 'text-[var(--gl-muted)] hover:bg-[var(--gl-subtle)] hover:text-[var(--gl-ink)]'
    }`;

    const content = (
      <>
        <Icon
          className={`h-4 w-4 shrink-0 ${active ? 'text-[var(--gl-ink)]' : 'text-[var(--gl-muted)]'}`}
          strokeWidth={1.85}
        />
        <span className="truncate">{item.label}</span>
        {item.badge && item.badge > 0 ? (
          <span className="gl-num mr-auto rounded-md bg-[var(--gl-subtle)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--gl-ink)]">
            {item.badge}
          </span>
        ) : null}
      </>
    );

    if (onSelectTab && item.inMainTabs) {
      return (
        <button
          key={item.key}
          type="button"
          onClick={() => {
            onSelectTab(item.inMainTabs!);
            setMobileMenuOpen(false);
          }}
          className={className}
        >
          {content}
        </button>
      );
    }

    return (
      <Link
        key={item.key}
        href={item.href}
        onClick={() => setMobileMenuOpen(false)}
        className={className}
      >
        {content}
      </Link>
    );
  };

  return (
    <div
      dir="rtl"
      data-dashboard-theme={theme}
      className="admin-shell min-h-dvh bg-[var(--gl-bg)] text-[var(--gl-ink)] lg:flex"
    >
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-l border-[var(--gl-border)] bg-[var(--gl-surface)] p-4 lg:flex">
        <div className="mb-4 flex items-center gap-2.5 border-b border-[var(--gl-border)] pb-4">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[var(--gl-accent)] text-sm font-extrabold text-[var(--gl-accent-ink)]">
            ن
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold text-[var(--gl-ink)]">Nazzemly — نظّملي</p>
            <p className="truncate text-[11px] font-medium text-[var(--gl-muted)]">لوحة تحكم مالك المنصة</p>
          </div>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto">{navItems.map((item) => renderNavItem(item))}</nav>

        <div className="mt-4 space-y-2 border-t border-[var(--gl-border)] pt-3">
          <button
            type="button"
            onClick={toggleTheme}
            className="flex w-full items-center justify-between rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 py-2 text-xs font-bold text-[var(--gl-ink)] transition-colors hover:bg-[var(--gl-subtle)]"
          >
            <span className="inline-flex items-center gap-2">
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span>{theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن'}</span>
            </span>
            <span className="text-[11px] text-[var(--gl-muted)]">{theme === 'dark' ? 'داكن' : 'فاتح'}</span>
          </button>

          <div className="flex items-center gap-2.5 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] p-2.5">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-[var(--gl-subtle)] text-xs font-extrabold text-[var(--gl-ink)]">
              {(username || 'SA').slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-extrabold text-[var(--gl-ink)]" dir="ltr">
                {username || 'super_admin'}
              </p>
              <p className="text-[10px] font-medium text-[var(--gl-muted)]">مالك المنصة</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="تسجيل الخروج"
              aria-label="تسجيل الخروج"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-[var(--gl-border)] text-[var(--gl-muted)] transition-colors hover:bg-[var(--gl-danger-bg)] hover:text-[var(--gl-danger-fg)]"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="sticky top-0 z-40 flex min-h-14 items-center justify-between border-b border-[var(--gl-border)] bg-[var(--gl-surface)]/95 px-4 backdrop-blur lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[var(--gl-accent)] text-sm font-extrabold text-[var(--gl-accent-ink)]">
            ن
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold text-[var(--gl-ink)]">Nazzemly — نظّملي</p>
            <p className="truncate text-[11px] font-medium text-[var(--gl-muted)]">لوحة مالك المنصة</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="تبديل المظهر"
            className="grid h-9 w-9 place-items-center rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] text-[var(--gl-ink)]"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            aria-label="فتح القائمة"
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((open) => !open)}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] text-[var(--gl-ink)]"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Mobile Slide Drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="إغلاق القائمة"
            onClick={() => setMobileMenuOpen(false)}
            className="absolute inset-0 bg-black/60"
          />
          <aside className="absolute inset-y-0 right-0 flex w-[min(20rem,86vw)] flex-col border-l border-[var(--gl-border)] bg-[var(--gl-surface)] p-4 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[var(--gl-border)] pb-3.5">
              <div>
                <p className="text-sm font-extrabold text-[var(--gl-ink)]">{username || 'المالك'}</p>
                <p className="text-xs text-[var(--gl-muted)]">مالك المنصة</p>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-lg border border-[var(--gl-border)] text-[var(--gl-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto">{navItems.map((item) => renderNavItem(item, true))}</nav>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-4 flex min-h-10 items-center justify-center gap-2 rounded-lg border border-[var(--gl-border)] text-xs font-bold text-[var(--gl-danger-fg)]"
            >
              <LogOut className="h-4 w-4" />
              تسجيل الخروج
            </button>
          </aside>
        </div>
      ) : null}

      {/* Main Content Area */}
      <main className="min-w-0 flex-1">
        <header className="sticky top-14 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--gl-border)] bg-[var(--gl-surface)]/95 px-4 py-3.5 backdrop-blur sm:px-6 lg:static lg:px-8">
          <div className="min-w-0">
            <h1 className="truncate text-base font-extrabold tracking-tight text-[var(--gl-ink)] sm:text-lg">
              {title}
            </h1>
            {subtitle ? <p className="mt-0.5 text-xs font-medium text-[var(--gl-muted)]">{subtitle}</p> : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {headerActions}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="تبديل المظهر"
              title={theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن'}
              className="hidden h-9 w-9 place-items-center rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] text-[var(--gl-ink)] transition-colors hover:bg-[var(--gl-subtle)] lg:grid"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {onRefresh ? (
              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                aria-label="تحديث البيانات"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-3 text-xs font-bold text-[var(--gl-ink)] transition-colors hover:bg-[var(--gl-subtle)] disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">تحديث</span>
              </button>
            ) : null}
          </div>
        </header>

        {/* Inline Toast Banner */}
        {toast ? (
          <div className="px-4 pt-4 sm:px-6 lg:px-8">
            <div
              role="status"
              style={{
                backgroundColor:
                  toast.type === 'error'
                    ? 'var(--gl-danger-bg)'
                    : toast.type === 'info'
                      ? 'var(--gl-info-bg)'
                      : 'var(--gl-success-bg)',
                color:
                  toast.type === 'error'
                    ? 'var(--gl-danger-fg)'
                    : toast.type === 'info'
                      ? 'var(--gl-info-fg)'
                      : 'var(--gl-success-fg)',
              }}
              className="flex items-start justify-between gap-3 rounded-xl border border-[var(--gl-border)] px-4 py-3 text-xs font-bold"
            >
              <div className="flex items-start gap-2.5">
                {toast.type === 'error' ? (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <span className="leading-6">{toast.message}</span>
              </div>
              {onDismissToast ? (
                <button
                  type="button"
                  onClick={onDismissToast}
                  className="shrink-0 rounded-md p-1 opacity-70 hover:opacity-100"
                  aria-label="إغلاق الإشعار"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        <section className="p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8 lg:pb-10">{children}</section>
      </main>

      {/* Mobile Bottom Quick Nav */}
      <nav
        aria-label="تنقل سريع"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[var(--gl-border)] bg-[var(--gl-surface)]/95 px-1 py-1.5 backdrop-blur lg:hidden"
      >
        {navItems.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.key;
          const inner = (
            <span
              className={`relative flex flex-col items-center gap-1 rounded-lg py-1.5 text-[10px] font-bold ${
                active ? 'text-[var(--gl-ink)]' : 'text-[var(--gl-muted)]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="max-w-full truncate px-0.5">{item.label.split(' ')[0]}</span>
              {item.badge && item.badge > 0 ? (
                <span
                  className="absolute left-2 top-0.5 h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: 'var(--gl-warn-dot)' }}
                />
              ) : null}
            </span>
          );
          if (onSelectTab && item.inMainTabs) {
            return (
              <button key={item.key} type="button" onClick={() => onSelectTab(item.inMainTabs!)}>
                {inner}
              </button>
            );
          }
          return (
            <Link key={item.key} href={item.href}>
              {inner}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
