# MATINIXX — Complete OTT & Watch and Earn Platform Architecture

## 1. Platform Overview & Business Model
- **Model**: 100% FREE Advertising-Supported OTT Platform (zero viewer subscription fee).
- **Watch & Earn Program**:
  - Rewards eligible viewers in **INR cash** strictly for **verified content watch time** (never for ad clicks or ad interactions).
  - **Dynamic Monthly Formula (Server-Side Integer Paise / Micro-Paise Arithmetic)**:
    - `Reward Pool = Approved Collected Net Advertising Revenue × Approved Reward Pool %` (capped at 25.00%).
    - `Monthly Reward Rate = Reward Pool ÷ Total Eligible Watch Minutes` (zero-minute and zero-pool safe).
    - `Viewer Reward = Viewer Eligible Watch Minutes × Monthly Reward Rate`.
  - **Minimum Withdrawal**: ₹100.00 (10,000 paise) via UPI or Bank Transfer; balances below ₹100 carry forward automatically.
  - **Governance**: Immutable published monthly snapshots, immutable reward ledger, server-side-only calculations, Finance Manager / Super Admin approval workflow, and clearly labelled Sandbox/Test payout mode until a merchant payout gateway is approved and connected.
- **Strategic Advertising Partner & Equity Program**:
  - Strictly separates **Advertising Services Contribution**, **Equity Subscription**, and **Total Commercial Commitment**.
  - Proposed Private Limited Company structure with up to 25% proposed Strategic Partner Equity Reserve (subject to legal approval, board resolution, ROC filing, and formal share allotment). Zero auto-issued shares; zero guaranteed returns or dividends.

## 2. Visual Identity
- **Deep Black Primary Canvas**: `#050505`
- **Arctic Silver Secondary Text / Borders**: `#C8D2DC`
- **Ice Blue Interactive Accent**: `#00BFFF`
- **High-Contrast White**: `#F5F7FA`
- **Typography**: `Outfit` (Display), `Plus Jakarta Sans` (Body), `JetBrains Mono` + `tabular-nums` (Financial & Analytics).

## 3. Modular Folder Structure
- `/shared/contracts/` — Canonical TypeScript contracts (`entities.ts`, `media.ts`, `workflow.ts`, `api.ts`, `watchAndEarn.ts`).
- `/server/` — Trusted Express API v1 backend (`config/`, `middleware/`, `validators/`, `services/`, `controllers/`, `routes/`):
  - `playbackTrackingService.ts` — Verified playback session & heartbeat validation engine.
  - `rewardEngineService.ts` — Decimal-safe Watch & Earn monthly calculation, approval, immutable snapshot, and ledger distribution engine.
  - `walletLedgerService.ts` — Immutable cash wallet ledger, balance projection, KYC/fraud/idempotency withdrawal engine, and Sandbox payout reconciliation.
  - `platformModulesService.ts` — Advertiser portal, Strategic Partner & Equity registry, Support tickets, Fraud alerts, Legal policies, Audit logs, and Super Admin ERP KPIs + CSV exports.
  - `bunnyStreamService.ts` — Server-side Bunny Stream TUS init, HMAC-SHA256 webhook verification, and V2 CDN token signing.
- `/src/` — Modular React + TypeScript frontend:
  - `pages/` — OTT Viewer (`HomePage`, `BrowseCatalogPage`, `VideoPlayerPage`, `WatchAndEarnPage`, `WalletPage`, `AdvertiserPortalPage`, `StrategicPartnerPortalPage`, `SuperAdminErpPage`, `AccountSettingsPage`, `AuthPages`, etc.).
  - `studio/` — Content Management System (Movies, Web Series, TV Shows, Music, Kids, Sports, Banners, Live TV, Bunny Video Library, Role Management).
  - `player/` — HLS.js OTT Video Player with authenticated Watch & Earn heartbeat tracking.

## 4. Complete Database Schema (26+ Collections)
1. `users/{userId}` (+ subcollections `profiles`, `watchlists`, `continueWatching`, `watchHistory`, `ratings`, `notifications`, `playbackSessions`, `devices`, `subscriptions`, `paymentTransactions`)
2. `user_roles/{uid}` & `studioRoles/{uid}` (authoritative RBAC, zero client writes)
3. `devices/{deviceId}`
4. `content/{contentId}`, `movies/{movieId}`, `series/{seriesId}`, `seasons/{seasonId}`, `episodes/{episodeId}`, `categories/{categoryId}`, `genres/{genreId}`, `languages/{languageId}`, `banners/{bannerId}`, `liveChannels/{channelId}`, `videoAssets/{videoId}`
5. `watch_sessions/{sessionId}` (server-managed verified sessions)
6. `playback_events/{eventId}` (server-managed heartbeat/state events)
7. `eligible_watch_minutes/{monthUserId}` (server-managed monthly eligible watch totals)
8. `reward_budgets/{budgetId}` (Finance Manager / Super Admin monthly drafts & approvals)
9. `monthly_reward_rates/{rateId}` (immutable published monthly snapshots)
10. `reward_ledger/{entryId}` (append-only immutable financial ledger)
11. `wallet_balances/{userId}` (server-derived cash wallet summary)
12. `withdrawal_requests/{requestId}` (viewer-submitted via API, server-validated)
13. `payout_transactions/{payoutId}` (server-managed payout execution & reconciliation)
14. `advertisers/{advertiserId}`
15. `campaigns/{campaignId}`
16. `ad_creatives/{creativeId}`
17. `strategic_partners/{partnerId}`
18. `equity_records/{recordId}` (Company Secretary / Finance Manager / Super Admin only)
19. `invoices/{invoiceId}`
20. `notifications/{notificationId}`
21. `support_tickets/{ticketId}`
22. `fraud_alerts/{alertId}`
23. `legal_policies/{policyId}`
24. `audit_logs/{logId}` (append-only server audit trail)

## 5. Role Permission Matrix (7 Roles)
| Role | OTT Viewer | CMS / Bunny | Watch & Earn / Wallet | Advertiser Portal | Strategic Partner | Finance / Payouts / Equity | Support Tickets | Super Admin ERP & Roles |
|---|---|---|---|---|---|---|---|---|
| `viewer` | Full | Read Published | Own Only | Apply | Apply | None | Own Tickets | None |
| `content_manager` | Full | Create/Edit/Publish | Own Only | Read | None | None | Own Tickets | Content Module |
| `advertiser` | Full | Read Published | Own Only | Own Company & Campaigns | None | Own Invoices | Own Tickets | None |
| `strategic_partner` | Full | Read Published | Own Only | Read Own Campaigns | Own Commercial & Proposed Equity | Own Invoices | Own Tickets | None |
| `finance_manager` | Full | Read | Own + Audit | Invoices | Financial Verification | Reward Budgets, Approvals, Payouts, Equity Records | Read | Finance & Audit Modules |
| `support_manager` | Full | Read | Own Only | Read | Read | None | All Tickets | Support & Users Modules |
| `super_admin` | Full | Full | Full | Full | Full | Full | Full | Full ERP + Role Assignment |

## 6. Module Dependency Plan
1. **Shared Contracts & RBAC** -> foundation for all APIs, rules, and UI portals.
2. **Backend Trusted Services** (`playbackTrackingService`, `rewardEngineService`, `walletLedgerService`, `platformModulesService`) -> Express API v1 routes & validators.
3. **Firestore Security Rules & Indexes** -> least-privilege access preventing any client financial/role/equity tampering.
4. **OTT Viewer Rebrand & Player Tracking** -> Deep Black / Arctic Silver / Ice Blue UI + Music Videos + authenticated 20s heartbeat integration.
5. **Financial, Advertiser, Partner & ERP Portals** -> `/watch-and-earn`, `/wallet`, `/advertiser`, `/partner`, `/admin`, plus upgraded `/account` & `/studio`.
6. **Automated Test Suite & Browser Verification** -> `node:test` financial/playback/wallet/RBAC/rules tests + Playwright desktop & mobile checks.
