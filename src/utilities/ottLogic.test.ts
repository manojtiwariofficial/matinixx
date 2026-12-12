import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCompletionPercent,
  evaluatePlaybackProgress,
  evaluateSubscriptionEntitlement,
  filterAndSortCatalog,
  filterCatalogForProfile,
  formatRuntime,
  formatTimecode,
  getPersonalizedRecommendations,
  getSimilarContent,
  hashPinClient,
  isContentAllowedForProfile,
  isValidSafeUrl,
  searchCatalog,
  slugifyTitle,
} from './ottLogic';
import type { ContentItem } from '../types/ott';

const sampleBase: Omit<ContentItem, 'id' | 'title' | 'slug' | 'certification' | 'isKidsSafe' | 'genres' | 'language'> = {
  description: 'Sample synopsis',
  contentType: 'movie',
  status: 'published',
  posterUrl: '',
  thumbnailUrl: '',
  bannerUrl: '',
  artPalette: ['#111115', '#222229', '#E50914'],
  artMotif: 'city',
  streamRef: 'hls_primary',
  trailerStreamRef: 'mp4_action',
  categories: ['Trending Now'],
  audioLanguages: ['Hindi', 'English'],
  subtitleLanguages: ['English', 'Hindi'],
  releaseYear: 2025,
  releaseDateLabel: 'May 2025',
  runtimeMinutes: 120,
  imdbRating: 8.2,
  matinixxRating: 8.6,
  videoQuality: '4K UHD',
  cast: [{ id: 'c1', name: 'Kabir Sen', character: 'Vikram', avatarColor: '#334155', initials: 'KS' }],
  crew: { director: 'Aarav Mehta', producer: 'Neha Rao', writer: 'Rohan Iyer', cinematographer: 'Dev Kapoor' },
  isOriginal: true,
  isFeatured: true,
  isTrending: true,
  isPopular: true,
  isNewRelease: true,
  isRegional: false,
  publishDate: '2025-05-01',
  createdAt: '2025-05-01T00:00:00Z',
  updatedAt: '2025-05-01T00:00:00Z',
};

const catalog: ContentItem[] = [
  { ...sampleBase, id: 'm1', title: 'Vikram Rana', slug: 'vikram-rana', certification: 'U/A 16+', isKidsSafe: false, genres: ['Action', 'Thriller'], language: 'Hindi' },
  { ...sampleBase, id: 'm2', title: 'Starlight Kingdom', slug: 'starlight-kingdom', certification: 'U', isKidsSafe: true, genres: ['Animation', 'Family'], language: 'English', releaseYear: 2026 },
  { ...sampleBase, id: 'm3', title: 'Midnight Raid', slug: 'midnight-raid', certification: 'A', isKidsSafe: false, genres: ['Crime', 'Thriller'], language: 'Tamil', imdbRating: 8.9 },
  { ...sampleBase, id: 'm4', title: 'Draft Film', slug: 'draft-film', status: 'draft', certification: 'U', isKidsSafe: true, genres: ['Family'], language: 'Hindi' },
];

test('Kids Mode and certification filtering strictly block adult and unpublished titles', () => {
  const kidsResult = filterCatalogForProfile(catalog, null, true);
  assert.deepEqual(kidsResult.map((i) => i.id), ['m2']);

  assert.equal(isContentAllowedForProfile(catalog[3], null, false), false);
  assert.equal(
    isContentAllowedForProfile(catalog[2], { isKids: false, maxCertification: 'U/A 13+' }, false),
    false
  );
  assert.equal(
    isContentAllowedForProfile(catalog[0], { isKids: false, maxCertification: 'U/A 16+' }, false),
    true
  );
});

test('Playback progress rules prevent short accidental views from marking completed', () => {
  const shortClick = evaluatePlaybackProgress(4, 1800);
  assert.equal(shortClick.shouldKeepInContinueWatching, false);
  assert.equal(shortClick.isCompleted, false);

  const midWatch = evaluatePlaybackProgress(600, 1800);
  assert.equal(midWatch.completionPercent, 33);
  assert.equal(midWatch.shouldKeepInContinueWatching, true);
  assert.equal(midWatch.isCompleted, false);

  const finished = evaluatePlaybackProgress(1700, 1800);
  assert.equal(finished.isCompleted, true);
  assert.equal(finished.shouldKeepInContinueWatching, false);
  assert.equal(computeCompletionPercent(1800, 1800), 100);
});

test('Search and filter engines match title, actor, director, genre, and language', () => {
  assert.equal(searchCatalog(catalog, 'Vikram')[0]?.id, 'm1');
  assert.equal(searchCatalog(catalog, 'Aarav Mehta').length, 3);
  assert.equal(searchCatalog(catalog, 'Tamil')[0]?.id, 'm3');
  assert.equal(searchCatalog(catalog, 'Draft').length, 0);

  const filtered = filterAndSortCatalog(catalog, { genre: 'Thriller', minRating: 8.5 });
  assert.deepEqual(filtered.map((i) => i.id), ['m3']);
});

test('Recommendation engine excludes disliked items and boosts matching genres', () => {
  const recs = getPersonalizedRecommendations(
    catalog,
    [{ id: 'h1', userId: 'u1', profileId: 'p1', contentId: 'm1', title: 'Vikram Rana', contentType: 'movie', watchedSeconds: 1000, completed: true, watchedAt: '2025-05-02' }],
    [],
    [{ id: 'r1', userId: 'u1', profileId: 'p1', contentId: 'm2', sentiment: 'dislike', updatedAt: '2025-05-02' }],
    'Tamil',
    ['crime']
  );
  assert.equal(recs.some((r) => r.id === 'm2'), false);
  assert.equal(recs[0]?.id, 'm3');

  const similar = getSimilarContent(catalog[0], catalog);
  assert.equal(similar[0]?.id, 'm3');
});

test('Formatters and security validators behave deterministically', () => {
  assert.equal(formatTimecode(1319), '21:59');
  assert.equal(formatTimecode(3665), '1:01:05');
  assert.equal(formatRuntime(115), '1h 55m');
  assert.equal(isValidSafeUrl('javascript:alert(1)'), false);
  assert.equal(isValidSafeUrl('https://matinixx.app/watch/1'), true);
  assert.equal(isValidSafeUrl('/src/assets/images/test.jpg'), true);
  assert.ok(hashPinClient('1234').startsWith('pin_'));
  assert.equal(hashPinClient('1234'), hashPinClient('1234'));
  assert.equal(hashPinClient('abcd'), '');
  assert.equal(slugifyTitle('Vikram Rana: Beyond!'), 'vikram-rana-beyond');
});

test('Subscription entitlement evaluator handles active, expiring soon, expired, and past_due states', () => {
  const now = Date.parse('2026-06-01T00:00:00Z');
  const active = evaluateSubscriptionEntitlement(
    { tier: 'premium', status: 'active', currentPeriodEnd: '2026-06-20T00:00:00Z' },
    now
  );
  assert.equal(active.isActive, true);
  assert.equal(active.effectiveTier, 'premium');
  assert.equal(active.renewalWarning, false);

  const renewingSoon = evaluateSubscriptionEntitlement(
    { tier: 'standard', status: 'active', currentPeriodEnd: '2026-06-04T00:00:00Z' },
    now
  );
  assert.equal(renewingSoon.isActive, true);
  assert.equal(renewingSoon.renewalWarning, true);
  assert.equal(renewingSoon.daysRemaining, 3);

  const expired = evaluateSubscriptionEntitlement(
    { tier: 'premium', status: 'active', currentPeriodEnd: '2026-05-25T00:00:00Z' },
    now
  );
  assert.equal(expired.isExpired, true);
  assert.equal(expired.effectiveTier, 'free');

  const pastDue = evaluateSubscriptionEntitlement(
    { tier: 'basic', status: 'past_due', currentPeriodEnd: '2026-06-20T00:00:00Z' },
    now
  );
  assert.equal(pastDue.isExpired, true);
  assert.equal(pastDue.effectiveTier, 'free');
});
