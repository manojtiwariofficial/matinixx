export type ContentStatus = 'draft' | 'published' | 'archived';

export type ContentType =
  | 'movie'
  | 'web_series'
  | 'tv_show'
  | 'episode'
  | 'short_film'
  | 'documentary'
  | 'trailer'
  | 'promo'
  | 'music_video'
  | 'live_tv'
  | 'special';

export type Certification = 'U' | 'U/A 7+' | 'U/A 13+' | 'U/A 16+' | 'A';

export type VideoQuality = '360p' | '480p' | '720p HD' | '1080p Full HD' | '1440p' | '4K UHD';

export type SubscriptionTier = 'free' | 'basic' | 'standard' | 'premium';

export interface CastMember {
  id: string;
  name: string;
  character: string;
  avatarColor: string;
  initials: string;
  photoUrl?: string;
}

export interface CrewInfo {
  director: string;
  producer: string;
  writer: string;
  cinematographer: string;
}

export interface PromoVideo {
  id: string;
  title: string;
  type: 'trailer' | 'teaser' | 'featurette' | 'music_video';
  durationLabel: string;
  streamRef: string;
  thumbnailAccent: string;
}

export interface VideoVersion {
  id: string;
  label: string;
  language: string;
  quality: VideoQuality;
  streamRef: string;
}

export interface ContentItem {
  id: string;
  title: string;
  slug: string;
  tagline?: string;
  description: string;
  contentType: Exclude<ContentType, 'episode' | 'live_tv'>;
  status: ContentStatus;
  posterUrl: string;
  thumbnailUrl: string;
  bannerUrl: string;
  artPalette: [string, string, string];
  artMotif: 'city' | 'cosmos' | 'monsoon' | 'bridge' | 'forest' | 'coast' | 'court' | 'desert' | 'neon' | 'mountain' | 'stage' | 'archive';
  streamRef: string;
  trailerStreamRef: string;
  bunnyVideoId?: string;
  trailerBunnyVideoId?: string;
  processingStatus?: string;
  genres: string[];
  categories: string[];
  language: string;
  audioLanguages: string[];
  subtitleLanguages: string[];
  releaseYear: number;
  releaseDateLabel: string;
  runtimeMinutes: number;
  certification: Certification;
  imdbRating?: number;
  imdbVotes?: string;
  matinixxRating: number;
  videoQuality: VideoQuality;
  cast: CastMember[];
  crew: CrewInfo;
  isOriginal: boolean;
  isFeatured: boolean;
  isTrending: boolean;
  isPopular: boolean;
  isNewRelease: boolean;
  isRegional: boolean;
  isKidsSafe: boolean;
  totalSeasons?: number;
  versions?: VideoVersion[];
  promos?: PromoVideo[];
  skipMarkers?: {
    introStart: number;
    introEnd: number;
    recapStart?: number;
    recapEnd?: number;
    creditsStart: number;
  };
  publishDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface SeasonItem {
  id: string;
  seriesId: string;
  seasonNumber: number;
  title: string;
  synopsis: string;
  releaseYear: number;
  status: ContentStatus;
  episodeCount: number;
}

export interface EpisodeItem {
  id: string;
  seriesId: string;
  seasonId: string;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  synopsis: string;
  runtimeMinutes: number;
  thumbnailUrl: string;
  artPalette: [string, string, string];
  streamRef: string;
  bunnyVideoId?: string;
  processingStatus?: string;
  videoQuality: VideoQuality;
  status: ContentStatus;
  skipMarkers: {
    recapStart?: number;
    recapEnd?: number;
    introStart: number;
    introEnd: number;
    creditsStart: number;
  };
}

export interface HeroBannerItem {
  id: string;
  contentId: string;
  contentType: ContentItem['contentType'];
  order: number;
  badgeText?: string;
  status: ContentStatus;
}

export interface LiveChannelItem {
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
  viewerCountLabel: string;
  currentProgram: {
    title: string;
    timeRange: string;
    description: string;
    progressPercent: number;
  };
  nextProgram: {
    title: string;
    timeRange: string;
  };
  certification: Certification;
  status: ContentStatus;
}

export interface ViewerProfile {
  id: string;
  userId: string;
  name: string;
  avatarColor: string;
  avatarInitials: string;
  avatarUrl?: string;
  isKids: boolean;
  isMain: boolean;
  maxCertification: Certification;
  preferredLanguage: string;
  pinHash?: string;
  autoplayNext: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserPreferences {
  displayName: string;
  email: string;
  preferredLanguage: string;
  subtitleLanguage: string;
  autoplayNextEpisode: boolean;
  autoplayPreviews: boolean;
  emailNotifications: boolean;
  pushNotifications: boolean;
  playbackQualityPreference: 'auto' | '360p' | '480p' | '720p' | '1080p' | '1440p' | '4K';
  searchHistory: string[];
}

export interface WatchlistEntry {
  id: string;
  userId: string;
  profileId: string;
  contentId: string;
  contentType: ContentItem['contentType'];
  title: string;
  addedAt: string;
}

export interface ContinueWatchingEntry {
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

export interface WatchHistoryEntry {
  id: string;
  userId: string;
  profileId: string;
  contentId: string;
  title: string;
  contentType: string;
  watchedSeconds: number;
  completed: boolean;
  watchedAt: string;
}

export interface RatingEntry {
  id: string;
  userId: string;
  profileId: string;
  contentId: string;
  sentiment: 'like' | 'dislike';
  updatedAt: string;
}

export interface NotificationEntry {
  id: string;
  userId: string;
  type: 'new_release' | 'new_episode' | 'new_season' | 'recently_added' | 'announcement' | 'recommendation';
  title: string;
  message: string;
  contentId?: string;
  contentSlug?: string;
  contentType?: string;
  isRead: boolean;
  createdAt: string;
}

export interface SubscriptionPlanInfo {
  tier: SubscriptionTier;
  name: string;
  priceMonthly: string;
  maxResolution: string;
  simultaneousStreams: number;
  devicesAllowed: number;
  features: string[];
}

export interface SubscriptionStatusResponse {
  authenticated: boolean;
  billingConfigured: boolean;
  activePlan: {
    tier: SubscriptionTier;
    name: string;
    status: string;
    maxResolution: string;
    simultaneousStreams: number;
    devicesAllowed: number;
    premiumAccess: boolean;
  };
  availablePlans: SubscriptionPlanInfo[];
  notice: string;
}

export interface PlaybackAuthorization {
  authorized: boolean;
  contentId: string;
  bunnyVideoId?: string;
  provider?: 'bunny_stream' | 'demo_open_stream';
  playbackToken: string;
  expiresAt: string;
  protocol: 'hls' | 'mp4';
  hlsUrl: string;
  mp4Url: string;
  embedUrl?: string;
  thumbnailUrl?: string;
  qualities: Array<{ label: string; height: number; bitrateKbps: number }>;
  audioTracks: Array<{ code: string; label: string }>;
  subtitles: Array<{ code: string; label: string }>;
  entitlementSource: string;
}
