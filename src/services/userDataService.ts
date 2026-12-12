import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from '../database/firebase';
import { DEFAULT_NOTIFICATIONS } from '../database/seedCatalogue';
import type {
  ContinueWatchingEntry,
  NotificationEntry,
  PlaybackAuthorization,
  RatingEntry,
  SubscriptionStatusResponse,
  UserPreferences,
  ViewerProfile,
  WatchHistoryEntry,
  WatchlistEntry,
} from '../types/ott';
import { isValidEntityId, sanitizeProfileName } from '../utilities/ottLogic';
import { deriveUserDisplayLabel, resolveDefaultLoginProfile } from '../utilities/languagePreference';
import {
  PlaybackAuthorizationError,
  resolveClientFallbackPlayback,
  type PlaybackErrorCode,
} from '../utilities/playbackFallback';

const GUEST_STORAGE_KEY = 'matinixx_viewer_guest_state_v1';

export interface LocalViewerState {
  preferences: UserPreferences;
  profiles: ViewerProfile[];
  activeProfileId: string;
  watchlist: WatchlistEntry[];
  continueWatching: ContinueWatchingEntry[];
  watchHistory: WatchHistoryEntry[];
  ratings: RatingEntry[];
  notifications: NotificationEntry[];
}

export function createDefaultProfiles(userId: string, displayName: string): ViewerProfile[] {
  const now = new Date().toISOString();
  const cleanName = sanitizeProfileName(displayName || 'Viewer') || 'Viewer';
  const initials = cleanName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return [
    {
      id: 'profile_main',
      userId,
      name: cleanName,
      avatarColor: '#D8006C',
      avatarInitials: initials || 'MX',
      isKids: false,
      isMain: true,
      maxCertification: 'A',
      preferredLanguage: 'Hindi',
      autoplayNext: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'profile_kids',
      userId,
      name: 'Kids',
      avatarColor: '#10b981',
      avatarInitials: 'KD',
      isKids: true,
      isMain: false,
      maxCertification: 'U/A 7+',
      preferredLanguage: 'English',
      autoplayNext: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function createDefaultGuestState(): LocalViewerState {
  const profiles = createDefaultProfiles('guest', 'Guest');
  return {
    preferences: {
      displayName: 'Guest Viewer',
      email: '',
      preferredLanguage: 'Hindi',
      subtitleLanguage: 'English',
      autoplayNextEpisode: true,
      autoplayPreviews: true,
      emailNotifications: true,
      pushNotifications: false,
      playbackQualityPreference: 'auto',
      searchHistory: [],
    },
    profiles,
    activeProfileId: 'profile_main',
    watchlist: [],
    continueWatching: [],
    watchHistory: [],
    ratings: [],
    notifications: DEFAULT_NOTIFICATIONS.map((n) => ({ ...n, userId: 'guest' })),
  };
}

export function loadGuestState(): LocalViewerState {
  try {
    const raw = window.localStorage.getItem(GUEST_STORAGE_KEY);
    if (!raw) return createDefaultGuestState();
    const parsed = JSON.parse(raw) as Partial<LocalViewerState>;
    const defaults = createDefaultGuestState();
    return {
      ...defaults,
      ...parsed,
      preferences: { ...defaults.preferences, ...(parsed.preferences ?? {}) },
      profiles: Array.isArray(parsed.profiles) && parsed.profiles.length > 0 ? parsed.profiles : defaults.profiles,
      notifications:
        Array.isArray(parsed.notifications) && parsed.notifications.length > 0
          ? parsed.notifications
          : defaults.notifications,
    };
  } catch {
    return createDefaultGuestState();
  }
}

export function saveGuestState(state: LocalViewerState): void {
  try {
    window.localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors in private browsing
  }
}

function toIsoString(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

export function isVerifiedViewer(user: User | null): boolean {
  return Boolean(user && (user.emailVerified || Boolean(user.phoneNumber)));
}

export const userDataService = {
  async ensureAndLoadUserData(user: User): Promise<LocalViewerState> {
    const uid = user.uid;
    const resolvedUserLabel = deriveUserDisplayLabel(user);
    if (!isVerifiedViewer(user)) {
      // Security rules require verified email or verified phone OTP for Firestore writes; fall back to local cache until verified.
      const local = loadGuestState();
      const { sortedProfiles, defaultProfileId } = resolveDefaultLoginProfile(local.profiles, resolvedUserLabel);
      return {
        ...local,
        profiles: sortedProfiles.map((p) => (p.id === defaultProfileId ? { ...p, userId: uid } : p)),
        activeProfileId: defaultProfileId,
        preferences: {
          ...local.preferences,
          displayName: resolvedUserLabel,
          email: user.email || '',
        },
      };
    }

    const userDocRef = doc(db, 'users', uid);
    try {
      const userSnap = await getDoc(userDocRef);
      if (!userSnap.exists()) {
        const batch = writeBatch(db);
        const displayName =
          sanitizeProfileName(user.displayName || user.email?.split('@')[0] || user.phoneNumber || 'Viewer') ||
          'Viewer';
        batch.set(userDocRef, {
          uid,
          displayName,
          email: user.email || `${uid}@phone.matinixx.local`,
          photoURL: user.photoURL || '',
          preferredLanguage: 'Hindi',
          subtitleLanguage: 'English',
          autoplayNextEpisode: true,
          autoplayPreviews: true,
          emailNotifications: true,
          pushNotifications: false,
          playbackQualityPreference: 'auto',
          searchHistory: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const initialProfiles = createDefaultProfiles(uid, displayName);
        for (const p of initialProfiles) {
          batch.set(doc(db, 'users', uid, 'profiles', p.id), {
            id: p.id,
            userId: uid,
            name: p.name,
            avatarColor: p.avatarColor,
            avatarInitials: p.avatarInitials,
            isKids: p.isKids,
            isMain: p.isMain,
            maxCertification: p.maxCertification,
            preferredLanguage: p.preferredLanguage,
            autoplayNext: p.autoplayNext,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }

      const [freshUserSnap, profSnap, wlSnap, cwSnap, histSnap, ratSnap, notifSnap] = await Promise.all([
        getDoc(userDocRef),
        getDocs(query(collection(db, 'users', uid, 'profiles'), where('userId', '==', uid), limit(10))),
        getDocs(query(collection(db, 'users', uid, 'watchlists'), where('userId', '==', uid), limit(100))),
        getDocs(query(collection(db, 'users', uid, 'continueWatching'), where('userId', '==', uid), limit(50))),
        getDocs(query(collection(db, 'users', uid, 'watchHistory'), where('userId', '==', uid), limit(100))),
        getDocs(query(collection(db, 'users', uid, 'ratings'), where('userId', '==', uid), limit(100))),
        getDocs(query(collection(db, 'users', uid, 'notifications'), where('userId', '==', uid), limit(50))),
      ]);

      const uData = (freshUserSnap.data() ?? {}) as Record<string, unknown>;
      const profiles: ViewerProfile[] = profSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: uid,
          name: String(data.name || 'Viewer'),
          avatarColor: String(data.avatarColor || '#D8006C'),
          avatarInitials: String(data.avatarInitials || 'MX'),
          avatarUrl: data.avatarUrl ? String(data.avatarUrl) : undefined,
          isKids: Boolean(data.isKids),
          isMain: Boolean(data.isMain),
          maxCertification: (data.maxCertification as ViewerProfile['maxCertification']) || 'A',
          preferredLanguage: String(data.preferredLanguage || 'Hindi'),
          pinHash: data.pinHash ? String(data.pinHash) : undefined,
          autoplayNext: data.autoplayNext !== false,
          createdAt: toIsoString(data.createdAt),
          updatedAt: toIsoString(data.updatedAt),
        };
      });

      const baseProfiles = profiles.length > 0 ? profiles : createDefaultProfiles(uid, resolvedUserLabel);
      const { sortedProfiles: resolvedProfiles, defaultProfileId } = resolveDefaultLoginProfile(
        baseProfiles,
        resolvedUserLabel
      );

      const watchlist: WatchlistEntry[] = wlSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: uid,
          profileId: String(data.profileId),
          contentId: String(data.contentId),
          contentType: data.contentType as WatchlistEntry['contentType'],
          title: String(data.title),
          addedAt: toIsoString(data.addedAt),
        };
      });

      const continueWatching: ContinueWatchingEntry[] = cwSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: uid,
          profileId: String(data.profileId),
          contentId: String(data.contentId),
          videoId: String(data.videoId),
          seasonId: data.seasonId ? String(data.seasonId) : undefined,
          episodeId: data.episodeId ? String(data.episodeId) : undefined,
          contentType: String(data.contentType),
          positionSeconds: Number(data.positionSeconds || 0),
          durationSeconds: Number(data.durationSeconds || 1),
          completionPercent: Number(data.completionPercent || 0),
          lastWatchedAt: toIsoString(data.lastWatchedAt),
        };
      });

      const watchHistory: WatchHistoryEntry[] = histSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: uid,
          profileId: String(data.profileId),
          contentId: String(data.contentId),
          title: String(data.title),
          contentType: String(data.contentType),
          watchedSeconds: Number(data.watchedSeconds || 0),
          completed: Boolean(data.completed),
          watchedAt: toIsoString(data.watchedAt),
        };
      });

      const ratings: RatingEntry[] = ratSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: uid,
          profileId: String(data.profileId),
          contentId: String(data.contentId),
          sentiment: data.sentiment === 'dislike' ? 'dislike' : 'like',
          updatedAt: toIsoString(data.updatedAt),
        };
      });

      const firestoreNotifications: NotificationEntry[] = notifSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: uid,
          type: data.type as NotificationEntry['type'],
          title: String(data.title),
          message: String(data.message),
          contentId: data.contentId ? String(data.contentId) : undefined,
          isRead: Boolean(data.isRead),
          createdAt: toIsoString(data.createdAt),
        };
      });

      return {
        preferences: {
          displayName: String(uData.displayName || resolvedUserLabel),
          email: String(uData.email || user.email || ''),
          preferredLanguage: String(uData.preferredLanguage || 'Hindi'),
          subtitleLanguage: String(uData.subtitleLanguage || 'English'),
          autoplayNextEpisode: uData.autoplayNextEpisode !== false,
          autoplayPreviews: uData.autoplayPreviews !== false,
          emailNotifications: uData.emailNotifications !== false,
          pushNotifications: Boolean(uData.pushNotifications),
          playbackQualityPreference:
            (uData.playbackQualityPreference as UserPreferences['playbackQualityPreference']) || 'auto',
          searchHistory: Array.isArray(uData.searchHistory) ? (uData.searchHistory as string[]).slice(0, 20) : [],
        },
        profiles: resolvedProfiles,
        activeProfileId: defaultProfileId,
        watchlist,
        continueWatching,
        watchHistory,
        ratings,
        notifications:
          firestoreNotifications.length > 0
            ? firestoreNotifications
            : DEFAULT_NOTIFICATIONS.map((n) => ({ ...n, userId: uid })),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${uid}`);
    }
  },

  async savePreferences(user: User, prefs: UserPreferences): Promise<void> {
    if (!isVerifiedViewer(user)) return;
    const path = `users/${user.uid}`;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: sanitizeProfileName(prefs.displayName) || 'Viewer',
        preferredLanguage: prefs.preferredLanguage.slice(0, 40),
        subtitleLanguage: prefs.subtitleLanguage.slice(0, 40),
        autoplayNextEpisode: Boolean(prefs.autoplayNextEpisode),
        autoplayPreviews: Boolean(prefs.autoplayPreviews),
        emailNotifications: Boolean(prefs.emailNotifications),
        pushNotifications: Boolean(prefs.pushNotifications),
        playbackQualityPreference: prefs.playbackQualityPreference,
        searchHistory: prefs.searchHistory.slice(0, 20).map((s) => s.slice(0, 100)),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async upsertProfile(user: User, profile: ViewerProfile, isNew: boolean): Promise<void> {
    if (!isVerifiedViewer(user) || !isValidEntityId(profile.id)) return;
    const path = `users/${user.uid}/profiles/${profile.id}`;
    try {
      const ref = doc(db, 'users', user.uid, 'profiles', profile.id);
      if (isNew) {
        const payload: Record<string, unknown> = {
          id: profile.id,
          userId: user.uid,
          name: sanitizeProfileName(profile.name) || 'Viewer',
          avatarColor: profile.avatarColor.slice(0, 32),
          avatarInitials: profile.avatarInitials.slice(0, 4),
          isKids: Boolean(profile.isKids),
          isMain: Boolean(profile.isMain),
          maxCertification: profile.maxCertification,
          preferredLanguage: profile.preferredLanguage.slice(0, 40),
          autoplayNext: Boolean(profile.autoplayNext),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (profile.pinHash) payload.pinHash = profile.pinHash.slice(0, 128);
        await setDoc(ref, payload);
      } else {
        const updatePayload: Record<string, unknown> = {
          name: sanitizeProfileName(profile.name) || 'Viewer',
          avatarColor: profile.avatarColor.slice(0, 32),
          avatarInitials: profile.avatarInitials.slice(0, 4),
          isKids: Boolean(profile.isKids),
          maxCertification: profile.maxCertification,
          preferredLanguage: profile.preferredLanguage.slice(0, 40),
          autoplayNext: Boolean(profile.autoplayNext),
          updatedAt: serverTimestamp(),
        };
        if (profile.pinHash !== undefined) updatePayload.pinHash = profile.pinHash.slice(0, 128);
        await updateDoc(ref, updatePayload);
      }
    } catch (error) {
      handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
    }
  },

  async removeProfile(user: User, profileId: string): Promise<void> {
    if (!isVerifiedViewer(user) || !isValidEntityId(profileId)) return;
    const path = `users/${user.uid}/profiles/${profileId}`;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'profiles', profileId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async addToWatchlist(user: User, entry: WatchlistEntry): Promise<void> {
    if (!isVerifiedViewer(user) || !isValidEntityId(entry.id)) return;
    const path = `users/${user.uid}/watchlists/${entry.id}`;
    try {
      await setDoc(doc(db, 'users', user.uid, 'watchlists', entry.id), {
        id: entry.id,
        userId: user.uid,
        profileId: entry.profileId,
        contentId: entry.contentId,
        contentType: entry.contentType,
        title: entry.title.slice(0, 180),
        addedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  async removeFromWatchlist(user: User, entryId: string): Promise<void> {
    if (!isVerifiedViewer(user) || !isValidEntityId(entryId)) return;
    const path = `users/${user.uid}/watchlists/${entryId}`;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'watchlists', entryId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async saveContinueWatching(user: User, entry: ContinueWatchingEntry): Promise<void> {
    if (!isVerifiedViewer(user) || !isValidEntityId(entry.id)) return;
    const path = `users/${user.uid}/continueWatching/${entry.id}`;
    try {
      const payload: Record<string, unknown> = {
        id: entry.id,
        userId: user.uid,
        profileId: entry.profileId,
        contentId: entry.contentId,
        videoId: entry.videoId,
        contentType: entry.contentType.slice(0, 32),
        positionSeconds: Math.max(0, Math.round(entry.positionSeconds)),
        durationSeconds: Math.max(1, Math.round(entry.durationSeconds)),
        completionPercent: Math.max(0, Math.min(100, Math.round(entry.completionPercent))),
        lastWatchedAt: serverTimestamp(),
      };
      if (entry.seasonId) payload.seasonId = entry.seasonId;
      if (entry.episodeId) payload.episodeId = entry.episodeId;
      await setDoc(doc(db, 'users', user.uid, 'continueWatching', entry.id), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async removeContinueWatching(user: User, entryId: string): Promise<void> {
    if (!isVerifiedViewer(user) || !isValidEntityId(entryId)) return;
    const path = `users/${user.uid}/continueWatching/${entryId}`;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'continueWatching', entryId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async saveWatchHistory(user: User, entry: WatchHistoryEntry): Promise<void> {
    if (!isVerifiedViewer(user) || !isValidEntityId(entry.id)) return;
    const path = `users/${user.uid}/watchHistory/${entry.id}`;
    try {
      await setDoc(doc(db, 'users', user.uid, 'watchHistory', entry.id), {
        id: entry.id,
        userId: user.uid,
        profileId: entry.profileId,
        contentId: entry.contentId,
        title: entry.title.slice(0, 180),
        contentType: entry.contentType.slice(0, 32),
        watchedSeconds: Math.max(0, Math.round(entry.watchedSeconds)),
        completed: Boolean(entry.completed),
        watchedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async saveRating(user: User, entry: RatingEntry): Promise<void> {
    if (!isVerifiedViewer(user) || !isValidEntityId(entry.id)) return;
    const path = `users/${user.uid}/ratings/${entry.id}`;
    try {
      await setDoc(doc(db, 'users', user.uid, 'ratings', entry.id), {
        id: entry.id,
        userId: user.uid,
        profileId: entry.profileId,
        contentId: entry.contentId,
        sentiment: entry.sentiment,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async removeRating(user: User, ratingId: string): Promise<void> {
    if (!isVerifiedViewer(user) || !isValidEntityId(ratingId)) return;
    const path = `users/${user.uid}/ratings/${ratingId}`;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'ratings', ratingId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },
};

export const playbackService = {
  async authorizePlayback(params: {
    contentId: string;
    episodeId?: string;
    profileId?: string;
    streamRef: string;
    bunnyVideoId?: string;
    certification: string;
    profileMaxCertification: string;
    isKidsProfile: boolean;
    isLive?: boolean;
  }): Promise<PlaybackAuthorization> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (auth.currentUser) {
      try {
        const token = await auth.currentUser.getIdToken();
        headers.Authorization = `Bearer ${token}`;
      } catch {
        // Proceed as unauthenticated guest if token refresh fails
      }
    }

    const publicBunnyCdn =
      typeof import.meta !== 'undefined' &&
      import.meta.env &&
      typeof import.meta.env.VITE_BUNNY_STREAM_CDN_HOSTNAME === 'string'
        ? import.meta.env.VITE_BUNNY_STREAM_CDN_HOSTNAME
        : undefined;

    let res: Response;
    try {
      res = await fetch('/api/v1/playback/session', {
        method: 'POST',
        headers,
        body: JSON.stringify(params),
      });
    } catch {
      // Network unreachable (e.g. static preview without API server): enforce parental checks & resolve fallback
      return resolveClientFallbackPlayback(params, publicBunnyCdn);
    }

    const contentType = res.headers.get('content-type') || '';
    const isJson = contentType.toLowerCase().includes('application/json');
    const body = isJson
      ? ((await res.json().catch(() => null)) as
          | {
              success?: boolean;
              data?: PlaybackAuthorization;
              error?: { code?: string; message?: string } | string;
            }
          | null)
      : null;

    // Static hosting (e.g. Netlify without Functions) returns 404/405 or HTML index.html for /api/*
    if ((res.status === 404 || res.status === 405 || !isJson || !body) && res.status !== 403 && res.status !== 401) {
      return resolveClientFallbackPlayback(params, publicBunnyCdn);
    }

    // If parental control passed on the server and the only blocker is missing server-side
    // Bunny secrets (503 SERVICE_UNCONFIGURED), resolve public Bunny CDN / direct playback cleanly.
    if (res.status === 503) {
      return resolveClientFallbackPlayback(params, publicBunnyCdn);
    }

    if (!res.ok || !body || !body.success || !body.data) {
      const errObj = typeof body?.error === 'object' && body.error !== null ? body.error : null;
      const errCode = (errObj?.code ||
        (res.status === 403
          ? 'PARENTAL_RESTRICTED'
          : res.status === 401
            ? 'UNAUTHORIZED'
            : res.status === 503
              ? 'SERVICE_UNCONFIGURED'
              : 'UNKNOWN')) as PlaybackErrorCode;
      const errMsg =
        typeof body?.error === 'string'
          ? body.error
          : errObj?.message || 'Unable to start playback right now.';
      throw new PlaybackAuthorizationError(errCode, errMsg, res.status);
    }
    return body.data;
  },
};

export const subscriptionService = {
  async fetchStatus(idToken?: string | null): Promise<SubscriptionStatusResponse> {
    const headers: Record<string, string> = {};
    if (idToken) headers.Authorization = `Bearer ${idToken}`;
    const res = await fetch('/api/subscription/status', { headers });
    if (!res.ok) throw new Error('Unable to load subscription entitlements.');
    return (await res.json()) as SubscriptionStatusResponse;
  },
};
