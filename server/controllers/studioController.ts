import type { NextFunction, Response } from 'express';
import { getIntegrationStatus, serverConfig } from '../config/env';
import { getFirebaseAdminStatus } from '../config/firebaseAdmin';
import { bunnyStorageService } from '../services/bunnyStorageService';
import { bunnyStreamService } from '../services/bunnyStreamService';
import { AppHttpError, type AuthenticatedRequest } from '../types/express';

const ALLOWED_SUBSCRIPTION_TIERS = new Set(['basic', 'standard', 'premium']);

export const studioController = {
  /**
   * GET /api/v1/studio/status
   * Returns sanitized integration status for authenticated Studio staff (never leaks secrets).
   */
  getStatus(req: AuthenticatedRequest, res: Response): void {
    const integrations = getIntegrationStatus();
    res.json({
      success: true,
      data: {
        actor: {
          uid: req.actor?.uid || '',
          email: req.actor?.email || '',
          role: req.actor?.role || 'viewer',
        },
        integrations,
        firebaseAdmin: getFirebaseAdminStatus(),
        requiredEnvVars: {
          bunnyStream: [
            'BUNNY_STREAM_LIBRARY_ID',
            'BUNNY_STREAM_API_KEY',
            'BUNNY_STREAM_READ_API_KEY',
            'BUNNY_STREAM_CDN_HOSTNAME',
            'BUNNY_STREAM_TOKEN_KEY',
            'BUNNY_STREAM_WEBHOOK_SECRET',
          ],
          bunnyStorage: [
            'BUNNY_STORAGE_ZONE',
            'BUNNY_STORAGE_REGION',
            'BUNNY_STORAGE_API_KEY',
            'BUNNY_STORAGE_CDN_BASE_URL',
            'BUNNY_STORAGE_TOKEN_KEY',
          ],
          billing: [
            'PAYMENT_GATEWAY_PROVIDER',
            'PAYMENT_GATEWAY_SECRET_KEY',
            'PAYMENT_GATEWAY_WEBHOOK_SECRET',
          ],
        },
      },
      meta: { timestamp: new Date().toISOString() },
    });
  },

  /**
   * POST /api/v1/studio/storage/upload
   * Server-side Bunny Storage upload for posters, thumbnails, banners, and VTT subtitles.
   */
  async uploadBunnyStorageAsset(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const folder = typeof body.folder === 'string' ? body.folder : '';
      const fileName = typeof body.fileName === 'string' ? body.fileName : '';
      const contentType = typeof body.contentType === 'string' ? body.contentType : '';
      const dataBase64 = typeof body.dataBase64 === 'string' ? body.dataBase64.trim() : '';

      if (!dataBase64) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'dataBase64 payload is required.');
      }

      const cleanedBase64 = dataBase64.includes(',') ? dataBase64.split(',').pop() || '' : dataBase64;
      const buffer = Buffer.from(cleanedBase64, 'base64');
      const result = await bunnyStorageService.uploadAsset({
        folder,
        fileName,
        contentType,
        buffer,
      });

      res.status(201).json({
        success: true,
        data: result,
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/v1/studio/bunny/videos
   */
  async listBunnyVideos(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const page = Number(req.query.page) || 1;
      const itemsPerPage = Number(req.query.limit) || 25;
      const data = await bunnyStreamService.listLibraryVideos(page, itemsPerPage);
      res.json({
        success: true,
        data,
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/v1/studio/bunny/upload-init
   * Creates a real Bunny Stream video object and returns a signed TUS upload session.
   */
  async initBunnyUpload(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const title = typeof body.title === 'string' ? body.title : '';
      const collectionId = typeof body.collectionId === 'string' ? body.collectionId : undefined;
      const data = await bunnyStreamService.createVideoAndInitTusUpload(title, collectionId);
      res.status(201).json({
        success: true,
        data,
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/v1/studio/bunny/videos/:videoId
   */
  async getBunnyVideoStatus(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const videoId = String(req.params.videoId || '');
      const data = await bunnyStreamService.getVideoDetails(videoId);
      res.json({
        success: true,
        data,
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * DELETE /api/v1/studio/bunny/videos/:videoId
   */
  async deleteBunnyVideo(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const videoId = String(req.params.videoId || '');
      const data = await bunnyStreamService.deleteVideo(videoId);
      res.json({
        success: true,
        data,
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/v1/webhooks/bunny-stream
   * Verifies official Bunny Stream X-BunnyStream-Signature (HMAC-SHA256) against
   * the exact preserved raw request body bytes and validates VideoLibraryId.
   */
  handleBunnyWebhook(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const bunnyCfg = serverConfig.bunnyStream;
      if (!bunnyCfg.webhookSecret) {
        throw new AppHttpError(
          503,
          'SERVICE_UNCONFIGURED',
          'Bunny Stream webhook verification secret is not configured. Set BUNNY_STREAM_WEBHOOK_SECRET or BUNNY_STREAM_READ_API_KEY in server secrets.'
        );
      }

      const providedSignature =
        (typeof req.headers['x-bunnystream-signature'] === 'string'
          ? req.headers['x-bunnystream-signature']
          : undefined) ||
        (typeof req.headers['x-bunny-signature'] === 'string'
          ? req.headers['x-bunny-signature']
          : undefined);

      const rawBody = req.rawBody;
      if (!rawBody || !bunnyStreamService.verifyWebhookSignature(rawBody, providedSignature)) {
        throw new AppHttpError(401, 'UNAUTHORIZED', 'Invalid Bunny Stream webhook signature.');
      }

      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const videoGuid = typeof body.VideoGuid === 'string' ? body.VideoGuid : '';
      const statusNum = typeof body.Status === 'number' ? body.Status : -1;
      const incomingLibraryId =
        body.VideoLibraryId !== undefined && body.VideoLibraryId !== null
          ? String(body.VideoLibraryId).trim()
          : '';

      if (bunnyCfg.libraryId && incomingLibraryId && incomingLibraryId !== bunnyCfg.libraryId) {
        throw new AppHttpError(
          403,
          'FORBIDDEN',
          'Webhook VideoLibraryId does not match configured MATINIXX Bunny Stream library.'
        );
      }

      if (!videoGuid || statusNum < 0) {
        throw new AppHttpError(400, 'VALIDATION_ERROR', 'Missing VideoGuid or numeric Status in webhook payload.');
      }

      const mappedStatus = bunnyStreamService.mapBunnyStatusCode(statusNum);
      res.json({
        success: true,
        data: {
          videoId: bunnyStreamService.assertValidVideoId(videoGuid),
          videoLibraryId: incomingLibraryId || bunnyCfg.libraryId || null,
          bunnyStatusCode: statusNum,
          processingStatus: mappedStatus,
          eventId: typeof body.EventId === 'string' ? body.EventId : null,
          signatureVersion:
            typeof req.headers['x-bunnystream-signature-version'] === 'string'
              ? req.headers['x-bunnystream-signature-version']
              : 'v1',
          receivedAt: new Date().toISOString(),
        },
        meta: { timestamp: new Date().toISOString() },
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/v1/subscriptions/verify
   * Server-side payment verification contract. Never simulates successful payments.
   */
  verifySubscriptionPayment(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const tier = typeof body.tier === 'string' ? body.tier.trim().toLowerCase() : '';
      const providerTransactionId =
        typeof body.providerTransactionId === 'string' ? body.providerTransactionId.trim() : '';

      if (!ALLOWED_SUBSCRIPTION_TIERS.has(tier)) {
        throw new AppHttpError(
          400,
          'VALIDATION_ERROR',
          'Invalid subscription tier. Must be one of: basic, standard, premium.'
        );
      }
      if (!providerTransactionId || providerTransactionId.length < 6 || providerTransactionId.length > 128) {
        throw new AppHttpError(
          400,
          'VALIDATION_ERROR',
          'A valid providerTransactionId (6-128 chars) is required for server verification.'
        );
      }

      if (!serverConfig.billing.provider || !serverConfig.billing.secretKey) {
        throw new AppHttpError(
          503,
          'SERVICE_UNCONFIGURED',
          'Payment gateway is not configured on the server. Configure PAYMENT_GATEWAY_PROVIDER and PAYMENT_GATEWAY_SECRET_KEY to verify live transactions.'
        );
      }

      // When a real billing gateway provider is configured, provider-specific verification API call goes here.
      throw new AppHttpError(
        503,
        'SERVICE_UNCONFIGURED',
        `Billing provider "${serverConfig.billing.provider}" verification adapter must be enabled for transaction verification.`
      );
    } catch (err) {
      next(err);
    }
  },
};
