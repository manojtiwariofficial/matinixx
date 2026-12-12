import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import type { ContentStatus, UserRole, VideoProcessingStatus } from '../../shared/contracts';
import { db, handleFirestoreError, OperationType } from '../database/firebase';
import type { Certification, ContentItem, VideoQuality } from '../types/ott';
import { isValidEntityId, slugifyTitle } from '../utilities/ottLogic';

export interface StudioTitleRecord {
  id: string;
  title: string;
  slug: string;
  tagline?: string;
  description: string;
  contentType: 'movie' | 'web_series' | 'tv_show' | 'documentary' | 'short_film' | 'special';
  status: ContentStatus;
  processingStatus: VideoProcessingStatus;
  posterUrl: string;
  thumbnailUrl: string;
  bannerUrl: string;
  streamRef: string;
  trailerStreamRef?: string;
  bunnyVideoId?: string;
  trailerBunnyVideoId?: string;
  genres: string[];
  language: string;
  releaseYear: number;
  runtimeMinutes: number;
  certification: Certification;
  matinixxRating: number;
  videoQuality: VideoQuality;
  isOriginal?: boolean;
  isFeatured?: boolean;
  isTrending?: boolean;
  isPopular?: boolean;
  isNewRelease?: boolean;
  isRegional?: boolean;
  isKidsSafe?: boolean;
  isPremium?: boolean;
  totalSeasons?: number;
  artPalette?: [string, string, string];
  artMotif?: ContentItem['artMotif'];
  updatedBy?: string;
}

export interface StudioSeasonRecord {
  id: string;
  seriesId: string;
  seasonNumber: number;
  title: string;
  synopsis: string;
  releaseYear: number;
  status: ContentStatus;
  episodeCount: number;
}

export interface StudioEpisodeRecord {
  id: string;
  seriesId: string;
  seasonId: string;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  synopsis: string;
  runtimeMinutes: number;
  thumbnailUrl: string;
  streamRef: string;
  bunnyVideoId?: string;
  videoQuality: VideoQuality;
  status: ContentStatus;
  processingStatus: VideoProcessingStatus;
  skipMarkers?: {
    introStart: number;
    introEnd: number;
    creditsStart: number;
  };
}

export interface StudioBannerRecord {
  id: string;
  contentId: string;
  contentType: StudioTitleRecord['contentType'];
  order: number;
  badgeText?: string;
  bannerUrl?: string;
  status: ContentStatus;
}

export interface StudioLiveChannelRecord {
  id: string;
  name: string;
  slug: string;
  shortCode: string;
  category: string;
  language: string;
  logoAccent: string;
  bannerUrl: string;
  streamRef: string;
  isLive: boolean;
  viewerCountLabel?: string;
  certification: Certification;
  status: ContentStatus;
  currentProgram?: {
    title: string;
    timeRange: string;
    description: string;
    progressPercent: number;
  };
  nextProgram?: {
    title: string;
    timeRange: string;
  };
}

export interface StudioStaffRoleRecord {
  uid: string;
  role: Exclude<UserRole, 'viewer'>;
  email: string;
  assignedBy: string;
  active: boolean;
}

export type VideoAssetUploadStatus = 'initialized' | 'uploading' | 'uploaded' | 'failed';

export interface StudioVideoAssetRecord {
  id: string;
  bunnyVideoId: string;
  libraryId: string;
  title: string;
  uploadStatus: VideoAssetUploadStatus;
  processingStatus: VideoProcessingStatus;
  encodeProgress: number;
  durationSeconds: number;
  availableResolutions?: string[];
  hlsPath: string;
  thumbnailUrl?: string;
  linkedContentId?: string;
  linkedContentType?: 'movie' | 'episode' | 'trailer';
  updatedBy?: string;
}

export interface BunnyVideoItem {
  videoId: string;
  libraryId: string;
  title: string;
  lengthSeconds: number;
  encodeProgress: number;
  statusCode: number;
  processingStatus: VideoProcessingStatus;
  availableResolutions: string[];
  hlsPath: string;
  hlsUrl: string;
  thumbnailUrl: string;
  dateUploaded: string;
}

export interface BunnyTusSession {
  videoId: string;
  libraryId: string;
  title: string;
  tusUploadEndpoint: string;
  authorizationSignature: string;
  expirationTime: number;
  hlsPath: string;
  hlsUrl: string;
  thumbnailUrl: string;
}

export interface StudioSystemStatus {
  actor: { uid: string; email: string; role: UserRole };
  integrations: {
    firebaseClientConfigured: boolean;
    firebaseProjectId: string | null;
    firebaseAdminTokenVerificationReady: boolean;
    bunnyStreamConfigured: boolean;
    bunnyTokenAuthConfigured?: boolean;
    bunnyWebhookConfigured?: boolean;
    bunnyStorageConfigured: boolean;
    billingGatewayConfigured: boolean;
    activeCatalogueMode: string;
  };
  requiredEnvVars: {
    bunnyStream: string[];
    bunnyStorage: string[];
    billing: string[];
  };
}

function encodeBase64Utf8(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function studioFetch<T>(user: User, url: string, init?: RequestInit): Promise<T> {
  const token = await user.getIdToken();
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init?.headers || {}),
    },
  });
  const json = (await res.json()) as { success?: boolean; data?: T; error?: { code?: string; message?: string } };
  if (!res.ok || !json.success) {
    const err = new Error(json.error?.message || `Studio API request failed (${res.status})`) as Error & {
      code?: string;
      status?: number;
    };
    err.code = json.error?.code;
    err.status = res.status;
    throw err;
  }
  return json.data as T;
}

function makeDocId(prefix: string, title: string): string {
  const base = slugifyTitle(title).replace(/-/g, '_').slice(0, 40) || 'item';
  const suffix = Date.now().toString(36).slice(-5);
  return `${prefix}_${base}_${suffix}`;
}

export const studioService = {
  // ---------------- Backend Status & Bunny Stream ----------------
  getSystemStatus(user: User): Promise<StudioSystemStatus> {
    return studioFetch<StudioSystemStatus>(user, '/api/v1/studio/status');
  },

  listBunnyVideos(user: User, page = 1, limitCount = 25): Promise<{
    totalItems: number;
    currentPage: number;
    itemsPerPage: number;
    items: BunnyVideoItem[];
  }> {
    return studioFetch(user, `/api/v1/studio/bunny/videos?page=${page}&limit=${limitCount}`);
  },

  initBunnyUpload(user: User, title: string): Promise<BunnyTusSession> {
    return studioFetch<BunnyTusSession>(user, '/api/v1/studio/bunny/upload-init', {
      method: 'POST',
      body: JSON.stringify({ title }),
    });
  },

  getBunnyVideoStatus(user: User, videoId: string): Promise<BunnyVideoItem> {
    return studioFetch<BunnyVideoItem>(user, `/api/v1/studio/bunny/videos/${encodeURIComponent(videoId)}`);
  },

  deleteBunnyVideo(user: User, videoId: string): Promise<{ deleted: true; videoId: string }> {
    return studioFetch(user, `/api/v1/studio/bunny/videos/${encodeURIComponent(videoId)}`, {
      method: 'DELETE',
    });
  },

  /**
   * Direct browser-to-Bunny Stream TUS 1.0.0 resumable chunked upload.
   * Uses only the server-signed AuthorizationSignature & ExpirationTime — never touches BUNNY_STREAM_API_KEY.
   */
  async uploadFileToBunnyTus(
    session: BunnyTusSession,
    file: File,
    onProgress?: (progress: { uploadedBytes: number; totalBytes: number; percent: number }) => void,
    signal?: AbortSignal
  ): Promise<void> {
    if (!file || file.size <= 0) {
      throw new Error('Select a non-empty video file to upload.');
    }

    const baseHeaders: Record<string, string> = {
      'Tus-Resumable': '1.0.0',
      AuthorizationSignature: session.authorizationSignature,
      AuthorizationExpire: String(session.expirationTime),
      VideoId: session.videoId,
      LibraryId: session.libraryId,
    };

    const metadata = [
      `filetype ${encodeBase64Utf8(file.type || 'video/mp4')}`,
      `title ${encodeBase64Utf8(session.title)}`,
    ].join(',');

    const createRes = await fetch(session.tusUploadEndpoint, {
      method: 'POST',
      headers: {
        ...baseHeaders,
        'Upload-Length': String(file.size),
        'Upload-Metadata': metadata,
      },
      signal,
    });

    if (!createRes.ok) {
      throw new Error(`Bunny TUS upload creation failed (HTTP ${createRes.status}).`);
    }

    const locationHeader = createRes.headers.get('Location') || createRes.headers.get('location');
    if (!locationHeader) {
      throw new Error('Bunny TUS endpoint did not return an upload Location header.');
    }

    const uploadUrl = new URL(locationHeader, session.tusUploadEndpoint).toString();
    const CHUNK_SIZE = 5 * 1024 * 1024; // 5 MiB chunks
    let offset = 0;

    onProgress?.({ uploadedBytes: 0, totalBytes: file.size, percent: 0 });

    while (offset < file.size) {
      const end = Math.min(offset + CHUNK_SIZE, file.size);
      const chunk = file.slice(offset, end);

      const patchRes = await fetch(uploadUrl, {
        method: 'PATCH',
        headers: {
          ...baseHeaders,
          'Upload-Offset': String(offset),
          'Content-Type': 'application/offset+octet-stream',
        },
        body: chunk,
        signal,
      });

      if (!patchRes.ok) {
        throw new Error(`Bunny TUS chunk upload failed at byte ${offset} (HTTP ${patchRes.status}).`);
      }

      const returnedOffset = Number(
        patchRes.headers.get('Upload-Offset') || patchRes.headers.get('upload-offset')
      );
      offset = Number.isFinite(returnedOffset) && returnedOffset > offset ? returnedOffset : end;

      onProgress?.({
        uploadedBytes: Math.min(offset, file.size),
        totalBytes: file.size,
        percent: Math.min(100, Math.round((offset / file.size) * 100)),
      });
    }
  },

  // ---------------- Shared Firestore Video Assets Registry ----------------
  listVideoAssets(maxItems = 100): Promise<StudioVideoAssetRecord[]> {
    return this.listCollection<StudioVideoAssetRecord>('videoAssets', maxItems);
  },

  async upsertVideoAsset(
    user: User,
    input: Omit<StudioVideoAssetRecord, 'id'> & { id?: string }
  ): Promise<StudioVideoAssetRecord> {
    const videoId = (input.id || input.bunnyVideoId).trim();
    if (!isValidEntityId(videoId)) {
      throw new Error('Invalid Bunny Stream video ID for Firestore persistence.');
    }

    const payload: Record<string, unknown> = {
      id: videoId,
      bunnyVideoId: videoId,
      libraryId: input.libraryId.trim().slice(0, 64),
      title: input.title.trim().slice(0, 180) || 'Untitled Video',
      uploadStatus: input.uploadStatus,
      processingStatus: input.processingStatus,
      encodeProgress: Math.max(0, Math.min(100, Math.round(input.encodeProgress || 0))),
      durationSeconds: Math.max(0, Math.round(input.durationSeconds || 0)),
      hlsPath: (input.hlsPath || `/${videoId}/playlist.m3u8`).trim().slice(0, 250),
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    };

    if (Array.isArray(input.availableResolutions)) {
      payload.availableResolutions = input.availableResolutions
        .map((r) => String(r).trim().slice(0, 32))
        .filter(Boolean)
        .slice(0, 12);
    }
    if (input.thumbnailUrl?.trim()) {
      payload.thumbnailUrl = input.thumbnailUrl.trim().slice(0, 1000);
    }
    if (input.linkedContentId?.trim()) {
      payload.linkedContentId = input.linkedContentId.trim().slice(0, 128);
    }
    if (input.linkedContentType) {
      payload.linkedContentType = input.linkedContentType;
    }

    const ref = doc(db, 'videoAssets', videoId);
    try {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        await updateDoc(ref, payload);
      } else {
        await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
      }
      return { ...input, id: videoId, bunnyVideoId: videoId };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `videoAssets/${videoId}`);
      throw error;
    }
  },

  async deleteVideoAsset(videoId: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'videoAssets', videoId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `videoAssets/${videoId}`);
    }
  },

  // ---------------- Shared Firestore Catalogue CRUD ----------------
  async listCollection<T>(colName: string, maxItems = 80): Promise<T[]> {
    try {
      const snap = await getDocs(query(collection(db, colName), limit(maxItems)));
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colName);
      return [];
    }
  },

  async saveTitle(
    colName: 'movies' | 'series',
    user: User,
    input: Omit<StudioTitleRecord, 'id' | 'slug'> & { id?: string; slug?: string },
    isCreate: boolean
  ): Promise<StudioTitleRecord> {
    const id = input.id && isValidEntityId(input.id) ? input.id : makeDocId(colName === 'movies' ? 'mov' : 'ser', input.title);
    const slug = (input.slug && slugifyTitle(input.slug)) || slugifyTitle(input.title) || id;

    // Enforce MATINIXX content publishing workflow rule
    if (input.status === 'published' && input.processingStatus !== 'ready') {
      throw new Error('Cannot publish a title until video processing status is Ready.');
    }

    const payload: Record<string, unknown> = {
      id,
      title: input.title.trim().slice(0, 180),
      slug: slug.slice(0, 120),
      description: input.description.trim().slice(0, 2000),
      contentType: input.contentType,
      status: input.status,
      processingStatus: input.processingStatus,
      posterUrl: input.posterUrl.trim().slice(0, 1000),
      thumbnailUrl: (input.thumbnailUrl || input.posterUrl).trim().slice(0, 1000),
      bannerUrl: (input.bannerUrl || input.posterUrl).trim().slice(0, 1000),
      streamRef: (input.streamRef || 'hls_primary').trim().slice(0, 250),
      genres: (input.genres.length > 0 ? input.genres : ['Drama']).slice(0, 10),
      language: input.language.trim().slice(0, 40) || 'Hindi',
      releaseYear: Math.max(1900, Math.min(2100, Math.round(input.releaseYear))),
      runtimeMinutes: Math.max(1, Math.min(1000, Math.round(input.runtimeMinutes))),
      certification: input.certification,
      matinixxRating: Math.max(0, Math.min(10, Number(input.matinixxRating) || 8.5)),
      videoQuality: input.videoQuality,
      isOriginal: Boolean(input.isOriginal),
      isFeatured: Boolean(input.isFeatured),
      isTrending: Boolean(input.isTrending),
      isPopular: Boolean(input.isPopular),
      isNewRelease: Boolean(input.isNewRelease),
      isRegional: Boolean(input.isRegional),
      isKidsSafe: Boolean(input.isKidsSafe),
      isPremium: Boolean(input.isPremium),
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    };

    if (input.tagline?.trim()) payload.tagline = input.tagline.trim().slice(0, 200);
    if (input.trailerStreamRef?.trim()) payload.trailerStreamRef = input.trailerStreamRef.trim().slice(0, 250);
    if (input.bunnyVideoId?.trim()) payload.bunnyVideoId = input.bunnyVideoId.trim().slice(0, 128);
    if (input.trailerBunnyVideoId?.trim()) payload.trailerBunnyVideoId = input.trailerBunnyVideoId.trim().slice(0, 128);
    if (typeof input.totalSeasons === 'number') payload.totalSeasons = input.totalSeasons;
    if (input.artPalette) payload.artPalette = input.artPalette;
    if (input.artMotif) payload.artMotif = input.artMotif;

    const ref = doc(db, colName, id);
    try {
      if (isCreate) {
        await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
      } else {
        await updateDoc(ref, payload);
      }
      return { ...input, id, slug };
    } catch (error) {
      handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, `${colName}/${id}`);
      throw error;
    }
  },

  async deleteTitle(colName: 'movies' | 'series', id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, colName, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${colName}/${id}`);
    }
  },

  async saveSeason(
    input: Omit<StudioSeasonRecord, 'id'> & { id?: string },
    isCreate: boolean
  ): Promise<StudioSeasonRecord> {
    const id = input.id && isValidEntityId(input.id) ? input.id : `${input.seriesId}_s${input.seasonNumber}`;
    const payload = {
      id,
      seriesId: input.seriesId,
      seasonNumber: Math.max(1, Math.round(input.seasonNumber)),
      title: input.title.trim().slice(0, 160),
      synopsis: input.synopsis.trim().slice(0, 1200),
      releaseYear: Math.max(1900, Math.min(2100, Math.round(input.releaseYear))),
      status: input.status,
      episodeCount: Math.max(0, Math.round(input.episodeCount)),
      updatedAt: serverTimestamp(),
    };
    const ref = doc(db, 'seasons', id);
    try {
      if (isCreate) {
        await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
      } else {
        await updateDoc(ref, payload);
      }
      return { ...input, id };
    } catch (error) {
      handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, `seasons/${id}`);
      throw error;
    }
  },

  async deleteSeason(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'seasons', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `seasons/${id}`);
    }
  },

  async saveEpisode(
    input: Omit<StudioEpisodeRecord, 'id'> & { id?: string },
    isCreate: boolean
  ): Promise<StudioEpisodeRecord> {
    if (input.status === 'published' && input.processingStatus !== 'ready') {
      throw new Error('Cannot publish an episode until processing status is Ready.');
    }
    const id =
      input.id && isValidEntityId(input.id)
        ? input.id
        : `${input.seasonId}_e${input.episodeNumber}_${Date.now().toString(36).slice(-4)}`;

    const payload: Record<string, unknown> = {
      id,
      seriesId: input.seriesId,
      seasonId: input.seasonId,
      seasonNumber: Math.max(1, Math.round(input.seasonNumber)),
      episodeNumber: Math.max(1, Math.round(input.episodeNumber)),
      title: input.title.trim().slice(0, 180),
      synopsis: input.synopsis.trim().slice(0, 1500),
      runtimeMinutes: Math.max(1, Math.round(input.runtimeMinutes)),
      thumbnailUrl: input.thumbnailUrl.trim().slice(0, 1000),
      streamRef: (input.streamRef || 'hls_primary').trim().slice(0, 250),
      videoQuality: input.videoQuality,
      status: input.status,
      processingStatus: input.processingStatus,
      skipMarkers: input.skipMarkers || { introStart: 15, introEnd: 65, creditsStart: 2040 },
      updatedAt: serverTimestamp(),
    };
    if (input.bunnyVideoId?.trim()) payload.bunnyVideoId = input.bunnyVideoId.trim().slice(0, 128);

    const ref = doc(db, 'episodes', id);
    try {
      if (isCreate) {
        await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
      } else {
        await updateDoc(ref, payload);
      }
      return { ...input, id };
    } catch (error) {
      handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, `episodes/${id}`);
      throw error;
    }
  },

  async deleteEpisode(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'episodes', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `episodes/${id}`);
    }
  },

  async saveBanner(
    input: Omit<StudioBannerRecord, 'id'> & { id?: string },
    isCreate: boolean
  ): Promise<StudioBannerRecord> {
    const id = input.id && isValidEntityId(input.id) ? input.id : makeDocId('ban', input.contentId);
    const payload: Record<string, unknown> = {
      id,
      contentId: input.contentId,
      contentType: input.contentType,
      order: Math.max(0, Math.min(100, Math.round(input.order))),
      status: input.status,
      updatedAt: serverTimestamp(),
    };
    if (input.badgeText?.trim()) payload.badgeText = input.badgeText.trim().slice(0, 80);
    if (input.bannerUrl?.trim()) payload.bannerUrl = input.bannerUrl.trim().slice(0, 1000);

    const ref = doc(db, 'banners', id);
    try {
      if (isCreate) {
        await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
      } else {
        await updateDoc(ref, payload);
      }
      return { ...input, id };
    } catch (error) {
      handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, `banners/${id}`);
      throw error;
    }
  },

  async deleteBanner(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'banners', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `banners/${id}`);
    }
  },

  async saveLiveChannel(
    input: Omit<StudioLiveChannelRecord, 'id' | 'slug'> & { id?: string; slug?: string },
    isCreate: boolean
  ): Promise<StudioLiveChannelRecord> {
    const id = input.id && isValidEntityId(input.id) ? input.id : makeDocId('live', input.name);
    const slug = (input.slug && slugifyTitle(input.slug)) || slugifyTitle(input.name) || id;
    const payload: Record<string, unknown> = {
      id,
      name: input.name.trim().slice(0, 120),
      slug: slug.slice(0, 120),
      shortCode: input.shortCode.trim().toUpperCase().slice(0, 16),
      category: input.category.trim().slice(0, 60),
      language: input.language.trim().slice(0, 40),
      logoAccent: input.logoAccent.trim().slice(0, 32) || '#D8006C',
      bannerUrl: input.bannerUrl.trim().slice(0, 1000),
      streamRef: (input.streamRef || 'live_hls').trim().slice(0, 500),
      isLive: Boolean(input.isLive),
      viewerCountLabel: (input.viewerCountLabel || 'Live').trim().slice(0, 40),
      certification: input.certification,
      status: input.status,
      currentProgram: input.currentProgram || {
        title: `${input.name} Live Feed`,
        timeRange: 'Live Now',
        description: `Live broadcast on ${input.name}.`,
        progressPercent: 45,
      },
      nextProgram: input.nextProgram || {
        title: 'Up Next on MATINIXX',
        timeRange: 'Following',
      },
      updatedAt: serverTimestamp(),
    };
    const ref = doc(db, 'liveChannels', id);
    try {
      if (isCreate) {
        await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
      } else {
        await updateDoc(ref, payload);
      }
      return { ...input, id, slug };
    } catch (error) {
      handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, `liveChannels/${id}`);
      throw error;
    }
  },

  async deleteLiveChannel(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'liveChannels', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `liveChannels/${id}`);
    }
  },

  async saveStaffRole(
    adminUser: User,
    input: { uid: string; email: string; role: Exclude<UserRole, 'viewer'>; active: boolean },
    isCreate: boolean
  ): Promise<void> {
    const uid = input.uid.trim();
    if (!isValidEntityId(uid)) {
      throw new Error('Firebase UID must contain only alphanumeric, underscore, or hyphen characters.');
    }
    const payload = {
      uid,
      email: input.email.trim().toLowerCase().slice(0, 160),
      role: input.role,
      active: Boolean(input.active),
      assignedBy: adminUser.uid,
      updatedAt: serverTimestamp(),
    };
    const ref = doc(db, 'studioRoles', uid);
    try {
      if (isCreate) {
        await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
      } else {
        await updateDoc(ref, payload);
      }
    } catch (error) {
      handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, `studioRoles/${uid}`);
      throw error;
    }
  },

  async deleteStaffRole(uid: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'studioRoles', uid));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `studioRoles/${uid}`);
    }
  },
};
