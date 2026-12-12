# MATINIXX STUDIO Integration Guide

This guide enables the future **MATINIXX STUDIO** application to connect directly to the shared MATINIXX backend and Firestore database without modifying Viewer code or renaming data models.

## 1. Shared Assets to Reuse Directly
1. **TypeScript Contracts**: Import `/shared/contracts` (`MovieContract`, `SeriesContract`, `SeasonContract`, `EpisodeContract`, `BannerContract`, `LiveChannelContract`, `VideoAssetReference`, `canPublishContent`, `hasStudioPermission`).
2. **Firestore Collections**: Write to the exact 12 Studio collections documented in `docs/FIRESTORE_SCHEMA.md` and `firebase-blueprint.json`.
3. **Composite Indexes**: Deploy `/firestore.indexes.json` via Firebase CLI (`firebase deploy --only firestore:indexes`).

## 2. How Studio Publishes Content That Appears Automatically in Viewer
1. Studio creates a draft document in `/movies/{movieId}` (or `/episodes/{episodeId}`) with `status: 'draft'` and `videoReference.processingStatus: 'draft'`.
2. Studio requests a server-authorized Bunny Stream upload session (via trusted Studio backend; never using Viewer).
3. As Bunny Stream encodes the video, the Bunny webhook updates `videoReference.processingStatus` (`uploading` → `processing` → `ready`) and populates `streamingOutput.hlsPlaylistPath` and `renditions`.
4. Studio uploads posters/banners/thumbnails to Bunny Storage and writes the public CDN URLs (`posterUrl`, `bannerUrl`, `thumbnailUrl`).
5. A `super_admin`, `studio_admin`, `content_manager`, or `studio_editor` clicks **Publish**:
   - Studio backend validates `canPublishContent(...)`.
   - Sets `status: 'published'`, `publishedAt: serverTimestamp()`, `updatedAt: serverTimestamp()`.
6. **MATINIXX VIEWER** immediately surfaces the published title in Hero Banners, Home Carousels, Search, and Category pages with zero code changes!

## 3. Role Provisioning for MATINIXX STUDIO / MATINIXX MANAGER
- Primary owner (`writeme.manoj@gmail.com` + UID `EmACynd4BEYiJDKAxvKQArHWt4P2`, verified email) resolves consistently to `super_admin`.
- Assign additional staff roles exclusively via `super_admin` / trusted server-side admin tooling (`/studioRoles/{uid}`, `/user_roles/{uid}`, or Firebase custom claim `matinixxRole`).
- Supported Studio/Manager roles: `super_admin`, `studio_admin`, `content_manager`, `studio_editor`, `studio_uploader`, `finance_manager`, `support_manager`.
- Never embed Studio screens, upload dashboards, or admin routes inside MATINIXX VIEWER for regular viewers.
