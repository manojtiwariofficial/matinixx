# MATINIXX — Database Backup & Restore Procedures

## 1. Backup Scope & RPO/RTO Targets

- **Primary Database:** Cloud Firestore (all user profiles, published OTT catalogue, verified playback sessions, immutable monthly reward snapshots, reward ledger, wallet balances, withdrawal requests, advertiser invoices, strategic partner equity records, and audit logs).
- **Video & Media Assets:** Bunny Stream Video Library (`<BUNNY_STREAM_LIBRARY_ID>` / production library) + Bunny Storage CDN.
- **Target RPO (Recovery Point Objective):** <= 15 minutes using Firestore Point-in-Time Recovery (PITR) + daily automated GCS exports.
- **Target RTO (Recovery Time Objective):** <= 60 minutes for full Firestore export restore and API verification.

---

## 2. Database Backup Procedure

### A. Enable Firestore Point-in-Time Recovery (PITR)
```bash
gcloud firestore databases update \
  --database="(default)" \
  --enable-pitr
```

### B. Provision Immutable Backup Bucket (Object Retention / Versioning)
```bash
gcloud storage buckets create gs://<PROJECT_ID>-firestore-backups \
  --location=asia-south1 \
  --uniform-bucket-level-access

gcloud storage buckets update gs://<PROJECT_ID>-firestore-backups \
  --versioning
```

### C. Scheduled Daily Automated Firestore Export
Configure a daily Cloud Scheduler job (02:00 IST) invoking Firestore managed export:
```bash
gcloud firestore export gs://<PROJECT_ID>-firestore-backups/daily/$(date -u +%Y-%m-%dT%H-%M-%SZ) \
  --database="(default)"
```

### D. Financial Ledger & Audit Archive Verification
At every month-end close (immediately after publishing the immutable `monthly_reward_rates` snapshot):
1. Export `ledger`, `withdrawals`, `campaigns`, `partners`, and `audit` CSVs plus the **Monthly PDF Report** from Super Admin ERP (`/admin` -> **Analytics & Reports**).
2. Store SHA-256 checksums of the monthly snapshot and exports in your finance compliance archive bucket.

---

## 3. Database Restore Procedure

> **CRITICAL:** Never run a Firestore import directly over a live production database with active financial payouts without first pausing withdrawals and taking an emergency pre-restore snapshot.

### Step 1 — Freeze Financial Mutations
1. Enable maintenance mode or pause withdrawal dispatches and reward publications.
2. Capture a pre-restore safety export of the current database state:
   ```bash
   gcloud firestore export gs://<PROJECT_ID>-firestore-backups/pre-restore-$(date -u +%Y%m%d-%H%M%S)
   ```

### Step 2 — Restore to a Staging Verification Database First
```bash
gcloud firestore import gs://<PROJECT_ID>-firestore-backups/daily/<TIMESTAMP> \
  --database="matinixx-restore-verify"
```
Verify document counts and cryptographic consistency:
- Compare `monthly_reward_rates` immutable SHA-256 hashes.
- Reconcile `sum(reward_ledger credits - withdrawals)` against `wallet_balances`.
- Verify zero missing `withdrawal_requests` or `payout_transactions`.

### Step 3 — Execute Production Restore (Full or Selective Collection)
For targeted collection recovery (e.g., accidental catalog change without touching financial ledgers):
```bash
gcloud firestore import gs://<PROJECT_ID>-firestore-backups/daily/<TIMESTAMP> \
  --collection-ids="movies,series,seasons,episodes,banners" \
  --database="(default)"
```
For full disaster recovery, restore all collections to `(default)` after Finance & Engineering lead sign-off.

### Step 4 — Post-Restore Verification & Drill Schedule
1. Run `GET /api/health` and verify authenticated Admin ERP KPI totals match the last reconciled financial export.
2. Perform a **quarterly restore drill** into a non-production staging database and log completion in the engineering runbook.
