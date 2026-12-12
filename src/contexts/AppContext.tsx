import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import type { UserRole } from '../../shared/contracts';
import { resolveStudioRoleForUser } from '../authentication/studioRoleService';
import { auth, testFirestoreConnection } from '../database/firebase';
import { catalogService } from '../services/catalogService';
import {
  createDefaultGuestState,
  isVerifiedViewer,
  loadGuestState,
  saveGuestState,
  userDataService,
  type LocalViewerState,
} from '../services/userDataService';
import type {
  ContentItem,
  ContinueWatchingEntry,
  EpisodeItem,
  HeroBannerItem,
  LiveChannelItem,
  NotificationEntry,
  RatingEntry,
  SeasonItem,
  UserPreferences,
  ViewerProfile,
  WatchHistoryEntry,
  WatchlistEntry,
} from '../types/ott';
import {
  clearLanguageSelectionFlag,
  deriveUserDisplayLabel,
  getSavedContentLanguages,
  isGuestSessionActive,
  normalizeContentLanguages,
  resolveDefaultLoginProfile,
  saveContentLanguages,
  setGuestSessionActive,
} from '../utilities/languagePreference';
import { evaluatePlaybackProgress, filterCatalogForProfile, sanitizeProfileName } from '../utilities/ottLogic';

interface ToastMessage {
  id: string;
  text: string;
  tone?: 'info' | 'success' | 'error';
}

interface AppContextValue {
  // Auth & connectivity
  user: User | null;
  isGuestSession: boolean;
  viewerUid: string | null;
  enterGuestMode: () => void;
  exitGuestMode: () => void;
  authReady: boolean;
  studioRole: UserRole;
  catalogLoading: boolean;
  catalogSource: 'studio-firestore' | 'development-demo';
  catalogError: string | null;
  firestoreOnline: boolean;
  reloadCatalog: () => Promise<void>;

  // Catalogue (already filtered by active profile / Kids Mode)
  rawCatalog: ContentItem[];
  catalog: ContentItem[];
  seasons: SeasonItem[];
  episodes: EpisodeItem[];
  banners: HeroBannerItem[];
  liveChannels: LiveChannelItem[];

  // Profiles & Kids Mode
  profiles: ViewerProfile[];
  activeProfile: ViewerProfile;
  kidsMode: boolean;
  setActiveProfile: (profileId: string) => void;
  toggleKidsMode: (enable?: boolean) => void;
  createProfile: (input: Omit<ViewerProfile, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<ViewerProfile>;
  updateProfile: (profile: ViewerProfile) => Promise<void>;
  deleteProfile: (profileId: string) => Promise<void>;

  // User data scoped to active profile
  preferences: UserPreferences;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  contentLanguages: string[];
  setContentLanguages: (languages: string[]) => Promise<string[]>;
  watchlist: WatchlistEntry[];
  isInWatchlist: (contentId: string) => boolean;
  toggleWatchlist: (item: ContentItem) => Promise<void>;
  continueWatching: ContinueWatchingEntry[];
  recordPlaybackProgress: (params: {
    content: ContentItem;
    videoId: string;
    seasonId?: string;
    episodeId?: string;
    positionSeconds: number;
    durationSeconds: number;
  }) => Promise<void>;
  removeContinueWatching: (contentId: string) => Promise<void>;
  watchHistory: WatchHistoryEntry[];
  clearWatchHistory: () => Promise<void>;
  ratings: RatingEntry[];
  getRating: (contentId: string) => 'like' | 'dislike' | null;
  setRating: (contentId: string, sentiment: 'like' | 'dislike') => Promise<void>;
  notifications: NotificationEntry[];
  unreadNotificationCount: number;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  clearNotifications: () => void;
  addSearchQuery: (term: string) => Promise<void>;
  clearSearchHistory: () => Promise<void>;

  // Feedback toasts
  toasts: ToastMessage[];
  pushToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isGuestSession, setIsGuestSession] = useState<boolean>(() => isGuestSessionActive());
  const [authReady, setAuthReady] = useState(false);
  const [studioRole, setStudioRole] = useState<UserRole>('viewer');
  const [firestoreOnline, setFirestoreOnline] = useState(true);

  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogSource, setCatalogSource] = useState<'studio-firestore' | 'development-demo'>('development-demo');
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [rawCatalog, setRawCatalog] = useState<ContentItem[]>([]);
  const [seasons, setSeasons] = useState<SeasonItem[]>([]);
  const [episodes, setEpisodes] = useState<EpisodeItem[]>([]);
  const [banners, setBanners] = useState<HeroBannerItem[]>([]);
  const [liveChannels, setLiveChannels] = useState<LiveChannelItem[]>([]);

  const [viewerState, setViewerState] = useState<LocalViewerState>(() => {
    const guest = loadGuestState();
    const { sortedProfiles, defaultProfileId } = resolveDefaultLoginProfile(guest.profiles, 'Guest');
    return { ...guest, profiles: sortedProfiles, activeProfileId: defaultProfileId };
  });
  const [contentLanguages, setContentLanguagesState] = useState<string[]>(() =>
    getSavedContentLanguages(isGuestSessionActive() ? 'guest' : null, 'Hindi')
  );
  const [kidsOverride, setKidsOverride] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const reloadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    const res = await catalogService.loadCatalog();
    setRawCatalog(res.items);
    setSeasons(res.seasons);
    setEpisodes(res.episodes);
    setBanners(res.banners);
    setLiveChannels(res.liveChannels);
    setCatalogSource(res.source);
    setCatalogError(res.error ?? null);
    setCatalogLoading(false);
  }, []);

  // Startup Firestore connectivity check + Studio catalogue load
  useEffect(() => {
    let active = true;
    testFirestoreConnection().then((res) => {
      if (active) setFirestoreOnline(res.online);
    });

    catalogService.loadCatalog().then((res) => {
      if (!active) return;
      setRawCatalog(res.items);
      setSeasons(res.seasons);
      setEpisodes(res.episodes);
      setBanners(res.banners);
      setLiveChannels(res.liveChannels);
      setCatalogSource(res.source);
      setCatalogError(res.error ?? null);
      setCatalogLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  // Auth Readiness Gate + Verified Studio RBAC lookup
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      // Always start a login / auth transition on the user's own non-kids profile (never stale Kids mode)
      setKidsOverride(false);
      if (firebaseUser) {
        // Real Firebase sign-in supersedes Guest Mode cleanly
        setGuestSessionActive(false);
        setIsGuestSession(false);
        try {
          const [loaded, resolvedRole] = await Promise.all([
            userDataService.ensureAndLoadUserData(firebaseUser),
            resolveStudioRoleForUser(firebaseUser),
          ]);
          setViewerState(loaded);
          setContentLanguagesState(
            getSavedContentLanguages(firebaseUser.uid, loaded.preferences.preferredLanguage)
          );
          setStudioRole(resolvedRole);
        } catch (err) {
          console.error('Failed to sync user data:', err);
          const fallbackGuest = loadGuestState();
          const userLabel = deriveUserDisplayLabel(firebaseUser);
          const { sortedProfiles, defaultProfileId } = resolveDefaultLoginProfile(
            fallbackGuest.profiles,
            userLabel
          );
          setViewerState({
            ...fallbackGuest,
            profiles: sortedProfiles,
            activeProfileId: defaultProfileId,
            preferences: {
              ...fallbackGuest.preferences,
              displayName: userLabel,
              email: firebaseUser.email || '',
            },
          });
          setContentLanguagesState(
            getSavedContentLanguages(firebaseUser.uid, fallbackGuest.preferences.preferredLanguage)
          );
          setStudioRole('viewer');
        }
      } else {
        const guest = loadGuestState();
        const { sortedProfiles, defaultProfileId } = resolveDefaultLoginProfile(guest.profiles, 'Guest');
        setViewerState({ ...guest, profiles: sortedProfiles, activeProfileId: defaultProfileId });
        const guestActive = isGuestSessionActive();
        setIsGuestSession(guestActive);
        setContentLanguagesState(
          getSavedContentLanguages(guestActive ? 'guest' : null, guest.preferences.preferredLanguage)
        );
        setStudioRole('viewer');
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const viewerUid = user?.uid ?? (isGuestSession ? 'guest' : null);

  const enterGuestMode = useCallback(() => {
    setGuestSessionActive(true);
    setIsGuestSession(true);
    setKidsOverride(false);
    setStudioRole('viewer');
    const guest = loadGuestState();
    const { sortedProfiles, defaultProfileId } = resolveDefaultLoginProfile(guest.profiles, 'Guest');
    setViewerState({
      ...guest,
      profiles: sortedProfiles,
      activeProfileId: defaultProfileId,
    });
    setContentLanguagesState(getSavedContentLanguages('guest', guest.preferences.preferredLanguage));
    pushToast('Watching as Guest Viewer — no email or password needed', 'success');
  }, [pushToast]);

  const exitGuestMode = useCallback(() => {
    setGuestSessionActive(false);
    setIsGuestSession(false);
    setKidsOverride(false);
    clearLanguageSelectionFlag('guest');
    pushToast('Exited Guest Mode', 'info');
  }, [pushToast]);

  // Persist guest state automatically
  const commitViewerState = useCallback(
    (updater: (prev: LocalViewerState) => LocalViewerState) => {
      setViewerState((prev) => {
        const next = updater(prev);
        if (!isVerifiedViewer(user)) {
          saveGuestState(next);
        }
        return next;
      });
    },
    [user]
  );

  const activeProfile = useMemo(() => {
    return (
      viewerState.profiles.find((p) => p.id === viewerState.activeProfileId) ||
      viewerState.profiles.find((p) => p.isMain && !p.isKids) ||
      viewerState.profiles.find((p) => !p.isKids) ||
      viewerState.profiles[0] ||
      createDefaultGuestState().profiles[0]
    );
  }, [viewerState.profiles, viewerState.activeProfileId]);

  const kidsMode = Boolean(activeProfile.isKids || kidsOverride);

  const catalog = useMemo(
    () => filterCatalogForProfile(rawCatalog, activeProfile, kidsMode),
    [rawCatalog, activeProfile, kidsMode]
  );

  const filteredLiveChannels = useMemo(() => {
    if (!kidsMode) return liveChannels;
    return liveChannels.filter((c) => c.certification === 'U' || c.certification === 'U/A 7+');
  }, [liveChannels, kidsMode]);

  const setActiveProfile = useCallback(
    (profileId: string) => {
      const target = viewerState.profiles.find((p) => p.id === profileId);
      if (!target) return;
      setKidsOverride(target.isKids);
      commitViewerState((prev) => ({ ...prev, activeProfileId: profileId }));
      pushToast(`Switched to ${target.name}`, 'success');
    },
    [viewerState.profiles, commitViewerState, pushToast]
  );

  const toggleKidsMode = useCallback(
    (enable?: boolean) => {
      const nextKids = enable !== undefined ? enable : !kidsMode;
      setKidsOverride(nextKids);
      if (nextKids) {
        const kidsProfile = viewerState.profiles.find((p) => p.isKids);
        if (kidsProfile) {
          commitViewerState((prev) => ({ ...prev, activeProfileId: kidsProfile.id }));
        }
      } else if (activeProfile.isKids) {
        const mainProfile = viewerState.profiles.find((p) => p.isMain) || viewerState.profiles[0];
        if (mainProfile) {
          commitViewerState((prev) => ({ ...prev, activeProfileId: mainProfile.id }));
        }
      }
    },
    [kidsMode, viewerState.profiles, activeProfile.isKids, commitViewerState]
  );

  const createProfile = useCallback(
    async (input: Omit<ViewerProfile, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const id = `prof_${Date.now().toString(36)}`;
      const cleanName = sanitizeProfileName(input.name) || 'Profile';
      const created: ViewerProfile = {
        ...input,
        id,
        userId: user?.uid || 'guest',
        name: cleanName,
        avatarInitials: (input.avatarInitials || cleanName.slice(0, 2)).toUpperCase().slice(0, 3),
        createdAt: now,
        updatedAt: now,
      };
      commitViewerState((prev) => ({
        ...prev,
        profiles: [...prev.profiles, created],
      }));
      if (user) {
        await userDataService.upsertProfile(user, created, true);
      }
      pushToast(`Profile "${created.name}" created`, 'success');
      return created;
    },
    [user, commitViewerState, pushToast]
  );

  const updateProfile = useCallback(
    async (profile: ViewerProfile) => {
      const updated = {
        ...profile,
        name: sanitizeProfileName(profile.name) || profile.name,
        updatedAt: new Date().toISOString(),
      };
      commitViewerState((prev) => ({
        ...prev,
        profiles: prev.profiles.map((p) => (p.id === updated.id ? updated : p)),
      }));
      if (user) {
        await userDataService.upsertProfile(user, updated, false);
      }
      pushToast(`Saved "${updated.name}"`, 'success');
    },
    [user, commitViewerState, pushToast]
  );

  const deleteProfile = useCallback(
    async (profileId: string) => {
      const target = viewerState.profiles.find((p) => p.id === profileId);
      if (!target || target.isMain) {
        pushToast('The primary profile cannot be deleted.', 'error');
        return;
      }
      commitViewerState((prev) => {
        const remaining = prev.profiles.filter((p) => p.id !== profileId);
        return {
          ...prev,
          profiles: remaining,
          activeProfileId: prev.activeProfileId === profileId ? remaining[0]?.id || 'profile_main' : prev.activeProfileId,
        };
      });
      if (user) {
        await userDataService.removeProfile(user, profileId);
      }
      pushToast(`Removed profile "${target.name}"`, 'info');
    },
    [viewerState.profiles, user, commitViewerState, pushToast]
  );

  const updatePreferences = useCallback(
    async (patch: Partial<UserPreferences>) => {
      let merged: UserPreferences | null = null;
      commitViewerState((prev) => {
        merged = { ...prev.preferences, ...patch };
        return { ...prev, preferences: merged };
      });
      if (user && merged) {
        await userDataService.savePreferences(user, merged);
      }
    },
    [user, commitViewerState]
  );

  const setContentLanguages = useCallback(
    async (languages: string[]) => {
      const normalized = normalizeContentLanguages(languages);
      const saved = saveContentLanguages(viewerUid || 'guest', normalized.length > 0 ? normalized : ['Hindi']);
      setContentLanguagesState(saved);
      // Persist primary video content language to Firestore user preferences (strictly <= 40 chars per rules)
      await updatePreferences({ preferredLanguage: saved[0] }).catch(() => {});
      return saved;
    },
    [viewerUid, updatePreferences]
  );

  // Scoped profile lists
  const watchlist = useMemo(
    () =>
      viewerState.watchlist
        .filter((w) => w.profileId === activeProfile.id)
        .sort((a, b) => b.addedAt.localeCompare(a.addedAt)),
    [viewerState.watchlist, activeProfile.id]
  );

  const isInWatchlist = useCallback(
    (contentId: string) => watchlist.some((w) => w.contentId === contentId),
    [watchlist]
  );

  const toggleWatchlist = useCallback(
    async (item: ContentItem) => {
      const entryId = `${activeProfile.id}_${item.id}`;
      const exists = viewerState.watchlist.some((w) => w.id === entryId);
      if (exists) {
        commitViewerState((prev) => ({
          ...prev,
          watchlist: prev.watchlist.filter((w) => w.id !== entryId),
        }));
        if (user) await userDataService.removeFromWatchlist(user, entryId);
        pushToast(`Removed "${item.title}" from My List`, 'info');
      } else {
        const entry: WatchlistEntry = {
          id: entryId,
          userId: user?.uid || 'guest',
          profileId: activeProfile.id,
          contentId: item.id,
          contentType: item.contentType,
          title: item.title,
          addedAt: new Date().toISOString(),
        };
        commitViewerState((prev) => ({
          ...prev,
          watchlist: [entry, ...prev.watchlist.filter((w) => w.id !== entryId)],
        }));
        if (user) await userDataService.addToWatchlist(user, entry);
        pushToast(`Added "${item.title}" to My List`, 'success');
      }
    },
    [activeProfile.id, viewerState.watchlist, user, commitViewerState, pushToast]
  );

  const continueWatching = useMemo(
    () =>
      viewerState.continueWatching
        .filter((c) => c.profileId === activeProfile.id)
        .sort((a, b) => b.lastWatchedAt.localeCompare(a.lastWatchedAt)),
    [viewerState.continueWatching, activeProfile.id]
  );

  const recordPlaybackProgress = useCallback(
    async (params: {
      content: ContentItem;
      videoId: string;
      seasonId?: string;
      episodeId?: string;
      positionSeconds: number;
      durationSeconds: number;
    }) => {
      const { completionPercent, shouldKeepInContinueWatching, isCompleted } = evaluatePlaybackProgress(
        params.positionSeconds,
        params.durationSeconds
      );
      const now = new Date().toISOString();
      const cwId = `${activeProfile.id}_${params.content.id}`;
      const histId = `${activeProfile.id}_${params.content.id}`;

      const historyEntry: WatchHistoryEntry = {
        id: histId,
        userId: user?.uid || 'guest',
        profileId: activeProfile.id,
        contentId: params.content.id,
        title: params.content.title,
        contentType: params.content.contentType,
        watchedSeconds: Math.round(params.positionSeconds),
        completed: isCompleted,
        watchedAt: now,
      };

      if (shouldKeepInContinueWatching) {
        const cwEntry: ContinueWatchingEntry = {
          id: cwId,
          userId: user?.uid || 'guest',
          profileId: activeProfile.id,
          contentId: params.content.id,
          videoId: params.videoId,
          seasonId: params.seasonId,
          episodeId: params.episodeId,
          contentType: params.content.contentType,
          positionSeconds: Math.round(params.positionSeconds),
          durationSeconds: Math.max(1, Math.round(params.durationSeconds)),
          completionPercent,
          lastWatchedAt: now,
        };
        commitViewerState((prev) => ({
          ...prev,
          continueWatching: [cwEntry, ...prev.continueWatching.filter((e) => e.id !== cwId)],
          watchHistory: [historyEntry, ...prev.watchHistory.filter((h) => h.id !== histId)],
        }));
        if (user) {
          await Promise.all([
            userDataService.saveContinueWatching(user, cwEntry),
            userDataService.saveWatchHistory(user, historyEntry),
          ]);
        }
      } else if (isCompleted) {
        commitViewerState((prev) => ({
          ...prev,
          continueWatching: prev.continueWatching.filter((e) => e.id !== cwId),
          watchHistory: [historyEntry, ...prev.watchHistory.filter((h) => h.id !== histId)],
        }));
        if (user) {
          await Promise.all([
            userDataService.removeContinueWatching(user, cwId),
            userDataService.saveWatchHistory(user, historyEntry),
          ]);
        }
      }
    },
    [activeProfile.id, user, commitViewerState]
  );

  const removeContinueWatching = useCallback(
    async (contentId: string) => {
      const cwId = `${activeProfile.id}_${contentId}`;
      commitViewerState((prev) => ({
        ...prev,
        continueWatching: prev.continueWatching.filter((e) => e.id !== cwId),
      }));
      if (user) await userDataService.removeContinueWatching(user, cwId);
      pushToast('Removed from Continue Watching', 'info');
    },
    [activeProfile.id, user, commitViewerState, pushToast]
  );

  const watchHistory = useMemo(
    () =>
      viewerState.watchHistory
        .filter((h) => h.profileId === activeProfile.id)
        .sort((a, b) => b.watchedAt.localeCompare(a.watchedAt)),
    [viewerState.watchHistory, activeProfile.id]
  );

  const clearWatchHistory = useCallback(async () => {
    commitViewerState((prev) => ({
      ...prev,
      watchHistory: prev.watchHistory.filter((h) => h.profileId !== activeProfile.id),
      continueWatching: prev.continueWatching.filter((c) => c.profileId !== activeProfile.id),
    }));
    pushToast('Viewing history cleared for this profile', 'info');
  }, [activeProfile.id, commitViewerState, pushToast]);

  const ratings = useMemo(
    () => viewerState.ratings.filter((r) => r.profileId === activeProfile.id),
    [viewerState.ratings, activeProfile.id]
  );

  const getRating = useCallback(
    (contentId: string) => ratings.find((r) => r.contentId === contentId)?.sentiment ?? null,
    [ratings]
  );

  const setRating = useCallback(
    async (contentId: string, sentiment: 'like' | 'dislike') => {
      const ratingId = `${activeProfile.id}_${contentId}`;
      const existing = viewerState.ratings.find((r) => r.id === ratingId);
      if (existing && existing.sentiment === sentiment) {
        commitViewerState((prev) => ({
          ...prev,
          ratings: prev.ratings.filter((r) => r.id !== ratingId),
        }));
        if (user) await userDataService.removeRating(user, ratingId);
        return;
      }
      const next: RatingEntry = {
        id: ratingId,
        userId: user?.uid || 'guest',
        profileId: activeProfile.id,
        contentId,
        sentiment,
        updatedAt: new Date().toISOString(),
      };
      commitViewerState((prev) => ({
        ...prev,
        ratings: [next, ...prev.ratings.filter((r) => r.id !== ratingId)],
      }));
      if (user) await userDataService.saveRating(user, next);
      pushToast(sentiment === 'like' ? 'Added to Liked titles' : 'We will show less like this', 'info');
    },
    [activeProfile.id, viewerState.ratings, user, commitViewerState, pushToast]
  );

  const unreadNotificationCount = useMemo(
    () => viewerState.notifications.filter((n) => !n.isRead).length,
    [viewerState.notifications]
  );

  const markNotificationRead = useCallback(
    (id: string) => {
      commitViewerState((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
      }));
    },
    [commitViewerState]
  );

  const markAllNotificationsRead = useCallback(() => {
    commitViewerState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, isRead: true })),
    }));
  }, [commitViewerState]);

  const clearNotifications = useCallback(() => {
    commitViewerState((prev) => ({ ...prev, notifications: [] }));
    pushToast('Notifications cleared', 'info');
  }, [commitViewerState, pushToast]);

  const addSearchQuery = useCallback(
    async (term: string) => {
      const clean = term.trim().slice(0, 100);
      if (!clean) return;
      const nextHistory = [
        clean,
        ...viewerState.preferences.searchHistory.filter((q) => q.toLowerCase() !== clean.toLowerCase()),
      ].slice(0, 20);
      await updatePreferences({ searchHistory: nextHistory });
    },
    [viewerState.preferences.searchHistory, updatePreferences]
  );

  const clearSearchHistory = useCallback(async () => {
    await updatePreferences({ searchHistory: [] });
    pushToast('Search history cleared', 'info');
  }, [updatePreferences, pushToast]);

  const value: AppContextValue = {
    user,
    isGuestSession,
    viewerUid,
    enterGuestMode,
    exitGuestMode,
    authReady,
    studioRole,
    catalogLoading,
    catalogSource,
    catalogError,
    firestoreOnline,
    reloadCatalog,
    rawCatalog,
    catalog,
    seasons,
    episodes,
    banners,
    liveChannels: filteredLiveChannels,
    profiles: viewerState.profiles,
    activeProfile,
    kidsMode,
    setActiveProfile,
    toggleKidsMode,
    createProfile,
    updateProfile,
    deleteProfile,
    preferences: viewerState.preferences,
    updatePreferences,
    contentLanguages,
    setContentLanguages,
    watchlist,
    isInWatchlist,
    toggleWatchlist,
    continueWatching,
    recordPlaybackProgress,
    removeContinueWatching,
    watchHistory,
    clearWatchHistory,
    ratings,
    getRating,
    setRating,
    notifications: viewerState.notifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    clearNotifications,
    addSearchQuery,
    clearSearchHistory,
    toasts,
    pushToast,
    dismissToast,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
