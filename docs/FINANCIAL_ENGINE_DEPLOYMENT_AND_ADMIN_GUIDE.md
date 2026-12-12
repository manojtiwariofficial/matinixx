# MATINIXX Financial Management Engine — Deployment & Administrator Guide

## 1. Locked Business Policy (Default Configuration)

All financial calculations operate on **Reconciled & Settled Contribution Revenue** using exact integer paise (`1 INR = 100 paise`) and micro-paise rates (`1 INR = 1,000,000 micro-paise`) with `ROUND_DOWN` floor arithmetic.

| Policy Setting | Default Value | Hard Constraint |
| --- | --- | --- |
| Viewer Reward Pool | **25.00%** | Max 25.00% (`2,500 bps`) |
| Company Operations | **30.00%** | Total of 6 buckets must equal **100.00%** |
| Content Acquisition | **15.00%** | Tracked against actual licensing invoices |
| Technology & Development | **10.00%** | Tracked against cloud/infra invoices |
| Company Profit Allocation Target | **15.00%** | Allocation target only — never reported as actual profit during overruns |
| Emergency Reserve | **5.00%** | Retains rounding dust & emergency buffer |
| Default Advertisement Interval | **10 minutes (`600s`)** | Synchronized with Video Ad Break Manager |
| Daily Cash Reward Cap / Viewer | **₹100.00 (`10,000 paise`)** | Enforced per viewer per UTC day |
| Minimum Cash Withdrawal | **₹100.00 (`10,000 paise`)** | Configurable via versioned policy |

### Core Formulas
1. **Contribution Revenue** = `Gross Ad Revenue − Applicable Taxes − Ad Network Fees − Refunds & IVT Adjustments − Direct Streaming/Delivery Costs`
2. **Funded Viewer Pool** = `floor(Funded Contribution Revenue × Viewer Pool %)` (strictly excludes `estimated` and `reported` revenue).
3. **Locked Dynamic Rate** = `floor(Pool / Total Valid Watch Minutes)` (`0` when valid minutes = `0`).
4. **Viewer Daily Reward** = `min(floor(Valid Minutes × Locked Rate), Daily Remaining Cap, Remaining Pool)`.

---

## 2. PostgreSQL Production Deployment & Migrations

Run the normalized SQL migrations in order against your PostgreSQL 15+ database:

```bash
psql "$POSTGRES_CONNECTION_URI" -f migrations/001_matinixx_core_financial_schema.sql
psql "$POSTGRES_CONNECTION_URI" -f migrations/002_seed_default_policy.sql
```

### Schema Safeguards Included
- `NUMERIC(18,2)` / `NUMERIC(18,4)` monetary columns and `NUMERIC(18,8)` reward rate columns (zero floating-point types).
- `CHECK` constraint enforcing `6-bucket total = 100.00%` and `viewer_pool_percent <= 25.00%`.
- Date-partitioned event tables (`ad_impression_events`, `viewer_watch_sessions`).
- PostgreSQL `BEFORE DELETE` triggers (`prevent_financial_record_delete`) preventing hard deletion of ledger, reward, and audit records.

---

## 3. Admin Roles & Access Control Matrix (8 Roles)

| Role | MFA Required | Permissions |
| --- | --- | --- |
| **Super Admin** (`super_admin`) | Yes | Full control, policy activation, dual-approval overrides |
| **Finance Admin** (`finance_admin`) | Yes | Revenue reconciliation, expenses, P&L exports, draft policies |
| **Ad Manager** (`ad_manager`) | Yes | Direct & network campaigns, video ad timelines, ad analytics |
| **Reward Manager** (`reward_manager`) | Yes | Daily reward cycle calculation & rate locking, draft policies |
| **Payout Manager** (`payout_manager`) | Yes | Withdrawal review, payout execution, failed-payout reconciliation |
| **Content Manager** (`content_manager`) | No | Movies, web series, Bunny Stream uploads, video ad timelines |
| **Support Manager** (`support_manager`) | No | Viewer tickets, fraud appeal intake, read-only viewer wallet view |
| **Auditor** (`auditor`) | Yes | Strictly read-only access to finance, rewards, payouts, fraud & audit logs |

---

## 4. Operational Runbook

### Daily Operations
1. **Reconcile Advertising Revenue**: Transition verified bank/network settlements from `estimated` / `reported` to `reconciled` or `settled` in **Admin → Financial Engine → Revenue & Expenses**.
2. **Post Real Company Expenses**: Record CDN, transcoding, payroll, marketing, licensing, and tech invoices to detect any budget overrun immediately.
3. **Lock Daily Reward Cycle**: Run **Calculate, Lock & Credit Daily Cycle**; locked rates are SHA-256 hashed and cannot retroactively reduce already-accrued viewer rewards.
4. **Review Withdrawals & Fraud Appeals**: Verify KYC and UPI/bank details before marking payouts paid; any failed payout automatically returns reserved funds to the viewer's available cash balance.
5. **Backup & Restore Verification**: Run **Test Backup & Restore** regularly to confirm SHA-256 checksum integrity and point-in-time recovery readiness.

### Phased Scaling Strategy
- **Phase 1 (10,000 DAU)**: Validate ad fill rate, eCPM, CDN egress cost per watch hour, and positive contribution margin in Sandbox Payout Mode.
- **Phase 2 (100,000 DAU)**: Enable live RazorpayX / Cashfree payout webhooks with HMAC-SHA256 verification and dual approval for high-value withdrawals.
- **Phase 3 (1,000,000+ DAU)**: Scale date-partitioned PostgreSQL event tables and read replicas for analytics reporting.
