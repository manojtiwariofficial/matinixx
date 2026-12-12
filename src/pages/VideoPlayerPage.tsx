import { ShieldAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo';
import { useApp } from '../contexts/AppContext';
import { OttVideoPlayer } from '../player/OttVideoPlayer';
import { episodeService } from '../services/catalogService';
import { playbackService } from '../services/userDataService';
import type { PlaybackAuthorization } from '../types/ott';
import { exitAppFullscreen } from '../utilities/fullscreenHelper';
import { resolveInitialResumePosition } from '../utilities/heroPreviewLogic';
import { PlaybackAuthorizationError, type PlaybackErrorCode } from '../utilities/playbackFallback';

export function VideoPlayerPage() {
  const { type, id } = useParams<{ type: string; id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const {
    user,
    rawCatalog,
    episodes,
    liveChannels,
    activeProfile,
    kidsMode,
    continueWatching,
    preferences,
    recordPlaybackProgress,
  } = useApp();

  const [authData, setAuthData] = useState<PlaybackAuthorization | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorCode, setAuthErrorCode] = useState<PlaybackErrorCode | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [loading, setLoading] = useState(true);

  const continueWatchingRef = useRef(continueWatching);
  continueWatchingRef.current = continueWatching;
  const versionParam = searchParams.get('version');
  const resumeParam = searchParams.get('resume');

  const resolved = useMemo(() => {
    if (type === 'live') {
      const channel = liveChannels.find((c) => c.id === id);
      if (!channel) return null;
      return {
        kind: 'live' as const,
        contentId: channel.id,
        videoId: channel.id,
        title: channel.name,
        subtitle: `${channel.currentProgram.title} · ${channel.category}`,
        description: channel.currentProgram.description,
        posterUrl: channel.bannerUrl,
        streamRef: channel.streamRef,
        certification: channel.certification,
        isLive: true,
      };
    }

    if (type === 'episode') {
      const ep = episodes.find((e) => e.id === id);
      const series = ep ? rawCatalog.find((c) => c.id === ep.seriesId) : undefined;
      if (!ep || !series) return null;
      return {
        kind: 'episode' as const,
        content: series,
        episode: ep,
        contentId: series.id,
        videoId: ep.id,
        title: `${series.title} · S${ep.seasonNumber} E${ep.episodeNumber}`,
        subtitle: ep.title,
        description: ep.synopsis,
        posterUrl: ep.thumbnailUrl || series.bannerUrl,
        streamRef: ep.streamRef,
        bunnyVideoId: ep.bunnyVideoId,
        episodeId: ep.id,
        certification: series.certification,
        skipMarkers: ep.skipMarkers,
        isLive: false,
      };
    }

    const item = rawCatalog.find((c) => c.id === id);
    if (!item) return null;

    if (type === 'series') {
      const cw = continueWatchingRef.current.find((c) => c.contentId === item.id);
      const firstEp =
        (cw?.episodeId ? episodes.find((e) => e.id === cw.episodeId) : undefined) ||
        episodes.find((e) => e.seriesId === item.id);
      if (firstEp) {
        return {
          kind: 'episode' as const,
          content: item,
          episode: firstEp,
          contentId: item.id,
          videoId: firstEp.id,
          title: `${item.title} · S${firstEp.seasonNumber} E${firstEp.episodeNumber}`,
          subtitle: firstEp.title,
          description: firstEp.synopsis,
          posterUrl: firstEp.thumbnailUrl || item.bannerUrl,
          streamRef: firstEp.streamRef,
          bunnyVideoId: firstEp.bunnyVideoId,
          episodeId: firstEp.id,
          certification: item.certification,
          skipMarkers: firstEp.skipMarkers,
          isLive: false,
        };
      }
    }

    const isTrailer = type === 'trailer';
    const selectedVersion = item.versions?.find((v) => v.id === versionParam);

    return {
      kind: isTrailer ? ('trailer' as const) : ('movie' as const),
      content: item,
      contentId: item.id,
      videoId: isTrailer ? `${item.id}_trailer` : selectedVersion?.id || item.id,
      title: isTrailer ? `${item.title} — Official Trailer` : item.title,
      subtitle: `${item.releaseYear} · ${item.certification} · ${selectedVersion?.quality || item.videoQuality}`,
      description: item.description,
      posterUrl: item.bannerUrl || item.posterUrl,
      streamRef: isTrailer ? item.trailerStreamRef : selectedVersion?.streamRef || item.streamRef,
      bunnyVideoId: isTrailer ? item.trailerBunnyVideoId : item.bunnyVideoId,
      episodeId: undefined,
      certification: item.certification,
      skipMarkers: isTrailer ? undefined : item.skipMarkers,
      isLive: false,
    };
  }, [type, id, rawCatalog, episodes, liveChannels, versionParam]);

  const authContentId = resolved?.contentId ?? '';
  const authVideoId = resolved?.videoId ?? '';
  const authStreamRef = resolved?.streamRef ?? '';
  const authBunnyVideoId = resolved && 'bunnyVideoId' in resolved ? resolved.bunnyVideoId : undefined;
  const authEpisodeId = resolved && 'episodeId' in resolved ? resolved.episodeId : undefined;
  const authCertification = resolved?.certification ?? 'U/A 13+';
  const authIsLive = resolved?.isLive ?? false;

  // Secure server-side playback authorization keyed on primitive stream identifiers
  useEffect(() => {
    if (!authContentId) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setAuthError(null);
    setAuthErrorCode(null);
    playbackService
      .authorizePlayback({
        contentId: authContentId,
        episodeId: authEpisodeId,
        profileId: activeProfile.id,
        streamRef: authStreamRef,
        bunnyVideoId: authBunnyVideoId,
        certification: authCertification,
        profileMaxCertification: activeProfile.maxCertification,
        isKidsProfile: kidsMode,
        isLive: authIsLive,
      })
      .then((res) => {
        if (!active) return;
        setAuthData(res);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof PlaybackAuthorizationError) {
          setAuthErrorCode(err.code);
          setAuthError(err.message);
        } else {
          setAuthErrorCode('UNKNOWN');
          setAuthError(err instanceof Error ? err.message : 'Unable to authorize playback.');
        }
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    authContentId,
    authVideoId,
    authEpisodeId,
    authStreamRef,
    authBunnyVideoId,
    authCertification,
    authIsLive,
    activeProfile.id,
    activeProfile.maxCertification,
    kidsMode,
    retryTick,
  ]);

  // Freeze initial resume position per videoId so saving progress never reloads the active stream
  const initialPos = useMemo(() => {
    if (!resolved || resolved.isLive || resolved.kind === 'trailer') return 0;
    const cw = continueWatchingRef.current.find(
      (c) => c.contentId === resolved.contentId && (!('episode' in resolved) || !resolved.episode || c.episodeId === resolved.episode.id)
    );
    return resolveInitialResumePosition(cw?.positionSeconds, resumeParam);
  }, [resolved, resumeParam]);

  const prevEp =
    resolved && 'episode' in resolved && resolved.episode
      ? episodeService.getPreviousEpisode(episodes, resolved.episode)
      : null;
  const nextEp =
    resolved && 'episode' in resolved && resolved.episode
      ? episodeService.getNextEpisode(episodes, resolved.episode)
      : null;

  const handleProgress = useCallback(
    (pos: number, dur: number) => {
      if (!resolved || resolved.isLive || resolved.kind === 'trailer' || !('content' in resolved) || !resolved.content) return;
      void recordPlaybackProgress({
        content: resolved.content,
        videoId: resolved.videoId,
        seasonId: 'episode' in resolved ? resolved.episode?.seasonId : undefined,
        episodeId: 'episode' in resolved ? resolved.episode?.id : undefined,
        positionSeconds: pos,
        durationSeconds: dur,
      });
    },
    [resolved, recordPlaybackProgress]
  );

  const handleExitPlayer = useCallback(() => {
    void exitAppFullscreen();
    navigate(-1);
  }, [navigate]);

  useEffect(() => {
    return () => {
      void exitAppFullscreen();
    };
  }, []);

  if (loading) {
    return (
      <div className="fixed inset-0 bg-[#000000] flex flex-col items-center justify-center text-white gap-4">
        <BrandLogo size="lg" asLink={false} />
        <div className="w-10 h-10 rounded-full border-4 border-white/15 border-t-[#D8006C] animate-spin" />
        <p className="text-sm text-[#B8BEC6]">Authorizing secure stream…</p>
      </div>
    );
  }

  if (!resolved || authError || !authData) {
    const isParentalRestriction = authErrorCode === 'PARENTAL_RESTRICTED';
    const heading = isParentalRestriction
      ? 'Playback Restricted'
      : authErrorCode === 'SERVICE_UNCONFIGURED'
        ? 'Stream Configuration Needed'
        : 'Playback Unavailable';
    return (
      <div className="fixed inset-0 bg-[#000000] flex flex-col items-center justify-center p-6">
        <div className="mb-6">
          <BrandLogo size="lg" />
        </div>
        <div className="max-w-md w-full bg-[#0D0D0F] border border-white/10 rounded-2xl p-8 text-center">
          <div className="w-12 h-12 rounded-full bg-rose-500/15 text-rose-400 flex items-center justify-center mx-auto mb-4">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="font-display text-xl font-bold text-white mb-2">{heading}</h1>
          <p className="text-sm text-zinc-400 mb-6">
            {authError || 'The requested title could not be found or is unavailable.'}
          </p>
          <div className="flex items-center justify-center gap-3 flex-wrap">
            {!isParentalRestriction && resolved && (
              <button
                type="button"
                onClick={() => setRetryTick((v) => v + 1)}
                className="px-5 py-2.5 rounded-lg bg-[#D8006C] hover:bg-[#F20A7E] text-[#ECEEF0] font-bold text-sm cursor-pointer"
              >
                Retry Playback
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate(-1)}
              className={`px-5 py-2.5 rounded-lg text-sm font-bold cursor-pointer ${
                isParentalRestriction || !resolved
                  ? 'bg-[#D8006C] text-[#ECEEF0]'
                  : 'bg-white/10 text-white hover:bg-white/15'
              }`}
            >
              Go Back
            </button>
            <Link
              to="/"
              className="px-5 py-2.5 rounded-lg bg-white/10 text-white text-sm font-medium hover:bg-white/15"
            >
              Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const trackingContext =
    resolved.kind === 'trailer'
      ? undefined
      : {
          contentId: resolved.contentId,
          profileId: activeProfile.id,
          contentType: 'content' in resolved && resolved.content ? resolved.content.contentType : resolved.kind,
          episodeId: 'episodeId' in resolved ? resolved.episodeId : undefined,
          isSignedIn: Boolean(user),
        };

  const skipAdsParam = searchParams.get('skipAds') === '1';
  const adContext =
    resolved.kind === 'live' || resolved.kind === 'trailer'
      ? undefined
      : {
          contentId: resolved.contentId,
          genre: 'content' in resolved && resolved.content ? resolved.content.genres[0] : undefined,
          language: 'content' in resolved && resolved.content ? resolved.content.language : undefined,
          skipAds: skipAdsParam,
        };

  return (
    <div className="fixed inset-0 z-50 bg-black" data-player-fullscreen-shell="true">
      <OttVideoPlayer
        title={resolved.title}
        subtitle={resolved.subtitle}
        description={resolved.description}
        posterUrl={resolved.posterUrl}
        authorization={authData}
        initialPositionSeconds={initialPos}
        isLive={resolved.isLive}
        trackingContext={trackingContext}
        adContext={adContext}
        skipMarkers={'skipMarkers' in resolved ? resolved.skipMarkers : undefined}
        hasPreviousEpisode={Boolean(prevEp)}
        hasNextEpisode={Boolean(nextEp)}
        nextEpisodeLabel={nextEp ? `S${nextEp.seasonNumber} E${nextEp.episodeNumber} · ${nextEp.title}` : undefined}
        autoplayNextEpisode={activeProfile.autoplayNext && preferences.autoplayNextEpisode}
        onBack={handleExitPlayer}
        onPreviousEpisode={prevEp ? () => navigate(`/watch/episode/${prevEp.id}`) : undefined}
        onNextEpisode={nextEp ? () => navigate(`/watch/episode/${nextEp.id}`) : undefined}
        onProgress={handleProgress}
      />
    </div>
  );
}
