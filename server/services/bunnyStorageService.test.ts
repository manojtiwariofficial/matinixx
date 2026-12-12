import assert from 'node:assert/strict';
import test from 'node:test';
import {
  bunnyStorageService,
  normalizeStorageObjectPath,
  resolveBunnyStorageHost,
  signBunnyStorageCdnUrl,
} from './bunnyStorageService';

test('Bunny Storage resolves Singapore and regional endpoints accurately', () => {
  assert.equal(resolveBunnyStorageHost('sg'), 'sg.storage.bunnycdn.com');
  assert.equal(resolveBunnyStorageHost('singapore'), 'sg.storage.bunnycdn.com');
  assert.equal(resolveBunnyStorageHost('de'), 'storage.bunnycdn.com');
  assert.equal(resolveBunnyStorageHost(''), 'storage.bunnycdn.com');
  assert.equal(resolveBunnyStorageHost('ny'), 'ny.storage.bunnycdn.com');
  assert.equal(resolveBunnyStorageHost('syd'), 'syd.storage.bunnycdn.com');
});

test('Bunny Storage sanitizes file names and blocks invalid folders and MIME types', () => {
  const safe = normalizeStorageObjectPath('posters', '../../Hero Poster #1!.PNG', 'image/png');
  assert.equal(safe.folder, 'posters');
  assert.equal(safe.objectPath, '/posters/hero-poster-1.png');
  assert.equal(safe.objectPath.includes('..'), false);

  assert.throws(
    () => normalizeStorageObjectPath('secrets', 'test.png', 'image/png'),
    /Invalid Bunny Storage folder/i
  );

  assert.throws(
    () => normalizeStorageObjectPath('posters', 'shell.php', 'application/x-httpd-php'),
    /Unsupported contentType/i
  );
});

test('Bunny Storage signs Pull Zone CDN URLs using URL Token Auth V2 without leaking token key', () => {
  const prevBase = process.env.BUNNY_STORAGE_CDN_BASE_URL;
  const prevKey = process.env.BUNNY_STORAGE_TOKEN_KEY;
  try {
    process.env.BUNNY_STORAGE_CDN_BASE_URL = 'https://matinixx-storage.b-cdn.net';
    process.env.BUNNY_STORAGE_TOKEN_KEY = 'unit-test-token-secret-key';

    const signed = signBunnyStorageCdnUrl('/posters/sample.webp', 3600, 1_700_000_000_000);
    assert.ok(signed);
    assert.ok(signed.startsWith('https://matinixx-storage.b-cdn.net/posters/sample.webp?token='));
    assert.ok(signed.includes('&expires=1700003600'));
    assert.equal(signed.includes('unit-test-token-secret-key'), false);
  } finally {
    if (prevBase === undefined) delete process.env.BUNNY_STORAGE_CDN_BASE_URL;
    else process.env.BUNNY_STORAGE_CDN_BASE_URL = prevBase;
    if (prevKey === undefined) delete process.env.BUNNY_STORAGE_TOKEN_KEY;
    else process.env.BUNNY_STORAGE_TOKEN_KEY = prevKey;
  }
});

test('Bunny Storage fails closed if zone is unconfigured or accidentally set to a hostname', () => {
  const prevZone = process.env.BUNNY_STORAGE_ZONE;
  const prevKey = process.env.BUNNY_STORAGE_API_KEY;
  const prevCdn = process.env.BUNNY_STORAGE_CDN_BASE_URL;
  try {
    delete process.env.BUNNY_STORAGE_ZONE;
    delete process.env.BUNNY_STORAGE_API_KEY;
    delete process.env.BUNNY_STORAGE_CDN_BASE_URL;
    assert.throws(() => bunnyStorageService.assertConfigured(), /not configured/i);

    process.env.BUNNY_STORAGE_ZONE = 'storage.bunnycdn.com';
    process.env.BUNNY_STORAGE_API_KEY = 'dummy-key';
    process.env.BUNNY_STORAGE_CDN_BASE_URL = 'https://matinixx-storage.b-cdn.net';
    assert.throws(() => bunnyStorageService.assertConfigured(), /Storage Zone name/i);
  } finally {
    if (prevZone === undefined) delete process.env.BUNNY_STORAGE_ZONE;
    else process.env.BUNNY_STORAGE_ZONE = prevZone;
    if (prevKey === undefined) delete process.env.BUNNY_STORAGE_API_KEY;
    else process.env.BUNNY_STORAGE_API_KEY = prevKey;
    if (prevCdn === undefined) delete process.env.BUNNY_STORAGE_CDN_BASE_URL;
    else process.env.BUNNY_STORAGE_CDN_BASE_URL = prevCdn;
  }
});
