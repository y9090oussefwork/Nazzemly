/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Area, Bar, CartesianGrid, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getDashboardAnalytics } from '@/app/actions/dashboard-analytics';

const presets = [
  { key: 'today', label: 'اليوم' },
  { key: 'yesterday', label: 'أمس' },
  { key: 'last7', label: '7 أيام' },
  { key: 'last30', label: '30 يوماً' },
  { key: 'thisMonth', label: 'هذا الشهر' },
  { key: 'lastMonth', label: 'الشهر الماضي' },
  { key: 'thisYear', label: 'هذه السنة' },
];

const secondaryMetricsList: Array<{ key: string; label: string; currency?: boolean }> = [
  { key: 'expenses', label: 'المصروفات', currency: true },
  { key: 'directCosts', label: 'تكلفة الخدمات', currency: true },
  { key: 'orders', label: 'الطلبات الجديدة' },
  { key: 'customersCreated', label: 'عملاء جدد' },
  { key: 'subscriptionsCreated', label: 'اشتراكات جديدة' },
  { key: 'approvedTopups', label: 'شحنات معتمدة' },
  { key: 'lowStock', label: 'باقات نفد مخزونها' },
  { key: 'expiring', label: 'تجديدات خلال 7 أيام' },
];

const money = (value: number, currency: string) =>
  `${Number(value || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${currency}`;

const compactMoney = (value: number) =>
  new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(value || 0));

export default function AnalyticsDashboard({ initialData }: { initialData?: any }) {
  const [period, setPeriod] = useState('thisMonth');
  const [fetchedData, setFetchedData] = useState<any>(null);
  const [fetching, setFetching] = useState(!initialData);
  const [showDetails, setShowDetails] = useState(false);

  const useInitial = Boolean(initialData && period === 'thisMonth');
  const data = useInitial ? initialData : fetchedData;
  const loading = useInitial ? false : fetching;

  useEffect(() => {
    if (useInitial) return;
    let active = true;
    void getDashboardAnalytics(period)
      .then((result) => {
        if (active && result.success) setFetchedData(result);
      })
      .finally(() => {
        if (active) setFetching(false);
      });
    return () => {
      active = false;
    };
  }, [period, useInitial]);

  const selectPeriod = (nextPeriod: string) => {
    if (nextPeriod === period) return;
    if (!(initialData && nextPeriod === 'thisMonth')) {
      setFetching(true);
    }
    setPeriod(nextPeriod);
  };

  const chartTotals = useMemo(() => {
    const chart = data?.chart || [];
    return {
      revenue: chart.reduce((total: number, point: any) => total + Number(point.revenue || 0), 0),
      expenses: chart.reduce((total: number, point: any) => total + Number(point.expenses || 0), 0),
      hasActivity: chart.some((point: any) => Number(point.revenue || 0) > 0 || Number(point.expenses || 0) > 0),
    };
  }, [data]);

  const m = data?.metrics || {};
  const revenue = Number(m.revenue || 0);
  const profit = Number(m.profit || 0);
  const profitMargin = revenue > 0 ? Math.round((profit / revenue) * 100) : 0;
  const activeSubs = Number(m.activeSubscriptions || 0);
  const totalCustomers = Number(m.totalCustomers || 0);
  const openOrders = Number(m.openOrders || 0);
  const pendingPayments = Number(m.pendingPayments || 0);
  const expiring = Number(m.expiring || 0);
  const urgentTotal = openOrders + pendingPayments + expiring;
  const currency = data?.currency || 'EGP';

  return (
    <section className="space-y-5" dir="rtl">
      {/* Quiet Period Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] p-1">
          {presets.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => selectPeriod(item.key)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-bold transition-colors ${
                period === item.key
                  ? 'bg-[var(--gl-accent)] text-[var(--gl-accent-ink)]'
                  : 'text-[var(--gl-muted)] hover:text-[var(--gl-ink)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowDetails((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] px-3 py-1.5 text-xs font-bold text-[var(--gl-muted)] transition-colors hover:text-[var(--gl-ink)]"
        >
          <span>{showDetails ? 'إخفاء التفاصيل الإضافية' : 'تفاصيل المؤشرات'}</span>
          {showDetails ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {loading || !data ? (
        <div className="h-28 animate-pulse rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)]" />
      ) : (
        <>
          {/* Single Hairline Financial Ledger Strip (4 Hero KPIs — Zero Box Clutter) */}
          <div className="overflow-hidden rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)]">
            <div className="grid divide-y divide-[var(--gl-border)] sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x xl:divide-x-reverse">
              <div className="p-5">
                <p className="text-xs font-bold text-[var(--gl-muted)]">إيراد الفترة</p>
                <p className="mt-2.5 flex items-baseline gap-1.5">
                  <span className="gl-num text-2xl font-extrabold text-[var(--gl-ink)]">
                    {revenue.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                  </span>
                  <span className="text-xs font-bold text-[var(--gl-muted)]">{currency}</span>
                </p>
                <p className="mt-1.5 text-xs font-medium text-[var(--gl-muted)]">
                  {Number(m.orders || 0)} طلب · {Number(m.subscriptionsCreated || 0)} اشتراك جديد
                </p>
              </div>

              <div className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[var(--gl-muted)]">صافي الربح الفعلي</p>
                  {revenue > 0 ? (
                    <span
                      className="gl-num rounded-md px-2 py-0.5 text-[11px] font-bold"
                      style={{
                        backgroundColor: profit >= 0 ? 'var(--gl-success-bg)' : 'var(--gl-danger-bg)',
                        color: profit >= 0 ? 'var(--gl-success-fg)' : 'var(--gl-danger-fg)',
                      }}
                    >
                      {profitMargin}% هامش
                    </span>
                  ) : null}
                </div>
                <p className="mt-2.5 flex items-baseline gap-1.5">
                  <span className="gl-num text-2xl font-extrabold text-[var(--gl-ink)]">
                    {profit.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                  </span>
                  <span className="text-xs font-bold text-[var(--gl-muted)]">{currency}</span>
                </p>
                <p className="mt-1.5 text-xs font-medium text-[var(--gl-muted)]">
                  المصروفات: <span className="gl-num">{Number(m.expenses || 0).toLocaleString('en-US')}</span> {currency}
                </p>
              </div>

              <div className="p-5">
                <p className="text-xs font-bold text-[var(--gl-muted)]">الاشتراكات النشطة</p>
                <p className="mt-2.5 flex items-baseline gap-1.5">
                  <span className="gl-num text-2xl font-extrabold text-[var(--gl-ink)]">
                    {activeSubs.toLocaleString('en-US')}
                  </span>
                  <span className="text-xs font-bold text-[var(--gl-muted)]">اشتراك</span>
                </p>
                <p className="mt-1.5 text-xs font-medium text-[var(--gl-muted)]">
                  من إجمالي <span className="gl-num font-bold text-[var(--gl-ink)]">{totalCustomers}</span> عميل مسجّل
                </p>
              </div>

              <div className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[var(--gl-muted)]">تحتاج متابعة الآن</p>
                  {urgentTotal > 0 ? (
                    <span
                      className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold"
                      style={{ backgroundColor: 'var(--gl-warn-bg)', color: 'var(--gl-warn-fg)' }}
                    >
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--gl-warn-dot)' }} />
                      عاجل
                    </span>
                  ) : null}
                </div>
                <p className="mt-2.5 flex items-baseline gap-1.5">
                  <span className="gl-num text-2xl font-extrabold text-[var(--gl-ink)]">{urgentTotal}</span>
                  <span className="text-xs font-bold text-[var(--gl-muted)]">إجراء</span>
                </p>
                <p className="mt-1.5 text-xs font-medium text-[var(--gl-muted)]">
                  {openOrders} طلب · {pendingPayments} شحن · {expiring} تجديد
                </p>
              </div>
            </div>

            {/* Progressive Disclosure Secondary Metrics */}
            {showDetails ? (
              <div className="grid grid-cols-2 gap-px border-t border-[var(--gl-border)] bg-[var(--gl-border)] sm:grid-cols-4">
                {secondaryMetricsList.map((item) => {
                  const val = Number(m[item.key] || 0);
                  return (
                    <div key={item.key} className="bg-[var(--gl-bg)] px-4 py-3">
                      <p className="text-[11px] font-bold text-[var(--gl-muted)]">{item.label}</p>
                      <p className="gl-num mt-1 text-sm font-extrabold text-[var(--gl-ink)]">
                        {val.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                        {item.currency ? (
                          <span className="mr-1 text-[11px] font-semibold text-[var(--gl-muted)]">{currency}</span>
                        ) : null}
                      </p>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* Chart + Top Services Asymmetric Split */}
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(19rem,0.85fr)]">
            <FinancialMovementChart
              chart={data.chart}
              currency={currency}
              revenue={chartTotals.revenue}
              expenses={chartTotals.expenses}
              profit={profit}
              hasActivity={chartTotals.hasActivity}
            />
            <ServiceLeaderboard items={data.topServices || []} currency={currency} />
          </div>

          {(data.expenseCategories || []).length > 0 ? (
            <Breakdown title="توزيع بنود المصروفات" items={data.expenseCategories} currency={currency} />
          ) : null}
        </>
      )}
    </section>
  );
}

function FinancialMovementChart({
  chart,
  currency,
  revenue,
  expenses,
  profit,
  hasActivity,
}: {
  chart: Array<{ key: string; label: string; revenue: number; expenses: number }>;
  currency: string;
  revenue: number;
  expenses: number;
  profit: number;
  hasActivity: boolean;
}) {
  return (
    <section className="min-w-0 rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5">
      <div className="flex flex-col gap-3 border-b border-[var(--gl-border)] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-extrabold text-[var(--gl-ink)]">حركة الإيرادات والمصروفات</h2>
          <p className="mt-0.5 text-xs text-[var(--gl-muted)]">بيانات فعلية يومية من الطلبات والمصروفات المسجلة</p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs font-bold">
          <span className="rounded-md border border-[var(--gl-border)] bg-[var(--gl-bg)] px-2.5 py-1 text-[var(--gl-ink)]">
            إيراد <span className="gl-num">{money(revenue, currency)}</span>
          </span>
          <span
            className="rounded-md px-2.5 py-1"
            style={{ backgroundColor: 'var(--gl-danger-bg)', color: 'var(--gl-danger-fg)' }}
          >
            مصروفات <span className="gl-num">{money(expenses, currency)}</span>
          </span>
        </div>
      </div>

      {hasActivity ? (
        <>
          <div className="mt-4 h-[250px] sm:h-[290px]" dir="rtl" aria-label="مخطط حركة الإيرادات والمصروفات">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chart} margin={{ top: 10, right: 6, bottom: 0, left: 0 }} accessibilityLayer>
                <CartesianGrid vertical={false} stroke="var(--gl-chart-grid)" strokeDasharray="3 5" />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  minTickGap={28}
                  tickMargin={10}
                  tick={{ fill: 'var(--gl-chart-tick)', fontSize: 11 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width={54}
                  tickMargin={8}
                  tick={{ fill: 'var(--gl-chart-tick)', fontSize: 11 }}
                  tickFormatter={compactMoney}
                />
                <Tooltip
                  content={<FinancialTooltip currency={currency} />}
                  cursor={{ stroke: 'var(--gl-border)', strokeDasharray: '3 3' }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  name="الإيراد"
                  stroke="var(--gl-chart-rev)"
                  strokeWidth={2}
                  fill="var(--gl-chart-rev)"
                  fillOpacity={0.1}
                  activeDot={{ r: 4, fill: 'var(--gl-ink)', stroke: 'var(--gl-surface)', strokeWidth: 2 }}
                />
                <Bar
                  dataKey="expenses"
                  name="المصروفات"
                  fill="var(--gl-chart-exp)"
                  fillOpacity={0.85}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={20}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--gl-border)] pt-3 text-xs">
            <div className="flex flex-wrap gap-4 text-[var(--gl-muted)]">
              <span className="inline-flex items-center gap-1.5 font-bold">
                <i aria-hidden className="h-2 w-2 rounded-xs bg-[var(--gl-chart-rev)]" />
                الإيراد
              </span>
              <span className="inline-flex items-center gap-1.5 font-bold">
                <i aria-hidden className="h-2 w-2 rounded-xs bg-[var(--gl-chart-exp)]" />
                المصروفات
              </span>
            </div>
            <span className="font-bold text-[var(--gl-ink)]">
              صافي الربح: <span className="gl-num">{money(profit, currency)}</span>
            </span>
          </div>
        </>
      ) : (
        <div className="grid min-h-[240px] place-items-center text-center">
          <div>
            <p className="text-sm font-bold text-[var(--gl-ink)]">لا توجد حركة مالية في الفترة المختارة</p>
            <p className="mt-1 text-xs text-[var(--gl-muted)]">
              ستظهر حركة الإيرادات والمصروفات تلقائياً عند تسجيل أول طلب أو مصروف.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}

function FinancialTooltip({
  active,
  payload,
  label,
  currency,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number | string; color?: string }>;
  label?: string;
  currency: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div
      dir="rtl"
      className="min-w-44 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] px-3.5 py-2.5 shadow-xl"
    >
      <p className="text-xs font-bold text-[var(--gl-muted)]">{label}</p>
      <div className="mt-2 space-y-1">
        {payload.map((item) => (
          <div key={item.name} className="flex items-center justify-between gap-4 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--gl-muted)]">
              <i aria-hidden className="h-2 w-2 rounded-xs" style={{ backgroundColor: item.color }} />
              {item.name}
            </span>
            <b className="gl-num font-extrabold text-[var(--gl-ink)]">{money(Number(item.value || 0), currency)}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

function ServiceLeaderboard({
  items,
  currency,
}: {
  items: Array<{ name: string; amount: number; sales?: number }>;
  currency: string;
}) {
  const total = items.reduce((sum, item) => sum + Number(item.amount), 0);
  return (
    <section className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--gl-border)] pb-4">
        <div>
          <h2 className="text-sm font-extrabold text-[var(--gl-ink)]">أفضل الخدمات مبيعاً</h2>
          <p className="mt-0.5 text-xs text-[var(--gl-muted)]">حسب إيراد الفترة المختارة</p>
        </div>
        <span className="rounded-md border border-[var(--gl-border)] bg-[var(--gl-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--gl-muted)]">
          أفضل 5
        </span>
      </div>

      {items.length ? (
        <ol className="mt-2 divide-y divide-[var(--gl-border)]">
          {items.map((item, index) => {
            const share = total ? Math.round((Number(item.amount) / total) * 100) : 0;
            return (
              <li key={item.name} className="py-3 first:pt-2 last:pb-0">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex min-w-0 items-center gap-2 font-bold text-[var(--gl-ink)]">
                    <span className="gl-num text-[var(--gl-muted)]">0{index + 1}</span>
                    <span className="truncate">{item.name}</span>
                  </span>
                  <span className="gl-num shrink-0 font-extrabold text-[var(--gl-ink)]">
                    {Number(item.amount).toLocaleString('en-US', { maximumFractionDigits: 2 })} {currency}
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--gl-subtle)]">
                    <div
                      className="h-full rounded-full bg-[var(--gl-ink)]/75"
                      style={{ width: `${share}%` }}
                    />
                  </div>
                  <span className="gl-num text-[11px] font-bold text-[var(--gl-muted)]">
                    {item.sales || 0} · {share}%
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="py-10 text-center text-xs text-[var(--gl-muted)]">لا توجد مبيعات خدمات خلال هذه الفترة.</p>
      )}
    </section>
  );
}

function Breakdown({ title, items, currency }: { title: string; items: any[]; currency: string }) {
  const max = items[0]?.amount || 1;
  return (
    <section className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-5">
      <h2 className="border-b border-[var(--gl-border)] pb-3 text-sm font-extrabold text-[var(--gl-ink)]">{title}</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <div key={item.name}>
            <div className="flex justify-between gap-2 text-xs">
              <span className="truncate font-bold text-[var(--gl-muted)]">{item.name}</span>
              <span className="gl-num shrink-0 font-extrabold text-[var(--gl-ink)]">
                {Number(item.amount).toLocaleString('en-US')} {currency}
              </span>
            </div>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[var(--gl-subtle)]">
              <div
                className="h-full rounded-full bg-[var(--gl-ink)]/70"
                style={{ width: `${Math.min(100, (item.amount / max) * 100)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
