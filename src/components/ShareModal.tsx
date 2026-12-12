import { Check, Copy, Share2, X } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../contexts/AppContext';

interface ShareModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  publicPath: string;
  description?: string;
}

export function ShareModal({ open, onClose, title, publicPath, description }: ShareModalProps) {
  const { pushToast } = useApp();
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  // Strictly share public viewer route URL — never private storage/playback URLs
  const shareUrl = `${window.location.origin}${publicPath}`;
  const shareText = `Watch "${title}" on MATINIXX`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      pushToast('Public link copied to clipboard', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      pushToast('Unable to copy link automatically', 'error');
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text: description || shareText, url: shareUrl });
        onClose();
      } catch {
        // User canceled native share sheet
      }
    } else {
      await handleCopy();
    }
  };

  const socialTargets = [
    {
      name: 'WhatsApp',
      href: `https://wa.me/?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`,
    },
    {
      name: 'X',
      href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`,
    },
    {
      name: 'Facebook',
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`,
    },
    {
      name: 'Telegram',
      href: `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Share ${title}`}
    >
      <div className="w-full max-w-md bg-[#121217] border border-white/10 rounded-2xl p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-lg font-bold text-white">Share {title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-zinc-400 mb-3">
          Share the public MATINIXX catalogue link. Stream credentials are never included.
        </p>

        <div className="flex items-center gap-2 bg-[#000000] border border-white/10 rounded-xl p-2 mb-5">
          <input
            type="text"
            readOnly
            value={shareUrl}
            aria-label="Public share URL"
            className="flex-1 bg-transparent text-xs text-zinc-200 px-2 focus:outline-none truncate font-mono"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D8006C] text-[#ECEEF0] text-xs font-semibold hover:bg-[#F20A7E] transition-colors whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy Link'}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 mb-4">
          {socialTargets.map((target) => (
            <a
              key={target.name}
              href={target.href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-medium text-zinc-200 transition-colors"
            >
              {target.name}
            </a>
          ))}
        </div>

        <button
          type="button"
          onClick={handleNativeShare}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-medium text-white transition-colors"
        >
          <Share2 className="w-4 h-4" />
          Share via Device
        </button>
      </div>
    </div>
  );
}
