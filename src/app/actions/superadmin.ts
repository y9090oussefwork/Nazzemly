'use server';

import { revalidatePath } from 'next/cache';
import { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import {
  clearImpersonatedTenantCookie,
  requireSuperAdmin,
  revokeAllUserSessions,
  setImpersonatedTenantCookie,
} from '@/lib/session';
import {
  hashPassword,
  isEncryptionConfigured,
  tryDecryptOwnerCredential,
  tryEncryptOwnerCredential,
} from '@/lib/security';
import { money, requirePositiveMoney } from '@/lib/money';
import { cleanText, dateValue, normalizeUsername, oneOf, optionalText } from '@/lib/validation';
import { writeAuditLog } from '@/lib/audit';
import { attachReferralCode, ensureReferralProgram } from '@/lib/referrals';
import { isUnlimited, UNLIMITED_LIMIT } from '@/lib/plan-limits';

const TENANT_STATUSES = ['active', 'suspended', 'expired', 'cancelled'] as const;
const DEFAULT_PERMISSIONS = [
  'dashboard',
  'customers',
  'customers.write',
  'customers.delete',
  'deals',
  'tasks',
  'team',
  'services',
  'subscriptions',
  'payments',
  'expenses',
  'advertising',
  'bot',
  'billing',
  'settings',
  'audit',
];

function safeError(error: unknown, fallback: string) {
  console.error(fallback, error);
  return error instanceof Error ? error.message : fallback;
}

function slugify(value: string) {
  const base = value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9؀-ۿ]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
  return base || 'store';
}

async function uniqueSlug(storeName: string) {
  const base = slugify(storeName);
  for (let index = 0; index < 100; index += 1) {
    const candidate = index === 0 ? base : `${base}-${index + 1}`;
    const exists = await prisma.tenant.findUnique({ where: { slug: candidate }, select: { id: true } });
    if (!exists) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}

function normalizeLimit(raw: number, min: number, max: number): number {
  const value = Math.trunc(Number(raw));
  if (!Number.isFinite(value)) return min;
  if (value < 0) return UNLIMITED_LIMIT;
  return Math.min(Math.max(value, min), max);
}

function parseNonNegativeMoney(value: unknown, field: string): number {
  const parsed = money(value as never);
  if (parsed < 0 || parsed > 100_000_000) {
    throw new Error(`${field} يجب أن يكون 0 أو قيمة موجبة صالحة`);
  }
  return parsed;
}

export async function getOwnerShellSummary() {
  try {
    await requireSuperAdmin();
    const [pendingPayments, awaitingSupportTickets, pendingReferralPayouts, tenants] = await Promise.all([
      prisma.saaSPaymentRequest.count({ where: { status: 'pending' } }),
      prisma.supportTicket.count({ where: { status: { not: 'closed' }, lastReplyBy: 'merchant' } }),
      prisma.referralPayoutRequest.count({ where: { status: 'pending' } }),
      prisma.tenant.findMany({
        where: { id: { not: 'system_tenant' }, saasStatus: 'active' },
        select: { maxCustomers: true, _count: { select: { customers: true } } },
      }),
    ]);

    const merchantsAtLimit = tenants.filter(
      (t) => !isUnlimited(t.maxCustomers) && t.maxCustomers > 0 && t._count.customers >= t.maxCustomers,
    ).length;

    return {
      success: true,
      summary: {
        pendingPayments,
        awaitingSupportTickets,
        pendingReferralPayouts,
        merchantsAtLimit,
        encryptionReady: isEncryptionConfigured(),
      },
    };
  } catch (error) {
    return {
      success: false,
      error: safeError(error, 'تعذر تحميل ملخص لوحة المالك'),
      summary: {
        pendingPayments: 0,
        awaitingSupportTickets: 0,
        pendingReferralPayouts: 0,
        merchantsAtLimit: 0,
        encryptionReady: false,
      },
    };
  }
}

export async function getSystemStats() {
  try {
    await requireSuperAdmin();
    const now = new Date();
    const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

    const [
      allTenants,
      trialing,
      pendingRequests,
      activeUsers,
      activeBots,
      unhealthyBots,
      paidRevenue,
      activeSubscriptions,
      churnedThisMonth,
      awaitingSupportTickets,
      pendingReferralPayouts,
      totalCustomers,
      activeCustomerSubscriptions,
    ] = await Promise.all([
      prisma.tenant.findMany({
        where: { id: { not: 'system_tenant' } },
        select: {
          id: true,
          storeName: true,
          saasPlan: true,
          saasStatus: true,
          saasExpiry: true,
          maxCustomers: true,
          maxUsers: true,
          _count: { select: { customers: true, users: true, subscriptions: true } },
        },
      }),
      prisma.platformSubscription.count({ where: { status: 'trialing', currentPeriodEnd: { gt: now } } }),
      prisma.saaSPaymentRequest.count({ where: { status: 'pending' } }),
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
      prisma.referralPayoutRequest.count({ where: { status: 'pending' } }),
      prisma.customer.count({ where: { tenantId: { not: 'system_tenant' }, deletedAt: null } }),
      prisma.subscription.count({ where: { tenantId: { not: 'system_tenant' }, status: 'active' } }),
    ]);

    const totalMerchants = allTenants.length;
    const suspendedMerchants = allTenants.filter((t) => t.saasStatus === 'suspended').length;
    const expiredMerchants = allTenants.filter(
      (t) =>
        t.saasStatus === 'expired' ||
        t.saasStatus === 'cancelled' ||
        (t.saasStatus === 'active' && t.saasExpiry && t.saasExpiry <= now),
    ).length;
    const activeMerchants = allTenants.filter(
      (t) => t.saasStatus === 'active' && (!t.saasExpiry || t.saasExpiry > now),
    ).length;

    const merchantsNearLimit = allTenants
      .filter((t) => {
        const customerNear = !isUnlimited(t.maxCustomers) && t.maxCustomers > 0 && t._count.customers / t.maxCustomers >= 0.85;
        const userNear = !isUnlimited(t.maxUsers) && t.maxUsers > 0 && t._count.users / t.maxUsers >= 0.9;
        return customerNear || userNear;
      })
      .map((t) => ({
        id: t.id,
        storeName: t.storeName,
        saasPlan: t.saasPlan,
        customers: t._count.customers,
        maxCustomers: t.maxCustomers,
        users: t._count.users,
        maxUsers: t.maxUsers,
      }));

    const expiringSoon = allTenants
      .filter((t) => t.saasStatus === 'active' && t.saasExpiry && t.saasExpiry > now && t.saasExpiry <= in7Days)
      .map((t) => ({
        id: t.id,
        storeName: t.storeName,
        saasPlan: t.saasPlan,
        saasExpiry: t.saasExpiry,
      }));

    const mrr = activeSubscriptions.reduce((sum, item) => sum + money(item.plan.priceMonthly), 0);
    const totalPlatformRevenue = money(paidRevenue._sum.amount);
    return {
      success: true,
      stats: {
        totalMerchants,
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
        encryptionReady: isEncryptionConfigured(),
        alerts: {
          merchantsNearLimit,
          expiringSoon,
        },
      },
    };
  } catch (error) {
    return { success: false, error: safeError(error, 'تعذر تحميل مؤشرات المنصة') };
  }
}

export async function getMerchants(searchInput = '') {
  try {
    await requireSuperAdmin();
    const search = searchInput.trim().slice(0, 100);
    const merchants = await prisma.tenant.findMany({
      where: {
        id: { not: 'system_tenant' },
        ...(search
          ? {
              OR: [
                { storeName: { contains: search, mode: 'insensitive' } },
                { slug: { contains: search, mode: 'insensitive' } },
                { users: { some: { username: { contains: search, mode: 'insensitive' } } } },
              ],
            }
          : {}),
      },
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
    });
    return {
      success: true,
      encryptionReady: isEncryptionConfigured(),
      merchants: merchants.map((tenant) => ({
        ...tenant,
        saasBalance: money(tenant.saasBalance),
        users: tenant.users.map(({ ownerCredentialEncrypted, ...user }) => ({
          ...user,
          hasSavedPassword: Boolean(ownerCredentialEncrypted),
          ownerPassword:
            user.role !== 'super_admin' ? tryDecryptOwnerCredential(ownerCredentialEncrypted) : null,
        })),
      })),
    };
  } catch (error) {
    return {
      success: false,
      error: safeError(error, 'تعذر تحميل المتاجر'),
      encryptionReady: isEncryptionConfigured(),
      merchants: [],
    };
  }
}

export async function getMerchantOwnerProfile(tenantIdInput: string) {
  try {
    await requireSuperAdmin();
    const tenantId = cleanText(tenantIdInput, 'التاجر', 5, 100);
    const [merchant, invoices, paymentRequests, recentCustomers, recentSubscriptions, auditLogs, plans] =
      await Promise.all([
        prisma.tenant.findUnique({
          where: { id: tenantId },
          select: {
            id: true,
            slug: true,
            storeName: true,
            currency: true,
            timezone: true,
            locale: true,
            businessType: true,
            businessDescription: true,
            websiteUrl: true,
            createdAt: true,
            saasPlan: true,
            saasStatus: true,
            saasExpiry: true,
            saasBalance: true,
            autoRenew: true,
            maxUsers: true,
            maxCustomers: true,
            users: {
              select: {
                id: true,
                username: true,
                fullName: true,
                email: true,
                role: true,
                isActive: true,
                lastLoginAt: true,
                lockedUntil: true,
                failedLoginAttempts: true,
                createdAt: true,
                ownerCredentialEncrypted: true,
              },
              orderBy: { createdAt: 'asc' },
            },
            contacts: {
              select: { type: true, label: true, value: true, isPrimary: true, showInBot: true },
              orderBy: { sortOrder: 'asc' },
            },
            paymentMethods: {
              select: { type: true, label: true, accountIdentifier: true, isActive: true, showInBot: true },
              orderBy: { sortOrder: 'asc' },
            },
            botSettings: {
              select: {
                botUsername: true,
                botName: true,
                tokenLast4: true,
                isActive: true,
                connectionStatus: true,
                lastWebhookAt: true,
                lastHealthCheckAt: true,
                lastError: true,
              },
            },
            referralProgram: {
              select: {
                code: true,
                isActive: true,
                commissionRate: true,
                availableBalance: true,
                pendingBalance: true,
                totalEarned: true,
                totalRedeemed: true,
                totalPaidOut: true,
                _count: { select: { attributions: true, payoutRequests: true } },
              },
            },
            _count: {
              select: {
                customers: true,
                subscriptions: true,
                orders: true,
                services: true,
                supportTickets: true,
                warrantyCases: true,
                users: true,
              },
            },
          },
        }),
        prisma.platformInvoice.findMany({
          where: { tenantId },
          select: { id: true, number: true, amount: true, currency: true, status: true, dueAt: true, paidAt: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
          take: 30,
        }),
        prisma.saaSPaymentRequest.findMany({
          where: { tenantId },
          select: { id: true, amount: true, method: true, senderIdentifier: true, status: true, notes: true, processedAt: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
          take: 30,
        }),
        prisma.customer.findMany({
          where: { tenantId, deletedAt: null },
          select: { id: true, name: true, phone: true, stage: true, walletBalance: true, lastContactAt: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
          take: 20,
        }),
        prisma.subscription.findMany({
          where: { tenantId },
          select: {
            id: true,
            status: true,
            startDate: true,
            endDate: true,
            sellingPrice: true,
            customer: { select: { name: true } },
            service: { select: { name: true } },
            servicePlan: { select: { name: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 30,
        }),
        prisma.auditLog.findMany({
          where: { tenantId },
          select: {
            id: true,
            action: true,
            entityType: true,
            entityId: true,
            metadata: true,
            createdAt: true,
            user: { select: { username: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 50,
        }),
        prisma.plan.findMany({ orderBy: { priceMonthly: 'asc' } }),
      ]);
    if (!merchant) throw new Error('التاجر غير موجود');
    return {
      success: true,
      encryptionReady: isEncryptionConfigured(),
      merchant: {
        ...merchant,
        saasBalance: money(merchant.saasBalance),
        users: merchant.users.map(({ ownerCredentialEncrypted, ...user }) => ({
          ...user,
          hasSavedPassword: Boolean(ownerCredentialEncrypted),
          ownerPassword:
            user.role !== 'super_admin' ? tryDecryptOwnerCredential(ownerCredentialEncrypted) : null,
        })),
        referralProgram: merchant.referralProgram
          ? {
              ...merchant.referralProgram,
              commissionRate: money(merchant.referralProgram.commissionRate),
              availableBalance: money(merchant.referralProgram.availableBalance),
              pendingBalance: money(merchant.referralProgram.pendingBalance),
              totalEarned: money(merchant.referralProgram.totalEarned),
              totalRedeemed: money(merchant.referralProgram.totalRedeemed),
              totalPaidOut: money(merchant.referralProgram.totalPaidOut),
            }
          : null,
      },
      plans: plans.map((plan) => ({
        ...plan,
        priceMonthly: money(plan.priceMonthly),
        priceYearly: plan.priceYearly ? money(plan.priceYearly) : null,
      })),
      invoices: invoices.map((item) => ({ ...item, amount: money(item.amount) })),
      paymentRequests: paymentRequests.map((item) => ({ ...item, amount: money(item.amount) })),
      customers: recentCustomers.map((item) => ({ ...item, walletBalance: money(item.walletBalance) })),
      subscriptions: recentSubscriptions.map((item) => ({ ...item, sellingPrice: money(item.sellingPrice) })),
      auditLogs,
    };
  } catch (error) {
    return { success: false, error: safeError(error, 'تعذر تحميل ملف التاجر') };
  }
}

export async function createMerchant(data: {
  storeName: string;
  usernameInput: string;
  passwordInput: string;
  email?: string;
  planCode?: string;
  trialDays?: number;
  referralCode?: string;
}) {
  try {
    const owner = await requireSuperAdmin();
    const storeName = cleanText(data.storeName, 'اسم النشاط', 2, 100);
    const username = normalizeUsername(data.usernameInput);
    const password = cleanText(data.passwordInput, 'كلمة المرور', 10, 200);
    if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
      throw new Error('كلمة المرور يجب أن تحتوي على حروف وأرقام');
    }
    const planCode = optionalText(data.planCode, 50) ?? 'basic';
    const trialDays = Math.min(Math.max(Math.trunc(Number(data.trialDays ?? 14)), 1), 3650);
    const slug = await uniqueSlug(storeName);

    const existing = await prisma.user.findUnique({ where: { username }, select: { id: true } });
    if (existing) throw new Error('اسم المستخدم مستخدم بالفعل');

    const plan =
      (await prisma.plan.findFirst({ where: { code: planCode } })) ||
      (await prisma.plan.findFirst({ where: { isActive: true }, orderBy: { priceMonthly: 'asc' } }));
    if (!plan) throw new Error('الباقة المختارة غير متاحة');

    const now = new Date();
    const expiry = new Date(now);
    expiry.setUTCDate(expiry.getUTCDate() + trialDays);
    const passwordHash = await hashPassword(password);
    const encryptedCredential = tryEncryptOwnerCredential(password);

    const result = await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          slug,
          storeName,
          currency: 'EGP',
          timezone: 'Africa/Cairo',
          locale: 'ar',
          saasPlan: plan.code,
          saasStatus: 'active',
          saasExpiry: expiry,
          maxUsers: plan.maxUsers,
          maxCustomers: plan.maxCustomers,
          botSettings: {
            create: {
              botName: storeName,
              connectionStatus: 'disconnected',
              welcomeMsg: `مرحباً بك في ${storeName}`,
            },
          },
        },
      });
      const user = await tx.user.create({
        data: {
          tenantId: tenant.id,
          username,
          email: optionalText(data.email, 254),
          password: passwordHash,
          ownerCredentialEncrypted: encryptedCredential,
          role: 'admin',
          permissions: DEFAULT_PERMISSIONS,
          isActive: true,
        },
        select: { id: true, username: true },
      });
      await tx.platformSubscription.create({
        data: {
          tenantId: tenant.id,
          planId: plan.id,
          status: 'trialing',
          startsAt: now,
          currentPeriodStart: now,
          currentPeriodEnd: expiry,
        },
      });
      await ensureReferralProgram(tx, tenant.id);
      const attribution = await attachReferralCode(tx, {
        referredTenantId: tenant.id,
        code: optionalText(data.referralCode, 32),
      });
      return { tenant, user, attribution };
    });

    await writeAuditLog({
      tenantId: result.tenant.id,
      userId: owner.userId,
      action: 'tenant.created',
      entityType: 'Tenant',
      entityId: result.tenant.id,
      metadata: {
        plan: plan.code,
        trialDays,
        adminUsername: result.user.username,
        referred: Boolean(result.attribution),
      },
    });
    revalidatePath('/admin');
    return {
      success: true,
      tenant: {
        id: result.tenant.id,
        slug: result.tenant.slug,
        storeName: result.tenant.storeName,
        saasPlan: result.tenant.saasPlan,
        saasStatus: result.tenant.saasStatus,
        saasExpiry: result.tenant.saasExpiry,
      },
      credentials: {
        storeName: result.tenant.storeName,
        username: result.user.username,
        password,
        savedEncrypted: Boolean(encryptedCredential),
      },
    };
  } catch (error) {
    return { success: false, error: safeError(error, 'تعذر إنشاء المتجر') };
  }
}

export async function updateMerchantSaaS(
  tenantIdInput: string,
  data: {
    plan: string;
    status: string;
    expiry: string;
    balance: number;
    maxUsers?: number;
    maxCustomers?: number;
    useCustomLimits?: boolean;
    storeName?: string;
    autoRenew?: boolean;
  },
) {
  try {
    const owner = await requireSuperAdmin();
    const tenantId = cleanText(tenantIdInput, 'المتجر', 5, 100);
    const status = oneOf(data.status, TENANT_STATUSES, 'الحالة');
    const planCode = cleanText(data.plan, 'الباقة', 2, 50);
    const expiry = data.expiry ? dateValue(data.expiry, 'تاريخ الانتهاء') : null;
    const balance = new Prisma.Decimal(Math.max(0, Number(data.balance) || 0).toFixed(2));
    const plan = await prisma.plan.findUnique({ where: { code: planCode } });
    if (!plan) throw new Error('الباقة غير موجودة');

    const maxUsers =
      data.useCustomLimits && data.maxUsers !== undefined
        ? normalizeLimit(data.maxUsers, 1, 10_000)
        : plan.maxUsers;
    const maxCustomers =
      data.useCustomLimits && data.maxCustomers !== undefined
        ? normalizeLimit(data.maxCustomers, 1, 10_000_000)
        : plan.maxCustomers;

    const updated = await prisma.tenant.update({
      where: { id: tenantId },
      data: {
        ...(data.storeName?.trim() ? { storeName: cleanText(data.storeName, 'اسم المتجر', 2, 100) } : {}),
        ...(typeof data.autoRenew === 'boolean' ? { autoRenew: data.autoRenew } : {}),
        saasPlan: plan.code,
        saasStatus: status,
        saasExpiry: expiry,
        saasBalance: balance,
        maxUsers,
        maxCustomers,
      },
      select: {
        id: true,
        storeName: true,
        saasPlan: true,
        saasStatus: true,
        saasExpiry: true,
        saasBalance: true,
        maxUsers: true,
        maxCustomers: true,
      },
    });
    await writeAuditLog({
      tenantId,
      userId: owner.userId,
      action: 'tenant.subscription_updated',
      entityType: 'Tenant',
      entityId: tenantId,
      metadata: {
        plan: plan.code,
        status,
        expiry,
        balance: money(balance),
        maxUsers,
        maxCustomers,
      },
    });
    revalidatePath('/admin');
    revalidatePath(`/admin/merchants/${tenantId}`);
    return { success: true, tenant: { ...updated, saasBalance: money(updated.saasBalance) } };
  } catch (error) {
    return { success: false, error: safeError(error, 'تعذر تحديث اشتراك المتجر') };
  }
}

export async function resetMerchantUserPassword(userIdInput: string, newPasswordInput: string) {
  try {
    const owner = await requireSuperAdmin();
    const userId = cleanText(userIdInput, 'حساب التاجر', 5, 100);
    const newPassword = cleanText(newPasswordInput, 'كلمة المرور الجديدة', 10, 200);
    if (!/[a-zA-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      throw new Error('كلمة المرور يجب أن تحتوي على حروف وأرقام وطولها 10 أحرف على الأقل');
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        tenantId: true,
        username: true,
        role: true,
        tenant: { select: { storeName: true } },
      },
    });
    if (!user || user.role === 'super_admin' || user.tenantId === 'system_tenant') {
      throw new Error('حساب التاجر غير موجود');
    }

    const encryptedCredential = tryEncryptOwnerCredential(newPassword);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        password: await hashPassword(newPassword),
        ownerCredentialEncrypted: encryptedCredential,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });
    await revokeAllUserSessions(user.id);
    await writeAuditLog({
      tenantId: user.tenantId,
      userId: owner.userId,
      action: 'user.password_reset_by_owner',
      entityType: 'User',
      entityId: user.id,
      metadata: { username: user.username, savedEncrypted: Boolean(encryptedCredential) },
    });
    revalidatePath('/admin');
    revalidatePath(`/admin/merchants/${user.tenantId}`);
    return {
      success: true,
      credentials: {
        storeName: user.tenant.storeName,
        username: user.username,
        password: newPassword,
        savedEncrypted: Boolean(encryptedCredential),
      },
    };
  } catch (error) {
    return { success: false, error: safeError(error, 'تعذر إعادة تعيين كلمة مرور التاجر') };
  }
}

export async function unlockMerchantUser(userIdInput: string) {
  try {
    const owner = await requireSuperAdmin();
    const userId = cleanText(userIdInput, 'حساب التاجر', 5, 100);
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, tenantId: true, username: true, role: true },
    });
    if (!user || user.role === 'super_admin' || user.tenantId === 'system_tenant') {
      throw new Error('حساب التاجر غير موجود');
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });
    await writeAuditLog({
      tenantId: user.tenantId,
      userId: owner.userId,
      action: 'user.unlocked_by_owner',
      entityType: 'User',
      entityId: user.id,
      metadata: { username: user.username },
    });
    revalidatePath('/admin');
    revalidatePath(`/admin/merchants/${user.tenantId}`);
    return { success: true };
  } catch (error) {
    return { success: false, error: safeError(error, 'تعذر فك قفل الحساب') };
  }
}

export async function toggleMerchantUserActive(userIdInput: string, isActive: boolean) {
  try {
    const owner = await requireSuperAdmin();
    const userId = cleanText(userIdInput, 'حساب التاجر', 5, 100);
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, tenantId: true, username: true, role: true },
    });
    if (!user || user.role === 'super_admin' || user.tenantId === 'system_tenant') {
      throw new Error('حساب التاجر غير موجود');
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { isActive: Boolean(isActive) },
    });
    if (!isActive) {
      await revokeAllUserSessions(user.id);
    }
    await writeAuditLog({
      tenantId: user.tenantId,
      userId: owner.userId,
      action: 'user.status_updated_by_owner',
      entityType: 'User',
      entityId: user.id,
      metadata: { username: user.username, isActive: Boolean(isActive) },
    });
    revalidatePath('/admin');
    revalidatePath(`/admin/merchants/${user.tenantId}`);
    return { success: true };
  } catch (error) {
    return { success: false, error: safeError(error, 'تعذر تحديث حالة الحساب') };
  }
}

export async function getSaaSPayments() {
  try {
    await requireSuperAdmin();
    const requests = await prisma.saaSPaymentRequest.findMany({
      select: {
        id: true,
        amount: true,
        method: true,
        senderIdentifier: true,
        transactionId: true,
        status: true,
        notes: true,
        processedAt: true,
        createdAt: true,
        tenant: { select: { id: true, storeName: true, slug: true, saasBalance: true } },
        approvedBy: { select: { username: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });
    return {
      success: true,
      requests: requests.map((item) => ({
        ...item,
        amount: money(item.amount),
        tenant: { ...item.tenant, saasBalance: money(item.tenant.saasBalance) },
      })),
    };
  } catch (error) {
    return { success: false, error: safeError(error, 'تعذر تحميل مدفوعات المنصة'), requests: [] };
  }
}

export async function approveSaaSPayment(requestIdInput: string, notesInput?: string) {
  try {
    const owner = await requireSuperAdmin();
    const requestId = cleanText(requestIdInput, 'طلب الدفع', 5, 100);
    const notes = optionalText(notesInput, 1000) ?? 'تم التحقق من التحويل وشحن رصيد المتجر';

    const result = await prisma.$transaction(
      async (tx) => {
        const request = await tx.saaSPaymentRequest.findUnique({
          where: { id: requestId },
          select: { id: true, tenantId: true, amount: true, status: true },
        });
        if (!request) throw new Error('طلب الدفع غير موجود');
        if (request.status !== 'pending') throw new Error('تمت معالجة الطلب مسبقاً');

        const claimed = await tx.saaSPaymentRequest.updateMany({
          where: { id: request.id, status: 'pending' },
          data: {
            status: 'approved',
            notes,
            approvedById: owner.userId,
            processedAt: new Date(),
          },
        });
        if (claimed.count !== 1) throw new Error('تمت معالجة الطلب مسبقاً');
        const tenant = await tx.tenant.update({
          where: { id: request.tenantId },
          data: {
            saasBalance: { increment: request.amount },
            saasStatus: 'active',
          },
          select: { id: true, storeName: true, saasBalance: true },
        });
        return { request, tenant };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    await writeAuditLog({
      tenantId: result.tenant.id,
      userId: owner.userId,
      action: 'billing.recharge_approved',
      entityType: 'SaaSPaymentRequest',
      entityId: result.request.id,
      metadata: { amount: money(result.request.amount) },
    });
    revalidatePath('/admin');
    return {
      success: true,
      request: { id: result.request.id, status: 'approved' },
      balance: money(result.tenant.saasBalance),
    };
  } catch (error) {
    return { success: false, error: safeError(error, 'تعذر اعتماد طلب الشحن') };
  }
}

export async function rejectSaaSPayment(requestIdInput: string, notesInput: string) {
  try {
    const owner = await requireSuperAdmin();
    const requestId = cleanText(requestIdInput, 'طلب الدفع', 5, 100);
    const notes = cleanText(notesInput, 'سبب الرفض', 3, 1000);
    const current = await prisma.saaSPaymentRequest.findUnique({
      where: { id: requestId },
      select: { tenantId: true },
    });
    if (!current) throw new Error('طلب الدفع غير موجود');

    const changed = await prisma.saaSPaymentRequest.updateMany({
      where: { id: requestId, status: 'pending' },
      data: {
        status: 'rejected',
        notes,
        approvedById: owner.userId,
        processedAt: new Date(),
      },
    });
    if (changed.count !== 1) throw new Error('تمت معالجة الطلب مسبقاً');
    await writeAuditLog({
      tenantId: current.tenantId,
      userId: owner.userId,
      action: 'billing.recharge_rejected',
      entityType: 'SaaSPaymentRequest',
      entityId: requestId,
      metadata: { notes },
    });
    revalidatePath('/admin');
    return { success: true };
  } catch (error) {
    return { success: false, error: safeError(error, 'تعذر رفض طلب الشحن') };
  }
}

export async function getPlans() {
  try {
    await requireSuperAdmin();
    const [plans, tenantCounts] = await Promise.all([
      prisma.plan.findMany({
        orderBy: [{ priceMonthly: 'asc' }, { createdAt: 'asc' }],
        include: { _count: { select: { subscriptions: true } } },
      }),
      prisma.tenant.groupBy({
        by: ['saasPlan'],
        where: { id: { not: 'system_tenant' } },
        _count: { _all: true },
      }),
    ]);
    const countMap = new Map(tenantCounts.map((row) => [row.saasPlan, row._count._all]));
    return {
      success: true,
      plans: plans.map((plan) => ({
        ...plan,
        priceMonthly: money(plan.priceMonthly),
        priceYearly: plan.priceYearly ? money(plan.priceYearly) : null,
        merchantCount: countMap.get(plan.code) || 0,
        subscriptionCount: plan._count.subscriptions,
      })),
    };
  } catch (error) {
    return { success: false, error: safeError(error, 'تعذر تحميل الباقات'), plans: [] };
  }
}

export async function savePlan(input: {
  id?: string;
  code: string;
  name: string;
  priceMonthly: number;
  priceYearly?: number | null;
  maxUsers: number;
  maxCustomers: number;
  maxMessages: number;
  features: string[];
  isActive?: boolean;
  syncExistingTenants?: boolean;
}) {
  try {
    const owner = await requireSuperAdmin();
    const code = cleanText(input.code, 'رمز الباقة', 2, 30).toLowerCase();
    if (!/^[a-z0-9_-]+$/.test(code)) throw new Error('رمز الباقة يجب أن يحتوي على حروف إنجليزية وأرقام فقط');
    const name = cleanText(input.name, 'اسم الباقة', 2, 80);
    const priceMonthly = new Prisma.Decimal(parseNonNegativeMoney(input.priceMonthly, 'السعر الشهري').toFixed(2));
    const priceYearly =
      input.priceYearly == null || Number(input.priceYearly) <= 0
        ? null
        : new Prisma.Decimal(requirePositiveMoney(input.priceYearly, 'السعر السنوي').toFixed(2));
    const limits = {
      maxUsers: normalizeLimit(input.maxUsers, 1, 10_000),
      maxCustomers: normalizeLimit(input.maxCustomers, 1, 10_000_000),
      maxMessages: normalizeLimit(input.maxMessages, 0, 100_000_000),
    };
    const features = Array.from(
      new Set(input.features.map((item) => item.trim()).filter(Boolean).slice(0, 100)),
    );

    let previousCode: string | null = null;
    if (input.id) {
      const existing = await prisma.plan.findUnique({ where: { id: input.id }, select: { code: true } });
      if (!existing) throw new Error('الباقة غير موجودة');
      previousCode = existing.code;
    }

    const plan = input.id
      ? await prisma.plan.update({
          where: { id: input.id },
          data: {
            code,
            name,
            priceMonthly,
            priceYearly,
            ...limits,
            features,
            isActive: input.isActive ?? true,
          },
        })
      : await prisma.plan.create({
          data: {
            code,
            name,
            priceMonthly,
            priceYearly,
            ...limits,
            features,
            isActive: input.isActive ?? true,
          },
        });

    let syncedTenants = 0;
    if (input.id && input.syncExistingTenants !== false) {
      const codesToSync = Array.from(new Set([plan.code, ...(previousCode ? [previousCode] : [])]));
      const updated = await prisma.tenant.updateMany({
        where: { id: { not: 'system_tenant' }, saasPlan: { in: codesToSync } },
        data: {
          saasPlan: plan.code,
          maxUsers: plan.maxUsers,
          maxCustomers: plan.maxCustomers,
        },
      });
      syncedTenants = updated.count;
    }

    await writeAuditLog({
      userId: owner.userId,
      action: input.id ? 'plan.updated' : 'plan.created',
      entityType: 'Plan',
      entityId: plan.id,
      metadata: { code, priceMonthly: money(priceMonthly), ...limits, syncedTenants },
    });
    revalidatePath('/');
    revalidatePath('/admin');
    revalidatePath('/admin/operations');
    revalidatePath('/dashboard/billing');
    return {
      success: true,
      syncedTenants,
      plan: {
        ...plan,
        priceMonthly: money(plan.priceMonthly),
        priceYearly: plan.priceYearly ? money(plan.priceYearly) : null,
      },
    };
  } catch (error) {
    return { success: false, error: safeError(error, 'تعذر حفظ الباقة') };
  }
}

export async function togglePlanActive(planIdInput: string, isActive: boolean) {
  try {
    const owner = await requireSuperAdmin();
    const planId = cleanText(planIdInput, 'الباقة', 3, 100);
    const plan = await prisma.plan.update({
      where: { id: planId },
      data: { isActive: Boolean(isActive) },
      select: { id: true, code: true, name: true, isActive: true },
    });
    await writeAuditLog({
      userId: owner.userId,
      action: 'plan.toggled',
      entityType: 'Plan',
      entityId: plan.id,
      metadata: { code: plan.code, isActive: plan.isActive },
    });
    revalidatePath('/');
    revalidatePath('/admin');
    revalidatePath('/admin/operations');
    revalidatePath('/dashboard/billing');
    return { success: true, plan };
  } catch (error) {
    return { success: false, error: safeError(error, 'تعذر تغيير حالة الباقة') };
  }
}

export async function deletePlan(planIdInput: string) {
  try {
    const owner = await requireSuperAdmin();
    const planId = cleanText(planIdInput, 'الباقة', 3, 100);
    const plan = await prisma.plan.findUnique({
      where: { id: planId },
      include: { _count: { select: { subscriptions: true } } },
    });
    if (!plan) throw new Error('الباقة غير موجودة');

    const tenantCount = await prisma.tenant.count({
      where: { id: { not: 'system_tenant' }, saasPlan: plan.code },
    });
    if (tenantCount > 0 || plan._count.subscriptions > 0) {
      throw new Error('لا يمكن حذف باقة مرتبطة بتجار أو اشتراكات حالية؛ يمكنك إيقاف تفعيلها بدلاً من ذلك.');
    }

    await prisma.plan.delete({ where: { id: plan.id } });
    await writeAuditLog({
      userId: owner.userId,
      action: 'plan.deleted',
      entityType: 'Plan',
      entityId: plan.id,
      metadata: { code: plan.code, name: plan.name },
    });
    revalidatePath('/');
    revalidatePath('/admin');
    revalidatePath('/admin/operations');
    revalidatePath('/dashboard/billing');
    return { success: true };
  } catch (error) {
    return { success: false, error: safeError(error, 'تعذر حذف الباقة') };
  }
}

export async function ensureUnlimitedPlan() {
  try {
    const owner = await requireSuperAdmin();
    const plan = await prisma.plan.upsert({
      where: { code: 'unlimited' },
      update: {
        isActive: true,
        maxUsers: UNLIMITED_LIMIT,
        maxCustomers: UNLIMITED_LIMIT,
        maxMessages: UNLIMITED_LIMIT,
      },
      create: {
        code: 'unlimited',
        name: 'بلا حدود',
        priceMonthly: new Prisma.Decimal('600.00'),
        priceYearly: new Prisma.Decimal('6000.00'),
        maxUsers: UNLIMITED_LIMIT,
        maxCustomers: UNLIMITED_LIMIT,
        maxMessages: UNLIMITED_LIMIT,
        features: [
          'crm',
          'tasks',
          'deals',
          'telegram_bot',
          'automations',
          'broadcasts',
          'payments',
          'reports',
          'audit',
          'priority_support',
          'unlimited',
        ],
        isActive: true,
      },
    });
    await writeAuditLog({
      userId: owner.userId,
      action: 'plan.created',
      entityType: 'Plan',
      entityId: plan.id,
      metadata: { code: plan.code, unlimited: true },
    });
    revalidatePath('/');
    revalidatePath('/admin');
    revalidatePath('/admin/operations');
    revalidatePath('/dashboard/billing');
    return {
      success: true,
      plan: {
        ...plan,
        priceMonthly: money(plan.priceMonthly),
        priceYearly: plan.priceYearly ? money(plan.priceYearly) : null,
      },
    };
  } catch (error) {
    return { success: false, error: safeError(error, 'تعذر إنشاء باقة بلا حدود') };
  }
}

export async function enterMerchantDashboard(tenantIdInput: string) {
  try {
    const owner = await requireSuperAdmin();
    const tenantId = cleanText(tenantIdInput, 'المتجر', 5, 100);
    if (tenantId === 'system_tenant') {
      throw new Error('لا يمكن الدخول إلى متجر النظام كمتجر تاجر');
    }
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, storeName: true, saasStatus: true },
    });
    if (!tenant) throw new Error('المتجر غير موجود');

    await setImpersonatedTenantCookie(tenant.id);
    await writeAuditLog({
      tenantId: tenant.id,
      userId: owner.userId,
      action: 'owner.impersonation_started',
      entityType: 'Tenant',
      entityId: tenant.id,
      metadata: { storeName: tenant.storeName },
    });
    revalidatePath('/dashboard');
    return { success: true, tenantId: tenant.id, storeName: tenant.storeName };
  } catch (error) {
    return { success: false, error: safeError(error, 'تعذر الدخول إلى لوحة المتجر') };
  }
}

export async function exitMerchantDashboard() {
  try {
    const owner = await requireSuperAdmin();
    await clearImpersonatedTenantCookie();
    if (owner.isImpersonating && owner.tenantId && owner.tenantId !== 'system_tenant') {
      await writeAuditLog({
        tenantId: owner.tenantId,
        userId: owner.userId,
        action: 'owner.impersonation_ended',
        entityType: 'Tenant',
        entityId: owner.tenantId,
        metadata: { storeName: owner.storeName },
      });
    }
    revalidatePath('/dashboard');
    revalidatePath('/admin');
    return { success: true };
  } catch (error) {
    return { success: false, error: safeError(error, 'تعذر الخروج من وضع إدارة المتجر') };
  }
}

export async function getImpersonationSwitchList() {
  try {
    await requireSuperAdmin();
    const stores = await prisma.tenant.findMany({
      where: { id: { not: 'system_tenant' } },
      select: { id: true, storeName: true, saasStatus: true, saasExpiry: true },
      orderBy: { storeName: 'asc' },
      take: 200,
    });
    return { success: true, stores };
  } catch (error) {
    return { success: false, error: safeError(error, 'تعذر تحميل قائمة المتاجر'), stores: [] };
  }
}

export async function getPlatformAuditLogs() {
  try {
    await requireSuperAdmin();
    const logs = await prisma.auditLog.findMany({
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        metadata: true,
        ipAddress: true,
        createdAt: true,
        tenant: { select: { storeName: true } },
        user: { select: { username: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 300,
    });
    return { success: true, logs };
  } catch (error) {
    return { success: false, error: safeError(error, 'تعذر تحميل سجل التدقيق'), logs: [] };
  }
}
