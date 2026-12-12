# MATINIXX Content Publishing Workflow

## 1. Canonical Lifecycle States
Defined in `shared/contracts/workflow.ts`:

```text
draft ──▶ uploading ──▶ processing ──▶ ready ──▶ published ──▶ unpublished ──▶ archived
                │            │                                      │
                ▼            ▼                                      ▼
             failed ◀────────┘                                  published
```

### Independent Status Separation
- **Publication Status (`status`)**: `draft | uploading | processing | ready | published | unpublished | archived | failed`
- **Media Processing Status (`videoReference.processingStatus`)**: `draft | uploading | processing | ready | failed`

Separating these two fields ensures that an editor updating movie artwork or metadata never accidentally exposes an unfinished or failed transcode to public viewers.

## 2. Publish Gating Rules (`canPublishContent`)
A Movie or Episode CANNOT transition to `published` unless ALL of the following pass:
1. `isDeleted` is false.
2. `videoReference.processingStatus === 'ready'` (Bunny Stream encoding webhook returned Finished).
3. `videoReference.providerVideoId` and `videoReference.streamingOutput.hlsPlaylistPath` are valid.
4. Current status is `ready` or `unpublished`.

## 3. Viewer Visibility Rules (`isVisibleToViewer`)
Both Firestore Security Rules (`isPublishedAndReady(existing())`) and Backend API repositories enforce:
- Only documents with `status === 'published'` AND (`processingStatus === 'ready'` when present) are returned in Viewer home carousels, category browsing, details pages, and global search.
- `draft`, `uploading`, `processing`, `unpublished`, `archived`, and `failed` items are invisible to Viewer.
