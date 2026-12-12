import { Clock, Play, Trash2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { CinemaArtwork } from '../components/CinemaArtwork';
import { useApp } from '../contexts/AppContext';
import { requestImmediateFullscreen } from '../utilities/fullscreenHelper';
import { formatTimecode, getContentRoute } from '../utilities/ottLogic';

export function ViewingHistoryPage() {
  const { watchHistory, catalog, clearWatchHistory, activeProfile } = useApp();
  const navigate = useNavigate();

  return (
    <div className="pt-24 pb-16 max-w-5xl mx-auto px-4 sm:px-6 lg:px-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-semibold text-[#FF3B9A] mb-1">{activeProfile.name}</p>
          <h1 className="font-display text-3xl font-bold text-white">Viewing History</h1>
        </div>

        {watchHistory.length > 0 && (
          <button
            type="button"
            onClick={() => void clearWatchHistory()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-rose-500/20 text-xs font-semibold text-rose-300 cursor-pointer self-start"
          >
            <Trash2 className="w-4 h-4" />
            Clear Viewing History
          </button>
        )}
      </div>

      {watchHistory.length > 0 ? (
        <div className="space-y-3">
          {watchHistory.map((entry) => {
            const item = catalog.find((c) => c.id === entry.contentId);
            return (
              <div
                key={entry.id}
                className="p-4 rounded-2xl bg-[#141417] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4 min-w-0">
                  {item && (
                    <div className="w-28 aspect-video rounded-lg overflow-hidden shrink-0">
                      <CinemaArtwork
                        src={item.bannerUrl || item.posterUrl}
                        alt={item.title}
                        title={item.title}
                        palette={item.artPalette}
                        motif={item.artMotif}
                        variant="thumbnail"
                      />
                    </div>
                  )}
                  <div className="min-w-0">
                    {item ? (
                      <Link
                        to={getContentRoute(item)}
                        className="font-display text-base font-bold text-white hover:text-[#FF3B9A] truncate block"
                      >
                        {entry.title}
                      </Link>
                    ) : (
                      <p className="font-display text-base font-bold text-white truncate">{entry.title}</p>
                    )}
                    <p className="text-xs text-zinc-400 mt-1 tabular-nums">
                      Watched on {new Date(entry.watchedAt).toLocaleString()} · Position {formatTimecode(entry.watchedSeconds)} ·{' '}
                      <span className={entry.completed ? 'text-emerald-400' : 'text-[#FF3B9A]'}>
                        {entry.completed ? 'Completed' : 'In Progress'}
                      </span>
                    </p>
                  </div>
                </div>

                {item && (
                  <button
                    type="button"
                    onClick={() => {
                      void requestImmediateFullscreen(document.documentElement);
                      navigate(
                        `/watch/${item.contentType === 'web_series' || item.contentType === 'tv_show' ? 'series' : 'movie'}/${item.id}`
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-[#D8006C] text-white hover:text-[#ECEEF0] text-xs font-bold transition-colors self-start sm:self-center cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    {entry.completed ? 'Watch Again' : 'Resume'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="p-12 rounded-2xl bg-[#141417] border border-white/10 text-center">
          <Clock className="w-10 h-10 text-zinc-500 mx-auto mb-3" />
          <h2 className="font-display text-xl font-bold text-white mb-2">No viewing history yet</h2>
          <p className="text-sm text-zinc-400 mb-6">
            Titles you watch on MATINIXX will appear here so you can easily resume or rewatch them.
          </p>
          <Link
            to="/"
            className="inline-flex items-center px-5 py-2.5 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm"
          >
            Browse Home
          </Link>
        </div>
      )}
    </div>
  );
}
