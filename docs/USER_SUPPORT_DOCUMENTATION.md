# MATINIXX — User & Operations Support Documentation

## 1. For Viewers (Free OTT & Watch and Earn)

### Is MATINIXX really free?
Yes. MATINIXX operates as a **100% Free Ad-Supported OTT Platform**. There is no subscription fee to stream movies, web series, TV shows, music videos, or Live TV.

### How does Watch & Earn work?
- Sign in to your MATINIXX account before watching content.
- While you actively watch published videos in the foreground, MATINIXX verifies playback via server-validated heartbeats.
- Paused time, buffering time, background tabs, fast-forward/seek skips, and concurrent multi-device streaming are automatically excluded.
- **No Ad-Click Rewards:** Clicking or interacting with advertisements never earns rewards. Rewards are strictly based on verified content watch time.
- After month-end, Finance approves the monthly reward pool (up to 25% of collected net advertising revenue) and publishes an immutable monthly rate (`Reward Pool ÷ Total Verified Platform Watch Minutes`).
- View your real-time watch history, verified minutes, published rate, illustrative estimate, wallet balance, and withdrawal status anytime at **`/analytics`** and **`/wallet`**.

### Withdrawals & KYC Rules
- **Minimum Withdrawal:** ₹100.00. Available balances below ₹100 automatically carry forward into future months.
- **KYC Required:** Identity verification is mandatory before requesting a UPI or bank transfer withdrawal.
- **Sandbox Mode Disclosure:** While Sandbox/Test Payout Mode is active, withdrawals execute the full compliance, balance reservation, and ledger workflow without transferring real bank or UPI funds.
- **Failed or Rejected Withdrawals:** If a payout fails or is reversed by the payment provider, reserved funds are automatically returned to your available wallet balance and a truthful `Payout Failed` notification is sent to `/notifications`.

### Account Controls & Kids Mode
- Create up to 5 profiles with PIN locks and Kids Mode (`U` / `7+` content filtering) under **`/profiles/manage`**.
- Update notification preferences, export/review watch history, submit support tickets, or request account deletion under **`/account`** and **`/help`**.

---

## 2. For Advertisers (`/advertiser`)

- Register your business profile (company name, contact, industry, optional GSTIN) at **`/advertiser`**.
- Create targeted campaigns (`banner`, `pre_roll`, `mid_roll`, `sponsored_content`) with minimum budget ₹5,000 and CPM >= ₹10.
- Invoices are generated automatically with 18% GST separation and strictly segregated from Viewer Reward and Equity ledgers.
- **Brand Safety & Anti-Fraud:** Incentivized ad clicking is strictly prohibited. All campaigns require Admin approval before going active.

---

## 3. For Strategic Ad Partners (`/partner`)

- Submit commercial partnership proposals at **`/partner`** (minimum combined commitment ₹1,00,000).
- **Strict Accounting Separation:** Advertising Services Contributions and Proposed Equity Subscriptions are recorded on separate lines and never commingled.
- **Legal & Governance Notice:** MATINIXX operates under a Proposed Private Limited Company structure with a hard 25% cap on the Strategic Partner Equity Reserve. Equity is marked **Proposed / Reserved** until legal review, registered valuation, board resolution, ROC filings, and formal allotment are completed. No returns or dividends are guaranteed.

---

## 4. For Support Agents & Operations Desk (`/admin`)

- **Ticket Triage:** Review viewer, advertiser, and partner tickets in `/admin` -> **Fraud, Support & Audit**.
- **Withdrawal Inquiries:** Check withdrawal status (`pending`, `under_review`, `processing`, `paid`, `failed`, `reversed`, `rejected`). Never manually inform a viewer that a live bank payout succeeded unless the `payout_transactions` record is confirmed by the payment provider webhook.
- **Account Verification & Deletion Requests:** Escalate KYC disputes to `finance_manager` and GDPR/DPDP account deletion requests to `super_admin` following audit log documentation.
