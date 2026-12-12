# MATINIXX STUDIO <-> MATINIXX VIEWER Shared Backend Contract

This document defines the shared Firestore collections, content publication lifecycle, and Viewer API contracts so the separately developed **MATINIXX STUDIO** application can manage all entertainment catalogue records without modifying the Viewer application.

## 1. Shared Firestore Collections (20 Entities)

### Studio-Managed Read-Only Catalogue (Viewer Reads `status == "published"` Only)
1. `movies/{movieId}` — Feature films, short films, documentaries, music videos, specials, trailers, promos.
2. `series/{seriesId}` — Web series and TV shows.
3. `seasons/{seasonId}` — Dynamic seasons linked by `seriesId` & `seasonNumber`.
4. `episodes/{episodeId}` — Episodes linked by `seriesId`, `seasonId`, `episodeNumber`, intro/recap/credits timestamps, and playback references.
5. `categories/{categoryId}` — Homepage carousel rows and browse categories.
6. `genres/{genreId}` — Genre taxonomy (Action, Crime, Thriller, Drama, etc.).
7. `languages/{languageId}` — Regional & global languages (Hindi, English, Marathi, Bhojpuri, Gujarati, Bengali, Punjabi, Haryanvi, Telugu, Tamil, Malayalam, Kannada, Urdu, Nepali, and any Studio-added languages).
8. `banners/{bannerId}` — Ordered Hero Banner rotation slots linked to published content.
9. `liveChannels/{channelId}` — Authorized Live TV HLS channels with EPG (`currentProgram`, `nextProgram`).
10. `appSettings/{settingId}` — Viewer runtime configuration (`guestBrowsingEnabled`, featured flags).

### Viewer Account & Personalization Collections (Owner-Isolated Under `/users/{userId}`)
11. `users/{userId}` — Private account details, preferences, bounded `searchHistory`.
12. `users/{userId}/profiles/{profileId}` — Multi-profile support (Main, Additional, Kids Mode, certification cap, optional PIN hash).
13. `users/{userId}/watchlists/{itemId}` — Per-profile My List synchronized across devices.
14. `users/{userId}/continueWatching/{entryId}` — Exact resume timestamp, `videoId`, `seasonId`, `episodeId`, `completionPercent`.
15. `users/{userId}/watchHistory/{entryId}` — Per-profile viewing history.
16. `users/{userId}/ratings/{ratingId}` — Per-profile Like / Dislike feedback.
17. `users/{userId}/notifications/{notificationId}` — Release alerts, new episode drops, announcements.
18. `users/{userId}/subscriptions/{subscriptionId}` — Backend-verified membership entitlements (`free`, `basic`, `standard`, `premium`; strictly read-only to client).
19. `users/{userId}/playbackSessions/{sessionId}` — Concurrency/heartbeat session tracking.
20. `reviews/{reviewId}` — Published viewer reviews.

## 2. Secure Playback & Entitlement API Endpoints (`server.ts`)
- `GET /api/health` — Backend readiness probe.
- `GET /api/catalog/bootstrap` — Returns published catalogue payload (Firestore-backed when Studio has published records, or clearly flagged `demoMode: true` sample catalogue during development).
- `POST /api/playback/authorize` — Verifies content status, Kids Mode / certification constraints, and server-side subscription entitlement before issuing a short-lived signed playback descriptor (`streamUrl`, `hlsUrl`, `subtitles`, `audioTracks`, `qualities`). Private storage paths or signing secrets are never exposed to the client.
- `GET /api/subscription/status` — Returns backend-verified membership tier and device/resolution entitlements.
