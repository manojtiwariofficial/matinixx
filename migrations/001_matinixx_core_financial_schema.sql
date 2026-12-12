-- ============================================================================
-- MATINIXX — Complete Advertisement-Based OTT Watch & Earn Financial Schema
-- Migration 001: Core Normalized PostgreSQL Financial Tables, Constraints,
-- Partitioning, Double-Entry Ledger, and Immutability Triggers
-- ============================================================================
-- Financial Precision Rules:
-- 1. All monetary amounts use NUMERIC(18,2) or NUMERIC(18,4) — NEVER FLOAT/DOUBLE.
-- 2. All reward rates use NUMERIC(18,8) for exact micro-paise precision.
-- 3. All timestamps are stored in UTC (TIMESTAMPTZ).
-- 4. Financial ledger tables are append-only (hard DELETE blocked by trigger).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- A. USER & IDENTITY TABLES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    firebase_uid TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE,
    display_name TEXT,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'restricted', 'suspended', 'deleted')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    profile_name TEXT NOT NULL,
    preferred_language TEXT NOT NULL DEFAULT 'en',
    is_kids BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    device_fingerprint TEXT NOT NULL,
    device_type TEXT NOT NULL DEFAULT 'web',
    last_ip_hash TEXT,
    is_emulator_suspected BOOLEAN NOT NULL DEFAULT FALSE,
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, device_fingerprint)
);

CREATE TABLE IF NOT EXISTS user_kyc (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id),
    kyc_status TEXT NOT NULL DEFAULT 'unverified' CHECK (kyc_status IN ('unverified', 'pending', 'verified', 'rejected')),
    pan_hash TEXT,
    upi_vpa_encrypted TEXT,
    bank_account_last4 TEXT,
    bank_ifsc TEXT,
    verified_at TIMESTAMPTZ,
    verified_by UUID,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_risk_profiles (
    user_id UUID PRIMARY KEY REFERENCES users(id),
    risk_score INTEGER NOT NULL DEFAULT 0 CHECK (risk_score BETWEEN 0 AND 100),
    risk_tier TEXT NOT NULL DEFAULT 'low' CHECK (risk_tier IN ('low', 'medium', 'high', 'critical')),
    active_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
    payout_hold BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- B. ADVERTISEMENT SYSTEM TABLES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS advertisers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id),
    company_name TEXT NOT NULL,
    contact_email TEXT NOT NULL,
    gst_number TEXT,
    verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected', 'suspended')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ad_networks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    network_name TEXT UNIQUE NOT NULL,
    network_code TEXT UNIQUE NOT NULL,
    default_fee_percent NUMERIC(5,2) NOT NULL DEFAULT 15.00 CHECK (default_fee_percent >= 0 AND default_fee_percent <= 100),
    approved_formats JSONB NOT NULL DEFAULT '["pre_roll","mid_roll","post_roll","banner"]'::jsonb,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ad_campaigns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    advertiser_id UUID NOT NULL REFERENCES advertisers(id),
    ad_network_id UUID REFERENCES ad_networks(id),
    campaign_name TEXT NOT NULL,
    package_tier TEXT NOT NULL DEFAULT 'basic' CHECK (package_tier IN ('basic', 'premium', 'brand_partner', 'custom')),
    placement_type TEXT NOT NULL CHECK (placement_type IN ('pre_roll', 'mid_roll', 'post_roll', 'banner', 'sponsored_content')),
    budget_amount NUMERIC(18,2) NOT NULL CHECK (budget_amount >= 0),
    spent_amount NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (spent_amount >= 0),
    cpm_amount NUMERIC(12,2) NOT NULL CHECK (cpm_amount >= 0),
    ad_duration_seconds INTEGER NOT NULL DEFAULT 15 CHECK (ad_duration_seconds >= 0),
    frequency_cap_per_session INTEGER NOT NULL DEFAULT 2 CHECK (frequency_cap_per_session >= 1),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('draft', 'pending_approval', 'active', 'paused', 'completed', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ad_creatives (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id UUID NOT NULL REFERENCES ad_campaigns(id),
    title TEXT NOT NULL,
    media_url TEXT NOT NULL,
    click_through_url TEXT,
    duration_seconds INTEGER NOT NULL DEFAULT 15,
    approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS video_ad_timelines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    content_id TEXT NOT NULL,
    timestamp_seconds INTEGER NOT NULL CHECK (timestamp_seconds >= 0),
    placement_type TEXT NOT NULL CHECK (placement_type IN ('pre_roll', 'mid_roll', 'post_roll')),
    break_source TEXT NOT NULL DEFAULT 'automatic' CHECK (break_source IN ('automatic', 'custom')),
    max_ads INTEGER NOT NULL DEFAULT 2 CHECK (max_ads BETWEEN 1 AND 5),
    max_duration_seconds INTEGER NOT NULL DEFAULT 60 CHECK (max_duration_seconds BETWEEN 5 AND 180),
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    schedule_version INTEGER NOT NULL DEFAULT 1,
    updated_by UUID,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(content_id, timestamp_seconds, placement_type)
);

-- Partitioned large event table for ad impression verification
CREATE TABLE IF NOT EXISTS ad_impression_events (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    event_date DATE NOT NULL DEFAULT CURRENT_DATE,
    campaign_id UUID NOT NULL REFERENCES ad_campaigns(id),
    content_id TEXT NOT NULL,
    user_id UUID REFERENCES users(id),
    playback_session_id UUID,
    placement_type TEXT NOT NULL,
    filled BOOLEAN NOT NULL DEFAULT TRUE,
    billable BOOLEAN NOT NULL DEFAULT FALSE,
    verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'invalid_traffic', 'unfilled')),
    cpm_snapshot NUMERIC(12,2) NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id, event_date)
) PARTITION BY RANGE (event_date);

CREATE TABLE IF NOT EXISTS ad_impression_events_default PARTITION OF ad_impression_events DEFAULT;

-- ----------------------------------------------------------------------------
-- C. FINANCIAL MANAGEMENT & DOUBLE-ENTRY LEDGER TABLES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS financial_periods (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    period_start TIMESTAMPTZ NOT NULL,
    period_end TIMESTAMPTZ NOT NULL,
    period_type TEXT NOT NULL DEFAULT 'daily' CHECK (period_type IN ('daily', 'weekly', 'monthly', 'custom')),
    gross_revenue NUMERIC(18,2) NOT NULL DEFAULT 0,
    deductions NUMERIC(18,2) NOT NULL DEFAULT 0,
    direct_costs NUMERIC(18,2) NOT NULL DEFAULT 0,
    contribution_revenue NUMERIC(18,2) NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reconciled', 'settled', 'closed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(period_start, period_end)
);

CREATE TABLE IF NOT EXISTS ad_revenue_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    period_id UUID NOT NULL REFERENCES financial_periods(id),
    advertiser_id UUID REFERENCES advertisers(id),
    campaign_id UUID REFERENCES ad_campaigns(id),
    ad_network_id UUID REFERENCES ad_networks(id),
    source_name TEXT NOT NULL,
    gross_revenue NUMERIC(18,2) NOT NULL CHECK (gross_revenue >= 0),
    tax_amount NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
    network_fees NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (network_fees >= 0),
    refunds_and_adjustments NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (refunds_and_adjustments >= 0),
    direct_delivery_costs NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (direct_delivery_costs >= 0),
    contribution_revenue NUMERIC(18,2) NOT NULL CHECK (contribution_revenue >= 0),
    settlement_status TEXT NOT NULL DEFAULT 'estimated' CHECK (settlement_status IN ('estimated', 'reported', 'reconciled', 'settled')),
    payment_reference TEXT,
    invoice_reference TEXT,
    verified_by UUID,
    reconciled_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS revenue_allocations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    period_id UUID NOT NULL REFERENCES financial_periods(id),
    category TEXT NOT NULL CHECK (category IN (
        'viewer_reward_pool',
        'company_operations',
        'content_acquisition',
        'technology_development',
        'company_profit_target',
        'emergency_reserve'
    )),
    percentage NUMERIC(5,2) NOT NULL CHECK (percentage >= 0 AND percentage <= 100),
    allocated_amount NUMERIC(18,2) NOT NULL CHECK (allocated_amount >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(period_id, category)
);

CREATE TABLE IF NOT EXISTS expense_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    period_id UUID NOT NULL REFERENCES financial_periods(id),
    category TEXT NOT NULL CHECK (category IN (
        'cdn_bandwidth',
        'cloud_storage',
        'video_transcoding',
        'content_licensing',
        'salaries_operations',
        'marketing',
        'payment_gateway',
        'customer_support',
        'technology_maintenance',
        'legal_compliance'
    )),
    allocation_bucket TEXT NOT NULL CHECK (allocation_bucket IN (
        'direct_delivery',
        'company_operations',
        'content_acquisition',
        'technology_development',
        'emergency_reserve'
    )),
    vendor_name TEXT NOT NULL,
    invoice_reference TEXT,
    amount NUMERIC(18,2) NOT NULL CHECK (amount >= 0),
    payment_status TEXT NOT NULL DEFAULT 'approved' CHECK (payment_status IN ('pending', 'approved', 'paid')),
    approved_by UUID,
    incurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Immutable Double-Entry General Ledger Accounts & Entries
CREATE TABLE IF NOT EXISTS company_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_code TEXT UNIQUE NOT NULL,
    account_name TEXT NOT NULL,
    account_type TEXT NOT NULL CHECK (account_type IN ('asset', 'liability', 'equity', 'revenue', 'expense')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ledger_journal_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    idempotency_key TEXT UNIQUE NOT NULL,
    reference_type TEXT NOT NULL,
    reference_id TEXT NOT NULL,
    debit_account_code TEXT NOT NULL REFERENCES company_accounts(account_code),
    credit_account_code TEXT NOT NULL REFERENCES company_accounts(account_code),
    amount NUMERIC(18,2) NOT NULL CHECK (amount > 0),
    description TEXT NOT NULL,
    created_by TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- D. REWARD ENGINE TABLES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reward_policies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    version_number INTEGER NOT NULL DEFAULT 1,
    viewer_pool_percent NUMERIC(5,2) NOT NULL DEFAULT 25.00 CHECK (viewer_pool_percent >= 0 AND viewer_pool_percent <= 25.00),
    company_operations_percent NUMERIC(5,2) NOT NULL DEFAULT 30.00,
    content_acquisition_percent NUMERIC(5,2) NOT NULL DEFAULT 15.00,
    technology_percent NUMERIC(5,2) NOT NULL DEFAULT 10.00,
    company_profit_percent NUMERIC(5,2) NOT NULL DEFAULT 15.00,
    emergency_reserve_percent NUMERIC(5,2) NOT NULL DEFAULT 5.00,
    default_ad_interval_seconds INTEGER NOT NULL DEFAULT 600 CHECK (default_ad_interval_seconds >= 60),
    daily_cash_limit NUMERIC(12,2) NOT NULL DEFAULT 100.00 CHECK (daily_cash_limit >= 0),
    minimum_withdrawal NUMERIC(12,2) NOT NULL DEFAULT 100.00 CHECK (minimum_withdrawal >= 1),
    maximum_withdrawal NUMERIC(12,2) NOT NULL DEFAULT 10000.00,
    daily_withdrawal_limit NUMERIC(12,2) NOT NULL DEFAULT 10000.00,
    effective_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'pending_approval', 'active', 'superseded')),
    approved_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_policy_allocation_total_100 CHECK (
        viewer_pool_percent + company_operations_percent + content_acquisition_percent +
        technology_percent + company_profit_percent + emergency_reserve_percent = 100.00
    )
);

CREATE TABLE IF NOT EXISTS reward_rate_cycles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    period_id UUID NOT NULL REFERENCES financial_periods(id),
    cycle_date DATE NOT NULL,
    pool_amount NUMERIC(18,2) NOT NULL CHECK (pool_amount >= 0),
    remaining_pool_amount NUMERIC(18,2) NOT NULL CHECK (remaining_pool_amount >= 0),
    eligible_minutes BIGINT NOT NULL CHECK (eligible_minutes >= 0),
    reward_per_minute NUMERIC(18,8) NOT NULL CHECK (reward_per_minute >= 0),
    status TEXT NOT NULL DEFAULT 'locked' CHECK (status IN ('calculated', 'locked', 'distributed')),
    locked_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(period_id, cycle_date)
);

-- Partitioned watch session table
CREATE TABLE IF NOT EXISTS viewer_watch_sessions (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    session_date DATE NOT NULL DEFAULT CURRENT_DATE,
    user_id UUID NOT NULL REFERENCES users(id),
    content_id TEXT NOT NULL,
    device_fingerprint TEXT,
    eligible_minutes INTEGER NOT NULL DEFAULT 0 CHECK (eligible_minutes >= 0),
    rejected_seconds INTEGER NOT NULL DEFAULT 0 CHECK (rejected_seconds >= 0),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'verified', 'flagged', 'rejected')),
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ended_at TIMESTAMPTZ,
    PRIMARY KEY (id, session_date)
) PARTITION BY RANGE (session_date);

CREATE TABLE IF NOT EXISTS viewer_watch_sessions_default PARTITION OF viewer_watch_sessions DEFAULT;

CREATE TABLE IF NOT EXISTS reward_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    cycle_id UUID NOT NULL REFERENCES reward_rate_cycles(id),
    eligible_minutes INTEGER NOT NULL CHECK (eligible_minutes >= 0),
    rate NUMERIC(18,8) NOT NULL CHECK (rate >= 0),
    amount NUMERIC(18,4) NOT NULL CHECK (amount >= 0),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'funded', 'credited', 'reversed')),
    idempotency_key TEXT UNIQUE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- E. WALLET & PAYOUT TABLES (STRICT SEPARATION: CASH vs PROMOTIONAL)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS wallets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    wallet_type TEXT NOT NULL CHECK (wallet_type IN ('cash', 'promotional')),
    available_balance NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (available_balance >= 0),
    pending_balance NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (pending_balance >= 0),
    reserved_balance NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (reserved_balance >= 0),
    lifetime_earned NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (lifetime_earned >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, wallet_type)
);

CREATE TABLE IF NOT EXISTS wallet_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    wallet_id UUID NOT NULL REFERENCES wallets(id),
    transaction_type TEXT NOT NULL CHECK (transaction_type IN (
        'reward_credit',
        'withdrawal_reserve',
        'withdrawal_paid',
        'withdrawal_release',
        'promotional_bonus',
        'promotional_redemption',
        'promotional_expiry',
        'approved_adjustment'
    )),
    amount NUMERIC(18,2) NOT NULL,
    balance_after NUMERIC(18,2) NOT NULL CHECK (balance_after >= 0),
    reference_id UUID NOT NULL,
    idempotency_key TEXT UNIQUE NOT NULL,
    expires_at TIMESTAMPTZ,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS withdrawal_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    amount NUMERIC(18,2) NOT NULL CHECK (amount > 0),
    method TEXT NOT NULL CHECK (method IN ('upi', 'bank_transfer')),
    destination_masked TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'under_review', 'processing', 'paid', 'failed', 'rejected', 'reversed')),
    payout_reference TEXT,
    idempotency_key TEXT UNIQUE NOT NULL,
    reviewed_by UUID,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payout_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    withdrawal_request_id UUID NOT NULL REFERENCES withdrawal_requests(id),
    provider TEXT NOT NULL,
    provider_reference TEXT UNIQUE NOT NULL,
    amount NUMERIC(18,2) NOT NULL CHECK (amount > 0),
    status TEXT NOT NULL CHECK (status IN ('processing', 'paid', 'failed', 'reversed')),
    reconciled BOOLEAN NOT NULL DEFAULT FALSE,
    reconciled_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- F. FRAUD, RBAC & IMMUTABLE AUDIT LOGS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS fraud_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    signal_code TEXT NOT NULL,
    risk_score INTEGER NOT NULL CHECK (risk_score BETWEEN 0 AND 100),
    severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high')),
    review_status TEXT NOT NULL DEFAULT 'open' CHECK (review_status IN ('open', 'under_review', 'cleared', 'restricted', 'appeal_pending', 'appeal_upheld')),
    evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
    decision_reason TEXT,
    appeal_message TEXT,
    reviewed_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_roles (
    role_key TEXT PRIMARY KEY CHECK (role_key IN (
        'super_admin',
        'finance_admin',
        'ad_manager',
        'reward_manager',
        'payout_manager',
        'content_manager',
        'support_manager',
        'auditor'
    )),
    display_name TEXT NOT NULL,
    permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
    requires_mfa BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS admin_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id),
    role_key TEXT NOT NULL REFERENCES admin_roles(role_key),
    mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    assigned_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id UUID NOT NULL,
    admin_role TEXT NOT NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id UUID,
    old_values JSONB,
    new_values JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- G. INDEXES & IMMUTABILITY TRIGGERS (NEVER DELETE FINANCIAL RECORDS)
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_ad_revenue_reports_period_status ON ad_revenue_reports(period_id, settlement_status);
CREATE INDEX IF NOT EXISTS idx_reward_transactions_user_cycle ON reward_transactions(user_id, cycle_id);
CREATE INDEX IF NOT EXISTS idx_wallet_transactions_wallet_created ON wallet_transactions(wallet_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_withdrawal_requests_user_status ON withdrawal_requests(user_id, status);
CREATE INDEX IF NOT EXISTS idx_fraud_events_status_score ON fraud_events(review_status, risk_score DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_entity ON admin_audit_logs(entity_type, created_at DESC);

CREATE OR REPLACE FUNCTION prevent_financial_record_delete()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Hard deletion of financial or audit records is strictly prohibited on table %', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_no_delete_wallet_tx ON wallet_transactions;
CREATE TRIGGER trg_no_delete_wallet_tx BEFORE DELETE ON wallet_transactions
FOR EACH ROW EXECUTE FUNCTION prevent_financial_record_delete();

DROP TRIGGER IF EXISTS trg_no_delete_reward_tx ON reward_transactions;
CREATE TRIGGER trg_no_delete_reward_tx BEFORE DELETE ON reward_transactions
FOR EACH ROW EXECUTE FUNCTION prevent_financial_record_delete();

DROP TRIGGER IF EXISTS trg_no_delete_ledger_journal ON ledger_journal_entries;
CREATE TRIGGER trg_no_delete_ledger_journal BEFORE DELETE ON ledger_journal_entries
FOR EACH ROW EXECUTE FUNCTION prevent_financial_record_delete();

DROP TRIGGER IF EXISTS trg_no_delete_audit_logs ON admin_audit_logs;
CREATE TRIGGER trg_no_delete_audit_logs BEFORE DELETE ON admin_audit_logs
FOR EACH ROW EXECUTE FUNCTION prevent_financial_record_delete();
