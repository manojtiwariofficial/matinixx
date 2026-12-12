import type { ContentItem } from '../types/ott';

export type OttCardVariant = 'landscape' | 'poster' | 'square' | 'short' | 'top10';

export interface OttCardDimensionSpec {
  variant: OttCardVariant | 'hero';
  label: string;
  aspectRatio: string;
  aspectClass: string;
  recommendedPx: string;
  useCase: string;
}

export const OTT_CARD_SPECS: Record<OttCardVariant | 'hero', OttCardDimensionSpec> = {
  landscape: {
    variant: 'landscape',
    label: 'Landscape Thumbnail',
    aspectRatio: '16:9',
    aspectClass: 'aspect-video',
    recommendedPx: '1920 × 1080',
    useCase: 'Episodes, Continue Watching rows, and standard TV/web grids',
  },
  poster: {
    variant: 'poster',
    label: 'Vertical Poster',
    aspectRatio: '2:3',
    aspectClass: 'aspect-[2/3]',
    recommendedPx: '1000 × 1500',
    useCase: 'Movies, series covers, and mobile app carousels',
  },
  square: {
    variant: 'square',
    label: 'Square Card',
    aspectRatio: '1:1',
    aspectClass: 'aspect-square',
    recommendedPx: '1080 × 1080',
    useCase: 'Cast/crew profiles, live channels, sports, and audio/music',
  },
  hero: {
    variant: 'hero',
    label: 'Hero / Featured Banner',
    aspectRatio: '16:6 / 21:9',
    aspectClass: 'md:aspect-[16/6] xl:aspect-[21/9]',
    recommendedPx: '1920 × 720 / 2560 × 1080',
    useCase: 'Top-of-screen spotlight sliders on Smart TVs and web',
  },
  short: {
    variant: 'short',
    label: 'Vertical Short / Clip',
    aspectRatio: '9:16',
    aspectClass: 'aspect-[9/16]',
    recommendedPx: '1080 × 1920',
    useCase: 'Mobile trailers, previews, and vertical short-form feeds',
  },
  top10: {
    variant: 'top10',
    label: 'Top 10 Ranked Poster',
    aspectRatio: '2:3',
    aspectClass: 'aspect-[2/3]',
    recommendedPx: '1000 × 1500',
    useCase: 'MATINIXX Top 10 ranked vertical posters with 1–10 numerals',
  },
};

/**
 * Computes the MATINIXX Top 10 ranked list (ranks 1 through 10)
 * deterministically from published catalog items.
 */
export function getTopTenItems(catalog: ContentItem[], limit = 10): ContentItem[] {
  const seen = new Set<string>();
  const unique = catalog.filter((item) => {
    if (!item?.id || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });

  const scoreItem = (item: ContentItem): number => {
    let score = (item.imdbRating ?? item.matinixxRating ?? 7.0) * 10;
    if (item.isTrending) score += 28;
    if (item.isPopular) score += 20;
    if (item.isOriginal) score += 12;
    if (item.isNewRelease) score += 8;
    return score;
  };

  return [...unique]
    .sort((a, b) => {
      const diff = scoreItem(b) - scoreItem(a);
      if (diff !== 0) return diff;
      return a.title.localeCompare(b.title);
    })
    .slice(0, Math.min(10, Math.max(1, limit)));
}
