# MATINIXX Media & Bunny Stream Integration Contract

## 1. Separation of Concerns
- **Bunny Stream**: Handles master video ingestion, adaptive HLS transcoding (360p → 4K UHD), `.m3u8` playlist generation, video thumbnails, and signed HLS token delivery.
- **Bunny Storage + Pull Zone CDN**: Stores static artwork (`poster`, `banner`, `thumbnail`) and `.vtt` subtitle files, keeping original asset paths distinct from generated CDN URLs.
- **Firestore**: Stores only non-secret media references (`VideoAssetReference`, `ImageAssetReference`). **Never store Bunny API keys or token signing keys in Firestore or frontend code.**

## 2. Bunny Stream Lifecycle Contract (`server/services/bunnyStreamService.ts`)

| Step | Actor | Action & Security Boundary |
|---|---|---|
| 1. Create Video Object | Studio Backend | Calls Bunny Stream API (`POST /library/{libraryId}/videos`) using server-only `BUNNY_STREAM_API_KEY`. Receives `guid` (`providerVideoId`). |
| 2. Authorized TUS Upload | Studio Backend → Studio UI | Generates short-lived SHA-256 TUS signature (`libraryId + apiKey + expirationTime + videoId`) so Studio UI uploads directly to Bunny without ever seeing `BUNNY_STREAM_API_KEY`. |
| 3. Processing Webhook | Bunny Stream → Backend | Sends status codes (`0=Queued`, `1=Processing`, `2=Encoding`, `3/4=Finished`, `5=Failed`). Backend verifies `BUNNY_STREAM_WEBHOOK_SECRET` via timing-safe HMAC and updates `videoReference.processingStatus`. |
| 4. Subtitles & Thumbnails | Studio Backend | Uploads `.vtt` caption tracks and custom poster/thumbnail frames to Bunny Storage CDN and saves references in `videoReference.subtitles` & `posterUrl`/`bannerUrl`. |
| 5. Viewer Playback Auth | Viewer → `POST /api/v1/playback/session` | Backend verifies profile certification, subscription tier, and signs HLS URL (`SHA256(tokenKey + tokenPath + expires)`) valid for 30 minutes. |
| 6. Video Deletion | Studio Admin Backend | Unpublishes Firestore document first (`status: 'archived'`), then deletes Bunny video GUID via server-only API key. |

## 3. Required Server Environment Variables (Unconfigured Until Provided)
Configure these in your server secret manager (see `.env.example`):
- `BUNNY_STREAM_LIBRARY_ID`
- `BUNNY_STREAM_API_KEY`
- `BUNNY_STREAM_CDN_HOSTNAME`
- `BUNNY_STREAM_TOKEN_KEY`
- `BUNNY_STREAM_WEBHOOK_SECRET`
- `BUNNY_STORAGE_ZONE`
- `BUNNY_STORAGE_REGION`
- `BUNNY_STORAGE_API_KEY`
- `BUNNY_STORAGE_CDN_BASE_URL`

Until configured, `GET /api/v1/system/status` honestly reports `bunnyStreamConfigured: false` and `bunnyStorageConfigured: false`, and Viewer playback uses open development HLS demo streams.
