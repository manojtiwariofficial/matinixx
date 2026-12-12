import type { PlaybackAuthorization } from '../types/ott';

export type PlaybackErrorCode =
  | 'PARENTAL_RESTRICTED'
  | 'SERVICE_UNCONFIGURED'
  | 'API_UNAVAILABLE'
  | 'UNAUTHORIZED'
  | 'UNKNOWN';

export class PlaybackAuthorizationError extends Error {
  readonly code: PlaybackErrorCode;
  readonly statusCode: number;

  constructor(code: PlaybackErrorCode, message: string, statusCode = 403) {
    super(message);
    this.name = 'PlaybackAuthorizationError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

const CERTIFICATION_RANK: Readonly<Record<string, number>> = {
  U: 0,
  'U/A 7+': 1,
  'U/A 13+': 2,
  'U/A 16+': 3,
  A: 4,
};

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const DEFAULT_PUBLIC_BUNNY_CDN = 'vz-180f460a-49d.b-cdn.net';

const DEMO_FALLBACK_STREAMS: Readonly<
  Record<
    string,
    {
      hlsUrl: string;
      mp4Url: string;
      qualities: PlaybackAuthorization['qualities'];
      audioTracks: PlaybackAuthorization['audioTracks'];
      subtitles: PlaybackAuthorization['subtitles'];
    }
  >
> = {
  hls_primary: {
    hlsUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    mp4Url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
    qualities: [
      { label: 'Auto', height: 0, bitrateKbps: 0 },
      { label: '1080p Full HD', height: 1080, bitrateKbps: 5500 },
      { label: '720p HD', height: 720, bitrateKbps: 2800 },
      { label: '480p SD', height: 480, bitrateKbps: 1200 },
    ],
    audioTracks: [
      { code: 'hi', label: 'Hindi' },
      { code: 'en', label: 'English' },
    ],
    subtitles: [
      { code: 'en', label: 'English' },
      { code: 'hi', label: 'Hindi' },
    ],
  },
  mp4_action: {
    hlsUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    mp4Url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4',
    qualities: [
      { label: 'Auto', height: 0, bitrateKbps: 0 },
      { label: '1080p Full HD', height: 1080, bitrateKbps: 5200 },
      { label: '720p HD', height: 720, bitrateKbps: 2600 },
    ],
    audioTracks: [{ code: 'en', label: 'English' }],
    subtitles: [{ code: 'en', label: 'English' }],
  },
  mp4_family: {
    hlsUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    mp4Url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
    qualities: [
      { label: 'Auto', height: 0, bitrateKbps: 0 },
      { label: '1080p Full HD', height: 1080, bitrateKbps: 4800 },
      { label: '720p HD', height: 720, bitrateKbps: 2400 },
    ],
    audioTracks: [{ code: 'en', label: 'English' }],
    subtitles: [{ code: 'en', label: 'English' }],
  },
  live_hls: {
    hlsUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    mp4Url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
    qualities: [
      { label: 'Auto', height: 0, bitrateKbps: 0 },
      { label: '1080p Full HD', height: 1080, bitrateKbps: 5000 },
      { label: '720p HD', height: 720, bitrateKbps: 2500 },
    ],
    audioTracks: [{ code: 'hi', label: 'Hindi Live' }],
    subtitles: [{ code: 'en', label: 'English (CC)' }],
  },
};

export function checkParentalCertificationAllowed(params: {
  certification: string;
  profileMaxCertification: string;
  isKidsProfile: boolean;
}): boolean {
  const contentRank = CERTIFICATION_RANK[params.certification || 'U/A 13+'] ?? 2;
  const effectiveMaxRank = params.isKidsProfile
    ? Math.min(CERTIFICATION_RANK[params.profileMaxCertification || 'U/A 7+'] ?? 1, CERTIFICATION_RANK['U/A 7+'])
    : (CERTIFICATION_RANK[params.profileMaxCertification || 'A'] ?? 4);
  return contentRank <= effectiveMaxRank;
}

/**
 * Extracts a Bunny Stream GUID from explicit bunnyVideoId, `bunny:<guid>`,
 * raw UUID, Bunny Pull Zone URL, or Bunny mediadelivery embed URL.
 */
export function extractPublicBunnyVideoId(bunnyVideoId?: string, streamRef?: string): string | null {
  if (bunnyVideoId && bunnyVideoId.trim()) {
    return bunnyVideoId.trim();
  }
  const ref = (streamRef || '').trim();
  if (!ref) return null;
  if (ref.startsWith('bunny:')) {
    return ref.slice(6).trim() || null;
  }
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ref)) {
    return ref;
  }
  if (/^https:\/\/[^/]*b-cdn\.net\//i.test(ref) || /^https:\/\/iframe\.mediadelivery\.net\//i.test(ref)) {
    const match = ref.match(UUID_RE);
    return match ? match[0] : null;
  }
  return null;
}

export function isDirectPlayableHttpsUrl(streamRef: string | undefined): boolean {
  if (!streamRef) return false;
  const trimmed = streamRef.trim();
  if (!trimmed.startsWith('https://')) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && /\.(m3u8|mp4)(\?|$)/i.test(parsed.pathname);
  } catch {
    return false;
  }
}

/**
 * Safe client-side playback resolution used ONLY when the backend `/api/v1/playback/session`
 * endpoint is unreachable (e.g. static-only hosting where serverless functions are not deployed).
 * Strictly enforces Kids Mode & parental certification limits and NEVER bypasses server 403/401/503 responses.
 */
export function resolveClientFallbackPlayback(
  params: {
    contentId: string;
    streamRef: string;
    bunnyVideoId?: string;
    certification: string;
    profileMaxCertification: string;
    isKidsProfile: boolean;
    isLive?: boolean;
  },
  publicBunnyCdnHost?: string
): PlaybackAuthorization {
  if (
    !checkParentalCertificationAllowed({
      certification: params.certification,
      profileMaxCertification: params.profileMaxCertification,
      isKidsProfile: params.isKidsProfile,
    })
  ) {
    throw new PlaybackAuthorizationError(
      'PARENTAL_RESTRICTED',
      'This title exceeds the parental control certification limit for the active profile.',
      403
    );
  }

  const expiresAt = new Date(Date.now() + 1000 * 60 * 30).toISOString();
  const cdnHost = (publicBunnyCdnHost || DEFAULT_PUBLIC_BUNNY_CDN)
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/g, '');

  const bunnyId = extractPublicBunnyVideoId(params.bunnyVideoId, params.streamRef);
  if (bunnyId) {
    return {
      authorized: true,
      contentId: params.contentId,
      bunnyVideoId: bunnyId,
      playbackToken: '',
      expiresAt,
      protocol: 'hls',
      provider: 'bunny_stream',
      hlsUrl: `https://${cdnHost}/${bunnyId}/playlist.m3u8`,
      mp4Url: `https://${cdnHost}/${bunnyId}/play_720p.mp4`,
      embedUrl: `https://iframe.mediadelivery.net/embed/838065/${bunnyId}?autoplay=true&preload=true&responsive=true`,
      thumbnailUrl: `https://${cdnHost}/${bunnyId}/thumbnail.jpg`,
      qualities: [
        { label: 'Auto', height: 0, bitrateKbps: 0 },
        { label: '1080p Full HD', height: 1080, bitrateKbps: 5500 },
        { label: '720p HD', height: 720, bitrateKbps: 2800 },
        { label: '480p SD', height: 480, bitrateKbps: 1200 },
      ],
      audioTracks: [{ code: 'orig', label: 'Original Audio' }],
      subtitles: [],
      entitlementSource: 'client-public-cdn-fallback',
    };
  }

  if (isDirectPlayableHttpsUrl(params.streamRef)) {
    const cleanUrl = params.streamRef.trim();
    const isHls = /\.m3u8(\?|$)/i.test(cleanUrl);
    return {
      authorized: true,
      contentId: params.contentId,
      playbackToken: '',
      expiresAt,
      protocol: isHls ? 'hls' : 'mp4',
      provider: 'demo_open_stream',
      hlsUrl: isHls ? cleanUrl : '',
      mp4Url: isHls ? '' : cleanUrl,
      qualities: [{ label: 'Auto', height: 0, bitrateKbps: 0 }],
      audioTracks: [{ code: 'orig', label: 'Original Audio' }],
      subtitles: [],
      entitlementSource: 'client-direct-stream-fallback',
    };
  }

  const key = params.isLive
    ? 'live_hls'
    : params.streamRef in DEMO_FALLBACK_STREAMS
      ? params.streamRef
      : 'hls_primary';
  const manifest = DEMO_FALLBACK_STREAMS[key];

  return {
    authorized: true,
    contentId: params.contentId,
    playbackToken: '',
    expiresAt,
    protocol: 'hls',
    provider: 'demo_open_stream',
    ...manifest,
    entitlementSource: 'client-static-demo-fallback',
  };
}
