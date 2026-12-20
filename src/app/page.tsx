import Link from 'next/link';
import {
  ArrowLeft,
  Bot,
  Check,
  ChevronLeft,
  CircleHelp,
  CreditCard,
  FileText,
  Globe2,
  PackageCheck,
  Sparkles,
  Store,
  UsersRound,
  WalletCards,
} from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { SiteHeader } from '@/components/public/site-header';
import {
  formatFeatureLabel,
  formatLimitSummary,
  formatMessagesLimit,
  isUnlimited,
} from '@/lib/plan-limits';

export const dynamic = 'force-dynamic';

type MarketingPlan = {
  code: string;
  name: string;
  priceMonthly: number;
  priceYearly: number | null;
  maxUsers: number;
  maxCustomers: number;
  maxMessages: number;
  features: string[];
};

type MarketingData = {
  plans: MarketingPlan[];
  referralEnabled: boolean;
  referralRate: number | null;
  referralDiscount: number | null;
};

let marketingCache: { data: MarketingData; expiresAt: number } | null = null;

async function getMarketingData(): Promise<MarketingData> {
  if (marketingCache && Date.now() < marketingCache.expiresAt) {
    return marketingCache.data;
  }
  try {
    const [plans, referralSettings] = await Promise.all([
      prisma.plan.findMany({
        where: { isActive: true },
        orderBy: { priceMonthly: 'asc' },
        select: {
          code: true,
          name: true,
          priceMonthly: true,
          priceYearly: true,
          maxUsers: true,
          maxCustomers: true,
          maxMessages: true,
          features: true,
        },
      }),
      prisma.referralSettings.findUnique({
        where: { id: 'default' },
        select: { isEnabled: true, defaultCommissionRate: true, firstMonthDiscountAmount: true },
      }),
    ]);

    const data: MarketingData = {
      plans: plans.map((plan) => ({
        ...plan,
        priceMonthly: Number(plan.priceMonthly),
        priceYearly: plan.priceYearly ? Number(plan.priceYearly) : null,
      })),
      referralEnabled: referralSettings?.isEnabled === true,
      referralRate: referralSettings?.isEnabled ? Number(referralSettings.defaultCommissionRate) : null,
      referralDiscount: referralSettings?.isEnabled ? Number(referralSettings.firstMonthDiscountAmount) : null,
    };
    marketingCache = { data, expiresAt: Date.now() + 15_000 };
    return data;
  } catch {
    return { plans: [], referralEnabled: false, referralRate: null, referralDiscount: null };
  }
}

function money(value: number) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value);
}

const capabilities = [
  {
    icon: WalletCards,
    title: 'طلبات وتنفيذ بترتيب واحد',
    body: 'كل طلب يبدأ واضحًا، ثم يتحول إلى اشتراك أو متابعة تفعيل. تعرف دائمًا ما يحتاج تدخلًا الآن.',
  },
  {
    icon: Bot,
    title: 'بوت للبيع والدعم',
    body: 'اعرض خدماتك واستقبل بيانات التحويل والطلبات من تيليجرام، ثم تابعها من لوحة واحدة.',
  },
  {
    icon: UsersRound,
    title: 'ملف كامل لكل عميل',
    body: 'اشتراكاته ومدفوعاته وملاحظاتك وتاريخه التجاري في مكان واحد سهل الرجوع إليه.',
  },
  {
    icon: CreditCard,
    title: 'محفظة وتجديد مفهوم',
    body: 'اشحن رصيدك يدويًا، تابع حالة اشتراكك، وجدّد الباقة والمدة التي تناسب متجرك.',
  },
  {
    icon: FileText,
    title: 'بياناتك منظمة وقابلة للتصدير',
    body: 'راجع الأداء واحتفظ بنسخة من بيانات متجرك عندما تحتاج إليها.',
  },
];

const faqs = [
  [
    'هل أحتاج إلى بطاقة عند التسجيل؟',
    'لا. تبدأ تجربة مجانية لمدة 14 يومًا، ثم تختار الباقة المناسبة وتجدد من محفظة المنصة.',
  ],
  [
    'هل أحتاج إلى بوت تيليجرام لتشغيل المتجر؟',
    'لا. يمكنك إدارة عملك كاملًا من اللوحة، ويكون البوت قناة إضافية للبيع والدعم عندما تكون جاهزًا.',
  ],
  [
    'هل يمكنني إضافة فريق إلى متجري؟',
    'نعم. أضف أعضاء فريقك وحدد صلاحياتهم من الإعدادات حسب مهامهم.',
  ],
];

const operatingAreas = [
  ['العملاء', 'ملف واحد لكل عميل: بياناته، ملاحظاتك، اشتراكاته، مدفوعاته وسجل التواصل.'],
  ['الخدمات والمخزون', 'باقات متعددة، أسعار واضحة، حسابات خاصة أو مشتركة، ومخزون يعرف التاجر المتاح منه فورًا.'],
  ['الطلبات والتفعيل', 'تتابع الطلب من تأكيد التحويل إلى التسليم، أو تجمع البيانات اللازمة للتفعيل وتحدّث العميل بالحالة.'],
  ['التجديد والضمان', 'تنبيهات قبل الانتهاء، تواصل سريع، تجديد منظم، وتوثيق حالات الضمان والاستبدال عند الحاجة.'],
];

export default async function Home() {
  const { plans, referralEnabled, referralRate, referralDiscount } = await getMarketingData();

  return (
    <main dir="rtl" className="public-shell min-h-dvh overflow-x-clip bg-[var(--gl-bg)] text-[var(--gl-ink)]">
      <SiteHeader />

      {/* Hero Section (Graphite Ledger) */}
      <section className="relative isolate overflow-hidden border-b border-[var(--gl-border)]">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-16 lg:px-10 lg:py-24">
          <div>
            <div className="inline-flex items-center gap-2 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] px-3 py-1.5 text-xs font-bold text-[var(--gl-ink)]">
              <Sparkles className="size-3.5 text-[var(--gl-muted)]" />
              تجربة مجانية لمدة 14 يومًا
            </div>
            <h1 className="mt-6 max-w-3xl text-4xl font-extrabold leading-[1.16] tracking-[-0.025em] text-[var(--gl-ink)] sm:text-[2.75rem] lg:text-5xl">
              تشغيل تجارتك الرقمية،
              <br />
              بوضوح من أول طلب.
            </h1>
            <p className="mt-6 max-w-xl text-base font-medium leading-8 text-[var(--gl-muted)] sm:text-lg">
              نظّملي يجمع العملاء والطلبات والاشتراكات والتجديدات في مساحة تشغيل واحدة، لتعرف الخطوة التالية دون فتح ملفات أو البحث في المحادثات.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/register"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[var(--gl-accent)] px-6 text-base font-extrabold text-[var(--gl-accent-ink)] transition hover:opacity-90 active:translate-y-px"
              >
                أنشئ متجرك مجانًا <ArrowLeft className="size-5" />
              </Link>
              <a
                href="#workflow"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] px-6 text-base font-bold text-[var(--gl-ink)] transition hover:bg-[var(--gl-subtle)]"
              >
                شاهد كيف يعمل <ChevronLeft className="size-5" />
              </a>
            </div>
            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-xs font-bold text-[var(--gl-muted)]">
              {['بدون دفع عند التسجيل', 'واجهة عربية هادئة', 'ابدأ خلال دقائق'].map((item) => (
                <span key={item} className="inline-flex items-center gap-2">
                  <Check className="size-4 text-[var(--gl-success-fg)]" strokeWidth={2.5} />
                  {item}
                </span>
              ))}
            </div>
          </div>

          {/* Graphite Ledger Product Preview Card */}
          <div className="relative mx-auto w-full max-w-xl">
            <div className="overflow-hidden rounded-2xl border border-[var(--gl-border)] bg-[var(--gl-surface)]">
              <div className="flex items-center justify-between border-b border-[var(--gl-border)] px-5 py-4 sm:px-6">
                <div>
                  <p className="text-sm font-extrabold text-[var(--gl-ink)]">مسار الطلب في نظّملي</p>
                  <p className="mt-0.5 text-xs font-medium text-[var(--gl-muted)]">
                    مثال توضيحي لطريقة العمل داخل المنصة
                  </p>
                </div>
                <Store className="size-5 text-[var(--gl-muted)]" />
              </div>

              {/* Hairline 3-column Ledger Strip */}
              <div className="grid grid-cols-3 divide-x divide-x-reverse divide-[var(--gl-border)] border-b border-[var(--gl-border)]">
                {[
                  ['طلب جديد', '01', false],
                  ['بانتظار التفعيل', '01', false],
                  ['اشتراك نشط', '28', true],
                ].map(([label, count, active]) => (
                  <div key={String(label)} className="p-4 sm:p-5">
                    <p className="text-[11px] font-bold text-[var(--gl-muted)]">{label}</p>
                    <p
                      className={`gl-num mt-2 text-2xl font-extrabold sm:text-3xl ${
                        active ? 'text-[var(--gl-success-fg)]' : 'text-[var(--gl-ink)]'
                      }`}
                    >
                      {count}
                    </p>
                  </div>
                ))}
              </div>

              <div className="p-4 sm:p-5">
                <div className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-extrabold text-[var(--gl-ink)]">GPT Plus Shared</p>
                      <p className="mt-1 text-xs font-medium text-[var(--gl-muted)]">
                        طلب عميل جديد، تم تسجيل التحويل
                      </p>
                    </div>
                    <span
                      style={{ backgroundColor: 'var(--gl-success-bg)', color: 'var(--gl-success-fg)' }}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-bold"
                    >
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--gl-success-dot)' }} />
                      جاهز للتنفيذ
                    </span>
                  </div>
                  <div className="mt-4 grid grid-cols-[auto_1fr] items-center gap-3 border-t border-[var(--gl-border)] pt-4">
                    <span className="grid size-9 place-items-center rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] text-[var(--gl-ink)]">
                      <Bot className="size-4" />
                    </span>
                    <p className="text-xs font-medium leading-6 text-[var(--gl-muted)]">
                      يُرسل البوت بيانات الطلب للوحة، لتكمل التسليم أو تتابع التفعيل.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-3 rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] px-4 py-3 sm:absolute sm:-bottom-4 sm:-left-3 sm:mt-0">
              <p className="text-[10px] font-bold text-[var(--gl-muted)]">الخطوة التالية</p>
              <p className="mt-0.5 text-xs font-extrabold text-[var(--gl-ink)]">اعتماد الطلب وتسليم الخدمة</p>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-7xl px-5 py-20 sm:px-8 sm:py-28 lg:px-10">
        <div className="grid gap-12 lg:grid-cols-[0.76fr_1.24fr] lg:gap-16">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <h2 className="max-w-md text-3xl font-extrabold leading-[1.22] tracking-[-0.02em] text-[var(--gl-ink)] sm:text-4xl">
              مساحة تشغيل واحدة لكل ما يخص متجرك.
            </h2>
            <p className="mt-5 max-w-md text-base font-medium leading-8 text-[var(--gl-muted)]">
              بدل أن تلاحق التفاصيل بين جداول ومحادثات، اعمل من تدفق واضح يحافظ على سياق العميل والخدمة والدفع.
            </p>
            <Link
              href="/register"
              className="mt-8 inline-flex items-center gap-2 text-sm font-extrabold text-[var(--gl-ink)] underline underline-offset-4 hover:opacity-80"
            >
              ابدأ بمتجر تجريبي <ArrowLeft className="size-4" />
            </Link>
          </div>
          <div className="divide-y divide-[var(--gl-border)] border-y border-[var(--gl-border)]">
            {capabilities.map((feature, index) => {
              const Icon = feature.icon;
              return (
                <article key={feature.title} className="grid gap-4 py-6 sm:grid-cols-[auto_1fr_auto] sm:items-start sm:gap-6">
                  <span className="grid size-10 place-items-center rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] text-[var(--gl-ink)]">
                    <Icon className="size-5" strokeWidth={1.75} />
                  </span>
                  <div>
                    <h3 className="text-lg font-extrabold text-[var(--gl-ink)]">{feature.title}</h3>
                    <p className="mt-2 max-w-xl text-sm font-medium leading-7 text-[var(--gl-muted)]">
                      {feature.body}
                    </p>
                  </div>
                  <span className="gl-num text-sm font-bold text-[var(--gl-muted)]">0{index + 1}</span>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Workflow */}
      <section id="workflow" className="border-y border-[var(--gl-border)] bg-[var(--gl-surface)] py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-extrabold leading-[1.22] tracking-[-0.02em] text-[var(--gl-ink)] sm:text-4xl">
              لا تحتاج إلى خبرة تقنية لتبدأ.
            </h2>
            <p className="mt-4 text-base font-medium leading-8 text-[var(--gl-muted)]">
              تبدأ من الأساسيات التي يحتاجها متجرك، ثم تتوسع في البوت والفريق والحملات عندما تصبح مستعدًا.
            </p>
          </div>
          <ol className="mt-12 grid overflow-hidden rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] sm:grid-cols-3">
            {[
              ['أنشئ متجرك', 'اكتب اسم نشاطك وأنشئ حسابك. تبدأ التجربة مباشرة لمدة 14 يومًا.'],
              ['أضف خدماتك', 'أضف الباقات والمخزون وطريقة تسليم كل خدمة كما تعمل بها فعليًا.'],
              ['شغّل المبيعات', 'تابع الطلبات والعملاء من اللوحة، واربط البوت عندما تكون جاهزًا.'],
            ].map(([title, body], index) => (
              <li
                key={title}
                className="border-b border-[var(--gl-border)] p-6 last:border-b-0 sm:border-b-0 sm:border-l sm:last:border-l-0 sm:p-7"
              >
                <span className="gl-num text-sm font-extrabold text-[var(--gl-muted)]">0{index + 1}</span>
                <h3 className="mt-7 text-xl font-extrabold text-[var(--gl-ink)]">{title}</h3>
                <p className="mt-3 text-sm font-medium leading-7 text-[var(--gl-muted)]">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Operating Areas */}
      <section className="mx-auto max-w-7xl px-5 py-20 sm:px-8 sm:py-28 lg:px-10">
        <div className="grid gap-12 lg:grid-cols-[1.04fr_0.96fr] lg:items-start lg:gap-16">
          <div>
            <h2 className="max-w-2xl text-3xl font-extrabold leading-[1.22] tracking-[-0.02em] text-[var(--gl-ink)] sm:text-4xl">
              من الخدمة إلى التجديد، لا تفقد أي تفصيلة.
            </h2>
            <p className="mt-5 max-w-xl text-base font-medium leading-8 text-[var(--gl-muted)]">
              نظّملي مصمم لتجارة الاشتراكات الرقمية فعلًا، لذلك لا يكتفي بتسجيل العميل أو الفاتورة. يربط ما تبيعه بما يحتاجه العميل وما يجب أن يفعله فريقك بعدها.
            </p>
            <div className="mt-8 border-y border-[var(--gl-border)]">
              <div className="grid grid-cols-[auto_1fr] items-center gap-4 py-5">
                <span className="grid size-10 place-items-center rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] text-[var(--gl-ink)]">
                  <PackageCheck className="size-5" strokeWidth={1.75} />
                </span>
                <p className="text-sm font-bold leading-7 text-[var(--gl-ink)]">
                  حدد لكل خدمة طريقة تسليمها: تفعيل يدوي، بيانات حساب، رابط، دعوة بريد أو طلب معلومات من العميل.
                </p>
              </div>
              <div className="grid grid-cols-[auto_1fr] items-center gap-4 border-t border-[var(--gl-border)] py-5">
                <span className="grid size-10 place-items-center rounded-lg border border-[var(--gl-border)] bg-[var(--gl-surface)] text-[var(--gl-ink)]">
                  <Bot className="size-5" strokeWidth={1.75} />
                </span>
                <p className="text-sm font-bold leading-7 text-[var(--gl-ink)]">
                  اجعل البوت قناة بيع ودعم اختيارية، بينما يبقى كل شيء قابلًا للإدارة من لوحة متجرك.
                </p>
              </div>
            </div>
          </div>
          <div className="divide-y divide-[var(--gl-border)] border-y border-[var(--gl-border)]">
            {operatingAreas.map(([title, body]) => (
              <article key={title} className="grid grid-cols-[minmax(7rem,0.42fr)_1fr] gap-5 py-6 sm:gap-8">
                <h3 className="text-base font-extrabold text-[var(--gl-ink)]">{title}</h3>
                <p className="text-sm font-medium leading-7 text-[var(--gl-muted)]">{body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Storefront Preview */}
      <section id="storefront" className="border-y border-[var(--gl-border)] bg-[var(--gl-surface)] py-20 sm:py-28">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-[0.96fr_1.04fr] lg:items-center lg:px-10">
          <div>
            <div
              style={{ backgroundColor: 'var(--gl-warn-bg)', color: 'var(--gl-warn-fg)' }}
              className="inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-bold"
            >
              <Globe2 className="size-4" />
              ميزة قيد التطوير
            </div>
            <h2 className="mt-6 max-w-xl text-3xl font-extrabold leading-[1.22] tracking-[-0.02em] text-[var(--gl-ink)] sm:text-4xl">
              موقع خدمات خاص بكل تاجر.
            </h2>
            <p className="mt-5 max-w-xl text-base font-medium leading-8 text-[var(--gl-muted)]">
              نعمل على إضافة واجهة متجر عامة لكل تاجر، تعرض نشاطه وخدماته وأسعاره وطرق التواصل والأسئلة الشائعة. ستتصل بالخدمات والباقات الموجودة لديه، لتكون امتدادًا طبيعيًا للبوت ولوحة التحكم.
            </p>
            <p className="mt-6 max-w-xl border-r-2 border-[var(--gl-border)] pr-4 text-sm font-bold leading-7 text-[var(--gl-ink)]">
              هذه الميزة غير مفعّلة الآن ولن تظهر للتجار قبل اكتمالها واختبارها. عند الإطلاق، سيحصل كل تاجر على رابط متجر ويمكنه ربط دومينه الخاص لاحقًا.
            </p>
          </div>
          <div className="overflow-hidden rounded-2xl border border-[var(--gl-border)] bg-[var(--gl-bg)]">
            <div className="flex items-center justify-between border-b border-[var(--gl-border)] px-5 py-4">
              <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--gl-ink)]">
                <Store className="size-4 text-[var(--gl-muted)]" />
                متجر التاجر
              </div>
              <span
                style={{ backgroundColor: 'var(--gl-warn-bg)', color: 'var(--gl-warn-fg)' }}
                className="rounded-md px-2 py-0.5 text-[10px] font-bold"
              >
                قيد التطوير
              </span>
            </div>
            <div className="p-5 sm:p-6">
              <div className="border-b border-[var(--gl-border)] pb-5">
                <p className="text-xl font-extrabold text-[var(--gl-ink)]">واجهة واضحة لخدمات التاجر</p>
                <p className="mt-2 text-sm font-medium text-[var(--gl-muted)]">
                  اسم النشاط، وصفه، وسائل التواصل، وخدماته في مكان عام واحد.
                </p>
              </div>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-4">
                  <p className="text-sm font-extrabold text-[var(--gl-ink)]">الخدمات والباقات</p>
                  <p className="mt-2 text-xs font-medium leading-6 text-[var(--gl-muted)]">
                    تصنيفات، أسعار، مدة الاشتراك وتوفر الخدمة.
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-4">
                  <p className="text-sm font-extrabold text-[var(--gl-ink)]">التواصل والشراء</p>
                  <p className="mt-2 text-xs font-medium leading-6 text-[var(--gl-muted)]">
                    زر بوت أو واتساب، وطرق دفع ومعلومات دعم التاجر.
                  </p>
                </div>
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-[var(--gl-border)] pt-4 text-xs font-bold text-[var(--gl-muted)]">
                <span>تصور للميزة القادمة</span>
                <span className="text-[var(--gl-ink)]">سيتم إطلاقها بعد الاختبار</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="mx-auto max-w-7xl px-5 py-20 sm:px-8 sm:py-28 lg:px-10">
        <div className="max-w-2xl">
          <h2 className="text-3xl font-extrabold leading-[1.22] tracking-[-0.02em] text-[var(--gl-ink)] sm:text-4xl">
            اختر باقة تتماشى مع مرحلة متجرك.
          </h2>
          <p className="mt-4 text-base font-medium leading-8 text-[var(--gl-muted)]">
            ابدأ التجربة بلا دفع. عند الانتهاء، تجدّد من محفظة المنصة بالباقة والمدة التي تختارها.
          </p>
        </div>

        {plans.length ? (
          <div className="mt-12 grid gap-4 lg:grid-cols-3">
            {plans.map((plan, index) => {
              const isFeatured = plan.code === 'unlimited' || (plans.length <= 2 && index === 1);
              const allUnlimited = isUnlimited(plan.maxCustomers) && isUnlimited(plan.maxUsers);
              return (
                <article
                  key={plan.code}
                  className={`flex min-h-96 flex-col rounded-xl border p-6 ${
                    isFeatured
                      ? 'border-[var(--gl-ink)]/40 bg-[var(--gl-subtle)]'
                      : 'border-[var(--gl-border)] bg-[var(--gl-surface)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="text-xl font-extrabold text-[var(--gl-ink)]">{plan.name}</h3>
                      <p className="mt-1.5 text-xs font-bold text-[var(--gl-muted)]">
                        {formatLimitSummary(plan.maxCustomers, plan.maxUsers)}
                      </p>
                    </div>
                    {allUnlimited ? (
                      <span className="rounded-md bg-[var(--gl-accent)] px-2.5 py-1 text-[10px] font-extrabold text-[var(--gl-accent-ink)]">
                        بلا حدود
                      </span>
                    ) : isFeatured ? (
                      <span className="rounded-md bg-[var(--gl-accent)] px-2.5 py-1 text-[10px] font-extrabold text-[var(--gl-accent-ink)]">
                        اختيار شائع
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-8 border-b border-[var(--gl-border)] pb-6">
                    <span className="gl-num text-4xl font-extrabold text-[var(--gl-ink)]">
                      {money(plan.priceMonthly)}
                    </span>
                    <span className="mr-1.5 text-sm font-bold text-[var(--gl-muted)]">ج.م شهريًا</span>
                    {plan.priceYearly ? (
                      <p className="mt-2 text-xs font-bold text-[var(--gl-muted)]">
                        سنويًا: <span className="gl-num text-[var(--gl-ink)]">{money(plan.priceYearly)}</span> ج.م
                      </p>
                    ) : null}
                  </div>

                  <ul className="mt-6 space-y-3 text-sm font-medium text-[var(--gl-ink)]">
                    {plan.features.slice(0, 5).map((feature) => (
                      <li key={feature} className="flex gap-2">
                        <Check className="mt-0.5 size-4 shrink-0 text-[var(--gl-success-fg)]" strokeWidth={2.5} />
                        {formatFeatureLabel(feature)}
                      </li>
                    ))}
                    <li className="flex gap-2">
                      <Check className="mt-0.5 size-4 shrink-0 text-[var(--gl-success-fg)]" strokeWidth={2.5} />
                      {formatMessagesLimit(plan.maxMessages)}
                    </li>
                  </ul>

                  <Link
                    href="/register"
                    className={`mt-auto inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-extrabold transition active:translate-y-px ${
                      isFeatured
                        ? 'bg-[var(--gl-accent)] text-[var(--gl-accent-ink)] hover:opacity-90'
                        : 'border border-[var(--gl-border)] bg-[var(--gl-bg)] text-[var(--gl-ink)] hover:bg-[var(--gl-subtle)]'
                    }`}
                  >
                    ابدأ التجربة <ArrowLeft className="size-4" />
                  </Link>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="mt-12 rounded-xl border border-[var(--gl-border)] bg-[var(--gl-surface)] p-8 text-center">
            <p className="text-lg font-extrabold text-[var(--gl-ink)]">أنشئ حسابك التجريبي الآن</p>
            <p className="mt-2 text-sm font-medium text-[var(--gl-muted)]">
              ستظهر الباقات المتاحة في صفحة الحساب والفوترة بعد التسجيل.
            </p>
            <Link
              href="/register"
              className="mt-5 inline-flex rounded-lg bg-[var(--gl-accent)] px-5 py-3 text-sm font-extrabold text-[var(--gl-accent-ink)]"
            >
              ابدأ مجانًا
            </Link>
          </div>
        )}
      </section>

      {/* Referral */}
      <section id="referral" className="border-y border-[var(--gl-border)] bg-[var(--gl-surface)] py-20 sm:py-24">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:px-10">
          <div>
            <h2 className="max-w-xl text-3xl font-extrabold leading-[1.22] tracking-[-0.02em] text-[var(--gl-ink)] sm:text-4xl">
              دعوة مفيدة لصديقك، ومكافأة مستمرة لك.
            </h2>
            <p className="mt-4 max-w-xl text-base font-medium leading-8 text-[var(--gl-muted)]">
              أنشئ متجرك، شارك رابط الإحالة الخاص بك، وتابع الدعوات والأرباح داخل حسابك.
            </p>
            <Link
              href="/register"
              className="mt-8 inline-flex min-h-12 items-center gap-2 rounded-lg bg-[var(--gl-accent)] px-5 text-sm font-extrabold text-[var(--gl-accent-ink)] transition hover:opacity-90 active:translate-y-px"
            >
              أنشئ حسابك وابدأ <ArrowLeft className="size-4" />
            </Link>
          </div>
          <div className="rounded-xl border border-[var(--gl-border)] bg-[var(--gl-bg)] p-6 sm:p-7">
            <p className="text-sm font-extrabold text-[var(--gl-ink)]">برنامج الإحالة داخل المنصة</p>
            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <div>
                <p className="gl-num text-3xl font-extrabold text-[var(--gl-ink)]">
                  {referralEnabled && referralRate !== null ? `${money(referralRate)}%` : 'متاح'}
                </p>
                <p className="mt-2 text-xs font-medium leading-6 text-[var(--gl-muted)]">
                  نسبة المكافأة تحددها إدارة المنصة وتظهر لك في محفظة الإحالات.
                </p>
              </div>
              <div>
                <p className="gl-num text-3xl font-extrabold text-[var(--gl-ink)]">
                  {referralEnabled && referralDiscount !== null ? `${money(referralDiscount)} ج.م` : 'عرض'}
                </p>
                <p className="mt-2 text-xs font-medium leading-6 text-[var(--gl-muted)]">
                  خصم تسجيل عبر الإحالة، إن كان مفعّلًا، يطبق تلقائيًا على أول اشتراك مدفوع.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-7xl px-5 py-20 sm:px-8 sm:py-28 lg:px-10">
        <div className="grid gap-10 lg:grid-cols-[0.78fr_1.22fr] lg:gap-16">
          <div>
            <h2 className="text-3xl font-extrabold leading-[1.22] tracking-[-0.02em] text-[var(--gl-ink)] sm:text-4xl">
              أسئلة قبل أن تبدأ.
            </h2>
            <p className="mt-4 max-w-md text-base font-medium leading-8 text-[var(--gl-muted)]">
              وضوح كامل من أول خطوة. وإذا احتجت مساعدة، تجد الدعم من داخل حسابك.
            </p>
          </div>
          <div className="divide-y divide-[var(--gl-border)] border-y border-[var(--gl-border)]">
            {faqs.map(([question, answer]) => (
              <details key={question} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-extrabold text-[var(--gl-ink)] marker:content-none">
                  <span>{question}</span>
                  <CircleHelp className="size-5 shrink-0 text-[var(--gl-muted)] transition-transform duration-200 group-open:rotate-12" />
                </summary>
                <p className="mt-3 max-w-2xl text-sm font-medium leading-7 text-[var(--gl-muted)]">{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Strip */}
      <section className="border-t border-[var(--gl-border)] bg-[var(--gl-surface)]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-7 px-5 py-10 sm:px-8 md:flex-row md:items-end lg:px-10">
          <div>
            <p className="text-2xl font-extrabold text-[var(--gl-ink)]">جاهز لتنظيم تجارتك؟</p>
            <p className="mt-2 text-sm font-medium text-[var(--gl-muted)]">
              ابدأ التجربة المجانية، ثم جهّز متجرك بالترتيب الذي يناسبك.
            </p>
          </div>
          <Link
            href="/register"
            className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-[var(--gl-accent)] px-5 text-sm font-extrabold text-[var(--gl-accent-ink)] transition hover:opacity-90 active:translate-y-px"
          >
            أنشئ متجرك <ArrowLeft className="size-4" />
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[var(--gl-border)] bg-[var(--gl-bg)]">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 sm:px-8 md:grid-cols-[1fr_auto_auto] lg:px-10">
          <div>
            <p className="font-[family-name:var(--font-geist-sans)] text-lg font-extrabold tracking-[-0.04em] text-[var(--gl-ink)]">
              Nazzemly
            </p>
            <p className="mt-1 text-sm font-bold text-[var(--gl-muted)]">نظّملي</p>
            <p className="mt-4 max-w-xs text-xs font-medium leading-6 text-[var(--gl-muted)]">
              منصة تشغيل بسيطة لإدارة الخدمات والاشتراكات الرقمية.
            </p>
          </div>
          <div>
            <p className="text-xs font-extrabold text-[var(--gl-muted)]">استكشف</p>
            <div className="mt-3 grid gap-2 text-sm font-bold text-[var(--gl-ink)]">
              <a href="#features" className="hover:opacity-75">المزايا</a>
              <a href="#pricing" className="hover:opacity-75">الباقات</a>
              <a href="#referral" className="hover:opacity-75">الإحالة</a>
            </div>
          </div>
          <div>
            <p className="text-xs font-extrabold text-[var(--gl-muted)]">الحساب</p>
            <div className="mt-3 grid gap-2 text-sm font-bold text-[var(--gl-ink)]">
              <Link href="/login" className="hover:opacity-75">تسجيل الدخول</Link>
              <Link href="/register" className="hover:opacity-75">إنشاء متجر</Link>
            </div>
          </div>
        </div>
        <div className="border-t border-[var(--gl-border)]">
          <div className="mx-auto max-w-7xl px-5 py-5 text-xs font-medium text-[var(--gl-muted)] sm:px-8 lg:px-10">
            © {new Date().getFullYear()} Nazzemly. جميع الحقوق محفوظة.
          </div>
        </div>
      </footer>
    </main>
  );
}
