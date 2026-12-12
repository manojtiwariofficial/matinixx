# MATINIXX Firestore Security Specification (24 Collections + Studio RBAC)

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every path not explicitly matched is denied for both reads and writes.
2. **PII & Private Account Isolation**: `/users/{userId}` and all nested private subcollections (`profiles`, `watchlists`, `continueWatching`, `watchHistory`, `ratings`, `notifications`, `subscriptions`, `playbackSessions`, `devices`, `paymentTransactions`) are accessible ONLY to the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
3. **Viewer Read-Only Studio Catalogue**: All 12 Studio-managed catalogue collections (`movies`, `series`, `seasons`, `episodes`, `categories`, `genres`, `languages`, `banners`, `liveChannels`, `appSettings`, `contentCollections`, `persons`) are strictly read-only (`allow write: if false`) for Viewer clients and expose ONLY `status == 'published'` (and media-ready) records.
4. **No Self-Assigned Studio Roles or Entitlements**: `/studioRoles/{uid}`, `/users/{userId}/subscriptions/{id}`, and `/users/{userId}/paymentTransactions/{id}` forbid all client SDK writes (`allow create, update, delete: if false`).
5. **Anti-Update-Gap & Schema Strictness**: Every client write validates `isValidId()`, strict `hasAll`/`hasOnly` keys, string `.size()` limits, `affectedKeys().hasOnly(...)` on update, immutable ownership/timestamps (`createdAt`), and server `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. Unverified email trying to create `/users/{uid}` -> DENIED (`email_verified == true`).
2. Cross-account read on `/users/{otherUid}` or `/users/{otherUid}/devices/{id}` -> DENIED (`isOwner`).
3. Blanket `list` on `/users` -> DENIED (`allow list: if false`).
4. Viewer client writing to `/movies/{movieId}` or `/contentCollections/{id}` -> DENIED (`allow write: if false`).
5. Viewer reading an unpublished/draft/processing movie (`status: 'draft'` or `processingStatus: 'processing'`) -> DENIED.
6. Client self-assigning `studio_admin` in `/studioRoles/{uid}` -> DENIED (`allow write: if false`).
7. Client self-upgrading `/users/{uid}/subscriptions/sub_pro` or forging `/users/{uid}/paymentTransactions/tx_1` -> DENIED.
8. Shadow field injection (`{ ..., isAdmin: true, role: 'studio_admin' }`) on `/users/{uid}` -> DENIED (`hasOnly`).
9. Document ID poisoning (`../bad/id` or >128-char ID) -> DENIED (`isValidId`).
10. Backdated client timestamp (`createdAt != request.time`) -> DENIED.
11. Deleting the Main profile (`isMain: true`) -> DENIED.
12. Value poisoning on `/users/{uid}/devices/{id}` (invalid platform enum or >80-char name) -> DENIED (`isValidDevice`).
