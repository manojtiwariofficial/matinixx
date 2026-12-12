import assert from 'node:assert/strict';
import test from 'node:test';
import type { ContentItem, ContinueWatchingEntry } from '../types/ott';
import {
  HERO_FALLBACK_PREVIEW_MAX_SECONDS,
  HERO_POSTER_HOLD_MS,
  buildHeroEmbedAutoplayUrl,
  buildHeroStagingRoute,
  clampResumeSeekTarget,
  getNextHeroIndex,
  mergeDashboardSelectionIntoHeroSlides,
  resolveHeroPreviewSource,
  resolveHeroPrimaryPlaybackAction,
  resolveInitialResumePosition,
  shouldAdvanceHeroPreview,
  type HeroSlideItem,
} from './heroPreviewLogic';

function makeContent(overrides: Partial<ContentItem> = {}): ContentItem {
  return {
    id: overrides.id || 'c_1',
    title: overrides.title || 'Sample Cinema',
    slug: 'sample-cinema',
    description: 'A dramatic feature.',
    contentType: 'movie',
    status: 'published',
    posterUrl: '/poster.jpg',
    thumbnailUrl: '/thumb.jpg',
    bannerUrl: '/banner.jpg',
    artPalette: ['#000000', '#141417', '#8B0000'],
    artMotif: 'city',
    streamRef: 'hls_primary',
    trailerStreamRef: 'hls_primary',
    genres: ['Action'],
    categories: ['Movies'],
    language: 'Hindi',
    audioLanguages: ['Hindi'],
    subtitleLanguages: ['English'],
    releaseYear: 2026,
    releaseDateLabel: '2026',
    runtimeMinutes: 132,
    certification: 'U/A 16+',
    matinixxRating: 8.6,
    videoQuality: '4K UHD',
    cast: [],
    crew: { director: 'A', producer: 'B', writer: 'C', cinematographer: 'D' },
    isOriginal: true,
    isFeatured: true,
    isTrending: true,
    isPopular: true,
    isNewRelease: true,
    isRegional: false,
    isKidsSafe: false,
    publishDate: '2026-01-01',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
    ...overrides,
  };
}

test('resolveHeroPreviewSource prefers trailer Bunny ID, trailer promo, or distinct trailerStreamRef before 90s fallback', () => {
  const withBunnyTrailer = makeContent({
    bunnyVideoId: 'main_bunny_1',
    trailerBunnyVideoId: 'trailer_bunny_9',
    trailerStreamRef: 'mp4_action',
  });
  const plan1 = resolveHeroPreviewSource(withBunnyTrailer);
  assert.equal(plan1.mode, 'trailer');
  assert.equal(plan1.bunnyVideoId, 'trailer_bunny_9');
  assert.equal(plan1.maxDurationSeconds, null);

  const withPromoTrailer = makeContent({
    streamRef: 'mp4_family',
    trailerStreamRef: 'mp4_family',
    promos: [
      {
        id: 'p1',
        title: 'Official Theatrical Trailer',
        type: 'trailer',
        durationLabel: '2m 10s',
        streamRef: 'mp4_action',
        thumbnailAccent: '#8B0000',
      },
    ],
  });
  const plan2 = resolveHeroPreviewSource(withPromoTrailer);
  assert.equal(plan2.mode, 'trailer');
  assert.equal(plan2.streamRef, 'mp4_action');
  assert.equal(plan2.maxDurationSeconds, null);

  const withoutTrailer = makeContent({
    streamRef: 'mp4_family',
    trailerStreamRef: 'mp4_family',
    bunnyVideoId: 'main_bunny_77',
    promos: [],
  });
  const plan3 = resolveHeroPreviewSource(withoutTrailer);
  assert.equal(plan3.mode, 'clip_90s');
  assert.equal(plan3.streamRef, 'mp4_family');
  assert.equal(plan3.bunnyVideoId, 'main_bunny_77');
  assert.equal(plan3.maxDurationSeconds, HERO_FALLBACK_PREVIEW_MAX_SECONDS);
  assert.equal(plan3.maxDurationSeconds, 90);
});

test('shouldAdvanceHeroPreview advances on trailer end or at 90 seconds for main video fallback', () => {
  assert.equal(shouldAdvanceHeroPreview({ currentTimeSeconds: 45, maxDurationSeconds: 90, ended: false }), false);
  assert.equal(shouldAdvanceHeroPreview({ currentTimeSeconds: 90, maxDurationSeconds: 90, ended: false }), true);
  assert.equal(shouldAdvanceHeroPreview({ currentTimeSeconds: 91.2, maxDurationSeconds: 90, ended: false }), true);
  assert.equal(shouldAdvanceHeroPreview({ currentTimeSeconds: 120, maxDurationSeconds: null, ended: false }), false);
  assert.equal(shouldAdvanceHeroPreview({ currentTimeSeconds: 120, maxDurationSeconds: null, ended: true }), true);
});

test('getNextHeroIndex cycles sequentially through Hero cards without overflow', () => {
  assert.equal(getNextHeroIndex(0, 6), 1);
  assert.equal(getNextHeroIndex(5, 6), 0);
  assert.equal(getNextHeroIndex(0, 1), 0);
});

test('mergeDashboardSelectionIntoHeroSlides focuses existing slide or injects dashboard card cleanly at index 0', () => {
  const c1 = makeContent({ id: 'c_1', title: 'One' });
  const c2 = makeContent({ id: 'c_2', title: 'Two' });
  const c3 = makeContent({ id: 'c_3', title: 'Three' });
  const baseSlides: HeroSlideItem[] = [
    { banner: { id: 'b1', contentId: 'c_1', contentType: 'movie', order: 1, status: 'published' }, content: c1 },
    { banner: { id: 'b2', contentId: 'c_2', contentType: 'movie', order: 2, status: 'published' }, content: c2 },
  ];

  const existing = mergeDashboardSelectionIntoHeroSlides(baseSlides, c2);
  assert.equal(existing.activeIndex, 1);
  assert.equal(existing.slides.length, 2);

  const injected = mergeDashboardSelectionIntoHeroSlides(baseSlides, c3, 3);
  assert.equal(injected.activeIndex, 0);
  assert.equal(injected.slides[0].content.id, 'c_3');
  assert.equal(injected.slides.length, 3);
});

test('resolveHeroPrimaryPlaybackAction returns play mode when unwatched and resume route with timestamp when watched', () => {
  const movie = makeContent({ id: 'mov_1', contentType: 'movie' });
  const series = makeContent({ id: 'ser_1', contentType: 'web_series' });

  const freshMovie = resolveHeroPrimaryPlaybackAction(movie, null);
  assert.equal(freshMovie.mode, 'play');
  assert.equal(freshMovie.resumeSeconds, 0);
  assert.equal(freshMovie.watchRoute, '/watch/movie/mov_1');

  const cwMovie: ContinueWatchingEntry = {
    id: 'profile_main_mov_1',
    userId: 'guest',
    profileId: 'profile_main',
    contentId: 'mov_1',
    videoId: 'mov_1',
    contentType: 'movie',
    positionSeconds: 185.7,
    durationSeconds: 600,
    completionPercent: 31,
    lastWatchedAt: '2026-12-11T00:00:00.000Z',
  };
  const resumedMovie = resolveHeroPrimaryPlaybackAction(movie, cwMovie);
  assert.equal(resumedMovie.mode, 'resume');
  assert.equal(resumedMovie.resumeSeconds, 185);
  assert.equal(resumedMovie.completionPercent, 31);
  assert.equal(resumedMovie.watchRoute, '/watch/movie/mov_1?resume=185');

  const cwEpisode: ContinueWatchingEntry = {
    id: 'profile_main_ser_1',
    userId: 'guest',
    profileId: 'profile_main',
    contentId: 'ser_1',
    videoId: 'ep_s1_e2',
    seasonId: 's1',
    episodeId: 'ep_s1_e2',
    contentType: 'web_series',
    positionSeconds: 420,
    durationSeconds: 2400,
    completionPercent: 18,
    lastWatchedAt: '2026-12-11T00:00:00.000Z',
  };
  const resumedEp = resolveHeroPrimaryPlaybackAction(series, cwEpisode);
  assert.equal(resumedEp.mode, 'resume');
  assert.equal(resumedEp.resumeSeconds, 420);
  assert.equal(resumedEp.watchRoute, '/watch/episode/ep_s1_e2?resume=420');
});

test('buildHeroStagingRoute encodes content id cleanly for Home Hero staging', () => {
  assert.equal(buildHeroStagingRoute('mov_vikram_01'), '/?hero=mov_vikram_01');
  assert.equal(buildHeroStagingRoute('a b/c'), '/?hero=a%20b%2Fc');
});

test('resolveInitialResumePosition uses saved progress or falls back to query param safely', () => {
  assert.equal(resolveInitialResumePosition(245.9, '100'), 245);
  assert.equal(resolveInitialResumePosition(0, '142.8'), 142);
  assert.equal(resolveInitialResumePosition(undefined, '95'), 95);
  assert.equal(resolveInitialResumePosition(0, 'not-a-number'), 0);
  assert.equal(resolveInitialResumePosition(0, '-10'), 0);
  assert.equal(resolveInitialResumePosition(0.4, null), 0);
});

test('clampResumeSeekTarget preserves exact timestamp inside duration and avoids EOF overrun', () => {
  assert.equal(clampResumeSeekTarget(0, 600), 0);
  assert.equal(clampResumeSeekTarget(0.8, 600), 0);
  assert.equal(clampResumeSeekTarget(12, 600), 12);
  assert.equal(clampResumeSeekTarget(3, 600), 3);
  assert.equal(clampResumeSeekTarget(599, 600), 597);
  assert.equal(clampResumeSeekTarget(900, 600), 597);
  assert.equal(clampResumeSeekTarget(120, 0), 120);
  assert.equal(clampResumeSeekTarget(2, 4), 0);
});

test('HERO_POSTER_HOLD_MS is 2000ms and buildHeroEmbedAutoplayUrl enables non-looping autoplay', () => {
  assert.equal(HERO_POSTER_HOLD_MS, 2000);
  const mutedUrl = buildHeroEmbedAutoplayUrl('https://iframe.mediadelivery.net/embed/838065/vid_1?token=abc&expires=999', true);
  assert.ok(mutedUrl.includes('autoplay=true'));
  assert.ok(mutedUrl.includes('muted=true'));
  assert.ok(mutedUrl.includes('loop=false'));
  assert.ok(mutedUrl.includes('token=abc'));

  const unmutedUrl = buildHeroEmbedAutoplayUrl('https://iframe.mediadelivery.net/embed/838065/vid_1', false);
  assert.ok(unmutedUrl.includes('muted=false'));
});

