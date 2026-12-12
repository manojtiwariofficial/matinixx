import assert from 'node:assert/strict';
import test from 'node:test';
import type { ContentItem, ViewerProfile } from '../types/ott';
import {
  CONTENT_LANGUAGE_OPTIONS,
  deriveUserDisplayLabel,
  formatSelectedLanguagesLabel,
  getLanguageMatchScore,
  getLanguageOnboardingStorageKey,
  normalizeContentLanguages,
  prioritizeCatalogByLanguage,
  prioritizeHeroSlidesByLanguage,
  resolveDefaultLoginProfile,
  resolveViewerAuthAccess,
} from './languagePreference';

function makeItem(id: string, overrides: Partial<ContentItem> = {}): ContentItem {
  return {
    id,
    title: `Title ${id}`,
    slug: `title-${id}`,
    description: 'Sample movie',
    contentType: 'movie',
    status: 'published',
    posterUrl: '/poster.jpg',
    thumbnailUrl: '/thumb.jpg',
    bannerUrl: '/banner.jpg',
    artPalette: ['#000000', '#141417', '#D8006C'],
    artMotif: 'city',
    streamRef: 'hls_primary',
    trailerStreamRef: 'hls_primary',
    genres: ['Drama'],
    categories: ['Movies'],
    language: 'English',
    audioLanguages: ['English'],
    subtitleLanguages: ['English'],
    releaseYear: 2026,
    releaseDateLabel: '2026',
    runtimeMinutes: 120,
    certification: 'U/A 13+',
    matinixxRating: 8.2,
    videoQuality: '4K UHD',
    cast: [],
    crew: { director: 'A', producer: 'B', writer: 'C', cinematographer: 'D' },
    isOriginal: false,
    isFeatured: false,
    isTrending: false,
    isPopular: false,
    isNewRelease: false,
    isRegional: false,
    isKidsSafe: false,
    publishDate: '2026-01-01',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
    ...overrides,
  };
}

function makeProfile(overrides: Partial<ViewerProfile>): ViewerProfile {
  return {
    id: 'profile_main',
    userId: 'uid_1',
    name: 'Viewer',
    avatarColor: '#D8006C',
    avatarInitials: 'VI',
    isKids: false,
    isMain: true,
    maxCertification: 'A',
    preferredLanguage: 'Hindi',
    autoplayNext: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('CONTENT_LANGUAGE_OPTIONS exposes all 14 catalog video content languages', () => {
  assert.ok(CONTENT_LANGUAGE_OPTIONS.length >= 14);
  const values = CONTENT_LANGUAGE_OPTIONS.map((o) => o.value);
  assert.ok(values.includes('Hindi'));
  assert.ok(values.includes('English'));
  assert.ok(values.includes('Marathi'));
  assert.ok(values.includes('Bhojpuri'));
  assert.ok(values.includes('Tamil'));
  assert.ok(values.includes('Telugu'));
});

test('normalizeContentLanguages deduplicates and canonicalizes multi-language selections', () => {
  assert.deepEqual(normalizeContentLanguages(['hindi', 'TAMIL', 'Hindi', 'marathi']), ['Hindi', 'Tamil', 'Marathi']);
  assert.deepEqual(normalizeContentLanguages('Hindi, English, hindi'), ['Hindi', 'English']);
  assert.equal(formatSelectedLanguagesLabel(['Hindi', 'Tamil']), 'Hindi & Tamil');
  assert.equal(formatSelectedLanguagesLabel(['Hindi', 'Tamil', 'Marathi']), 'Hindi, Tamil & Marathi');
  assert.equal(
    formatSelectedLanguagesLabel(['Hindi', 'Tamil', 'Marathi', 'English']),
    'Hindi, Tamil, Marathi +1 more'
  );
});

test('getLanguageMatchScore ranks single and multi-language primary, dubbed, subtitle, and other cleanly', () => {
  const primaryTamil = makeItem('ta_1', { language: 'Tamil', audioLanguages: ['Tamil'], subtitleLanguages: ['English'] });
  const primaryHindi = makeItem('hi_1', { language: 'Hindi', audioLanguages: ['Hindi'], subtitleLanguages: ['English'] });
  const dubbedTamil = makeItem('te_dub', { language: 'Telugu', audioLanguages: ['Telugu', 'tamil'], subtitleLanguages: ['English'] });
  const subbedHindi = makeItem('en_sub', { language: 'English', audioLanguages: ['English'], subtitleLanguages: ['HINDI'] });
  const unrelated = makeItem('fr_1', { language: 'French', audioLanguages: ['French'], subtitleLanguages: ['Spanish'] });

  assert.equal(getLanguageMatchScore(primaryTamil, ['Hindi', 'Tamil']), 0);
  assert.equal(getLanguageMatchScore(primaryHindi, ['Hindi', 'Tamil']), 0);
  assert.equal(getLanguageMatchScore(dubbedTamil, ['Hindi', 'Tamil']), 1);
  assert.equal(getLanguageMatchScore(subbedHindi, ['Hindi', 'Tamil']), 2);
  assert.equal(getLanguageMatchScore(unrelated, ['Hindi', 'Tamil']), 3);
});

test('prioritizeCatalogByLanguage boosts ALL viewer-selected content languages while preserving editorial order', () => {
  const items = [
    makeItem('en_1', { language: 'English', audioLanguages: ['English'], subtitleLanguages: ['English'] }),
    makeItem('hi_sub', { language: 'Telugu', audioLanguages: ['Telugu'], subtitleLanguages: ['Hindi'] }),
    makeItem('ta_dub', { language: 'Malayalam', audioLanguages: ['Malayalam', 'Tamil'], subtitleLanguages: ['English'] }),
    makeItem('ta_1', { language: 'Tamil', audioLanguages: ['Tamil'], subtitleLanguages: ['English'] }),
    makeItem('hi_1', { language: 'Hindi', audioLanguages: ['Hindi'], subtitleLanguages: ['English'] }),
  ];

  const sorted = prioritizeCatalogByLanguage(items, ['Hindi', 'Tamil']);
  assert.deepEqual(
    sorted.map((i) => i.id),
    ['ta_1', 'hi_1', 'ta_dub', 'hi_sub', 'en_1']
  );
});

test('prioritizeHeroSlidesByLanguage brings any matching multi-language hero slides to the front', () => {
  const slides = [
    { id: 's1', content: makeItem('en_1', { language: 'English' }) },
    { id: 's2', content: makeItem('te_1', { language: 'Telugu', audioLanguages: ['Telugu'] }) },
    { id: 's3', content: makeItem('hi_1', { language: 'Hindi', audioLanguages: ['Hindi'] }) },
    { id: 's4', content: makeItem('mr_1', { language: 'Marathi', audioLanguages: ['Marathi'] }) },
  ];

  const prioritized = prioritizeHeroSlidesByLanguage(slides, ['Telugu', 'Marathi']);
  assert.deepEqual(
    prioritized.map((s) => s.id),
    ['s2', 's4', 's1', 's3']
  );
});

test('resolveDefaultLoginProfile ALWAYS picks logged-in main profile instead of Kids even when Firestore returns profile_kids first', () => {
  // Firestore returns documents sorted alphabetically by document ID: profile_kids < profile_main
  const firestoreOrder = [
    makeProfile({
      id: 'profile_kids',
      name: 'Kids',
      avatarColor: '#10b981',
      avatarInitials: 'KD',
      isKids: true,
      isMain: false,
      maxCertification: 'U/A 7+',
    }),
    makeProfile({
      id: 'profile_main',
      name: 'Viewer',
      avatarColor: '#D8006C',
      avatarInitials: 'VI',
      isKids: false,
      isMain: true,
      maxCertification: 'A',
    }),
  ];

  const { sortedProfiles, defaultProfileId } = resolveDefaultLoginProfile(firestoreOrder, 'Manoj Kumar');
  assert.equal(defaultProfileId, 'profile_main');
  assert.equal(sortedProfiles[0].id, 'profile_main');
  assert.equal(sortedProfiles[0].isKids, false);
  assert.equal(sortedProfiles[0].name, 'Manoj Kumar');
  assert.equal(sortedProfiles[0].avatarInitials, 'MK');
  assert.equal(sortedProfiles[1].id, 'profile_kids');
});

test('deriveUserDisplayLabel extracts clean display name from user profile, email, or phone', () => {
  assert.equal(deriveUserDisplayLabel({ displayName: 'Manoj Sharma', email: 'writeme.manoj@gmail.com' }), 'Manoj Sharma');
  assert.equal(deriveUserDisplayLabel({ displayName: '', email: 'writeme.manoj@gmail.com' }), 'Writeme Manoj');
  assert.equal(deriveUserDisplayLabel({ displayName: null, email: null, phoneNumber: '+919876543210' }), '+919876543210');
});

test('getLanguageOnboardingStorageKey scopes storage key cleanly per user UID', () => {
  assert.notEqual(getLanguageOnboardingStorageKey('uid_a'), getLanguageOnboardingStorageKey('uid_b'));
  assert.ok(getLanguageOnboardingStorageKey('uid_a').includes('uid_a'));
});

test('resolveViewerAuthAccess enforces login unless Firebase user or Guest Mode is active, then enforces language onboarding', () => {
  assert.equal(
    resolveViewerAuthAccess({ hasFirebaseUser: false, isGuestSession: false, hasCompletedLanguage: false }),
    'login'
  );
  assert.equal(
    resolveViewerAuthAccess({ hasFirebaseUser: false, isGuestSession: false, hasCompletedLanguage: true }),
    'login'
  );
  assert.equal(
    resolveViewerAuthAccess({ hasFirebaseUser: false, isGuestSession: true, hasCompletedLanguage: false }),
    'select-language'
  );
  assert.equal(
    resolveViewerAuthAccess({ hasFirebaseUser: false, isGuestSession: true, hasCompletedLanguage: true }),
    'app'
  );
  assert.equal(
    resolveViewerAuthAccess({ hasFirebaseUser: true, isGuestSession: false, hasCompletedLanguage: false }),
    'select-language'
  );
  assert.equal(
    resolveViewerAuthAccess({ hasFirebaseUser: true, isGuestSession: false, hasCompletedLanguage: true }),
    'app'
  );
});

