import { Bookmark, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ContentCarousel } from '../components/ContentCarousel';
import { MovieCard } from '../components/MovieCard';
import { useApp } from '../contexts/AppContext';
import type { ContinueWatchingEntry } from '../types/ott';

export function MyListPage() {
  const { catalog, watchlist, toggleWatchlist, continueWatching, removeContinueWatching, activeProfile } = useApp();
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest' | 'title'>('newest');

  const savedItems = useMemo(() => {
    const resolved = watchlist
      .map((entry) => ({
        entry,
        item: catalog.find((c) => c.id === entry.contentId),
      }))
      .filter((row): row is { entry: (typeof watchlist)[number]; item: NonNullable<(typeof catalog)[number]> } => Boolean(row.item));

    if (sortOrder === 'oldest') {
      resolved.sort((a, b) => a.entry.addedAt.localeCompare(b.entry.addedAt));
    } else if (sortOrder === 'title') {
      resolved.sort((a, b) => a.item.title.localeCompare(b.item.title));
    } else {
      resolved.sort((a, b) => b.entry.addedAt.localeCompare(a.entry.addedAt));
    }
    return resolved;
  }, [watchlist, catalog, sortOrder]);

  const continueMap = useMemo(() => {
    const m = new Map<string, ContinueWatchingEntry>();
    for (const c of continueWatching) m.set(c.contentId, c);
    return m;
  }, [continueWatching]);

  const continueItems = useMemo(
    () =>
      continueWatching
        .map((c) => catalog.find((i) => i.id === c.contentId))
        .filter((i): i is NonNullable<typeof i> => Boolean(i)),
    [continueWatching, catalog]
  );

  return (
    <div className="pt-24 pb-16 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-semibold text-[#FF3B9A] mb-1">{activeProfile.name}’s Watchlist</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">My List</h1>
        </div>

        {savedItems.length > 0 && (
          <label className="flex items-center gap-2 text-xs text-zinc-400">
            <span>Sort by</span>
            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest' | 'title')}
              aria-label="Sort My List"
              className="bg-[#141417] border border-white/10 rounded-lg px-3 py-2 text-xs text-white"
            >
              <option value="newest">Date Added (Newest)</option>
              <option value="oldest">Date Added (Oldest)</option>
              <option value="title">Title (A–Z)</option>
            </select>
          </label>
        )}
      </div>

      {savedItems.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-4 gap-y-8 mb-12">
          {savedItems.map(({ item }) => (
            <div key={item.id} className="flex flex-col items-center">
              <MovieCard item={item} />
              <button
                type="button"
                onClick={() => void toggleWatchlist(item)}
                className="mt-2 inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-rose-400 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                Remove
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="p-12 rounded-2xl bg-[#141417] border border-white/10 text-center max-w-xl mx-auto my-8">
          <div className="w-14 h-14 rounded-2xl bg-[#D8006C]/25 text-[#FF3B9A] flex items-center justify-center mx-auto mb-4">
            <Bookmark className="w-7 h-7" />
          </div>
          <h2 className="font-display text-2xl font-bold text-white mb-2">Your watchlist is empty</h2>
          <p className="text-sm text-zinc-400 mb-6">
            Add movies, web series, and originals to My List to keep them synced across your devices.
          </p>
          <Link
            to="/movies"
            className="inline-flex items-center px-6 py-3 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E]"
          >
            Discover Titles
          </Link>
        </div>
      )}

      {continueItems.length > 0 && (
        <div className="border-t border-white/10 pt-6 -mx-4 sm:-mx-6 lg:-mx-10">
          <ContentCarousel
            title="Continue Watching"
            items={continueItems}
            continueMap={continueMap}
            onRemoveContinue={removeContinueWatching}
            variant="landscape"
          />
        </div>
      )}
    </div>
  );
}
