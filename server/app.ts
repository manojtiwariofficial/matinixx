import express from 'express';
import { getIntegrationStatus, serverConfig } from './config/env';
import { playbackController } from './controllers/playbackController';
import { optionalAuth } from './middleware/authMiddleware';
import { apiNotFoundHandler, centralizedErrorHandler } from './middleware/errorHandler';
import { createRateLimiter } from './middleware/rateLimit';
import { createFinancialRouter } from './routes/financialRouter';
import { createV1Router } from './routes/v1Router';
import type { AuthenticatedRequest } from './types/express';

/**
 * Pure Express API application without Vite or dev-server dependencies.
 * Safe to bundle inside serverless runtimes (Netlify Functions, Cloud Run, etc.).
 */
export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  const standardJsonParser = express.json({
    limit: '64kb',
    verify: (req, _res, buf) => {
      (req as AuthenticatedRequest).rawBody = buf.toString('utf8');
    },
  });
  const mediaUploadJsonParser = express.json({ limit: '12mb' });

  app.use((req, res, next) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin.replace(/\/+$/g, '') : '';
    if (origin && serverConfig.allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  app.use((req, res, next) => {
    if (req.path === '/api/v1/studio/storage/upload') {
      return mediaUploadJsonParser(req, res, next);
    }
    return standardJsonParser(req, res, next);
  });

  const legacyLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 180 });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'matinixx-viewer-api',
      integrations: getIntegrationStatus(),
      timestamp: new Date().toISOString(),
    });
  });

  // Canonical Versioned Shared Backend Contract (/api/v1/*)
  app.use('/api/v1', createV1Router());

  // MATINIXX Financial Engine Canonical REST APIs (/api/admin/*, /api/wallet/*)
  app.use('/api', createFinancialRouter());

  // Legacy Viewer routes kept for seamless backward compatibility
  app.post('/api/playback/authorize', legacyLimiter, optionalAuth, playbackController.authorizeLegacy);

  app.get('/api/subscription/status', legacyLimiter, optionalAuth, (req: AuthenticatedRequest, res) => {
    res.json({
      authenticated: Boolean(req.actor),
      billingConfigured: false,
      activePlan: {
        tier: 'free',
        name: 'MATINIXX Free Access',
        status: 'active',
        maxResolution: '1080p Full HD',
        simultaneousStreams: 1,
        devicesAllowed: 2,
        premiumAccess: false,
      },
      availablePlans: [
        {
          tier: 'free',
          name: 'Free',
          priceMonthly: 'Free',
          maxResolution: '720p HD',
          simultaneousStreams: 1,
          devicesAllowed: 1,
          features: ['Ad-supported movies & Live TV', 'Single device streaming', 'Standard audio'],
        },
        {
          tier: 'basic',
          name: 'Basic',
          priceMonthly: 'Configured via Billing',
          maxResolution: '720p HD',
          simultaneousStreams: 1,
          devicesAllowed: 2,
          features: ['Full HD-ready mobile & web', 'Ad-free MATINIXX Originals', '2 linked devices'],
        },
        {
          tier: 'standard',
          name: 'Standard',
          priceMonthly: 'Configured via Billing',
          maxResolution: '1080p Full HD',
          simultaneousStreams: 2,
          devicesAllowed: 4,
          features: ['1080p Full HD on TV & Web', '2 simultaneous streams', 'Multi-language audio & subtitles'],
        },
        {
          tier: 'premium',
          name: 'Premium',
          priceMonthly: 'Configured via Billing',
          maxResolution: '4K UHD',
          simultaneousStreams: 4,
          devicesAllowed: 6,
          features: ['4K UHD + Dolby Atmos', '4 simultaneous streams', 'Early access to Studio Premieres'],
        },
      ],
      notice:
        'Payment gateway integration is intentionally decoupled for future billing activation. Subscriptions are verified exclusively by the backend.',
    });
  });

  // Unmatched /api/* routes return consistent JSON 404 envelope
  app.use('/api', apiNotFoundHandler);
  app.use('/api', centralizedErrorHandler);

  return app;
}
