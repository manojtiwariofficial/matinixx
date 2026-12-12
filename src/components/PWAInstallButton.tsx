import { Download, Monitor, Smartphone, Tv, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, isSmartTv, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    if (!showGuide) return;
    const handleTvBack = (e: Event) => {
      e.preventDefault();
      setShowGuide(false);
    };
    window.addEventListener('matinixx:tv-back', handleTvBack);
    return () => window.removeEventListener('matinixx:tv-back', handleTvBack);
  }, [showGuide]);

  // Hide install CTA when already running as an installed TV / standalone app
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        data-tv-focusable="true"
        data-testid="pwa-install-button"
        onClick={() => void handleClick()}
        aria-label={isInstallable ? 'Install MATINIXX TV App' : 'Install MATINIXX App on TV or Device'}
        className={
          compact
            ? 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#ECEEF0] bg-[#D8006C]/20 border border-[#D8006C]/50 hover:bg-[#D8006C] hover:border-[#D8006C] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
            : 'inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold text-[#ECEEF0] bg-[#D8006C] hover:bg-[#F20A7E] transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-md shadow-[#D8006C]/20'
        }
      >
        {isSmartTv ? <Tv className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
        <span>{isInstallable ? 'Install App' : isSmartTv ? 'Install TV App' : 'Get TV App'}</span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install MATINIXX TV App"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#0D0D0F] border border-[#B8BEC6]/20 p-6 shadow-2xl text-[#ECEEF0]">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#D8006C]/20 border border-[#D8006C]/40 flex items-center justify-center shrink-0">
                  <Tv className="w-5 h-5 text-[#FF3B9A]" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold text-white">Install MATINIXX TV App</h3>
                  <p className="text-xs text-[#B8BEC6]/80">Full-screen OTT app with TV Remote support</p>
                </div>
              </div>
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="p-1.5 rounded-lg text-[#B8BEC6] hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-2.5 text-sm text-[#B8BEC6] mb-5">
                <p className="flex items-center gap-2 font-semibold text-white">
                  <Smartphone className="w-4 h-4 text-[#FF3B9A]" />
                  iPhone / iPad (Safari)
                </p>
                <ol className="list-decimal list-inside space-y-1.5 text-xs leading-relaxed">
                  <li>Tap the <strong>Share</strong> button in the Safari toolbar.</li>
                  <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                  <li>Tap <strong>Add</strong> to launch MATINIXX full screen.</li>
                </ol>
              </div>
            ) : (
              <div className="space-y-4 text-xs text-[#B8BEC6] mb-5">
                <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10 space-y-1.5">
                  <p className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Tv className="w-4 h-4 text-[#FF3B9A]" />
                    Smart TV (Android TV, Fire TV, JioPages, TV Bro)
                  </p>
                  <p className="leading-relaxed">
                    Open your TV browser menu and choose <strong>Add to Home Screen / Install App</strong> (or pin MATINIXX to the TV launcher). Use D-Pad Up/Down/Left/Right, OK, and Back keys for full remote control.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-white/[0.04] border border-white/10 space-y-1.5">
                  <p className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Monitor className="w-4 h-4 text-[#FF3B9A]" />
                    Chrome / Edge / Android Phone
                  </p>
                  <p className="leading-relaxed">
                    Click the <strong>Install</strong> icon in the address bar or browser menu (⋮ → <strong>Install MATINIXX</strong>) to launch directly as a standalone OTT app.
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              data-tv-initial="true"
              data-tv-focusable="true"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-xl bg-[#D8006C] hover:bg-[#F20A7E] text-[#ECEEF0] font-bold text-sm transition-colors cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};
