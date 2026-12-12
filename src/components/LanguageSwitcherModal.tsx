import { Check, Globe, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useLanguage } from '../contexts/LanguageContext';

export function LanguageSwitcherModal() {
  const { language, languages, setLanguage, t, switcherOpen, closeSwitcher } = useLanguage();
  const firstActiveRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!switcherOpen) return;
    const handleTvBack = (e: Event) => {
      e.preventDefault();
      closeSwitcher();
    };
    window.addEventListener('matinixx:tv-back', handleTvBack);
    const focusTimer = window.setTimeout(() => {
      firstActiveRef.current?.focus();
    }, 40);
    return () => {
      window.removeEventListener('matinixx:tv-back', handleTvBack);
      window.clearTimeout(focusTimer);
    };
  }, [switcherOpen, closeSwitcher]);

  if (!switcherOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('lang.modalTitle')}
      onClick={(e) => {
        if (e.target === e.currentTarget) closeSwitcher();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#0C0D11] border border-[#D8006C]/75 shadow-2xl shadow-black/90 overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#D8006C]/25 border border-[#D8006C]/75 text-[#FF3B9A] flex items-center justify-center shrink-0">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#ECEEF0]">
                {t('lang.modalTitle')}
              </h2>
              <p className="text-xs text-[#B8BEC6]/80 mt-0.5">{t('lang.modalSubtitle')}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeSwitcher}
            aria-label={t('lang.close')}
            className="p-2 rounded-lg text-[#B8BEC6] hover:text-[#ECEEF0] hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-2 gap-2.5 max-h-[65vh] overflow-y-auto">
          {languages.map((opt) => {
            const isActive = opt.code === language;
            return (
              <button
                key={opt.code}
                ref={isActive ? firstActiveRef : undefined}
                type="button"
                data-tv-focusable="true"
                aria-pressed={isActive}
                onClick={() => {
                  setLanguage(opt.code, true);
                  closeSwitcher();
                }}
                className={`flex items-center justify-between gap-2 px-4 py-3 rounded-xl border text-left transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#D8006C]/18 border-[#D8006C] text-[#ECEEF0] shadow-md shadow-[#D8006C]/10'
                    : 'bg-white/[0.04] border-white/10 text-[#B8BEC6] hover:bg-white/[0.08] hover:border-[#D8006C]/75 hover:text-[#ECEEF0]'
                }`}
              >
                <div className="min-w-0">
                  <p className="font-display font-bold text-sm text-[#ECEEF0] truncate">
                    {opt.nativeLabel}
                  </p>
                  <p className="text-[11px] text-[#B8BEC6]/75 truncate">{opt.label}</p>
                </div>
                {isActive && (
                  <span className="w-6 h-6 rounded-full bg-[#D8006C] text-[#ECEEF0] flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
