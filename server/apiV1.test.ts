import test from 'node:test';
import assert from 'node:assert/strict';
import { bunnyStreamService } from './services/bunnyStreamService';
import { catalogRepository } from './services/catalogRepository';
import {
  assertValidId,
  paginateArray,
  parsePagination,
  validateWatchProgressPayload,
  validateWatchlistPayload,
} from './validators/apiValidators';
import { AppHttpError } from './types/express';

test('pagination parser enforces safe bounds and caps limit at 50', () => {
  assert.deepEqual(parsePagination({ page: '2', limit: '999' }), { page: 2, limit: 50 });
  assert.deepEqual(parsePagination({ page: '-4', limit: '0' }), { page: 1, limit: 20 });

  const { slice, pagination } = paginateArray([1, 2, 3, 4, 5], 2, 2);
  assert.deepEqual(slice, [3, 4]);
  assert.equal(pagination.total, 5);
  assert.equal(pagination.totalPages, 3);
  assert.equal(pagination.hasNextPage, true);
  assert.equal(pagination.hasPrevPage, true);
});

test('validators reject invalid IDs and malformed watchlist/progress payloads', () => {
  assert.equal(assertValidId('mov_vikram_rana', 'movieId'), 'mov_vikram_rana');
  assert.throws(() => assertValidId('../etc/passwd', 'movieId'), AppHttpError);
  assert.throws(
    () => validateWatchlistPayload({ profileId: 'p1', contentId: 'c1', contentType: 'invalid', title: 'X' }),
    AppHttpError
  );
  assert.throws(
    () => validateWatchProgressPayload({ profileId: 'p1', contentId: 'c1', videoId: 'v1', positionSeconds: -5, durationSeconds: 100 }),
    AppHttpError
  );
});

test('catalog repository returns only published + ready titles and supports kids filtering', () => {
  const allMovies = catalogRepository.getPublishedMovies();
  assert.ok(allMovies.length > 0);
  assert.ok(allMovies.every((m) => m.status === 'published' && m.videoReference.processingStatus === 'ready'));

  const kidsMovies = catalogRepository.getPublishedMovies({ kidsOnly: true });
  assert.ok(kidsMovies.every((m) => m.certification === 'U' || m.certification === 'U/A 7+'));

  const searchRes = catalogRepository.searchPublished('Malayalam');
  assert.ok(searchRes.some((item) => item.title === 'Coastal Symphony'));
});

test('Bunny Stream service maps encoding status codes accurately and signs playback tokens', () => {
  assert.equal(bunnyStreamService.mapBunnyStatusCode(0), 'uploading');
  assert.equal(bunnyStreamService.mapBunnyStatusCode(2), 'processing');
  assert.equal(bunnyStreamService.mapBunnyStatusCode(3), 'ready');
  assert.equal(bunnyStreamService.mapBunnyStatusCode(5), 'failed');

  const token = bunnyStreamService.signSessionToken({ sid: 'ps_test', cid: 'mov_1', exp: 999999 });
  assert.equal(token.split('.').length, 2);
});

test('Express HTTP API enforces 401 on Studio & Subscription routes, 503 on unconfigured webhook, and 200 on public catalog', async () => {
  process.env.MATINIXX_DISABLE_AUTOSTART = 'true';
  const http = await import('node:http');
  const { createApiApp } = await import('../server');
  const app = createApiApp();
  const server = http.createServer(app);

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Public catalog endpoint returns published titles
    const moviesRes = await fetch(`${baseUrl}/api/v1/movies`);
    assert.equal(moviesRes.status, 200);
    const moviesJson = (await moviesRes.json()) as { success: boolean; data: unknown[] };
    assert.equal(moviesJson.success, true);
    assert.ok(Array.isArray(moviesJson.data) && moviesJson.data.length > 0);

    // 2. Unauthenticated Studio Bunny upload-init must fail with 401
    const uploadRes = await fetch(`${baseUrl}/api/v1/studio/bunny/upload-init`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Unauthorized Movie' }),
    });
    assert.equal(uploadRes.status, 401);

    // 3. Unauthenticated Studio status with forged short token must fail with 401
    const forgedStudioRes = await fetch(`${baseUrl}/api/v1/studio/status`, {
      headers: { Authorization: 'Bearer fake-short-token' },
    });
    assert.equal(forgedStudioRes.status, 401);

    // 4. Unauthenticated subscription verify must fail with 401
    const subVerifyRes = await fetch(`${baseUrl}/api/v1/subscriptions/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tier: 'premium', providerTransactionId: 'txn_123456' }),
    });
    assert.equal(subVerifyRes.status, 401);

    // 5. Bunny Stream webhook rejects unsigned calls (503 when secret unset, 401 when secret set)
    const webhookRes = await fetch(`${baseUrl}/api/v1/webhooks/bunny-stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ VideoGuid: 'abc12345', Status: 3 }),
    });
    assert.ok(webhookRes.status === 503 || webhookRes.status === 401);

    // 6. Playback session authorization returns signed session token in development
    const playRes = await fetch(`${baseUrl}/api/v1/playback/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contentId: 'mov_vikram_rana', contentType: 'movie' }),
    });
    assert.equal(playRes.status, 201);
    const playJson = (await playRes.json()) as { success: boolean; data: { playbackToken: string; hlsUrl: string } };
    assert.equal(playJson.success, true);
    assert.ok(playJson.data.playbackToken.includes('.'));
    assert.ok(playJson.data.hlsUrl.startsWith('https://'));

    // 7. Kids profile requesting A-rated title is rejected with 403 PARENTAL_RESTRICTED
    const kidsBlockedRes = await fetch(`${baseUrl}/api/v1/playback/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contentId: 'mov_mumbai_noir', contentType: 'movie', isKidsProfile: true }),
    });
    assert.equal(kidsBlockedRes.status, 403);

    // 8. Public Watch & Earn overview returns 200 with disclaimer and published snapshots
    const weRes = await fetch(`${baseUrl}/api/v1/watch-and-earn/overview`);
    assert.equal(weRes.status, 200);
    const weJson = (await weRes.json()) as { success: boolean; data: { disclaimer: string; minimumWithdrawalPaise: number } };
    assert.equal(weJson.success, true);
    assert.equal(weJson.data.minimumWithdrawalPaise, 10_000);

    // 9. Protected Wallet, Verified Playback Tracking, and Super Admin ERP reject unauthenticated calls with 401
    const walletRes = await fetch(`${baseUrl}/api/v1/wallet`);
    assert.equal(walletRes.status, 401);

    const trackStartRes = await fetch(`${baseUrl}/api/v1/playback/tracking/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contentId: 'mov_vikram_rana', profileId: 'p1', contentType: 'movie' }),
    });
    assert.equal(trackStartRes.status, 401);

    const adminRes = await fetch(`${baseUrl}/api/v1/admin/dashboard`);
    assert.equal(adminRes.status, 401);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Express HTTP Bunny webhook verifies exact raw body HMAC-SHA256 and playback session signs Bunny CDN V2 URLs', async () => {
  process.env.MATINIXX_DISABLE_AUTOSTART = 'true';
  const crypto = await import('node:crypto');
  const http = await import('node:http');
  const { createApiApp } = await import('../server');
  const app = createApiApp();
  const server = http.createServer(app);

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;

  const envKeys = [
    'BUNNY_STREAM_LIBRARY_ID',
    'BUNNY_STREAM_API_KEY',
    'BUNNY_STREAM_READ_API_KEY',
    'BUNNY_STREAM_CDN_HOSTNAME',
    'BUNNY_STREAM_TOKEN_KEY',
    'BUNNY_STREAM_WEBHOOK_SECRET',
    'NODE_ENV',
  ] as const;
  const backup: Record<string, string | undefined> = {};
  for (const k of envKeys) backup[k] = process.env[k];

  try {
    // A. Missing credentials -> 503 on both webhook and Bunny playback request
    for (const k of envKeys) delete process.env[k];

    const unconfWebhook = await fetch(`${baseUrl}/api/v1/webhooks/bunny-stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ VideoGuid: 'a1b2c3d4-e5f6-4890-abcd-ef1234567890', Status: 3 }),
    });
    assert.equal(unconfWebhook.status, 503);

    const unconfPlay = await fetch(`${baseUrl}/api/v1/playback/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contentId: 'mov_vikram_rana',
        contentType: 'movie',
        bunnyVideoId: 'a1b2c3d4-e5f6-4890-abcd-ef1234567890',
      }),
    });
    assert.equal(unconfPlay.status, 503);

    // B. Configure synthetic Bunny Stream secrets in server env
    process.env.BUNNY_STREAM_LIBRARY_ID = '999001';
    process.env.BUNNY_STREAM_API_KEY = 'synthetic-api-key';
    process.env.BUNNY_STREAM_READ_API_KEY = 'synthetic-read-key';
    process.env.BUNNY_STREAM_CDN_HOSTNAME = 'vz-test-host.b-cdn.net';
    process.env.BUNNY_STREAM_TOKEN_KEY = 'synthetic-token-key';
    process.env.BUNNY_STREAM_WEBHOOK_SECRET = 'synthetic-webhook-secret';

    // Exact pretty-printed raw body to verify express.json verify hook preserves exact bytes
    const rawWebhookBody = '{\n  "VideoLibraryId": 999001,\n  "VideoGuid": "a1b2c3d4-e5f6-4890-abcd-ef1234567890",\n  "Status": 3\n}';
    const validSignature = crypto
      .createHmac('sha256', 'synthetic-webhook-secret')
      .update(rawWebhookBody, 'utf8')
      .digest('hex');

    const okWebhook = await fetch(`${baseUrl}/api/v1/webhooks/bunny-stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-BunnyStream-Signature': validSignature,
      },
      body: rawWebhookBody,
    });
    assert.equal(okWebhook.status, 200);
    const okWebhookJson = (await okWebhook.json()) as {
      success: boolean;
      data: { videoId: string; processingStatus: string };
    };
    assert.equal(okWebhookJson.success, true);
    assert.equal(okWebhookJson.data.videoId, 'a1b2c3d4-e5f6-4890-abcd-ef1234567890');
    assert.equal(okWebhookJson.data.processingStatus, 'ready');

    // Tampered body (re-serialized without pretty whitespace) with old signature -> 401
    const tamperedWebhook = await fetch(`${baseUrl}/api/v1/webhooks/bunny-stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-BunnyStream-Signature': validSignature,
      },
      body: JSON.stringify(JSON.parse(rawWebhookBody)),
    });
    assert.equal(tamperedWebhook.status, 401);

    // Wrong VideoLibraryId with valid signature -> 403 FORBIDDEN
    const wrongLibBody = JSON.stringify({
      VideoLibraryId: 111222,
      VideoGuid: 'a1b2c3d4-e5f6-4890-abcd-ef1234567890',
      Status: 3,
    });
    const wrongLibSig = crypto
      .createHmac('sha256', 'synthetic-webhook-secret')
      .update(wrongLibBody, 'utf8')
      .digest('hex');
    const wrongLibRes = await fetch(`${baseUrl}/api/v1/webhooks/bunny-stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-BunnyStream-Signature': wrongLibSig,
      },
      body: wrongLibBody,
    });
    assert.equal(wrongLibRes.status, 403);

    // C. Bunny Playback Authorization returns signed Bunny CDN V2 URL without leaking secrets
    const bunnyPlayRes = await fetch(`${baseUrl}/api/v1/playback/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contentId: 'mov_vikram_rana',
        contentType: 'movie',
        bunnyVideoId: 'a1b2c3d4-e5f6-4890-abcd-ef1234567890',
      }),
    });
    assert.equal(bunnyPlayRes.status, 201);
    const bunnyPlayText = await bunnyPlayRes.text();
    assert.ok(!bunnyPlayText.includes('synthetic-api-key'));
    assert.ok(!bunnyPlayText.includes('synthetic-token-key'));
    assert.ok(!bunnyPlayText.includes('synthetic-webhook-secret'));

    const bunnyPlayJson = JSON.parse(bunnyPlayText) as {
      success: boolean;
      data: { provider: string; bunnyVideoId: string; hlsUrl: string; thumbnailUrl?: string };
    };
    assert.equal(bunnyPlayJson.data.provider, 'bunny_stream');
    assert.equal(bunnyPlayJson.data.bunnyVideoId, 'a1b2c3d4-e5f6-4890-abcd-ef1234567890');
    assert.ok(bunnyPlayJson.data.hlsUrl.startsWith('https://vz-test-host.b-cdn.net/bcdn_token='));
    assert.ok(bunnyPlayJson.data.thumbnailUrl?.includes('thumbnail.jpg?token='));

    // D. Production mode disables demo playback fallbacks for non-Bunny titles
    process.env.NODE_ENV = 'production';
    const prodDemoRes = await fetch(`${baseUrl}/api/v1/playback/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contentId: 'mov_vikram_rana', contentType: 'movie' }),
    });
    assert.equal(prodDemoRes.status, 503);
  } finally {
    for (const k of envKeys) {
      if (backup[k] === undefined) delete process.env[k];
      else process.env[k] = backup[k];
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
