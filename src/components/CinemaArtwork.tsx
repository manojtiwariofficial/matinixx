import { memo, useState } from 'react';
import type { ContentItem } from '../types/ott';

interface CinemaArtworkProps {
  src?: string;
  alt: string;
  title: string;
  subtitle?: string;
  palette?: [string, string, string];
  motif?: ContentItem['artMotif'];
  variant?: 'poster' | 'backdrop' | 'thumbnail';
  eager?: boolean;
  className?: string;
}

function MotifIllustration({ motif = 'city', accent }: { motif?: ContentItem['artMotif']; accent: string }) {
  switch (motif) {
    case 'cosmos':
      return (
        <svg viewBox="0 0 400 500" className="w-full h-full opacity-45" aria-hidden="true">
          <circle cx="260" cy="180" r="88" fill={accent} fillOpacity="0.22" />
          <ellipse cx="260" cy="180" rx="160" ry="34" transform="rotate(-18 260 180)" fill="none" stroke={accent} strokeWidth="2.5" strokeOpacity="0.6" />
          <circle cx="90" cy="110" r="2" fill="#fff" fillOpacity="0.8" />
          <circle cx="150" cy="65" r="1.5" fill="#fff" fillOpacity="0.6" />
          <circle cx="330" cy="95" r="2" fill="#fff" fillOpacity="0.7" />
          <path d="M0 390 L110 340 L210 375 L310 330 L400 365 L400 500 L0 500 Z" fill="#000000" fillOpacity="0.75" />
        </svg>
      );
    case 'court':
      return (
        <svg viewBox="0 0 400 500" className="w-full h-full opacity-40" aria-hidden="true">
          <rect x="45" y="130" width="24" height="270" fill={accent} fillOpacity="0.35" />
          <rect x="125" y="130" width="24" height="270" fill={accent} fillOpacity="0.35" />
          <rect x="250" y="130" width="24" height="270" fill={accent} fillOpacity="0.35" />
          <rect x="330" y="130" width="24" height="270" fill={accent} fillOpacity="0.35" />
          <polygon points="20,130 200,55 380,130" fill={accent} fillOpacity="0.28" />
          <rect x="20" y="400" width="360" height="18" fill={accent} fillOpacity="0.45" />
        </svg>
      );
    case 'desert':
      return (
        <svg viewBox="0 0 400 500" className="w-full h-full opacity-45" aria-hidden="true">
          <circle cx="200" cy="180" r="72" fill={accent} fillOpacity="0.35" />
          <path d="M0 330 Q110 270 220 325 T400 305 L400 500 L0 500 Z" fill="#0c0a09" fillOpacity="0.65" />
          <path d="M0 385 Q140 340 280 390 T400 370 L400 500 L0 500 Z" fill="#000000" fillOpacity="0.88" />
        </svg>
      );
    case 'mountain':
      return (
        <svg viewBox="0 0 400 500" className="w-full h-full opacity-45" aria-hidden="true">
          <polygon points="0,390 120,180 235,390" fill={accent} fillOpacity="0.25" />
          <polygon points="145,400 280,150 400,400" fill={accent} fillOpacity="0.38" />
          <path d="M0 390 L400 390 L400 500 L0 500 Z" fill="#000000" fillOpacity="0.8" />
        </svg>
      );
    case 'neon':
    case 'stage':
      return (
        <svg viewBox="0 0 400 500" className="w-full h-full opacity-45" aria-hidden="true">
          <circle cx="200" cy="210" r="110" fill="none" stroke={accent} strokeWidth="2" strokeOpacity="0.55" />
          <circle cx="200" cy="210" r="76" fill="none" stroke={accent} strokeWidth="1.5" strokeOpacity="0.4" />
          <circle cx="200" cy="210" r="34" fill={accent} fillOpacity="0.35" />
          <line x1="60" y1="360" x2="340" y2="360" stroke={accent} strokeWidth="2" strokeOpacity="0.5" />
        </svg>
      );
    case 'forest':
      return (
        <svg viewBox="0 0 400 500" className="w-full h-full opacity-45" aria-hidden="true">
          <polygon points="80,380 120,170 160,380" fill={accent} fillOpacity="0.26" />
          <polygon points="180,390 235,130 290,390" fill={accent} fillOpacity="0.34" />
          <polygon points="270,385 320,190 370,385" fill={accent} fillOpacity="0.22" />
          <circle cx="235" cy="240" r="10" fill="#D8006C" fillOpacity="0.7" />
        </svg>
      );
    case 'archive':
      return (
        <svg viewBox="0 0 400 500" className="w-full h-full opacity-40" aria-hidden="true">
          <rect x="70" y="95" width="260" height="310" rx="8" fill="none" stroke={accent} strokeWidth="2" strokeOpacity="0.55" />
          <rect x="95" y="120" width="210" height="260" rx="4" fill="none" stroke={accent} strokeWidth="1" strokeOpacity="0.35" />
          <line x1="200" y1="95" x2="200" y2="405" stroke={accent} strokeWidth="1.2" strokeOpacity="0.35" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 400 500" className="w-full h-full opacity-40" aria-hidden="true">
          <rect x="35" y="210" width="46" height="220" fill={accent} fillOpacity="0.24" />
          <rect x="95" y="155" width="60" height="275" fill={accent} fillOpacity="0.32" />
          <rect x="172" y="115" width="74" height="315" fill={accent} fillOpacity="0.26" />
          <rect x="262" y="175" width="52" height="255" fill={accent} fillOpacity="0.3" />
          <rect x="328" y="220" width="42" height="210" fill={accent} fillOpacity="0.22" />
        </svg>
      );
  }
}

export const CinemaArtwork = memo(function CinemaArtwork({
  src,
  alt,
  title,
  subtitle,
  palette = ['#141417', '#24242e', '#D8006C'],
  motif = 'city',
  variant = 'poster',
  eager = false,
  className = '',
}: CinemaArtworkProps) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(src && !failed);

  if (showImage) {
    return (
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={eager ? 'high' : 'low'}
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  const [bgA, bgB, accent] = palette;
  return (
    <div
      className={`relative w-full h-full overflow-hidden select-none flex flex-col justify-end ${className}`}
      style={{
        background: `radial-gradient(circle at 75% 22%, ${bgB} 0%, ${bgA} 68%, #070709 100%)`,
      }}
      role="img"
      aria-label={alt}
    >
      <div className="absolute inset-0">
        <MotifIllustration motif={motif} accent={accent} />
      </div>
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />
      <div
        className="absolute top-0 inset-x-0 h-[2px] opacity-65"
        style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }}
      />
      {variant !== 'backdrop' && (
        <div className="relative z-10 p-3.5 md:p-4">
          {subtitle && (
            <p className="text-[11px] font-medium tracking-wide text-zinc-300/85 mb-1 truncate">
              {subtitle}
            </p>
          )}
          <p className="font-display font-bold text-white text-base md:text-lg leading-tight line-clamp-2">
            {title}
          </p>
        </div>
      )}
    </div>
  );
});
