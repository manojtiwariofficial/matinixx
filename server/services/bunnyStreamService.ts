import crypto from 'node:crypto';
import type { VideoProcessingStatus } from '../../shared/contracts';
import { getBunnyStreamConfig, isDemoPlaybackAllowed, serverConfig } from '../config/env';
import { AppHttpError } from '../types/express';

export interface BunnyPlaybackResolution {
  provider: 'bunny_stream' | 'demo_open_stream';
  bunnyVideoId?: string;
  hlsUrl: string;
  mp4Url: string;
  embedUrl?: string;
  thumbnailUrl?: string;
  qualities: Array<{ label: string; height: number; bitrateKbps: number }>;
  audioTracks: Array<{ code: string; label: string }>;
  subtitles: Array<{ code: string; label: string }>;
}

const DEMO_OPEN_STREAMS: Record<string, Omit<BunnyPlaybackResolution, 'provider'>> = {
  hls_primary: {
    hlsUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    mp4Url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
    qualities: [
      { label: 'Auto', height: 0, bitrateKbps: 0 },
      { label: '4K UHD', height: 2160, bitrateKbps: 16000 },
      { label: '1440p QHD', height: 1440, bitrateKbps: 9500 },
      { label: '1080p Full HD', height: 1080, bitrateKbps: 5500 },
      { label: '720p HD', height: 720, bitrateKbps: 2800 },
      { label: '480p SD', height: 480, bitrateKbps: 1200 },
      { label: '360p Low', height: 360, bitrateKbps: 700 },
    ],
    audioTracks: [
      { code: 'hi', label: 'Hindi (Dolby Atmos 5.1)' },
      { code: 'en', label: 'English (Original 5.1)' },
      { code: 'ta', label: 'Tamil (Stereo)' },
      { code: 'te', label: 'Telugu (Stereo)' },
    ],
    subtitles: [
      { code: 'en', label: 'English' },
      { code: 'hi', label: 'Hindi' },
      { code: 'fr', label: 'French' },
      { code: 'de', label: 'German' },
      { code: 'zh', label: 'Chinese (Simplified)' },
      { code: 'es', label: 'Spanish' },
    ],
  },
  mp4_action: {
    hlsUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    mp4Url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4',
    qualities: [
      { label: 'Auto', height: 0, bitrateKbps: 0 },
      { label: '4K UHD', height: 2160, bitrateKbps: 15000 },
      { label: '1080p Full HD', height: 1080, bitrateKbps: 5200 },
      { label: '720p HD', height: 720, bitrateKbps: 2600 },
      { label: '480p SD', height: 480, bitrateKbps: 1100 },
      { label: '360p Low', height: 360, bitrateKbps: 650 },
    ],
    audioTracks: [
      { code: 'en', label: 'English (5.1 Surround)' },
      { code: 'hi', label: 'Hindi (Dubbed)' },
      { code: 'mr', label: 'Marathi (Stereo)' },
    ],
    subtitles: [
      { code: 'en', label: 'English' },
      { code: 'hi', label: 'Hindi' },
      { code: 'es', label: 'Spanish' },
      { code: 'fr', label: 'French' },
    ],
  },
  mp4_family: {
    hlsUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    mp4Url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
    qualities: [
      { label: 'Auto', height: 0, bitrateKbps: 0 },
      { label: '1080p Full HD', height: 1080, bitrateKbps: 4800 },
      { label: '720p HD', height: 720, bitrateKbps: 2400 },
      { label: '480p SD', height: 480, bitrateKbps: 1000 },
      { label: '360p Low', height: 360, bitrateKbps: 600 },
    ],
    audioTracks: [
      { code: 'en', label: 'English (Original)' },
      { code: 'hi', label: 'Hindi' },
      { code: 'bn', label: 'Bengali' },
    ],
    subtitles: [
      { code: 'en', label: 'English' },
      { code: 'hi', label: 'Hindi' },
      { code: 'fr', label: 'French' },
    ],
  },
  live_hls: {
    hlsUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    mp4Url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
    qualities: [
      { label: 'Auto', height: 0, bitrateKbps: 0 },
      { label: '1080p Full HD', height: 1080, bitrateKbps: 5000 },
      { label: '720p HD', height: 720, bitrateKbps: 2500 },
      { label: '480p SD', height: 480, bitrateKbps: 1200 },
      { label: '360p Low', height: 360, bitrateKbps: 650 },
    ],
    audioTracks: [
      { code: 'en', label: 'English Live' },
      { code: 'hi', label: 'Hindi Live' },
    ],
    subtitles: [
      { code: 'en', label: 'English (CC)' },
      { code: 'hi', label: 'Hindi (CC)' },
    ],
  },
};

export interface BunnyLibraryVideoSummary {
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

export interface BunnyTusUploadInit {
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

const BUNNY_API_BASE = 'https://video.bunnycdn.com';
const SAFE_VIDEO_ID_RE = /^[a-zA-Z0-9_-]{4,64}$/;
const UUID_VIDEO_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]{1,80}$/;

interface RawBunnyVideo {
  guid?: string;
  title?: string;
  length?: number;
  encodeProgress?: number;
  status?: number;
  availableResolutions?: string;
  dateUploaded?: string;
}

function toBase64UrlNoPad(buf: Buffer): string {
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

/**
 * Bunny Stream Integration Service
 *
 * SECURITY:
 * - BUNNY_STREAM_API_KEY, BUNNY_STREAM_READ_API_KEY, BUNNY_STREAM_TOKEN_KEY, and
 *   BUNNY_STREAM_WEBHOOK_SECRET remain strictly server-side in process.env.
 * - Outbound calls are pinned exclusively to https://video.bunnycdn.com.
 * - Never fakes uploads or silently falls back to demo playback in production.
 */
export const bunnyStreamService = {
  isConfigured(): boolean {
    const cfg = getBunnyStreamConfig();
    return Boolean(cfg.libraryId && cfg.apiKey && cfg.cdnHostname);
  },

  assertConfigured(): {
    libraryId: string;
    apiKey: string;
    readApiKey: string;
    cdnHostname: string;
    tokenKey: string;
  } {
    const cfg = getBunnyStreamConfig();
    if (!cfg.libraryId || !cfg.apiKey || !cfg.cdnHostname) {
      throw new AppHttpError(
        503,
        'SERVICE_UNCONFIGURED',
        'Bunny Stream is not configured on the server. Set BUNNY_STREAM_LIBRARY_ID, BUNNY_STREAM_API_KEY, and BUNNY_STREAM_CDN_HOSTNAME in server secrets.'
      );
    }
    return {
      libraryId: cfg.libraryId,
      apiKey: cfg.apiKey,
      readApiKey: cfg.readApiKey || cfg.apiKey,
      cdnHostname: cfg.cdnHostname,
      tokenKey: cfg.tokenKey,
    };
  },

  assertValidVideoId(videoId: string): string {
    const clean = videoId.trim();
    if (!SAFE_VIDEO_ID_RE.test(clean)) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', 'Invalid Bunny Stream video ID format.');
    }
    return clean;
  },

  /**
   * Resolves an explicit bunnyVideoId or a Bunny GUID encoded inside streamRef
   * (`bunny:<guid>`, raw UUID GUID, Bunny Pull Zone URL, or Bunny mediadelivery URL).
   */
  extractBunnyVideoId(bunnyVideoId?: string, streamRef?: string): string | null {
    if (bunnyVideoId && bunnyVideoId.trim().length > 0) {
      return this.assertValidVideoId(bunnyVideoId);
    }
    if (streamRef && streamRef.trim().length > 0) {
      const trimmed = streamRef.trim();
      if (trimmed.startsWith('bunny:')) {
        return this.assertValidVideoId(trimmed.slice(6));
      }
      if (UUID_VIDEO_ID_RE.test(trimmed)) {
        return this.assertValidVideoId(trimmed);
      }
      if (
        /^https:\/\/[^/]*b-cdn\.net\//i.test(trimmed) ||
        /^https:\/\/iframe\.mediadelivery\.net\//i.test(trimmed)
      ) {
        const match = trimmed.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
        if (match) {
          return this.assertValidVideoId(match[0]);
        }
      }
    }
    return null;
  },

  /**
   * Maps Bunny Stream numeric encoding webhook statuses to MATINIXX VideoProcessingStatus.
   * Ref: Bunny Stream status codes:
   *   0=Queued, 1=Processing, 2=Encoding, 3=Finished, 4=ResolutionFinished,
   *   5=Failed, 6=PresignedUploadStarted, 7=PresignedUploadFinished,
   *   8=PresignedUploadFailed, 9=CaptionsGenerated, 10=TitleOrDescriptionGenerated
   */
  mapBunnyStatusCode(statusCode: number): VideoProcessingStatus {
    switch (statusCode) {
      case 0:
      case 6:
        return 'uploading';
      case 1:
      case 2:
      case 7:
        return 'processing';
      case 3:
      case 4:
      case 9:
      case 10:
        return 'ready';
      case 5:
      case 8:
      default:
        return 'failed';
    }
  },

  /**
   * Signs a single-file Bunny CDN URL (e.g. thumbnail.jpg or play_720p.mp4)
   * using Bunny CDN Token Authentication V2 query-string signing.
   */
  signBunnyFileUrl(
    bunnyVideoId: string,
    fileName: string,
    expiresInSeconds = 1800,
    options?: { userIp?: string; nowSeconds?: number }
  ): string {
    const cleanId = this.assertValidVideoId(bunnyVideoId);
    const cleanFile = fileName.trim();
    if (!SAFE_FILENAME_RE.test(cleanFile) || cleanFile.includes('..')) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', 'Invalid Bunny CDN asset file name.');
    }
    const { cdnHostname, tokenKey } = getBunnyStreamConfig();
    if (!cdnHostname) {
      throw new AppHttpError(
        503,
        'SERVICE_UNCONFIGURED',
        'Bunny Stream CDN hostname is not configured on the server.'
      );
    }
    const resourcePath = `/${cleanId}/${cleanFile}`;
    const baseUrl = `https://${cdnHostname}${resourcePath}`;

    if (!tokenKey) {
      return baseUrl;
    }

    const nowSec = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
    const expires = nowSec + Math.max(60, Math.floor(expiresInSeconds));
    const userIp = options?.userIp?.trim() || '';
    const hashableBase = `${tokenKey}${resourcePath}${expires}${userIp}`;
    const token = toBase64UrlNoPad(crypto.createHash('sha256').update(hashableBase).digest());

    return `${baseUrl}?token=${token}&expires=${expires}`;
  },

  buildThumbnailUrl(bunnyVideoId: string, expiresInSeconds = 3600): string {
    const { cdnHostname } = getBunnyStreamConfig();
    if (!cdnHostname) return '';
    return this.signBunnyFileUrl(bunnyVideoId, 'thumbnail.jpg', expiresInSeconds);
  },

  /**
   * Generates a Bunny Stream TUS direct-upload SHA-256 signature without exposing BUNNY_STREAM_API_KEY.
   * Official Bunny Stream TUS Contract: SHA256(library_id + api_key + expiration_time + video_id)
   */
  computeTusSignature(params: {
    libraryId: string;
    apiKey: string;
    expirationTime: number;
    videoId: string;
  }): string {
    const raw = `${params.libraryId}${params.apiKey}${params.expirationTime}${params.videoId}`;
    return crypto.createHash('sha256').update(raw).digest('hex');
  },

  /**
   * Signs a Bunny Stream HLS playlist URL using Bunny CDN Advanced Token Authentication V2
   * with directory-scoped `token_path` and path-based `bcdn_token` URL structure so HLS.js
   * relative variant playlists and `.ts` / `.m4s` segments automatically inherit the token.
   *
   * Official BunnyCDN.TokenAuthentication V2 algorithm:
   *   signaturePath = `/${videoId}/`
   *   parameterData = `token_path=${signaturePath}`
   *   hashableBase  = `${tokenKey}${signaturePath}${expires}${userIp}${parameterData}`
   *   token         = base64url_nopad(SHA256(hashableBase))
   *   signedUrl     = `https://${cdnHostname}/bcdn_token=${token}&expires=${expires}&token_path=${encodeURIComponent(signaturePath)}/${videoId}/playlist.m3u8`
   */
  signBunnyHlsUrl(
    bunnyVideoId: string,
    expiresInSeconds = 1800,
    options?: { userIp?: string; nowSeconds?: number }
  ): string {
    const cleanId = this.assertValidVideoId(bunnyVideoId);
    const { cdnHostname, tokenKey } = getBunnyStreamConfig();
    if (!cdnHostname) {
      throw new AppHttpError(
        503,
        'SERVICE_UNCONFIGURED',
        'Bunny Stream CDN hostname is not configured on the server.'
      );
    }

    const tokenPath = `/${cleanId}/`;
    const unsignedUrl = `https://${cdnHostname}/${cleanId}/playlist.m3u8`;

    if (!tokenKey) {
      return unsignedUrl;
    }

    const nowSec = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
    const expires = nowSec + Math.max(60, Math.floor(expiresInSeconds));
    const userIp = options?.userIp?.trim() || '';
    const parameterData = `token_path=${tokenPath}`;
    const hashableBase = `${tokenKey}${tokenPath}${expires}${userIp}${parameterData}`;
    const token = toBase64UrlNoPad(crypto.createHash('sha256').update(hashableBase).digest());

    const encodedTokenPath = encodeURIComponent(tokenPath);
    return `https://${cdnHostname}/bcdn_token=${token}&expires=${expires}&token_path=${encodedTokenPath}/${cleanId}/playlist.m3u8`;
  },

  /**
   * Builds a Bunny Stream Embed Player URL, signed with official Bunny Embed View Token Auth
   * (SHA256 hex of tokenKey + videoId + expires) whenever BUNNY_STREAM_TOKEN_KEY is set.
   */
  signBunnyEmbedUrl(
    bunnyVideoId: string,
    expiresInSeconds = 1800,
    options?: { nowSeconds?: number }
  ): string | undefined {
    const cleanId = this.assertValidVideoId(bunnyVideoId);
    const { libraryId, tokenKey } = getBunnyStreamConfig();
    if (!libraryId) return undefined;
    const base = `https://iframe.mediadelivery.net/embed/${encodeURIComponent(libraryId)}/${cleanId}`;
    if (!tokenKey) {
      return `${base}?autoplay=true&preload=true&responsive=true`;
    }
    const nowSec = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
    const expires = nowSec + Math.max(60, Math.floor(expiresInSeconds));
    const token = crypto
      .createHash('sha256')
      .update(`${tokenKey}${cleanId}${expires}`)
      .digest('hex');
    return `${base}?token=${token}&expires=${expires}&autoplay=true&preload=true&responsive=true`;
  },

  mapRawBunnyVideo(raw: RawBunnyVideo, libraryId: string): BunnyLibraryVideoSummary {
    const videoId = String(raw.guid || '');
    const statusCode = typeof raw.status === 'number' ? raw.status : 0;
    const resolutions =
      typeof raw.availableResolutions === 'string' && raw.availableResolutions.trim().length > 0
        ? raw.availableResolutions
            .split(',')
            .map((r) => r.trim())
            .filter(Boolean)
        : [];
    const { cdnHostname } = getBunnyStreamConfig();
    return {
      videoId,
      libraryId,
      title: String(raw.title || 'Untitled Video'),
      lengthSeconds: typeof raw.length === 'number' ? raw.length : 0,
      encodeProgress: typeof raw.encodeProgress === 'number' ? raw.encodeProgress : 0,
      statusCode,
      processingStatus: this.mapBunnyStatusCode(statusCode),
      availableResolutions: resolutions,
      hlsPath: videoId ? `/${videoId}/playlist.m3u8` : '',
      hlsUrl: videoId && cdnHostname ? this.signBunnyHlsUrl(videoId) : '',
      thumbnailUrl: videoId ? this.buildThumbnailUrl(videoId) : '',
      dateUploaded: String(raw.dateUploaded || new Date().toISOString()),
    };
  },

  /**
   * Creates a real Bunny Stream video object and returns a signed TUS direct upload session.
   */
  async createVideoAndInitTusUpload(
    title: string,
    collectionId?: string
  ): Promise<BunnyTusUploadInit> {
    const { libraryId, apiKey } = this.assertConfigured();
    const cleanTitle = title.trim().slice(0, 160);
    if (!cleanTitle) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', 'Video title is required.');
    }

    const endpoint = `${BUNNY_API_BASE}/library/${encodeURIComponent(libraryId)}/videos`;
    const bodyPayload: Record<string, string> = { title: cleanTitle };
    if (collectionId && SAFE_VIDEO_ID_RE.test(collectionId.trim())) {
      bodyPayload.collectionId = collectionId.trim();
    }

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        AccessKey: apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(bodyPayload),
    });

    if (!response.ok) {
      throw new AppHttpError(
        502,
        'INTERNAL_ERROR',
        `Bunny Stream video creation failed with HTTP ${response.status}.`
      );
    }

    const created = (await response.json()) as RawBunnyVideo;
    const videoId = this.assertValidVideoId(String(created.guid || ''));
    const expirationTime = Math.floor(Date.now() / 1000) + 3600;
    const authorizationSignature = this.computeTusSignature({
      libraryId,
      apiKey,
      expirationTime,
      videoId,
    });

    return {
      videoId,
      libraryId,
      title: String(created.title || cleanTitle),
      tusUploadEndpoint: `${BUNNY_API_BASE}/tusupload`,
      authorizationSignature,
      expirationTime,
      hlsPath: `/${videoId}/playlist.m3u8`,
      hlsUrl: this.signBunnyHlsUrl(videoId),
      thumbnailUrl: this.buildThumbnailUrl(videoId),
    };
  },

  /**
   * Lists real videos from the configured Bunny Stream library using the read-only API key when available.
   */
  async listLibraryVideos(page = 1, itemsPerPage = 25): Promise<{
    totalItems: number;
    currentPage: number;
    itemsPerPage: number;
    items: BunnyLibraryVideoSummary[];
  }> {
    const { libraryId, readApiKey } = this.assertConfigured();
    const safePage = Math.max(1, Math.min(500, Math.floor(page)));
    const safeLimit = Math.max(1, Math.min(100, Math.floor(itemsPerPage)));
    const url = `${BUNNY_API_BASE}/library/${encodeURIComponent(libraryId)}/videos?page=${safePage}&itemsPerPage=${safeLimit}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        AccessKey: readApiKey,
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      throw new AppHttpError(
        502,
        'INTERNAL_ERROR',
        `Unable to list Bunny Stream library videos (HTTP ${response.status}).`
      );
    }

    const payload = (await response.json()) as {
      totalItems?: number;
      currentPage?: number;
      itemsPerPage?: number;
      items?: RawBunnyVideo[];
    };

    return {
      totalItems: typeof payload.totalItems === 'number' ? payload.totalItems : 0,
      currentPage: typeof payload.currentPage === 'number' ? payload.currentPage : safePage,
      itemsPerPage: typeof payload.itemsPerPage === 'number' ? payload.itemsPerPage : safeLimit,
      items: Array.isArray(payload.items)
        ? payload.items.map((item) => this.mapRawBunnyVideo(item, libraryId))
        : [],
    };
  },

  /**
   * Fetches live encoding & playback readiness status for a single Bunny Stream video.
   */
  async getVideoDetails(videoId: string): Promise<BunnyLibraryVideoSummary> {
    const { libraryId, readApiKey } = this.assertConfigured();
    const cleanId = this.assertValidVideoId(videoId);
    const url = `${BUNNY_API_BASE}/library/${encodeURIComponent(libraryId)}/videos/${encodeURIComponent(cleanId)}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        AccessKey: readApiKey,
        Accept: 'application/json',
      },
    });

    if (response.status === 404) {
      throw new AppHttpError(404, 'NOT_FOUND', 'Bunny Stream video not found.');
    }
    if (!response.ok) {
      throw new AppHttpError(
        502,
        'INTERNAL_ERROR',
        `Unable to fetch Bunny Stream video status (HTTP ${response.status}).`
      );
    }

    const raw = (await response.json()) as RawBunnyVideo;
    return this.mapRawBunnyVideo(raw, libraryId);
  },

  /**
   * Permanently deletes a video object from Bunny Stream (Studio Admin only).
   */
  async deleteVideo(videoId: string): Promise<{ deleted: true; videoId: string }> {
    const { libraryId, apiKey } = this.assertConfigured();
    const cleanId = this.assertValidVideoId(videoId);
    const url = `${BUNNY_API_BASE}/library/${encodeURIComponent(libraryId)}/videos/${encodeURIComponent(cleanId)}`;

    const response = await fetch(url, {
      method: 'DELETE',
      headers: {
        AccessKey: apiKey,
        Accept: 'application/json',
      },
    });

    if (!response.ok && response.status !== 404) {
      throw new AppHttpError(
        502,
        'INTERNAL_ERROR',
        `Failed to delete Bunny Stream video (HTTP ${response.status}).`
      );
    }

    return { deleted: true, videoId: cleanId };
  },

  /**
   * Timing-safe HMAC-SHA256 verification for Bunny Stream encoding webhooks using exact raw request body.
   * Official Bunny Stream secret: BUNNY_STREAM_WEBHOOK_SECRET or BUNNY_STREAM_READ_API_KEY.
   */
  verifyWebhookSignature(rawPayload: string | undefined, providedSignature: string | undefined): boolean {
    const secret = getBunnyStreamConfig().webhookSecret;
    if (!secret || !rawPayload || !providedSignature) return false;
    const expected = crypto.createHmac('sha256', secret).update(rawPayload, 'utf8').digest('hex');
    const a = Buffer.from(expected.toLowerCase(), 'utf8');
    const b = Buffer.from(providedSignature.trim().toLowerCase(), 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  },

  /**
   * Resolves authorized playback URLs.
   * - If a Bunny video GUID is supplied (via bunnyVideoId or streamRef): requires Bunny Stream
   *   server configuration and returns real signed Bunny CDN HLS/MP4 URLs (never falls back to demo).
   * - In production (NODE_ENV=production): demo playback fallbacks are disabled; missing Bunny
   *   video ID or credentials throw honest 503 SERVICE_UNCONFIGURED.
   * - In development: titles without a Bunny GUID continue working with open development streams.
   */
  resolvePlaybackStream(params: {
    streamRef: string;
    bunnyVideoId?: string;
    isLive: boolean;
    userIp?: string;
  }): BunnyPlaybackResolution {
    const resolvedBunnyId = this.extractBunnyVideoId(params.bunnyVideoId, params.streamRef);

    if (resolvedBunnyId) {
      const { cdnHostname } = getBunnyStreamConfig();
      if (!cdnHostname) {
        throw new AppHttpError(
          503,
          'SERVICE_UNCONFIGURED',
          'Bunny Stream CDN hostname is not configured on the server. Set BUNNY_STREAM_CDN_HOSTNAME in server environment variables.'
        );
      }
      return {
        provider: 'bunny_stream',
        bunnyVideoId: resolvedBunnyId,
        hlsUrl: this.signBunnyHlsUrl(resolvedBunnyId, 1800, { userIp: params.userIp }),
        mp4Url: this.signBunnyFileUrl(resolvedBunnyId, 'play_720p.mp4', 1800, { userIp: params.userIp }),
        embedUrl: this.signBunnyEmbedUrl(resolvedBunnyId, 1800),
        thumbnailUrl: this.signBunnyFileUrl(resolvedBunnyId, 'thumbnail.jpg', 1800, { userIp: params.userIp }),
        qualities: [
          { label: 'Auto', height: 0, bitrateKbps: 0 },
          { label: '4K UHD', height: 2160, bitrateKbps: 16000 },
          { label: '1080p Full HD', height: 1080, bitrateKbps: 5500 },
          { label: '720p HD', height: 720, bitrateKbps: 2800 },
          { label: '480p SD', height: 480, bitrateKbps: 1200 },
          { label: '360p Low', height: 360, bitrateKbps: 700 },
        ],
        audioTracks: [
          { code: 'orig', label: 'Original Audio' },
        ],
        subtitles: [],
      };
    }

    // Support direct validated HTTPS HLS/MP4 URLs (e.g. Live TV feeds or Bunny Storage media assets)
    if (params.streamRef && params.streamRef.trim().startsWith('https://')) {
      try {
        const parsed = new URL(params.streamRef.trim());
        if (parsed.protocol === 'https:' && /\.(m3u8|mp4)(\?|$)/i.test(parsed.pathname)) {
          const cleanUrl = parsed.toString();
          const isHls = /\.m3u8(\?|$)/i.test(parsed.pathname);
          return {
            provider: 'bunny_stream',
            hlsUrl: isHls ? cleanUrl : '',
            mp4Url: isHls ? '' : cleanUrl,
            qualities: [
              { label: 'Auto', height: 0, bitrateKbps: 0 },
              { label: '1080p Full HD', height: 1080, bitrateKbps: 5500 },
              { label: '720p HD', height: 720, bitrateKbps: 2800 },
            ],
            audioTracks: [{ code: 'orig', label: 'Original Audio' }],
            subtitles: [],
          };
        }
      } catch {
        // Invalid URL -> fall through to standard check
      }
    }

    if (!isDemoPlaybackAllowed()) {
      throw new AppHttpError(
        503,
        'SERVICE_UNCONFIGURED',
        'Production playback requires a Bunny Stream video ID and configured Bunny Stream credentials. Demo stream fallbacks are disabled in production unless MATINIXX_ALLOW_DEMO_PLAYBACK=true.'
      );
    }

    const baseKey = params.isLive
      ? 'live_hls'
      : params.streamRef in DEMO_OPEN_STREAMS
        ? params.streamRef
        : 'hls_primary';
    const fallbackManifest = DEMO_OPEN_STREAMS[baseKey];

    return {
      provider: 'demo_open_stream',
      ...fallbackManifest,
    };
  },

  /**
   * Generates a signed server playback token for Viewer session tracking.
   */
  signSessionToken(payload: Record<string, string | number | boolean>): string {
    const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = crypto
      .createHmac('sha256', serverConfig.playbackSigningSecret)
      .update(encoded)
      .digest('base64url');
    return `${encoded}.${sig}`;
  },
};
