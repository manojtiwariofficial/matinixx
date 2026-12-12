import type { ContentItem, ViewerProfile } from '../types/ott';

const LANGUAGE_ONBOARDING_KEY_PREFIX = 'matinixx_lang_onboarded_v1_';
const CONTENT_LANGUAGES_KEY_PREFIX = 'matinixx_content_languages_v1_';
export const GUEST_SESSION_STORAGE_KEY = 'matinixx_guest_session_v1';

export type ViewerAuthGateDecision = 'login' | 'select-language' | 'app';

export function isGuestSessionActive(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(GUEST_SESSION_STORAGE_KEY) === 'active';
  } catch {
    return false;
  }
}

export function setGuestSessionActive(active: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (active) {
      window.localStorage.setItem(GUEST_SESSION_STORAGE_KEY, 'active');
    } else {
      window.localStorage.removeItem(GUEST_SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage restrictions in private browsing
  }
}

export function resolveViewerAuthAccess(params: {
  hasFirebaseUser: boolean;
  isGuestSession: boolean;
  hasCompletedLanguage: boolean;
}): ViewerAuthGateDecision {
  if (!params.hasFirebaseUser && !params.isGuestSession) {
    return 'login';
  }
  if (!params.hasCompletedLanguage) {
    return 'select-language';
  }
  return 'app';
}

export interface ContentLanguageOption {
  value: string;
  label: string;
  nativeLabel: string;
}

export const CONTENT_LANGUAGE_OPTIONS: ReadonlyArray<ContentLanguageOption> = [
  { value: 'Hindi', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { value: 'English', label: 'English', nativeLabel: 'English' },
  { value: 'Marathi', label: 'Marathi', nativeLabel: 'मराठी' },
  { value: 'Bhojpuri', label: 'Bhojpuri', nativeLabel: 'भोजपुरी' },
  { value: 'Gujarati', label: 'Gujarati', nativeLabel: 'ગુજરાતી' },
  { value: 'Bengali', label: 'Bengali', nativeLabel: 'বাংলা' },
  { value: 'Punjabi', label: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ' },
  { value: 'Haryanvi', label: 'Haryanvi', nativeLabel: 'हरियाणवी' },
  { value: 'Telugu', label: 'Telugu', nativeLabel: 'తెలుగు' },
  { value: 'Tamil', label: 'Tamil', nativeLabel: 'தமிழ்' },
  { value: 'Malayalam', label: 'Malayalam', nativeLabel: 'മലയാളം' },
  { value: 'Kannada', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ' },
  { value: 'Urdu', label: 'Urdu', nativeLabel: 'اردو' },
  { value: 'Nepali', label: 'Nepali', nativeLabel: 'नेपाली' },
];

const CANONICAL_LANGUAGE_MAP = new Map<string, string>(
  CONTENT_LANGUAGE_OPTIONS.map((opt) => [opt.value.toLowerCase(), opt.value])
);

const GENERIC_PROFILE_NAMES = new Set(['viewer', 'guest', 'guest viewer', 'user', 'profile']);

function normalizeLang(value?: string | null): string {
  return (value || '').trim().toLowerCase();
}

export function normalizeContentLanguages(input?: string | string[] | null): string[] {
  const rawList: string[] = [];
  if (Array.isArray(input)) {
    rawList.push(...input);
  } else if (typeof input === 'string' && input.trim()) {
    rawList.push(...input.split(','));
  }

  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of rawList) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(CANONICAL_LANGUAGE_MAP.get(key) || trimmed);
  }
  return result;
}

export function getLanguageOnboardingStorageKey(uid: string): string {
  return `${LANGUAGE_ONBOARDING_KEY_PREFIX}${uid}`;
}

export function getContentLanguagesStorageKey(uid: string): string {
  return `${CONTENT_LANGUAGES_KEY_PREFIX}${uid}`;
}

export function hasCompletedLanguageSelection(uid: string | null | undefined): boolean {
  if (!uid || typeof window === 'undefined') return false;
  try {
    return Boolean(window.localStorage.getItem(getLanguageOnboardingStorageKey(uid)));
  } catch {
    return false;
  }
}

export function markLanguageSelectionCompleted(uid: string, langValue: string): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getLanguageOnboardingStorageKey(uid), langValue);
  } catch {
    // Ignore storage restriction in private mode
  }
}

export function getSavedContentLanguages(
  uid: string | null | undefined,
  fallbackPrimary?: string | string[] | null
): string[] {
  if (uid && typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(getContentLanguagesStorageKey(uid));
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        const normalized = normalizeContentLanguages(
          Array.isArray(parsed) ? (parsed as string[]) : typeof parsed === 'string' ? parsed : []
        );
        if (normalized.length > 0) return normalized;
      }
    } catch {
      // Ignore malformed storage entry
    }
  }

  const fallback = normalizeContentLanguages(fallbackPrimary);
  return fallback.length > 0 ? fallback : ['Hindi'];
}

export function saveContentLanguages(uid: string, languages: string[]): string[] {
  const normalized = normalizeContentLanguages(languages);
  const finalSelection = normalized.length > 0 ? normalized : ['Hindi'];

  if (uid && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(getContentLanguagesStorageKey(uid), JSON.stringify(finalSelection));
      markLanguageSelectionCompleted(uid, finalSelection.join(','));
    } catch {
      // Ignore storage restriction in private mode
    }
  }
  return finalSelection;
}

export function clearLanguageSelectionFlag(uid?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (uid) {
      window.localStorage.removeItem(getLanguageOnboardingStorageKey(uid));
      return;
    }
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(LANGUAGE_ONBOARDING_KEY_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage restriction
  }
}

export function formatSelectedLanguagesLabel(languages: string[], maxVisible = 3): string {
  const normalized = normalizeContentLanguages(languages);
  if (normalized.length === 0) return 'Hindi';
  if (normalized.length === 1) return normalized[0];
  if (normalized.length === 2) return `${normalized[0]} & ${normalized[1]}`;
  if (normalized.length <= maxVisible) {
    return `${normalized.slice(0, -1).join(', ')} & ${normalized[normalized.length - 1]}`;
  }
  const head = normalized.slice(0, maxVisible).join(', ');
  return `${head} +${normalized.length - maxVisible} more`;
}

/**
 * Computes a deterministic multi-language preference tier for sorting:
 * 0 = Primary catalog language matches ANY viewer-selected content language
 * 1 = Available in dubbed audio languages for ANY selected language
 * 2 = Available in subtitle languages for ANY selected language
 * 3 = Other languages
 */
export function getLanguageMatchScore(
  item: ContentItem,
  preferredLanguages?: string | string[] | null
): number {
  const targets = normalizeContentLanguages(preferredLanguages).map(normalizeLang);
  if (targets.length === 0) return 3;
  const targetSet = new Set(targets);

  if (targetSet.has(normalizeLang(item.language))) return 0;

  if (Array.isArray(item.audioLanguages) && item.audioLanguages.some((l) => targetSet.has(normalizeLang(l)))) {
    return 1;
  }

  if (Array.isArray(item.subtitleLanguages) && item.subtitleLanguages.some((l) => targetSet.has(normalizeLang(l)))) {
    return 2;
  }

  return 3;
}

/**
 * Stable sort placing titles matching ANY of the viewer's chosen content languages first
 * while preserving relative editorial / popularity order within each tier.
 */
export function prioritizeCatalogByLanguage(
  items: ContentItem[],
  preferredLanguages?: string | string[] | null
): ContentItem[] {
  const targets = normalizeContentLanguages(preferredLanguages);
  if (targets.length === 0 || items.length <= 1) return [...items];

  return items
    .map((item, idx) => ({ item, idx, score: getLanguageMatchScore(item, targets) }))
    .sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      return a.idx - b.idx;
    })
    .map((entry) => entry.item);
}

/**
 * Stable sort placing Hero slides matching ANY of the viewer's chosen content languages first.
 */
export function prioritizeHeroSlidesByLanguage<T extends { content: ContentItem }>(
  slides: T[],
  preferredLanguages?: string | string[] | null
): T[] {
  const targets = normalizeContentLanguages(preferredLanguages);
  if (targets.length === 0 || slides.length <= 1) return [...slides];

  return slides
    .map((slide, idx) => ({ slide, idx, score: getLanguageMatchScore(slide.content, targets) }))
    .sort((a, b) => {
      if (a.score !== b.score) return a.score - b.score;
      return a.idx - b.idx;
    })
    .map((entry) => entry.slide);
}

export function deriveUserDisplayLabel(user?: {
  displayName?: string | null;
  email?: string | null;
  phoneNumber?: string | null;
} | null): string {
  if (!user) return 'Viewer';
  const direct = (user.displayName || '').trim().replace(/\s+/g, ' ');
  if (direct && !GENERIC_PROFILE_NAMES.has(direct.toLowerCase())) {
    return direct.slice(0, 40);
  }
  if (user.email) {
    const localPart = user.email.split('@')[0] || '';
    const formatted = localPart
      .replace(/[._-]+/g, ' ')
      .trim()
      .replace(/\s+/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
    if (formatted) return formatted.slice(0, 40);
  }
  if (user.phoneNumber) {
    return user.phoneNumber.trim().slice(0, 40);
  }
  return 'Viewer';
}

export function computeProfileInitials(name: string): string {
  const clean = (name || '').trim().replace(/\s+/g, ' ');
  if (!clean) return 'MX';
  const parts = clean.split(' ').filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return parts
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

function getProfileSortRank(profile: ViewerProfile): number {
  if (profile.isMain && !profile.isKids) return 0;
  if (profile.id === 'profile_main' && !profile.isKids) return 1;
  if (!profile.isKids) return 2;
  return 3;
}

/**
 * Ensures Firestore profile lists (which arrive alphabetically by doc ID, putting `profile_kids`
 * before `profile_main`) ALWAYS place the logged-in user's own non-kids main profile first and
 * select it as the default active profile immediately after login.
 */
export function resolveDefaultLoginProfile(
  profiles: ViewerProfile[],
  fallbackUserName?: string | null
): { sortedProfiles: ViewerProfile[]; defaultProfileId: string } {
  const sortedProfiles = [...profiles]
    .map((profile, idx) => ({ profile, idx, rank: getProfileSortRank(profile) }))
    .sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.idx - b.idx))
    .map((entry) => entry.profile);

  const primaryIndex = sortedProfiles.findIndex((p) => !p.isKids);
  const resolvedFallbackName = (fallbackUserName || '').trim();

  if (
    primaryIndex >= 0 &&
    resolvedFallbackName &&
    !GENERIC_PROFILE_NAMES.has(resolvedFallbackName.toLowerCase())
  ) {
    const primary = sortedProfiles[primaryIndex];
    if (GENERIC_PROFILE_NAMES.has((primary.name || '').trim().toLowerCase()) || !primary.name.trim()) {
      sortedProfiles[primaryIndex] = {
        ...primary,
        name: resolvedFallbackName.slice(0, 40),
        avatarInitials: computeProfileInitials(resolvedFallbackName),
      };
    }
  }

  const defaultProfile =
    sortedProfiles.find((p) => p.isMain && !p.isKids) ||
    sortedProfiles.find((p) => !p.isKids) ||
    sortedProfiles[0];

  return {
    sortedProfiles,
    defaultProfileId: defaultProfile ? defaultProfile.id : 'profile_main',
  };
}
