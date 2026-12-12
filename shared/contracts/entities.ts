/**
 * MATINIXX Shared Domain Entities & Firestore Document Contracts (24 Collections)
 *
 * Canonical contract shared between:
 *   1. MATINIXX VIEWER (read-only on Studio catalogue; owner-scoped on user data)
 *   2. MATINIXX STUDIO (future management app writing to the exact same schemas)
 */

import type {
  AudioTrackReference,
  ImageAssetReference,
  SkipMarkers,
  SubtitleTrackReference,
  TrailerAssetReference,
  VideoAssetReference,
} from './media';
import type { ContentStatus, UserRole } from './workflow';

export type CertificationRating = 'U' | 'U/A 7+' | 'U/A 13+' | 'U/A 16+' | 'A';
export type SubscriptionTier = 'free' | 'basic' | 'standard' | 'premium';
export type SubscriptionStatus = 'active' | 'canceled' | 'expired' | 'past_due';
export type MovieType = 'movie' | 'short_film' | 'documentary' | 'music_video' | 'special';
export type SeriesType = 'web_series' | 'tv_show' | 'documentary';
export type NotificationKind =
  | 'new_release'
  | 'new_episode'
  | 'new_season'
  | 'recently_added'
  | 'announcement'
  | 'recommendation';

export interface CreditPersonRef {
  personId?: string;
  name: string;
  role: string;
  characterName?: string;
  photoUrl?: string;
}

/** 1. Collection: /users/{userId} */
export interface UserContract {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  /** Informational mirror only; authoritative Studio roles live in /studioRoles/{uid} */
  role: UserRole;
  preferredLanguage: string;
  subtitleLanguage?: string;
  autoplayNextEpisode: boolean;
  autoplayPreviews: boolean;
  emailNotifications: boolean;
  pushNotifications: boolean;
  playbackQualityPreference: 'auto' | '360p' | '480p' | '720p' | '1080p' | '1440p' | '4K';
  searchHistory?: string[];
  status: 'active' | 'suspended' | 'deleted';
  createdAt: string;
  updatedAt: string;
}

/** 2. Collection: /users/{userId}/profiles/{profileId} */
export interface ProfileContract {
  id: string;
  userId: string;
  name: string;
  avatarColor?: string;
  avatarInitials?: string;
  avatarUrl?: string;
  isKids: boolean;
  isMain: boolean;
  maxCertification: CertificationRating;
  preferredLanguage: string;
  pinHash?: string;
  autoplayNext: boolean;
  createdAt: string;
  updatedAt: string;
}

/** 3. Collection: /movies/{movieId} */
export interface MovieContract {
  id: string;
  title: string;
  slug: string;
  description: string;
  shortDescription: string;
  type: MovieType;
  posterUrl: string;
  thumbnailUrl: string;
  bannerUrl: string;
  posterAsset?: ImageAssetReference;
  bannerAsset?: ImageAssetReference;
  thumbnailAsset?: ImageAssetReference;
  trailerReference?: TrailerAssetReference;
  videoReference: VideoAssetReference;
  genres: string[];
  languages: string[];
  releaseYear: number;
  releaseDate: string;
  runtime: number;
  certification: CertificationRating;
  cast: CreditPersonRef[];
  crew: CreditPersonRef[];
  director: string;
  producer: string;
  productionHouse: string;
  tags: string[];
  rating: {
    imdb?: number;
    imdbVotes?: string;
    matinixx: number;
  };
  featured: boolean;
  trending: boolean;
  isOriginal?: boolean;
  isPremium: boolean;
  skipMarkers?: SkipMarkers;
  status: ContentStatus;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

/** 4. Collection: /series/{seriesId} */
export interface SeriesContract {
  id: string;
  title: string;
  slug: string;
  description: string;
  shortDescription: string;
  type: SeriesType;
  posterUrl: string;
  thumbnailUrl: string;
  bannerUrl: string;
  trailerReference?: TrailerAssetReference;
  genres: string[];
  languages: string[];
  releaseYear: number;
  releaseDate: string;
  totalSeasons: number;
  totalEpisodes: number;
  certification: CertificationRating;
  cast: CreditPersonRef[];
  crew: CreditPersonRef[];
  creator: string;
  producer: string;
  productionHouse: string;
  tags: string[];
  rating: {
    imdb?: number;
    imdbVotes?: string;
    matinixx: number;
  };
  featured: boolean;
  trending: boolean;
  isOriginal?: boolean;
  isPremium: boolean;
  status: ContentStatus;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

/** 5. Collection: /seasons/{seasonId} */
export interface SeasonContract {
  id: string;
  seriesId: string;
  seasonNumber: number;
  title: string;
  synopsis: string;
  posterUrl?: string;
  releaseYear: number;
  episodeCount: number;
  status: ContentStatus;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

/** 6. Collection: /episodes/{episodeId} */
export interface EpisodeContract {
  id: string;
  seriesId: string;
  seasonId: string;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  description: string;
  thumbnailUrl: string;
  runtime: number;
  releaseDate: string;
  skipMarkers: SkipMarkers;
  videoReference: VideoAssetReference;
  subtitles: SubtitleTrackReference[];
  audioTracks: AudioTrackReference[];
  isPremium: boolean;
  status: ContentStatus;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

/** 7. Collection: /categories/{categoryId} */
export interface CategoryContract {
  id: string;
  name: string;
  slug: string;
  description?: string;
  order: number;
  status: ContentStatus;
  createdAt: string;
  updatedAt: string;
}

/** 8. Collection: /genres/{genreId} */
export interface GenreContract {
  id: string;
  name: string;
  slug: string;
  order: number;
  status: ContentStatus;
  createdAt: string;
  updatedAt: string;
}

/** 9. Collection: /languages/{languageId} */
export interface LanguageContract {
  id: string;
  code: string;
  name: string;
  nativeName: string;
  isRegional?: boolean;
  order: number;
  status: ContentStatus;
  createdAt: string;
  updatedAt: string;
}

/** 10. Collection: /banners/{bannerId} */
export interface BannerContract {
  id: string;
  contentId: string;
  contentType: 'movie' | 'series' | 'live_channel';
  titleOverride?: string;
  badgeText?: string;
  bannerUrl: string;
  priority: number;
  activeFrom?: string;
  activeUntil?: string;
  status: ContentStatus;
  createdAt: string;
  updatedAt: string;
}

/** 11. Collection: /liveChannels/{channelId} */
export interface LiveChannelContract {
  id: string;
  name: string;
  slug: string;
  shortCode: string;
  category: string;
  language: string;
  logoUrl?: string;
  logoAccent: string;
  bannerUrl: string;
  certification: CertificationRating;
  isPremium: boolean;
  streamReference: VideoAssetReference;
  currentProgram: {
    title: string;
    description: string;
    timeRange: string;
    progressPercent: number;
  };
  nextProgram: {
    title: string;
    timeRange: string;
  };
  status: ContentStatus;
  createdAt: string;
  updatedAt: string;
}

/** 12. Collection: /users/{userId}/watchHistory/{entryId} */
export interface WatchHistoryContract {
  id: string;
  userId: string;
  profileId: string;
  contentId: string;
  episodeId?: string;
  title: string;
  contentType: string;
  watchedSeconds: number;
  completed: boolean;
  watchedAt: string;
}

/** 13. Collection: /users/{userId}/continueWatching/{entryId} */
export interface ContinueWatchingContract {
  id: string;
  userId: string;
  profileId: string;
  contentId: string;
  videoId: string;
  seasonId?: string;
  episodeId?: string;
  contentType: string;
  positionSeconds: number;
  durationSeconds: number;
  completionPercent: number;
  lastWatchedAt: string;
}

/** 14. Collection: /users/{userId}/watchlists/{itemId} */
export interface WatchlistContract {
  id: string;
  userId: string;
  profileId: string;
  contentId: string;
  contentType: 'movie' | 'web_series' | 'tv_show' | 'documentary' | 'short_film' | 'special';
  title: string;
  addedAt: string;
}

/** 15. Collection: /users/{userId}/ratings/{ratingId} */
export interface RatingContract {
  id: string;
  userId: string;
  profileId: string;
  contentId: string;
  sentiment: 'like' | 'dislike';
  updatedAt: string;
}

/** 16. Collection: /reviews/{reviewId} */
export interface ReviewContract {
  id: string;
  userId: string;
  authorName: string;
  contentId: string;
  score: number;
  body: string;
  status: 'published' | 'hidden';
  createdAt: string;
  updatedAt: string;
}

/** 17. Collection: /users/{userId}/notifications/{notificationId} */
export interface NotificationContract {
  id: string;
  userId: string;
  profileId?: string;
  type: NotificationKind;
  title: string;
  message: string;
  contentId?: string;
  isRead: boolean;
  createdAt: string;
}

/** 18. Collection: /users/{userId}/subscriptions/{subscriptionId} (Server-managed only) */
export interface SubscriptionContract {
  id: string;
  userId: string;
  tier: SubscriptionTier;
  status: SubscriptionStatus;
  maxResolution: '480p' | '720p' | '1080p' | '4K';
  simultaneousStreams: number;
  devicesAllowed: number;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  createdAt: string;
  updatedAt: string;
}

/** 19. Collection: /users/{userId}/playbackSessions/{sessionId} */
export interface PlaybackSessionContract {
  id: string;
  userId: string;
  profileId: string;
  contentId: string;
  episodeId?: string;
  deviceId?: string;
  quality: string;
  protocol: 'hls';
  status: 'active' | 'ended' | 'expired';
  startedAt: string;
  lastHeartbeatAt: string;
  expiresAt: string;
}

/** 20. Collection: /users/{userId}/devices/{deviceId} */
export interface DeviceContract {
  id: string;
  userId: string;
  deviceName: string;
  platform: 'web' | 'android' | 'ios' | 'smart_tv' | 'tablet';
  userAgentSummary?: string;
  lastActiveAt: string;
  revoked: boolean;
  createdAt: string;
}

/** 21. Collection: /appSettings/{settingId} */
export interface AppSettingsContract {
  id: string;
  guestBrowsingEnabled: boolean;
  maintenanceMode: boolean;
  defaultKidsMaxCertification: CertificationRating;
  supportedLanguages: string[];
  status: ContentStatus;
  updatedAt: string;
}

/** 22. Collection: /contentCollections/{collectionId} */
export interface ContentCollectionContract {
  id: string;
  title: string;
  slug: string;
  description?: string;
  contentIds: string[];
  order: number;
  status: ContentStatus;
  createdAt: string;
  updatedAt: string;
}

/** 23. Collection: /persons/{personId} */
export interface PersonContract {
  id: string;
  name: string;
  slug: string;
  biography?: string;
  photoUrl?: string;
  roles: string[];
  status: ContentStatus;
  createdAt: string;
  updatedAt: string;
}

/** 24. Collection: /users/{userId}/paymentTransactions/{transactionId} (Server-managed only) */
export interface PaymentTransactionContract {
  id: string;
  userId: string;
  subscriptionId: string;
  provider: 'stripe' | 'razorpay' | 'google_play' | 'apple_iap' | 'unconfigured';
  providerTransactionId: string;
  amountMinor: number;
  currency: string;
  status: 'pending' | 'succeeded' | 'failed' | 'refunded';
  createdAt: string;
}

/** Studio RBAC Lookup Document: /studioRoles/{uid} (Server-managed only) */
export interface StudioRoleRecord {
  uid: string;
  role: Exclude<UserRole, 'viewer'>;
  email: string;
  assignedBy: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

/** 25. Collection: /videoAssets/{videoId} (Shared Bunny Stream metadata — Studio staff only) */
export interface VideoAssetContract {
  id: string;
  bunnyVideoId: string;
  libraryId: string;
  title: string;
  uploadStatus: 'initialized' | 'uploading' | 'uploaded' | 'failed';
  processingStatus: 'pending' | 'uploading' | 'processing' | 'ready' | 'failed';
  encodeProgress: number;
  durationSeconds: number;
  availableResolutions: string[];
  hlsPath: string;
  thumbnailUrl?: string;
  linkedContentId?: string;
  linkedContentType?: 'movie' | 'episode' | 'trailer';
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}
