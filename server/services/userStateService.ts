import type {
  ContinueWatchingContract,
  NotificationContract,
  ProfileContract,
  WatchProgressUpsertRequest,
  WatchlistContract,
  WatchlistCreateRequest,
} from '../../shared/contracts';
import { AppHttpError } from '../types/express';

interface UserStoreBucket {
  profiles: ProfileContract[];
  watchlist: WatchlistContract[];
  continueWatching: ContinueWatchingContract[];
  notifications: NotificationContract[];
}

const userStores = new Map<string, UserStoreBucket>();

function ensureUserBucket(uid: string): UserStoreBucket {
  let bucket = userStores.get(uid);
  if (!bucket) {
    const now = new Date().toISOString();
    bucket = {
      profiles: [
        {
          id: 'profile_main',
          userId: uid,
          name: 'Primary Viewer',
          avatarColor: '#E50914',
          avatarInitials: 'MV',
          isKids: false,
          isMain: true,
          maxCertification: 'A',
          preferredLanguage: 'English',
          autoplayNext: true,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: 'profile_kids',
          userId: uid,
          name: 'Kids',
          avatarColor: '#10B981',
          avatarInitials: 'KD',
          isKids: true,
          isMain: false,
          maxCertification: 'U/A 7+',
          preferredLanguage: 'English',
          autoplayNext: true,
          createdAt: now,
          updatedAt: now,
        },
      ],
      watchlist: [],
      continueWatching: [],
      notifications: [
        {
          id: `notif_welcome_${uid.slice(0, 8)}`,
          userId: uid,
          type: 'announcement',
          title: 'Welcome to MATINIXX',
          message: 'Your verified viewer account is connected to the MATINIXX API v1 contract.',
          isRead: false,
          createdAt: now,
        },
      ],
    };
    userStores.set(uid, bucket);
  }
  return bucket;
}

export const userStateService = {
  getProfiles(uid: string): ProfileContract[] {
    return ensureUserBucket(uid).profiles;
  },

  getWatchlist(uid: string, profileId?: string): WatchlistContract[] {
    const list = ensureUserBucket(uid).watchlist;
    return profileId ? list.filter((w) => w.profileId === profileId) : list;
  },

  addWatchlistItem(uid: string, payload: WatchlistCreateRequest): WatchlistContract {
    const bucket = ensureUserBucket(uid);
    const id = `${payload.profileId}_${payload.contentId}`;
    const existing = bucket.watchlist.find((w) => w.id === id);
    if (existing) return existing;

    const item: WatchlistContract = {
      id,
      userId: uid,
      profileId: payload.profileId,
      contentId: payload.contentId,
      contentType: payload.contentType,
      title: payload.title,
      addedAt: new Date().toISOString(),
    };
    bucket.watchlist.unshift(item);
    return item;
  },

  removeWatchlistItem(uid: string, itemId: string): { deletedId: string } {
    const bucket = ensureUserBucket(uid);
    const idx = bucket.watchlist.findIndex((w) => w.id === itemId || w.contentId === itemId);
    if (idx === -1) {
      throw new AppHttpError(404, 'NOT_FOUND', 'Watchlist entry not found for this account.');
    }
    const [removed] = bucket.watchlist.splice(idx, 1);
    return { deletedId: removed.id };
  },

  upsertWatchProgress(uid: string, payload: WatchProgressUpsertRequest): ContinueWatchingContract {
    const bucket = ensureUserBucket(uid);
    const id = `${payload.profileId}_${payload.contentId}`;
    const completionPercent = Math.min(
      100,
      Math.max(0, Math.round((payload.positionSeconds / payload.durationSeconds) * 100))
    );
    const entry: ContinueWatchingContract = {
      id,
      userId: uid,
      profileId: payload.profileId,
      contentId: payload.contentId,
      videoId: payload.videoId,
      seasonId: payload.seasonId,
      episodeId: payload.episodeId,
      contentType: payload.contentType,
      positionSeconds: payload.positionSeconds,
      durationSeconds: payload.durationSeconds,
      completionPercent,
      lastWatchedAt: new Date().toISOString(),
    };

    const idx = bucket.continueWatching.findIndex((c) => c.id === id);
    if (completionPercent >= 95) {
      if (idx !== -1) bucket.continueWatching.splice(idx, 1);
      return entry;
    }

    if (idx !== -1) {
      bucket.continueWatching[idx] = entry;
    } else {
      bucket.continueWatching.unshift(entry);
    }
    return entry;
  },

  getContinueWatching(uid: string, profileId?: string): ContinueWatchingContract[] {
    const list = ensureUserBucket(uid).continueWatching;
    return profileId ? list.filter((c) => c.profileId === profileId) : list;
  },

  getNotifications(uid: string): NotificationContract[] {
    return ensureUserBucket(uid).notifications;
  },
};
