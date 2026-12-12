# MATINIXX Shared Firestore Schema & Composite Indexes (24 Collections)

All 24 collections plus `/studioRoles` are synchronized across `shared/contracts/entities.ts`, `firebase-blueprint.json`, `firestore.rules`, and `firestore.indexes.json`.

## 1. User-Scoped Collections (Owner-Only, PII Isolated)

| # | Collection Path | Key Required Fields | Viewer Access | Notes |
|---|---|---|---|---|
| 1 | `/users/{userId}` | `uid`, `displayName`, `email`, `preferredLanguage`, `autoplayNextEpisode`, `createdAt`, `updatedAt` | Owner `get/create/update/delete`; `list: false` | Verified email required; no client role fields. |
| 2 | `/users/{userId}/profiles/{profileId}` | `id`, `userId`, `name`, `isKids`, `isMain`, `maxCertification`, `preferredLanguage`, `createdAt`, `updatedAt` | Owner CRUD (`isMain == true` cannot be deleted) | Supports Kids Mode & PIN hash. |
| 12 | `/users/{userId}/watchHistory/{entryId}` | `id`, `userId`, `profileId`, `contentId`, `title`, `contentType`, `watchedSeconds`, `completed`, `watchedAt` | Owner CRUD | Scoped per profile via `profileId`. |
| 13 | `/users/{userId}/continueWatching/{entryId}` | `id`, `userId`, `profileId`, `contentId`, `videoId`, `contentType`, `positionSeconds`, `durationSeconds`, `completionPercent`, `lastWatchedAt` | Owner CRUD | Synced resume timestamps across devices. |
| 14 | `/users/{userId}/watchlists/{itemId}` | `id`, `userId`, `profileId`, `contentId`, `contentType`, `title`, `addedAt` | Owner `get/list/create/delete` | Immutable entries (`update: false`). |
| 15 | `/users/{userId}/ratings/{ratingId}` | `id`, `userId`, `profileId`, `contentId`, `sentiment` (`like`/`dislike`), `updatedAt` | Owner CRUD | Feeds personalized recommendations. |
| 17 | `/users/{userId}/notifications/{notificationId}` | `id`, `userId`, `type`, `title`, `message`, `isRead`, `createdAt` | Owner `get/list/delete`, update `isRead` only | Created strictly by server/Studio. |
| 18 | `/users/{userId}/subscriptions/{subscriptionId}` | `id`, `userId`, `tier`, `status`, `maxResolution`, `simultaneousStreams` | Owner `get/list`; **all client writes denied** | Server-verified entitlements only. |
| 19 | `/users/{userId}/playbackSessions/{sessionId}` | `id`, `userId`, `profileId`, `contentId`, `quality`, `startedAt`, `lastHeartbeatAt` | Owner CRUD | Concurrency & heartbeat tracking. |
| 20 | `/users/{userId}/devices/{deviceId}` | `id`, `userId`, `deviceName`, `platform`, `revoked`, `lastActiveAt`, `createdAt` | Owner CRUD | Device management & sign-out revocation. |
| 24 | `/users/{userId}/paymentTransactions/{transactionId}` | `id`, `userId`, `subscriptionId`, `amountMinor`, `currency`, `status` | Owner `get/list`; **all client writes denied** | Written exclusively by billing webhook backend. |

## 2. Studio-Managed Catalogue Collections (Viewer Read-Only)

| # | Collection Path | Key Required Fields | Visibility Gate |
|---|---|---|---|
| 3 | `/movies/{movieId}` | `id`, `title`, `slug`, `type`, `videoReference`, `genres`, `languages`, `releaseYear`, `runtime`, `certification`, `featured`, `trending`, `isPremium`, `status`, `createdAt`, `updatedAt` | `status == 'published'` & `processingStatus == 'ready'` |
| 4 | `/series/{seriesId}` | `id`, `title`, `slug`, `type`, `totalSeasons`, `genres`, `languages`, `certification`, `featured`, `trending`, `isPremium`, `status` | `status == 'published'` & ready |
| 5 | `/seasons/{seasonId}` | `id`, `seriesId`, `seasonNumber`, `title`, `status` | `status == 'published'` |
| 6 | `/episodes/{episodeId}` | `id`, `seriesId`, `seasonId`, `episodeNumber`, `title`, `runtime`, `skipMarkers`, `videoReference`, `status` | `status == 'published'` & `processingStatus == 'ready'` |
| 7 | `/categories/{categoryId}` | `id`, `name`, `slug`, `order`, `status` | `status == 'published'` |
| 8 | `/genres/{genreId}` | `id`, `name`, `slug`, `order`, `status` | `status == 'published'` |
| 9 | `/languages/{languageId}` | `id`, `code`, `name`, `nativeName`, `status` | `status == 'published'` |
| 10 | `/banners/{bannerId}` | `id`, `contentId`, `contentType`, `priority`, `status` | `status == 'published'` |
| 11 | `/liveChannels/{channelId}` | `id`, `name`, `category`, `streamReference`, `currentProgram`, `status` | `status == 'published'` |
| 16 | `/reviews/{reviewId}` | `id`, `userId`, `authorName`, `contentId`, `score` (1–5), `body`, `status`, `createdAt`, `updatedAt` | Public read (`published`), verified author write |
| 21 | `/appSettings/{settingId}` | `id`, `guestBrowsingEnabled`, `maintenanceMode`, `status` | `status == 'published'` |
| 22 | `/contentCollections/{collectionId}` | `id`, `title`, `slug`, `contentIds`, `order`, `status` | `status == 'published'` |
| 23 | `/persons/{personId}` | `id`, `name`, `slug`, `roles`, `status` | `status == 'published'` |
| RBAC | `/studioRoles/{uid}` | `uid`, `role` (`super_admin`/`studio_admin`/`studio_editor`/`studio_uploader`), `active` | Self `get` + `super_admin` manage only; zero self-escalation |

## 3. Composite Indexes (`firestore.indexes.json`)
Required composite indexes are pre-declared in `/firestore.indexes.json` for:
- Published movies (`status ASC, publishedAt DESC`)
- Featured movies (`status ASC, featured ASC, publishedAt DESC`)
- Trending movies (`status ASC, trending ASC, publishedAt DESC`)
- Movies by genre (`status ASC, genres CONTAINS, releaseYear DESC`)
- Movies by language (`status ASC, languages CONTAINS, releaseYear DESC`)
- Published series (`status ASC, publishedAt DESC`) & series by genre
- Seasons by series (`seriesId ASC, status ASC, seasonNumber ASC`)
- Episodes by season (`seasonId ASC, status ASC, episodeNumber ASC`)
- Banners by priority (`status ASC, priority ASC`)
- Watch history by user + profile (`userId ASC, profileId ASC, watchedAt DESC`)
- Continue watching by user + profile (`userId ASC, profileId ASC, lastWatchedAt DESC`)
- Watchlists by user + profile (`userId ASC, profileId ASC, addedAt DESC`)
- Notifications by user + unread status (`userId ASC, isRead ASC, createdAt DESC`)
- Reviews by content (`contentId ASC, status ASC, createdAt DESC`)
- Content collections by order (`status ASC, order ASC`)
