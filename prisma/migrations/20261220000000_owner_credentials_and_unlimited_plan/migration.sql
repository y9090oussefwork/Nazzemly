-- Add AES-256-GCM encrypted merchant credential column (readable only by super_admin)
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "ownerCredentialEncrypted" TEXT;

-- Ensure the Unlimited plan exists by default (limits = -1 mean unlimited)
INSERT INTO "Plan" (
  "id",
  "code",
  "name",
  "priceMonthly",
  "priceYearly",
  "maxUsers",
  "maxCustomers",
  "maxMessages",
  "features",
  "isActive",
  "createdAt",
  "updatedAt"
)
VALUES (
  'plan_unlimited_default',
  'unlimited',
  'بلا حدود',
  600.00,
  6000.00,
  -1,
  -1,
  -1,
  ARRAY['crm', 'tasks', 'deals', 'telegram_bot', 'automations', 'broadcasts', 'payments', 'reports', 'audit', 'priority_support', 'unlimited'],
  true,
  NOW(),
  NOW()
)
ON CONFLICT ("code") DO NOTHING;
