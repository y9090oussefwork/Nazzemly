'use client';

import { createContext, useContext, type ReactNode } from 'react';

export type AdminSessionUser = {
  userId: string;
  username: string;
  role: string;
  tenantId: string;
  storeName: string;
};

const AdminSessionContext = createContext<AdminSessionUser | null>(null);

export function AdminSessionProvider({
  user,
  children,
}: {
  user: AdminSessionUser;
  children: ReactNode;
}) {
  return <AdminSessionContext.Provider value={user}>{children}</AdminSessionContext.Provider>;
}

export function useAdminUser(): AdminSessionUser | null {
  return useContext(AdminSessionContext);
}
