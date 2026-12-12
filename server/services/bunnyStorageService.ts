import crypto from 'node:crypto';
import { getBunnyStorageConfig } from '../config/env';
import { AppHttpError } from '../types/express';

export type BunnyStorageFolder = 'posters' | 'thumbnails' | 'banners' | 'subtitles' | 'media';

const ALLOWED_FOLDERS: ReadonlySet<BunnyStorageFolder> = new Set([
  'posters',
  'thumbnails',
  'banners',
  'subtitles',
  'media',
]);

const ALLOWED_MIME_TYPES: ReadonlyMap<string, string> = new Map([
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
  ['image/avif', 'avif'],
  ['text/vtt', 'vtt'],
]);

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB

const REGION_HOST_MAP: Readonly<Record<string, string>> = {
  '': 'storage.bunnycdn.com',
  de: 'storage.bunnycdn.com',
  falkenstein: 'storage.bunnycdn.com',
  default: 'storage.bunnycdn.com',
  sg: 'sg.storage.bunnycdn.com',
  singapore: 'sg.storage.bunnycdn.com',
  ny: 'ny.storage.bunnycdn.com',
  newyork: 'ny.storage.bunnycdn.com',
  la: 'la.storage.bunnycdn.com',
  losangeles: 'la.storage.bunnycdn.com',
  uk: 'uk.storage.bunnycdn.com',
  london: 'uk.storage.bunnycdn.com',
  se: 'se.storage.bunnycdn.com',
  stockholm: 'se.storage.bunnycdn.com',
  br: 'br.storage.bunnycdn.com',
  saopaulo: 'br.storage.bunnycdn.com',
  jh: 'jh.storage.bunnycdn.com',
  johannesburg: 'jh.storage.bunnycdn.com',
  syd: 'syd.storage.bunnycdn.com',
  sydney: 'syd.storage.bunnycdn.com',
};

export interface BunnyStorageUploadResult {
  storageZone: string;
  storageHost: string;
  objectPath: string;
  contentType: string;
  sizeBytes: number;
  publicUrl: string;
  signedUrl: string | null;
  tokenProtected: boolean;
}

export function resolveBunnyStorageHost(region: string): string {
  const normalized = region.trim().toLowerCase().replace(/[\s_-]+/g, '');
  return REGION_HOST_MAP[normalized] || 'storage.bunnycdn.com';
}

export function sanitizeStorageFileName(rawName: string, fallbackExt: string): string {
  const withoutPath = rawName.trim().replace(/^.*[\\/]/, '');
  const withoutExt = withoutPath.replace(/\.[a-z0-9]{2,5}$/i, '');
  const cleanedStem = withoutExt
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '');

  const stem = (cleanedStem || `asset-${Date.now()}`).slice(0, 96);
  return `${stem}.${fallbackExt}`;
}

export function normalizeStorageObjectPath(folder: string, fileName: string, contentType: string): {
  folder: BunnyStorageFolder;
  fileName: string;
  objectPath: string;
  normalizedMime: string;
} {
  const cleanFolder = folder.trim().toLowerCase() as BunnyStorageFolder;
  if (!ALLOWED_FOLDERS.has(cleanFolder)) {
    throw new AppHttpError(
      400,
      'VALIDATION_ERROR',
      `Invalid Bunny Storage folder "${folder}". Allowed folders: posters, thumbnails, banners, subtitles, media.`
    );
  }
  const normalizedMime = contentType.trim().toLowerCase().split(';')[0] || '';
  const ext = ALLOWED_MIME_TYPES.get(normalizedMime);
  if (!ext) {
    throw new AppHttpError(
      400,
      'VALIDATION_ERROR',
      `Unsupported contentType "${contentType}". Allowed types: image/jpeg, image/png, image/webp, image/avif, text/vtt.`
    );
  }
  const safeName = sanitizeStorageFileName(fileName, ext);
  return {
    folder: cleanFolder,
    fileName: safeName,
    objectPath: `/${cleanFolder}/${safeName}`,
    normalizedMime,
  };
}

/**
 * Generates a Bunny CDN Pull Zone URL Token Authentication V2 signed URL
 * when BUNNY_STORAGE_TOKEN_KEY is configured on the server.
 */
export function signBunnyStorageCdnUrl(
  objectPath: string,
  expiresInSeconds = 3600,
  nowMs = Date.now()
): string | null {
  const cfg = getBunnyStorageConfig();
  if (!cfg.cdnBaseUrl || !cfg.tokenKey) {
    return null;
  }
  const normalizedPath = objectPath.startsWith('/') ? objectPath : `/${objectPath}`;
  const expires = Math.floor(nowMs / 1000) + Math.max(60, Math.min(86_400, Math.floor(expiresInSeconds)));
  const hashable = `${cfg.tokenKey}${normalizedPath}${expires}`;
  const token = crypto
    .createHash('sha256')
    .update(hashable)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');

  return `${cfg.cdnBaseUrl}${normalizedPath}?token=${token}&expires=${expires}`;
}

export function buildBunnyStoragePublicUrl(objectPath: string): string {
  const cfg = getBunnyStorageConfig();
  if (!cfg.cdnBaseUrl) {
    throw new AppHttpError(
      503,
      'SERVICE_UNCONFIGURED',
      'BUNNY_STORAGE_CDN_BASE_URL is not configured on the server.'
    );
  }
  const normalizedPath = objectPath.startsWith('/') ? objectPath : `/${objectPath}`;
  return `${cfg.cdnBaseUrl}${normalizedPath}`;
}

export const bunnyStorageService = {
  isConfigured(): boolean {
    const cfg = getBunnyStorageConfig();
    return Boolean(cfg.zone && cfg.apiKey && cfg.cdnBaseUrl);
  },

  assertConfigured() {
    const cfg = getBunnyStorageConfig();
    if (!cfg.zone || !cfg.apiKey || !cfg.cdnBaseUrl) {
      throw new AppHttpError(
        503,
        'SERVICE_UNCONFIGURED',
        'Bunny Storage is not configured. Set BUNNY_STORAGE_ZONE, BUNNY_STORAGE_REGION, BUNNY_STORAGE_API_KEY, and BUNNY_STORAGE_CDN_BASE_URL in server secrets.'
      );
    }
    // Guard against mistakenly passing the hostname as the zone name
    if (cfg.zone.includes('.') || cfg.zone.includes('/')) {
      throw new AppHttpError(
        503,
        'SERVICE_UNCONFIGURED',
        'BUNNY_STORAGE_ZONE must be the Bunny Storage Zone name (e.g. matinixx-storage), not a hostname.'
      );
    }
    return cfg;
  },

  /**
   * Uploads poster, thumbnail, banner, subtitle, or artwork bytes to Bunny Storage via server-side PUT.
   */
  async uploadAsset(params: {
    folder: string;
    fileName: string;
    contentType: string;
    buffer: Buffer;
  }): Promise<BunnyStorageUploadResult> {
    const cfg = this.assertConfigured();
    if (!Buffer.isBuffer(params.buffer) || params.buffer.length === 0) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', 'Upload payload is empty.');
    }
    if (params.buffer.length > MAX_UPLOAD_BYTES) {
      throw new AppHttpError(400, 'VALIDATION_ERROR', 'File exceeds maximum allowed size of 8 MB.');
    }

    const normalized = normalizeStorageObjectPath(params.folder, params.fileName, params.contentType);
    const storageHost = resolveBunnyStorageHost(cfg.region);
    const uploadEndpoint = `https://${storageHost}/${encodeURIComponent(cfg.zone)}${normalized.objectPath}`;

    const res = await fetch(uploadEndpoint, {
      method: 'PUT',
      headers: {
        AccessKey: cfg.apiKey,
        'Content-Type': normalized.normalizedMime,
      },
      body: new Uint8Array(params.buffer),
    });

    if (!res.ok) {
      throw new AppHttpError(
        502,
        'INTERNAL_ERROR',
        `Bunny Storage upload failed with HTTP ${res.status}. Verify BUNNY_STORAGE_ZONE, BUNNY_STORAGE_REGION, and BUNNY_STORAGE_API_KEY.`
      );
    }

    const publicUrl = `${cfg.cdnBaseUrl}${normalized.objectPath}`;
    const signedUrl = signBunnyStorageCdnUrl(normalized.objectPath, 3600);
    return {
      storageZone: cfg.zone,
      storageHost,
      objectPath: normalized.objectPath,
      contentType: normalized.normalizedMime,
      sizeBytes: params.buffer.length,
      publicUrl,
      signedUrl,
      tokenProtected: Boolean(signedUrl),
    };
  },
};
