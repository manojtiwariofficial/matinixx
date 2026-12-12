# MATINIXX — Production Deployment Guide

> **Production Readiness Notice:** Do **not** enable live public viewer cash payouts until your organization has completed: (1) approved RazorpayX / Cashfree merchant & payout onboarding, (2) legal & corporate counsel sign-off on Watch & Earn and Strategic Partner Equity terms, (3) licensed OTT content rights agreements, (4) independent third-party penetration testing, and (5) production secret provisioning.

## 1. Architecture Overview

- **Frontend (Viewer, Watch & Earn, Wallet, Advertiser, Strategic Partner, Studio CMS, Super Admin ERP):** React + TypeScript + Vite SPA built into `dist/`.
- **Backend API (`/api/v1/*`):** Node.js + Express (`server.ts`) enforcing Firebase ID token verification, 7-role RBAC, integer-paise financial ledgers, verified playback tracking, HMAC-SHA256 webhooks, and reporting exports.
- **Database & Identity:** Firebase Authentication + Cloud Firestore (`firestore.rules` + `firestore.indexes.json`).
- **Media Delivery:** Bunny Stream (TUS uploads, adaptive HLS encoding, V2 directory token signing) + Bunny Storage / CDN.

---

## 2. Required External Credentials

Store **all private secrets** in Google Cloud Secret Manager (or your deployment platform's Secrets store). Never commit real keys to GitHub or expose private keys under `VITE_*`.

| External Service | Required Credentials / Setup | Environment Variables |
|---|---|---|
| **Firebase** | Production Firebase Project (`matinixx-214e3` or dedicated prod project), Auth providers (Email/Password, Google, Phone OTP), Service Account JSON | `VITE_FIREBASE_*`, `FIREBASE_PROJECT_ID`, `FIREBASE_SERVICE_ACCOUNT_JSON` |
| **Google Cloud** | Cloud Run service, Secret Manager, Cloud Storage backup bucket, Cloud Logging & Monitoring | `GOOGLE_APPLICATION_CREDENTIALS`, `FIRESTORE_BACKUP_BUCKET` |
| **Bunny Stream / CDN** | Video Library ID, Pull Zone CDN Hostname, Library API Key, Read-Only API Key, Token Auth Key, Webhook URL registered to `https://<domain>/api/v1/webhooks/bunny-stream` | `BUNNY_STREAM_LIBRARY_ID`, `BUNNY_STREAM_CDN_HOSTNAME`, `BUNNY_STREAM_API_KEY`, `BUNNY_STREAM_READ_API_KEY`, `BUNNY_STREAM_TOKEN_KEY`, `BUNNY_STREAM_WEBHOOK_SECRET` |
| **Approved Payout Provider (RazorpayX / Cashfree)** | Live business KYC, approved payout API key & secret, webhook URL registered to `https://<domain>/api/v1/webhooks/payouts` | `PAYMENT_GATEWAY_PROVIDER`, `PAYMENT_GATEWAY_KEY_ID`, `PAYMENT_GATEWAY_SECRET_KEY`, `PAYMENT_GATEWAY_WEBHOOK_SECRET` |
| **Google Ad Manager (GAM)** | Network code & approved VAST/VMAP pre-roll / mid-roll tags | `VITE_GAM_NETWORK_CODE`, `VITE_DEFAULT_VAST_PREROLL_TAG`, `VITE_DEFAULT_VAST_MIDROLL_TAG` |
| **GitHub** | Repository branch protection (`main`), GitHub Actions CI secrets for automated `npm test`, `npm run lint`, `npm run lint:rules`, and Cloud Run deploy | Repository Secrets (`GCP_WORKLOAD_IDENTITY_PROVIDER`, `FIREBASE_SERVICE_ACCOUNT`) |

---

## 3. Pre-Deployment Verification Checklist

Run these commands locally and in CI before every production deployment:

```bash
# 1. Install exact lockfile dependencies
npm ci

# 2. Run TypeScript static typecheck
npm run lint

# 3. Validate Firestore security rules syntax & safety
npm run lint:rules

# 4. Run full automated QA, financial, analytics, and security test suite
npm test

# 5. Build production frontend bundle
npm run build
```

---

## 4. Deploying Firestore Rules & Composite Indexes

```bash
firebase use <YOUR_PRODUCTION_FIREBASE_PROJECT_ID>
firebase deploy --only firestore:rules,firestore:indexes
```

Verify in Firebase Console that all financial collections (`reward_ledger`, `wallet_balances`, `withdrawal_requests`, `payout_transactions`, `reward_budgets`, `monthly_reward_rates`, `equity_records`, `audit_logs`, `fraud_alerts`) deny all direct client writes.

---

## 5. Deploying the Server & Web App to Google Cloud Run

```bash
gcloud run deploy matinixx-platform \
  --source . \
  --region asia-south1 \
  --platform managed \
  --allow-unauthenticated \
  --port 3000 \
  --set-env-vars "NODE_ENV=production,MATINIXX_ALLOW_DEMO_PLAYBACK=false,FIREBASE_PROJECT_ID=<PROJECT_ID>" \
  --set-secrets "BUNNY_STREAM_API_KEY=bunny-api-key:latest,BUNNY_STREAM_TOKEN_KEY=bunny-token-key:latest,BUNNY_STREAM_WEBHOOK_SECRET=bunny-webhook-secret:latest,PAYMENT_GATEWAY_WEBHOOK_SECRET=payout-webhook-secret:latest,PLAYBACK_SIGNING_SECRET=playback-signing-secret:latest,FIREBASE_SERVICE_ACCOUNT_JSON=firebase-admin-sa:latest"
```

---

## 6. Post-Deployment Smoke Checks

1. `GET https://<domain>/api/health` returns `200 OK` with expected integration flags and **zero leaked credentials**.
2. `GET https://<domain>/api/v1/admin/dashboard` without a Bearer token returns `401 UNAUTHORIZED`.
3. `POST https://<domain>/api/v1/webhooks/payouts` with an invalid HMAC signature returns `401 UNAUTHORIZED`.
4. Confirm Bunny Stream webhook delivery updates `videoAssets` encoding status in Firestore.
5. Confirm TLS/HTTPS redirects and HSTS headers are active at the load balancer / Cloud Run custom domain.
