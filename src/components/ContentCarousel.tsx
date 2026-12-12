import { ChevronLeft, ChevronRight } from 'lucide-react';
import { memo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import type { ContentItem, ContinueWatchingEntry } from '../types/ott';
import type { OttCardVariant } from '../utilities/ottCardStandards';
import { MovieCard } from './MovieCard';

interface ContentCarouselProps {
  title: string;
  subtitle?: string;
  items: ContentItem[];
  continueMap?: Map<string, ContinueWatchingEntry>;
  onRemoveContinue?: (contentId: string) => void;
  seeAllTo?: string;
  variant?: OttCardVariant;
  onPreviewSelect?: (item: ContentItem) => void;
  onLoadToHero?: (item: ContentItem, continueEntry?: ContinueWatchingEntry) => void;
  activePreviewId?: string | null;
}

export const ContentCarousel = memo(function ContentCarousel({
  title,
  subtitle,
  items,
  continueMap,
  onRemoveContinue,
  seeAllTo,
  variant = 'landscape',
  onPreviewSelect,
  onLoadToHero,
  activePreviewId = null,
}: ContentCarouselProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const { t } = useLanguage();

  // Do not show empty sections if no content is available
  if (!items || items.length === 0) return null;

  const scrollByAmount = (direction: 'left' | 'right') => {
    const el = scrollerRef.current;
    if (!el) return;
    const distance = Math.max(360, Math.round(el.clientWidth * 0.78));
    el.scrollBy({ left: direction === 'right' ? distance : -distance, behavior: 'smooth' });
  };

  return (
    <section
      className="py-5 md:py-6 cv-row"
      aria-label={title}
      data-row-variant={variant}
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        <div className="flex items-end justify-between gap-4 mb-4">
          <div>
            <h2 className="font-display text-lg sm:text-xl md:text-2xl font-bold text-[#ECEEF0] tracking-tight">
              {title}
            </h2>
            {subtitle && <p className="text-xs sm:text-sm text-[#B8BEC6]/75 mt-0.5">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {seeAllTo && (
              <Link
                to={seeAllTo}
                className="text-xs sm:text-sm font-medium text-[#B8BEC6]/80 hover:text-[#FF3B9A] transition-colors mr-2 whitespace-nowrap"
              >
                {t('home.exploreAll')}
              </Link>
            )}
            <button
              type="button"
              data-tv-skip="true"
              onClick={() => scrollByAmount('left')}
              aria-label={`Scroll ${title} left`}
              className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#0D0D0F] border border-[#B8BEC6]/15 text-[#B8BEC6] hover:border-[#D8006C]/75 hover:text-[#ECEEF0] transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-tv-skip="true"
              onClick={() => scrollByAmount('right')}
              aria-label={`Scroll ${title} right`}
              className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#0D0D0F] border border-[#B8BEC6]/15 text-[#B8BEC6] hover:border-[#D8006C]/75 hover:text-[#ECEEF0] transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div
          ref={scrollerRef}
          data-tv-row="true"
          className={`flex overflow-x-auto no-scrollbar py-2 px-1 scroll-smooth snap-x snap-mandatory ${
            variant === 'top10' ? 'gap-5 sm:gap-6 items-end' : 'gap-4'
          }`}
        >
          {items.map((item, idx) => (
            <div key={item.id} className="snap-start">
              <MovieCard
                item={item}
                continueEntry={continueMap?.get(item.id)}
                onRemoveContinue={onRemoveContinue}
                variant={variant}
                rank={variant === 'top10' ? idx + 1 : undefined}
                onPreviewSelect={onPreviewSelect}
                onLoadToHero={onLoadToHero}
                isHeroPreviewActive={activePreviewId === item.id}
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
});
