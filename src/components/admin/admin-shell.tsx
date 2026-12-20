'use client';

import { ReactNode, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Coins,
  HandCoins,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  RefreshCw,
  ScrollText,
  ShieldCheck,
  Users,
  X,
  AlertCircle,
} from 'lucide-react';
import { logoutMerchant } from '@/app/actions/auth';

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
    badgeTone?: 'emerald' | 'amber' | 'rose';
    inMainTabs?: 'stats' | 'merchants' | 'plans' | 'payments' | 'referrals';
  }> = [
    { key: 'stats', label: 'نظرة عامة', icon: LayoutDashboard, href: '/admin?tab=stats', inMainTabs: 'stats' },
    {
      key: 'merchants',
      label: 'التجار وبيانات الدخول',
      icon: Users,
      href: '/admin?tab=merchants',
      badge: badges?.merchantsAtLimit,
      badgeTone: 'amber',
      inMainTabs: 'merchants',
    },
    { key: 'plans', label: 'الباقات والأسعار', icon: Layers, href: '/admin?tab=plans', inMainTabs: 'plans' },
    {
      key: 'payments',
      label: 'طلبات شحن التجار',
      icon: Coins,
      href: '/admin?tab=payments',
      badge: badges?.pendingPayments,
      badgeTone: 'emerald',
      inMainTabs: 'payments',
    },
    {
      key: 'referrals',
      label: 'الإحالات والأرباح',
      icon: HandCoins,
      href: '/admin?tab=referrals',
      badge: badges?.pendingReferralPayouts,
      badgeTone: 'amber',
      inMainTabs: 'referrals',
    },
    {
      key: 'support',
      label: 'دعم التجار',
      icon: LifeBuoy,
      href: '/admin/support',
      badge: badges?.awaitingSupportTickets,
      badgeTone: 'rose',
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
    const badgeClass =
      item.badgeTone === 'rose'
        ? 'bg-rose-400/20 text-rose-200 border border-rose-400/30'
        : item.badgeTone === 'amber'
          ? 'bg-amber-400/20 text-amber-200 border border-amber-400/30'
          : 'bg-emerald-400/20 text-emerald-200 border border-emerald-400/30';

    const className = `group flex w-full items-center gap-3 rounded-xl px-3.5 ${
      compact ? 'min-h-12 text-sm' : 'min-h-11 text-xs'
    } font-bold transition-colors ${
      active
        ? 'bg-emerald-400 text-[#062116] shadow-sm'
        : 'text-zinc-300 hover:bg-white/[0.05] hover:text-white'
    }`;

    const content = (
      <>
        <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#062116]' : 'text-emerald-300/80 group-hover:text-emerald-300'}`} />
        <span className="truncate">{item.label}</span>
        {item.badge && item.badge > 0 ? (
          <span
            className={`mr-auto rounded-full px-2 py-0.5 text-[10px] font-black tabular-nums ${
              active ? 'bg-[#062116]/15 text-[#062116]' : badgeClass
            }`}
          >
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
    <div className="min-h-dvh bg-[#07110e] text-zinc-100 lg:flex" dir="rtl">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 flex-col border-l border-white/10 bg-[#0b1612] p-5 lg:flex">
        <div className="mb-6 flex items-center gap-3 border-b border-white/10 pb-5">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-400 text-[#062116]">
            <ShieldCheck className="h-5 w-5" strokeWidth={2.5} />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-black tracking-tight text-white">Nazzemly — نظّملي</p>
            <p className="mt-0.5 text-[11px] font-bold text-emerald-300/80">لوحة تحكم مالك المنصة</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
          {navItems.map((item) => renderNavItem(item))}
        </nav>

        <div className="mt-5 flex items-center gap-3 rounded-xl border border-white/10 bg-[#07110e] p-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-emerald-400/15 text-xs font-black text-emerald-300">
            {(username || 'SA').slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-black text-white" dir="ltr">
              {username || 'super_admin'}
            </p>
            <p className="text-[10px] font-bold text-zinc-400">مالك المنصة</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="تسجيل الخروج"
            aria-label="تسجيل الخروج"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 text-zinc-400 transition-colors hover:border-rose-400/40 hover:bg-rose-400/10 hover:text-rose-200"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="sticky top-0 z-40 flex min-h-16 items-center justify-between border-b border-white/10 bg-[#0b1612]/95 px-4 backdrop-blur lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-emerald-400 text-[#062116]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-black text-white">Nazzemly — نظّملي</p>
            <p className="truncate text-[11px] font-bold text-emerald-300">لوحة مالك المنصة</p>
          </div>
        </div>
        <button
          type="button"
          aria-label="فتح القائمة"
          aria-expanded={mobileMenuOpen}
          onClick={() => setMobileMenuOpen((open) => !open)}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-white/10 bg-[#07110e] text-white"
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>

      {/* Mobile Slide Drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="إغلاق القائمة"
            onClick={() => setMobileMenuOpen(false)}
            className="absolute inset-0 bg-black/70"
          />
          <aside className="absolute inset-y-0 right-0 flex w-[min(20rem,86vw)] flex-col border-l border-white/10 bg-[#0b1612] p-5 shadow-2xl">
            <div className="mb-5 flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <p className="text-sm font-black text-white">{username || 'المالك'}</p>
                <p className="text-xs font-bold text-emerald-300">مالك المنصة</p>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-zinc-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-1.5 overflow-y-auto">
              {navItems.map((item) => renderNavItem(item, true))}
            </nav>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-4 flex min-h-11 items-center justify-center gap-2 rounded-xl border border-rose-400/30 bg-rose-400/10 text-sm font-black text-rose-200"
            >
              <LogOut className="h-4 w-4" />
              تسجيل الخروج
            </button>
          </aside>
        </div>
      ) : null}

      {/* Main Content Area */}
      <main className="min-w-0 flex-1">
        <header className="sticky top-16 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#07110e]/95 px-4 py-4 backdrop-blur sm:px-6 lg:static lg:px-8">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-black tracking-tight text-white sm:text-xl">{title}</h1>
            {subtitle ? <p className="mt-0.5 text-xs font-semibold text-zinc-400">{subtitle}</p> : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {headerActions}
            {onRefresh ? (
              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                aria-label="تحديث البيانات"
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/10 bg-[#0b1612] px-3 text-xs font-bold text-zinc-200 transition-colors hover:border-emerald-300/40 hover:text-white disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-emerald-300' : ''}`} />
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
              className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-bold ${
                toast.type === 'error'
                  ? 'border-rose-400/35 bg-rose-400/10 text-rose-100'
                  : toast.type === 'info'
                    ? 'border-sky-400/35 bg-sky-400/10 text-sky-100'
                    : 'border-emerald-400/35 bg-emerald-400/10 text-emerald-100'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {toast.type === 'error' ? (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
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
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-white/10 bg-[#0b1612]/95 px-1 py-1.5 backdrop-blur lg:hidden"
      >
        {navItems.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.key;
          const inner = (
            <span className={`relative flex flex-col items-center gap-1 rounded-lg py-1.5 text-[10px] font-bold ${active ? 'text-emerald-300' : 'text-zinc-400'}`}>
              <Icon className="h-4 w-4" />
              <span className="truncate max-w-full px-0.5">{item.label.split(' ')[0]}</span>
              {item.badge && item.badge > 0 ? (
                <span className="absolute top-0.5 left-2 h-2 w-2 rounded-full bg-emerald-400" />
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
