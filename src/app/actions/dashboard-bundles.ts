'use server';

import { prisma } from '@/lib/prisma';
import { getActiveTenant } from '@/lib/tenant';
import { money } from '@/lib/money';
import { getDashboardAnalytics } from './dashboard-analytics';
import { getNotifications, getOperationsCenter } from './operations-center';
import { getPendingPayments } from './payments';
import { getMySaaSPayments, getSaaSBillingOverview } from './billing';
import { getCRMWorkspace } from './crm';
import { getTeamMembers } from './team';
import { getCustomers, getSettings, getSubscriptions } from './merchant';
import { getBotControlCenter } from './bot-admin';
import { getCatalog, getServiceInterests } from './catalog-actions';
import { getMerchantProfile } from './merchant-profile';
import { getOrders } from './order-fulfillment';

export async function getDashboardHomeBundle(period = 'thisMonth') {
  try {
    const { tenantId, currency } = await getActiveTenant('dashboard');

    const [analytics, operations, notificationResult, pendingPaymentsRes, recentSubscriptions, openTasks] =
      await Promise.all([
        getDashboardAnalytics(period),
        getOperationsCenter(),
        getNotifications(),
        getPendingPayments(),
        prisma.subscription.findMany({
          where: { tenantId },
          orderBy: { createdAt: 'desc' },
          take: 7,
          select: {
            id: true,
            status: true,
            startDate: true,
            endDate: true,
            sellingPrice: true,
            customer: { select: { id: true, name: true, phone: true } },
            service: { select: { id: true, name: true } },
          },
        }),
        prisma.task.findMany({
          where: { tenantId, status: { notIn: ['done', 'cancelled'] } },
          orderBy: [{ dueAt: 'asc' }, { createdAt: 'desc' }],
          take: 6,
          select: {
            id: true,
            title: true,
            status: true,
            priority: true,
            dueAt: true,
            customer: { select: { id: true, name: true } },
          },
        }),
      ]);

    return {
      success: true,
      currency,
      analytics: analytics.success ? analytics : null,
      attention: operations.success ? operations.attention : [],
      notifications: notificationResult.success ? notificationResult.notifications : [],
      payments: pendingPaymentsRes.success ? pendingPaymentsRes.requests : [],
      recentSubscriptions: recentSubscriptions.map((sub) => ({
        ...sub,
        sellingPrice: money(sub.sellingPrice),
      })),
      openTasks,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'تعذر تحميل بيانات لوحة التشغيل',
    };
  }
}

export async function getBillingPageBundle() {
  const [overviewRes, payRes] = await Promise.all([getSaaSBillingOverview(), getMySaaSPayments()]);
  return { overviewRes, payRes };
}

export async function getOperationsPageBundle() {
  const [crmRes, teamRes, customersRes, botRes] = await Promise.all([
    getCRMWorkspace(),
    getTeamMembers(),
    getCustomers({ pageSize: 100 }),
    getBotControlCenter(),
  ]);
  return { crmRes, teamRes, customersRes, botRes };
}

export async function getServicesPageBundle() {
  const [catalogData, interestData] = await Promise.all([getCatalog(), getServiceInterests()]);
  return { catalogData, interestData };
}

export async function getBotPageBundle() {
  const [settingsResult, centerResult, profile] = await Promise.all([
    getSettings(),
    getBotControlCenter(),
    getMerchantProfile(),
  ]);
  return { settingsResult, centerResult, profile };
}

export async function getOrdersPageBundle(params?: { status?: string; query?: string; queueOnly?: boolean }) {
  const [orders, subscriptionsRes] = await Promise.all([
    getOrders(params),
    getSubscriptions(),
  ]);
  return {
    orders,
    subscriptions: subscriptionsRes.success ? subscriptionsRes.subscriptions : [],
    subscriptionsError: subscriptionsRes.success ? null : (subscriptionsRes.error || 'تعذر تحميل الاشتراكات.'),
  };
}
