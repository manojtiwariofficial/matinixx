# MATINIXX Shared REST API Contract (`/api/v1`)

## 1. Standard Response Envelopes

### Success Envelope
```json
{
  "success": true,
  "data": {},
  "meta": {
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 42,
      "totalPages": 3,
      "hasNextPage": true,
      "hasPrevPage": false
    },
    "dataSource": "development_demo",
    "timestamp": "2026-12-10T00:00:00.000Z"
  }
}
```

### Error Envelope
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR | UNAUTHORIZED | FORBIDDEN | PARENTAL_RESTRICTED | NOT_FOUND | RATE_LIMITED | SERVICE_UNCONFIGURED | INTERNAL_ERROR",
    "message": "Human-readable description"
  },
  "timestamp": "2026-12-10T00:00:00.000Z"
}
```

## 2. Authentication & Rate Limiting
- **Auth Header**: `Authorization: Bearer <Firebase_ID_Token>` verified via Firebase Admin SDK (`verifyIdToken`).
- **Rate Limit**: 180 requests / 60s per IP (`429 RATE_LIMITED`).
- **Pagination**: `page` (default `1`, min `1`), `limit` (default `20`, max `50`).

## 3. Endpoint Specification

| Method | Endpoint | Auth | Query / Body Parameters | Authorization & Behavior |
|---|---|---|---|---|
| `GET` | `/api/v1/system/status` | Public | None | Reports honest Firebase, Bunny Stream, Bunny Storage, and billing configuration status. |
| `GET` | `/api/v1/movies` | Optional | `page`, `limit`, `genre`, `language`, `year`, `featured`, `trending`, `kids` | Returns paginated `MovieContract[]` filtered strictly to `published` & `ready`. |
| `GET` | `/api/v1/movies/:id` | Optional | `:id` (ID or slug) | Returns `MovieContract` or `404 NOT_FOUND` if unpublished/missing. |
| `GET` | `/api/v1/series` | Optional | `page`, `limit`, `genre`, `language`, `year`, `kids` | Returns paginated published `SeriesContract[]`. |
| `GET` | `/api/v1/series/:id` | Optional | `:id` (ID or slug) | Returns `{ series, seasons, episodes }` for published series. |
| `GET` | `/api/v1/seasons/:id` | Optional | `:id` (seasonId) | Returns `{ season, episodes }` for published season. |
| `GET` | `/api/v1/episodes/:id` | Optional | `:id` (episodeId) | Returns published & media-ready `EpisodeContract`. |
| `GET` | `/api/v1/categories` | Public | None | Returns published `CategoryContract[]` sorted by `order`. |
| `GET` | `/api/v1/genres` | Public | None | Returns published `GenreContract[]` sorted by `order`. |
| `GET` | `/api/v1/languages` | Public | None | Returns published `LanguageContract[]` sorted by `order`. |
| `GET` | `/api/v1/banners` | Public | None | Returns published `BannerContract[]` sorted by `priority`. |
| `GET` | `/api/v1/search` | Optional | `q`, `kids`, `page`, `limit` | Searches published movies & series by title, cast, director, genre, language, tags. |
| `GET` | `/api/v1/recommendations` | Optional | `genre`, `kids`, `page`, `limit` | Returns ranked recommendations excluding unpublished content. |
| `GET` | `/api/v1/live-channels` | Optional | `category` | Returns published `LiveChannelContract[]` with EPG metadata. |
| `GET` | `/api/v1/profiles` | **Required** | None | Returns `ProfileContract[]` owned exclusively by `req.actor.uid`. |
| `GET` | `/api/v1/watchlist` | **Required** | `profileId` (optional) | Returns owner's saved `WatchlistContract[]`. |
| `POST` | `/api/v1/watchlist` | **Required** | `{ profileId, contentId, contentType, title }` | Validates IDs & enum; adds item (`201 Created`). |
| `DELETE` | `/api/v1/watchlist/:id` | **Required** | `:id` (entry or contentId) | Removes owner's watchlist entry (`404` if not owned/found). |
| `POST` | `/api/v1/watch-progress` | **Required** | `{ profileId, contentId, videoId, contentType, seasonId?, episodeId?, positionSeconds, durationSeconds }` | Upserts `ContinueWatchingContract`; clears at >=95% completion. |
| `GET` | `/api/v1/continue-watching` | **Required** | `profileId` (optional) | Returns owner's in-progress items. |
| `POST` | `/api/v1/playback/session` | Optional | `{ contentId, episodeId?, streamRef?, certification?, profileMaxCertification?, isKidsProfile?, isLive? }` | Enforces parental controls (`403 PARENTAL_RESTRICTED`), returns signed HLS URL & `playbackToken` (`201 Created`). |
| `GET` | `/api/v1/notifications` | **Required** | None | Returns owner's `NotificationContract[]`. |
