'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { CheckCheck, MessageCircle, Search, X } from 'lucide-react';
import { updateRenewalStatus } from '@/app/actions/operations-center';

export type RenewalItem = {
  id: string;
  orderNo: string | null;
  endDate: string;
  sellingPrice: number;
  renewalStatus: string;
  customer: {
    id: string;
    name: string;
    phone: string | null;
    tgUsername: string | null;
  };
  service: { name: string };
  servicePlan: { name: string } | null;
};

type FilterKey = 'all' | 'overdue' | 'today' | 'week' | 'month' | 'contacted';

function formatDate(value: string) {
  return new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium' }).format(new Date(value));
}

export default function RenewalsClient({
  initialItems,
  currency,
  todayIso,
}: {
  initialItems: RenewalItem[];
  currency: string;
  todayIso: string;
}) {
  const [items, setItems] = useState<RenewalItem[]>(initialItems);
  const [filter, setFilter] = useState<FilterKey>('all');
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [isPending, startTransition] = useTransition();

  const buckets = useMemo(() => {
    const today = new Date(todayIso);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const week = new Date(today);
    week.setDate(week.getDate() + 8);
    return { today, tomorrow, week };
  }, [todayIso]);

  const bucketOf = (item: RenewalItem): 'overdue' | 'today' | 'week' | 'month' => {
    const end = new Date(item.endDate);
    if (end < buckets.today) return 'overdue';
    if (end < buckets.tomorrow) return 'today';
    if (end < buckets.week) return 'week';
    return 'month';
  };

  const counts = useMemo(() => {
    const c = { all: items.length, overdue: 0, today: 0, week: 0, month: 0, contacted: 0 };
    for (const item of items) {
      if (item.renewalStatus === 'contacted') c.contacted += 1;
      c[bucketOf(item)] += 1;
    }
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, buckets]);

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'contacted' && item.renewalStatus !== 'contacted') return false;
      if (filter !== 'all' && filter !== 'contacted' && bucketOf(item) !== filter) return false;
      if (!q) return true;
      return `${item.customer.name} ${item.customer.phone || ''} ${item.service.name} ${item.servicePlan?.name || ''} ${item.orderNo}`
        .toLowerCase()
        .includes(q);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, filter, query, buckets]);

  const markContacted = (subscriptionId: string) => {
    startTransition(async () => {
      try {
        await updateRenewalStatus({ subscriptionId, status: 'contacted' });
        setItems((prev) =>
          prev.map((item) => (item.id === subscriptionId ? { ...item, renewalStatus: 'contacted' } : item)),
        );
        setNotice('تم تسجيل التواصل مع العميل في سجل الاشتراك.');
      } catch (err) {
        setNotice(err instanceof Error ? err.message : 'تعذر تحديث حالة المتابعة.');
      }
    });
  };

  const filterCards: Array<{ key: FilterKey; label: string; count: number; tone: string }> = [
    { key: 'overdue', label: 'متأخر', count: counts.overdue, tone: 'text-rose-300' },
    { key: 'today', label: 'اليوم', count: counts.today, tone: 'text-amber-300' },
    { key: 'week', label: 'خلال أسبوع', count: counts.week, tone: 'text-sky-200' },
    { key: 'month', label: 'خلال 30 يومًا', count: counts.month, tone: 'text-sky-300' },
    { key: 'contacted', label: 'تم التواصل', count: counts.contacted, tone: 'text-emerald-300' },
  ];

  return (
    <main className="space-y-6" dir="rtl">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="text-sm text-emerald-400">التشغيل اليومي</p>
          <h1 className="mt-1 text-2xl font-bold text-white">تجديدات العملاء</h1>
          <p className="mt-2 text-sm text-zinc-400">
            هذه الصفحة لمتابعة اشتراكات عملائك. اضغط على أي بطاقة للفلترة أو ابحث مباشرة باسم العميل أو الرقم.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard/billing" className="rounded-xl border border-amber-400/35 px-4 py-2.5 text-sm font-bold text-amber-100">
            اشتراك المنصة والمحفظة
          </Link>
          <Link href="/dashboard/orders#subscriptions" className="rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-black">
            إضافة أو تجديد اشتراك عميل
          </Link>
        </div>
      </header>

      {notice ? (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} aria-label="إغلاق">
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {filterCards.map((card) => {
          const active = filter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => setFilter((prev) => (prev === card.key ? 'all' : card.key))}
              className={`rounded-2xl border p-4 text-right transition-colors ${
                active
                  ? 'border-emerald-500/60 bg-emerald-500/10'
                  : 'border-white/10 bg-zinc-950/70 hover:border-white/25'
              }`}
            >
              <p className="text-xs text-zinc-400">{card.label}</p>
              <p className={`mt-2 text-3xl font-bold ${card.tone}`}>{card.count}</p>
            </button>
          );
        })}
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-md">
          <Search className="pointer-events-none absolute right-3 top-3 h-4 w-4 text-zinc-500" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="ابحث باسم العميل، رقم الهاتف، أو اسم الخدمة..."
            className="w-full rounded-xl border border-white/10 bg-zinc-950 py-2.5 pr-9 pl-9 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-emerald-500/60"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="مسح البحث"
              className="absolute left-3 top-3 text-zinc-500 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
        <div className="flex items-center gap-2 text-xs text-zinc-400">
          {filter !== 'all' ? (
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="rounded-lg border border-white/15 px-3 py-1.5 font-bold text-zinc-200 hover:bg-white/5"
            >
              عرض الكل ({counts.all})
            </button>
          ) : null}
          <span className="font-bold">{visibleItems.length} اشتراك ظاهر</span>
        </div>
      </div>

      <section className="overflow-hidden rounded-2xl border border-white/10 bg-zinc-950/60">
        <div className="border-b border-white/10 px-5 py-4">
          <h2 className="font-bold text-white">قائمة التجديدات القريبة</h2>
        </div>
        <div className="divide-y divide-white/5">
          {visibleItems.length ? (
            visibleItems.map((item) => {
              const waPhone = item.customer.phone
                ? item.customer.phone.replace(/\D/g, '').replace(/^0/, '20')
                : '';
              const waMessage = `مرحبًا ${item.customer.name}، تذكير بقرب موعد تجديد اشتراك ${item.service.name} (${formatDate(item.endDate)}). هل ترغب في التجديد؟`;
              return (
                <div key={item.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                  <div>
                    <p className="font-semibold text-white">
                      <Link href={`/dashboard/customers/${item.customer.id}`} className="hover:underline">
                        {item.customer.name}
                      </Link>{' '}
                      <span className="text-zinc-500">—</span> {item.service.name}
                    </p>
                    <p className="mt-1 text-xs text-zinc-400">
                      {item.servicePlan?.name ?? 'الخطة الأساسية'} · ينتهي {formatDate(item.endDate)} ·{' '}
                      {Number(item.sellingPrice).toLocaleString('ar-EG')} {currency}
                      {item.customer.phone ? (
                        <span className="mr-2 font-mono text-zinc-500" dir="ltr">
                          {item.customer.phone}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                        item.renewalStatus === 'contacted'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-white/5 text-zinc-300'
                      }`}
                    >
                      {item.renewalStatus === 'contacted' ? 'تم التواصل' : 'بانتظار المتابعة'}
                    </span>
                    {item.renewalStatus !== 'contacted' ? (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => markContacted(item.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/5 disabled:opacity-50"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        تسجيل تواصل
                      </button>
                    ) : null}
                    {waPhone ? (
                      <a
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/10"
                        href={`https://wa.me/${waPhone}?text=${encodeURIComponent(waMessage)}`}
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        واتساب
                      </a>
                    ) : null}
                  </div>
                </div>
              );
            })
          ) : (
            <p className="px-5 py-12 text-center text-sm text-zinc-500">
              {query || filter !== 'all'
                ? 'لا توجد تجديدات مطابقة للبحث أو الفلتر المحدد.'
                : 'لا توجد تجديدات ضمن الفترة الحالية.'}
            </p>
          )}
        </div>
      </section>
    </main>
  );
}
