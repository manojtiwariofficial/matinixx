import { Lock, ShieldCheck, Sparkles } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ContentCarousel } from '../components/ContentCarousel';
import { MovieCard } from '../components/MovieCard';
import { useApp } from '../contexts/AppContext';
import { hashPinClient } from '../utilities/ottLogic';

export function KidsModePage() {
  const { catalog, liveChannels, activeProfile, profiles, kidsMode, toggleKidsMode } = useApp();
  const navigate = useNavigate();
  const [pinPromptOpen, setPinPromptOpen] = useState(false);
  const [pinValue, setPinValue] = useState('');
  const [pinError, setPinError] = useState('');

  const mainProfile = profiles.find((p) => p.isMain);
  const kidsSafeCatalog = useMemo(
    () => catalog.filter((item) => item.isKidsSafe && (item.certification === 'U' || item.certification === 'U/A 7+')),
    [catalog]
  );

  const kidsLiveChannels = useMemo(
    () => liveChannels.filter((c) => c.certification === 'U' || c.certification === 'U/A 7+'),
    [liveChannels]
  );

  const handleExitKids = () => {
    if (mainProfile?.pinHash) {
      setPinPromptOpen(true);
      setPinError('');
      setPinValue('');
      return;
    }
    toggleKidsMode(false);
    navigate('/');
  };

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mainProfile?.pinHash && hashPinClient(pinValue) !== mainProfile.pinHash) {
      setPinError('Incorrect 4-digit parental PIN.');
      return;
    }
    toggleKidsMode(false);
    setPinPromptOpen(false);
    navigate('/');
  };

  return (
    <div className="pt-20 pb-16 min-h-screen bg-gradient-to-b from-[#091c18] via-[#080f12] to-[#000000]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        {/* Kids Header Banner */}
        <section className="rounded-3xl bg-gradient-to-r from-[#0e2e27] via-[#13382e] to-[#1a2b1c] border border-emerald-400/20 p-6 sm:p-10 mb-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300 mb-2">
              <ShieldCheck className="w-4 h-4" />
              MATINIXX Kids Safe Space · Rated U & U/A 7+ Only
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-white tracking-tight mb-3">
              Wonder, Fables & Family Adventures
            </h1>
            <p className="text-sm sm:text-base text-emerald-100/80">
              All mature, thriller, and restricted titles are filtered out across browsing, search, Live TV, and video playback.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {kidsMode ? (
              <button
                type="button"
                onClick={handleExitKids}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white text-[#000000] font-bold text-sm hover:bg-zinc-200 cursor-pointer"
              >
                {mainProfile?.pinHash && <Lock className="w-4 h-4" />}
                Exit Kids Mode
              </button>
            ) : (
              <button
                type="button"
                onClick={() => toggleKidsMode(true)}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-400 text-[#000000] font-bold text-sm hover:bg-emerald-300 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                Lock Kids Mode On
              </button>
            )}
            <Link
              to="/profiles/manage"
              className="px-4 py-3 rounded-xl bg-black/30 border border-white/15 text-sm font-medium text-white hover:bg-black/45"
            >
              Parental Controls
            </Link>
          </div>
        </section>

        {/* Kids Catalog Grid */}
        <section className="mb-10">
          <h2 className="font-display text-2xl font-bold text-white mb-5">
            Kids & Family Picks ({kidsSafeCatalog.length})
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-4 gap-y-8">
            {kidsSafeCatalog.map((item) => (
              <MovieCard key={item.id} item={item} />
            ))}
          </div>
        </section>

        {/* Kids Live TV Channels */}
        {kidsLiveChannels.length > 0 && (
          <section className="mb-10">
            <h2 className="font-display text-xl font-bold text-white mb-4">Kids Live Channels</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {kidsLiveChannels.map((ch) => (
                <Link
                  key={ch.id}
                  to={`/watch/live/${ch.id}`}
                  className="p-5 rounded-2xl bg-[#11191a] border border-emerald-400/20 hover:border-emerald-400/50 transition-colors flex items-center gap-4"
                >
                  <div
                    className="w-14 h-14 rounded-xl flex items-center justify-center font-display font-extrabold text-sm text-[#ECEEF0] shrink-0"
                    style={{ backgroundColor: ch.logoAccent }}
                  >
                    {ch.shortCode}
                  </div>
                  <div className="min-w-0">
                    <p className="font-display font-bold text-white">{ch.name}</p>
                    <p className="text-xs text-emerald-300 mt-0.5 truncate">{ch.currentProgram.title}</p>
                    <p className="text-xs text-zinc-400 mt-0.5">{ch.certification} · {ch.language}</p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>

      <ContentCarousel
        title="Animated & Magical Stories"
        items={kidsSafeCatalog.filter((i) => i.genres.includes('Animation') || i.genres.includes('Family'))}
      />

      {/* PIN Modal when exiting Kids Mode with parental PIN */}
      {pinPromptOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handlePinSubmit} className="w-full max-w-sm bg-[#141417] border border-white/15 rounded-2xl p-6">
            <h2 className="font-display text-lg font-bold text-white mb-1">Enter Parental PIN</h2>
            <p className="text-xs text-zinc-400 mb-4">
              Enter the 4-digit PIN set on {activeProfile.name} or your main profile to exit Kids Mode.
            </p>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pinValue}
              onChange={(e) => setPinValue(e.target.value.replace(/\D/g, ''))}
              placeholder="4-digit PIN"
              aria-label="Parental PIN"
              className="w-full px-4 py-3 rounded-xl bg-[#000000] border border-white/15 text-center text-xl tracking-[0.5em] text-white font-mono mb-3"
              autoFocus
            />
            {pinError && <p className="text-xs text-rose-400 mb-3">{pinError}</p>}
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-[#D8006C] text-[#ECEEF0] font-bold text-sm cursor-pointer"
              >
                Unlock
              </button>
              <button
                type="button"
                onClick={() => setPinPromptOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-white/10 text-zinc-200 text-sm cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
