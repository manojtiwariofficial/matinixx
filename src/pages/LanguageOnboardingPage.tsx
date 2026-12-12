import { ArrowRight, Check, Film, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo';
import { useApp } from '../contexts/AppContext';
import {
  CONTENT_LANGUAGE_OPTIONS,
  formatSelectedLanguagesLabel,
  normalizeContentLanguages,
} from '../utilities/languagePreference';

export function LanguageOnboardingPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isGuestSession, authReady, contentLanguages, setContentLanguages, pushToast } = useApp();

  const [selectedLanguages, setSelectedLanguages] = useState<string[]>(() =>
    contentLanguages.length > 0 ? contentLanguages : ['Hindi']
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (contentLanguages.length > 0) {
      setSelectedLanguages(contentLanguages);
    }
  }, [contentLanguages]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#000000] flex flex-col items-center justify-center gap-4 px-4">
        <BrandLogo size="lg" asLink={false} />
        <div className="w-8 h-8 rounded-full border-3 border-white/15 border-t-[#D8006C] animate-spin" />
      </div>
    );
  }

  if (!user && !isGuestSession) {
    return <Navigate to="/login" replace />;
  }

  const fromPath =
    typeof (location.state as { from?: string } | null)?.from === 'string' &&
    (location.state as { from: string }).from !== '/login' &&
    (location.state as { from: string }).from !== '/select-language'
      ? (location.state as { from: string }).from
      : '/';

  const toggleLanguage = (langValue: string) => {
    setSelectedLanguages((prev) => {
      const exists = prev.some((l) => l.toLowerCase() === langValue.toLowerCase());
      if (exists) {
        return prev.filter((l) => l.toLowerCase() !== langValue.toLowerCase());
      }
      return [...prev, langValue];
    });
  };

  const handleSelectAll = () => {
    setSelectedLanguages(CONTENT_LANGUAGE_OPTIONS.map((o) => o.value));
  };

  const handleClear = () => {
    setSelectedLanguages([]);
  };

  const allSelected = selectedLanguages.length === CONTENT_LANGUAGE_OPTIONS.length;

  const handleContinue = async () => {
    const cleaned = normalizeContentLanguages(selectedLanguages);
    if (cleaned.length === 0) {
      pushToast('Please select at least one video content language.', 'error');
      return;
    }

    setSaving(true);
    try {
      const saved = await setContentLanguages(cleaned);
      const label = formatSelectedLanguagesLabel(saved, 3);
      pushToast(
        `Video content languages saved: ${label}. Movies & shows in these languages will appear first.`,
        'success'
      );
      navigate(fromPath, { replace: true });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="min-h-screen bg-[#000000] text-[#ECEEF0] flex flex-col items-center justify-center px-4 py-10 sm:py-14"
      data-testid="language-onboarding-page"
    >
      <div className="mb-7">
        <BrandLogo size="lg" asLink={false} />
      </div>

      <div className="w-full max-w-3xl bg-[#141417] border border-white/10 rounded-2xl p-6 sm:p-8 shadow-2xl">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-6">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#D8006C]/15 border border-[#D8006C]/35 flex items-center justify-center shrink-0">
              <Film className="w-5 h-5 text-[#FF3B9A]" />
            </div>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight">
                Select Your Video Content Languages
              </h1>
              <p className="text-sm text-zinc-400 mt-1">
                Choose one or more languages for movies, web series & trailers. This only customizes video recommendations—your website interface language stays separate.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={allSelected ? handleClear : handleSelectAll}
              className="px-3 py-1.5 rounded-lg bg-white/[0.06] border border-white/10 hover:border-[#D8006C]/60 text-xs font-semibold text-[#ECEEF0] transition-colors cursor-pointer"
            >
              {allSelected ? 'Clear All' : 'Select All'}
            </button>
            {selectedLanguages.length > 0 && !allSelected && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Clear selected languages"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/[0.04] border border-white/10 hover:border-white/25 text-xs text-zinc-400 hover:text-white transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            )}
          </div>
        </div>

        <div
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 sm:gap-3 mb-7"
          role="group"
          aria-label="Video content languages (select multiple)"
        >
          {CONTENT_LANGUAGE_OPTIONS.map((opt) => {
            const isSelected = selectedLanguages.some((l) => l.toLowerCase() === opt.value.toLowerCase());
            return (
              <button
                key={opt.value}
                type="button"
                role="checkbox"
                aria-checked={isSelected}
                data-tv-focusable="true"
                data-content-language={opt.value}
                onClick={() => toggleLanguage(opt.value)}
                className={`relative flex flex-col items-start justify-between p-3.5 rounded-xl border text-left transition-all cursor-pointer min-h-[78px] ${
                  isSelected
                    ? 'bg-[#D8006C]/20 border-[#D8006C] ring-2 ring-[#D8006C]/45 text-white'
                    : 'bg-[#09090B] border-white/10 text-zinc-300 hover:border-[#D8006C]/60 hover:bg-white/[0.04]'
                }`}
              >
                <div className="w-full flex items-center justify-between gap-2">
                  <span className="font-display text-base font-bold leading-snug text-white">
                    {opt.nativeLabel}
                  </span>
                  <span
                    className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition-colors ${
                      isSelected
                        ? 'bg-[#D8006C] border-[#D8006C] text-white'
                        : 'border-white/20 bg-transparent text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </span>
                </div>
                <span className="text-xs text-zinc-400 mt-1.5">{opt.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-5 border-t border-white/10">
          <div className="text-xs text-zinc-400">
            {selectedLanguages.length > 0 ? (
              <>
                <span className="text-[#FF3B9A] font-bold">{selectedLanguages.length} selected:</span>{' '}
                <span className="text-white font-semibold">
                  {formatSelectedLanguagesLabel(selectedLanguages, 4)}
                </span>
              </>
            ) : (
              <span className="text-amber-300 font-medium">
                Select at least 1 video language to continue.
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={saving || selectedLanguages.length === 0}
            data-tv-initial="true"
            data-tv-focusable="true"
            data-testid="language-continue-btn"
            onClick={handleContinue}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#D8006C] hover:bg-[#F20A7E] text-[#ECEEF0] font-bold text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-lg shadow-[#D8006C]/20"
          >
            <span>{saving ? 'Saving Preferences…' : 'Continue to MATINIXX'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
