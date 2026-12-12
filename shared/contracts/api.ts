/**
 * MATINIXX Shared REST API v1 Request/Response Contracts
 * Used by MATINIXX VIEWER and compatible with future MATINIXX STUDIO.
 */

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta?: {
    pagination?: PaginationMeta;
    dataSource: 'firestore_studio' | 'development_demo';
    timestamp: string;
  };
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code:
      | 'VALIDATION_ERROR'
      | 'UNAUTHORIZED'
      | 'FORBIDDEN'
      | 'PARENTAL_RESTRICTED'
      | 'SUBSCRIPTION_REQUIRED'
      | 'NOT_FOUND'
      | 'RATE_LIMITED'
      | 'SERVICE_UNCONFIGURED'
      | 'INTERNAL_ERROR';
    message: string;
    details?: Record<string, unknown>;
  };
  timestamp: string;
}

export interface WatchlistCreateRequest {
  profileId: string;
  contentId: string;
  contentType: 'movie' | 'web_series' | 'tv_show' | 'documentary' | 'short_film' | 'special';
  title: string;
}

export interface WatchProgressUpsertRequest {
  profileId: string;
  contentId: string;
  videoId: string;
  contentType: string;
  seasonId?: string;
  episodeId?: string;
  positionSeconds: number;
  durationSeconds: number;
}

export interface PlaybackSessionRequest {
  contentId: string;
  episodeId?: string;
  streamRef?: string;
  bunnyVideoId?: string;
  certification?: string;
  profileId?: string;
  profileMaxCertification?: string;
  isKidsProfile?: boolean;
  isLive?: boolean;
  deviceId?: string;
}

export interface PlaybackSessionResponse {
  sessionId: string;
  authorized: true;
  contentId: string;
  bunnyVideoId?: string;
  playbackToken: string;
  expiresAt: string;
  protocol: 'hls';
  provider: 'bunny_stream' | 'demo_open_stream';
  hlsUrl: string;
  mp4Url: string;
  embedUrl?: string;
  thumbnailUrl?: string;
  qualities: Array<{ label: string; height: number; bitrateKbps: number }>;
  audioTracks: Array<{ code: string; label: string }>;
  subtitles: Array<{ code: string; label: string }>;
  entitlementSource: string;
}

export interface IntegrationStatusSummary {
  firebaseClientConfigured: boolean;
  firebaseProjectId: string | null;
  firebaseAdminTokenVerificationReady: boolean;
  firestoreAdminMode?: 'service_account_json' | 'service_account_file' | 'gcp_adc' | 'disabled_client_rules_only';
  bunnyStreamConfigured: boolean;
  bunnyTokenAuthConfigured?: boolean;
  bunnyWebhookConfigured?: boolean;
  bunnyStorageConfigured: boolean;
  bunnyStorageTokenAuthConfigured?: boolean;
  billingGatewayConfigured: boolean;
  activeCatalogueMode: 'firestore_studio' | 'development_demo';
}
