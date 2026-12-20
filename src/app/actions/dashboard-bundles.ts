'use server';

import { prisma } from '@/lib/prisma';
import { getActiveTenant } from '@/lib/tenant';
import { money } from '@/lib/money';
import { expireDueSubscriptions } from '@/lib/subscription-lifecycle';
import { getDashboardAnalytics } from './dashboard-analytics';
import { getNotifications } from './operations-center';
import { getPendingPayments } from './payments';
import { getMySaaSPayments, getSaaSBillingOverview } from './billing';
import { getCRMWorkspace } from './crm';
import { getTeamMembers } from './team';
import {
  getAdvertising,
  getCustomers,
  getDashboardStats,
  getExpenses,
  getServices,
  getSettings,
  getSubscriptions,
} from './merchant';
import { getBotControlCenter } from './bot-admin';
import { getCatalog, getServiceInterests } from './catalog-actions';
import { getOrders } from './order-fulfillment';

export async function getDashboardHomeBundle(period = 'thisMonth') {
  try {
    const { tenantId, currency } = await getActiveTenant('dashboard');
    await expireDueSubscriptions(tenantId);
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    // Zero duplicate queries: derive attention items from analytics + pendingPayments + overdueTasks
    const [analytics, notificationResult, pendingPaymentsRes, overdueTasks, recentSubscriptions, openTasks] =
      await Promise.all([
        getDashboardAnalytics(period),
        getNotifications(),
        getPendingPayments(),
        prisma.task.count({ where: { tenantId, status: { not: 'done' }, dueAt: { lt: todayStart } } }),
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

    const pendingPayments = pendingPaymentsRes.success ? pendingPaymentsRes.requests : [];
    const metrics = analytics.success ? analytics.metrics : null;
    const attention = [
      { key: 'payments', count: pendingPayments.length, label: 'طلبات شحن بانتظار الاعتماد', href: '/dashboard?screen=requests', tone: 'emerald' },
      { key: 'orders', count: metrics?.openOrders ?? 0, label: 'طلبات تحتاج تنفيذًا', href: '/dashboard/orders', tone: 'violet' },
      { key: 'renewals', count: metrics?.expiring ?? 0, label: 'تجديدات خلال 7 أيام', href: '/dashboard/renewals', tone: 'amber' },
      { key: 'tasks', count: overdueTasks, label: 'مهام متأخرة', href: '/dashboard/operations?tab=crm', tone: 'rose' },
      { key: 'stock', count: metrics?.lowStock ?? 0, label: 'خطط نفد مخزونها', href: '/dashboard/services', tone: 'orange' },
    ].filter((item) => item.count > 0);

    return {
      success: true,
      currency,
      analytics: analytics.success ? analytics : null,
      attention,
      notifications: notificationResult.success ? notificationResult.notifications : [],
      payments: pendingPayments,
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
  // Single pass over Tenant + BotSettings + linked customers count (eliminates 3x duplicate tenant/botSettings queries)
  try {
    const { tenantId } = await getActiveTenant('bot', { allowInactiveTenant: true });
    const [tenant, linkedCustomers] = await Promise.all([
      prisma.tenant.findUnique({
        where: { id: tenantId },
        select: {
          id: true,
          storeName: true,
          currency: true,
          botSettings: {
            select: {
              tokenLast4: true,
              botUsername: true,
              welcomeMsg: true,
              supportMessage: true,
              isActive: true,
              connectionStatus: true,
              lastHealthCheckAt: true,
              lastError: true,
              channelChatId: true,
              channelUrl: true,
              requireChannelJoin: true,
              autoPostServices: true,
              autoPostRestocks: true,
            },
          },
        },
      }),
      prisma.customer.count({ where: { tenantId, deletedAt: null, tgId: { not: null } } }),
    ]);

    return {
      settingsResult: tenant
        ? { success: true as const, tenant }
        : { success: false as const, error: 'تعذر تحميل إعدادات المتجر.', tenant: null },
      centerResult: {
        success: true as const,
        metrics: { linkedCustomers },
      },
      profile: {
        botSettings: tenant?.botSettings ?? null,
      },
    };
  } catch (error) {
    return {
      settingsResult: {
        success: false as const,
        error: error instanceof Error ? error.message : 'تعذر تحميل إعدادات البوت.',
        tenant: null,
      },
      centerResult: { success: false as const, metrics: { linkedCustomers: 0 } },
      profile: { botSettings: null },
    };
  }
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

export async function getManagePageBundle() {
  const [statsRes, custRes, srvRes, subRes, expRes, adRes, setRes, payRes] = await Promise.all([
    getDashboardStats(),
    getCustomers(),
    getServices(),
    getSubscriptions(),
    getExpenses(),
    getAdvertising(),
    getSettings(),
    getPendingPayments(),
  ]);
  return { statsRes, custRes, srvRes, subRes, expRes, adRes, setRes, payRes };
}
