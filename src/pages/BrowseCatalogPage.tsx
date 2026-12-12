import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MovieCard } from '../components/MovieCard';
import { useApp } from '../contexts/AppContext';
import { prioritizeCatalogByLanguage } from '../utilities/languagePreference';
import { ALL_GENRES, ALL_LANGUAGES, filterAndSortCatalog } from '../utilities/ottLogic';

interface BrowseCatalogPageProps {
  mode: 'movies' | 'tv_shows' | 'web_series' | 'originals' | 'music';
}

const MODE_META: Record<BrowseCatalogPageProps['mode'], { title: string; subtitle: string }> = {
  movies: {
    title: 'Movies',
    subtitle: 'Free feature films, regional blockbusters, documentaries, and short cinema.',
  },
  tv_shows: {
    title: 'TV Shows',
    subtitle: 'Episodic drama, family entertainment, music stories, and specials.',
  },
  web_series: {
    title: 'Web Series',
    subtitle: 'Multi-season thrillers, courtroom dramas, and binge-worthy originals.',
  },
  originals: {
    title: 'MATINIXX Originals',
    subtitle: 'Exclusive productions commissioned and premiered first on MATINIXX.',
  },
  music: {
    title: 'Music Videos & Concerts',
    subtitle: 'Official music videos, live acoustic sessions, and soundtrack features — 100% free.',
  },
};

export function BrowseCatalogPage({ mode }: BrowseCatalogPageProps) {
  const { catalog, preferences, contentLanguages } = useApp();
  const [searchParams] = useSearchParams();

  const preferredLangs = useMemo(
    () => (contentLanguages.length > 0 ? contentLanguages : [preferences.preferredLanguage || 'Hindi']),
    [contentLanguages, preferences.preferredLanguage]
  );

  const [genre, setGenre] = useState(searchParams.get('genre') || 'All');
  const [language, setLanguage] = useState(searchParams.get('language') || 'All');
  const [year, setYear] = useState('All');
  const [minRating, setMinRating] = useState(0);
  const [mediaKind, setMediaKind] = useState<'all' | 'movie' | 'series'>('all');
  const [sortBy, setSortBy] = useState<'popular' | 'recent' | 'rating' | 'year'>(
    (searchParams.get('sort') as 'popular' | 'recent' | 'rating' | 'year') || 'popular'
  );

  const baseItems = useMemo(() => {
    switch (mode) {
      case 'movies':
        return catalog.filter((i) => i.contentType !== 'web_series' && i.contentType !== 'tv_show');
      case 'tv_shows':
        return catalog.filter((i) => i.contentType === 'tv_show' || i.contentType === 'web_series');
      case 'web_series':
        return catalog.filter((i) => i.contentType === 'web_series' || i.contentType === 'tv_show');
      case 'originals':
        return catalog.filter((i) => i.isOriginal);
      case 'music': {
        const musicOnly = catalog.filter(
          (i) => i.contentType === 'music_video' || i.genres.some((g) => g.toLowerCase().includes('music'))
        );
        return musicOnly.length > 0 ? musicOnly : catalog;
      }
    }
  }, [catalog, mode]);

  const availableYears = useMemo(
    () => Array.from(new Set(baseItems.map((i) => String(i.releaseYear)))).sort((a, b) => Number(b) - Number(a)),
    [baseItems]
  );

  const filteredItems = useMemo(() => {
    const filtered = filterAndSortCatalog(baseItems, {
      genre,
      language,
      year,
      minRating,
      mediaKind: mode === 'originals' ? mediaKind : 'all',
      sortBy,
    });
    return language === 'All' ? prioritizeCatalogByLanguage(filtered, preferredLangs) : filtered;
  }, [baseItems, genre, language, year, minRating, mediaKind, sortBy, mode, preferredLangs]);

  const resetFilters = () => {
    setGenre('All');
    setLanguage('All');
    setYear('All');
    setMinRating(0);
    setMediaKind('all');
    setSortBy('popular');
  };

  const hasActiveFilter =
    genre !== 'All' || language !== 'All' || year !== 'All' || minRating > 0 || mediaKind !== 'all';

  return (
    <div className="pt-24 pb-16 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
      <div className="mb-8">
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">
          {MODE_META[mode].title}
        </h1>
        <p className="text-sm text-zinc-400 mt-1.5">{MODE_META[mode].subtitle}</p>
      </div>

      {/* Filter Bar */}
      <div className="p-4 rounded-2xl bg-[#0D0D0F] border border-white/[0.08] mb-8 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B8BEC6] mr-1">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#FF3B9A]" />
            Filters
          </span>

          <label className="flex items-center gap-2 text-xs text-zinc-400">
            <span>Genre</span>
            <select
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              aria-label="Filter by genre"
              className="bg-[#141417] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:border-[#D8006C]"
            >
              <option value="All">All Genres</option>
              {ALL_GENRES.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2 text-xs text-zinc-400">
            <span>Language</span>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              aria-label="Filter by language"
              className="bg-[#141417] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:border-[#D8006C]"
            >
              <option value="All">All Languages</option>
              {ALL_LANGUAGES.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2 text-xs text-zinc-400">
            <span>Year</span>
            <select
              value={year}
              onChange={(e) => setYear(e.target.value)}
              aria-label="Filter by release year"
              className="bg-[#141417] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:border-[#D8006C]"
            >
              <option value="All">Any Year</option>
              {availableYears.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2 text-xs text-zinc-400">
            <span>Rating</span>
            <select
              value={minRating}
              onChange={(e) => setMinRating(Number(e.target.value))}
              aria-label="Filter by minimum rating"
              className="bg-[#141417] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:border-[#D8006C]"
            >
              <option value={0}>Any Rating</option>
              <option value={8}>8.0+ IMDb / MATINIXX</option>
              <option value={8.5}>8.5+ Acclaimed</option>
            </select>
          </label>

          {mode === 'originals' && (
            <label className="flex items-center gap-2 text-xs text-zinc-400">
              <span>Format</span>
              <select
                value={mediaKind}
                onChange={(e) => setMediaKind(e.target.value as 'all' | 'movie' | 'series')}
                aria-label="Filter by format"
                className="bg-[#141417] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:border-[#D8006C]"
              >
                <option value="all">Movies & Series</option>
                <option value="movie">Movies Only</option>
                <option value="series">Series Only</option>
              </select>
            </label>
          )}

          <label className="flex items-center gap-2 text-xs text-zinc-400 ml-auto">
            <span>Sort</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'popular' | 'recent' | 'rating' | 'year')}
              aria-label="Sort results"
              className="bg-[#141417] border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:border-[#D8006C]"
            >
              <option value="popular">Popularity</option>
              <option value="recent">Recently Added</option>
              <option value="rating">Highest Rated</option>
              <option value="year">Release Year</option>
            </select>
          </label>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Results Grid matching Standard OTT Card Dimensions */}
      <div className="flex items-center justify-between mb-4">
        <p className="text-xs text-zinc-400 tabular-nums">
          Showing {filteredItems.length} {filteredItems.length === 1 ? 'title' : 'titles'} · 100% Free Ad-Supported
        </p>
      </div>

      {filteredItems.length > 0 ? (
        <div
          className={
            mode === 'tv_shows'
              ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5'
              : mode === 'music'
                ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5'
                : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 sm:gap-5'
          }
        >
          {filteredItems.map((item) => (
            <div key={item.id} className="w-full [&>article]:w-full">
              <MovieCard
                item={item}
                variant={mode === 'tv_shows' ? 'landscape' : mode === 'music' ? 'square' : 'poster'}
                fullWidth
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="p-12 rounded-2xl bg-[#0D0D0F] border border-white/10 text-center">
          <h2 className="font-display text-xl font-bold text-white mb-2">No matching titles</h2>
          <p className="text-sm text-zinc-400 mb-5">
            Try widening your language, genre, or rating filters to explore more of MATINIXX.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="px-5 py-2.5 rounded-lg bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E] cursor-pointer"
          >
            Clear All Filters
          </button>
        </div>
      )}
    </div>
  );
}
