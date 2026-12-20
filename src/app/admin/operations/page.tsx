/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollText, Search } from 'lucide-react';
import { getAdminOperationsBundle } from '@/app/actions/admin-bundles';
import { useAdminUser } from '@/components/admin/admin-session-provider';
import { AdminShell, AdminShellBadges, AdminToast } from '@/components/admin/admin-shell';
import { AdminPlanItem, PlanEditorSection } from '@/components/admin/plan-editor-section';
import { readClientCache, writeClientCache } from '@/lib/client-cache';
import { formatAuditAction } from '@/lib/plan-limits';

export default function OwnerOperationsPage() {
  const currentUser = useAdminUser();
  const [plans, setPlans] = useState<AdminPlanItem[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [badges, setBadges] = useState<AdminShellBadges>({});
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<AdminToast | null>(null);
  const [logSearch, setLogSearch] = useState('');

  const notify = useCallback((type: AdminToast['type'], message: string) => {
    setToast({ type, message });
  }, []);

  const applyBundle = useCallback((bundle: Awaited<ReturnType<typeof getAdminOperationsBundle>>) => {
    if (bundle.planResult.success) setPlans(bundle.planResult.plans);
    if (bundle.auditResult.success) setLogs(bundle.auditResult.logs);
    if (bundle.summaryRes.success) setBadges(bundle.summaryRes.summary);
    const err = !bundle.planResult.success
      ? bundle.planResult.error
      : !bundle.auditResult.success
        ? bundle.auditResult.error
        : '';
    if (err) notify('error', err);
  }, [notify]);

  const fetchOperations = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const bundle = await getAdminOperationsBundle();
    writeClientCache('admin:operations', bundle);
    applyBundle(bundle);
    setLoading(false);
  }, [applyBundle]);

  const refresh = useCallback(async () => {
    await fetchOperations(false);
  }, [fetchOperations]);

  useEffect(() => {
    if (!currentUser) return;
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      const cached = readClientCache<Awaited<ReturnType<typeof getAdminOperationsBundle>>>('admin:operations');
      if (cached) {
        applyBundle(cached.data);
        setLoading(false);
        if (cached.isFresh) return;
      }
      await fetchOperations(Boolean(cached));
    });
    return () => { active = false; };
  }, [currentUser, applyBundle, fetchOperations]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter((log) => {
      const actionLabel = formatAuditAction(log.action).toLowerCase();
      return (
        actionLabel.includes(q) ||
        String(log.action || '').toLowerCase().includes(q) ||
        String(log.tenant?.storeName || '').toLowerCase().includes(q) ||
        String(log.user?.username || '').toLowerCase().includes(q) ||
        String(log.entityType || '').toLowerCase().includes(q)
      );
    });
  }, [logs, logSearch]);

  return (
    <AdminShell
      activeSection="operations"
      title="الباقات وسجل التدقيق"
      subtitle="التحكم الكامل في الباقات ومراقبة جميع العمليات الحساسة على مستوى المنصة."
      username={currentUser?.username}
      badges={badges}
      loading={loading}
      onRefresh={() => void refresh()}
      toast={toast}
      onDismissToast={() => setToast(null)}
    >
      <div className="space-y-8">
        <PlanEditorSection plans={plans} onChanged={refresh} onNotify={notify} />

        {/* Audit Logs */}
        <section className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5">
          <div className="flex flex-col gap-3 border-b border-[var(--gl-border)] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-base font-black text-white">
                <ScrollText className="h-5 w-5 text-[var(--gl-success-fg)]" />
                سجل التدقيق على مستوى المنصة
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400">
                عرض آخر {filteredLogs.length} عملية مسجّلة عبر جميع المتاجر والمالك.
              </p>
            </div>
            <label className="relative block sm:w-72">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="فلترة بالحدث، المتجر، أو المستخدم..."
                className="min-h-10 w-full rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] pr-9 pl-3 text-xs font-bold text-white outline-none focus:border-[var(--gl-ink)]"
              />
            </label>
          </div>

          <div className="mt-4 divide-y divide-[var(--gl-border)]">
            {filteredLogs.slice(0, 80).map((log) => (
              <article
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
              >
                <div>
                  <p className="font-black text-white">{formatAuditAction(log.action)}</p>
                  <p className="mt-1 text-[11px] text-zinc-400">
                    {log.tenant?.storeName || 'المنصة'} ·{' '}
                    <span dir="ltr" className="font-mono">
                      {log.user?.username ? `@${log.user.username}` : 'النظام'}
                    </span>{' '}
                    · {new Date(log.createdAt).toLocaleString('ar-EG')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-[var(--gl-subtle)] px-2 py-0.5 font-mono text-[10px] text-zinc-300">
                    {log.action}
                  </span>
                  <span className="rounded border border-[var(--gl-border)] px-2 py-0.5 text-[10px] font-bold text-zinc-400">
                    {log.entityType}
                  </span>
                </div>
              </article>
            ))}
            {!filteredLogs.length ? (
              <p className="py-8 text-center text-xs text-zinc-400">لا توجد سجلات مطابقة.</p>
            ) : null}
          </div>
        </section>
      </div>
    </AdminShell>
  );
}
