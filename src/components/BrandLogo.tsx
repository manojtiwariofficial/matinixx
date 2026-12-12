import { Link } from 'react-router-dom';

export const MATINIXX_LOGO_URL = '/assets/aistudio/logo_matinixx.png';

interface BrandLogoProps {
  to?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  asLink?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  xs: 'h-7 sm:h-8',
  sm: 'h-8 sm:h-9',
  md: 'h-10 sm:h-11',
  lg: 'h-14 sm:h-16',
  xl: 'h-16 sm:h-20',
};

export function BrandLogo({ to = '/', size = 'md', asLink = true, className = '' }: BrandLogoProps) {
  const imgElement = (
    <img
      src={MATINIXX_LOGO_URL}
      alt="MATINIXX"
      width={2172}
      height={724}
      decoding="async"
      draggable={false}
      className={`${SIZE_CLASSES[size]} w-auto max-w-full object-contain select-none block shrink-0 drop-shadow-[0_2px_10px_rgba(216,0,108,0.22)] transition-transform duration-200 group-hover/logo:scale-[1.02]`}
    />
  );

  if (!asLink) {
    return (
      <span className={`inline-flex items-center shrink-0 select-none ${className}`} aria-label="MATINIXX">
        {imgElement}
      </span>
    );
  }

  return (
    <Link
      to={to}
      aria-label="MATINIXX Home"
      data-tv-focusable="true"
      className={`group/logo inline-flex items-center shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D8006C] ${className}`}
    >
      {imgElement}
    </Link>
  );
}
