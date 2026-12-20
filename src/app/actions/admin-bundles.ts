'use server';

import { prisma } from '@/lib/prisma';
import { requireSuperAdmin } from '@/lib/session';
import { isEncryptionConfigured, tryDecryptOwnerCredential } from '@/lib/security';
import { isUnlimited } from '@/lib/plan-limits';
import { money } from '@/lib/money';
import {
  getMerchantOwnerProfile,
  getOwnerShellSummary,
  getPlans,
  getPlatformAuditLogs,
} from './superadmin';
import { getReferralAdminOverview } from './referrals';
import { getPlatformSupportTickets } from './support-actions';

/**
 * Single-roundtrip owner dashboard bundle.
 * Queries Tenant, SaaSPaymentRequest, and ReferralPayoutRequest ONCE instead of 2-3x.
 */
export async function getAdminHomeBundle() {
  try {
    await requireSuperAdmin();
    const now = new Date();
    const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

    const [
      merchantsRaw,
      plansRaw,
      paymentsRaw,
      referralRes,
      trialing,
      activeUsers,
      activeBots,
      unhealthyBots,
      paidRevenue,
      activePlatformSubs,
      churnedThisMonth,
      awaitingSupportTickets,
      totalCustomers,
      activeCustomerSubscriptions,
    ] = await Promise.all([
      prisma.tenant.findMany({
        where: { id: { not: 'system_tenant' } },
        select: {
          id: true,
          slug: true,
          storeName: true,
          currency: true,
          timezone: true,
          locale: true,
          saasBalance: true,
          saasPlan: true,
          saasStatus: true,
          saasExpiry: true,
          autoRenew: true,
          maxUsers: true,
          maxCustomers: true,
          createdAt: true,
          users: {
            select: {
              id: true,
              username: true,
              email: true,
              fullName: true,
              role: true,
              isActive: true,
              lastLoginAt: true,
              lockedUntil: true,
              failedLoginAttempts: true,
              ownerCredentialEncrypted: true,
            },
            orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
            take: 10,
          },
          botSettings: {
            select: {
              botUsername: true,
              tokenLast4: true,
              isActive: true,
              connectionStatus: true,
              lastHealthCheckAt: true,
              lastError: true,
            },
          },
          _count: { select: { customers: true, subscriptions: true, users: true, services: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 500,
      }),
      prisma.plan.findMany({
        orderBy: [{ priceMonthly: 'asc' }, { createdAt: 'asc' }],
        include: { _count: { select: { subscriptions: true } } },
      }),
      prisma.saaSPaymentRequest.findMany({
        select: {
          id: true,
          tenantId: true,
          amount: true,
          method: true,
          senderIdentifier: true,
          transactionId: true,
          status: true,
          notes: true,
          processedAt: true,
          createdAt: true,
          tenant: { select: { storeName: true, saasPlan: true, saasStatus: true } },
        },
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        take: 300,
      }),
      getReferralAdminOverview(),
      prisma.platformSubscription.count({ where: { status: 'trialing', currentPeriodEnd: { gt: now } } }),
      prisma.user.count({ where: { isActive: true, tenantId: { not: 'system_tenant' } } }),
      prisma.botSettings.count({ where: { isActive: true, connectionStatus: 'connected' } }),
      prisma.botSettings.count({
        where: {
          isActive: true,
          OR: [{ connectionStatus: { not: 'connected' } }, { lastError: { not: null } }],
        },
      }),
      prisma.platformInvoice.aggregate({ where: { status: 'paid' }, _sum: { amount: true } }),
      prisma.platformSubscription.findMany({
        where: { status: 'active', currentPeriodEnd: { gt: now } },
        select: { plan: { select: { priceMonthly: true } } },
      }),
      prisma.platformSubscription.count({
        where: { status: 'cancelled', canceledAt: { gte: monthStart } },
      }),
      prisma.supportTicket.count({ where: { status: { not: 'closed' }, lastReplyBy: 'merchant' } }),
      prisma.customer.count({ where: { tenantId: { not: 'system_tenant' }, deletedAt: null } }),
      prisma.subscription.count({ where: { tenantId: { not: 'system_tenant' }, status: 'active' } }),
    ]);

    const encryptionReady = isEncryptionConfigured();

    // Derive plan merchant counts and system stats from the SINGLE merchantsRaw query!
    const planCountMap = new Map<string, number>();
    let suspendedMerchants = 0;
    let expiredMerchants = 0;
    let activeMerchants = 0;
    const merchantsNearLimit: Array<{
      id: string;
      storeName: string;
      saasPlan: string;
      customers: number;
      maxCustomers: number;
      users: number;
      maxUsers: number;
    }> = [];
    const expiringSoon: Array<{
      id: string;
      storeName: string;
      saasPlan: string;
      saasExpiry: Date | null;
    }> = [];

    for (const t of merchantsRaw) {
      planCountMap.set(t.saasPlan, (planCountMap.get(t.saasPlan) || 0) + 1);
      if (t.saasStatus === 'suspended') suspendedMerchants += 1;
      if (
        t.saasStatus === 'expired' ||
        t.saasStatus === 'cancelled' ||
        (t.saasStatus === 'active' && t.saasExpiry && t.saasExpiry <= now)
      ) {
        expiredMerchants += 1;
      }
      if (t.saasStatus === 'active' && (!t.saasExpiry || t.saasExpiry > now)) {
        activeMerchants += 1;
        if (t.saasExpiry && t.saasExpiry <= in7Days) {
          expiringSoon.push({ id: t.id, storeName: t.storeName, saasPlan: t.saasPlan, saasExpiry: t.saasExpiry });
        }
      }
      const customerNear = !isUnlimited(t.maxCustomers) && t.maxCustomers > 0 && t._count.customers / t.maxCustomers >= 0.85;
      const userNear = !isUnlimited(t.maxUsers) && t.maxUsers > 0 && t._count.users / t.maxUsers >= 0.9;
      if (customerNear || userNear) {
        merchantsNearLimit.push({
          id: t.id,
          storeName: t.storeName,
          saasPlan: t.saasPlan,
          customers: t._count.customers,
          maxCustomers: t.maxCustomers,
          users: t._count.users,
          maxUsers: t.maxUsers,
        });
      }
    }

    const pendingRequests = paymentsRaw.filter((p) => p.status === 'pending').length;
    const pendingReferralPayouts = referralRes.success ? referralRes.payoutRequests.length : 0;
    const mrr = activePlatformSubs.reduce((sum, item) => sum + money(item.plan.priceMonthly), 0);
    const totalPlatformRevenue = money(paidRevenue._sum.amount);

    const merchants = merchantsRaw.map((tenant) => ({
      ...tenant,
      saasBalance: money(tenant.saasBalance),
      users: tenant.users.map(({ ownerCredentialEncrypted, ...user }) => ({
        ...user,
        hasSavedPassword: Boolean(ownerCredentialEncrypted),
        ownerPassword:
          user.role !== 'super_admin' ? tryDecryptOwnerCredential(ownerCredentialEncrypted) : null,
      })),
    }));

    const plans = plansRaw.map((plan) => ({
      ...plan,
      priceMonthly: money(plan.priceMonthly),
      priceYearly: plan.priceYearly ? money(plan.priceYearly) : null,
      merchantCount: planCountMap.get(plan.code) || 0,
      subscriptionCount: plan._count.subscriptions,
    }));

    const payments = paymentsRaw.map((item) => ({ ...item, amount: money(item.amount) }));

    return {
      success: true as const,
      encryptionReady,
      stats: {
        totalMerchants: merchantsRaw.length,
        activeMerchants,
        suspendedMerchants,
        expiredMerchants,
        trialing,
        pendingRequests,
        activeUsers,
        activeBots,
        unhealthyBots,
        totalPlatformRevenue,
        mrr,
        arr: mrr * 12,
        churnedThisMonth,
        awaitingSupportTickets,
        pendingReferralPayouts,
        totalCustomers,
        activeCustomerSubscriptions,
        encryptionReady,
        alerts: { merchantsNearLimit, expiringSoon },
      },
      merchants,
      plans,
      payments,
      referrals: referralRes.success ? referralRes : null,
    };
  } catch (error) {
    console.error('getAdminHomeBundle failed', error);
    return {
      success: false as const,
      error: error instanceof Error ? error.message : 'تعذر تحميل بيانات لوحة المالك',
    };
  }
}

export async function getAdminOperationsBundle() {
  const [planResult, auditResult, summaryRes] = await Promise.all([
    getPlans(),
    getPlatformAuditLogs(),
    getOwnerShellSummary(),
  ]);
  return { planResult, auditResult, summaryRes };
}

export async function getAdminSupportBundle() {
  const [ticketsResult, summaryRes] = await Promise.all([
    getPlatformSupportTickets(),
    getOwnerShellSummary(),
  ]);
  return { ticketsResult, summaryRes };
}

export async function getAdminMerchantProfileBundle(tenantId: string) {
  const [profileRes, summaryRes] = await Promise.all([
    getMerchantOwnerProfile(tenantId),
    getOwnerShellSummary(),
  ]);
  return { profileRes, summaryRes };
}
