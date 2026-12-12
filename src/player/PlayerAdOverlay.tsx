import { ArrowUpRight, Megaphone, ShieldCheck, SkipForward } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AdBreakSource, ServedAdDecision, VideoAdPlacementType } from '../../shared/contracts';
import { platformApiService } from '../services/platformApiService';
import { normalizeTvRemoteKey } from '../utilities/tvRemoteNavigation';

interface PlayerAdOverlayProps {
  ad: ServedAdDecision;
  slotLabel: 'Pre-Roll Advertisement' | 'Mid-Roll Advertisement' | 'Post-Roll Advertisement';
  contentId?: string;
  playbackSessionId?: string;
  placementType?: VideoAdPlacementType;
  breakSource?: AdBreakSource;
  onFinish: () => void;
  onBack?: () => void;
}

export function PlayerAdOverlay({
  ad,
  slotLabel,
  contentId,
  playbackSessionId,
  placementType,
  breakSource,
  onFinish,
  onBack,
}: PlayerAdOverlayProps) {
  const totalSeconds = Math.max(5, ad.durationSeconds || 8);
  const isSkippable = ad.isSkippable !== false && (ad.skipAfterSeconds === undefined || ad.skipAfterSeconds > 0);
  const skipAfter = isSkippable ? Math.max(3, Math.min(totalSeconds, ad.skipAfterSeconds || 5)) : totalSeconds;

  const [elapsed, setElapsed] = useState(0);
  const [creativeFailed, setCreativeFailed] = useState(false);
  const impressionSentRef = useRef<string | null>(null);
  const terminalEventSentRef = useRef(false);
  const finishedRef = useRef(false);

  const eventBase = {
    contentId,
    adBreakId: ad.adBreakId,
    playbackSessionId,
    placementType,
    breakSource,
  };

  const finishOnce = (outcome: 'complete' | 'skip' | 'error', reason?: string) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    if (ad.campaignId && !terminalEventSentRef.current) {
      terminalEventSentRef.current = true;
      void platformApiService
        .recordAdEvent({
          eventId: `${ad.requestId}_${outcome}`,
          campaignId: ad.campaignId,
          eventType: outcome,
          reason,
          ...eventBase,
        })
        .catch(() => {});
    }
    onFinish();
  };

  // Fire Verified Impression once when the ad starts rendering
  useEffect(() => {
    if (!ad.campaignId || impressionSentRef.current === ad.requestId) return;
    impressionSentRef.current = ad.requestId;
    void platformApiService
      .recordAdEvent({
        eventId: `${ad.requestId}_imp`,
        campaignId: ad.campaignId,
        eventType: 'impression',
        ...eventBase,
      })
      .catch(() => {});
  }, [ad.campaignId, ad.requestId]);

  // Countdown timer
  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsed((prev) => {
        const next = prev + 1;
        if (next >= totalSeconds) {
          window.clearInterval(timer);
          window.setTimeout(() => finishOnce('complete'), 0);
          return totalSeconds;
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [totalSeconds]);

  const remaining = Math.max(0, totalSeconds - elapsed);
  const skipCountdown = Math.max(0, skipAfter - elapsed);
  const canSkip = isSkippable && skipCountdown === 0;
  const progressPct = Math.min(100, (elapsed / totalSeconds) * 100);

  // Smart TV remote support during advertisement
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const action = normalizeTvRemoteKey(e);
      if ((action === 'select' || action === 'fast_forward') && canSkip) {
        e.preventDefault();
        e.stopPropagation();
        finishOnce('skip');
      } else if (action === 'back' && onBack) {
        e.preventDefault();
        e.stopPropagation();
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [canSkip, onBack]);

  const handleCtaClick = () => {
    if (!ad.campaignId) return;
    void platformApiService
      .recordAdEvent({
        eventId: `${ad.requestId}_clk_${Date.now()}`,
        campaignId: ad.campaignId,
        eventType: 'click',
        ...eventBase,
      })
      .catch(() => {});
  };

  const handleVideoCreativeError = () => {
    setCreativeFailed(true);
    if (ad.campaignId) {
      void platformApiService
        .recordAdEvent({
          eventId: `${ad.requestId}_err`,
          campaignId: ad.campaignId,
          eventType: 'error',
          reason: 'video_creative_load_error',
          ...eventBase,
        })
        .catch(() => {});
    }
    // Never leave viewer on a blank screen — smoothly resume if creative cannot play
    window.setTimeout(() => finishOnce('error', 'video_creative_load_error'), 800);
  };

  return (
    <div
      data-testid="player-ad-overlay"
      role="dialog"
      aria-label={slotLabel}
      className="absolute inset-0 z-40 bg-[#000000] flex flex-col justify-between p-5 sm:p-8"
    >
      {/* Background Video Creative (if advertiser supplied an MP4 URL) or Cinema Slate */}
      {ad.videoAdUrl && !creativeFailed ? (
        <video
          src={ad.videoAdUrl}
          autoPlay
          muted
          playsInline
          onEnded={() => finishOnce('complete')}
          onError={handleVideoCreativeError}
          className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none"
        />
      ) : (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 30% 30%, rgba(216, 0, 108,0.16), rgba(13,15,20,0.92) 55%, #000000 100%)',
          }}
        />
      )}

      {/* Top Bar: Ad Label + Watch & Earn Paused Compliance Notice */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 pl-[96px] sm:pl-[124px]">
        <div className="flex items-center gap-2.5">
          <span className="px-2.5 py-1 rounded bg-[#D8006C] text-[#ECEEF0] text-xs font-bold uppercase tracking-wider">
            Ad
          </span>
          <span className="text-xs sm:text-sm font-medium text-[#ECEEF0] tabular-nums">
            {slotLabel} · Resuming in 0:{String(remaining).padStart(2, '0')}
          </span>
        </div>

        <div className="inline-flex items-center gap-1.5 text-xs text-[#B8BEC6]">
          <ShieldCheck className="w-4 h-4 text-[#FF3B9A] shrink-0" />
          <span>Watch &amp; Earn tracking paused during advertisement</span>
        </div>
      </div>

      {/* Center Commercial Card */}
      <div className="relative z-10 max-w-xl mx-auto w-full text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-[#D8006C]/25 border border-[#D8006C]/75 text-[#FF3B9A] flex items-center justify-center mx-auto">
          <Megaphone className="w-7 h-7" />
        </div>
        <p className="text-xs uppercase tracking-widest text-[#FF3B9A] font-semibold">
          {ad.adSource === 'ad_network' ? 'MATINIXX Ad Network' : 'MATINIXX Direct Sponsor'}
          {ad.isSampleData ? ' · Sample Creative' : ''}
        </p>
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#ECEEF0]">
          {ad.campaignName}
        </h2>
        <p className="text-sm text-[#B8BEC6]/85">
          Presented by <span className="text-white font-semibold">{ad.companyName}</span>. Supporting 100% Free OTT cinema on MATINIXX.
        </p>
        {ad.clickThroughUrl && (
          <div className="pt-1">
            <a
              href={ad.clickThroughUrl}
              onClick={handleCtaClick}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white transition-colors"
            >
              {ad.ctaLabel || 'Learn More'}
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          </div>
        )}
      </div>

      {/* Bottom Progress + Skip Action */}
      <div className="relative z-10 space-y-3">
        <div className="flex items-center justify-between gap-4">
          <p className="text-[11px] text-zinc-400 max-w-xl">{ad.complianceNotice}</p>

          {isSkippable ? (
            <button
              type="button"
              disabled={!canSkip}
              onClick={() => finishOnce('skip')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors tabular-nums ${
                canSkip
                  ? 'bg-[#D8006C] text-[#ECEEF0] hover:bg-[#F20A7E] cursor-pointer'
                  : 'bg-white/10 text-zinc-400 border border-white/10 cursor-not-allowed'
              }`}
            >
              <SkipForward className="w-4 h-4" />
              {canSkip ? 'Skip Ad & Play Movie' : `Skip in ${skipCountdown}s`}
            </button>
          ) : (
            <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-white/10 text-zinc-300 border border-white/10 tabular-nums whitespace-nowrap shrink-0">
              Non-skippable · 0:{String(remaining).padStart(2, '0')}
            </span>
          )}
        </div>

        <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
          <div
            className="h-full bg-[#D8006C] transition-all duration-1000 ease-linear"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>
    </div>
  );
}

