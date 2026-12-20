export const UNLIMITED_LIMIT = -1;

export function isUnlimited(limit: number | null | undefined): boolean {
  return typeof limit === 'number' && limit < 0;
}

export function isWithinLimit(currentCount: number, maxLimit: number | null | undefined): boolean {
  if (isUnlimited(maxLimit)) return true;
  if (typeof maxLimit !== 'number') return true;
  return currentCount < maxLimit;
}

export function formatLimitNumber(limit: number | null | undefined, unit?: string): string {
  if (isUnlimited(limit)) return 'بلا حدود';
  const formatted = new Intl.NumberFormat('en-US').format(Math.max(0, Number(limit) || 0));
  return unit ? `${formatted} ${unit}` : formatted;
}

export function formatLimitSummary(maxCustomers: number, maxUsers: number): string {
  const customersText = isUnlimited(maxCustomers)
    ? 'عملاء بلا حدود'
    : `حتى ${new Intl.NumberFormat('en-US').format(maxCustomers)} عميل`;
  const usersText = isUnlimited(maxUsers)
    ? 'مستخدمين بلا حدود'
    : `${new Intl.NumberFormat('en-US').format(maxUsers)} مستخدم`;
  return `${customersText} · ${usersText}`;
}

export function formatMessagesLimit(maxMessages: number): string {
  if (isUnlimited(maxMessages)) return 'رسائل وحملات بلا حدود';
  return `حتى ${new Intl.NumberFormat('en-US').format(Math.max(0, maxMessages))} رسالة`;
}

export const PLAN_FEATURE_OPTIONS: Array<{ code: string; label: string }> = [
  { code: 'crm', label: 'إدارة العملاء والاشتراكات' },
  { code: 'tasks', label: 'المهام والمتابعات' },
  { code: 'deals', label: 'الصفقات والمبيعات' },
  { code: 'telegram_bot', label: 'بوت تيليجرام المتكامل' },
  { code: 'automations', label: 'التذكيرات والأتمتة' },
  { code: 'broadcasts', label: 'الحملات والرسائل الجماعية' },
  { code: 'payments', label: 'التحصيل اليدوي والمحفظة' },
  { code: 'reports', label: 'التقارير والأرباح' },
  { code: 'audit', label: 'سجل التدقيق والأمان' },
  { code: 'priority_support', label: 'دعم فني بأولوية' },
  { code: 'unlimited', label: 'استخدام مفتوح بلا قيود' },
];

const FEATURE_LABEL_MAP = new Map(PLAN_FEATURE_OPTIONS.map((item) => [item.code, item.label]));

export function formatFeatureLabel(code: string): string {
  return FEATURE_LABEL_MAP.get(code.trim()) || code;
}

const AUDIT_ACTION_LABELS: Record<string, string> = {
  'auth.login': 'تسجيل دخول',
  'auth.login_failed': 'محاولة دخول فاشلة',
  'auth.logout': 'تسجيل خروج',
  'tenant.created': 'إنشاء متجر جديد',
  'tenant.self_registered': 'تسجيل متجر ذاتي',
  'tenant.registered_from_referral': 'تسجيل متجر عبر إحالة',
  'tenant.subscription_updated': 'تحديث اشتراك متجر',
  'billing.recharge_requested': 'طلب شحن رصيد',
  'billing.recharge_approved': 'اعتماد شحن رصيد',
  'billing.recharge_rejected': 'رفض شحن رصيد',
  'billing.plan_renewed': 'تجديد باقة المنصة',
  'plan.created': 'إنشاء باقة جديدة',
  'plan.updated': 'تحديث باقة',
  'plan.toggled': 'تغيير حالة باقة',
  'plan.deleted': 'حذف باقة',
  'user.password_changed': 'تغيير كلمة مرور',
  'user.password_reset_by_owner': 'إعادة تعيين كلمة مرور من المالك',
  'user.status_updated_by_owner': 'تعديل حالة مستخدم من المالك',
  'user.unlocked_by_owner': 'فك قفل حساب مستخدم',
  'referral.settings_updated': 'تحديث إعدادات الإحالة',
  'referral.payout_reviewed': 'مراجعة طلب سحب إحالة',
  'owner.impersonation_started': 'دخول المالك لإدارة المتجر',
  'owner.impersonation_ended': 'خروج المالك من إدارة المتجر',
};

export function formatAuditAction(action: string): string {
  return AUDIT_ACTION_LABELS[action] || action;
}

export function generateStrongPassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#%&*';
  const all = upper + lower + digits + symbols;
  const pick = (pool: string) => pool[Math.floor(Math.random() * pool.length)];
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < Math.max(10, length)) {
    chars.push(pick(all));
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export function buildMerchantLoginShareText(input: {
  storeName: string;
  username: string;
  password: string | null;
  loginUrl: string;
}): string {
  const lines = [
    `مرحباً بك في نظام نظّملي (Nazzemly) — متجر: ${input.storeName}`,
    `رابط الدخول: ${input.loginUrl}`,
    `اسم المستخدم: ${input.username}`,
  ];
  if (input.password) {
    lines.push(`كلمة المرور: ${input.password}`);
  }
  return lines.join('\n');
}
