import { Check, Info, Play, Plus, X } from 'lucide-react';
import { memo, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../contexts/AppContext';
import type { ContentItem, ContinueWatchingEntry } from '../types/ott';
import { buildHeroStagingRoute } from '../utilities/heroPreviewLogic';
import type { OttCardVariant } from '../utilities/ottCardStandards';
import { formatRuntime, formatTimecode, getContentRoute } from '../utilities/ottLogic';
import { CinemaArtwork } from './CinemaArtwork';

interface MovieCardProps {
  item: ContentItem;
  continueEntry?: ContinueWatchingEntry;
  onRemoveContinue?: (contentId: string) => void;
  variant?: OttCardVariant;
  rank?: number;
  onPreviewSelect?: (item: ContentItem) => void;
  onLoadToHero?: (item: ContentItem, continueEntry?: ContinueWatchingEntry) => void;
  isHeroPreviewActive?: boolean;
  fullWidth?: boolean;
}

/**
 * Iconic Netflix-style large outlined vector numeral (1–10)
 * styled in obsidian fill with Chrome Silver + MATINIXX Magenta rim highlight.
 */
function TopTenRankNumeral({ rank }: { rank: number }) {
  const isDoubleDigit = rank >= 10;
  return (
    <div
      aria-hidden="true"
      className={`relative z-0 shrink-0 self-end select-none pointer-events-none leading-none ${
        isDoubleDigit
          ? 'w-[104px] sm:w-[118px] lg:w-[130px] -mr-6 sm:-mr-7'
          : 'w-[72px] sm:w-[84px] lg:w-[92px] -mr-5 sm:-mr-6'
      }`}
    >
      <svg
        viewBox={isDoubleDigit ? '0 0 164 176' : '0 0 108 176'}
        className="w-full h-[186px] sm:h-[212px] lg:h-[234px] overflow-visible drop-shadow-[0_6px_18px_rgba(0,0,0,0.92)]"
      >
        <defs>
          <linearGradient id={`top10-stroke-${rank}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ECEEF0" />
            <stop offset="58%" stopColor="#B8BEC6" />
            <stop offset="100%" stopColor="#D8006C" />
          </linearGradient>
        </defs>
        <text
          x={isDoubleDigit ? '2' : '6'}
          y="164"
          fill="#050507"
          stroke={`url(#top10-stroke-${rank})`}
          strokeWidth="5.5"
          strokeLinejoin="round"
          fontFamily="Outfit, ui-sans-serif, system-ui, sans-serif"
          fontWeight="900"
          fontSize={isDoubleDigit ? '156' : '184'}
          letterSpacing={isDoubleDigit ? '-14' : '0'}
        >
          {rank}
        </text>
      </svg>
    </div>
  );
}

const CARD_WIDTH_CLASSES: Record<OttCardVariant, string> = {
  landscape: 'w-[256px] sm:w-[296px] lg:w-[320px]',
  poster: 'w-[156px] sm:w-[178px] lg:w-[196px]',
  square: 'w-[168px] sm:w-[192px] lg:w-[210px]',
  short: 'w-[148px] sm:w-[168px] lg:w-[184px]',
  top10: 'w-[144px] sm:w-[162px] lg:w-[176px]',
};

const CARD_ASPECT_CLASSES: Record<OttCardVariant, string> = {
  landscape: 'aspect-video',
  poster: 'aspect-[2/3]',
  square: 'aspect-square',
  short: 'aspect-[9/16]',
  top10: 'aspect-[2/3]',
};

export const MovieCard = memo(function MovieCard({
  item,
  continueEntry,
  onRemoveContinue,
  variant = 'landscape',
  rank,
  onPreviewSelect,
  onLoadToHero,
  isHeroPreviewActive = false,
  fullWidth = false,
}: MovieCardProps) {
  const navigate = useNavigate();
  const { isInWatchlist, toggleWatchlist, continueWatching } = useApp();
  const hoverTimerRef = useRef<number | null>(null);
  const saved = isInWatchlist(item.id);
  const detailsRoute = getContentRoute(item);
  const activeContinueEntry = continueEntry ?? continueWatching.find((c) => c.contentId === item.id);
  const effectiveVariant: OttCardVariant = continueEntry ? 'landscape' : variant;
  const isTop10 = effectiveVariant === 'top10' && typeof rank === 'number';
  const isShort = effectiveVariant === 'short';
  const isLandscape = effectiveVariant === 'landscape';
  const isSquare = effectiveVariant === 'square';

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current !== null) {
        window.clearTimeout(hoverTimerRef.current);
      }
    };
  }, []);

  const handleMouseEnter = () => {
    if (!onPreviewSelect) return;
    if (hoverTimerRef.current !== null) window.clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = window.setTimeout(() => {
      onPreviewSelect(item);
    }, 160);
  };

  const handleMouseLeave = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  };

  const handleFocusTrigger = () => {
    if (onPreviewSelect) {
      onPreviewSelect(item);
    }
  };

  // Never play directly from a dashboard card — always stage the title in the Hero first
  const handleStageInHero = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (onLoadToHero) {
      onLoadToHero(item, activeContinueEntry);
    } else {
      navigate(buildHeroStagingRoute(item.id));
    }
  };

  const artworkSrc = isLandscape ? item.bannerUrl || item.posterUrl : item.posterUrl || item.bannerUrl;
  // Safe-zone focal positioning: keep faces & key subjects centered in the center 80% safe zone
  const focalClass = isLandscape ? 'object-center' : 'object-[50%_20%]';

  const cardBody = (
    <div className={`relative shrink-0 ${fullWidth ? 'w-full' : CARD_WIDTH_CLASSES[effectiveVariant]}`}>
      <div
        className={`relative overflow-hidden rounded-xl bg-[#0D0D0F] border transition-transform duration-200 ease-out group-hover:scale-[1.03] group-focus-within:scale-[1.03] group-focus-within:ring-2 group-focus-within:ring-[#D8006C] ${
          isHeroPreviewActive
            ? 'border-[#D8006C] ring-2 ring-[#D8006C]'
            : 'border-[#B8BEC6]/12'
        } ${CARD_ASPECT_CLASSES[effectiveVariant]}`}
      >
        {isShort || onLoadToHero ? (
          <button
            type="button"
            onClick={handleStageInHero}
            data-tv-focusable="true"
            className="block w-full h-full text-left focus:outline-none cursor-pointer"
            aria-label={`Load ${item.title} in Hero`}
          >
            <CinemaArtwork
              src={artworkSrc}
              alt={`${item.title} artwork`}
              title={item.title}
              subtitle={`${item.releaseYear} · ${item.genres[0] || item.language}`}
              palette={item.artPalette}
              motif={item.artMotif}
              variant={isShort ? 'backdrop' : isLandscape ? 'thumbnail' : 'poster'}
              className={focalClass}
            />
          </button>
        ) : (
          <Link
            to={detailsRoute}
            data-tv-focusable="true"
            className="block w-full h-full focus:outline-none"
            aria-label={`Open details for ${item.title}`}
          >
            <CinemaArtwork
              src={artworkSrc}
              alt={`${item.title} artwork`}
              title={item.title}
              subtitle={`${item.releaseYear} · ${item.genres[0] || item.language}`}
              palette={item.artPalette}
              motif={item.artMotif}
              variant={isLandscape ? 'thumbnail' : 'poster'}
              className={focalClass}
            />
          </Link>
        )}

        {/* Safe-zone inset top badge (kept inside safe margin so rounded corners never crop) */}
        {isTop10 && rank && (
          <div className="pointer-events-none absolute top-2.5 right-2.5 z-10 px-2 py-0.5 rounded bg-[#D8006C] text-[10px] font-bold tracking-wider uppercase text-[#ECEEF0] shadow-md">
            Top {rank}
          </div>
        )}
        {!isTop10 && isShort && (
          <div className="pointer-events-none absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/75 border border-[#D8006C]/60 text-[10px] font-semibold text-[#ECEEF0]">
            <Play className="w-2.5 h-2.5 fill-current text-[#FF3B9A]" />
            Preview
          </div>
        )}
        {!isTop10 && !isShort && isSquare && item.contentType === 'music_video' && (
          <div className="pointer-events-none absolute top-2.5 right-2.5 z-10 px-2 py-0.5 rounded bg-black/75 border border-[#B8BEC6]/20 text-[10px] font-semibold text-[#FF3B9A]">
            Music
          </div>
        )}

        {/* Continue Watching safe-zone inset progress bar */}
        {continueEntry && (
          <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/95 via-black/55 to-transparent pt-6 px-3.5 pb-3">
            <div className="flex items-center justify-between text-[11px] text-[#B8BEC6] mb-1.5 tabular-nums">
              <span>{continueEntry.completionPercent}% watched</span>
              <span>{formatTimecode(continueEntry.positionSeconds)}</span>
            </div>
            <div className="h-1 w-full bg-white/20 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#D8006C] rounded-full"
                style={{ width: `${Math.max(4, continueEntry.completionPercent)}%` }}
              />
            </div>
          </div>
        )}

        {/* Vertical 9:16 Short persistent bottom caption (safe-zone padded) */}
        {isShort && !continueEntry && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/95 via-black/60 to-transparent pt-10 px-3 pb-3 group-hover:opacity-0 transition-opacity duration-200">
            <p className="font-display font-bold text-[#ECEEF0] text-xs sm:text-sm leading-tight line-clamp-2">
              {item.title}
            </p>
            <p className="text-[11px] text-[#FF3B9A] font-medium mt-0.5 truncate">
              Trailer · {item.language}
            </p>
          </div>
        )}

        {/* Remove from Continue Watching button */}
        {continueEntry && onRemoveContinue && (
          <button
            type="button"
            data-tv-focusable="true"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onRemoveContinue(item.id);
            }}
            aria-label={`Remove ${item.title} from Continue Watching`}
            className="absolute top-2.5 right-2.5 z-30 p-1.5 rounded-full bg-black/75 text-[#B8BEC6] hover:text-[#ECEEF0] hover:bg-black transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Hover / focus expanded cinema info overlay (safe-zone inset padding; skipped in TV D-pad so focus glides cleanly card-to-card) */}
        <div
          data-tv-skip-subtree="true"
          className="pointer-events-none group-hover:pointer-events-auto group-focus-within:pointer-events-auto opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-200 absolute inset-0 z-20 bg-gradient-to-t from-[#000000] via-[#000000]/85 to-[#000000]/20 p-3.5 flex flex-col justify-end"
        >
          <p className="text-[11px] text-[#FF3B9A] font-semibold mb-0.5 tabular-nums truncate">
            {item.imdbRating ? `IMDb ${item.imdbRating.toFixed(1)}` : `MATINIXX ${item.matinixxRating.toFixed(1)}`}
            <span className="text-[#B8BEC6]/40 mx-1">·</span>
            <span className="text-[#B8BEC6]">{item.videoQuality}</span>
          </p>
          <h3 className="font-display font-bold text-[#ECEEF0] text-xs sm:text-sm leading-snug line-clamp-1 mb-1">
            {item.title}
          </h3>
          {isLandscape && (
            <p className="text-[11px] text-[#B8BEC6]/85 line-clamp-2 mb-2.5 leading-relaxed">
              {item.description}
            </p>
          )}
          <div className="flex items-center gap-1.5 mt-1">
            <button
              type="button"
              onClick={handleStageInHero}
              data-tv-focusable="true"
              data-card-play-btn="true"
              aria-label={activeContinueEntry ? `Resume ${item.title}` : `Play ${item.title}`}
              className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 sm:py-2 px-2 rounded-lg bg-[#D8006C] text-[#ECEEF0] text-xs font-bold hover:bg-[#F20A7E] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              {activeContinueEntry ? 'Resume' : isShort ? 'Watch' : 'Play'}
            </button>
            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => toggleWatchlist(item)}
              aria-label={saved ? `Remove ${item.title} from My List` : `Add ${item.title} to My List`}
              className={`p-1.5 sm:p-2 rounded-lg border transition-colors cursor-pointer ${
                saved
                  ? 'bg-[#ECEEF0] text-[#000000] border-[#ECEEF0]'
                  : 'bg-white/10 text-[#ECEEF0] border-[#B8BEC6]/20 hover:bg-white/20'
              }`}
            >
              {saved ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            </button>
            {!isTop10 && !isShort && (
              <Link
                to={detailsRoute}
                data-tv-focusable="true"
                aria-label={`More information about ${item.title}`}
                className="p-1.5 sm:p-2 rounded-lg bg-white/10 text-[#ECEEF0] border border-[#B8BEC6]/20 hover:bg-white/20 transition-colors"
              >
                <Info className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Clean unboxed metadata below card (for Top 10, rendered below the numeral+poster row) */}
      {!isTop10 && (
        <div className="mt-2 px-0.5">
          <Link
            to={detailsRoute}
            data-tv-skip="true"
            tabIndex={-1}
            className="block font-display font-semibold text-xs sm:text-sm text-[#ECEEF0] hover:text-[#FF3B9A] transition-colors truncate"
          >
            {item.title}
          </Link>
          <div className="flex items-center gap-1 text-[11px] sm:text-[12px] text-[#B8BEC6]/75 mt-0.5 truncate tabular-nums">
            <span>{item.releaseYear}</span>
            <span aria-hidden="true">·</span>
            <span>{item.certification}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">
              {item.totalSeasons ? `${item.totalSeasons}S` : formatRuntime(item.runtimeMinutes)}
            </span>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <article
      data-card-id={item.id}
      data-card-variant={effectiveVariant}
      data-top10-rank={isTop10 ? rank : undefined}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocus={handleFocusTrigger}
      className={`group relative shrink-0 ${isTop10 ? 'flex flex-col' : ''}`}
    >
      {isTop10 && typeof rank === 'number' ? (
        <>
          <div className="flex items-end pl-1">
            <TopTenRankNumeral rank={rank} />
            <div className="relative z-10">{cardBody}</div>
          </div>
          {/* Clean unboxed metadata aligned directly under the Top 10 poster */}
          <div className="mt-2 ml-auto px-0.5 w-[144px] sm:w-[162px] lg:w-[176px]">
            <Link
              to={detailsRoute}
              data-tv-skip="true"
              tabIndex={-1}
              className="block font-display font-semibold text-xs sm:text-sm text-[#ECEEF0] hover:text-[#FF3B9A] transition-colors truncate"
            >
              {item.title}
            </Link>
            <div className="flex items-center gap-1 text-[11px] sm:text-[12px] text-[#B8BEC6]/75 mt-0.5 truncate tabular-nums">
              <span>{item.releaseYear}</span>
              <span aria-hidden="true">·</span>
              <span>{item.certification}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">
                {item.totalSeasons ? `${item.totalSeasons}S` : formatRuntime(item.runtimeMinutes)}
              </span>
            </div>
          </div>
        </>
      ) : (
        cardBody
      )}
    </article>
  );
});
