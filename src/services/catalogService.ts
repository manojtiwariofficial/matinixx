import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../database/firebase';
import {
  DEMO_CATALOGUE,
  DEMO_EPISODES,
  DEMO_HERO_BANNERS,
  DEMO_LIVE_CHANNELS,
  DEMO_SEASONS,
} from '../database/seedCatalogue';
import type {
  ContentItem,
  EpisodeItem,
  HeroBannerItem,
  LiveChannelItem,
  SeasonItem,
} from '../types/ott';

export interface CatalogBootstrapResult {
  items: ContentItem[];
  seasons: SeasonItem[];
  episodes: EpisodeItem[];
  banners: HeroBannerItem[];
  liveChannels: LiveChannelItem[];
  source: 'studio-firestore' | 'development-demo';
  firestoreConnected: boolean;
  error?: string;
}

function toIsoString(val: unknown): string {
  if (typeof val === 'string' && val.length > 0) return val;
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function sanitizeMediaUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed) return '';
  // Reject ephemeral cross-origin blob: URLs or unsafe schemes saved into Firestore
  if (/^(blob:|javascript:|file:)/i.test(trimmed)) return '';
  if (/^(https?:\/\/|\/|data:image\/)/i.test(trimmed)) return trimmed;
  return '';
}

function normalizeContentItem(id: string, raw: Record<string, unknown>): ContentItem {
  const genres = Array.isArray(raw.genres) && raw.genres.length > 0 ? raw.genres.map(String) : ['Drama'];
  const language = typeof raw.language === 'string' && raw.language ? raw.language : 'Hindi';
  const rawCrew = (raw.crew && typeof raw.crew === 'object' ? raw.crew : {}) as Record<string, unknown>;
  const rawCast = Array.isArray(raw.cast) ? raw.cast : [];
  const safePoster = sanitizeMediaUrl(raw.posterUrl);
  const safeThumbnail = sanitizeMediaUrl(raw.thumbnailUrl) || safePoster;
  const safeBanner = sanitizeMediaUrl(raw.bannerUrl) || safePoster;
  return {
    id,
    title: String(raw.title || 'Untitled'),
    slug: String(raw.slug || id),
    tagline: typeof raw.tagline === 'string' ? raw.tagline : undefined,
    description: String(raw.description || ''),
    contentType: (raw.contentType as ContentItem['contentType']) || 'movie',
    status: (raw.status as ContentItem['status']) || 'published',
    posterUrl: safePoster,
    thumbnailUrl: safeThumbnail,
    bannerUrl: safeBanner,
    artPalette:
      Array.isArray(raw.artPalette) && raw.artPalette.length === 3
        ? [String(raw.artPalette[0]), String(raw.artPalette[1]), String(raw.artPalette[2])]
        : ['#18181F', '#D8006C', '#000000'],
    artMotif: (raw.artMotif as ContentItem['artMotif']) || 'city',
    streamRef: String(raw.streamRef || 'hls_primary'),
    trailerStreamRef: String(raw.trailerStreamRef || raw.streamRef || 'hls_primary'),
    bunnyVideoId: typeof raw.bunnyVideoId === 'string' && raw.bunnyVideoId.trim() ? raw.bunnyVideoId.trim() : undefined,
    trailerBunnyVideoId:
      typeof raw.trailerBunnyVideoId === 'string' && raw.trailerBunnyVideoId.trim()
        ? raw.trailerBunnyVideoId.trim()
        : undefined,
    processingStatus: typeof raw.processingStatus === 'string' ? raw.processingStatus : 'ready',
    genres,
    categories: Array.isArray(raw.categories) && raw.categories.length > 0 ? raw.categories.map(String) : genres,
    language,
    audioLanguages:
      Array.isArray(raw.audioLanguages) && raw.audioLanguages.length > 0 ? raw.audioLanguages.map(String) : [language],
    subtitleLanguages:
      Array.isArray(raw.subtitleLanguages) && raw.subtitleLanguages.length > 0
        ? raw.subtitleLanguages.map(String)
        : ['English'],
    releaseYear: typeof raw.releaseYear === 'number' ? raw.releaseYear : new Date().getFullYear(),
    releaseDateLabel:
      typeof raw.releaseDateLabel === 'string' && raw.releaseDateLabel
        ? raw.releaseDateLabel
        : String(raw.releaseYear || new Date().getFullYear()),
    runtimeMinutes: typeof raw.runtimeMinutes === 'number' ? raw.runtimeMinutes : 120,
    certification: (raw.certification as ContentItem['certification']) || 'U/A 13+',
    imdbRating: typeof raw.imdbRating === 'number' ? raw.imdbRating : undefined,
    imdbVotes: typeof raw.imdbVotes === 'string' ? raw.imdbVotes : undefined,
    matinixxRating: typeof raw.matinixxRating === 'number' ? raw.matinixxRating : 8.5,
    videoQuality: (raw.videoQuality as ContentItem['videoQuality']) || '1080p Full HD',
    cast: rawCast as ContentItem['cast'],
    crew: {
      director: String(rawCrew.director || 'MATINIXX Studio'),
      producer: String(rawCrew.producer || 'MATINIXX Productions'),
      writer: String(rawCrew.writer || 'MATINIXX Writers Room'),
      cinematographer: String(rawCrew.cinematographer || 'Studio Camera Unit'),
    },
    isOriginal: Boolean(raw.isOriginal),
    isFeatured: Boolean(raw.isFeatured),
    isTrending: Boolean(raw.isTrending),
    isPopular: Boolean(raw.isPopular),
    isNewRelease: Boolean(raw.isNewRelease),
    isRegional: Boolean(raw.isRegional),
    isKidsSafe: Boolean(raw.isKidsSafe),
    totalSeasons: typeof raw.totalSeasons === 'number' ? raw.totalSeasons : undefined,
    publishDate: toIsoString(raw.publishDate || raw.createdAt),
    createdAt: toIsoString(raw.createdAt),
    updatedAt: toIsoString(raw.updatedAt),
  };
}

function normalizeEpisodeItem(id: string, raw: Record<string, unknown>): EpisodeItem {
  const skip = (raw.skipMarkers && typeof raw.skipMarkers === 'object' ? raw.skipMarkers : {}) as Record<string, unknown>;
  return {
    id,
    seriesId: String(raw.seriesId || ''),
    seasonId: String(raw.seasonId || ''),
    seasonNumber: typeof raw.seasonNumber === 'number' ? raw.seasonNumber : 1,
    episodeNumber: typeof raw.episodeNumber === 'number' ? raw.episodeNumber : 1,
    title: String(raw.title || 'Untitled Episode'),
    synopsis: String(raw.synopsis || raw.description || ''),
    runtimeMinutes: typeof raw.runtimeMinutes === 'number' ? raw.runtimeMinutes : 42,
    thumbnailUrl: sanitizeMediaUrl(raw.thumbnailUrl),
    artPalette:
      Array.isArray(raw.artPalette) && raw.artPalette.length === 3
        ? [String(raw.artPalette[0]), String(raw.artPalette[1]), String(raw.artPalette[2])]
        : ['#18181F', '#D8006C', '#000000'],
    streamRef: String(raw.streamRef || 'hls_primary'),
    bunnyVideoId: typeof raw.bunnyVideoId === 'string' && raw.bunnyVideoId.trim() ? raw.bunnyVideoId.trim() : undefined,
    processingStatus: typeof raw.processingStatus === 'string' ? raw.processingStatus : 'ready',
    videoQuality: (raw.videoQuality as EpisodeItem['videoQuality']) || '1080p Full HD',
    status: (raw.status as EpisodeItem['status']) || 'published',
    skipMarkers: {
      recapStart: typeof skip.recapStart === 'number' ? skip.recapStart : undefined,
      recapEnd: typeof skip.recapEnd === 'number' ? skip.recapEnd : undefined,
      introStart: typeof skip.introStart === 'number' ? skip.introStart : 15,
      introEnd: typeof skip.introEnd === 'number' ? skip.introEnd : 65,
      creditsStart: typeof skip.creditsStart === 'number' ? skip.creditsStart : 2040,
    },
  };
}

async function fetchPublishedCollection<T>(
  colName: string,
  maxItems = 60,
  mapper?: (id: string, data: Record<string, unknown>) => T
): Promise<T[]> {
  const q = query(collection(db, colName), where('status', '==', 'published'), limit(maxItems));
  const snap = await getDocs(q);
console.log('[MATINIXX Catalog Debug]', colName, {
  fetched: snap.size,
  ids: snap.docs.map((d) => d.id),
  AP: snap.docs.find((d) => d.id === 'mov_ap_7zjcc')?.data() ?? 'AP NOT FOUND',
});
  return snap.docs
    .map((d) => {
      const raw = d.data() as Record<string, unknown>;
      if (typeof raw.processingStatus === 'string' && raw.processingStatus !== 'ready') {
        return null;
      }
      return mapper ? mapper(d.id, raw) : ({ id: d.id, ...raw } as T);
    })
    .filter((entry): entry is T => entry !== null);
}

export const catalogService = {
  async loadCatalog(): Promise<CatalogBootstrapResult> {
    try {
      const [movies, series, seasons, episodes, banners, liveChannels] = await Promise.all([
        fetchPublishedCollection<ContentItem>('movies', 60, normalizeContentItem),
        fetchPublishedCollection<ContentItem>('series', 40, normalizeContentItem),
        fetchPublishedCollection<SeasonItem>('seasons', 100),
        fetchPublishedCollection<EpisodeItem>('episodes', 200, normalizeEpisodeItem),
        fetchPublishedCollection<HeroBannerItem>('banners', 20),
        fetchPublishedCollection<LiveChannelItem>('liveChannels', 30),
      ]);

      const studioItems = [...movies, ...series];
      if (studioItems.length > 0) {
        const resolvedBanners =
          banners.length > 0
            ? banners.sort((a, b) => a.order - b.order)
            : studioItems.slice(0, 3).map((item, idx) => ({
                id: `auto_banner_${item.id}`,
                contentId: item.id,
                contentType: item.contentType,
                order: idx,
                badgeText: item.isOriginal ? 'MATINIXX Original' : 'Featured Premiere',
                status: 'published' as const,
              }));
        return {
          items: studioItems,
          seasons,
          episodes,
          banners: resolvedBanners,
          liveChannels: liveChannels.length > 0 ? liveChannels : DEMO_LIVE_CHANNELS,
          source: 'studio-firestore',
          firestoreConnected: true,
        };
      }

      // MATINIXX STUDIO has not published live catalogue documents yet;
      // serve clearly separated Development Demo catalogue without pretending Studio records exist.
      return {
        items: DEMO_CATALOGUE,
        seasons: DEMO_SEASONS,
        episodes: DEMO_EPISODES,
        banners: DEMO_HERO_BANNERS,
        liveChannels: DEMO_LIVE_CHANNELS,
        source: 'development-demo',
        firestoreConnected: true,
      };
    } catch (error) {
      return {
        items: DEMO_CATALOGUE,
        seasons: DEMO_SEASONS,
        episodes: DEMO_EPISODES,
        banners: DEMO_HERO_BANNERS,
        liveChannels: DEMO_LIVE_CHANNELS,
        source: 'development-demo',
        firestoreConnected: false,
        error: error instanceof Error ? error.message : 'Unable to reach MATINIXX Studio catalogue.',
      };
    }
  },
};

export const movieService = {
  getAll: (items: ContentItem[]) =>
    items.filter((i) => i.contentType !== 'web_series' && i.contentType !== 'tv_show'),
  getBySlug: (items: ContentItem[], slug: string) =>
    items.find((i) => i.slug === slug),
};

export const seriesService = {
  getAll: (items: ContentItem[]) =>
    items.filter((i) => i.contentType === 'web_series' || i.contentType === 'tv_show'),
  getBySlug: (items: ContentItem[], slug: string) =>
    items.find((i) => i.slug === slug && (i.contentType === 'web_series' || i.contentType === 'tv_show')),
  getSeasons: (seasons: SeasonItem[], seriesId: string) =>
    seasons.filter((s) => s.seriesId === seriesId).sort((a, b) => a.seasonNumber - b.seasonNumber),
};

export const episodeService = {
  getBySeason: (episodes: EpisodeItem[], seasonId: string) =>
    episodes.filter((e) => e.seasonId === seasonId).sort((a, b) => a.episodeNumber - b.episodeNumber),
  getNextEpisode: (episodes: EpisodeItem[], current: EpisodeItem): EpisodeItem | null => {
    const seriesEps = episodes
      .filter((e) => e.seriesId === current.seriesId)
      .sort((a, b) => a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber);
    const idx = seriesEps.findIndex((e) => e.id === current.id);
    return idx >= 0 && idx + 1 < seriesEps.length ? seriesEps[idx + 1] : null;
  },
  getPreviousEpisode: (episodes: EpisodeItem[], current: EpisodeItem): EpisodeItem | null => {
    const seriesEps = episodes
      .filter((e) => e.seriesId === current.seriesId)
      .sort((a, b) => a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber);
    const idx = seriesEps.findIndex((e) => e.id === current.id);
    return idx > 0 ? seriesEps[idx - 1] : null;
  },
};

export const bannerService = {
  resolveHeroItems: (banners: HeroBannerItem[], items: ContentItem[]) =>
    banners
      .filter((b) => b.status === 'published')
      .sort((a, b) => a.order - b.order)
      .map((b) => ({
        banner: b,
        content: items.find((i) => i.id === b.contentId && i.status === 'published'),
      }))
      .filter((entry): entry is { banner: HeroBannerItem; content: ContentItem } => Boolean(entry.content)),
};

export const liveTVService = {
  getPublishedChannels: (channels: LiveChannelItem[]) =>
    channels.filter((c) => c.status === 'published'),
};
