import type {
  Certification,
  ContentItem,
  ContinueWatchingEntry,
  RatingEntry,
  ViewerProfile,
  WatchHistoryEntry,
} from '../types/ott';

export const CERTIFICATION_ORDER: Record<Certification, number> = {
  'U': 0,
  'U/A 7+': 1,
  'U/A 13+': 2,
  'U/A 16+': 3,
  'A': 4,
};

export const ALL_GENRES = [
  'Action',
  'Adventure',
  'Crime',
  'Thriller',
  'Mystery',
  'Horror',
  'Comedy',
  'Romance',
  'Drama',
  'Documentary',
  'Biography',
  'Family',
  'Animation',
  'Fantasy',
  'Science Fiction',
  'War',
  'Historical',
  'Musical',
  'Short Films',
  'Independent Films',
] as const;

export const ALL_LANGUAGES = [
  'Hindi',
  'English',
  'Marathi',
  'Bhojpuri',
  'Gujarati',
  'Bengali',
  'Punjabi',
  'Haryanvi',
  'Telugu',
  'Tamil',
  'Malayalam',
  'Kannada',
  'Urdu',
  'Nepali',
] as const;

export function isContentAllowedForProfile(
  item: Pick<ContentItem, 'certification' | 'isKidsSafe' | 'status'>,
  profile: Pick<ViewerProfile, 'isKids' | 'maxCertification'> | null,
  forceKidsMode = false
): boolean {
  if (item.status !== 'published') return false;
  const kidsActive = forceKidsMode || Boolean(profile?.isKids);
  if (kidsActive) {
    return item.isKidsSafe && CERTIFICATION_ORDER[item.certification] <= CERTIFICATION_ORDER['U/A 7+'];
  }
  if (!profile) return true;
  return CERTIFICATION_ORDER[item.certification] <= CERTIFICATION_ORDER[profile.maxCertification];
}

export function filterCatalogForProfile(
  items: ContentItem[],
  profile: Pick<ViewerProfile, 'isKids' | 'maxCertification'> | null,
  forceKidsMode = false
): ContentItem[] {
  return items.filter((item) => isContentAllowedForProfile(item, profile, forceKidsMode));
}

export function computeCompletionPercent(positionSeconds: number, durationSeconds: number): number {
  if (!Number.isFinite(positionSeconds) || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return 0;
  }
  const clamped = Math.max(0, Math.min(positionSeconds, durationSeconds));
  return Math.round((clamped / durationSeconds) * 100);
}

/**
 * Prevents tiny accidental clicks (< 10 seconds or < 2% watched) from cluttering Continue Watching,
 * and marks >= 92% as completed rather than leaving finished titles stuck in Continue Watching.
 */
export function evaluatePlaybackProgress(positionSeconds: number, durationSeconds: number): {
  completionPercent: number;
  shouldKeepInContinueWatching: boolean;
  isCompleted: boolean;
} {
  const completionPercent = computeCompletionPercent(positionSeconds, durationSeconds);
  const isCompleted = durationSeconds >= 30 && completionPercent >= 92;
  const hasMeaningfulProgress = positionSeconds >= 10 || completionPercent >= 3;
  const shouldKeepInContinueWatching = hasMeaningfulProgress && !isCompleted;
  return { completionPercent, shouldKeepInContinueWatching, isCompleted };
}

export function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatRuntime(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '0m';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export interface CatalogFilterOptions {
  genre?: string;
  language?: string;
  year?: string;
  minRating?: number;
  mediaKind?: 'all' | 'movie' | 'series';
  sortBy?: 'popular' | 'recent' | 'rating' | 'year';
}

export function filterAndSortCatalog(items: ContentItem[], filters: CatalogFilterOptions): ContentItem[] {
  const filtered = items.filter((item) => {
    if (item.status !== 'published') return false;
    if (filters.genre && filters.genre !== 'All' && !item.genres.includes(filters.genre)) {
      return false;
    }
    if (
      filters.language &&
      filters.language !== 'All' &&
      item.language !== filters.language &&
      !item.audioLanguages.includes(filters.language)
    ) {
      return false;
    }
    if (filters.year && filters.year !== 'All' && String(item.releaseYear) !== filters.year) {
      return false;
    }
    if (filters.minRating && filters.minRating > 0) {
      const rating = item.imdbRating ?? item.matinixxRating;
      if (rating < filters.minRating) return false;
    }
    if (filters.mediaKind === 'movie') {
      if (item.contentType === 'web_series' || item.contentType === 'tv_show') return false;
    } else if (filters.mediaKind === 'series') {
      if (item.contentType !== 'web_series' && item.contentType !== 'tv_show') return false;
    }
    return true;
  });

  const sorted = [...filtered];
  switch (filters.sortBy) {
    case 'recent':
      sorted.sort((a, b) => b.publishDate.localeCompare(a.publishDate));
      break;
    case 'rating':
      sorted.sort((a, b) => (b.imdbRating ?? b.matinixxRating) - (a.imdbRating ?? a.matinixxRating));
      break;
    case 'year':
      sorted.sort((a, b) => b.releaseYear - a.releaseYear);
      break;
    case 'popular':
    default:
      sorted.sort((a, b) => {
        const scoreA = (a.isPopular ? 3 : 0) + (a.isTrending ? 2 : 0) + a.matinixxRating;
        const scoreB = (b.isPopular ? 3 : 0) + (b.isTrending ? 2 : 0) + b.matinixxRating;
        return scoreB - scoreA;
      });
      break;
  }
  return sorted;
}

export function searchCatalog(items: ContentItem[], rawQuery: string): ContentItem[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const terms = q.split(/\s+/).filter(Boolean);
  return items
    .filter((item) => item.status === 'published')
    .map((item) => {
      const haystack = [
        item.title,
        item.description,
        item.language,
        String(item.releaseYear),
        item.crew.director,
        item.crew.producer,
        item.crew.writer,
        ...item.genres,
        ...item.categories,
        ...item.audioLanguages,
        ...item.cast.map((c) => `${c.name} ${c.character}`),
      ]
        .join(' ')
        .toLowerCase();

      let score = 0;
      for (const term of terms) {
        if (!haystack.includes(term)) return { item, score: 0 };
        if (item.title.toLowerCase().includes(term)) score += 10;
        if (item.genres.some((g) => g.toLowerCase().includes(term))) score += 5;
        if (item.language.toLowerCase().includes(term)) score += 4;
        if (item.cast.some((c) => c.name.toLowerCase().includes(term))) score += 6;
        if (item.crew.director.toLowerCase().includes(term)) score += 5;
        score += 1;
      }
      return { item, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.item);
}

export function getSimilarContent(target: ContentItem, catalog: ContentItem[], maxCount = 8): ContentItem[] {
  return catalog
    .filter((item) => item.id !== target.id && item.status === 'published')
    .map((item) => {
      let score = 0;
      for (const g of item.genres) {
        if (target.genres.includes(g)) score += 4;
      }
      if (item.language === target.language) score += 2;
      if (item.contentType === target.contentType) score += 1;
      if (item.crew.director === target.crew.director) score += 3;
      return { item, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || b.item.matinixxRating - a.item.matinixxRating)
    .slice(0, maxCount)
    .map((entry) => entry.item);
}

export function getPersonalizedRecommendations(
  catalog: ContentItem[],
  history: WatchHistoryEntry[],
  continueWatching: ContinueWatchingEntry[],
  ratings: RatingEntry[],
  preferredLanguage: string | string[],
  searchHistory: string[],
  maxCount = 12
): ContentItem[] {
  const genreWeights = new Map<string, number>();
  const dislikedIds = new Set<string>();
  const likedIds = new Set<string>();
  const watchedIds = new Set<string>();

  for (const r of ratings) {
    if (r.sentiment === 'dislike') dislikedIds.add(r.contentId);
    if (r.sentiment === 'like') likedIds.add(r.contentId);
  }
  for (const h of history) {
    watchedIds.add(h.contentId);
  }
  for (const cw of continueWatching) {
    watchedIds.add(cw.contentId);
  }

  for (const item of catalog) {
    const multiplier = likedIds.has(item.id) ? 5 : watchedIds.has(item.id) ? 3 : 0;
    if (multiplier > 0) {
      for (const g of item.genres) {
        genreWeights.set(g, (genreWeights.get(g) ?? 0) + multiplier);
      }
    }
  }

  const lowerSearches = searchHistory.map((s) => s.toLowerCase());
  const preferredLangSet = new Set(
    (Array.isArray(preferredLanguage) ? preferredLanguage : [preferredLanguage])
      .map((l) => (l || '').trim().toLowerCase())
      .filter(Boolean)
  );

  return catalog
    .filter((item) => item.status === 'published' && !dislikedIds.has(item.id))
    .map((item) => {
      let score = item.matinixxRating;
      for (const g of item.genres) {
        score += genreWeights.get(g) ?? 0;
      }
      if (
        preferredLangSet.has(item.language.trim().toLowerCase()) ||
        item.audioLanguages.some((lang) => preferredLangSet.has(lang.trim().toLowerCase()))
      ) {
        score += 3;
      }
      if (item.isNewRelease) score += 1.5;
      if (item.isTrending) score += 1.5;
      if (lowerSearches.some((q) => item.title.toLowerCase().includes(q) || item.genres.some((g) => g.toLowerCase().includes(q)))) {
        score += 4;
      }
      if (watchedIds.has(item.id)) score -= 2;
      return { item, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, maxCount)
    .map((entry) => entry.item);
}

// Defensive blueprint-synchronized validators
const SAFE_ID_RE = /^[a-zA-Z0-9_\-]{1,128}$/;

export function isValidEntityId(id: string): boolean {
  return SAFE_ID_RE.test(id);
}

export function sanitizeProfileName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').slice(0, 40);
}

export function isValidSafeUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function hashPinClient(pin: string): string {
  const clean = pin.trim();
  if (!/^\d{4}$/.test(clean)) return '';
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i += 1) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `pin_${(hash >>> 0).toString(16)}`;
}

export function getContentRoute(item: Pick<ContentItem, 'slug' | 'contentType'>): string {
  if (item.contentType === 'web_series' || item.contentType === 'tv_show') {
    return `/series/${item.slug}`;
  }
  return `/movie/${item.slug}`;
}

export function slugifyTitle(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export interface SubscriptionEntitlementSummary {
  isActive: boolean;
  isExpired: boolean;
  daysRemaining: number;
  renewalWarning: boolean;
  effectiveTier: 'free' | 'basic' | 'standard' | 'premium';
}

export function evaluateSubscriptionEntitlement(
  subscription: {
    tier: 'free' | 'basic' | 'standard' | 'premium';
    status: 'active' | 'canceled' | 'expired' | 'past_due';
    currentPeriodEnd?: string;
  } | null,
  nowMs = Date.now()
): SubscriptionEntitlementSummary {
  if (!subscription || subscription.tier === 'free') {
    return {
      isActive: true,
      isExpired: false,
      daysRemaining: 0,
      renewalWarning: false,
      effectiveTier: 'free',
    };
  }

  const endMs = subscription.currentPeriodEnd ? Date.parse(subscription.currentPeriodEnd) : Number.NaN;
  const isTimeExpired = Number.isFinite(endMs) ? endMs <= nowMs : false;
  const isExpired = subscription.status === 'expired' || subscription.status === 'past_due' || isTimeExpired;
  const isActive = (subscription.status === 'active' || subscription.status === 'canceled') && !isExpired;
  const daysRemaining = Number.isFinite(endMs) && endMs > nowMs ? Math.ceil((endMs - nowMs) / 86_400_000) : 0;

  return {
    isActive,
    isExpired,
    daysRemaining,
    renewalWarning: isActive && daysRemaining > 0 && daysRemaining <= 5,
    effectiveTier: isActive ? subscription.tier : 'free',
  };
}
