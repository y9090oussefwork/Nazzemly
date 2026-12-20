/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import { useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import { CheckCircle2, Send, Store } from 'lucide-react';
import { getAdminSupportBundle } from '@/app/actions/admin-bundles';
import {
  replyPlatformSupportTicket,
  setPlatformTicketStatus,
} from '@/app/actions/support-actions';
import { useAdminUser } from '@/components/admin/admin-session-provider';
import { AdminShell, AdminShellBadges, AdminToast } from '@/components/admin/admin-shell';
import { readClientCache, writeClientCache } from '@/lib/client-cache';

const STATUS_LABELS: Record<string, string> = {
  open: 'مفتوحة',
  in_progress: 'قيد العمل',
  answered: 'تم الرد',
  closed: 'مغلقة',
};

const PRIORITY_LABELS: Record<string, string> = {
  low: 'منخفضة',
  normal: 'عادية',
  high: 'عالية',
  urgent: 'عاجلة',
};

export default function AdminSupportPage() {
  const currentUser = useAdminUser();
  const [tickets, setTickets] = useState<any[]>([]);
  const [badges, setBadges] = useState<AdminShellBadges>({});
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<AdminToast | null>(null);
  const [filter, setFilter] = useState<'all' | 'awaiting' | 'open' | 'closed'>('all');
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [isPending, startTransition] = useTransition();

  const notify = useCallback((type: AdminToast['type'], message: string) => {
    setToast({ type, message });
  }, []);

  const applyBundle = useCallback((bundle: Awaited<ReturnType<typeof getAdminSupportBundle>>) => {
    if (bundle.ticketsResult.success) setTickets(bundle.ticketsResult.tickets);
    else notify('error', bundle.ticketsResult.error || 'تعذر تحميل التذاكر.');
    if (bundle.summaryRes.success) setBadges(bundle.summaryRes.summary);
  }, [notify]);

  const fetchSupport = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const bundle = await getAdminSupportBundle();
    writeClientCache('admin:support', bundle);
    applyBundle(bundle);
    setLoading(false);
  }, [applyBundle]);

  const refresh = useCallback(async () => {
    await fetchSupport(false);
  }, [fetchSupport]);

  useEffect(() => {
    if (!currentUser) return;
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      const cached = readClientCache<Awaited<ReturnType<typeof getAdminSupportBundle>>>('admin:support');
      if (cached) {
        applyBundle(cached.data);
        setLoading(false);
        if (cached.isFresh) return;
      }
      await fetchSupport(Boolean(cached));
    });
    return () => { active = false; };
  }, [currentUser, applyBundle, fetchSupport]);

  const reply = (ticketId: string) =>
    startTransition(async () => {
      const result = await replyPlatformSupportTicket({
        ticketId,
        message: replies[ticketId] || '',
      });
      if (result.success) {
        notify('success', 'تم إرسال الرد إلى التاجر.');
        setReplies((current) => ({ ...current, [ticketId]: '' }));
        await refresh();
      } else {
        notify('error', result.error || 'تعذر إرسال الرد.');
      }
    });

  const changeStatus = (ticketId: string, status: 'open' | 'in_progress' | 'answered' | 'closed') =>
    startTransition(async () => {
      const result = await setPlatformTicketStatus({ ticketId, status });
      if (result.success) {
        notify('success', 'تم تحديث حالة التذكرة.');
        await refresh();
      } else {
        notify('error', result.error || 'تعذر التحديث.');
      }
    });

  const openCount = tickets.filter((ticket) => ticket.status !== 'closed').length;
  const awaitingCount = tickets.filter(
    (ticket) => ticket.lastReplyBy === 'merchant' && ticket.status !== 'closed',
  ).length;

  const filteredTickets = useMemo(() => {
    if (filter === 'awaiting') {
      return tickets.filter((t) => t.lastReplyBy === 'merchant' && t.status !== 'closed');
    }
    if (filter === 'open') return tickets.filter((t) => t.status !== 'closed');
    if (filter === 'closed') return tickets.filter((t) => t.status === 'closed');
    return tickets;
  }, [tickets, filter]);

  return (
    <AdminShell
      activeSection="support"
      title="مركز دعم التجار"
      subtitle="متابعة تذاكر التجار والرد السريع عليها وتحديث حالتها."
      username={currentUser?.username}
      badges={badges}
      loading={loading}
      onRefresh={() => void refresh()}
      toast={toast}
      onDismissToast={() => setToast(null)}
    >
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-4">
            <span className="text-xs font-bold text-zinc-400">إجمالي التذاكر</span>
            <b className="mt-2 block text-2xl font-black tabular-nums text-white">{tickets.length}</b>
          </div>
          <div className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-4">
            <span className="text-xs font-bold text-zinc-400">مفتوحة</span>
            <b className="mt-2 block text-2xl font-black tabular-nums text-amber-300">{openCount}</b>
          </div>
          <div className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-4">
            <span className="text-xs font-bold text-zinc-400">تحتاج ردك الآن</span>
            <b className="mt-2 block text-2xl font-black tabular-nums text-[var(--gl-success-fg)]">{awaitingCount}</b>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-1 w-fit">
          {(
            [
              ['all', `الكل (${tickets.length})`],
              ['awaiting', `تحتاج ردك (${awaitingCount})`],
              ['open', `مفتوحة (${openCount})`],
              ['closed', 'مغلقة'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                filter === key ? 'bg-[var(--gl-accent)] text-[var(--gl-accent-ink)]' : 'text-zinc-300 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-12 text-center text-xs text-zinc-400">
            جارٍ تحميل تذاكر التجار…
          </div>
        ) : (
          <div className="space-y-3">
            {filteredTickets.map((ticket) => (
              <details
                key={ticket.id}
                open={ticket.lastReplyBy === 'merchant' && ticket.status !== 'closed'}
                className="overflow-hidden rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] open:border-[var(--gl-border)]"
              >
                <summary className="flex cursor-pointer list-none flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-black text-white">{ticket.subject}</h2>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-black ${
                          ticket.lastReplyBy === 'merchant' && ticket.status !== 'closed'
                            ? 'bg-amber-400/15 text-amber-200'
                            : 'bg-[var(--gl-subtle)] text-zinc-300'
                        }`}
                      >
                        {STATUS_LABELS[ticket.status] || ticket.status}
                      </span>
                      <span className="rounded-md bg-rose-400/15 px-2 py-0.5 text-[10px] font-bold text-rose-200">
                        {PRIORITY_LABELS[ticket.priority] || ticket.priority}
                      </span>
                    </div>
                    <p className="mt-1.5 flex items-center gap-2 text-xs text-zinc-400">
                      <Store className="h-3.5 w-3.5 text-[var(--gl-success-fg)]" />
                      {ticket.tenant.storeName} · بواسطة {ticket.createdBy.fullName || ticket.createdBy.username}
                    </p>
                  </div>
                  <span className="text-[11px] text-zinc-400">
                    آخر تحديث {new Date(ticket.lastReplyAt).toLocaleString('ar-EG')}
                  </span>
                </summary>

                <div className="border-t border-[var(--gl-border)] p-4">
                  <div className="space-y-2.5">
                    {ticket.messages.map((message: any) => (
                      <div
                        key={message.id}
                        className={`max-w-[90%] rounded-xl p-3.5 text-xs leading-6 ${
                          message.senderType === 'platform'
                            ? 'ml-auto border border-[var(--gl-border)] bg-[var(--gl-subtle)] text-[var(--gl-ink)]'
                            : 'mr-auto border border-[var(--gl-border)] bg-[var(--gl-bg)] text-zinc-100'
                        }`}
                      >
                        <p className="mb-1 text-[10px] font-black text-zinc-400">
                          {message.senderType === 'platform' ? 'فريق المنصة' : ticket.tenant.storeName} ·{' '}
                          {new Date(message.createdAt).toLocaleString('ar-EG')}
                        </p>
                        {message.message}
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 grid gap-2.5 lg:grid-cols-[1fr_auto]">
                    <textarea
                      rows={3}
                      value={replies[ticket.id] || ''}
                      onChange={(event) =>
                        setReplies((current) => ({ ...current, [ticket.id]: event.target.value }))
                      }
                      className="w-full rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] p-3 text-xs text-white outline-none focus:border-[var(--gl-ink)]"
                      placeholder="اكتب ردك للتاجر…"
                    />
                    <button
                      type="button"
                      disabled={isPending || !(replies[ticket.id] || '').trim()}
                      onClick={() => reply(ticket.id)}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--gl-accent)] px-5 py-3 text-xs font-extrabold text-[var(--gl-accent-ink)] hover:opacity-90 disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />
                      إرسال الرد
                    </button>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {(['open', 'in_progress', 'answered', 'closed'] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        disabled={isPending || ticket.status === status}
                        onClick={() => changeStatus(ticket.id, status)}
                        className="rounded-lg border border-[var(--gl-border)] px-3 py-1.5 text-[11px] font-bold text-zinc-200 hover:bg-[var(--gl-subtle)] disabled:border-[var(--gl-border)] disabled:text-[var(--gl-success-fg)]"
                      >
                        {STATUS_LABELS[status]}
                      </button>
                    ))}
                  </div>
                </div>
              </details>
            ))}

            {!filteredTickets.length ? (
              <div className="rounded-xl border border-dashed border-[var(--gl-border)] bg-[var(--gl-surface)] p-12 text-center text-xs text-zinc-400">
                <CheckCircle2 className="mx-auto mb-3 h-8 w-8 text-emerald-400" />
                لا توجد تذاكر دعم في هذا القسم حالياً.
              </div>
            ) : null}
          </div>
        )}
      </div>
    </AdminShell>
  );
}
