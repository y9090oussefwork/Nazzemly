import { Suspense, type ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/session';
import DashboardShell, { type DashboardBootstrapData } from './dashboard-shell';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function DashboardShellFallback() {
  return (
    <main className="min-h-[100dvh] bg-[var(--gl-bg)] p-6">
      <div className="mx-auto max-w-7xl animate-pulse space-y-5">
        <div className="h-14 rounded-xl bg-[var(--gl-surface)]" />
        <div className="h-80 rounded-xl bg-[var(--gl-surface)]" />
      </div>
    </main>
  );
}

async function getDashboardBootstrap(): Promise<DashboardBootstrapData> {
  const session = await getSession();
  if (!session) redirect('/login');

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const renewalLimit = new Date(today);
  renewalLimit.setDate(renewalLimit.getDate() + 8);

  const [tenantRow, orders, payments, renewals, stock, switchStores] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: session.tenantId },
      select: { onboardingCompletedAt: true },
    }),
    prisma.order.count({
      where: {
        tenantId: session.tenantId,
        fulfillmentStatus: { in: ['pending', 'processing', 'waiting_customer_data'] },
      },
    }),
    prisma.paymentRequest.count({
      where: { tenantId: session.tenantId, status: 'pending' },
    }),
    prisma.subscription.count({
      where: {
        tenantId: session.tenantId,
        status: 'active',
        endDate: { gte: today, lt: renewalLimit },
      },
    }),
    prisma.servicePlan.count({
      where: {
        tenantId: session.tenantId,
        isActive: true,
        trackInventory: true,
        stockQuantity: { lte: 0 },
      },
    }),
    session.role === 'super_admin' && session.isImpersonating
      ? prisma.tenant.findMany({
          where: { id: { not: 'system_tenant' } },
          select: { id: true, storeName: true, saasStatus: true },
          orderBy: { storeName: 'asc' },
          take: 200,
        })
      : Promise.resolve([]),
  ]);

  return {
    user: {
      userId: session.userId,
      username: session.username,
      role: session.role,
      tenantId: session.tenantId,
      storeName: session.storeName,
      currency: session.currency,
      tenantStatus: session.tenantStatus,
      tenantExpiry: session.tenantExpiry ? session.tenantExpiry.toISOString() : null,
      isImpersonating: Boolean(session.isImpersonating),
    },
    onboardingCompleted: Boolean(tenantRow?.onboardingCompletedAt),
    navCounts: { orders, payments, renewals, stock },
    switchStores,
  };
}

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const bootstrap = await getDashboardBootstrap();
  return (
    <Suspense fallback={<DashboardShellFallback />}>
      <DashboardShell bootstrap={bootstrap}>{children}</DashboardShell>
    </Suspense>
  );
}
