# MATINIXX – Production Deployment, Backup & Launch Runbook

## 1. Architecture Summary
MATINIXX runs as a unified, cleanly separated OTT ecosystem sharing Firebase Auth, Cloud Firestore, and the `/api/v1/*` Express backend:
- **MATINIXX VIEWER** (`/`): Public OTT streaming application (Desktop, Mobile, Tablet, Smart TV / Android TV D-Pad navigation).
- **MATINIXX STUDIO** (`/studio/*`): Role-protected CMS and Bunny Stream publishing console isolated behind `StudioRouteGuard`, server-side RBAC, and hardened Cloud Firestore Security Rules.
- **Shared Backend (`/api/v1/*`)**: Express API handling Bunny Stream v3 REST integration, TUS upload signing, HLS playback authorization, webhook verification, and subscription payment verification contracts.

---

## 2. Required External Environment Variables (Server-Side Secrets Only)
Configure these in your hosting environment (Cloud Run / AI Studio Secrets). **Never prefix private secrets with `VITE_`.**

| Variable | Required For | Notes |
| --- | --- | --- |
| `PLAYBACK_SIGNING_SECRET` | Playback Tokens | High-entropy 32+ byte random string for HMAC-SHA256 session tokens |
| `BUNNY_STREAM_LIBRARY_ID` | Bunny Stream | Numeric Video Library ID from Bunny Dashboard |
| `BUNNY_STREAM_API_KEY` | Bunny Stream | Library API Key (`AccessKey` header; strictly server-side) |
| `BUNNY_STREAM_CDN_HOSTNAME` | Bunny Stream | Pull zone hostname (e.g. `vz-xxxx.b-cdn.net`) |
| `BUNNY_STREAM_TOKEN_KEY` | Bunny Stream | Optional CDN Token Auth Key for signed `.m3u8` URLs |
| `BUNNY_STREAM_WEBHOOK_SECRET` | Bunny Webhooks | HMAC-SHA256 secret for `/api/v1/webhooks/bunny-stream` |
| `BUNNY_STORAGE_ZONE` | Bunny Storage | Storage zone name for posters/banners/subtitles |
| `BUNNY_STORAGE_API_KEY` | Bunny Storage | Storage password / write key |
| `BUNNY_STORAGE_CDN_BASE_URL` | Bunny Storage | Public CDN URL for static artwork |
| `PAYMENT_GATEWAY_PROVIDER` | Subscriptions | e.g. `stripe` or `razorpay` |
| `PAYMENT_GATEWAY_SECRET_KEY` | Subscriptions | Server-only merchant verification key |
| `MATINIXX_STUDIO_ADMIN_UIDS` | Super Admin RBAC | Owner UID (`EmACynd4BEYiJDKAxvKQArHWt4P2`) + optional additional verified admin UIDs |
| `MATINIXX_STUDIO_ADMIN_EMAILS` | Super Admin RBAC | Optional additional verified admin emails (paired with UID; never email domain) |

---

## 3. Firebase & Firestore Deployment
1. **Security Rules**: Deployed via `firestore.rules`. Always lint with `npm run lint:rules` (`eslint firestore.rules`) and run `npm test` before deploying updates.
2. **Composite Indexes**: Deploy `firestore.indexes.json` via Firebase CLI:
   ```bash
   firebase deploy --only firestore:indexes
   ```
3. **Authentication Providers**:
   - Verify **Google**, **Email/Password**, and **Phone** sign-in providers in Firebase Console -> Authentication -> Sign-in method, and verify Authorized Domains before launch.
4. **Bootstrapped Super Admin**:
   - Exact verified identity pair `writeme.manoj@gmail.com` + UID `EmACynd4BEYiJDKAxvKQArHWt4P2` (`email_verified == true`) is bootstrapped as `super_admin` across frontend, backend, and Firestore Rules, and can manage additional staff via `/manager/erp/roles` (`/studioRoles/{uid}`).

---

## 4. Backup & Disaster Recovery Plan
1. **Scheduled Firestore Exports**:
   - Configure daily automated Firestore exports to a versioned Google Cloud Storage bucket (`gcloud firestore export gs://<backup-bucket>/firestore/$(date +%Y-%m-%d)`).
   - Enable Point-in-Time Recovery (PITR) in Cloud Firestore Enterprise/Standard settings for minute-level rollback up to 7 days.
2. **Bunny Stream & Storage Redundancy**:
   - Enable Bunny Storage Edge Replication across primary regions (Asia / Europe / US).
   - Retain master video archival copies in cold object storage (GCS Archive / S3 Glacier) with Bunny Video GUIDs mapped in Firestore (`bunnyVideoId`).
3. **Recovery Verification**:
   - Perform quarterly restore drills into a staging Firestore database and run `npm test` + `/api/v1/system/status` health verification.

---

## 5. Production Launch Verification Checklist
- [ ] `npm run lint` (`tsc --noEmit`) passes with 0 errors
- [ ] `npm run build` (`vite build`) passes with 0 errors
- [ ] `npm run lint:rules` (`eslint firestore.rules`) passes with 0 errors
- [ ] `npm test` passes all contract, API, Bunny Stream, OTT logic, and rules tests
- [ ] `BUNNY_STREAM_*` secrets configured and tested via `/studio/videos`
- [ ] `PLAYBACK_SIGNING_SECRET` configured to a persistent secret across instances
- [ ] Payment gateway configured before enabling paid upgrades on `/membership`
- [ ] Review and customize `firestore.rules` before opening to general public traffic
