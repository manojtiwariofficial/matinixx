import {
  Calendar,
  Check,
  ChevronRight,
  Film,
  Play,
  Plus,
  Share2,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CinemaArtwork } from '../components/CinemaArtwork';
import { ContentCarousel } from '../components/ContentCarousel';
import { ShareModal } from '../components/ShareModal';
import { useApp } from '../contexts/AppContext';
import { episodeService, seriesService } from '../services/catalogService';
import { requestImmediateFullscreen } from '../utilities/fullscreenHelper';
import { formatRuntime, getSimilarContent } from '../utilities/ottLogic';

export function SeriesDetailsPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const {
    catalog,
    seasons,
    episodes,
    isInWatchlist,
    toggleWatchlist,
    getRating,
    setRating,
    continueWatching,
    watchHistory,
  } = useApp();

  const series = useMemo(() => catalog.find((item) => item.slug === slug), [catalog, slug]);

  const seriesSeasons = useMemo(
    () => (series ? seriesService.getSeasons(seasons, series.id) : []),
    [seasons, series]
  );

  const [selectedSeasonNum, setSelectedSeasonNum] = useState<number>(1);
  const [shareOpen, setShareOpen] = useState(false);

  const activeSeason =
    seriesSeasons.find((s) => s.seasonNumber === selectedSeasonNum) || seriesSeasons[0];

  const seasonEpisodes = useMemo(
    () => (activeSeason ? episodeService.getBySeason(episodes, activeSeason.id) : []),
    [episodes, activeSeason]
  );

  const similarTitles = useMemo(
    () => (series ? getSimilarContent(series, catalog, 8) : []),
    [series, catalog]
  );

  if (!series) {
    return (
      <div className="pt-28 pb-20 max-w-2xl mx-auto px-4 text-center">
        <h1 className="font-display text-3xl font-bold text-white mb-3">Series Not Found</h1>
        <p className="text-zinc-400 mb-6">
          This series may not be published or is filtered by the current profile’s content settings.
        </p>
        <Link
          to="/web-series"
          className="inline-flex items-center px-5 py-2.5 rounded-lg bg-[#D8006C] text-[#ECEEF0] font-bold text-sm"
        >
          Browse Web Series
        </Link>
      </div>
    );
  }

  const saved = isInWatchlist(series.id);
  const rating = getRating(series.id);
  const resumeEntry = continueWatching.find((c) => c.contentId === series.id);
  const resumeEp = resumeEntry?.episodeId
    ? episodes.find((e) => e.id === resumeEntry.episodeId)
    : seasonEpisodes[0];

  const openFullscreenWatch = (path: string) => {
    void requestImmediateFullscreen(document.documentElement);
    navigate(path);
  };

  const handlePrimaryPlay = () => {
    if (resumeEp) {
      openFullscreenWatch(`/watch/episode/${resumeEp.id}`);
    } else {
      openFullscreenWatch(`/watch/series/${series.id}`);
    }
  };

  return (
    <div className="bg-[#000000] min-h-screen">
      {/* Feathered Series Hero */}
      <section className="relative pt-24 pb-12 lg:pt-28 lg:pb-14 overflow-hidden">
        <div className="absolute inset-0 lg:left-[28%] z-0">
          <CinemaArtwork
            src={series.bannerUrl || series.posterUrl}
            alt={`${series.title} backdrop`}
            title={series.title}
            palette={series.artPalette}
            motif={series.artMotif}
            variant="backdrop"
            eager
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#000000] via-[#000000]/75 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#000000] via-[#000000]/35 to-[#000000]/50" />
        </div>

        <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold tracking-wide text-[#FF3B9A] mb-2">
              {series.isOriginal ? 'MATINIXX Original Series' : 'Web Series'}
              <span className="text-zinc-500 mx-2">·</span>
              <span className="text-zinc-300">
                {seriesSeasons.length} {seriesSeasons.length === 1 ? 'Season' : 'Seasons'}
              </span>
            </p>

            <h1 className="font-display text-3xl sm:text-5xl font-bold text-white tracking-tight mb-3">
              {series.title}
            </h1>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-zinc-300 mb-5 tabular-nums">
              <span className="inline-flex items-center gap-1.5 text-[#FF3B9A] font-medium">
                <Calendar className="w-4 h-4" />
                {series.releaseDateLabel}
              </span>
              <span className="text-zinc-500">·</span>
              <span>{series.genres.join(', ')}</span>
              <span className="text-zinc-500">·</span>
              <span>{series.language}</span>
              <span className="text-zinc-500">·</span>
              <span className="text-white font-medium">{series.certification}</span>
              {series.imdbRating && (
                <>
                  <span className="text-zinc-500">·</span>
                  <span>IMDb {series.imdbRating.toFixed(1)}</span>
                </>
              )}
            </div>

            <p className="text-sm sm:text-base text-zinc-200 leading-relaxed mb-6">
              {series.description}
            </p>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 text-sm mb-7">
              <div className="flex gap-4">
                <dt className="text-zinc-400 w-24 shrink-0">Creator</dt>
                <dd className="text-zinc-100 font-medium">{series.crew.director}</dd>
              </div>
              <div className="flex gap-4">
                <dt className="text-zinc-400 w-24 shrink-0">Writers</dt>
                <dd className="text-zinc-100">{series.crew.writer}</dd>
              </div>
              <div className="flex gap-4">
                <dt className="text-zinc-400 w-24 shrink-0">Audio</dt>
                <dd className="text-zinc-100">{series.audioLanguages.join(', ')}</dd>
              </div>
              <div className="flex gap-4">
                <dt className="text-zinc-400 w-24 shrink-0">Subtitles</dt>
                <dd className="text-zinc-100">{series.subtitleLanguages.join(', ')}</dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-tv-initial="true"
                data-tv-focusable="true"
                onClick={handlePrimaryPlay}
                className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E] transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                {resumeEntry && resumeEp
                  ? `Continue S${resumeEp.seasonNumber} E${resumeEp.episodeNumber}`
                  : 'Watch S1 E1'}
              </button>

              <button
                type="button"
                onClick={() => openFullscreenWatch(`/watch/trailer/${series.id}`)}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-white/10 border border-white/15 text-white font-semibold text-sm hover:bg-white/15 transition-colors cursor-pointer"
              >
                <Film className="w-4 h-4" />
                Trailer
              </button>

              <button
                type="button"
                onClick={() => toggleWatchlist(series)}
                className={`inline-flex items-center gap-2 px-4 py-3.5 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                  saved
                    ? 'bg-white text-[#000000] border-white'
                    : 'bg-white/10 border-white/15 text-white hover:bg-white/15'
                }`}
              >
                {saved ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                {saved ? 'In My List' : 'My List'}
              </button>

              <button
                type="button"
                onClick={() => setRating(series.id, 'like')}
                aria-label="Like series"
                className={`p-3.5 rounded-xl border transition-colors cursor-pointer ${
                  rating === 'like'
                    ? 'bg-[#D8006C] border-[#D8006C] text-[#ECEEF0]'
                    : 'bg-white/10 border-white/15 text-white hover:bg-white/15'
                }`}
              >
                <ThumbsUp className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setRating(series.id, 'dislike')}
                aria-label="Dislike series"
                className={`p-3.5 rounded-xl border transition-colors cursor-pointer ${
                  rating === 'dislike'
                    ? 'bg-rose-500 border-rose-500 text-white'
                    : 'bg-white/10 border-white/15 text-white hover:bg-white/15'
                }`}
              >
                <ThumbsDown className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setShareOpen(true)}
                aria-label={`Share ${series.title}`}
                className="p-3.5 rounded-xl bg-white/10 border border-white/15 text-white hover:bg-white/15 transition-colors cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Seasons & Episodes Section */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-8 border-t border-white/[0.06]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">Episodes</h2>
            {activeSeason && (
              <p className="text-sm text-zinc-400 mt-1">{activeSeason.synopsis}</p>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {seriesSeasons.map((season) => {
              const active = activeSeason?.id === season.id;
              return (
                <button
                  key={season.id}
                  type="button"
                  onClick={() => setSelectedSeasonNum(season.seasonNumber)}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#D8006C] text-[#ECEEF0]'
                      : 'bg-white/[0.06] text-zinc-300 hover:bg-white/15 hover:text-white'
                  }`}
                >
                  Season {season.seasonNumber}
                </button>
              );
            })}
            {activeSeason && (
              <Link
                to={`/series/${series.slug}/season/${activeSeason.seasonNumber}`}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-zinc-400 hover:text-[#FF3B9A] transition-colors"
              >
                Season page
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        </div>

        <div className="space-y-4">
          {seasonEpisodes.map((ep) => {
            const epProgress = continueWatching.find((c) => c.episodeId === ep.id);
            const isWatched = watchHistory.some((h) => h.contentId === series.id && h.completed);
            return (
              <article
                key={ep.id}
                className="group grid grid-cols-1 md:grid-cols-12 gap-4 items-center p-3.5 rounded-2xl bg-[#141417] border border-white/[0.07] hover:border-white/20 transition-colors"
              >
                <div className="md:col-span-3 relative aspect-video rounded-xl overflow-hidden bg-[#181820]">
                  <CinemaArtwork
                    src={ep.thumbnailUrl}
                    alt={`Episode ${ep.episodeNumber}: ${ep.title}`}
                    title={`E${ep.episodeNumber} · ${ep.title}`}
                    palette={ep.artPalette}
                    motif={series.artMotif}
                    variant="thumbnail"
                  />
                  <button
                    type="button"
                    onClick={() => openFullscreenWatch(`/watch/episode/${ep.id}`)}
                    aria-label={`Play Episode ${ep.episodeNumber} ${ep.title}`}
                    className="absolute inset-0 bg-black/35 group-hover:bg-black/20 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <span className="w-11 h-11 rounded-full bg-[#D8006C] text-[#ECEEF0] flex items-center justify-center shadow-lg">
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    </span>
                  </button>
                  {epProgress && (
                    <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
                      <div
                        className="h-full bg-[#D8006C]"
                        style={{ width: `${Math.max(5, epProgress.completionPercent)}%` }}
                      />
                    </div>
                  )}
                </div>

                <div className="md:col-span-7 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 mb-1 tabular-nums">
                    <span className="font-semibold text-[#FF3B9A]">
                      S{ep.seasonNumber} · Episode {ep.episodeNumber}
                    </span>
                    <span>·</span>
                    <span>{formatRuntime(ep.runtimeMinutes)}</span>
                    <span>·</span>
                    <span>{ep.videoQuality}</span>
                    {epProgress ? (
                      <>
                        <span>·</span>
                        <span className="text-zinc-200">{epProgress.completionPercent}% watched</span>
                      </>
                    ) : isWatched ? (
                      <>
                        <span>·</span>
                        <span className="text-emerald-400">Watched</span>
                      </>
                    ) : null}
                  </div>
                  <Link
                    to={`/series/${series.slug}/season/${ep.seasonNumber}/episode/${ep.episodeNumber}`}
                    className="font-display text-lg font-bold text-white hover:text-[#FF3B9A] transition-colors block truncate"
                  >
                    {ep.title}
                  </Link>
                  <p className="text-sm text-zinc-400 line-clamp-2 mt-1 leading-relaxed">
                    {ep.synopsis}
                  </p>
                </div>

                <div className="md:col-span-2 flex md:justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => openFullscreenWatch(`/watch/episode/${ep.id}`)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-white/10 hover:bg-[#D8006C] text-white hover:text-[#ECEEF0] text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    {epProgress ? 'Resume' : 'Watch'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Cast Section */}
      {series.cast.length > 0 && (
        <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-8 border-t border-white/[0.06]">
          <h2 className="font-display text-xl font-bold text-white mb-6">Cast</h2>
          <div className="flex gap-6 overflow-x-auto no-scrollbar pb-2">
            {series.cast.map((member) => (
              <Link
                key={member.id}
                to={`/search?q=${encodeURIComponent(member.name)}`}
                className="shrink-0 w-32 text-center group"
              >
                <div
                  className="w-24 h-24 mx-auto rounded-full flex items-center justify-center font-display text-xl font-bold text-white border-2 border-white/15 group-hover:border-[#D8006C] transition-colors mb-2.5"
                  style={{
                    background: `radial-gradient(circle at 30% 25%, ${member.avatarColor}, #141417 90%)`,
                  }}
                >
                  {member.initials}
                </div>
                <p className="text-sm font-semibold text-white group-hover:text-[#FF3B9A] truncate">
                  {member.name}
                </p>
                <p className="text-xs text-zinc-400 truncate">{member.character}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="border-t border-white/[0.06] pt-4">
        <ContentCarousel title="More Like This" items={similarTitles} />
      </div>

      <ShareModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title={series.title}
        publicPath={`/series/${series.slug}`}
        description={series.description}
      />
    </div>
  );
}
