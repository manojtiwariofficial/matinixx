import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeNetlifyApiPath } from '../../netlify/functions/api';
import {
  PlaybackAuthorizationError,
  extractPublicBunnyVideoId,
  isDirectPlayableHttpsUrl,
  resolveClientFallbackPlayback,
} from './playbackFallback';

test('Netlify function path normalizer always produces canonical /api/* paths', () => {
  assert.equal(normalizeNetlifyApiPath('/api/v1/playback/session'), '/api/v1/playback/session');
  assert.equal(normalizeNetlifyApiPath('/.netlify/functions/api/v1/playback/session'), '/api/v1/playback/session');
  assert.equal(normalizeNetlifyApiPath('/.netlify/functions/api/api/v1/playback/session'), '/api/v1/playback/session');
  assert.equal(normalizeNetlifyApiPath('/.netlify/functions/api/health'), '/api/health');
  assert.equal(normalizeNetlifyApiPath('/.netlify/functions/api'), '/api/health');
});

test('extractPublicBunnyVideoId supports GUID, bunny: prefix, Pull Zone URL, and mediadelivery URL', () => {
  const guid = 'a1b2c3d4-e5f6-4890-abcd-ef1234567890';
  assert.equal(extractPublicBunnyVideoId(guid, 'hls_primary'), guid);
  assert.equal(extractPublicBunnyVideoId(undefined, `bunny:${guid}`), guid);
  assert.equal(extractPublicBunnyVideoId(undefined, guid), guid);
  assert.equal(
    extractPublicBunnyVideoId(undefined, `https://vz-180f460a-49d.b-cdn.net/${guid}/playlist.m3u8`),
    guid
  );
  assert.equal(
    extractPublicBunnyVideoId(undefined, `https://iframe.mediadelivery.net/play/838065/${guid}`),
    guid
  );
  assert.equal(extractPublicBunnyVideoId(undefined, 'hls_primary'), null);
});

test('resolveClientFallbackPlayback enforces Kids Mode parental controls strictly', () => {
  assert.throws(
    () =>
      resolveClientFallbackPlayback({
        contentId: 'mov_mature',
        streamRef: 'hls_primary',
        certification: 'A',
        profileMaxCertification: 'U/A 7+',
        isKidsProfile: true,
      }),
    (err: unknown) => err instanceof PlaybackAuthorizationError && err.code === 'PARENTAL_RESTRICTED'
  );
});

test('resolveClientFallbackPlayback resolves Bunny CDN HLS, direct HTTPS streams, and open demo streams cleanly', () => {
  const guid = 'a1b2c3d4-e5f6-4890-abcd-ef1234567890';
  const bunnyRes = resolveClientFallbackPlayback(
    {
      contentId: 'mov_real',
      streamRef: 'hls_primary',
      bunnyVideoId: guid,
      certification: 'U/A 13+',
      profileMaxCertification: 'A',
      isKidsProfile: false,
    },
    'vz-180f460a-49d.b-cdn.net'
  );
  assert.equal(bunnyRes.provider, 'bunny_stream');
  assert.equal(bunnyRes.hlsUrl, `https://vz-180f460a-49d.b-cdn.net/${guid}/playlist.m3u8`);
  assert.equal(bunnyRes.thumbnailUrl, `https://vz-180f460a-49d.b-cdn.net/${guid}/thumbnail.jpg`);

  assert.equal(isDirectPlayableHttpsUrl('https://cdn.example.com/live/channel.m3u8'), true);
  assert.equal(isDirectPlayableHttpsUrl('http://insecure.example.com/live.m3u8'), false);

  const demoRes = resolveClientFallbackPlayback({
    contentId: 'mov_demo',
    streamRef: 'hls_primary',
    certification: 'U/A 13+',
    profileMaxCertification: 'A',
    isKidsProfile: false,
  });
  assert.equal(demoRes.provider, 'demo_open_stream');
  assert.ok(demoRes.hlsUrl.startsWith('https://'));
});
