import serverless from 'serverless-http';
import { createApiApp } from '../../server/app';

const FN_PREFIX = '/.netlify/functions/api';

/**
 * Normalizes incoming Netlify Function paths so Express always receives
 * canonical `/api/...` routes regardless of how Netlify forwards splats.
 */
export function normalizeNetlifyApiPath(rawPath: string | undefined): string {
  const input = (rawPath || '/').trim() || '/';
  let normalized = input.startsWith(FN_PREFIX) ? input.slice(FN_PREFIX.length) || '/' : input;
  if (!normalized.startsWith('/')) {
    normalized = `/${normalized}`;
  }
  if (normalized === '/api' || normalized.startsWith('/api/')) {
    return normalized;
  }
  return `/api${normalized === '/' ? '/health' : normalized}`;
}

const app = createApiApp();
const expressHandler = serverless(app, {
  request(req: { url?: string }, event: { path?: string; rawQuery?: string }) {
    const normalizedPath = normalizeNetlifyApiPath(event.path || req.url);
    const query = event.rawQuery ? `?${event.rawQuery}` : '';
    req.url = `${normalizedPath}${query}`;
  },
});

export const handler = async (event: Record<string, unknown>, context: Record<string, unknown>) => {
  return expressHandler(event, context);
};
