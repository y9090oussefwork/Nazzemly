import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { AdminSessionProvider } from '@/components/admin/admin-session-provider';

// Keep the super-admin area dynamic so deployments cannot leave stale action
// references in a cached HTML response.
export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (!session || session.role !== 'super_admin') {
    redirect('/login');
  }

  return (
    <AdminSessionProvider
      user={{
        userId: session.userId,
        username: session.username,
        role: session.role,
        tenantId: session.tenantId,
        storeName: session.storeName,
      }}
    >
      {children}
    </AdminSessionProvider>
  );
}
