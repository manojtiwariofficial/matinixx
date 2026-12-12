import crypto from 'node:crypto';
import type { Response } from 'express';
import type { PlaybackSessionResponse } from '../../shared/contracts';
import { bunnyStreamService } from '../services/bunnyStreamService';
import { AppHttpError, type AuthenticatedRequest } from '../types/express';
import { validatePlaybackSessionPayload } from '../validators/apiValidators';

const CERTIFICATION_RANK: Record<string, number> = {
  'U': 0,
  'U/A 7+': 1,
  'U/A 13+': 2,
  'U/A 16+': 3,
  'A': 4,
};

export function authorizePlaybackInternal(req: AuthenticatedRequest): PlaybackSessionResponse {
  const payload = validatePlaybackSessionPayload(req.body);
  const contentRank = CERTIFICATION_RANK[payload.certification || 'U/A 13+'] ?? 2;
  const effectiveMaxRank = payload.isKidsProfile
    ? Math.min(CERTIFICATION_RANK[payload.profileMaxCertification || 'U/A 7+'] ?? 1, CERTIFICATION_RANK['U/A 7+'])
    : (CERTIFICATION_RANK[payload.profileMaxCertification || 'A'] ?? 4);

  if (contentRank > effectiveMaxRank) {
    throw new AppHttpError(
      403,
      'PARENTAL_RESTRICTED',
      'This title exceeds the parental control certification limit for the active profile.'
    );
  }

  const stream = bunnyStreamService.resolvePlaybackStream({
    streamRef: payload.streamRef || 'hls_primary',
    bunnyVideoId: payload.bunnyVideoId,
    isLive: Boolean(payload.isLive),
  });

  const expiresAtMs = Date.now() + 1000 * 60 * 30;
  const sessionId = `ps_${crypto.randomBytes(10).toString('hex')}`;
  const playbackToken = bunnyStreamService.signSessionToken({
    sid: sessionId,
    cid: payload.contentId,
    bvid: stream.bunnyVideoId || '',
    uid: req.actor?.uid || 'guest',
    exp: expiresAtMs,
    kids: Boolean(payload.isKidsProfile),
    live: Boolean(payload.isLive),
  });

  return {
    sessionId,
    authorized: true,
    contentId: payload.contentId,
    bunnyVideoId: stream.bunnyVideoId,
    playbackToken,
    expiresAt: new Date(expiresAtMs).toISOString(),
    protocol: 'hls',
    provider: stream.provider,
    hlsUrl: stream.hlsUrl,
    mp4Url: stream.mp4Url,
    embedUrl: stream.embedUrl,
    thumbnailUrl: stream.thumbnailUrl,
    qualities: stream.qualities,
    audioTracks: stream.audioTracks,
    subtitles: stream.subtitles,
    entitlementSource: req.actor ? 'server-verified-authenticated' : 'server-verified-free-tier',
  };
}

export const playbackController = {
  createSessionV1(req: AuthenticatedRequest, res: Response): void {
    const session = authorizePlaybackInternal(req);
    res.status(201).json({
      success: true,
      data: session,
      meta: {
        dataSource: session.provider === 'bunny_stream' ? 'firestore_studio' : 'development_demo',
        timestamp: new Date().toISOString(),
      },
    });
  },

  authorizeLegacy(req: AuthenticatedRequest, res: Response): void {
    const session = authorizePlaybackInternal(req);
    res.json(session);
  },
};
