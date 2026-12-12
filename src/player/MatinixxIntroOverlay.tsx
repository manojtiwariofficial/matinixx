import { SkipForward, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { normalizeTvRemoteKey } from '../utilities/tvRemoteNavigation';

export const MATINIXX_INTRO_VIDEO_URL =
  '/assets/aistudio/matinixx_intro_magenta.mp4';

interface MatinixxIntroOverlayProps {
  onComplete: () => void;
  onBack?: () => void;
}

export function MatinixxIntroOverlay({ onComplete, onBack }: MatinixxIntroOverlayProps) {
  const { t } = useLanguage();
  const videoRef = useRef<HTMLVideoElement>(null);
  const completedRef = useRef(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isFadingOut, setIsFadingOut] = useState(false);

  const finishIntro = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    setIsFadingOut(true);
    window.setTimeout(() => {
      onComplete();
    }, 280);
  }, [onComplete]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let cancelled = false;

    const startPlayback = async () => {
      try {
        video.muted = false;
        setIsMuted(false);
        await video.play();
      } catch {
        if (cancelled) return;
        // Browser autoplay policy blocked unmuted playback: seamlessly start muted
        try {
          video.muted = true;
          setIsMuted(true);
          await video.play();
        } catch {
          if (!cancelled) finishIntro();
        }
      }
    };

    void startPlayback();

    // Safety guard: never hang indefinitely if a restricted environment cannot decode the MP4
    const safetyTimeout = window.setTimeout(() => {
      if (!cancelled) finishIntro();
    }, 14_000);

    return () => {
      cancelled = true;
      window.clearTimeout(safetyTimeout);
    };
  }, [finishIntro]);

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !video.muted;
    video.muted = nextMuted;
    setIsMuted(nextMuted);
    if (video.paused) {
      void video.play().catch(() => {});
    }
  }, []);

  // Smart TV remote & keyboard controls during intro bumper
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const action = normalizeTvRemoteKey(e);
      if (action === 'select' || action === 'fast_forward' || action === 'channel_up') {
        e.preventDefault();
        e.stopPropagation();
        finishIntro();
      } else if (action === 'mute' || e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        e.stopPropagation();
        toggleMute();
      } else if (action === 'back') {
        e.preventDefault();
        e.stopPropagation();
        if (onBack) onBack();
        else finishIntro();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [finishIntro, toggleMute, onBack]);

  return (
    <div
      data-testid="matinixx-intro-overlay"
      role="region"
      aria-label="MATINIXX Official Intro"
      className={`absolute inset-0 z-50 bg-black flex items-center justify-center overflow-hidden transition-opacity duration-300 ${
        isFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <video
        ref={videoRef}
        src={MATINIXX_INTRO_VIDEO_URL}
        playsInline
        preload="auto"
        onEnded={finishIntro}
        onError={finishIntro}
        className="w-full h-full object-contain bg-black"
      />

      {/* Subtle Cinema Corner Controls: Sound Toggle + Skip Intro */}
      <div className="absolute bottom-6 right-6 z-10 flex items-center gap-2.5">
        <button
          type="button"
          onClick={toggleMute}
          aria-label={isMuted ? 'Unmute MATINIXX intro' : 'Mute MATINIXX intro'}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-black/65 hover:bg-black/85 border border-white/15 backdrop-blur-md text-xs font-medium text-white/90 transition-colors cursor-pointer"
        >
          {isMuted ? <VolumeX className="w-4 h-4 text-[#FF3B9A]" /> : <Volume2 className="w-4 h-4 text-[#FF3B9A]" />}
          <span>{isMuted ? t('player.unmute') : t('player.soundOn')}</span>
        </button>

        <button
          type="button"
          onClick={finishIntro}
          aria-label="Skip MATINIXX intro"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-black/65 hover:bg-white/15 border border-white/20 backdrop-blur-md text-xs font-semibold text-white transition-colors cursor-pointer"
        >
          <SkipForward className="w-3.5 h-3.5" />
          <span>{t('player.skipIntro')}</span>
        </button>
      </div>
    </div>
  );
}
