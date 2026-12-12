import Hls from 'hls.js';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FastForward,
  Maximize,
  Minimize,
  Music,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  Settings,
  SkipBack,
  SkipForward,
  Subtitles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  calculateMidRollBreakTimestamps,
  type AdBreakSource,
  type PlaybackEventType,
  type PublishedPlaybackAdSchedule,
  type ServedAdDecision,
  type VideoAdPlacementType,
} from '../../shared/contracts';
import { MATINIXX_LOGO_URL } from '../components/BrandLogo';
import { platformApiService } from '../services/platformApiService';
import type { PlaybackAuthorization } from '../types/ott';
import {
  exitAppFullscreen,
  isAppFullscreen,
  requestImmediateFullscreen,
} from '../utilities/fullscreenHelper';
import { clampResumeSeekTarget } from '../utilities/heroPreviewLogic';
import { formatTimecode } from '../utilities/ottLogic';
import {
  findNextSpatialCandidate,
  normalizeTvRemoteKey,
  type SpatialCandidate,
  type SpatialDirection,
} from '../utilities/tvRemoteNavigation';
import { MatinixxIntroOverlay } from './MatinixxIntroOverlay';
import { PlayerAdOverlay } from './PlayerAdOverlay';

export interface PlaybackTrackingContext {
  contentId: string;
  profileId: string;
  contentType: string;
  episodeId?: string;
  isSignedIn: boolean;
}

export interface PlayerAdContext {
  contentId: string;
  genre?: string;
  language?: string;
  skipAds?: boolean;
}

interface OttVideoPlayerProps {
  title: string;
  subtitle?: string;
  description?: string;
  posterUrl?: string;
  authorization: PlaybackAuthorization;
  initialPositionSeconds?: number;
  isLive?: boolean;
  trackingContext?: PlaybackTrackingContext;
  adContext?: PlayerAdContext;
  skipMarkers?: {
    recapStart?: number;
    recapEnd?: number;
    introStart: number;
    introEnd: number;
    creditsStart: number;
  };
  hasPreviousEpisode?: boolean;
  hasNextEpisode?: boolean;
  nextEpisodeLabel?: string;
  autoplayNextEpisode?: boolean;
  onBack?: () => void;
  onPreviousEpisode?: () => void;
  onNextEpisode?: () => void;
  onProgress?: (positionSeconds: number, durationSeconds: number) => void;
}

type PopoverTab = 'subtitles' | 'audio' | 'quality' | 'speed';

const PLAYBACK_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

const SAMPLE_SUBTITLE_CUES: Record<string, string[]> = {
  en: [
    'Welcome to MATINIXX Cinema Stream — Adaptive HD Playback Active.',
    'The storm across the bay is moving faster than anyone predicted.',
    'Keep the beacon frequency locked until sunrise.',
    'Every frame is calibrated for studio reference clarity.',
  ],
  hi: [
    'MATINIXX सिनेमा स्ट्रीम में आपका स्वागत है।',
    'तूफ़ान हमारी उम्मीद से ज़्यादा तेज़ी से शहर की ओर बढ़ रहा है।',
    'सूर्योदय तक सिग्नल को लॉक रखें।',
    'सच्चाई अब ज़्यादा देर छिपी नहीं रह सकती।',
  ],
  fr: [
    'Bienvenue sur le flux cinéma MATINIXX.',
    'La tempête approche de la côte plus vite que prévu.',
    'Maintenez la fréquence verrouillée jusqu’à l’aube.',
  ],
  de: [
    'Willkommen beim MATINIXX Kino-Stream.',
    'Der Sturm über der Bucht zieht schneller auf als erwartet.',
    'Halte das Signal bis zum Sonnenaufgang stabil.',
  ],
  zh: [
    '欢迎观看 MATINIXX 影院高清流媒体。',
    '海湾上的风暴比预想的来得更快。',
    '请将信号锁定直到黎明。',
  ],
  es: [
    'Bienvenido a la transmisión cinematográfica de MATINIXX.',
    'La tormenta sobre la bahía avanza más rápido de lo previsto.',
    'Mantén la señal fijada hasta el amanecer.',
  ],
};

export function OttVideoPlayer({
  title,
  subtitle,
  description,
  posterUrl,
  authorization,
  initialPositionSeconds = 0,
  isLive = false,
  trackingContext,
  adContext,
  skipMarkers,
  hasPreviousEpisode = false,
  hasNextEpisode = false,
  nextEpisodeLabel,
  autoplayNextEpisode = true,
  onBack,
  onPreviousEpisode,
  onNextEpisode,
  onProgress,
}: OttVideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const lastSavedRef = useRef<number>(initialPositionSeconds);
  const pendingInitialSeekRef = useRef<number | null>(
    !isLive && initialPositionSeconds >= 1 ? Math.floor(initialPositionSeconds) : null
  );
  const hasAppliedInitialSeekRef = useRef<boolean>(isLive || initialPositionSeconds < 1);
  const trackingSessionIdRef = useRef<string | null>(null);
  const trackingSeqRef = useRef<number>(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [isFallbackMode, setIsFallbackMode] = useState(false);
  const isFallbackModeRef = useRef(false);
  isFallbackModeRef.current = isFallbackMode;
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [useEmbedFallback, setUseEmbedFallback] = useState(false);
  const hlsHttpStatusRef = useRef<number | null>(null);
  const [currentTime, setCurrentTime] = useState(initialPositionSeconds);
  const [duration, setDuration] = useState(isLive ? 0 : 2160);
  const [volume, setVolume] = useState(0.9);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(() => isAppFullscreen());
  const [controlsVisible, setControlsVisible] = useState(true);
  const [infoExpanded, setInfoExpanded] = useState(false);

  const [activePopover, setActivePopover] = useState<PopoverTab | null>(null);
  const [selectedSubtitle, setSelectedSubtitle] = useState<string>('off');
  const [selectedAudio, setSelectedAudio] = useState<string>(authorization.audioTracks[0]?.code || 'en');
  const [selectedQuality, setSelectedQuality] = useState<string>('Auto');
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [hlsLevels, setHlsLevels] = useState<Array<{ index: number; label: string; height: number }>>([]);
  const [nextEpCountdown, setNextEpCountdown] = useState<number | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const [verifiedSeconds, setVerifiedSeconds] = useState<number>(0);
  const [trackingState, setTrackingState] = useState<'idle' | 'active' | 'paused' | 'guest'>('idle');
  const [activeAd, setActiveAd] = useState<{
    decision: ServedAdDecision;
    slot: VideoAdPlacementType;
    breakSource: AdBreakSource;
    adBreakId?: string;
  } | null>(null);
  const activeAdRef = useRef<{
    decision: ServedAdDecision;
    slot: VideoAdPlacementType;
    breakSource: AdBreakSource;
    adBreakId?: string;
  } | null>(null);
  activeAdRef.current = activeAd;

  // Official MATINIXX Brand Intro plays before every video starts, then docks the logo to top-left
  const videoSessionKey = `${adContext?.contentId || ''}|${authorization.hlsUrl}|${authorization.mp4Url}|${title}`;
  const [showBrandIntro, setShowBrandIntro] = useState(true);
  const [logoDockPhase, setLogoDockPhase] = useState<'hidden' | 'center' | 'docked'>('hidden');
  const showBrandIntroRef = useRef(true);
  showBrandIntroRef.current = showBrandIntro;

  useEffect(() => {
    setShowBrandIntro(true);
    setLogoDockPhase('hidden');
    showBrandIntroRef.current = true;
    setIsPlaying(false);
    const resumeTarget = !isLive && initialPositionSeconds >= 1 ? Math.floor(initialPositionSeconds) : null;
    pendingInitialSeekRef.current = resumeTarget;
    hasAppliedInitialSeekRef.current = resumeTarget === null;
    lastSavedRef.current = resumeTarget ?? 0;
    setCurrentTime(resumeTarget ?? 0);
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
    }
    setUseEmbedFallback(false);
    hlsHttpStatusRef.current = null;
  }, [videoSessionKey, initialPositionSeconds, isLive]);

  const handleBrandIntroComplete = useCallback(() => {
    showBrandIntroRef.current = false;
    setShowBrandIntro(false);
    // Catch the center logo seamlessly from the intro end frame, then glide to top-left
    setLogoDockPhase('center');
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setLogoDockPhase('docked');
      });
    });
  }, []);

  // STEP 07 & STEP 10: Pin published schedule snapshot per playback session & track triggered break IDs
  const adPlaybackSessionIdRef = useRef<string>(
    `adsess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
  );
  const [pinnedSchedule, setPinnedSchedule] = useState<PublishedPlaybackAdSchedule | null>(null);
  const triggeredBreakIdsRef = useRef<Set<string>>(new Set());
  const resumePositionRef = useRef<number | null>(null);

  const midRollBreaks = useMemo(() => {
    if (isLive || !adContext || adContext.skipAds) return [];
    if (pinnedSchedule) {
      if (pinnedSchedule.adsDisabled) return [];
      return pinnedSchedule.breaks
        .filter((b) => b.placementType === 'mid_roll')
        .sort((a, b) => a.timestampSeconds - b.timestampSeconds);
    }
    // Safe fallback before schedule response arrives
    return calculateMidRollBreakTimestamps(duration).map((ts) => ({
      breakId: `auto_fallback_${ts}`,
      timestampSeconds: ts,
      placementType: 'mid_roll' as VideoAdPlacementType,
      breakSource: 'automatic' as AdBreakSource,
      maximumAds: 1,
      maximumDurationSeconds: 30,
      allowedCategories: [],
    }));
  }, [duration, isLive, adContext, pinnedSchedule]);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      if (isPlaying && !activePopover && !infoExpanded) {
        setControlsVisible(false);
      }
    }, 3600);
  }, [isPlaying, activePopover, infoExpanded]);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, []);

  // Initialize HLS.js (with network/media error recovery) -> MP4 -> Resilient Canvas Cinema Stream fallback
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let destroyed = false;
    let networkRetries = 0;
    let mediaRetries = 0;
    setIsBuffering(true);
    setErrorMessage(null);
    setIsFallbackMode(false);

    const isBunnyStream = authorization.provider === 'bunny_stream';

    const applyResumeTargetToVideo = (knownDur?: number) => {
      if (destroyed || isLive) {
        hasAppliedInitialSeekRef.current = true;
        pendingInitialSeekRef.current = null;
        return;
      }
      const requested = pendingInitialSeekRef.current;
      if (requested === null) {
        hasAppliedInitialSeekRef.current = true;
        return;
      }
      if (!video || video.readyState < 1) return;
      const rawDur =
        Number.isFinite(video.duration) && video.duration > 0
          ? video.duration
          : knownDur && knownDur > 0
            ? knownDur
            : 0;
      const target = clampResumeSeekTarget(requested, rawDur);
      if (target >= 1) {
        try {
          if (Math.abs(video.currentTime - target) > 1.2) {
            video.currentTime = target;
          }
          setCurrentTime(target);
          lastSavedRef.current = target;
        } catch {
          // Will retry on canplay
          return;
        }
      }
      pendingInitialSeekRef.current = null;
      hasAppliedInitialSeekRef.current = true;
    };

    const activateCanvasFallback = () => {
      if (destroyed) return;
      if (isBunnyStream) {
        const status = hlsHttpStatusRef.current;
        // When Bunny Stream blocks direct HLS access (HTTP 403 due to Block Direct URL / MediaCage DRM)
        // and we have a signed Bunny Embed URL, switch seamlessly to the official Bunny Stream player.
        if (status === 403 && authorization.embedUrl) {
          setErrorMessage(null);
          setIsBuffering(false);
          setUseEmbedFallback(true);
          hasAppliedInitialSeekRef.current = true;
          return;
        }
        if (status === 403) {
          setErrorMessage(
            'Bunny CDN blocked this stream (HTTP 403). Verify BUNNY_STREAM_TOKEN_KEY is set in server/Netlify Environment Variables and your domain is allowed in Bunny Stream → Library 838065 → Security.'
          );
        } else if (status === 404) {
          setErrorMessage(
            'Video playlist not found on Bunny CDN (HTTP 404). Verify this video has finished encoding in Bunny Stream Library 838065.'
          );
        } else {
          setErrorMessage(
            'Unable to load the Bunny Stream HLS playlist. Verify the video has finished encoding and Bunny Stream Security (Token Auth / Allowed Domains) is configured.'
          );
        }
        setIsBuffering(false);
        return;
      }
      const canvas = canvasRef.current;
      if (!canvas) {
        setErrorMessage('Video stream unreachable in this network environment.');
        setIsBuffering(false);
        return;
      }
      const fallbackDur = isLive ? 0 : 2160;
      const target = isLive
        ? 0
        : clampResumeSeekTarget(pendingInitialSeekRef.current ?? initialPositionSeconds, fallbackDur);
      setIsFallbackMode(true);
      setIsBuffering(false);
      setDuration(fallbackDur);
      setCurrentTime(target);
      lastSavedRef.current = target;
      pendingInitialSeekRef.current = null;
      hasAppliedInitialSeekRef.current = true;
      if (!activeAdRef.current && !showBrandIntroRef.current) {
        setIsPlaying(true);
      }
    };

    const loadMp4Fallback = () => {
      if (destroyed || !video) return;
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      if (!authorization.mp4Url) {
        activateCanvasFallback();
        return;
      }
      video.src = authorization.mp4Url;
      video.load();
      video.onerror = () => {
        activateCanvasFallback();
      };
    };

    const onLoadedMetadata = () => {
      if (destroyed || !video) return;
      const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 2160;
      setDuration(dur);
      applyResumeTargetToVideo(dur);
      setIsBuffering(false);
      if (!activeAdRef.current && !showBrandIntroRef.current) {
        video.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
      }
    };

    const onCanPlay = () => {
      if (destroyed || !video) return;
      if (pendingInitialSeekRef.current !== null) {
        applyResumeTargetToVideo();
      }
    };

    video.addEventListener('loadedmetadata', onLoadedMetadata);
    video.addEventListener('canplay', onCanPlay);

    if (authorization.hlsUrl && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: isLive,
        maxBufferLength: 24,
        startPosition: !isLive && initialPositionSeconds >= 1 ? Math.floor(initialPositionSeconds) : -1,
      });
      hlsRef.current = hls;
      hls.loadSource(authorization.hlsUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
        if (destroyed) return;
        const levels = data.levels.map((lvl, idx) => ({
          index: idx,
          height: lvl.height,
          label: lvl.height >= 2160 ? '4K UHD' : lvl.height >= 1440 ? '1440p QHD' : lvl.height >= 1080 ? '1080p Full HD' : `${lvl.height}p`,
        }));
        setHlsLevels(levels);
      });

      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.response && typeof data.response.code === 'number' && data.response.code >= 400) {
          hlsHttpStatusRef.current = data.response.code;
        }
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRetries < 1 && hlsHttpStatusRef.current !== 403) {
          networkRetries += 1;
          hls.startLoad();
          return;
        }
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetries < 1) {
          mediaRetries += 1;
          hls.recoverMediaError();
          return;
        }
        if (hlsHttpStatusRef.current === 403 && isBunnyStream && authorization.embedUrl) {
          activateCanvasFallback();
          return;
        }
        loadMp4Fallback();
      });
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = authorization.hlsUrl;
      video.onerror = () => loadMp4Fallback();
    } else {
      loadMp4Fallback();
    }

    // Timeout guard in case external CDN hangs silently
    const hangGuard = window.setTimeout(() => {
      if (!destroyed && video.readyState < 2 && !isFallbackMode) {
        activateCanvasFallback();
      }
    }, isBunnyStream ? 12000 : 5500);

    return () => {
      destroyed = true;
      window.clearTimeout(hangGuard);
      video.removeEventListener('loadedmetadata', onLoadedMetadata);
      video.removeEventListener('canplay', onCanPlay);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [authorization.hlsUrl, authorization.mp4Url, authorization.embedUrl, authorization.provider, initialPositionSeconds, isLive, retryNonce]);

  // Sync playback progress & play/pause state from Bunny Embed Player.js postMessage events
  useEffect(() => {
    if (!useEmbedFallback || !authorization.embedUrl) return;
    const handleEmbedMessage = (event: MessageEvent) => {
      if (event.origin !== 'https://iframe.mediadelivery.net') return;
      try {
        const payload = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (!payload || typeof payload !== 'object') return;
        const evtName = String(payload.event || '');
        if (evtName === 'play') {
          setIsPlaying(true);
          setIsBuffering(false);
        } else if (evtName === 'pause' || evtName === 'ended') {
          setIsPlaying(false);
        } else if (evtName === 'timeupdate' && payload.value && typeof payload.value === 'object') {
          const secs = Number(payload.value.seconds);
          const dur = Number(payload.value.duration);
          if (Number.isFinite(dur) && dur > 0) setDuration(dur);
          if (Number.isFinite(secs) && secs >= 0) setCurrentTime(secs);
        }
      } catch {
        // Ignore non-JSON messages from iframe
      }
    };
    window.addEventListener('message', handleEmbedMessage);
    return () => window.removeEventListener('message', handleEmbedMessage);
  }, [useEmbedFallback, authorization.embedUrl]);

  // Animated cinema fallback renderer when external video CDNs are blocked offline
  useEffect(() => {
    if (!isFallbackMode) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTick = performance.now();
    const img = new Image();
    img.crossOrigin = 'anonymous';
    if (posterUrl) img.src = posterUrl;

    const render = (now: number) => {
      const dt = Math.min(0.25, (now - lastTick) / 1000);
      lastTick = now;
      if (isPlaying && !activeAdRef.current && !showBrandIntroRef.current) {
        setCurrentTime((prev) => {
          const next = prev + dt * playbackSpeed;
          if (!isLive && duration > 0 && next >= duration) {
            setIsPlaying(false);
            return duration;
          }
          return next;
        });
      }

      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);

      // Slow cinematic Ken Burns pan over poster/backdrop if loaded
      if (img.complete && img.naturalWidth > 0) {
        const scale = 1.06 + Math.sin(now * 0.00025) * 0.04;
        const drawW = w * scale;
        const drawH = h * scale;
        const offsetX = (w - drawW) / 2 + Math.cos(now * 0.0002) * 14;
        const offsetY = (h - drawH) / 2;
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
        ctx.restore();
      } else {
        const grad = ctx.createRadialGradient(w * 0.5, h * 0.35, 40, w * 0.5, h * 0.5, w * 0.7);
        grad.addColorStop(0, '#2a2214');
        grad.addColorStop(0.55, '#141417');
        grad.addColorStop(1, '#050507');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      // Subtle atmospheric cinematic vignette & light sweep
      const vig = ctx.createLinearGradient(0, 0, 0, h);
      vig.addColorStop(0, 'rgba(8,8,10,0.45)');
      vig.addColorStop(0.45, 'rgba(8,8,10,0.08)');
      vig.addColorStop(1, 'rgba(8,8,10,0.85)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [isFallbackMode, isPlaying, playbackSpeed, duration, isLive, posterUrl]);

  // Debounced playback progress reporting for Continue Watching (never overwrites with 0 before resume settles)
  useEffect(() => {
    if (isLive || !onProgress || duration <= 0 || showBrandIntro || activeAd || !hasAppliedInitialSeekRef.current) return;
    if (Math.abs(currentTime - lastSavedRef.current) >= 3) {
      lastSavedRef.current = currentTime;
      onProgress(currentTime, duration);
    }
  }, [currentTime, duration, isLive, onProgress, showBrandIntro, activeAd]);

  // Save final position on unmount only after real playback/resume settled
  const latestPosRef = useRef({ currentTime, duration, isPlaying, isBuffering });
  latestPosRef.current = { currentTime, duration, isPlaying, isBuffering };
  useEffect(() => {
    return () => {
      if (
        !isLive &&
        onProgress &&
        hasAppliedInitialSeekRef.current &&
        !showBrandIntroRef.current &&
        latestPosRef.current.duration > 0 &&
        latestPosRef.current.currentTime >= 1
      ) {
        onProgress(latestPosRef.current.currentTime, latestPosRef.current.duration);
      }
    };
  }, [isLive, onProgress]);

  // Step 04: Server-Verified Watch & Earn Playback Session Tracking
  const emitTrackingEvent = useCallback(
    async (
      eventType: PlaybackEventType,
      override?: { isPlaying?: boolean; isBuffering?: boolean; isForeground?: boolean; positionSeconds?: number }
    ) => {
      const sessionId = trackingSessionIdRef.current;
      if (!sessionId) return;
      trackingSeqRef.current += 1;
      const clientEventId = `${sessionId}_${trackingSeqRef.current}_${eventType}`;
      const state = latestPosRef.current;
      const isForeground = override?.isForeground ?? document.visibilityState === 'visible';
      const playing = override?.isPlaying ?? state.isPlaying;
      const buffering = override?.isBuffering ?? state.isBuffering;
      try {
        const res = await platformApiService.sendTrackingEvent({
          sessionId,
          eventType,
          clientEventId,
          positionSeconds: Math.max(0, Math.round(override?.positionSeconds ?? state.currentTime)),
          durationSeconds: Math.max(0, Math.round(state.duration)),
          isForeground,
          isPlaying: playing,
          isBuffering: buffering,
        });
        setVerifiedSeconds(res.session.eligibleSecondsAccrued);
        setTrackingState(playing && isForeground && !buffering ? 'active' : 'paused');
      } catch {
        // Non-blocking: tracking failures never interrupt playback
      }
    },
    []
  );

  useEffect(() => {
    if (!trackingContext || !trackingContext.contentId) {
      setTrackingState('idle');
      return;
    }
    if (!trackingContext.isSignedIn) {
      setTrackingState('guest');
      return;
    }

    let cancelled = false;
    const deviceKey = 'matinixx_device_id';
    let deviceId = 'web_browser';
    try {
      const existing = window.localStorage.getItem(deviceKey);
      if (existing) {
        deviceId = existing;
      } else {
        deviceId = `web_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
        window.localStorage.setItem(deviceKey, deviceId);
      }
    } catch {
      // ignore storage errors
    }

    platformApiService
      .startTrackingSession({
        contentId: trackingContext.contentId,
        profileId: trackingContext.profileId,
        contentType: trackingContext.contentType,
        episodeId: trackingContext.episodeId,
        deviceId,
        initialPositionSeconds: Math.round(initialPositionSeconds),
        durationSeconds: Math.round(latestPosRef.current.duration),
      })
      .then(({ session }) => {
        if (cancelled) return;
        trackingSessionIdRef.current = session.id;
        trackingSeqRef.current = 0;
        setVerifiedSeconds(session.eligibleSecondsAccrued);
        setTrackingState('active');
      })
      .catch(() => {
        if (!cancelled) setTrackingState('paused');
      });

    const heartbeatTimer = window.setInterval(() => {
      // Strictly pause Watch & Earn heartbeats while MATINIXX Intro or advertisements play
      if (trackingSessionIdRef.current && !activeAdRef.current && !showBrandIntroRef.current) {
        void emitTrackingEvent('heartbeat');
      }
    }, 20_000);

    const handleVisibility = () => {
      const visible = document.visibilityState === 'visible';
      void emitTrackingEvent(visible ? 'foreground' : 'background', { isForeground: visible });
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(heartbeatTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (trackingSessionIdRef.current) {
        void emitTrackingEvent('end', { isPlaying: false });
        trackingSessionIdRef.current = null;
      }
    };
  }, [
    trackingContext?.contentId,
    trackingContext?.episodeId,
    trackingContext?.profileId,
    trackingContext?.contentType,
    trackingContext?.isSignedIn,
    initialPositionSeconds,
    emitTrackingEvent,
  ]);

  // Report explicit play/pause and buffering state changes to the tracking server
  const prevPlayStateRef = useRef(isPlaying);
  useEffect(() => {
    if (prevPlayStateRef.current !== isPlaying) {
      prevPlayStateRef.current = isPlaying;
      if (trackingSessionIdRef.current) {
        void emitTrackingEvent(isPlaying ? 'resume' : 'pause', { isPlaying });
      }
    }
  }, [isPlaying, emitTrackingEvent]);

  const prevBufferStateRef = useRef(isBuffering);
  useEffect(() => {
    if (prevBufferStateRef.current !== isBuffering) {
      prevBufferStateRef.current = isBuffering;
      if (trackingSessionIdRef.current) {
        void emitTrackingEvent(isBuffering ? 'buffer_start' : 'buffer_end', { isBuffering });
      }
    }
  }, [isBuffering, emitTrackingEvent]);

  // STEP 07: Fetch & Pin Published Schedule Snapshot + Request Pre-Roll right after MATINIXX Intro completes
  useEffect(() => {
    if (showBrandIntro) return;

    triggeredBreakIdsRef.current = new Set();
    resumePositionRef.current = null;
    adPlaybackSessionIdRef.current = `adsess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

    const startContentPlayback = () => {
      const pendingTarget = pendingInitialSeekRef.current;
      if (isFallbackModeRef.current) {
        if (pendingTarget !== null && !isLive) {
          const target = clampResumeSeekTarget(pendingTarget, latestPosRef.current.duration || 2160);
          setCurrentTime(target);
          lastSavedRef.current = target;
          pendingInitialSeekRef.current = null;
          hasAppliedInitialSeekRef.current = true;
        }
        setIsPlaying(true);
      } else if (videoRef.current) {
        const vid = videoRef.current;
        if (pendingTarget !== null && !isLive && vid.readyState >= 1) {
          const rawDur =
            Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : latestPosRef.current.duration;
          const target = clampResumeSeekTarget(pendingTarget, rawDur);
          if (target >= 1 && Math.abs(vid.currentTime - target) > 1.2) {
            vid.currentTime = target;
            setCurrentTime(target);
            lastSavedRef.current = target;
          }
          pendingInitialSeekRef.current = null;
          hasAppliedInitialSeekRef.current = true;
        }
        vid.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
      }
    };

    if (isLive || !adContext || adContext.skipAds || !adContext.contentId) {
      setPinnedSchedule(null);
      setActiveAd(null);
      startContentPlayback();
      return;
    }

    let active = true;
    const sessionId = adPlaybackSessionIdRef.current;

    platformApiService
      .getPublishedPlaybackAdSchedule(adContext.contentId, Math.round(latestPosRef.current.duration))
      .then((schedule) => {
        if (!active) return;
        setPinnedSchedule(schedule);
        if (schedule.adsDisabled) {
          startContentPlayback();
          return;
        }

        const preRollBreak = schedule.breaks.find((b) => b.placementType === 'pre_roll');
        if (!preRollBreak || triggeredBreakIdsRef.current.has(preRollBreak.breakId)) {
          startContentPlayback();
          return;
        }
        triggeredBreakIdsRef.current.add(preRollBreak.breakId);

        return platformApiService
          .serveAd({
            placement: 'pre_roll',
            contentId: adContext.contentId,
            genre: adContext.genre,
            language: adContext.language,
            durationSeconds: Math.round(latestPosRef.current.duration),
            adBreakId: preRollBreak.breakId,
            playbackSessionId: sessionId,
            breakSource: preRollBreak.breakSource,
            scheduleVersion: schedule.scheduleVersion,
          })
          .then((decision) => {
            if (!active) return;
            if (decision.filled && decision.campaignId) {
              if (videoRef.current && !videoRef.current.paused) {
                videoRef.current.pause();
              }
              setIsPlaying(false);
              setActiveAd({
                decision,
                slot: 'pre_roll',
                breakSource: preRollBreak.breakSource,
                adBreakId: preRollBreak.breakId,
              });
              if (trackingSessionIdRef.current) {
                void emitTrackingEvent('pause', { isPlaying: false });
              }
            } else {
              startContentPlayback();
            }
          });
      })
      .catch(() => {
        // Non-blocking: movie plays immediately if schedule or ad server does not fill
        if (active) startContentPlayback();
      });

    return () => {
      active = false;
    };
  }, [
    showBrandIntro,
    adContext?.contentId,
    adContext?.genre,
    adContext?.language,
    adContext?.skipAds,
    isLive,
    emitTrackingEvent,
  ]);

  // Mid-Roll Break Detection from Pinned Published Schedule (Prevents Duplicate Delivery & Ad Loops)
  useEffect(() => {
    if (isLive || !adContext || adContext.skipAds || activeAd || !isPlaying || midRollBreaks.length === 0) {
      return;
    }
    const hitBreak = midRollBreaks.find(
      (b) =>
        !triggeredBreakIdsRef.current.has(b.breakId) &&
        currentTime >= b.timestampSeconds &&
        currentTime <= b.timestampSeconds + 5
    );
    if (!hitBreak) return;

    triggeredBreakIdsRef.current.add(hitBreak.breakId);
    resumePositionRef.current = currentTime;

    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
    }
    setIsPlaying(false);
    if (trackingSessionIdRef.current) {
      void emitTrackingEvent('pause', { isPlaying: false });
    }

    platformApiService
      .serveAd({
        placement: 'mid_roll',
        contentId: adContext.contentId,
        genre: adContext.genre,
        language: adContext.language,
        durationSeconds: Math.round(duration),
        adBreakId: hitBreak.breakId,
        playbackSessionId: adPlaybackSessionIdRef.current,
        breakSource: hitBreak.breakSource,
        scheduleVersion: pinnedSchedule?.scheduleVersion,
      })
      .then((decision) => {
        if (decision.filled && decision.campaignId) {
          setActiveAd({
            decision,
            slot: 'mid_roll',
            breakSource: hitBreak.breakSource,
            adBreakId: hitBreak.breakId,
          });
        } else {
          // Unfilled mid-roll -> seamlessly resume movie with zero blank screen
          if (isFallbackMode) {
            setIsPlaying(true);
          } else {
            videoRef.current?.play().then(() => setIsPlaying(true)).catch(() => {});
          }
        }
      })
      .catch(() => {
        if (isFallbackMode) {
          setIsPlaying(true);
        } else {
          videoRef.current?.play().then(() => setIsPlaying(true)).catch(() => {});
        }
      });
  }, [
    currentTime,
    duration,
    isLive,
    isPlaying,
    activeAd,
    adContext,
    midRollBreaks,
    pinnedSchedule?.scheduleVersion,
    isFallbackMode,
    emitTrackingEvent,
  ]);

  // Post-Roll Break Trigger on Video Completion
  const triggerPostRollIfScheduled = useCallback(() => {
    if (isLive || !adContext || adContext.skipAds || activeAdRef.current || !pinnedSchedule || pinnedSchedule.adsDisabled) {
      return;
    }
    const postRollBreak = pinnedSchedule.breaks.find((b) => b.placementType === 'post_roll');
    if (!postRollBreak || triggeredBreakIdsRef.current.has(postRollBreak.breakId)) return;
    triggeredBreakIdsRef.current.add(postRollBreak.breakId);
    resumePositionRef.current = null;

    platformApiService
      .serveAd({
        placement: 'post_roll',
        contentId: adContext.contentId,
        genre: adContext.genre,
        language: adContext.language,
        durationSeconds: Math.round(latestPosRef.current.duration),
        adBreakId: postRollBreak.breakId,
        playbackSessionId: adPlaybackSessionIdRef.current,
        breakSource: postRollBreak.breakSource,
        scheduleVersion: pinnedSchedule.scheduleVersion,
      })
      .then((decision) => {
        if (decision.filled && decision.campaignId) {
          setActiveAd({
            decision,
            slot: 'post_roll',
            breakSource: postRollBreak.breakSource,
            adBreakId: postRollBreak.breakId,
          });
        }
      })
      .catch(() => {});
  }, [isLive, adContext, pinnedSchedule]);

  const handleAdFinish = useCallback(() => {
    const finishedSlot = activeAdRef.current?.slot;
    setActiveAd(null);
    activeAdRef.current = null;

    // Post-roll ends cleanly without restarting the video
    if (finishedSlot === 'post_roll') {
      setIsPlaying(false);
      return;
    }

    const savedPos = resumePositionRef.current;
    resumePositionRef.current = null;
    const pendingInitial = pendingInitialSeekRef.current;

    if (isFallbackMode) {
      if (savedPos !== null) {
        setCurrentTime(Math.min(duration, savedPos + 0.5));
      } else if (pendingInitial !== null && !isLive) {
        const target = clampResumeSeekTarget(pendingInitial, duration || 2160);
        setCurrentTime(target);
        lastSavedRef.current = target;
        pendingInitialSeekRef.current = null;
        hasAppliedInitialSeekRef.current = true;
      }
      setIsPlaying(true);
    } else if (videoRef.current) {
      const vid = videoRef.current;
      if (savedPos !== null && Math.abs(vid.currentTime - savedPos) > 1.5) {
        vid.currentTime = savedPos;
      } else if (pendingInitial !== null && !isLive && vid.readyState >= 1) {
        const rawDur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : duration;
        const target = clampResumeSeekTarget(pendingInitial, rawDur);
        if (target >= 1 && Math.abs(vid.currentTime - target) > 1.2) {
          vid.currentTime = target;
          setCurrentTime(target);
          lastSavedRef.current = target;
        }
        pendingInitialSeekRef.current = null;
        hasAppliedInitialSeekRef.current = true;
      }
      vid.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(true));
    }
    if (trackingSessionIdRef.current) {
      void emitTrackingEvent('resume', { isPlaying: true });
    }
  }, [duration, isFallbackMode, isLive, emitTrackingEvent]);

  // Autoplay next episode countdown near credits
  useEffect(() => {
    if (isLive || !hasNextEpisode || !autoplayNextEpisode || !onNextEpisode) return;
    const creditsThreshold = skipMarkers?.creditsStart ?? Math.max(duration - 25, duration * 0.94);
    if (duration > 30 && currentTime >= creditsThreshold && nextEpCountdown === null) {
      setNextEpCountdown(8);
    }
  }, [currentTime, duration, hasNextEpisode, autoplayNextEpisode, isLive, skipMarkers, nextEpCountdown, onNextEpisode]);

  useEffect(() => {
    if (nextEpCountdown === null) return;
    if (nextEpCountdown <= 0) {
      onNextEpisode?.();
      return;
    }
    const timer = window.setTimeout(() => setNextEpCountdown((c) => (c !== null ? c - 1 : null)), 1000);
    return () => window.clearTimeout(timer);
  }, [nextEpCountdown, onNextEpisode]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (isFallbackMode) {
      setIsPlaying((p) => !p);
      revealControls();
      return;
    }
    if (!video) return;
    if (video.paused) {
      video.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      video.pause();
      setIsPlaying(false);
    }
    revealControls();
  }, [isFallbackMode, revealControls]);

  const seekTo = useCallback(
    (targetSec: number) => {
      if (isLive) return;
      const clamped = Math.max(0, Math.min(duration || 0, targetSec));
      if (!isFallbackMode && videoRef.current) {
        videoRef.current.currentTime = clamped;
      }
      setCurrentTime(clamped);
      if (trackingSessionIdRef.current) {
        void emitTrackingEvent('seek', { positionSeconds: clamped });
      }
      revealControls();
    },
    [duration, isFallbackMode, isLive, revealControls, emitTrackingEvent]
  );

  const changeVolume = useCallback((nextVol: number) => {
    const clamped = Math.max(0, Math.min(1, nextVol));
    setVolume(clamped);
    setIsMuted(clamped === 0);
    if (videoRef.current) {
      videoRef.current.volume = clamped;
      videoRef.current.muted = clamped === 0;
    }
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (videoRef.current) videoRef.current.muted = next;
      return next;
    });
  }, []);

  useEffect(() => {
    const syncFullscreen = () => {
      setIsFullscreen(isAppFullscreen());
    };
    syncFullscreen();
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange', syncFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('webkitfullscreenchange', syncFullscreen);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const el = containerRef.current;
    if (isAppFullscreen()) {
      await exitAppFullscreen();
      setIsFullscreen(false);
    } else {
      const entered = await requestImmediateFullscreen(el || document.documentElement);
      setIsFullscreen(entered || isAppFullscreen());
    }
  }, []);

  const togglePiP = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch {
      // PiP unavailable in headless/fallback stream
    }
  }, []);

  const handleQualityChange = (label: string) => {
    setSelectedQuality(label);
    const hls = hlsRef.current;
    if (hls) {
      if (label === 'Auto') {
        hls.currentLevel = -1;
      } else {
        const match = hlsLevels.find((l) => l.label === label);
        if (match) hls.currentLevel = match.index;
      }
    }
  };

  const handleSpeedChange = (speed: number) => {
    setPlaybackSpeed(speed);
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
  };

  // Universal Smart TV Remote & Keyboard Controls (Full D-Pad control over EVERY player button + popover + media keys)
  useEffect(() => {
    const getPlayerFocusables = (): HTMLElement[] => {
      const root = containerRef.current;
      if (!root) return [];
      const selector = 'button:not(:disabled), a[href], input[type="range"]:not(:disabled), [data-tv-focusable="true"]';
      return Array.from(root.querySelectorAll<HTMLElement>(selector)).filter((el) => {
        const style = window.getComputedStyle(el);
        if (
          style.display === 'none' ||
          style.visibility === 'hidden' ||
          style.pointerEvents === 'none' ||
          Number(style.opacity) === 0
        ) {
          return false;
        }
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (showBrandIntroRef.current || activeAdRef.current) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' && (e.target as HTMLInputElement).type !== 'range') return;
      if (tag === 'TEXTAREA' || tag === 'SELECT') return;

      // Tab / Shift+Tab inside player activates TV focus ring and cycles cleanly across player controls
      if (e.key === 'Tab') {
        document.documentElement.classList.add('tv-remote-mode');
        revealControls();
        e.preventDefault();
        e.stopPropagation();
        window.requestAnimationFrame(() => {
          const focusables = getPlayerFocusables();
          if (focusables.length === 0) return;
          const activeNow = document.activeElement as HTMLElement | null;
          const idx = activeNow ? focusables.indexOf(activeNow) : -1;
          const nextIdx =
            idx === -1
              ? e.shiftKey
                ? focusables.length - 1
                : 0
              : e.shiftKey
                ? (idx - 1 + focusables.length) % focusables.length
                : (idx + 1) % focusables.length;
          focusables[nextIdx]?.focus();
        });
        return;
      }

      const action = normalizeTvRemoteKey(e);
      if (!action && e.key !== ' ' && e.key !== 'f' && e.key !== 'F' && e.key !== 'm' && e.key !== 'M') return;

      const activeEl = document.activeElement as HTMLElement | null;
      const root = containerRef.current;
      const focusInsidePlayerControl = Boolean(
        activeEl && root && root.contains(activeEl) && activeEl !== videoRef.current && activeEl !== root
      );

      // Hardware TV media & volume keys ALWAYS work immediately
      if (e.key === ' ' || action === 'play_pause') {
        e.preventDefault();
        togglePlay();
        return;
      }
      if (action === 'play') {
        e.preventDefault();
        if (!isPlaying) togglePlay();
        return;
      }
      if (action === 'pause') {
        e.preventDefault();
        if (isPlaying) togglePlay();
        return;
      }
      if (action === 'rewind') {
        e.preventDefault();
        seekTo(currentTime - 10);
        return;
      }
      if (action === 'fast_forward') {
        e.preventDefault();
        seekTo(currentTime + 10);
        return;
      }
      if (action === 'volume_up') {
        e.preventDefault();
        changeVolume(volume + 0.1);
        revealControls();
        return;
      }
      if (action === 'volume_down') {
        e.preventDefault();
        changeVolume(volume - 0.1);
        revealControls();
        return;
      }

      // D-pad 4-way navigation inside the player:
      // - When controls are visible & a control is focused (or popover open), move focus across ALL player controls
      // - Pressing Up/Down when no control is focused reveals controls and focuses Play/Pause for full remote control
      // - Pressing Left/Right when no control is focused performs instant -10s / +10s seek
      if (action === 'up' || action === 'down' || action === 'left' || action === 'right') {
        document.documentElement.classList.add('tv-remote-mode');
        revealControls();

        if (!focusInsidePlayerControl && !activePopover) {
          if (action === 'left') {
            e.preventDefault();
            seekTo(currentTime - 10);
            return;
          }
          if (action === 'right') {
            e.preventDefault();
            seekTo(currentTime + 10);
            return;
          }
          // Up / Down wakes the TV control bar and focuses Play/Pause or first control
          e.preventDefault();
          window.requestAnimationFrame(() => {
            const focusables = getPlayerFocusables();
            const playBtn =
              focusables.find((el) => /play|pause/i.test(el.getAttribute('aria-label') || '')) || focusables[0];
            playBtn?.focus();
          });
          return;
        }

        const focusables = getPlayerFocusables();
        if (focusables.length > 0 && activeEl && focusables.includes(activeEl)) {
          const currentRect = activeEl.getBoundingClientRect();
          const candidates: SpatialCandidate<HTMLElement>[] = focusables
            .filter((el) => el !== activeEl)
            .map((el) => ({ id: el, rect: el.getBoundingClientRect() }));
          const next = findNextSpatialCandidate(currentRect, candidates, action as SpatialDirection);
          if (next) {
            e.preventDefault();
            next.focus();
            return;
          }
        }

        if (activePopover && (action === 'left' || action === 'right')) {
          e.preventDefault();
          cyclePopover(action === 'left' ? -1 : 1);
          return;
        }
        return;
      }

      if (action === 'select') {
        if (focusInsidePlayerControl && activeEl) {
          const isNativeEnterKey = e.key === 'Enter' || e.code === 'NumpadEnter';
          if (!isNativeEnterKey || (activeEl.tagName !== 'BUTTON' && activeEl.tagName !== 'A')) {
            e.preventDefault();
            activeEl.click();
          }
          return;
        }
        e.preventDefault();
        togglePlay();
        return;
      }

      if (action === 'channel_up' && hasNextEpisode && onNextEpisode) {
        e.preventDefault();
        onNextEpisode();
        return;
      }
      if (action === 'channel_down' && hasPreviousEpisode && onPreviousEpisode) {
        e.preventDefault();
        onPreviousEpisode();
        return;
      }
      if (action === 'stop') {
        e.preventDefault();
        if (isPlaying) togglePlay();
        onBack?.();
        return;
      }
      if (action === 'info') {
        e.preventDefault();
        revealControls();
        setInfoExpanded((v) => !v);
        return;
      }
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
        return;
      }
      if (e.key === 'm' || e.key === 'M' || action === 'mute') {
        e.preventDefault();
        toggleMute();
        revealControls();
        return;
      }
      if (action === 'back') {
        e.preventDefault();
        if (activePopover) setActivePopover(null);
        else if (infoExpanded) setInfoExpanded(false);
        else onBack?.();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    togglePlay,
    isPlaying,
    seekTo,
    currentTime,
    changeVolume,
    volume,
    toggleFullscreen,
    toggleMute,
    revealControls,
    activePopover,
    infoExpanded,
    hasNextEpisode,
    onNextEpisode,
    hasPreviousEpisode,
    onPreviousEpisode,
    onBack,
  ]);

  const activeSubtitleLine = useMemo(() => {
    if (selectedSubtitle === 'off') return null;
    const cues = SAMPLE_SUBTITLE_CUES[selectedSubtitle] || SAMPLE_SUBTITLE_CUES.en;
    const idx = Math.floor(currentTime / 6) % cues.length;
    return cues[idx];
  }, [selectedSubtitle, currentTime]);

  const showSkipRecap =
    !isLive &&
    skipMarkers?.recapStart !== undefined &&
    skipMarkers?.recapEnd !== undefined &&
    currentTime >= skipMarkers.recapStart &&
    currentTime < skipMarkers.recapEnd;

  const showSkipIntro =
    !isLive &&
    skipMarkers &&
    currentTime >= skipMarkers.introStart &&
    currentTime < skipMarkers.introEnd;

  const showSkipCredits =
    !isLive &&
    skipMarkers &&
    duration > 0 &&
    currentTime >= skipMarkers.creditsStart &&
    hasNextEpisode;

  const progressPercent = isLive
    ? 100
    : duration > 0
      ? Math.min(100, Math.max(0, (currentTime / duration) * 100))
      : 0;

  const POPOVER_ORDER: PopoverTab[] = ['subtitles', 'audio', 'quality', 'speed'];
  const cyclePopover = (dir: -1 | 1) => {
    if (!activePopover) return;
    const idx = POPOVER_ORDER.indexOf(activePopover);
    setActivePopover(POPOVER_ORDER[(idx + dir + POPOVER_ORDER.length) % POPOVER_ORDER.length]);
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={revealControls}
      onTouchStart={revealControls}
      className="relative w-full h-full min-h-[420px] bg-black overflow-hidden select-none group"
      data-testid="ott-video-player"
      data-initial-resume={Math.floor(initialPositionSeconds)}
      data-current-time={Math.floor(currentTime)}
    >
      {/* Native HTML5 Video Element (HLS.js / MP4) */}
      <video
        ref={videoRef}
        playsInline
        poster={posterUrl}
        onClick={togglePlay}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          if (!isLive && pendingInitialSeekRef.current !== null) {
            if (el.readyState >= 1) {
              const rawDur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : latestPosRef.current.duration;
              const target = clampResumeSeekTarget(pendingInitialSeekRef.current, rawDur);
              if (target >= 1 && Math.abs(el.currentTime - target) > 1.2) {
                el.currentTime = target;
                setCurrentTime(target);
                lastSavedRef.current = target;
              }
              pendingInitialSeekRef.current = null;
              hasAppliedInitialSeekRef.current = true;
            }
            return;
          }
          setCurrentTime(el.currentTime);
        }}
        onWaiting={() => setIsBuffering(true)}
        onPlaying={() => {
          setIsBuffering(false);
          setIsPlaying(true);
        }}
        onPause={() => {
          setIsPlaying(false);
          if (
            !isLive &&
            onProgress &&
            hasAppliedInitialSeekRef.current &&
            !showBrandIntroRef.current &&
            !activeAdRef.current &&
            latestPosRef.current.duration > 0 &&
            latestPosRef.current.currentTime >= 1
          ) {
            lastSavedRef.current = latestPosRef.current.currentTime;
            onProgress(latestPosRef.current.currentTime, latestPosRef.current.duration);
          }
        }}
        onEnded={() => {
          setIsPlaying(false);
          triggerPostRollIfScheduled();
        }}
        className={`w-full h-full object-contain bg-black cursor-pointer ${isFallbackMode ? 'hidden' : 'block'}`}
      />

      {/* Seamless Cinema Canvas Fallback if External CDN Blocked */}
      <canvas
        ref={canvasRef}
        width={1280}
        height={720}
        onClick={togglePlay}
        className={`w-full h-full object-cover cursor-pointer ${isFallbackMode ? 'block' : 'hidden'}`}
      />

      {/* Official MATINIXX 4K Brand Intro Bumper (Plays before every video starts) */}
      {showBrandIntro && (
        <MatinixxIntroOverlay
          key={videoSessionKey}
          onComplete={handleBrandIntroComplete}
          onBack={onBack}
        />
      )}

      {/* Persistent MATINIXX Video Watermark: glides from center to top-left after intro and stays over entire video */}
      {logoDockPhase !== 'hidden' && (
        <img
          src={MATINIXX_LOGO_URL}
          alt="MATINIXX"
          width={2172}
          height={724}
          draggable={false}
          data-testid="player-brand-watermark"
          data-logo-phase={logoDockPhase}
          className={`matinixx-video-watermark h-7 sm:h-9 w-auto object-contain ${
            logoDockPhase === 'center'
              ? 'matinixx-video-watermark--center'
              : 'matinixx-video-watermark--docked'
          }`}
        />
      )}

      {/* Pre-Roll, Mid-Roll & Post-Roll Ad Overlay (Pauses Movie & Watch & Earn Tracking) */}
      {!showBrandIntro && activeAd && (
        <PlayerAdOverlay
          ad={activeAd.decision}
          slotLabel={
            activeAd.slot === 'pre_roll'
              ? 'Pre-Roll Advertisement'
              : activeAd.slot === 'post_roll'
                ? 'Post-Roll Advertisement'
                : 'Mid-Roll Advertisement'
          }
          contentId={adContext?.contentId}
          playbackSessionId={adPlaybackSessionIdRef.current}
          placementType={activeAd.slot}
          breakSource={activeAd.breakSource}
          onFinish={handleAdFinish}
          onBack={onBack}
        />
      )}

      {/* Loading Spinner */}
      {isBuffering && !errorMessage && !activeAd && !showBrandIntro && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/50 pointer-events-none">
          <div className="w-12 h-12 rounded-full border-4 border-white/15 border-t-[#D8006C] animate-spin mb-3" />
          <p className="text-xs font-medium text-zinc-200 tracking-wide">Loading {selectedQuality} stream…</p>
        </div>
      )}

      {/* Bunny Official Embed Player (auto-activated when MediaCage DRM / Direct URL Block is enabled) */}
      {useEmbedFallback && authorization.embedUrl && !showBrandIntro && !activeAd && (
        <div className="absolute inset-0 z-30 bg-black flex flex-col">
          <div className="flex items-center justify-between px-4 py-2.5 bg-gradient-to-b from-black/95 to-black/75 border-b border-white/10">
            <button
              type="button"
              data-tv-initial="true"
              data-tv-focusable="true"
              onClick={onBack}
              className="px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
            >
              ← Back
            </button>
            <div className="text-center min-w-0 px-3">
              <p className="text-sm font-bold text-white truncate">{title}</p>
              {subtitle && <p className="text-[11px] text-zinc-400 truncate">{subtitle}</p>}
            </div>
            <div className="flex items-center gap-2">
              {trackingState === 'active' && (
                <span className="hidden sm:inline-block px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 text-[11px] font-semibold">
                  Watch &amp; Earn Active
                </span>
              )}
            </div>
          </div>
          <iframe
            src={
              !isLive && initialPositionSeconds >= 1
                ? `${authorization.embedUrl}${authorization.embedUrl.includes('?') ? '&' : '?'}t=${Math.floor(initialPositionSeconds)}`
                : authorization.embedUrl
            }
            title={title}
            className="w-full flex-1 border-0 bg-black"
            loading="eager"
            allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
          />
        </div>
      )}

      {/* Error State */}
      {errorMessage && !useEmbedFallback && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/85 p-6">
          <div className="max-w-md text-center bg-[#0D0D0F] border border-white/15 rounded-2xl p-6">
            <AlertCircle className="w-10 h-10 text-rose-400 mx-auto mb-3" />
            <h2 className="font-display text-lg font-bold text-white mb-2">Playback Interrupted</h2>
            <p className="text-sm text-zinc-400 mb-5">{errorMessage}</p>
            <div className="flex items-center justify-center gap-3 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  hlsHttpStatusRef.current = null;
                  setErrorMessage(null);
                  setRetryNonce((n) => n + 1);
                }}
                className="px-5 py-2.5 rounded-lg bg-[#D8006C] text-[#ECEEF0] font-bold text-sm hover:bg-[#F20A7E] cursor-pointer"
              >
                Retry Stream
              </button>
              {authorization.embedUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage(null);
                    setUseEmbedFallback(true);
                  }}
                  className="px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-white font-semibold text-sm cursor-pointer"
                >
                  Try Bunny Embed
                </button>
              )}
              <button
                type="button"
                onClick={onBack}
                className="px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-zinc-200 font-medium text-sm cursor-pointer"
              >
                Go Back
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Closed Captions / Subtitles Overlay */}
      {activeSubtitleLine && (
        <div
          className="absolute inset-x-4 bottom-36 sm:bottom-40 z-20 flex justify-center pointer-events-none"
          aria-live="polite"
        >
          <p className="px-4 py-2 rounded-lg bg-black/85 text-white text-sm sm:text-lg font-medium text-center max-w-2xl leading-snug shadow-lg">
            {activeSubtitleLine}
          </p>
        </div>
      )}

      {/* Skip Recap / Intro / Credits Floating Action */}
      <div className="absolute right-6 bottom-36 sm:bottom-40 z-30 flex flex-col items-end gap-2">
        {showSkipRecap && skipMarkers?.recapEnd !== undefined && (
          <button
            type="button"
            onClick={() => seekTo(skipMarkers.recapEnd!)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white text-[#000000] font-bold text-xs sm:text-sm shadow-xl hover:bg-zinc-200 transition-colors cursor-pointer"
          >
            <FastForward className="w-4 h-4" />
            Skip Recap
          </button>
        )}
        {showSkipIntro && skipMarkers && (
          <button
            type="button"
            onClick={() => seekTo(skipMarkers.introEnd)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white text-[#000000] font-bold text-xs sm:text-sm shadow-xl hover:bg-zinc-200 transition-colors cursor-pointer"
          >
            <FastForward className="w-4 h-4" />
            Skip Intro
          </button>
        )}
        {showSkipCredits && onNextEpisode && (
          <button
            type="button"
            onClick={onNextEpisode}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#D8006C] text-[#ECEEF0] font-bold text-xs sm:text-sm shadow-xl hover:bg-[#F20A7E] transition-colors cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
            Skip Credits · Next Episode
          </button>
        )}
        {nextEpCountdown !== null && hasNextEpisode && onNextEpisode && (
          <div className="p-4 rounded-2xl bg-[#0D0D0F]/95 border border-white/15 shadow-2xl max-w-xs">
            <p className="text-xs text-[#FF3B9A] font-semibold mb-1 tabular-nums">
              Next Episode in {nextEpCountdown}s
            </p>
            {nextEpisodeLabel && (
              <p className="text-sm font-display font-bold text-white mb-3 truncate">{nextEpisodeLabel}</p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onNextEpisode}
                className="flex-1 py-2 px-3 rounded-lg bg-[#D8006C] text-[#ECEEF0] text-xs font-bold cursor-pointer"
              >
                Play Now
              </button>
              <button
                type="button"
                onClick={() => setNextEpCountdown(null)}
                className="py-2 px-3 rounded-lg bg-white/10 text-zinc-200 text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Top Gradient & Back Bar (offset cleanly to the right of the top-left MATINIXX logo) */}
      <div
        className={`absolute top-0 inset-x-0 z-20 px-4 sm:px-6 pt-4 sm:pt-5 pb-12 bg-gradient-to-b from-black/90 via-black/55 to-transparent flex items-center justify-between transition-opacity duration-300 ${
          controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-3 pl-[104px] sm:pl-[132px]">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back from video player"
              className="w-10 h-10 rounded-full bg-black/55 hover:bg-black/75 border border-white/15 backdrop-blur-md text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
            {isLive && (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FF3B9A] mr-2">
                LIVE
              </span>
            )}
            {subtitle && <span className="text-xs sm:text-sm font-medium text-white/95">{subtitle}</span>}
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-medium text-white/95 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
          {trackingState === 'active' && (
            <span className="px-2.5 py-1 rounded bg-[#D8006C]/25 border border-[#D8006C]/75 text-[#FF3B9A] tabular-nums">
              Watch &amp; Earn · {(verifiedSeconds / 60).toFixed(1)} min verified
            </span>
          )}
          {trackingState === 'paused' && (
            <span className="px-2.5 py-1 rounded bg-white/10 border border-white/15 text-[#B8BEC6] tabular-nums">
              Tracking Paused · {(verifiedSeconds / 60).toFixed(1)} min
            </span>
          )}
          {trackingState === 'guest' && (
            <span className="px-2.5 py-1 rounded bg-white/10 border border-white/15 text-[#B8BEC6]">
              Sign in to verify Watch &amp; Earn minutes
            </span>
          )}
          <span>{selectedQuality}</span>
          {playbackSpeed !== 1 && (
            <>
              <span>·</span>
              <span className="tabular-nums">{playbackSpeed}x</span>
            </>
          )}
          {isFallbackMode && (
            <>
              <span>·</span>
              <span className="text-[#FF3B9A]">Local Preview Stream</span>
            </>
          )}
        </div>
      </div>

      {/* Floating Frosted Popover Menu (Direct Homage to Reference #3) */}
      {activePopover && (
        <div
          className="absolute right-6 sm:right-10 bottom-36 sm:bottom-40 z-30 w-64 rounded-2xl bg-[#18181B]/95 backdrop-blur-xl border border-white/15 shadow-2xl overflow-hidden"
          role="dialog"
          aria-label={`Player ${activePopover} menu`}
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 text-xs font-semibold text-zinc-300">
            <button
              type="button"
              onClick={() => cyclePopover(-1)}
              aria-label="Previous settings category"
              className="p-1 hover:text-white cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="capitalize">
              {activePopover === 'subtitles'
                ? 'Subtitles'
                : activePopover === 'audio'
                  ? 'Audio Language'
                  : activePopover === 'quality'
                    ? 'Video Quality'
                    : 'Playback Speed'}
            </span>
            <button
              type="button"
              onClick={() => cyclePopover(1)}
              aria-label="Next settings category"
              className="p-1 hover:text-white cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="p-2 max-h-64 overflow-y-auto space-y-0.5">
            {activePopover === 'subtitles' && (
              <>
                {[{ code: 'off', label: 'Off' }, ...authorization.subtitles].map((sub) => {
                  const selected = selectedSubtitle === sub.code;
                  return (
                    <button
                      key={sub.code}
                      type="button"
                      onClick={() => {
                        setSelectedSubtitle(sub.code);
                        setActivePopover(null);
                      }}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#E4E4E7] text-[#000000] font-semibold'
                          : 'text-zinc-200 hover:bg-white/10'
                      }`}
                    >
                      <span>{sub.label}</span>
                      {selected && <Check className="w-4 h-4" />}
                    </button>
                  );
                })}
              </>
            )}

            {activePopover === 'audio' && (
              <>
                {authorization.audioTracks.map((track) => {
                  const selected = selectedAudio === track.code;
                  return (
                    <button
                      key={track.code}
                      type="button"
                      onClick={() => {
                        setSelectedAudio(track.code);
                        setActivePopover(null);
                      }}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#E4E4E7] text-[#000000] font-semibold'
                          : 'text-zinc-200 hover:bg-white/10'
                      }`}
                    >
                      <span className="truncate">{track.label}</span>
                      {selected && <Check className="w-4 h-4 shrink-0" />}
                    </button>
                  );
                })}
              </>
            )}

            {activePopover === 'quality' && (
              <>
                {authorization.qualities.map((q) => {
                  const selected = selectedQuality === q.label;
                  return (
                    <button
                      key={q.label}
                      type="button"
                      onClick={() => {
                        handleQualityChange(q.label);
                        setActivePopover(null);
                      }}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#E4E4E7] text-[#000000] font-semibold'
                          : 'text-zinc-200 hover:bg-white/10'
                      }`}
                    >
                      <span>{q.label}</span>
                      {selected && <Check className="w-4 h-4" />}
                    </button>
                  );
                })}
              </>
            )}

            {activePopover === 'speed' && (
              <>
                {PLAYBACK_SPEEDS.map((spd) => {
                  const selected = playbackSpeed === spd;
                  return (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => {
                        handleSpeedChange(spd);
                        setActivePopover(null);
                      }}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors tabular-nums cursor-pointer ${
                        selected
                          ? 'bg-[#E4E4E7] text-[#000000] font-semibold'
                          : 'text-zinc-200 hover:bg-white/10'
                      }`}
                    >
                      <span>{spd === 1 ? '1.0x (Normal)' : `${spd}x`}</span>
                      {selected && <Check className="w-4 h-4" />}
                    </button>
                  );
                })}
              </>
            )}
          </div>
        </div>
      )}

      {/* Bottom Controls Overlay matching Reference #3 */}
      <div
        className={`absolute bottom-0 inset-x-0 z-20 px-4 sm:px-8 lg:px-10 pb-5 pt-16 bg-gradient-to-t from-black/95 via-black/65 to-transparent transition-opacity duration-300 ${
          controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Title Row + Circular Frosted Control Buttons */}
        <div className="flex flex-wrap items-end justify-between gap-4 mb-4">
          <div className="min-w-0">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white tracking-tight truncate">
              {title}
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Transport Cluster */}
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-10 h-10 rounded-full bg-white text-[#000000] hover:bg-zinc-200 flex items-center justify-center transition-colors cursor-pointer"
            >
              {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
            </button>

            {!isLive && (
              <>
                <button
                  type="button"
                  onClick={() => seekTo(currentTime - 10)}
                  aria-label="Rewind 10 seconds"
                  className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => seekTo(currentTime + 10)}
                  aria-label="Forward 10 seconds"
                  className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
              </>
            )}

            {hasPreviousEpisode && onPreviousEpisode && (
              <button
                type="button"
                onClick={onPreviousEpisode}
                aria-label="Previous episode"
                className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <SkipBack className="w-4 h-4" />
              </button>
            )}

            {hasNextEpisode && onNextEpisode && (
              <button
                type="button"
                onClick={onNextEpisode}
                aria-label="Next episode"
                className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <SkipForward className="w-4 h-4" />
              </button>
            )}

            {/* Volume */}
            <div className="hidden md:flex items-center gap-1.5 bg-white/10 backdrop-blur-md rounded-full px-2.5 h-10">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
                className="text-white hover:text-[#FF3B9A] cursor-pointer"
              >
                {isMuted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={(e) => changeVolume(Number(e.target.value))}
                aria-label="Volume"
                className="w-16 accent-[#D8006C] cursor-pointer"
              />
            </div>

            {/* Reference #3 Circular Frosted Right Controls: CC, Audio, Settings, PiP, Fullscreen */}
            <button
              type="button"
              onClick={() => setActivePopover((p) => (p === 'subtitles' ? null : 'subtitles'))}
              aria-label="Subtitles menu"
              aria-expanded={activePopover === 'subtitles'}
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                activePopover === 'subtitles' || selectedSubtitle !== 'off'
                  ? 'bg-white text-[#000000]'
                  : 'bg-white/15 hover:bg-white/25 backdrop-blur-md text-white'
              }`}
            >
              <Subtitles className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setActivePopover((p) => (p === 'audio' ? null : 'audio'))}
              aria-label="Audio language menu"
              aria-expanded={activePopover === 'audio'}
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                activePopover === 'audio'
                  ? 'bg-white text-[#000000]'
                  : 'bg-white/15 hover:bg-white/25 backdrop-blur-md text-white'
              }`}
            >
              <Music className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setActivePopover((p) => (p === 'quality' || p === 'speed' ? null : 'quality'))}
              aria-label="Quality and speed settings"
              aria-expanded={activePopover === 'quality' || activePopover === 'speed'}
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                activePopover === 'quality' || activePopover === 'speed'
                  ? 'bg-white text-[#000000]'
                  : 'bg-white/15 hover:bg-white/25 backdrop-blur-md text-white'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={togglePiP}
              aria-label="Picture in Picture"
              className="hidden sm:flex w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white items-center justify-center transition-colors cursor-pointer"
            >
              <PictureInPicture2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Full-Width Seek Bar with Left Elapsed & Right Total Timecodes (Reference #3) */}
        <div className="flex items-center gap-4">
          <span className="text-xs sm:text-sm font-mono tabular-nums text-zinc-200 w-12 shrink-0">
            {isLive ? 'LIVE' : formatTimecode(currentTime)}
          </span>

          <div className="relative flex-1 flex items-center h-6">
            <div className="relative w-full h-1.5 rounded-full bg-white/25 overflow-hidden">
              <div
                className="h-full bg-white rounded-full"
                style={{ width: `${progressPercent}%` }}
              />
              {/* Mid-roll break indicators along timeline (Auto = cyan, Custom = amber) */}
              {!isLive &&
                duration > 0 &&
                midRollBreaks.map((brk) => {
                  const pct = Math.min(98, Math.max(2, (brk.timestampSeconds / duration) * 100));
                  return (
                    <span
                      key={brk.breakId}
                      title={`${brk.breakSource === 'custom' ? 'Custom' : 'Auto'} mid-roll break at ${formatTimecode(brk.timestampSeconds)}`}
                      className={`pointer-events-none absolute top-0 bottom-0 w-1.5 ${
                        brk.breakSource === 'custom' ? 'bg-[#D8006C]' : 'bg-[#D8006C]'
                      }`}
                      style={{ left: `${pct}%` }}
                    />
                  );
                })}
            </div>
            {!isLive && (
              <input
                type="range"
                min={0}
                max={duration || 100}
                step={1}
                value={currentTime}
                onChange={(e) => seekTo(Number(e.target.value))}
                aria-label="Seek video position"
                className="absolute inset-0 w-full opacity-0 cursor-pointer"
              />
            )}
            <div
              className="pointer-events-none absolute top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white shadow-md shadow-black/80"
              style={{ left: `calc(${progressPercent}% - 7px)` }}
            />
          </div>

          <span className="text-xs sm:text-sm font-mono tabular-nums text-zinc-300 w-12 text-right shrink-0">
            {isLive ? 'HD' : formatTimecode(duration)}
          </span>
        </div>

        {/* Bottom Info Drawer Toggle matching Reference #3 */}
        {description && (
          <div className="mt-2 flex flex-col items-center">
            <button
              type="button"
              onClick={() => setInfoExpanded((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300 hover:text-white cursor-pointer"
            >
              {infoExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              Info
            </button>
            {infoExpanded && (
              <div className="mt-3 w-full max-w-3xl p-4 rounded-xl bg-black/75 border border-white/10 text-xs sm:text-sm text-zinc-300 leading-relaxed">
                <p>{description}</p>
                <p className="text-zinc-500 text-xs mt-2">
                  TV Remote &amp; Keyboard: OK/Space (Play/Pause) · ←/→ or RW/FF (±10s) · ↑/↓ (Volume) · CH± (Episodes) · M (Mute) · F (Fullscreen) · Back/Esc (Exit)
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
