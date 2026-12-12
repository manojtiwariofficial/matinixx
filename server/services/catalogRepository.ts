import type {
  BannerContract,
  CategoryContract,
  EpisodeContract,
  GenreContract,
  LanguageContract,
  LiveChannelContract,
  MovieContract,
  SeasonContract,
  SeriesContract,
} from '../../shared/contracts';
import { isVisibleToViewer } from '../../shared/contracts';
import {
  DEMO_HERO_BANNERS as SEED_BANNERS,
  DEMO_CATALOGUE as SEED_CATALOG,
  DEMO_EPISODES as SEED_EPISODES,
  DEMO_LIVE_CHANNELS as SEED_LIVE_CHANNELS,
  DEMO_SEASONS as SEED_SEASONS,
} from '../../src/database/seedCatalogue';
import type { ContentItem } from '../../src/types/ott';
import { ALL_GENRES, ALL_LANGUAGES } from '../../src/utilities/ottLogic';

function toMovieContract(item: ContentItem): MovieContract {
  const shortDesc = item.tagline || item.description.slice(0, 140);
  return {
    id: item.id,
    title: item.title,
    slug: item.slug,
    description: item.description,
    shortDescription: shortDesc,
    type:
      item.contentType === 'short_film' ||
      item.contentType === 'documentary' ||
      item.contentType === 'music_video' ||
      item.contentType === 'special'
        ? item.contentType
        : 'movie',
    posterUrl: item.posterUrl,
    thumbnailUrl: item.thumbnailUrl || item.posterUrl,
    bannerUrl: item.bannerUrl,
    trailerReference: {
      provider: 'demo_open_stream',
      providerVideoId: `${item.id}_trailer`,
      hlsPlaylistPath: `/${item.id}_trailer/playlist.m3u8`,
      processingStatus: 'ready',
      durationSeconds: 145,
      thumbnailUrl: item.bannerUrl,
    },
    videoReference: {
      provider: 'demo_open_stream',
      providerVideoId: item.streamRef,
      streamingOutput: {
        protocol: 'hls',
        hlsPlaylistPath: `/${item.id}/playlist.m3u8`,
        renditions: [
          { label: '4K UHD', height: 2160, bitrateKbps: 16000 },
          { label: '1080p Full HD', height: 1080, bitrateKbps: 5500 },
          { label: '720p HD', height: 720, bitrateKbps: 2800 },
          { label: '480p SD', height: 480, bitrateKbps: 1200 },
        ],
        tokenAuthRequired: true,
      },
      processingStatus: 'ready',
      encodeProgress: 100,
      durationSeconds: item.runtimeMinutes * 60,
      subtitles: item.subtitleLanguages.map((lang, idx) => ({
        id: `sub_${item.id}_${idx}`,
        languageCode: lang.slice(0, 2).toLowerCase(),
        label: lang,
        format: 'vtt',
        cdnUrl: `/subtitles/${item.id}/${lang.slice(0, 2).toLowerCase()}.vtt`,
        isDefault: idx === 0,
      })),
      audioTracks: item.audioLanguages.map((lang, idx) => ({
        id: `aud_${item.id}_${idx}`,
        languageCode: lang.slice(0, 2).toLowerCase(),
        label: lang,
        channels: idx === 0 ? '5.1' : '2.0',
        isOriginal: idx === 0,
        isDefault: idx === 0,
      })),
      updatedAt: item.updatedAt,
    },
    genres: item.genres,
    languages: Array.from(new Set([item.language, ...item.audioLanguages])),
    releaseYear: item.releaseYear,
    releaseDate: item.releaseDateLabel,
    runtime: item.runtimeMinutes,
    certification: item.certification,
    cast: item.cast.map((c) => ({
      personId: c.id,
      name: c.name,
      role: 'Cast',
      characterName: c.character,
      photoUrl: c.photoUrl,
    })),
    crew: [
      { name: item.crew.director, role: 'Director' },
      { name: item.crew.producer, role: 'Producer' },
      { name: item.crew.writer, role: 'Writer' },
      { name: item.crew.cinematographer, role: 'Cinematographer' },
    ],
    director: item.crew.director,
    producer: item.crew.producer,
    productionHouse: 'MATINIXX Pictures',
    tags: item.categories,
    rating: {
      imdb: item.imdbRating,
      imdbVotes: item.imdbVotes,
      matinixx: item.matinixxRating,
    },
    featured: item.isFeatured,
    trending: item.isTrending,
    isOriginal: item.isOriginal,
    isPremium: item.isOriginal,
    skipMarkers: item.skipMarkers,
    status: item.status,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    publishedAt: item.publishDate,
  };
}

function toSeriesContract(item: ContentItem): SeriesContract {
  const shortDesc = item.tagline || item.description.slice(0, 140);
  const seriesEpisodes = SEED_EPISODES.filter((e) => e.seriesId === item.id);
  return {
    id: item.id,
    title: item.title,
    slug: item.slug,
    description: item.description,
    shortDescription: shortDesc,
    type: item.contentType === 'tv_show' ? 'tv_show' : 'web_series',
    posterUrl: item.posterUrl,
    thumbnailUrl: item.thumbnailUrl || item.posterUrl,
    bannerUrl: item.bannerUrl,
    trailerReference: {
      provider: 'demo_open_stream',
      providerVideoId: `${item.id}_trailer`,
      hlsPlaylistPath: `/${item.id}_trailer/playlist.m3u8`,
      processingStatus: 'ready',
      durationSeconds: 130,
      thumbnailUrl: item.bannerUrl,
    },
    genres: item.genres,
    languages: Array.from(new Set([item.language, ...item.audioLanguages])),
    releaseYear: item.releaseYear,
    releaseDate: item.releaseDateLabel,
    totalSeasons: item.totalSeasons ?? 1,
    totalEpisodes: seriesEpisodes.length,
    certification: item.certification,
    cast: item.cast.map((c) => ({
      personId: c.id,
      name: c.name,
      role: 'Cast',
      characterName: c.character,
      photoUrl: c.photoUrl,
    })),
    crew: [
      { name: item.crew.director, role: 'Creator / Showrunner' },
      { name: item.crew.producer, role: 'Producer' },
      { name: item.crew.writer, role: 'Writer' },
    ],
    creator: item.crew.director,
    producer: item.crew.producer,
    productionHouse: 'MATINIXX Originals',
    tags: item.categories,
    rating: {
      imdb: item.imdbRating,
      imdbVotes: item.imdbVotes,
      matinixx: item.matinixxRating,
    },
    featured: item.isFeatured,
    trending: item.isTrending,
    isOriginal: item.isOriginal,
    isPremium: item.isOriginal,
    status: item.status,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    publishedAt: item.publishDate,
  };
}

const DEMO_MOVIES: MovieContract[] = SEED_CATALOG.filter(
  (i) => i.contentType !== 'web_series' && i.contentType !== 'tv_show'
).map(toMovieContract);

const DEMO_SERIES: SeriesContract[] = SEED_CATALOG.filter(
  (i) => i.contentType === 'web_series' || i.contentType === 'tv_show'
).map(toSeriesContract);

const DEMO_SEASONS: SeasonContract[] = SEED_SEASONS.map((s) => ({
  id: s.id,
  seriesId: s.seriesId,
  seasonNumber: s.seasonNumber,
  title: s.title,
  synopsis: s.synopsis,
  releaseYear: s.releaseYear,
  episodeCount: s.episodeCount,
  status: 'published',
  createdAt: '2026-01-15T00:00:00.000Z',
  updatedAt: '2026-01-15T00:00:00.000Z',
  publishedAt: '2026-01-15T00:00:00.000Z',
}));

const DEMO_EPISODES: EpisodeContract[] = SEED_EPISODES.map((e) => ({
  id: e.id,
  seriesId: e.seriesId,
  seasonId: e.seasonId,
  seasonNumber: e.seasonNumber,
  episodeNumber: e.episodeNumber,
  title: e.title,
  description: e.synopsis,
  thumbnailUrl: e.thumbnailUrl,
  runtime: e.runtimeMinutes,
  releaseDate: '2026-01-15',
  skipMarkers: e.skipMarkers,
  videoReference: {
    provider: 'demo_open_stream',
    providerVideoId: e.streamRef,
    streamingOutput: {
      protocol: 'hls',
      hlsPlaylistPath: `/${e.id}/playlist.m3u8`,
      renditions: [
        { label: '4K UHD', height: 2160, bitrateKbps: 15000 },
        { label: '1080p Full HD', height: 1080, bitrateKbps: 5200 },
        { label: '720p HD', height: 720, bitrateKbps: 2600 },
      ],
      tokenAuthRequired: true,
    },
    processingStatus: 'ready',
    encodeProgress: 100,
    durationSeconds: e.runtimeMinutes * 60,
    subtitles: [
      { id: `sub_${e.id}_en`, languageCode: 'en', label: 'English', format: 'vtt', cdnUrl: `/subtitles/${e.id}/en.vtt`, isDefault: true },
      { id: `sub_${e.id}_hi`, languageCode: 'hi', label: 'Hindi', format: 'vtt', cdnUrl: `/subtitles/${e.id}/hi.vtt` },
    ],
    audioTracks: [
      { id: `aud_${e.id}_hi`, languageCode: 'hi', label: 'Hindi (5.1)', channels: '5.1', isOriginal: true, isDefault: true },
      { id: `aud_${e.id}_en`, languageCode: 'en', label: 'English (Stereo)', channels: '2.0' },
    ],
    updatedAt: '2026-01-15T00:00:00.000Z',
  },
  subtitles: [
    { id: `sub_${e.id}_en`, languageCode: 'en', label: 'English', format: 'vtt', cdnUrl: `/subtitles/${e.id}/en.vtt`, isDefault: true },
    { id: `sub_${e.id}_hi`, languageCode: 'hi', label: 'Hindi', format: 'vtt', cdnUrl: `/subtitles/${e.id}/hi.vtt` },
  ],
  audioTracks: [
    { id: `aud_${e.id}_hi`, languageCode: 'hi', label: 'Hindi (5.1)', channels: '5.1', isOriginal: true, isDefault: true },
    { id: `aud_${e.id}_en`, languageCode: 'en', label: 'English (Stereo)', channels: '2.0' },
  ],
  isPremium: false,
  status: 'published',
  createdAt: '2026-01-15T00:00:00.000Z',
  updatedAt: '2026-01-15T00:00:00.000Z',
  publishedAt: '2026-01-15T00:00:00.000Z',
}));

const DEMO_CATEGORIES: CategoryContract[] = [
  { id: 'cat_trending', name: 'Trending Now', slug: 'trending-now', order: 1, status: 'published', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
  { id: 'cat_originals', name: 'MATINIXX Originals', slug: 'matinixx-originals', order: 2, status: 'published', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
  { id: 'cat_regional', name: 'Regional Cinema', slug: 'regional-cinema', order: 3, status: 'published', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
  { id: 'cat_family', name: 'Family & Kids', slug: 'family-kids', order: 4, status: 'published', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
  { id: 'cat_documentary', name: 'Documentaries', slug: 'documentaries', order: 5, status: 'published', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
];

const DEMO_GENRES: GenreContract[] = ALL_GENRES.map((name, idx) => ({
  id: `gen_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
  name,
  slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  order: idx + 1,
  status: 'published',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}));

const DEMO_LANGUAGES: LanguageContract[] = ALL_LANGUAGES.map((name, idx) => ({
  id: `lang_${name.toLowerCase()}`,
  code: name.slice(0, 2).toLowerCase(),
  name,
  nativeName: name,
  isRegional: !['English', 'Hindi'].includes(name),
  order: idx + 1,
  status: 'published',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}));

const DEMO_BANNERS: BannerContract[] = SEED_BANNERS.map((b) => {
  const matched = SEED_CATALOG.find((c) => c.id === b.contentId);
  return {
    id: b.id,
    contentId: b.contentId,
    contentType: b.contentType === 'movie' ? 'movie' : 'series',
    badgeText: b.badgeText,
    bannerUrl: matched?.bannerUrl || '',
    priority: b.order,
    status: b.status,
    createdAt: '2026-01-15T00:00:00.000Z',
    updatedAt: '2026-01-15T00:00:00.000Z',
  };
});

const DEMO_LIVE_CHANNELS: LiveChannelContract[] = SEED_LIVE_CHANNELS.map((ch) => ({
  id: ch.id,
  name: ch.name,
  slug: ch.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  shortCode: ch.shortCode,
  category: ch.category,
  language: ch.language,
  logoAccent: ch.logoAccent,
  bannerUrl: ch.bannerUrl,
  certification: ch.certification,
  isPremium: false,
  streamReference: {
    provider: 'demo_open_stream',
    providerVideoId: ch.streamRef,
    processingStatus: 'ready',
    subtitles: [],
    audioTracks: [],
    updatedAt: '2026-01-15T00:00:00.000Z',
  },
  currentProgram: ch.currentProgram,
  nextProgram: ch.nextProgram,
  status: ch.status,
  createdAt: '2026-01-15T00:00:00.000Z',
  updatedAt: '2026-01-15T00:00:00.000Z',
}));

export const catalogRepository = {
  getPublishedMovies(filters: {
    genre?: string;
    language?: string;
    year?: number;
    featured?: boolean;
    trending?: boolean;
    kidsOnly?: boolean;
  } = {}): MovieContract[] {
    return DEMO_MOVIES.filter((m) =>
      isVisibleToViewer({
        status: m.status,
        processingStatus: m.videoReference.processingStatus,
      })
    ).filter((m) => {
      if (filters.genre && !m.genres.some((g) => g.toLowerCase() === filters.genre!.toLowerCase())) {
        return false;
      }
      if (filters.language && !m.languages.some((l) => l.toLowerCase() === filters.language!.toLowerCase())) {
        return false;
      }
      if (filters.year && m.releaseYear !== filters.year) return false;
      if (filters.featured !== undefined && m.featured !== filters.featured) return false;
      if (filters.trending !== undefined && m.trending !== filters.trending) return false;
      if (filters.kidsOnly && m.certification !== 'U' && m.certification !== 'U/A 7+') return false;
      return true;
    });
  },

  getMovieByIdOrSlug(idOrSlug: string): MovieContract | null {
    return (
      this.getPublishedMovies().find((m) => m.id === idOrSlug || m.slug === idOrSlug) || null
    );
  },

  getPublishedSeries(filters: {
    genre?: string;
    language?: string;
    year?: number;
    kidsOnly?: boolean;
  } = {}): SeriesContract[] {
    return DEMO_SERIES.filter((s) => isVisibleToViewer({ status: s.status })).filter((s) => {
      if (filters.genre && !s.genres.some((g) => g.toLowerCase() === filters.genre!.toLowerCase())) {
        return false;
      }
      if (filters.language && !s.languages.some((l) => l.toLowerCase() === filters.language!.toLowerCase())) {
        return false;
      }
      if (filters.year && s.releaseYear !== filters.year) return false;
      if (filters.kidsOnly && s.certification !== 'U' && s.certification !== 'U/A 7+') return false;
      return true;
    });
  },

  getSeriesByIdOrSlug(idOrSlug: string): {
    series: SeriesContract;
    seasons: SeasonContract[];
    episodes: EpisodeContract[];
  } | null {
    const series = this.getPublishedSeries().find((s) => s.id === idOrSlug || s.slug === idOrSlug);
    if (!series) return null;
    const seasons = DEMO_SEASONS.filter((se) => se.seriesId === series.id && isVisibleToViewer({ status: se.status })).sort(
      (a, b) => a.seasonNumber - b.seasonNumber
    );
    const episodes = DEMO_EPISODES.filter(
      (ep) =>
        ep.seriesId === series.id &&
        isVisibleToViewer({ status: ep.status, processingStatus: ep.videoReference.processingStatus })
    ).sort((a, b) => a.seasonNumber - b.seasonNumber || a.episodeNumber - b.episodeNumber);
    return { series, seasons, episodes };
  },

  getSeasonById(seasonId: string): { season: SeasonContract; episodes: EpisodeContract[] } | null {
    const season = DEMO_SEASONS.find((s) => s.id === seasonId && isVisibleToViewer({ status: s.status }));
    if (!season) return null;
    const episodes = DEMO_EPISODES.filter(
      (ep) =>
        ep.seasonId === season.id &&
        isVisibleToViewer({ status: ep.status, processingStatus: ep.videoReference.processingStatus })
    ).sort((a, b) => a.episodeNumber - b.episodeNumber);
    return { season, episodes };
  },

  getEpisodeById(episodeId: string): EpisodeContract | null {
    return (
      DEMO_EPISODES.find(
        (ep) =>
          ep.id === episodeId &&
          isVisibleToViewer({ status: ep.status, processingStatus: ep.videoReference.processingStatus })
      ) || null
    );
  },

  getCategories(): CategoryContract[] {
    return DEMO_CATEGORIES.filter((c) => isVisibleToViewer({ status: c.status })).sort((a, b) => a.order - b.order);
  },

  getGenres(): GenreContract[] {
    return DEMO_GENRES.filter((g) => isVisibleToViewer({ status: g.status })).sort((a, b) => a.order - b.order);
  },

  getLanguages(): LanguageContract[] {
    return DEMO_LANGUAGES.filter((l) => isVisibleToViewer({ status: l.status })).sort((a, b) => a.order - b.order);
  },

  getBanners(): BannerContract[] {
    return DEMO_BANNERS.filter((b) => isVisibleToViewer({ status: b.status })).sort((a, b) => a.priority - b.priority);
  },

  getLiveChannels(category?: string): LiveChannelContract[] {
    return DEMO_LIVE_CHANNELS.filter((ch) => isVisibleToViewer({ status: ch.status })).filter(
      (ch) => !category || ch.category.toLowerCase() === category.toLowerCase()
    );
  },

  searchPublished(query: string, kidsOnly = false): Array<MovieContract | SeriesContract> {
    const q = query.trim().toLowerCase();
    const pool: Array<MovieContract | SeriesContract> = [
      ...this.getPublishedMovies({ kidsOnly }),
      ...this.getPublishedSeries({ kidsOnly }),
    ];
    if (!q) return pool;
    return pool.filter((item) => {
      const hay = [
        item.title,
        item.description,
        item.genres.join(' '),
        item.languages.join(' '),
        item.tags.join(' '),
        item.cast.map((c) => c.name).join(' '),
        'director' in item ? item.director : item.creator,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  },

  getRecommendations(preferredGenre?: string, kidsOnly = false): Array<MovieContract | SeriesContract> {
    const pool: Array<MovieContract | SeriesContract> = [
      ...this.getPublishedMovies({ kidsOnly }),
      ...this.getPublishedSeries({ kidsOnly }),
    ];
    return pool.sort((a, b) => {
      const boostA = preferredGenre && a.genres.some((g) => g.toLowerCase() === preferredGenre.toLowerCase()) ? 3 : 0;
      const boostB = preferredGenre && b.genres.some((g) => g.toLowerCase() === preferredGenre.toLowerCase()) ? 3 : 0;
      return b.rating.matinixx + boostB - (a.rating.matinixx + boostA);
    });
  },
};
