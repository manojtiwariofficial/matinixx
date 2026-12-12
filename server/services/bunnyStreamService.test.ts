import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { bunnyStreamService } from './bunnyStreamService';
import { resolveVerifiedRole } from '../middleware/authMiddleware';
import { AppHttpError } from '../types/express';

const ENV_KEYS = [
  'BUNNY_STREAM_LIBRARY_ID',
  'BUNNY_STREAM_API_KEY',
  'BUNNY_STREAM_READ_API_KEY',
  'BUNNY_STREAM_CDN_HOSTNAME',
  'BUNNY_STREAM_TOKEN_KEY',
  'BUNNY_STREAM_TOKEN_AUTH_KEY',
  'BUNNY_STREAM_WEBHOOK_SECRET',
  'MATINIXX_ALLOW_DEMO_PLAYBACK',
  'NODE_ENV',
] as const;

async function withEnv(
  overrides: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>>,
  fn: () => Promise<void> | void
): Promise<void> {
  const backup: Record<string, string | undefined> = {};
  for (const k of ENV_KEYS) {
    backup[k] = process.env[k];
    if (k in overrides) {
      const val = overrides[k];
      if (val === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = val;
      }
    }
  }
  try {
    await fn();
  } finally {
    for (const k of ENV_KEYS) {
      if (backup[k] === undefined) {
        delete process.env[k];
      } else {
        process.env[k] = backup[k];
      }
    }
  }
}

test('Bunny Stream TUS signature uses exact SHA-256 contract without leaking API key', () => {
  const sig = bunnyStreamService.computeTusSignature({
    libraryId: '123456',
    apiKey: 'synthetic-api-key',
    expirationTime: 1800000000,
    videoId: 'vid-abc-1234',
  });
  const expected = crypto
    .createHash('sha256')
    .update('123456synthetic-api-key1800000000vid-abc-1234')
    .digest('hex');

  assert.equal(sig, expected);
  assert.equal(sig.length, 64);
  assert.ok(!sig.includes('synthetic-api-key'));
});

test('Bunny Stream assertValidVideoId & extractBunnyVideoId validate IDs and prevent path traversal', () => {
  assert.equal(bunnyStreamService.assertValidVideoId('a1b2c3d4-e5f6-7890'), 'a1b2c3d4-e5f6-7890');
  assert.throws(() => bunnyStreamService.assertValidVideoId('../etc/passwd'), AppHttpError);
  assert.throws(() => bunnyStreamService.assertValidVideoId('ab'), AppHttpError);
  assert.throws(() => bunnyStreamService.assertValidVideoId('bad id with spaces'), AppHttpError);

  assert.equal(
    bunnyStreamService.extractBunnyVideoId('11111111-2222-3333-4444-555555555555', 'hls_primary'),
    '11111111-2222-3333-4444-555555555555'
  );
  assert.equal(
    bunnyStreamService.extractBunnyVideoId(undefined, 'bunny:vid_custom_9988'),
    'vid_custom_9988'
  );
  assert.equal(
    bunnyStreamService.extractBunnyVideoId(undefined, 'a1b2c3d4-e5f6-4890-abcd-ef1234567890'),
    'a1b2c3d4-e5f6-4890-abcd-ef1234567890'
  );
  assert.equal(bunnyStreamService.extractBunnyVideoId(undefined, 'hls_primary'), null);
});

test('Bunny CDN V2 directory HLS token signing matches official token_path algorithm', async () => {
  await withEnv(
    {
      BUNNY_STREAM_CDN_HOSTNAME: 'vz-test-host.b-cdn.net',
      BUNNY_STREAM_TOKEN_KEY: 'synthetic-token-auth-key',
    },
    () => {
      const videoId = 'a1b2c3d4-e5f6-4890-abcd-ef1234567890';
      const nowSeconds = 1750000000;
      const signed = bunnyStreamService.signBunnyHlsUrl(videoId, 1800, { nowSeconds });

      const expires = nowSeconds + 1800;
      const tokenPath = `/${videoId}/`;
      const expectedToken = crypto
        .createHash('sha256')
        .update(`synthetic-token-auth-key${tokenPath}${expires}token_path=${tokenPath}`)
        .digest('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/g, '');

      const expectedUrl = `https://vz-test-host.b-cdn.net/bcdn_token=${expectedToken}&expires=${expires}&token_path=${encodeURIComponent(tokenPath)}/${videoId}/playlist.m3u8`;
      assert.equal(signed, expectedUrl);
      assert.ok(!signed.includes('synthetic-token-auth-key'));
    }
  );
});

test('Bunny CDN single-file signing secures thumbnail/MP4 and rejects traversal file names', async () => {
  await withEnv(
    {
      BUNNY_STREAM_CDN_HOSTNAME: 'vz-test-host.b-cdn.net',
      BUNNY_STREAM_TOKEN_KEY: 'synthetic-token-auth-key',
    },
    () => {
      const videoId = 'vid-file-1234';
      const nowSeconds = 1750000000;
      const signedThumb = bunnyStreamService.signBunnyFileUrl(videoId, 'thumbnail.jpg', 900, {
        nowSeconds,
      });
      const expires = nowSeconds + 900;
      const expectedToken = crypto
        .createHash('sha256')
        .update(`synthetic-token-auth-key/${videoId}/thumbnail.jpg${expires}`)
        .digest('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/g, '');

      assert.equal(
        signedThumb,
        `https://vz-test-host.b-cdn.net/${videoId}/thumbnail.jpg?token=${expectedToken}&expires=${expires}`
      );
      assert.throws(() => bunnyStreamService.signBunnyFileUrl(videoId, '../secret.mp4'), AppHttpError);
    }
  );
});

test('Bunny Stream webhook HMAC-SHA256 verification checks exact raw body bytes and supports read-key fallback', async () => {
  const rawBody = '{\n  "VideoLibraryId": 999001,\n  "VideoGuid": "vid-hook-1234",\n  "Status": 3\n}';

  await withEnv(
    {
      BUNNY_STREAM_WEBHOOK_SECRET: 'synthetic-webhook-secret',
      BUNNY_STREAM_READ_API_KEY: 'synthetic-read-key',
    },
    () => {
      const validSig = crypto
        .createHmac('sha256', 'synthetic-webhook-secret')
        .update(rawBody, 'utf8')
        .digest('hex');

      assert.equal(bunnyStreamService.verifyWebhookSignature(rawBody, validSig), true);
      // Re-serialized compact JSON with different whitespace MUST fail verification
      const reserialized = JSON.stringify(JSON.parse(rawBody));
      assert.equal(bunnyStreamService.verifyWebhookSignature(reserialized, validSig), false);
      assert.equal(bunnyStreamService.verifyWebhookSignature(rawBody, 'deadbeef'), false);
      assert.equal(bunnyStreamService.verifyWebhookSignature(rawBody, undefined), false);
    }
  );

  // Official Bunny fallback: when BUNNY_STREAM_WEBHOOK_SECRET is omitted, BUNNY_STREAM_READ_API_KEY verifies signatures
  await withEnv(
    {
      BUNNY_STREAM_WEBHOOK_SECRET: undefined,
      BUNNY_STREAM_READ_API_KEY: 'synthetic-read-key',
      BUNNY_STREAM_API_KEY: 'synthetic-write-key',
    },
    () => {
      const readKeySig = crypto
        .createHmac('sha256', 'synthetic-read-key')
        .update(rawBody, 'utf8')
        .digest('hex');
      assert.equal(bunnyStreamService.verifyWebhookSignature(rawBody, readKeySig), true);
    }
  );
});

test('Bunny Stream throws honest 503 SERVICE_UNCONFIGURED when server env vars are missing', async () => {
  await withEnv(
    {
      BUNNY_STREAM_LIBRARY_ID: undefined,
      BUNNY_STREAM_API_KEY: undefined,
      BUNNY_STREAM_READ_API_KEY: undefined,
      BUNNY_STREAM_CDN_HOSTNAME: undefined,
      BUNNY_STREAM_TOKEN_KEY: undefined,
      BUNNY_STREAM_WEBHOOK_SECRET: undefined,
    },
    async () => {
      assert.equal(bunnyStreamService.isConfigured(), false);
      assert.throws(
        () => bunnyStreamService.assertConfigured(),
        (err: unknown) => err instanceof AppHttpError && err.statusCode === 503 && err.code === 'SERVICE_UNCONFIGURED'
      );
      await assert.rejects(
        () => bunnyStreamService.createVideoAndInitTusUpload('Test Movie'),
        (err: unknown) => err instanceof AppHttpError && err.statusCode === 503 && err.code === 'SERVICE_UNCONFIGURED'
      );
      // Requesting playback for a Bunny GUID without server config must throw 503 (never silent demo fallback)
      assert.throws(
        () =>
          bunnyStreamService.resolvePlaybackStream({
            streamRef: 'hls_primary',
            bunnyVideoId: 'a1b2c3d4-e5f6-4890-abcd-ef1234567890',
            isLive: false,
          }),
        (err: unknown) => err instanceof AppHttpError && err.statusCode === 503 && err.code === 'SERVICE_UNCONFIGURED'
      );
    }
  );
});

test('createVideoAndInitTusUpload & listLibraryVideos use correct Bunny endpoints/keys and never leak secrets', async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; accessKey: string | null }> = [];

  await withEnv(
    {
      BUNNY_STREAM_LIBRARY_ID: '999001',
      BUNNY_STREAM_API_KEY: 'synthetic-write-secret',
      BUNNY_STREAM_READ_API_KEY: 'synthetic-read-secret',
      BUNNY_STREAM_CDN_HOSTNAME: 'vz-test-host.b-cdn.net',
      BUNNY_STREAM_TOKEN_KEY: 'synthetic-token-secret',
    },
    async () => {
      globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        const headers = new Headers(init?.headers);
        calls.push({
          url,
          method: init?.method || 'GET',
          accessKey: headers.get('AccessKey'),
        });

        if (init?.method === 'POST') {
          return new Response(
            JSON.stringify({ guid: 'a1b2c3d4-e5f6-4890-abcd-ef1234567890', title: 'Vikram Master' }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(
          JSON.stringify({
            totalItems: 1,
            currentPage: 1,
            itemsPerPage: 25,
            items: [
              {
                guid: 'a1b2c3d4-e5f6-4890-abcd-ef1234567890',
                title: 'Vikram Master',
                length: 7200,
                encodeProgress: 100,
                status: 3,
                availableResolutions: '720p,1080p',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch;

      try {
        const session = await bunnyStreamService.createVideoAndInitTusUpload('Vikram Master');
        assert.equal(session.videoId, 'a1b2c3d4-e5f6-4890-abcd-ef1234567890');
        assert.equal(session.tusUploadEndpoint, 'https://video.bunnycdn.com/tusupload');
        assert.equal(session.hlsPath, '/a1b2c3d4-e5f6-4890-abcd-ef1234567890/playlist.m3u8');
        assert.ok(session.hlsUrl.includes('bcdn_token='));
        assert.ok(session.thumbnailUrl.includes('thumbnail.jpg?token='));

        const serialized = JSON.stringify(session);
        assert.ok(!serialized.includes('synthetic-write-secret'));
        assert.ok(!serialized.includes('synthetic-read-secret'));
        assert.ok(!serialized.includes('synthetic-token-secret'));

        const list = await bunnyStreamService.listLibraryVideos(1, 25);
        assert.equal(list.items.length, 1);
        assert.equal(list.items[0].processingStatus, 'ready');
        assert.deepEqual(list.items[0].availableResolutions, ['720p', '1080p']);

        // Write call used write API key; read call used read-only API key
        assert.equal(calls[0].url, 'https://video.bunnycdn.com/library/999001/videos');
        assert.equal(calls[0].method, 'POST');
        assert.equal(calls[0].accessKey, 'synthetic-write-secret');
        assert.equal(calls[1].method, 'GET');
        assert.equal(calls[1].accessKey, 'synthetic-read-secret');
      } finally {
        globalThis.fetch = originalFetch;
      }
    }
  );
});

test('resolvePlaybackStream returns signed Bunny playback when configured and blocks demo fallback in production', async () => {
  await withEnv(
    {
      BUNNY_STREAM_LIBRARY_ID: '999001',
      BUNNY_STREAM_API_KEY: 'synthetic-write-secret',
      BUNNY_STREAM_CDN_HOSTNAME: 'vz-test-host.b-cdn.net',
      BUNNY_STREAM_TOKEN_KEY: 'synthetic-token-secret',
      NODE_ENV: 'production',
    },
    () => {
      // 1. Real Bunny GUID works in production with signed V2 CDN URLs
      const stream = bunnyStreamService.resolvePlaybackStream({
        streamRef: 'hls_primary',
        bunnyVideoId: 'a1b2c3d4-e5f6-4890-abcd-ef1234567890',
        isLive: false,
      });
      assert.equal(stream.provider, 'bunny_stream');
      assert.equal(stream.bunnyVideoId, 'a1b2c3d4-e5f6-4890-abcd-ef1234567890');
      assert.ok(stream.hlsUrl.startsWith('https://vz-test-host.b-cdn.net/bcdn_token='));
      assert.ok(stream.mp4Url.includes('/play_720p.mp4?token='));

      // 2. Non-Bunny demo stream MUST be blocked in production (no demo fallback in production)
      assert.throws(
        () =>
          bunnyStreamService.resolvePlaybackStream({
            streamRef: 'hls_primary',
            isLive: false,
          }),
        (err: unknown) => err instanceof AppHttpError && err.statusCode === 503 && err.code === 'SERVICE_UNCONFIGURED'
      );
    }
  );

  // 3. In development mode, non-Bunny seed titles keep working with demo_open_stream
  await withEnv(
    {
      NODE_ENV: 'development',
      MATINIXX_ALLOW_DEMO_PLAYBACK: 'true',
    },
    () => {
      const devStream = bunnyStreamService.resolvePlaybackStream({
        streamRef: 'hls_primary',
        isLive: false,
      });
      assert.equal(devStream.provider, 'demo_open_stream');
    }
  );
});

test('Studio role resolver requires exact owner UID + email_verified === true for bootstrapped Super Admin', () => {
  assert.equal(
    resolveVerifiedRole({
      uid: 'EmACynd4BEYiJDKAxvKQArHWt4P2',
      email: 'writeme.manoj@gmail.com',
      email_verified: true,
    }),
    'super_admin'
  );
  // Missing or mismatched UID must NEVER receive super_admin even with owner email
  assert.equal(
    resolveVerifiedRole({ email: 'writeme.manoj@gmail.com', email_verified: true }),
    'viewer'
  );
  // Spoofed unverified email must NEVER receive super_admin
  assert.equal(
    resolveVerifiedRole({
      uid: 'EmACynd4BEYiJDKAxvKQArHWt4P2',
      email: 'writeme.manoj@gmail.com',
      email_verified: false,
    }),
    'viewer'
  );
  assert.equal(
    resolveVerifiedRole({ email: 'random.viewer@example.com', email_verified: true }),
    'viewer'
  );
  assert.equal(
    resolveVerifiedRole({ email: 'editor@example.com', email_verified: true, matinixxRole: 'studio_editor' }),
    'studio_editor'
  );
});
