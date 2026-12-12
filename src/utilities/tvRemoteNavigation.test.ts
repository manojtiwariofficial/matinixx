import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findHorizontalRowNeighbor,
  findNextSpatialCandidate,
  isSmartTvUserAgent,
  normalizeTvRemoteKey,
  type SpatialCandidate,
  type SpatialRect,
} from './tvRemoteNavigation';

function rect(left: number, top: number, width: number, height: number): SpatialRect {
  return { left, top, right: left + width, bottom: top + height, width, height };
}

test('normalizeTvRemoteKey maps D-pad, Select, and Back across Samsung Tizen, LG webOS, Android TV & Fire TV', () => {
  // Standard D-pad
  assert.equal(normalizeTvRemoteKey({ key: 'ArrowUp' }), 'up');
  assert.equal(normalizeTvRemoteKey({ key: 'ArrowDown' }), 'down');
  assert.equal(normalizeTvRemoteKey({ key: 'ArrowLeft' }), 'left');
  assert.equal(normalizeTvRemoteKey({ key: 'ArrowRight' }), 'right');
  assert.equal(normalizeTvRemoteKey({ key: 'NavigationUp' }), 'up');
  assert.equal(normalizeTvRemoteKey({ key: 'NavigationDown' }), 'down');
  assert.equal(normalizeTvRemoteKey({ key: 'NavigationLeft' }), 'left');
  assert.equal(normalizeTvRemoteKey({ key: 'NavigationRight' }), 'right');

  // KeyboardEvent.code fallback when Smart TV browser reports key="Unidentified"
  assert.equal(normalizeTvRemoteKey({ key: 'Unidentified', code: 'ArrowUp' }), 'up');
  assert.equal(normalizeTvRemoteKey({ key: 'Unidentified', code: 'ArrowDown' }), 'down');
  assert.equal(normalizeTvRemoteKey({ key: 'Unidentified', code: 'Enter' }), 'select');

  // Legacy & Android TV hardware keyCode D-pad
  assert.equal(normalizeTvRemoteKey({ keyCode: 37 }), 'left');
  assert.equal(normalizeTvRemoteKey({ keyCode: 38 }), 'up');
  assert.equal(normalizeTvRemoteKey({ keyCode: 39 }), 'right');
  assert.equal(normalizeTvRemoteKey({ keyCode: 40 }), 'down');
  assert.equal(normalizeTvRemoteKey({ keyCode: 20 }), 'down'); // Android TV KEYCODE_DPAD_DOWN
  assert.equal(normalizeTvRemoteKey({ keyCode: 21 }), 'left'); // Android TV KEYCODE_DPAD_LEFT
  assert.equal(normalizeTvRemoteKey({ keyCode: 22 }), 'right'); // Android TV KEYCODE_DPAD_RIGHT

  // Select / OK
  assert.equal(normalizeTvRemoteKey({ key: 'Enter' }), 'select');
  assert.equal(normalizeTvRemoteKey({ code: 'NumpadEnter' }), 'select');
  assert.equal(normalizeTvRemoteKey({ key: 'Select' }), 'select');
  assert.equal(normalizeTvRemoteKey({ key: 'OK' }), 'select');
  assert.equal(normalizeTvRemoteKey({ keyCode: 23 }), 'select'); // Android TV / Fire TV DPAD_CENTER
  assert.equal(normalizeTvRemoteKey({ keyCode: 66 }), 'select'); // Android TV KEYCODE_ENTER

  // Vendor Back keys
  assert.equal(normalizeTvRemoteKey({ key: 'Escape' }), 'back');
  assert.equal(normalizeTvRemoteKey({ key: 'XF86Back' }), 'back');
  assert.equal(normalizeTvRemoteKey({ key: 'GoBack' }), 'back');
  assert.equal(normalizeTvRemoteKey({ key: 'Return' }), 'back');
  assert.equal(normalizeTvRemoteKey({ keyCode: 10009 }), 'back'); // Samsung Tizen Return
  assert.equal(normalizeTvRemoteKey({ keyCode: 461 }), 'back'); // LG webOS / HbbTV Back
  assert.equal(normalizeTvRemoteKey({ keyCode: 4 }), 'back'); // Android TV / Fire TV Back
  assert.equal(normalizeTvRemoteKey({ keyCode: 111 }), 'back'); // Android TV KEYCODE_ESCAPE
});

test('normalizeTvRemoteKey maps hardware TV media playback & channel keys', () => {
  assert.equal(normalizeTvRemoteKey({ key: 'MediaPlayPause' }), 'play_pause');
  assert.equal(normalizeTvRemoteKey({ keyCode: 85 }), 'play_pause'); // Android TV
  assert.equal(normalizeTvRemoteKey({ keyCode: 179 }), 'play_pause');
  assert.equal(normalizeTvRemoteKey({ keyCode: 10252 }), 'play_pause'); // Tizen
  assert.equal(normalizeTvRemoteKey({ keyCode: 415 }), 'play');
  assert.equal(normalizeTvRemoteKey({ keyCode: 126 }), 'play');
  assert.equal(normalizeTvRemoteKey({ keyCode: 19 }), 'pause');
  assert.equal(normalizeTvRemoteKey({ keyCode: 127 }), 'pause');
  assert.equal(normalizeTvRemoteKey({ keyCode: 412 }), 'rewind');
  assert.equal(normalizeTvRemoteKey({ keyCode: 89 }), 'rewind');
  assert.equal(normalizeTvRemoteKey({ keyCode: 417 }), 'fast_forward');
  assert.equal(normalizeTvRemoteKey({ keyCode: 90 }), 'fast_forward');
  assert.equal(normalizeTvRemoteKey({ keyCode: 413 }), 'stop');
  assert.equal(normalizeTvRemoteKey({ keyCode: 86 }), 'stop');
  assert.equal(normalizeTvRemoteKey({ keyCode: 427 }), 'channel_up');
  assert.equal(normalizeTvRemoteKey({ keyCode: 166 }), 'channel_up');
  assert.equal(normalizeTvRemoteKey({ keyCode: 428 }), 'channel_down');
  assert.equal(normalizeTvRemoteKey({ keyCode: 167 }), 'channel_down');
  assert.equal(normalizeTvRemoteKey({ keyCode: 449 }), 'mute');
  assert.equal(normalizeTvRemoteKey({ keyCode: 447 }), 'volume_up');
  assert.equal(normalizeTvRemoteKey({ keyCode: 448 }), 'volume_down');
  assert.equal(normalizeTvRemoteKey({ keyCode: 457 }), 'info');
});

test('isSmartTvUserAgent accurately detects major Smart TV models and TV browsers while ignoring phones/desktops', () => {
  assert.equal(
    isSmartTvUserAgent('Mozilla/5.0 (SMART-TV; LINUX; Tizen 7.0) AppleWebKit/537.36'),
    true
  );
  assert.equal(
    isSmartTvUserAgent('Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 Chrome/94'),
    true
  );
  assert.equal(
    isSmartTvUserAgent('Mozilla/5.0 (Linux; Android 11; BRAVIA 4K VH2) AppleWebKit/537.36'),
    true
  );
  assert.equal(
    isSmartTvUserAgent('Mozilla/5.0 (Linux; Android 9; AFTMM Build/PS7292) AppleWebKit/537.36'),
    true
  );
  assert.equal(
    isSmartTvUserAgent('Mozilla/5.0 (Linux; U; en-us; MiTV-MSSP3) AppleWebKit/537.36'),
    true
  );
  assert.equal(
    isSmartTvUserAgent('Mozilla/5.0 (X11; Linux armv7l) AppleWebKit/537.36 VIDAA/6.0'),
    true
  );
  assert.equal(
    isSmartTvUserAgent('Mozilla/5.0 (Linux; Android 11; JioPages/4.2) AppleWebKit/537.36'),
    true
  );
  assert.equal(
    isSmartTvUserAgent('Mozilla/5.0 (Linux; Android 10; OnePlusTV) TV Bro/1.8'),
    true
  );
  assert.equal(
    isSmartTvUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1'),
    false
  );
  assert.equal(
    isSmartTvUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0.0.0 Safari/537.36'),
    false
  );
});

test('findHorizontalRowNeighbor steps deterministically across horizontal carousel cards', () => {
  const row = ['card-1', 'card-2', 'card-3'];
  assert.equal(findHorizontalRowNeighbor(row, 'card-1', 'right'), 'card-2');
  assert.equal(findHorizontalRowNeighbor(row, 'card-2', 'right'), 'card-3');
  assert.equal(findHorizontalRowNeighbor(row, 'card-3', 'right'), null);
  assert.equal(findHorizontalRowNeighbor(row, 'card-3', 'left'), 'card-2');
  assert.equal(findHorizontalRowNeighbor(row, 'card-1', 'left'), null);
});

test('findNextSpatialCandidate navigates cleanly across horizontal carousel rows and vertical stacks', () => {
  const items: SpatialCandidate<string>[] = [
    // Top row (Navbar)
    { id: 'nav-home', rect: rect(40, 16, 80, 32) },
    { id: 'nav-movies', rect: rect(140, 16, 80, 32) },
    { id: 'nav-series', rect: rect(240, 16, 100, 32) },
    // Middle row (Carousel 1)
    { id: 'row1-card1', rect: rect(40, 200, 280, 160) },
    { id: 'row1-card2', rect: rect(340, 200, 280, 160) },
    { id: 'row1-card3', rect: rect(640, 200, 280, 160) },
    // Bottom row (Carousel 2)
    { id: 'row2-card1', rect: rect(40, 420, 280, 160) },
    { id: 'row2-card2', rect: rect(340, 420, 280, 160) },
  ];

  const byId = (id: string) => items.find((i) => i.id === id)!;
  const others = (id: string) => items.filter((i) => i.id !== id);

  // Horizontal movement within same row
  assert.equal(findNextSpatialCandidate(byId('row1-card1').rect, others('row1-card1'), 'right'), 'row1-card2');
  assert.equal(findNextSpatialCandidate(byId('row1-card2').rect, others('row1-card2'), 'right'), 'row1-card3');
  assert.equal(findNextSpatialCandidate(byId('row1-card2').rect, others('row1-card2'), 'left'), 'row1-card1');

  // Vertical movement between aligned columns
  assert.equal(findNextSpatialCandidate(byId('row1-card1').rect, others('row1-card1'), 'down'), 'row2-card1');
  assert.equal(findNextSpatialCandidate(byId('row1-card2').rect, others('row1-card2'), 'down'), 'row2-card2');
  assert.equal(findNextSpatialCandidate(byId('row2-card1').rect, others('row2-card1'), 'up'), 'row1-card1');
  assert.equal(findNextSpatialCandidate(byId('row1-card1').rect, others('row1-card1'), 'up'), 'nav-movies');

  // Boundary returns null when nothing exists in that direction
  assert.equal(findNextSpatialCandidate(byId('nav-home').rect, others('nav-home'), 'up'), null);
  assert.equal(findNextSpatialCandidate(byId('row1-card1').rect, others('row1-card1'), 'left'), null);
});

test('findNextSpatialCandidate traverses player control bars, vertical dropdown menus, and wrapped footer links', () => {
  // 1) Video player bottom control bar (Play -> Rewind -> Forward -> Subtitles -> Quality -> Fullscreen)
  const playerControls: SpatialCandidate<string>[] = [
    { id: 'play', rect: rect(780, 820, 44, 44) },
    { id: 'rewind', rect: rect(834, 820, 36, 36) },
    { id: 'forward', rect: rect(880, 820, 36, 36) },
    { id: 'subtitles', rect: rect(1020, 820, 36, 36) },
    { id: 'quality', rect: rect(1066, 820, 36, 36) },
    { id: 'fullscreen', rect: rect(1112, 820, 36, 36) },
  ];
  const pById = (id: string) => playerControls.find((c) => c.id === id)!;
  const pOthers = (id: string) => playerControls.filter((c) => c.id !== id);
  assert.equal(findNextSpatialCandidate(pById('play').rect, pOthers('play'), 'right'), 'rewind');
  assert.equal(findNextSpatialCandidate(pById('forward').rect, pOthers('forward'), 'right'), 'subtitles');
  assert.equal(findNextSpatialCandidate(pById('subtitles').rect, pOthers('subtitles'), 'right'), 'quality');
  assert.equal(findNextSpatialCandidate(pById('fullscreen').rect, pOthers('fullscreen'), 'left'), 'quality');

  // 2) Wrapped footer link rows (including Our Key Members)
  const footerLinks: SpatialCandidate<string>[] = [
    { id: 'movies', rect: rect(620, 740, 70, 28) },
    { id: 'series', rect: rect(710, 740, 90, 28) },
    { id: 'terms', rect: rect(620, 780, 60, 28) },
    { id: 'key-members', rect: rect(700, 780, 140, 28) },
  ];
  const fById = (id: string) => footerLinks.find((c) => c.id === id)!;
  const fOthers = (id: string) => footerLinks.filter((c) => c.id !== id);
  assert.equal(findNextSpatialCandidate(fById('movies').rect, fOthers('movies'), 'down'), 'terms');
  assert.equal(findNextSpatialCandidate(fById('terms').rect, fOthers('terms'), 'right'), 'key-members');
  assert.equal(findNextSpatialCandidate(fById('key-members').rect, fOthers('key-members'), 'up'), 'series');
});
