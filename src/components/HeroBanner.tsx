import Hls from 'hls.js';
import { Check, ChevronLeft, ChevronRight, Info, Play, Plus, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../contexts/AppContext';
import { useLanguage } from '../contexts/LanguageContext';
import { playbackService } from '../services/userDataService';
import type { ContentItem, HeroBannerItem, PlaybackAuthorization } from '../types/ott';
import { requestImmediateFullscreen } from '../utilities/fullscreenHelper';
import {
  HERO_POSTER_HOLD_MS,
  buildHeroEmbedAutoplayUrl,
  getNextHeroIndex,
  mergeDashboardSelectionIntoHeroSlides,
  resolveHeroPreviewSource,
  resolveHeroPrimaryPlaybackAction,
  shouldAdvanceHeroPreview,
} from '../utilities/heroPreviewLogic';
import { formatRuntime, formatTimecode, getContentRoute } from '../utilities/ottLogic';
import { CinemaArtwork } from './CinemaArtwork';

export interface HeroSlide {
  banner: HeroBannerItem;
  content: ContentItem;
}

interface HeroBannerProps {
  slides: HeroSlide[];
  selectedContent?: ContentItem | null;
  onSelectContent?: (content: ContentItem | null) => void;
  focusTrigger?: number;
}

export function HeroBanner({
  slides,
  selectedContent = null,
  onSelectContent,
  focusTrigger = 0,
}: HeroBannerProps) {
  const navigate = useNavigate();
  const { isInWatchlist, toggleWatchlist, continueWatching, activeProfile, kidsMode } = useApp();
  const { t } = useLanguage();

  const merged = useMemo(
    () => mergeDashboardSelectionIntoHeroSlides(slides, selectedContent, 6),
    [slides, selectedContent]
  );

  const displaySlides = merged.slides;
  const [activeIndex, setActiveIndex] = useState(0);
  const [previewPhase, setPreviewPhase] = useState<'poster' | 'playing'>('poster');
  const [previewAuth, setPreviewAuth] = useState<PlaybackAuthorization | null>(null);
  const [useEmbedPreview, setUseEmbedPreview] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [isHeroVisible, setIsHeroVisible] = useState(true);

  const sectionRef = useRef<HTMLElement | null>(null);
  const rowRef = useRef<HTMLDivElement | null>(null);
  const activeCardRef = useRef<HTMLButtonElement | null>(null);
  const primaryPlayBtnRef = useRef<HTMLButtonElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const hasAdvancedRef = useRef<boolean>(false);

  // Sync activeIndex whenever a viewer selects a video card to load into the Hero
  useEffect(() => {
    if (selectedContent) {
      setActiveIndex(merged.activeIndex);
    }
  }, [selectedContent, merged.activeIndex]);

  // Focus the Hero primary Play/Resume button when a card explicitly stages into the Hero
  useEffect(() => {
    if (focusTrigger <= 0) return;
    const rafId = window.requestAnimationFrame(() => {
      primaryPlayBtnRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [focusTrigger]);

  // Pause Hero trailer if the viewer scrolls well below the Hero fold
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        setIsHeroVisible(Boolean(entry && entry.intersectionRatio >= 0.25));
      },
      { threshold: [0, 0.25, 0.5] }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const safeIndex = displaySlides.length > 0 ? activeIndex % displaySlides.length : 0;
  const current = displaySlides[safeIndex];
  const item = current?.content;

  const previewPlan = useMemo(() => (item ? resolveHeroPreviewSource(item) : null), [item]);

  const activeContinueEntry = useMemo(
    () => (item ? continueWatching.find((c) => c.contentId === item.id) ?? null : null),
    [continueWatching, item]
  );

  const primaryAction = useMemo(
    () => (item ? resolveHeroPrimaryPlaybackAction(item, activeContinueEntry) : null),
    [item, activeContinueEntry]
  );

  const advanceToNextHero = useCallback(() => {
    if (displaySlides.length <= 1 || hasAdvancedRef.current) return;
    hasAdvancedRef.current = true;
    setActiveIndex((prev) => getNextHeroIndex(prev, displaySlides.length));
  }, [displaySlides.length]);

  const handlePrev = useCallback(() => {
    if (displaySlides.length <= 1) return;
    hasAdvancedRef.current = false;
    setActiveIndex((prev) => (prev - 1 + displaySlides.length) % displaySlides.length);
  }, [displaySlides.length]);

  const handleNext = useCallback(() => {
    if (displaySlides.length <= 1) return;
    hasAdvancedRef.current = false;
    setActiveIndex((prev) => getNextHeroIndex(prev, displaySlides.length));
  }, [displaySlides.length]);

  const handleSelectRowCard = useCallback(
    (idx: number) => {
      hasAdvancedRef.current = false;
      setActiveIndex(idx);
      const chosen = displaySlides[idx]?.content;
      if (chosen && onSelectContent && selectedContent && chosen.id !== selectedContent.id) {
        onSelectContent(null);
      }
    },
    [displaySlides, onSelectContent, selectedContent]
  );

  // Step 1: Whenever active Hero title changes, show poster for exactly 2 seconds,
  // while authorizing the trailer/preview stream in the background.
  useEffect(() => {
    if (!item || !previewPlan) return;

    let cancelled = false;
    hasAdvancedRef.current = false;
    setPreviewPhase('poster');
    setPreviewAuth(null);
    setUseEmbedPreview(false);
    setVideoReady(false);

    const posterHoldTimer = window.setTimeout(() => {
      if (!cancelled) {
        setPreviewPhase('playing');
      }
    }, HERO_POSTER_HOLD_MS);

    playbackService
      .authorizePlayback({
        contentId: item.id,
        profileId: activeProfile.id,
        streamRef: previewPlan.streamRef,
        bunnyVideoId: previewPlan.bunnyVideoId,
        certification: item.certification,
        profileMaxCertification: activeProfile.maxCertification,
        isKidsProfile: kidsMode,
        isLive: false,
      })
      .then((res) => {
        if (!cancelled) {
          setPreviewAuth(res);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPreviewAuth(null);
        }
      });

    return () => {
      cancelled = true;
      window.clearTimeout(posterHoldTimer);
    };
  }, [
    item?.id,
    focusTrigger,
    previewPlan?.streamRef,
    previewPlan?.bunnyVideoId,
    activeProfile.id,
    activeProfile.maxCertification,
    kidsMode,
  ]);

  // Step 2: Attach HLS / MP4 preview stream once 2-second poster hold completes
  useEffect(() => {
    if (previewPhase !== 'playing' || !previewAuth || useEmbedPreview) return;
    const video = videoRef.current;
    if (!video) return;

    let destroyed = false;
    let hlsStatus: number | null = null;
    video.muted = isMuted;
    video.playsInline = true;

    const triggerEmbedOrAdvance = () => {
      if (destroyed) return;
      if (previewAuth.provider === 'bunny_stream' && previewAuth.embedUrl) {
        setUseEmbedPreview(true);
        setVideoReady(true);
        return;
      }
      setVideoReady(false);
    };

    const startPlayback = () => {
      if (destroyed || !video) return;
      if (!isHeroVisible || document.visibilityState === 'hidden') return;
      video
        .play()
        .then(() => {
          if (!destroyed) setVideoReady(true);
        })
        .catch(() => {
          // Ensure muted autoplay retry if unmuted play was rejected by browser policy
          video.muted = true;
          setIsMuted(true);
          video
            .play()
            .then(() => {
              if (!destroyed) setVideoReady(true);
            })
            .catch(() => triggerEmbedOrAdvance());
        });
    };

    const onCanPlay = () => {
      if (!destroyed) startPlayback();
    };
    video.addEventListener('canplay', onCanPlay);

    if (previewAuth.hlsUrl && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        maxBufferLength: 16,
      });
      hlsRef.current = hls;
      hls.loadSource(previewAuth.hlsUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (!destroyed) startPlayback();
      });

      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.response && typeof data.response.code === 'number') {
          hlsStatus = data.response.code;
        }
        if (!data.fatal) return;
        if (hlsStatus === 403 && previewAuth.provider === 'bunny_stream' && previewAuth.embedUrl) {
          hls.destroy();
          hlsRef.current = null;
          triggerEmbedOrAdvance();
          return;
        }
        if (previewAuth.mp4Url) {
          hls.destroy();
          hlsRef.current = null;
          video.src = previewAuth.mp4Url;
          video.load();
          startPlayback();
        } else {
          triggerEmbedOrAdvance();
        }
      });
    } else if (previewAuth.hlsUrl && video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = previewAuth.hlsUrl;
      video.onerror = () => triggerEmbedOrAdvance();
      startPlayback();
    } else if (previewAuth.mp4Url) {
      video.src = previewAuth.mp4Url;
      video.onerror = () => triggerEmbedOrAdvance();
      startPlayback();
    } else {
      triggerEmbedOrAdvance();
    }

    return () => {
      destroyed = true;
      video.removeEventListener('canplay', onCanPlay);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  }, [previewPhase, previewAuth, useEmbedPreview, isHeroVisible]);

  // Sync mute state to active HTML5 video element
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted;
    }
  }, [isMuted]);

  // Pause/resume Hero video on scroll visibility & browser tab switches
  useEffect(() => {
    const syncVisibility = () => {
      const video = videoRef.current;
      if (!video || previewPhase !== 'playing' || useEmbedPreview) return;
      if (document.visibilityState === 'hidden' || !isHeroVisible) {
        if (!video.paused) video.pause();
      } else if (videoReady && video.paused) {
        video.play().catch(() => {});
      }
    };
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => document.removeEventListener('visibilitychange', syncVisibility);
  }, [isHeroVisible, previewPhase, useEmbedPreview, videoReady]);

  // Step 3: Listen to Bunny Embed Player.js postMessage events so embed trailers also auto-advance cleanly
  useEffect(() => {
    if (previewPhase !== 'playing' || !useEmbedPreview || !previewAuth?.embedUrl || !previewPlan) return;
    const handleEmbedMessage = (event: MessageEvent) => {
      if (event.origin !== 'https://iframe.mediadelivery.net') return;
      try {
        const payload = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (!payload || typeof payload !== 'object') return;
        const evtName = String(payload.event || '');
        if (evtName === 'ended') {
          advanceToNextHero();
          return;
        }
        if (evtName === 'timeupdate' && payload.value && typeof payload.value === 'object') {
          const secs = Number(payload.value.seconds);
          if (
            shouldAdvanceHeroPreview({
              currentTimeSeconds: secs,
              maxDurationSeconds: previewPlan.maxDurationSeconds,
              ended: false,
            })
          ) {
            advanceToNextHero();
          }
        }
      } catch {
        // Ignore non-JSON iframe events
      }
    };
    window.addEventListener('message', handleEmbedMessage);
    return () => window.removeEventListener('message', handleEmbedMessage);
  }, [previewPhase, useEmbedPreview, previewAuth?.embedUrl, previewPlan, advanceToNextHero]);

  // Safety auto-advance timer for 90s embed clips or unreachable preview streams
  useEffect(() => {
    if (previewPhase !== 'playing' || displaySlides.length <= 1) return;
    if (useEmbedPreview && previewPlan?.maxDurationSeconds) {
      const capTimer = window.setTimeout(() => {
        advanceToNextHero();
      }, previewPlan.maxDurationSeconds * 1000);
      return () => window.clearTimeout(capTimer);
    }
    if (!previewAuth) {
      // No playable preview source available -> hold poster briefly then move to next Hero slide
      const fallbackAdvance = window.setTimeout(() => {
        advanceToNextHero();
      }, 12000);
      return () => window.clearTimeout(fallbackAdvance);
    }
    return undefined;
  }, [previewPhase, useEmbedPreview, previewAuth, previewPlan?.maxDurationSeconds, displaySlides.length, advanceToNextHero]);

  // Keep active vertical card smoothly scrolled into view inside the single horizontal row
  useEffect(() => {
    const container = rowRef.current;
    const card = activeCardRef.current;
    if (!container || !card) return;
    const targetLeft = card.offsetLeft - container.clientWidth / 2 + card.clientWidth / 2;
    container.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }, [safeIndex, item?.id]);

  if (!current || !item || !primaryAction || !previewPlan) return null;

  const saved = isInWatchlist(item.id);
  const detailsRoute = getContentRoute(item);
  const trailerRoute = `/watch/trailer/${item.id}`;
  const isResumeMode = primaryAction.mode === 'resume';
  const resumeLabel = formatTimecode(primaryAction.resumeSeconds);
  const embedPreviewSrc =
    useEmbedPreview && previewAuth?.embedUrl ? buildHeroEmbedAutoplayUrl(previewAuth.embedUrl, isMuted) : null;

  const handleOpenFullscreenWatch = (targetRoute: string) => {
    void requestImmediateFullscreen(document.documentElement);
    navigate(targetRoute);
  };

  return (
    <section
      ref={sectionRef}
      className="relative w-full min-h-[540px] sm:min-h-[560px] md:min-h-[520px] md:aspect-[16/6] xl:aspect-[21/9] max-h-[680px] flex flex-col justify-end overflow-hidden bg-[#000000] pt-20 pb-7 lg:pb-9"
      aria-label="Featured Hero Banner"
      data-active-hero-id={item.id}
      data-active-hero-title={item.title}
      data-hero-autoplay="true"
      data-hero-preview-phase={previewPhase}
      data-hero-poster-hold-ms={HERO_POSTER_HOLD_MS}
      data-hero-aspect="16:6 / 21:9"
      data-hero-mode={primaryAction.mode}
    >
      {/* Hero Poster (Visible for 2 seconds) -> Seamless Autoplay Trailer Backdrop */}
      <div className="absolute inset-0 z-0 overflow-hidden bg-[#000000]">
        <CinemaArtwork
          key={item.id}
          src={item.bannerUrl || item.posterUrl}
          alt={`${item.title} featured backdrop`}
          title={item.title}
          palette={item.artPalette}
          motif={item.artMotif}
          variant="backdrop"
          eager
          className={`transition-opacity duration-700 ${
            previewPhase === 'playing' && videoReady ? 'opacity-20' : 'opacity-100'
          }`}
        />

        {/* Inline Autoplay Trailer Video (Starts right after 2-second poster visibility) */}
        {previewPhase === 'playing' && !useEmbedPreview && (
          <video
            key={`hero-video-${item.id}`}
            ref={videoRef}
            autoPlay
            muted={isMuted}
            playsInline
            poster={item.bannerUrl || item.posterUrl}
            onTimeUpdate={(e) => {
              const vid = e.currentTarget;
              if (
                shouldAdvanceHeroPreview({
                  currentTimeSeconds: vid.currentTime,
                  maxDurationSeconds: previewPlan.maxDurationSeconds,
                  ended: false,
                })
              ) {
                advanceToNextHero();
              }
            }}
            onEnded={() => advanceToNextHero()}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ${
              videoReady ? 'opacity-100' : 'opacity-0'
            }`}
          />
        )}

        {/* Signed Bunny Stream Embed Autoplay Fallback (when direct HLS returns HTTP 403) */}
        {previewPhase === 'playing' && embedPreviewSrc && (
          <iframe
            key={`hero-embed-${item.id}-${isMuted ? 'm' : 'u'}`}
            src={embedPreviewSrc}
            title={`${item.title} trailer preview`}
            tabIndex={-1}
            aria-hidden="true"
            allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture"
            className="absolute inset-0 w-full h-full border-0 pointer-events-none scale-[1.06]"
          />
        )}

        {/* Localized Dark Shade ONLY on Bottom-Left Text Side — keeping center, upper & right Hero clear */}
        <div
          aria-hidden="true"
          className="hidden md:block absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse 62% 76% at 8% 98%, rgba(0, 0, 0, 0.95) 0%, rgba(0, 0, 0, 0.80) 48%, rgba(0, 0, 0, 0) 78%)',
          }}
        />
        {/* Mobile localized bottom text scrim keeping upper hero artwork clear */}
        <div
          aria-hidden="true"
          className="md:hidden absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(to top, rgba(0, 0, 0, 0.96) 0%, rgba(0, 0, 0, 0.82) 56%, rgba(0, 0, 0, 0) 84%)',
          }}
        />
        {/* Thin top header readability feather & clean bottom edge blend into black canvas */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#000000]/65 to-transparent pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#000000] to-transparent pointer-events-none"
        />
      </div>

      {/* Main Content Row: Bottom-Left Aligned Copy & CTAs + Right-Aligned Single Horizontal Row of Vertical Cards */}
      <div className="relative z-10 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-10 pt-20 md:pt-0 flex flex-col lg:flex-row lg:items-end justify-between gap-5 lg:gap-8">
        {/* Bottom-Left Aligned Hero Copy & Action Buttons */}
        <div className="w-full lg:max-w-[540px] xl:max-w-[600px] text-left shrink-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm font-semibold tracking-wide text-[#FF3B9A] mb-2 drop-shadow-[0_1px_8px_rgba(0,0,0,0.95)]">
            <span>{current.banner.badgeText || 'MATINIXX Original Premiere'}</span>
            <span className="text-[#B8BEC6]/55" aria-hidden="true">·</span>
            <span className="text-[#ECEEF0] font-medium">{item.videoQuality}</span>
            <span className="text-[#B8BEC6]/55" aria-hidden="true">·</span>
            <span className="text-[#ECEEF0]/90 font-medium">{item.language}</span>
            {previewPhase === 'playing' && videoReady && (
              <>
                <span className="text-[#B8BEC6]/55" aria-hidden="true">·</span>
                <span className="text-[#FF3B9A] font-semibold">{previewPlan.label}</span>
              </>
            )}
          </div>

          <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl xl:text-[54px] font-bold text-[#ECEEF0] tracking-tight leading-[1.06] mb-3 drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
            {item.title}
          </h1>

          {/* Clean unboxed metadata row */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-[#ECEEF0]/85 mb-3 tabular-nums drop-shadow-[0_1px_8px_rgba(0,0,0,0.95)]">
            {item.imdbRating && (
              <span className="inline-flex items-center gap-1">
                <span className="font-semibold text-[#FF3B9A]">IMDb {item.imdbRating.toFixed(1)}</span>
                {item.imdbVotes && <span className="text-[#B8BEC6]/85">({item.imdbVotes})</span>}
              </span>
            )}
            <span className="text-[#B8BEC6]/50" aria-hidden="true">·</span>
            <span>{item.releaseYear}</span>
            <span className="text-[#B8BEC6]/50" aria-hidden="true">·</span>
            <span>{item.totalSeasons ? `${item.totalSeasons} Seasons` : formatRuntime(item.runtimeMinutes)}</span>
            <span className="text-[#B8BEC6]/50" aria-hidden="true">·</span>
            <span>{item.genres.slice(0, 2).join(', ')}</span>
            <span className="text-[#B8BEC6]/50" aria-hidden="true">·</span>
            <span className="text-[#ECEEF0] font-medium">{item.certification}</span>
            <span className="text-[#B8BEC6]/50" aria-hidden="true">·</span>
            <span className="text-[#FF3B9A] font-medium">{t('hero.freeStream')}</span>
          </div>

          <div className="max-w-lg mb-4">
            <p className="text-xs sm:text-sm lg:text-[15px] text-[#ECEEF0]/90 leading-relaxed line-clamp-2 drop-shadow-[0_1px_10px_rgba(0,0,0,0.95)]">
              {item.description}
            </p>
            <Link
              to={detailsRoute}
              className="inline-block mt-1 text-xs sm:text-sm text-[#FF3B9A] hover:underline font-medium"
            >
              {t('hero.seeMore')}
            </Link>
          </div>

          {/* Saved watch progress bar shown when Hero title can be resumed */}
          {isResumeMode && (
            <div className="max-w-sm mb-4" data-testid="hero-resume-progress">
              <div className="flex items-center justify-between text-[11px] sm:text-xs text-[#ECEEF0]/90 mb-1.5 tabular-nums">
                <span className="font-semibold text-[#FF3B9A]">Resume from {resumeLabel}</span>
                <span className="text-[#B8BEC6]">{primaryAction.completionPercent}% watched</span>
              </div>
              <div className="h-1.5 w-full bg-white/20 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#D8006C] rounded-full transition-all duration-300"
                  style={{ width: `${Math.max(4, primaryAction.completionPercent)}%` }}
                />
              </div>
            </div>
          )}

          {/* Primary Action Buttons — Play immediately opens Fullscreen Player */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <button
              ref={primaryPlayBtnRef}
              type="button"
              data-tv-initial="true"
              data-tv-focusable="true"
              data-testid="hero-primary-play-btn"
              data-hero-action={primaryAction.mode}
              data-resume-seconds={primaryAction.resumeSeconds}
              onClick={() => handleOpenFullscreenWatch(primaryAction.watchRoute)}
              aria-label={isResumeMode ? `Resume ${item.title} from ${resumeLabel}` : `Play ${item.title}`}
              className="inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-2.5 sm:py-3 rounded-lg bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ECEEF0] transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-lg shadow-black/50 tabular-nums"
            >
              <Play className="w-4 h-4 fill-current" />
              {isResumeMode ? `Resume · ${resumeLabel}` : t('hero.watchFreeNow')}
            </button>

            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => handleOpenFullscreenWatch(trailerRoute)}
              className="inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 sm:py-3 rounded-lg bg-[#000000]/75 border border-[#B8BEC6]/30 text-[#ECEEF0] font-semibold text-sm hover:bg-[#D8006C] hover:border-[#D8006C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('hero.watchTrailer')}
            </button>

            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => toggleWatchlist(item)}
              aria-label={saved ? `Remove ${item.title} from My List` : `Add ${item.title} to My List`}
              className={`inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-lg border text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                saved
                  ? 'bg-[#ECEEF0] text-[#000000] border-[#ECEEF0]'
                  : 'bg-[#000000]/75 border-[#B8BEC6]/25 text-[#ECEEF0] hover:border-[#D8006C]'
              }`}
            >
              {saved ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {saved ? t('hero.inMyList') : t('hero.myList')}
            </button>

            <Link
              to={detailsRoute}
              data-tv-focusable="true"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-lg bg-[#000000]/75 border border-[#B8BEC6]/25 text-[#ECEEF0]/90 hover:text-[#ECEEF0] hover:border-[#D8006C] text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Info className="w-4 h-4" />
              {t('hero.moreInfo')}
            </Link>
          </div>
        </div>

        {/* Right-Aligned Single Horizontal Row of Vertical (2:3) Hero Poster Cards */}
        <aside
          aria-label="Hero Featured Cards Row"
          className="w-full lg:w-auto lg:max-w-[54%] flex flex-col items-end min-w-0"
        >
          {/* Compact Trailer Mute Toggle, Left/Right Row Controls & Slide Counter */}
          <div className="flex items-center justify-end gap-2 mb-2.5">
            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => setIsMuted((prev) => !prev)}
              aria-label={isMuted ? 'Unmute Hero trailer preview' : 'Mute Hero trailer preview'}
              className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg bg-[#000000]/75 border border-[#B8BEC6]/25 text-xs font-semibold text-[#ECEEF0] hover:bg-[#D8006C] hover:border-[#D8006C] transition-colors cursor-pointer"
            >
              {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isMuted ? t('hero.previewMuted') : t('hero.previewAudioOn')}</span>
            </button>
            <span className="px-2.5 py-1 rounded-lg bg-[#000000]/75 border border-[#B8BEC6]/25 text-xs font-semibold text-[#ECEEF0] tabular-nums">
              {safeIndex + 1} / {displaySlides.length}
            </span>
            <button
              type="button"
              data-tv-focusable="true"
              onClick={handlePrev}
              aria-label="Previous featured title"
              className="w-8 h-8 rounded-lg bg-[#000000]/75 border border-[#B8BEC6]/25 text-[#ECEEF0] hover:bg-[#D8006C] hover:border-[#D8006C] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-tv-focusable="true"
              onClick={handleNext}
              aria-label="Next featured title"
              className="w-8 h-8 rounded-lg bg-[#000000]/75 border border-[#B8BEC6]/25 text-[#ECEEF0] hover:bg-[#D8006C] hover:border-[#D8006C] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Strictly ONE Single Horizontal Row of Vertical 2:3 Cards */}
          <div
            ref={rowRef}
            data-tv-row="true"
            data-testid="hero-single-row-cards"
            className="flex flex-row flex-nowrap items-end justify-start gap-2.5 sm:gap-3 overflow-x-auto no-scrollbar w-fit max-w-full ml-auto py-2 px-1.5"
          >
            {displaySlides.map((slide, idx) => {
              const isActive = idx === safeIndex;
              return (
                <button
                  key={slide.banner.id}
                  ref={isActive ? activeCardRef : null}
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => handleSelectRowCard(idx)}
                  aria-label={`Select ${slide.content.title}`}
                  aria-pressed={isActive}
                  className={`relative shrink-0 rounded-xl overflow-hidden text-left transition-all duration-200 cursor-pointer aspect-[2/3] ${
                    isActive
                      ? 'w-[84px] sm:w-[96px] xl:w-[106px] ring-2 ring-[#D8006C] shadow-2xl shadow-black/90 -translate-y-1 opacity-100'
                      : 'w-[74px] sm:w-[86px] xl:w-[94px] opacity-80 hover:opacity-100 border border-[#B8BEC6]/20 hover:border-[#D8006C]'
                  }`}
                >
                  <CinemaArtwork
                    src={slide.content.posterUrl || slide.content.bannerUrl}
                    alt={slide.content.title}
                    title={slide.content.title}
                    subtitle={String(slide.content.releaseYear)}
                    palette={slide.content.artPalette}
                    motif={slide.content.artMotif}
                    variant="poster"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/55 to-transparent px-2 pt-5 pb-2">
                    <p className="font-display text-[10px] sm:text-[11px] font-bold text-[#ECEEF0] leading-tight line-clamp-2">
                      {slide.content.title}
                    </p>
                  </div>
                  {isActive && (
                    <div className="absolute inset-x-0 bottom-0 h-1 bg-[#D8006C]" />
                  )}
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    </section>
  );
}
