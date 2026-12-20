import 'server-only';

import { prisma } from './prisma';

const EXPIRE_TTL_MS = 60_000;
const globalForLifecycle = globalThis as unknown as {
  __nazzemlyExpireSyncMap?: Map<string, number>;
};
const lastSyncByTenant =
  globalForLifecycle.__nazzemlyExpireSyncMap ?? (globalForLifecycle.__nazzemlyExpireSyncMap = new Map());

/** Keeps the stored state aligned with the real end date without hammering writes on every read. */
export async function expireDueSubscriptions(tenantId?: string, now = new Date(), force = false) {
  const key = tenantId || '__all__';
  const nowMs = now.getTime();
  if (!force) {
    const lastRun = lastSyncByTenant.get(key) || 0;
    if (nowMs - lastRun < EXPIRE_TTL_MS) {
      return { count: 0 };
    }
  }
  lastSyncByTenant.set(key, nowMs);
  return prisma.subscription.updateMany({
    where: {
      ...(tenantId ? { tenantId } : {}),
      status: { in: ['active', 'expiring_soon'] },
      endDate: { lte: now },
    },
    data: { status: 'expired' },
  });
}
