# MATINIXX — Error Monitoring & Incident Response Plan

## 1. Error Monitoring & Observability Architecture

### A. Application & API Monitoring
- **Health Endpoint:** Poll `GET /api/health` every 60 seconds from Google Cloud Uptime Checks (alert on 2 consecutive non-200 responses or latency > 1500ms).
- **Structured Error Capture:** Connect Sentry (`SENTRY_DSN`, `VITE_SENTRY_DSN`) or Google Cloud Error Reporting to capture unhandled Express errors, React `ErrorBoundary` exceptions, and HLS playback failures.
- **PII Scrubbing Rule:** Never log Firebase ID tokens, `Authorization` headers, Bunny API keys, webhook secrets, bank account numbers, or UPI IDs in monitoring telemetry.

### B. Key Alert Thresholds

| Signal | Threshold | Severity | Action |
|---|---|---|---|
| API `5xx` Error Rate | > 1% over 5 minutes | P1 (High) | Page On-Call Engineer |
| Payout Webhook HMAC `401` Spike | > 5 failures in 5 minutes | P0 (Security) | Inspect source IPs, verify webhook secret, check for forgery/replay attack |
| Bunny Stream Signing / Playback Failures | > 2% of session requests | P1 (High) | Verify `BUNNY_STREAM_TOKEN_KEY` & CDN status |
| Fraud Alerts (`concurrent_sessions` / `seek_abuse`) | > 25 alerts / hour | P2 (Trust & Safety) | Finance & Trust team review before monthly payout close |
| Firestore Quota / Write Latency | > 2000ms p95 | P1 (High) | Inspect indexes & query load |

---

## 2. Incident Severity Classification

- **P0 — Critical / Financial or Security Breach:** Unauthorized admin access, suspected secret exposure, payout webhook forgery, double-payout anomaly, or full platform outage. Response SLA: **15 minutes**.
- **P1 — Major Functional Outage:** Video playback failure across regions, authentication outage, or wallet/withdrawal API down. Response SLA: **30 minutes**.
- **P2 — Degraded Non-Critical Feature:** Analytics report export failure, delayed notification delivery, or single-title encoding error. Response SLA: **4 hours**.

---

## 3. Incident Response Runbook

### Phase 1 — Detect & Triage (0–15 min)
1. Acknowledge alert and assign an Incident Commander (IC).
2. Confirm blast radius: Viewer playback vs Authentication vs Financial Ledger vs Admin ERP.
3. Preserve forensic evidence: export recent `audit_logs`, `fraud_alerts`, and Cloud Run request logs before restarting instances.

### Phase 2 — Contain (15–30 min)
- **If Financial/Payout Anomaly:** Immediately disable live payout dispatch (switch `PAYMENT_GATEWAY_PROVIDER` back to `sandbox_payout_simulator` or revoke payout API key at RazorpayX/Cashfree).
- **If Secret or Key Exposure:** Immediately rotate compromised credentials in Firebase / Bunny Stream / Payment Provider, update Secret Manager versions, and redeploy Cloud Run.
- **If Compromised Admin Account:** Revoke Firebase Auth refresh tokens via Firebase Admin SDK (`revokeRefreshTokens(uid)`), strip `matinixxRole` custom claim, and audit all actions by that UID in `audit_logs`.

### Phase 3 — Remediate & Verify
1. Deploy patched code passing `npm test`, `npm run lint`, and `npm run lint:rules`.
2. Reconcile affected `reward_ledger`, `wallet_balances`, and `payout_transactions` records—never delete ledger entries; issue audited reversal entries if needed.
3. Send truthful, transparent user notifications via `/admin` (`policy_changes` or `payout_failed` where applicable)—never claim a payout succeeded unless confirmed by the payment provider.

### Phase 4 — Post-Incident Review (Within 48 Hours)
Write a blameless post-mortem documenting root cause, timeline, financial impact (if any), regression test added to `server/securityAudit.test.ts`, and preventive controls.
