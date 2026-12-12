import { ArrowLeft, Play } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CinemaArtwork } from '../components/CinemaArtwork';
import { useApp } from '../contexts/AppContext';
import { episodeService, seriesService } from '../services/catalogService';
import { requestImmediateFullscreen } from '../utilities/fullscreenHelper';
import { formatRuntime } from '../utilities/ottLogic';

export function SeasonDetailsPage() {
  const { slug, seasonNumber } = useParams<{ slug: string; seasonNumber: string }>();
  const navigate = useNavigate();
  const { catalog, seasons, episodes } = useApp();

  const series = catalog.find((c) => c.slug === slug);
  const seasonNum = Number(seasonNumber) || 1;
  const seriesSeasons = series ? seriesService.getSeasons(seasons, series.id) : [];
  const season = seriesSeasons.find((s) => s.seasonNumber === seasonNum);
  const seasonEpisodes = season ? episodeService.getBySeason(episodes, season.id) : [];

  if (!series || !season) {
    return (
      <div className="pt-28 pb-20 max-w-2xl mx-auto px-4 text-center">
        <h1 className="font-display text-2xl font-bold text-white mb-3">Season Not Found</h1>
        <Link to="/web-series" className="text-[#FF3B9A] hover:underline text-sm">
          Return to Web Series
        </Link>
      </div>
    );
  }

  return (
    <div className="pt-24 pb-16 max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-10">
      <Link
        to={`/series/${series.slug}`}
        className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to {series.title}
      </Link>

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-white/10 mb-8">
        <div>
          <p className="text-xs font-semibold text-[#FF3B9A] mb-1">
            {series.title} · {season.releaseYear}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">{season.title}</h1>
          <p className="text-sm text-zinc-400 mt-2 max-w-2xl">{season.synopsis}</p>
        </div>

        <div className="flex gap-2 flex-wrap">
          {seriesSeasons.map((s) => (
            <Link
              key={s.id}
              to={`/series/${series.slug}/season/${s.seasonNumber}`}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                s.seasonNumber === season.seasonNumber
                  ? 'bg-[#D8006C] text-[#ECEEF0]'
                  : 'bg-white/10 text-zinc-300 hover:bg-white/15'
              }`}
            >
              Season {s.seasonNumber}
            </Link>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {seasonEpisodes.map((ep) => (
          <article
            key={ep.id}
            className="rounded-2xl overflow-hidden bg-[#141417] border border-white/10 flex flex-col"
          >
            <div className="relative aspect-video">
              <CinemaArtwork
                src={ep.thumbnailUrl}
                alt={ep.title}
                title={`E${ep.episodeNumber} · ${ep.title}`}
                palette={ep.artPalette}
                motif={series.artMotif}
                variant="thumbnail"
              />
              <button
                type="button"
                onClick={() => {
                  void requestImmediateFullscreen(document.documentElement);
                  navigate(`/watch/episode/${ep.id}`);
                }}
                aria-label={`Play ${ep.title}`}
                className="absolute inset-0 bg-black/35 hover:bg-black/20 flex items-center justify-center transition-colors cursor-pointer"
              >
                <span className="w-12 h-12 rounded-full bg-[#D8006C] text-[#ECEEF0] flex items-center justify-center">
                  <Play className="w-5 h-5 fill-current ml-0.5" />
                </span>
              </button>
            </div>
            <div className="p-4 flex-1 flex flex-col justify-between">
              <div>
                <p className="text-xs text-[#FF3B9A] font-medium tabular-nums">
                  Episode {ep.episodeNumber} · {formatRuntime(ep.runtimeMinutes)} · {ep.videoQuality}
                </p>
                <Link
                  to={`/series/${series.slug}/season/${ep.seasonNumber}/episode/${ep.episodeNumber}`}
                  className="font-display text-lg font-bold text-white hover:text-[#FF3B9A] block mt-1"
                >
                  {ep.title}
                </Link>
                <p className="text-sm text-zinc-400 mt-1.5">{ep.synopsis}</p>
              </div>
              <div className="mt-4 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    void requestImmediateFullscreen(document.documentElement);
                    navigate(`/watch/episode/${ep.id}`);
                  }}
                  className="px-4 py-2 rounded-lg bg-[#D8006C] text-[#ECEEF0] text-xs font-bold hover:bg-[#F20A7E] cursor-pointer"
                >
                  Watch Episode
                </button>
                <Link
                  to={`/series/${series.slug}/season/${ep.seasonNumber}/episode/${ep.episodeNumber}`}
                  className="text-xs text-zinc-300 hover:text-white"
                >
                  Episode details
                </Link>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
