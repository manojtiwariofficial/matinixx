import {
  Calendar,
  Check,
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
import { requestImmediateFullscreen } from '../utilities/fullscreenHelper';
import { formatRuntime, getSimilarContent } from '../utilities/ottLogic';

export function MovieDetailsPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { catalog, isInWatchlist, toggleWatchlist, getRating, setRating, continueWatching } = useApp();
  const [selectedVersionId, setSelectedVersionId] = useState<string>('');
  const [shareOpen, setShareOpen] = useState(false);

  const movie = useMemo(() => catalog.find((item) => item.slug === slug), [catalog, slug]);

  const similarMovies = useMemo(
    () => (movie ? getSimilarContent(movie, catalog, 8) : []),
    [movie, catalog]
  );

  const recommendedMovies = useMemo(
    () => catalog.filter((item) => item.id !== movie?.id && item.isPopular).slice(0, 8),
    [catalog, movie?.id]
  );

  if (!movie) {
    return (
      <div className="pt-28 pb-20 max-w-2xl mx-auto px-4 text-center">
        <h1 className="font-display text-3xl font-bold text-white mb-3">Title Unavailable</h1>
        <p className="text-zinc-400 mb-6">
          This title may be unpublished or restricted under the active profile’s parental controls.
        </p>
        <Link
          to="/"
          className="inline-flex items-center px-5 py-2.5 rounded-lg bg-[#D8006C] text-[#ECEEF0] font-bold text-sm"
        >
          Back to Home
        </Link>
      </div>
    );
  }

  const saved = isInWatchlist(movie.id);
  const rating = getRating(movie.id);
  const resumeEntry = continueWatching.find((c) => c.contentId === movie.id);
  const activeVersion =
    movie.versions?.find((v) => v.id === selectedVersionId) || movie.versions?.[0];

  const openFullscreenWatch = (path: string) => {
    void requestImmediateFullscreen(document.documentElement);
    navigate(path);
  };

  const handlePlay = () => {
    const qs = activeVersion ? `?version=${encodeURIComponent(activeVersion.id)}` : '';
    openFullscreenWatch(`/watch/movie/${movie.id}${qs}`);
  };

  return (
    <div className="bg-[#000000] min-h-screen">
      {/* Cinematic Feathered Hero Section inspired by reference #2 */}
      <section className="relative pt-24 pb-12 lg:pt-28 lg:pb-16 overflow-hidden">
        {/* Feathered Right-Side Backdrop */}
        <div className="absolute inset-0 lg:left-[28%] z-0">
          <CinemaArtwork
            src={movie.bannerUrl || movie.posterUrl}
            alt={`${movie.title} backdrop`}
            title={movie.title}
            palette={movie.artPalette}
            motif={movie.artMotif}
            variant="backdrop"
            eager
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#000000] via-[#000000]/75 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#000000] via-[#000000]/35 to-[#000000]/50" />
        </div>

        <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Primary Details Column */}
            <div className="lg:col-span-8">
              <p className="text-xs font-semibold tracking-wide text-[#FF3B9A] mb-2">
                {movie.isOriginal ? 'MATINIXX Original' : movie.language}
                <span className="text-zinc-500 mx-2">·</span>
                <span className="text-zinc-300">{movie.videoQuality}</span>
              </p>

              <h1 className="font-display text-3xl sm:text-5xl font-bold text-white tracking-tight leading-tight mb-3">
                {movie.title}
              </h1>

              {/* Metadata line matching reference #2 */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-zinc-300 mb-5 tabular-nums">
                <span className="inline-flex items-center gap-1.5 text-[#FF3B9A] font-medium">
                  <Calendar className="w-4 h-4" />
                  {movie.releaseDateLabel}
                </span>
                <span className="text-zinc-500" aria-hidden="true">·</span>
                <span>{formatRuntime(movie.runtimeMinutes)}</span>
                <span className="text-zinc-500" aria-hidden="true">·</span>
                <span>{movie.genres.join(', ')}</span>
                <span className="text-zinc-500" aria-hidden="true">·</span>
                <span className="text-white font-medium">{movie.certification}</span>
                {movie.imdbRating && (
                  <>
                    <span className="text-zinc-500" aria-hidden="true">·</span>
                    <span>IMDb {movie.imdbRating.toFixed(1)}</span>
                  </>
                )}
                <span className="text-zinc-500" aria-hidden="true">·</span>
                <span>MATINIXX {movie.matinixxRating.toFixed(1)}</span>
              </div>

              <p className="text-sm sm:text-base text-zinc-200 leading-relaxed max-w-2xl mb-6">
                {movie.description}
              </p>

              {/* Structured Credits Table matching reference #2 */}
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 text-sm max-w-2xl mb-7">
                <div className="flex gap-4">
                  <dt className="text-zinc-400 w-28 shrink-0">Director</dt>
                  <dd className="text-zinc-100 font-medium">{movie.crew.director}</dd>
                </div>
                <div className="flex gap-4">
                  <dt className="text-zinc-400 w-28 shrink-0">Writers</dt>
                  <dd className="text-zinc-100">{movie.crew.writer}</dd>
                </div>
                <div className="flex gap-4">
                  <dt className="text-zinc-400 w-28 shrink-0">Producer</dt>
                  <dd className="text-zinc-100">{movie.crew.producer}</dd>
                </div>
                <div className="flex gap-4">
                  <dt className="text-zinc-400 w-28 shrink-0">Cinematography</dt>
                  <dd className="text-zinc-100">{movie.crew.cinematographer}</dd>
                </div>
                <div className="flex gap-4">
                  <dt className="text-zinc-400 w-28 shrink-0">Audio</dt>
                  <dd className="text-zinc-100">{movie.audioLanguages.join(', ')}</dd>
                </div>
                <div className="flex gap-4">
                  <dt className="text-zinc-400 w-28 shrink-0">Subtitles</dt>
                  <dd className="text-zinc-100">{movie.subtitleLanguages.join(', ')}</dd>
                </div>
              </dl>

              {/* Multiple Video Versions / Language Selector */}
              {movie.versions && movie.versions.length > 0 && (
                <div className="mb-7">
                  <p className="text-xs font-medium text-zinc-400 mb-2">Playback Edition</p>
                  <div className="flex flex-wrap gap-2">
                    {movie.versions.map((ver) => {
                      const active = activeVersion?.id === ver.id;
                      return (
                        <button
                          key={ver.id}
                          type="button"
                          onClick={() => setSelectedVersionId(ver.id)}
                          className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-white/15 border-[#D8006C] text-white'
                              : 'bg-white/[0.04] border-white/10 text-zinc-300 hover:bg-white/10'
                          }`}
                        >
                          {ver.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Action Controls matching reference #2 square icon actions + Play CTA */}
              <div className="flex flex-wrap items-start gap-3 sm:gap-4">
                <button
                  type="button"
                  data-tv-initial="true"
                  data-tv-focusable="true"
                  onClick={handlePlay}
                  className="inline-flex items-center justify-center gap-2.5 px-7 h-14 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E] transition-colors cursor-pointer"
                >
                  <Play className="w-5 h-5 fill-current" />
                  {resumeEntry ? `Resume (${resumeEntry.completionPercent}%)` : 'Play Movie'}
                </button>

                <button
                  type="button"
                  onClick={() => openFullscreenWatch(`/watch/trailer/${movie.id}`)}
                  className="flex flex-col items-center gap-1.5 group cursor-pointer"
                >
                  <span className="w-20 h-14 rounded-xl bg-white text-[#000000] group-hover:bg-zinc-200 flex items-center justify-center transition-colors">
                    <Film className="w-5 h-5" />
                  </span>
                  <span className="text-xs font-medium text-zinc-200">Watch Trailer</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleWatchlist(movie)}
                  aria-label={saved ? 'Remove from My List' : 'Add to My List'}
                  className="flex flex-col items-center gap-1.5 group cursor-pointer"
                >
                  <span
                    className={`w-16 h-14 rounded-xl border flex items-center justify-center transition-colors ${
                      saved
                        ? 'bg-[#D8006C]/30 border-[#D8006C] text-[#FF3B9A]'
                        : 'bg-white/[0.08] border-white/15 text-white group-hover:bg-white/15'
                    }`}
                  >
                    {saved ? <Check className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
                  </span>
                  <span className="text-xs text-zinc-300">{saved ? 'In My List' : 'My List'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setRating(movie.id, 'like')}
                  aria-label="Like movie"
                  aria-pressed={rating === 'like'}
                  className="flex flex-col items-center gap-1.5 group cursor-pointer"
                >
                  <span
                    className={`w-14 h-14 rounded-xl border flex items-center justify-center transition-colors ${
                      rating === 'like'
                        ? 'bg-[#D8006C] border-[#D8006C] text-[#ECEEF0]'
                        : 'bg-white/[0.08] border-white/15 text-white group-hover:bg-white/15'
                    }`}
                  >
                    <ThumbsUp className="w-4 h-4" />
                  </span>
                  <span className="text-xs text-zinc-300">Like</span>
                </button>

                <button
                  type="button"
                  onClick={() => setRating(movie.id, 'dislike')}
                  aria-label="Dislike movie"
                  aria-pressed={rating === 'dislike'}
                  className="flex flex-col items-center gap-1.5 group cursor-pointer"
                >
                  <span
                    className={`w-14 h-14 rounded-xl border flex items-center justify-center transition-colors ${
                      rating === 'dislike'
                        ? 'bg-rose-500 border-rose-500 text-white'
                        : 'bg-white/[0.08] border-white/15 text-white group-hover:bg-white/15'
                    }`}
                  >
                    <ThumbsDown className="w-4 h-4" />
                  </span>
                  <span className="text-xs text-zinc-300">Dislike</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShareOpen(true)}
                  aria-label={`Share ${movie.title}`}
                  className="flex flex-col items-center gap-1.5 group cursor-pointer"
                >
                  <span className="w-14 h-14 rounded-xl bg-white/[0.08] border border-white/15 text-white group-hover:bg-white/15 flex items-center justify-center transition-colors">
                    <Share2 className="w-4 h-4" />
                  </span>
                  <span className="text-xs text-zinc-300">Share</span>
                </button>
              </div>
            </div>

            {/* Poster Thumbnail Card on Desktop Right */}
            <div className="hidden lg:block lg:col-span-4 lg:justify-self-end">
              <div className="w-60 aspect-[2/3] rounded-2xl overflow-hidden border border-white/15 shadow-2xl bg-[#141417]">
                <CinemaArtwork
                  src={movie.posterUrl}
                  alt={`${movie.title} theatrical poster`}
                  title={movie.title}
                  subtitle={String(movie.releaseYear)}
                  palette={movie.artPalette}
                  motif={movie.artMotif}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Circular Cast Portrait Row matching reference #2 */}
      {movie.cast.length > 0 && (
        <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-8 border-t border-white/[0.06]">
          <h2 className="font-display text-xl font-bold text-white mb-6">Cast</h2>
          <div className="flex gap-6 overflow-x-auto no-scrollbar pb-2">
            {movie.cast.map((member) => (
              <Link
                key={member.id}
                to={`/search?q=${encodeURIComponent(member.name)}`}
                className="shrink-0 w-32 text-center group"
              >
                <div
                  className="w-28 h-28 mx-auto rounded-full flex items-center justify-center font-display text-2xl font-bold text-white border-2 border-white/15 group-hover:border-[#D8006C] transition-colors mb-3 shadow-lg"
                  style={{
                    background: `radial-gradient(circle at 30% 25%, ${member.avatarColor}, #141417 90%)`,
                  }}
                >
                  {member.initials}
                </div>
                <p className="text-sm font-semibold text-white group-hover:text-[#FF3B9A] transition-colors truncate">
                  {member.name}
                </p>
                <p className="text-xs text-zinc-400 truncate mt-0.5">{member.character}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Trailers & Official Promotional Videos */}
      {movie.promos && movie.promos.length > 0 && (
        <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-8 border-t border-white/[0.06]">
          <h2 className="font-display text-xl font-bold text-white mb-5">
            Trailers & Official Promos
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {movie.promos.map((promo) => (
              <button
                key={promo.id}
                type="button"
                onClick={() => openFullscreenWatch(`/watch/trailer/${movie.id}?promo=${encodeURIComponent(promo.id)}`)}
                className="group text-left rounded-xl overflow-hidden bg-[#141417] border border-white/10 hover:border-[#D8006C]/75 transition-colors cursor-pointer"
              >
                <div className="relative aspect-video overflow-hidden">
                  <CinemaArtwork
                    src={movie.bannerUrl || movie.posterUrl}
                    alt={promo.title}
                    title={promo.title}
                    palette={movie.artPalette}
                    motif={movie.artMotif}
                    variant="thumbnail"
                  />
                  <div className="absolute inset-0 bg-black/45 group-hover:bg-black/25 transition-colors flex items-center justify-center">
                    <span className="w-12 h-12 rounded-full bg-[#D8006C] text-[#ECEEF0] flex items-center justify-center shadow-lg">
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    </span>
                  </div>
                </div>
                <div className="p-3.5">
                  <p className="font-display font-semibold text-sm text-white group-hover:text-[#FF3B9A] transition-colors">
                    {promo.title}
                  </p>
                  <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                    {promo.type === 'trailer' ? 'Official Trailer' : 'Behind the Scenes'} · {promo.durationLabel}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* More Like This & Recommended Movies */}
      <div className="border-t border-white/[0.06] pt-4">
        <ContentCarousel title="More Like This" items={similarMovies} />
        <ContentCarousel title="Recommended Movies" items={recommendedMovies} />
      </div>

      <ShareModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title={movie.title}
        publicPath={`/movie/${movie.slug}`}
        description={movie.description}
      />
    </div>
  );
}
