-- ============================================================================
-- MATINIXX — Migration 002: Seed Locked Business Policy, General Ledger Chart
-- of Accounts, and 8-Role Admin RBAC Matrix
-- ============================================================================

-- 1. Seed Double-Entry Chart of Accounts
INSERT INTO company_accounts (account_code, account_name, account_type) VALUES
    ('1000_CASH_SETTLED_AD_REV', 'Settled Advertising Cash Bank Account', 'asset'),
    ('1100_EMERGENCY_RESERVE', 'Company Emergency Reserve Account', 'asset'),
    ('2000_VIEWER_REWARD_POOL', 'Funded Viewer Reward Pool Liability', 'liability'),
    ('2100_VIEWER_WALLET_AVAILABLE', 'Viewer Cash Wallet Available Liability', 'liability'),
    ('2200_VIEWER_WALLET_RESERVED', 'Viewer Cash Wallet Reserved Withdrawal Liability', 'liability'),
    ('4000_CONTRIBUTION_REVENUE', 'Net Reconciled Contribution Revenue', 'revenue'),
    ('5000_VIEWER_REWARD_EXPENSE', 'Viewer Watch & Earn Reward Distribution Expense', 'expense'),
    ('5100_OPERATING_EXPENSES', 'Company Operating, Content & Tech Expenses', 'expense')
ON CONFLICT (account_code) DO NOTHING;

-- 2. Seed All 8 Admin Roles & Permissions
INSERT INTO admin_roles (role_key, display_name, permissions, requires_mfa) VALUES
    ('super_admin', 'Super Admin', '["*"]'::jsonb, TRUE),
    ('finance_admin', 'Finance Admin', '["finance:read","finance:write","revenue:reconcile","expenses:write","reports:export","policy:draft"]'::jsonb, TRUE),
    ('ad_manager', 'Ad Manager', '["ads:read","ads:write","campaigns:approve","timelines:write","reports:ads"]'::jsonb, TRUE),
    ('reward_manager', 'Reward Manager', '["rewards:read","rewards:calculate","rewards:lock","policy:draft"]'::jsonb, TRUE),
    ('payout_manager', 'Payout Manager', '["payouts:read","payouts:approve","payouts:reconcile","withdrawals:review"]'::jsonb, TRUE),
    ('content_manager', 'Content Manager', '["content:read","content:write","timelines:write"]'::jsonb, FALSE),
    ('support_manager', 'Support Manager', '["support:read","support:write","fraud:appeal_intake","viewers:read"]'::jsonb, FALSE),
    ('auditor', 'Auditor', '["finance:read","rewards:read","payouts:read","fraud:read","audit:read","reports:export"]'::jsonb, TRUE)
ON CONFLICT (role_key) DO NOTHING;

-- 3. Seed Locked Default MATINIXX Business Policy (Total Allocation = 100.00%)
INSERT INTO reward_policies (
    version_number,
    viewer_pool_percent,
    company_operations_percent,
    content_acquisition_percent,
    technology_percent,
    company_profit_percent,
    emergency_reserve_percent,
    default_ad_interval_seconds,
    daily_cash_limit,
    minimum_withdrawal,
    maximum_withdrawal,
    daily_withdrawal_limit,
    effective_from,
    status
)
SELECT
    1,
    25.00,
    30.00,
    15.00,
    10.00,
    15.00,
    5.00,
    600,
    100.00,
    100.00,
    10000.00,
    10000.00,
    NOW(),
    'active'
WHERE NOT EXISTS (
    SELECT 1 FROM reward_policies WHERE status = 'active'
);
