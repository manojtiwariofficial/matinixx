import type { ContentItem, ContinueWatchingEntry, HeroBannerItem } from '../types/ott';

export const HERO_POSTER_HOLD_MS = 2000;
export const HERO_FALLBACK_PREVIEW_MAX_SECONDS = 90;

/**
 * Ensures a Bunny Stream embed URL is configured for clean Hero trailer autoplay
 * (autoplay=true, muted per mute state, loop=false so `ended` fires and advances to next Hero video).
 */
export function buildHeroEmbedAutoplayUrl(embedUrl: string, muted: boolean): string {
  try {
    const parsed = new URL(embedUrl);
    parsed.searchParams.set('autoplay', 'true');
    parsed.searchParams.set('muted', muted ? 'true' : 'false');
    parsed.searchParams.set('loop', 'false');
    parsed.searchParams.set('preload', 'true');
    parsed.searchParams.set('responsive', 'true');
    return parsed.toString();
  } catch {
    return embedUrl;
  }
}

export interface HeroSlideItem {
  banner: HeroBannerItem;
  content: ContentItem;
}

export interface HeroPreviewPlan {
  mode: 'trailer' | 'clip_90s';
  streamRef: string;
  bunnyVideoId?: string;
  maxDurationSeconds: number | null;
  label: string;
}

export interface HeroPrimaryPlaybackAction {
  mode: 'resume' | 'play';
  resumeSeconds: number;
  completionPercent: number;
  watchRoute: string;
}

/**
 * Resolves the Hero banner's primary Play / Resume CTA route and mode.
 * If the title has saved watch progress (>= 1s), returns mode='resume' with `?resume=<sec>`
 * so playback opens directly at the last watched timestamp.
 */
export function resolveHeroPrimaryPlaybackAction(
  item: ContentItem,
  continueEntry?: ContinueWatchingEntry | null
): HeroPrimaryPlaybackAction {
  const savedSeconds =
    continueEntry && Number.isFinite(continueEntry.positionSeconds) && continueEntry.positionSeconds >= 1
      ? Math.floor(continueEntry.positionSeconds)
      : 0;

  const baseRoute = continueEntry?.episodeId
    ? `/watch/episode/${continueEntry.episodeId}`
    : `/watch/${item.contentType === 'web_series' || item.contentType === 'tv_show' ? 'series' : 'movie'}/${item.id}`;

  if (savedSeconds >= 1) {
    return {
      mode: 'resume',
      resumeSeconds: savedSeconds,
      completionPercent: Math.max(0, Math.min(100, Math.round(continueEntry?.completionPercent ?? 0))),
      watchRoute: `${baseRoute}?resume=${savedSeconds}`,
    };
  }

  return {
    mode: 'play',
    resumeSeconds: 0,
    completionPercent: 0,
    watchRoute: baseRoute,
  };
}

/**
 * Builds the Home Hero staging route used when a user clicks Play/Resume on a card
 * located on a non-Home page (Browse, Search, My List, Kids).
 */
export function buildHeroStagingRoute(contentId: string): string {
  return `/?hero=${encodeURIComponent(contentId)}`;
}

/**
 * Resolves the exact starting timestamp for VideoPlayerPage from Continue Watching state
 * and/or the `?resume=<seconds>` query parameter.
 */
export function resolveInitialResumePosition(
  savedSeconds: number | undefined | null,
  queryResumeParam: string | null | undefined
): number {
  const fromSaved =
    typeof savedSeconds === 'number' && Number.isFinite(savedSeconds) && savedSeconds >= 1
      ? Math.floor(savedSeconds)
      : 0;
  if (fromSaved >= 1) return fromSaved;

  if (typeof queryResumeParam === 'string' && queryResumeParam.trim().length > 0) {
    const parsed = Number(queryResumeParam);
    if (Number.isFinite(parsed) && parsed >= 1) {
      return Math.floor(parsed);
    }
  }
  return 0;
}

/**
 * Clamps a requested resume seek timestamp safely inside the media duration so playback
 * resumes right where the viewer left off without seeking past EOF.
 */
export function clampResumeSeekTarget(requestedSeconds: number, durationSeconds: number): number {
  if (!Number.isFinite(requestedSeconds) || requestedSeconds < 1) return 0;
  const cleanRequested = Math.floor(requestedSeconds);
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return cleanRequested;
  if (durationSeconds <= 5) return 0;
  const safeCeiling = Math.max(1, Math.floor(durationSeconds - 3));
  return Math.min(cleanRequested, safeCeiling);
}

/**
 * Resolves what should auto-play inside the Hero preview player:
 * 1. If the content has a dedicated trailer (Bunny trailer ID, trailer promo entry,
 *    or distinct trailerStreamRef), play the full trailer.
 * 2. Otherwise, play the content's main video capped at 90 seconds.
 */
export function resolveHeroPreviewSource(item: ContentItem): HeroPreviewPlan {
  const trailerBunnyId = item.trailerBunnyVideoId?.trim();
  const trailerPromo = item.promos?.find((p) => p.type === 'trailer' && Boolean(p.streamRef?.trim()));
  const trimmedTrailerRef = item.trailerStreamRef?.trim() || '';
  const trimmedMainRef = item.streamRef?.trim() || 'hls_primary';

  if (trailerBunnyId) {
    return {
      mode: 'trailer',
      streamRef: trailerPromo?.streamRef?.trim() || trimmedTrailerRef || trimmedMainRef,
      bunnyVideoId: trailerBunnyId,
      maxDurationSeconds: null,
      label: trailerPromo?.title || 'Official Trailer',
    };
  }

  if (trailerPromo) {
    return {
      mode: 'trailer',
      streamRef: trailerPromo.streamRef.trim(),
      bunnyVideoId: undefined,
      maxDurationSeconds: null,
      label: trailerPromo.title || 'Official Trailer',
    };
  }

  if (trimmedTrailerRef && trimmedTrailerRef !== trimmedMainRef) {
    return {
      mode: 'trailer',
      streamRef: trimmedTrailerRef,
      bunnyVideoId: undefined,
      maxDurationSeconds: null,
      label: 'Official Trailer',
    };
  }

  return {
    mode: 'clip_90s',
    streamRef: trimmedMainRef,
    bunnyVideoId: item.bunnyVideoId?.trim() || undefined,
    maxDurationSeconds: HERO_FALLBACK_PREVIEW_MAX_SECONDS,
    label: '90s Preview',
  };
}

/**
 * Determines whether the Hero auto-player should seamlessly advance to the next card.
 */
export function shouldAdvanceHeroPreview(params: {
  currentTimeSeconds: number;
  maxDurationSeconds: number | null;
  ended: boolean;
}): boolean {
  if (params.ended) return true;
  if (
    params.maxDurationSeconds !== null &&
    Number.isFinite(params.currentTimeSeconds) &&
    params.currentTimeSeconds >= params.maxDurationSeconds
  ) {
    return true;
  }
  return false;
}

/**
 * Returns the next sequential index for continuous one-after-another Hero rotation.
 */
export function getNextHeroIndex(currentIndex: number, totalSlides: number): number {
  if (totalSlides <= 1) return 0;
  const normalized = ((currentIndex % totalSlides) + totalSlides) % totalSlides;
  return (normalized + 1) % totalSlides;
}

/**
 * Merges a dashboard-selected card (via mouse or Smart TV remote) into the Hero slides list
 * without duplicating existing slides, and returns the resolved active slide index.
 */
export function mergeDashboardSelectionIntoHeroSlides(
  baseSlides: HeroSlideItem[],
  selectedContent: ContentItem | null,
  maxSlides = 6
): { slides: HeroSlideItem[]; activeIndex: number } {
  if (!selectedContent) {
    return { slides: baseSlides.slice(0, maxSlides), activeIndex: 0 };
  }

  const existingIdx = baseSlides.findIndex((s) => s.content.id === selectedContent.id);
  if (existingIdx !== -1) {
    const capped = baseSlides.slice(0, Math.max(maxSlides, existingIdx + 1));
    return { slides: capped, activeIndex: existingIdx };
  }

  const dynamicSlide: HeroSlideItem = {
    banner: {
      id: `dashboard_preview_${selectedContent.id}`,
      contentId: selectedContent.id,
      contentType: selectedContent.contentType,
      badgeText: selectedContent.isOriginal
        ? 'MATINIXX Original · Selected'
        : `${selectedContent.genres[0] || 'Featured'} · Selected`,
      order: 0,
      status: 'published',
    },
    content: selectedContent,
  };

  return {
    slides: [dynamicSlide, ...baseSlides].slice(0, Math.max(1, maxSlides)),
    activeIndex: 0,
  };
}
