import test from 'node:test';
import assert from 'node:assert/strict';
import type { ContentItem } from '../types/ott';
import { getTopTenItems, OTT_CARD_SPECS } from './ottCardStandards';

function makeItem(id: string, overrides: Partial<ContentItem> = {}): ContentItem {
  return {
    id,
    slug: id,
    title: `Title ${id}`,
    description: 'Sample OTT title',
    contentType: 'movie',
    releaseYear: 2026,
    releaseDateLabel: '2026',
    runtimeMinutes: 120,
    language: 'Hindi',
    audioLanguages: ['Hindi'],
    subtitleLanguages: ['English'],
    genres: ['Action'],
    categories: ['Movies'],
    certification: 'U/A 16+',
    videoQuality: '4K UHD',
    imdbRating: 7.5,
    matinixxRating: 7.5,
    posterUrl: '/poster.jpg',
    thumbnailUrl: '/thumb.jpg',
    bannerUrl: '/banner.jpg',
    streamRef: 'hls_primary',
    trailerStreamRef: 'hls_primary',
    publishDate: '2026-01-01',
    isKidsSafe: false,
    isFeatured: false,
    isTrending: false,
    isPopular: false,
    isNewRelease: false,
    isOriginal: false,
    isRegional: false,
    status: 'published',
    cast: [],
    crew: { director: 'Director', producer: 'Producer', writer: 'Writer', cinematographer: 'DP' },
    artPalette: ['#000000', '#121216', '#D8006C'],
    artMotif: 'city',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

test('OTT_CARD_SPECS defines all 5 standard OTT card aspect ratios accurately', () => {
  assert.equal(OTT_CARD_SPECS.landscape.aspectRatio, '16:9');
  assert.equal(OTT_CARD_SPECS.poster.aspectRatio, '2:3');
  assert.equal(OTT_CARD_SPECS.square.aspectRatio, '1:1');
  assert.equal(OTT_CARD_SPECS.hero.aspectRatio, '16:6 / 21:9');
  assert.equal(OTT_CARD_SPECS.short.aspectRatio, '9:16');
  assert.equal(OTT_CARD_SPECS.top10.aspectRatio, '2:3');
});

test('getTopTenItems deduplicates, prioritizes trending/popular/highest-rated, and caps at 10 items', () => {
  const items = Array.from({ length: 14 }, (_, idx) =>
    makeItem(`m_${idx + 1}`, {
      imdbRating: 6.5 + (idx % 5) * 0.4,
      isTrending: idx === 11,
      isPopular: idx === 11 || idx === 3,
      isOriginal: idx === 11,
    })
  );
  // Add duplicate ID to ensure deduplication
  items.push(makeItem('m_12', { imdbRating: 9.9, isTrending: true }));

  const top10 = getTopTenItems(items);
  assert.equal(top10.length, 10);
  assert.equal(top10[0].id, 'm_12');
  assert.equal(new Set(top10.map((i) => i.id)).size, 10);
});
