import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { createServer as createViteServer } from 'vite';

if (process.env.VITEST !== 'true' && process.env.MATINIXX_DISABLE_AUTOSTART !== 'true') {
  dotenv.config();
}

import { createApiApp } from './server/app';
import { serverConfig } from './server/config/env';

export { createApiApp };

async function startServer() {
  const app = createApiApp();
  const httpServer = http.createServer(app);

  if (!serverConfig.isProd) {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
      },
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

  httpServer.listen(serverConfig.port, '0.0.0.0', () => {
    console.log(`MATINIXX Viewer & Shared API v1 running on http://0.0.0.0:${serverConfig.port}`);
  });
}

if (process.env.VITEST !== 'true' && process.env.MATINIXX_DISABLE_AUTOSTART !== 'true') {
  startServer().catch((err) => {
    console.error('Failed to start MATINIXX server:', err);
    process.exit(1);
  });
}
