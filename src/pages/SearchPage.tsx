import { Clock, Search, Trash2, TrendingUp, X } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MovieCard } from '../components/MovieCard';
import { useApp } from '../contexts/AppContext';
import { POPULAR_SEARCHES } from '../database/seedCatalogue';
import { searchCatalog } from '../utilities/ottLogic';

export function SearchPage() {
  const { catalog, preferences, addSearchQuery, clearSearchHistory } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState(searchParams.get('q') || '');

  const results = useMemo(() => searchCatalog(catalog, query), [catalog, query]);

  const typingSuggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || q.length < 2) return [];
    return catalog
      .filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.genres.some((g) => g.toLowerCase().includes(q)) ||
          c.language.toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [catalog, query]);

  const trendingItems = useMemo(
    () => catalog.filter((c) => c.isTrending || c.isPopular).slice(0, 10),
    [catalog]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed) {
      setSearchParams({ q: trimmed });
      void addSearchQuery(trimmed);
    } else {
      setSearchParams({});
    }
  };

  const applyQuickTerm = (term: string) => {
    setQuery(term);
    setSearchParams({ q: term });
    void addSearchQuery(term);
  };

  return (
    <div className="pt-24 pb-16 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
      <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mb-6">Search</h1>

      {/* Search Input */}
      <form onSubmit={handleSubmit} className="relative max-w-3xl mb-6">
        <Search className="w-5 h-5 text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search movies, web series, actors, directors, genres, languages, or years…"
          aria-label="Search MATINIXX catalogue"
          className="w-full pl-12 pr-24 py-4 rounded-2xl bg-[#141417] border border-white/15 text-base text-white placeholder:text-zinc-500 focus:border-[#D8006C] focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSearchParams({});
            }}
            aria-label="Clear search query"
            className="absolute right-20 top-1/2 -translate-y-1/2 p-1.5 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
        <button
          type="submit"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 px-4 py-2 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-xs hover:bg-[#F20A7E] cursor-pointer"
        >
          Search
        </button>
      </form>

      {/* Instant Typing Suggestions */}
      {typingSuggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 mb-8">
          <span className="text-xs text-zinc-400 mr-1">Suggestions:</span>
          {typingSuggestions.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => applyQuickTerm(item.title)}
              className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/15 text-xs text-zinc-200 transition-colors cursor-pointer"
            >
              {item.title}
            </button>
          ))}
        </div>
      )}

      {/* Results View */}
      {query.trim() ? (
        <div>
          <p className="text-sm text-zinc-400 mb-5 tabular-nums">
            {results.length} {results.length === 1 ? 'result' : 'results'} for{' '}
            <span className="text-white font-semibold">“{query.trim()}”</span>
          </p>

          {results.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-4 gap-y-8">
              {results.map((item) => (
                <div key={item.id} className="flex justify-center">
                  <MovieCard item={item} />
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-10">
              <div className="p-10 rounded-2xl bg-[#141417] border border-white/10 text-center">
                <h2 className="font-display text-xl font-bold text-white mb-2">
                  No titles found for “{query.trim()}”
                </h2>
                <p className="text-sm text-zinc-400">
                  Try searching by actor, director, genre (Thriller, Romance, Animation), or language (Hindi, Tamil, Malayalam).
                </p>
              </div>
              <div>
                <h2 className="font-display text-xl font-bold text-white mb-4">Related Suggestions</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
                  {trendingItems.slice(0, 5).map((item) => (
                    <MovieCard key={item.id} item={item} />
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-10">
          {/* Recent Search History */}
          {preferences.searchHistory.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display text-lg font-bold text-white inline-flex items-center gap-2">
                  <Clock className="w-4 h-4 text-zinc-400" />
                  Recent Searches
                </h2>
                <button
                  type="button"
                  onClick={() => void clearSearchHistory()}
                  className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear history
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {preferences.searchHistory.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => applyQuickTerm(term)}
                    className="px-3.5 py-2 rounded-lg bg-[#141417] border border-white/10 hover:border-[#D8006C] text-sm text-zinc-200 transition-colors cursor-pointer"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Popular & Trending Searches */}
          <section>
            <h2 className="font-display text-lg font-bold text-white inline-flex items-center gap-2 mb-3">
              <TrendingUp className="w-4 h-4 text-[#FF3B9A]" />
              Trending Searches
            </h2>
            <div className="flex flex-wrap gap-2">
              {POPULAR_SEARCHES.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => applyQuickTerm(term)}
                  className="px-3.5 py-2 rounded-lg bg-white/[0.06] hover:bg-white/15 text-sm text-zinc-200 transition-colors cursor-pointer"
                >
                  {term}
                </button>
              ))}
            </div>
          </section>

          {/* Popular Catalogue Grid */}
          <section>
            <h2 className="font-display text-xl font-bold text-white mb-5">Popular on MATINIXX</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-4 gap-y-8">
              {trendingItems.map((item) => (
                <div key={item.id} className="flex justify-center">
                  <MovieCard item={item} />
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
