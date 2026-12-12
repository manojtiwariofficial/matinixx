import type {
  PaginationMeta,
  PlaybackSessionRequest,
  WatchProgressUpsertRequest,
  WatchlistCreateRequest,
} from '../../shared/contracts';
import { AppHttpError } from '../types/express';

const SAFE_ID_REGEX = /^[a-zA-Z0-9_\-]{1,128}$/;
const VALID_WATCHLIST_TYPES = new Set([
  'movie',
  'web_series',
  'tv_show',
  'documentary',
  'short_film',
  'special',
]);

export function assertValidId(value: unknown, fieldName: string): string {
  if (typeof value !== 'string' || !SAFE_ID_REGEX.test(value.trim())) {
    throw new AppHttpError(
      400,
      'VALIDATION_ERROR',
      `Invalid ${fieldName}. Must be 1–128 alphanumeric, underscore, or hyphen characters.`
    );
  }
  return value.trim();
}

export function parsePagination(query: Record<string, unknown>): { page: number; limit: number } {
  const rawPage = Number(query.page ?? 1);
  const rawLimit = Number(query.limit ?? 20);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(50, Math.floor(rawLimit)) : 20;
  return { page, limit };
}

export function paginateArray<T>(
  items: T[],
  page: number,
  limit: number
): { slice: T[]; pagination: PaginationMeta } {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * limit;
  const slice = items.slice(start, start + limit);
  return {
    slice,
    pagination: {
      page: safePage,
      limit,
      total,
      totalPages,
      hasNextPage: safePage < totalPages,
      hasPrevPage: safePage > 1,
    },
  };
}

export function sanitizeShortString(value: unknown, maxLen = 100): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function validateWatchlistPayload(body: unknown): WatchlistCreateRequest {
  const obj = (body ?? {}) as Record<string, unknown>;
  const profileId = assertValidId(obj.profileId, 'profileId');
  const contentId = assertValidId(obj.contentId, 'contentId');
  const contentType = typeof obj.contentType === 'string' ? obj.contentType.trim() : '';
  const title = sanitizeShortString(obj.title, 180);

  if (!VALID_WATCHLIST_TYPES.has(contentType)) {
    throw new AppHttpError(400, 'VALIDATION_ERROR', 'Unsupported contentType for watchlist entry.');
  }
  if (!title) {
    throw new AppHttpError(400, 'VALIDATION_ERROR', 'Title is required for watchlist entry.');
  }

  return {
    profileId,
    contentId,
    contentType: contentType as WatchlistCreateRequest['contentType'],
    title,
  };
}

export function validateWatchProgressPayload(body: unknown): WatchProgressUpsertRequest {
  const obj = (body ?? {}) as Record<string, unknown>;
  const profileId = assertValidId(obj.profileId, 'profileId');
  const contentId = assertValidId(obj.contentId, 'contentId');
  const videoId = assertValidId(obj.videoId, 'videoId');
  const contentType = sanitizeShortString(obj.contentType, 32) || 'movie';
  const positionSeconds = Number(obj.positionSeconds);
  const durationSeconds = Number(obj.durationSeconds);

  if (!Number.isFinite(positionSeconds) || positionSeconds < 0) {
    throw new AppHttpError(400, 'VALIDATION_ERROR', 'positionSeconds must be a non-negative number.');
  }
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    throw new AppHttpError(400, 'VALIDATION_ERROR', 'durationSeconds must be greater than zero.');
  }

  const seasonId = obj.seasonId ? assertValidId(obj.seasonId, 'seasonId') : undefined;
  const episodeId = obj.episodeId ? assertValidId(obj.episodeId, 'episodeId') : undefined;

  return {
    profileId,
    contentId,
    videoId,
    contentType,
    seasonId,
    episodeId,
    positionSeconds: Math.min(positionSeconds, durationSeconds),
    durationSeconds,
  };
}

export function validatePlaybackSessionPayload(body: unknown): PlaybackSessionRequest {
  const obj = (body ?? {}) as Record<string, unknown>;
  const contentId = assertValidId(obj.contentId, 'contentId');
  const episodeId = obj.episodeId ? assertValidId(obj.episodeId, 'episodeId') : undefined;
  const profileId = obj.profileId ? assertValidId(obj.profileId, 'profileId') : undefined;
  const deviceId = obj.deviceId ? assertValidId(obj.deviceId, 'deviceId') : undefined;
  const bunnyVideoId =
    typeof obj.bunnyVideoId === 'string' && obj.bunnyVideoId.trim().length > 0
      ? assertValidId(obj.bunnyVideoId, 'bunnyVideoId')
      : undefined;

  return {
    contentId,
    episodeId,
    profileId,
    deviceId,
    bunnyVideoId,
    streamRef: sanitizeShortString(obj.streamRef, 64) || 'hls_primary',
    certification: sanitizeShortString(obj.certification, 16) || 'U/A 13+',
    profileMaxCertification: sanitizeShortString(obj.profileMaxCertification, 16) || 'A',
    isKidsProfile: Boolean(obj.isKidsProfile),
    isLive: Boolean(obj.isLive),
  };
}
