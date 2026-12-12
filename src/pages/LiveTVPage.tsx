import { Maximize2, Radio, Tv } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../contexts/AppContext';
import { OttVideoPlayer } from '../player/OttVideoPlayer';
import { playbackService } from '../services/userDataService';
import type { PlaybackAuthorization } from '../types/ott';
import { requestImmediateFullscreen } from '../utilities/fullscreenHelper';

export function LiveTVPage() {
  const { liveChannels, activeProfile, kidsMode } = useApp();
  const navigate = useNavigate();
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [activeChannelId, setActiveChannelId] = useState<string>('');
  const [authData, setAuthData] = useState<PlaybackAuthorization | null>(null);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(liveChannels.map((c) => c.category)))],
    [liveChannels]
  );

  const visibleChannels = useMemo(
    () =>
      selectedCategory === 'All'
        ? liveChannels
        : liveChannels.filter((c) => c.category === selectedCategory),
    [liveChannels, selectedCategory]
  );

  const activeChannel =
    visibleChannels.find((c) => c.id === activeChannelId) || visibleChannels[0] || null;
  const activeId = activeChannel?.id ?? '';
  const activeStreamRef = activeChannel?.streamRef ?? '';
  const activeCertification = activeChannel?.certification ?? 'U';

  useEffect(() => {
    if (!activeId) return;
    let active = true;
    playbackService
      .authorizePlayback({
        contentId: activeId,
        streamRef: activeStreamRef,
        certification: activeCertification,
        profileMaxCertification: activeProfile.maxCertification,
        isKidsProfile: kidsMode,
        isLive: true,
      })
      .then((res) => {
        if (active) setAuthData(res);
      })
      .catch(() => {
        if (active) setAuthData(null);
      });
    return () => {
      active = false;
    };
  }, [activeId, activeStreamRef, activeCertification, activeProfile.maxCertification, kidsMode]);

  return (
    <div className="pt-24 pb-16 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-semibold text-rose-400 inline-flex items-center gap-1.5 mb-1">
            <Radio className="w-3.5 h-3.5" />
            HLS Live Broadcast Channels
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">Live TV</h1>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-[#D8006C] text-[#ECEEF0]'
                  : 'bg-white/[0.06] text-zinc-300 hover:bg-white/15'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {activeChannel ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Live Player Frame */}
          <div className="lg:col-span-8 space-y-4">
            <div className="aspect-video rounded-2xl overflow-hidden bg-black border border-white/10">
              {authData ? (
                <OttVideoPlayer
                  key={activeChannel.id}
                  title={activeChannel.name}
                  subtitle={activeChannel.currentProgram.title}
                  description={activeChannel.currentProgram.description}
                  posterUrl={activeChannel.bannerUrl}
                  authorization={authData}
                  isLive
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-zinc-400 text-sm">
                  Connecting to live HLS feed…
                </div>
              )}
            </div>

            <div className="p-5 rounded-2xl bg-[#141417] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-zinc-400 mb-1">
                  <span className="inline-flex items-center gap-1.5 font-bold text-rose-400">
                    <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                    LIVE
                  </span>
                  <span>·</span>
                  <span>{activeChannel.category}</span>
                  <span>·</span>
                  <span>{activeChannel.language}</span>
                  <span>·</span>
                  <span className="tabular-nums">{activeChannel.viewerCountLabel}</span>
                </div>
                <h2 className="font-display text-xl font-bold text-white">
                  {activeChannel.currentProgram.title}
                </h2>
                <p className="text-sm text-zinc-400 mt-1">
                  {activeChannel.currentProgram.description}
                </p>
                <p className="text-xs text-zinc-500 mt-2 tabular-nums">
                  Up Next ({activeChannel.nextProgram.timeRange}):{' '}
                  <span className="text-zinc-300">{activeChannel.nextProgram.title}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  void requestImmediateFullscreen(document.documentElement);
                  navigate(`/watch/live/${activeChannel.id}`);
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-xs whitespace-nowrap shrink-0 hover:bg-[#F20A7E] cursor-pointer"
              >
                <Maximize2 className="w-4 h-4" />
                Fullscreen Player
              </button>
            </div>
          </div>

          {/* Live Channel Switcher List */}
          <div className="lg:col-span-4 space-y-2.5">
            <h2 className="font-display text-sm font-semibold text-zinc-300 mb-2">
              Authorized Channels ({visibleChannels.length})
            </h2>
            {visibleChannels.map((channel) => {
              const selected = channel.id === activeChannel.id;
              return (
                <button
                  key={channel.id}
                  type="button"
                  onClick={() => setActiveChannelId(channel.id)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-colors flex items-start gap-3.5 cursor-pointer ${
                    selected
                      ? 'bg-white/10 border-[#D8006C]'
                      : 'bg-[#141417] border-white/[0.07] hover:border-white/20'
                  }`}
                >
                  <div
                    className="w-12 h-12 rounded-xl flex items-center justify-center font-display font-extrabold text-xs text-white shrink-0"
                    style={{ backgroundColor: channel.logoAccent }}
                  >
                    {channel.shortCode}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-display font-bold text-sm text-white truncate">
                        {channel.name}
                      </p>
                      <span className="text-[11px] font-bold text-rose-400 shrink-0">LIVE</span>
                    </div>
                    <p className="text-xs text-zinc-300 truncate mt-0.5">
                      {channel.currentProgram.title}
                    </p>
                    <p className="text-[11px] text-zinc-500 truncate mt-0.5 tabular-nums">
                      {channel.currentProgram.timeRange} · Next: {channel.nextProgram.title}
                    </p>
                    <div className="mt-2 h-1 w-full bg-white/10 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#D8006C]"
                        style={{ width: `${channel.currentProgram.progressPercent}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="p-12 rounded-2xl bg-[#141417] border border-white/10 text-center">
          <Tv className="w-10 h-10 text-zinc-500 mx-auto mb-3" />
          <h2 className="font-display text-xl font-bold text-white mb-2">No Live Channels Available</h2>
          <p className="text-sm text-zinc-400">
            No published channels match the current category or Kids Mode restrictions.
          </p>
        </div>
      )}
    </div>
  );
}
