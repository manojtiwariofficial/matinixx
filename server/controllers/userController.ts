import type { Response } from 'express';
import { userStateService } from '../services/userStateService';
import { AppHttpError, type AuthenticatedRequest } from '../types/express';
import {
  assertValidId,
  sanitizeShortString,
  validateWatchProgressPayload,
  validateWatchlistPayload,
} from '../validators/apiValidators';

function getActorUid(req: AuthenticatedRequest): string {
  if (!req.actor?.uid) {
    throw new AppHttpError(401, 'UNAUTHORIZED', 'Verified user authentication is required.');
  }
  return req.actor.uid;
}

export const userController = {
  getProfiles(req: AuthenticatedRequest, res: Response): void {
    const uid = getActorUid(req);
    res.json({
      success: true,
      data: userStateService.getProfiles(uid),
      meta: { dataSource: 'development_demo', timestamp: new Date().toISOString() },
    });
  },

  getWatchlist(req: AuthenticatedRequest, res: Response): void {
    const uid = getActorUid(req);
    const profileId = sanitizeShortString(req.query.profileId, 128) || undefined;
    res.json({
      success: true,
      data: userStateService.getWatchlist(uid, profileId),
      meta: { dataSource: 'development_demo', timestamp: new Date().toISOString() },
    });
  },

  addWatchlist(req: AuthenticatedRequest, res: Response): void {
    const uid = getActorUid(req);
    const payload = validateWatchlistPayload(req.body);
    const created = userStateService.addWatchlistItem(uid, payload);
    res.status(201).json({
      success: true,
      data: created,
      meta: { dataSource: 'development_demo', timestamp: new Date().toISOString() },
    });
  },

  removeWatchlist(req: AuthenticatedRequest, res: Response): void {
    const uid = getActorUid(req);
    const itemId = assertValidId(req.params.id, 'watchlistItemId');
    const result = userStateService.removeWatchlistItem(uid, itemId);
    res.json({
      success: true,
      data: result,
      meta: { dataSource: 'development_demo', timestamp: new Date().toISOString() },
    });
  },

  upsertWatchProgress(req: AuthenticatedRequest, res: Response): void {
    const uid = getActorUid(req);
    const payload = validateWatchProgressPayload(req.body);
    const saved = userStateService.upsertWatchProgress(uid, payload);
    res.json({
      success: true,
      data: saved,
      meta: { dataSource: 'development_demo', timestamp: new Date().toISOString() },
    });
  },

  getContinueWatching(req: AuthenticatedRequest, res: Response): void {
    const uid = getActorUid(req);
    const profileId = sanitizeShortString(req.query.profileId, 128) || undefined;
    res.json({
      success: true,
      data: userStateService.getContinueWatching(uid, profileId),
      meta: { dataSource: 'development_demo', timestamp: new Date().toISOString() },
    });
  },

  getNotifications(req: AuthenticatedRequest, res: Response): void {
    const uid = getActorUid(req);
    res.json({
      success: true,
      data: userStateService.getNotifications(uid),
      meta: { dataSource: 'development_demo', timestamp: new Date().toISOString() },
    });
  },
};
