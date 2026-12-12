import { ArrowLeft, ChevronLeft, ChevronRight, Play, Share2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CinemaArtwork } from '../components/CinemaArtwork';
import { ShareModal } from '../components/ShareModal';
import { useApp } from '../contexts/AppContext';
import { episodeService } from '../services/catalogService';
import { requestImmediateFullscreen } from '../utilities/fullscreenHelper';
import { formatRuntime } from '../utilities/ottLogic';

export function EpisodeDetailsPage() {
  const { slug, seasonNumber, episodeNumber } = useParams<{
    slug: string;
    seasonNumber: string;
    episodeNumber: string;
  }>();
  const navigate = useNavigate();
  const { catalog, episodes } = useApp();
  const [shareOpen, setShareOpen] = useState(false);

  const series = catalog.find((c) => c.slug === slug);
  const episode = episodes.find(
    (e) =>
      e.seriesId === series?.id &&
      e.seasonNumber === Number(seasonNumber) &&
      e.episodeNumber === Number(episodeNumber)
  );

  if (!series || !episode) {
    return (
      <div className="pt-28 pb-20 max-w-2xl mx-auto px-4 text-center">
        <h1 className="font-display text-2xl font-bold text-white mb-3">Episode Not Found</h1>
        <Link to="/web-series" className="text-[#FF3B9A] hover:underline text-sm">
          Return to Web Series
        </Link>
      </div>
    );
  }

  const prevEp = episodeService.getPreviousEpisode(episodes, episode);
  const nextEp = episodeService.getNextEpisode(episodes, episode);

  return (
    <div className="pt-24 pb-16 max-w-[1100px] mx-auto px-4 sm:px-6 lg:px-10">
      <div className="flex items-center gap-3 text-sm text-zinc-400 mb-6">
        <Link to={`/series/${series.slug}`} className="inline-flex items-center gap-1.5 hover:text-white">
          <ArrowLeft className="w-4 h-4" />
          {series.title}
        </Link>
        <span>/</span>
        <Link to={`/series/${series.slug}/season/${episode.seasonNumber}`} className="hover:text-white">
          Season {episode.seasonNumber}
        </Link>
      </div>

      <div className="relative aspect-video rounded-2xl overflow-hidden bg-[#141417] border border-white/10 mb-8">
        <CinemaArtwork
          src={episode.thumbnailUrl || series.bannerUrl}
          alt={episode.title}
          title={episode.title}
          palette={episode.artPalette}
          motif={series.artMotif}
          variant="backdrop"
          eager
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#000000] via-black/40 to-transparent flex flex-col justify-end p-6 sm:p-8">
          <p className="text-xs font-semibold text-[#FF3B9A] mb-1 tabular-nums">
            Season {episode.seasonNumber} · Episode {episode.episodeNumber} · {formatRuntime(episode.runtimeMinutes)} · {episode.videoQuality}
          </p>
          <h1 className="font-display text-2xl sm:text-4xl font-bold text-white mb-3">
            {episode.title}
          </h1>
          <p className="text-sm sm:text-base text-zinc-200 max-w-2xl mb-5">{episode.synopsis}</p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                void requestImmediateFullscreen(document.documentElement);
                navigate(`/watch/episode/${episode.id}`);
              }}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E] cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Play Episode
            </button>
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-white/10 border border-white/15 text-white text-sm font-medium hover:bg-white/15 cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              Share Episode
            </button>
          </div>
        </div>
      </div>

      {/* Previous & Next Episode Navigation */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {prevEp ? (
          <Link
            to={`/series/${series.slug}/season/${prevEp.seasonNumber}/episode/${prevEp.episodeNumber}`}
            className="p-4 rounded-xl bg-[#141417] border border-white/10 hover:border-white/25 transition-colors flex items-center gap-3"
          >
            <ChevronLeft className="w-5 h-5 text-zinc-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs text-zinc-400">Previous Episode</p>
              <p className="font-display font-semibold text-white truncate">
                S{prevEp.seasonNumber} E{prevEp.episodeNumber} · {prevEp.title}
              </p>
            </div>
          </Link>
        ) : (
          <div />
        )}

        {nextEp && (
          <Link
            to={`/series/${series.slug}/season/${nextEp.seasonNumber}/episode/${nextEp.episodeNumber}`}
            className="p-4 rounded-xl bg-[#141417] border border-white/10 hover:border-[#D8006C]/75 transition-colors flex items-center justify-between gap-3 text-right"
          >
            <div className="min-w-0 flex-1">
              <p className="text-xs text-[#FF3B9A]">Next Episode</p>
              <p className="font-display font-semibold text-white truncate">
                S{nextEp.seasonNumber} E{nextEp.episodeNumber} · {nextEp.title}
              </p>
            </div>
            <ChevronRight className="w-5 h-5 text-[#FF3B9A] shrink-0" />
          </Link>
        )}
      </div>

      <ShareModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title={`${series.title} — S${episode.seasonNumber}E${episode.episodeNumber}: ${episode.title}`}
        publicPath={`/series/${series.slug}/season/${episode.seasonNumber}/episode/${episode.episodeNumber}`}
      />
    </div>
  );
}
