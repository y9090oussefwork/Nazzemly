'use client';

import Link from 'next/link';
import { useEffect, useState, useTransition } from 'react';
import { BellRing, CheckCheck, ChevronLeft, ClipboardCheck, Inbox, RefreshCw } from 'lucide-react';
import { getNotifications, getOperationsCenter, markNotificationsRead } from '@/app/actions/operations-center';

type AttentionItem = { key: string; count: number; label: string; href: string; tone: string };
type NotificationItem = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  href: string | null;
  readAt: string | Date | null;
  createdAt: string | Date;
};

function badgeStyle(tone: string) {
  if (tone === 'rose' || tone === 'orange') {
    return { backgroundColor: 'var(--gl-danger-bg)', color: 'var(--gl-danger-fg)' };
  }
  if (tone === 'amber') {
    return { backgroundColor: 'var(--gl-warn-bg)', color: 'var(--gl-warn-fg)' };
  }
  if (tone === 'violet') {
    return { backgroundColor: 'var(--gl-info-bg)', color: 'var(--gl-info-fg)' };
  }
  return { backgroundColor: 'var(--gl-success-bg)', color: 'var(--gl-success-fg)' };
}

function timeLabel(value: string | Date) {
  const date = new Date(value);
  const minutes = Math.max(0, Math.round((Date.now() - date.getTime()) / 60000));
  if (minutes < 2) return 'الآن';
  if (minutes < 60) return `منذ ${minutes} دقيقة`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `منذ ${hours} ساعة`;
  return date.toLocaleDateString('ar-EG');
}

export default function TodayControlCenter({
  initialAttention,
  initialNotifications,
}: {
  initialAttention?: AttentionItem[];
  initialNotifications?: NotificationItem[];
}) {
  const hasInitial = initialAttention !== undefined && initialNotifications !== undefined;
  const [fetchedAttention, setFetchedAttention] = useState<AttentionItem[] | null>(null);
  const [fetchedNotifications, setFetchedNotifications] = useState<NotificationItem[] | null>(null);
  const [fetching, setFetching] = useState(!hasInitial);
  const [isPending, startTransition] = useTransition();

  const attention = fetchedAttention ?? initialAttention ?? [];
  const notifications = fetchedNotifications ?? initialNotifications ?? [];
  const loading = hasInitial && fetchedAttention === null ? false : fetching;

  const fetchCenterData = async () => {
    const [operations, notificationResult] = await Promise.all([getOperationsCenter(), getNotifications()]);
    if (operations.success) setFetchedAttention(operations.attention as AttentionItem[]);
    if (notificationResult.success) setFetchedNotifications(notificationResult.notifications as NotificationItem[]);
    setFetching(false);
  };

  const refresh = async () => {
    setFetching(true);
    await fetchCenterData();
  };

  useEffect(() => {
    if (hasInitial) return;
    let active = true;
    void Promise.all([getOperationsCenter(), getNotifications()]).then(([operations, notificationResult]) => {
      if (!active) return;
      if (operations.success) setFetchedAttention(operations.attention as AttentionItem[]);
      if (notificationResult.success) setFetchedNotifications(notificationResult.notifications as NotificationItem[]);
      setFetching(false);
    });
    return () => {
      active = false;
    };
  }, [hasInitial]);

  const unread = notifications.filter((item) => !item.readAt);

  const markAllRead = () =>
    startTransition(async () => {
      const result = await markNotificationsRead(unread.map((item) => item.id));
      if (result.success) {
        setFetchedNotifications((items) =>
          (items ?? notifications).map((item) => ({ ...item, readAt: item.readAt || new Date() })),
        );
      }
    });

  if (loading) {
    return (
      <section className="grid animate-pulse gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(19rem,.65fr)]">
        <div className="h-64 rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)]" />
        <div className="h-64 rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)]" />
      </section>
    );
  }

  return (
    <section className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(19rem,.65fr)]" dir="rtl">
      <section className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--gl-border)] pb-3.5">
          <div>
            <h2 className="text-sm font-extrabold text-[var(--gl-ink)]">أولويات اليوم</h2>
            <p className="mt-0.5 text-xs text-[var(--gl-muted)]">الإجراءات العاجلة مرتبة حسب الأولوية</p>
          </div>
          <button
            type="button"
            onClick={() => void refresh()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-bg)] px-2.5 py-1.5 text-xs font-bold text-[var(--gl-muted)] transition-colors hover:text-[var(--gl-ink)]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            تحديث
          </button>
        </div>

        {attention.length ? (
          <div className="mt-2 divide-y divide-[var(--gl-border)]">
            {attention.map((item) => (
              <Link
                key={item.key}
                href={item.href}
                className="group flex items-center gap-3.5 py-3 first:pt-2 last:pb-0"
              >
                <span
                  style={badgeStyle(item.tone)}
                  className="gl-num grid h-8 min-w-9 place-items-center rounded-md px-2 text-xs font-extrabold"
                >
                  {item.count}
                </span>
                <span className="min-w-0 flex-1">
                  <b className="block text-xs font-extrabold text-[var(--gl-ink)] transition-colors group-hover:underline">
                    {item.label}
                  </b>
                  <small className="mt-0.5 block text-[11px] text-[var(--gl-muted)]">
                    فتح القسم واتخاذ الإجراء المناسب
                  </small>
                </span>
                <ChevronLeft className="h-4 w-4 text-[var(--gl-muted)] transition-transform group-hover:-translate-x-0.5 group-hover:text-[var(--gl-ink)]" />
              </Link>
            ))}
          </div>
        ) : (
          <div className="grid min-h-40 place-items-center text-center">
            <div>
              <ClipboardCheck className="mx-auto h-7 w-7 text-[var(--gl-muted)]" />
              <p className="mt-2.5 text-sm font-extrabold text-[var(--gl-ink)]">لا توجد إجراءات عاجلة الآن</p>
              <p className="mt-1 text-xs text-[var(--gl-muted)]">طلباتك وتجديداتك ومخزونك تحت السيطرة.</p>
            </div>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--gl-border)] pb-3.5">
          <div className="flex items-center gap-2">
            <BellRing className="h-4 w-4 text-[var(--gl-muted)]" />
            <div>
              <h2 className="text-sm font-extrabold text-[var(--gl-ink)]">الإشعارات</h2>
              <p className="text-[11px] text-[var(--gl-muted)]">
                {unread.length ? `${unread.length} غير مقروءة` : 'كل الإشعارات مقروءة'}
              </p>
            </div>
          </div>
          {unread.length ? (
            <button
              disabled={isPending}
              type="button"
              onClick={markAllRead}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--gl-border)] px-2 py-1 text-[11px] font-bold text-[var(--gl-ink)] hover:bg-[var(--gl-subtle)] disabled:opacity-50"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              تمت المراجعة
            </button>
          ) : null}
        </div>

        {notifications.length ? (
          <div className="mt-2 divide-y divide-[var(--gl-border)]">
            {notifications.slice(0, 5).map((item) => {
              const content = (
                <>
                  <p
                    className={`text-xs font-bold ${
                      item.readAt ? 'text-[var(--gl-muted)]' : 'text-[var(--gl-ink)]'
                    }`}
                  >
                    {item.title}
                  </p>
                  {item.body ? (
                    <p className="mt-1 line-clamp-2 text-[11px] leading-5 text-[var(--gl-muted)]">{item.body}</p>
                  ) : null}
                  <p className="mt-1 text-[10px] font-semibold text-[var(--gl-muted)] opacity-80">
                    {timeLabel(item.createdAt)}
                  </p>
                </>
              );
              return item.href ? (
                <Link key={item.id} href={item.href} className="block py-3 transition-opacity hover:opacity-80">
                  {content}
                </Link>
              ) : (
                <article key={item.id} className="py-3">
                  {content}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="grid min-h-40 place-items-center text-center">
            <div>
              <Inbox className="mx-auto h-6 w-6 text-[var(--gl-muted)]" />
              <p className="mt-2 text-xs font-bold text-[var(--gl-muted)]">لا توجد إشعارات جديدة</p>
            </div>
          </div>
        )}
      </section>
    </section>
  );
}
