import 'server-only';

import { requirePermission, type SessionContext } from './session';

export interface TenantContext {
  tenantId: string;
  storeName: string;
  currency: string;
  session: SessionContext;
}

export async function getActiveTenant(
  permission = 'dashboard',
  options: { allowInactiveTenant?: boolean } = {},
): Promise<TenantContext> {
  const session = await requirePermission(permission, options);

  if (
    session.role !== 'super_admin' &&
    !options.allowInactiveTenant &&
    (session.tenantStatus !== 'active' || (session.tenantExpiry && session.tenantExpiry <= new Date()))
  ) {
    throw new Error('TENANT_SUBSCRIPTION_INACTIVE');
  }

  return {
    tenantId: session.tenantId,
    storeName: session.storeName,
    currency: session.currency || 'EGP',
    session,
  };
}

export function withTenant<T extends Record<string, unknown>>(
  tenantId: string,
  query: T,
): T & { tenantId: string } {
  return { ...query, tenantId };
}
