import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { getIntegrationStatus, serverConfig } from './server/config/env';
import { playbackController } from './server/controllers/playbackController';
import { optionalAuth } from './server/middleware/authMiddleware';
import { apiNotFoundHandler, centralizedErrorHandler } from './server/middleware/errorHandler';
import { createRateLimiter } from './server/middleware/rateLimit';
import { createFinancialRouter } from './server/routes/financialRouter';
import { createV1Router } from './server/routes/v1Router';
import type { AuthenticatedRequest } from './server/types/express';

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

async function startServer() {
  const app = createApiApp();

  if (!serverConfig.isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    // Serve standalone MATINIXX MANAGER app shell on /manager and /manager/*
    app.get(['/manager', '/manager/*', '/manager.html'], async (req, res, next) => {
      try {
        const managerHtmlPath = path.resolve(process.cwd(), 'manager.html');
        const template = fs.readFileSync(managerHtmlPath, 'utf8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').end(transformed);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { index: false }));

    // Dedicated MATINIXX MANAGER production entry
    app.get(['/manager', '/manager/*', '/manager.html'], (_req, res) => {
      const managerFile = path.join(distDir, 'manager.html');
      if (fs.existsSync(managerFile)) {
        res.sendFile(managerFile);
      } else {
        res.status(404).send('MATINIXX MANAGER build output not found. Run npm run build.');
      }
    });

    app.use((_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(serverConfig.port, '0.0.0.0', () => {
    console.log(`MATINIXX Viewer & Shared API v1 running on http://0.0.0.0:${serverConfig.port}`);
  });
}

if (process.env.VITEST !== 'true' && process.env.MATINIXX_DISABLE_AUTOSTART !== 'true') {
  startServer().catch((err) => {
    console.error('Failed to start MATINIXX server:', err);
    process.exit(1);
  });
}
