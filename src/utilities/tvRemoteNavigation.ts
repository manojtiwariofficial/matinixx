export type SpatialDirection = 'up' | 'down' | 'left' | 'right';

export type TvRemoteAction =
  | SpatialDirection
  | 'select'
  | 'back'
  | 'play_pause'
  | 'play'
  | 'pause'
  | 'rewind'
  | 'fast_forward'
  | 'stop'
  | 'channel_up'
  | 'channel_down'
  | 'mute'
  | 'volume_up'
  | 'volume_down'
  | 'info'
  | 'home';

export interface TvKeyEventLike {
  key?: string;
  code?: string;
  keyCode?: number;
  which?: number;
}

export interface SpatialRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface SpatialCandidate<T = string> {
  id: T;
  rect: SpatialRect;
}

/**
 * Normalizes modern DOM keys and legacy Smart TV remote keyCodes
 * across Samsung Tizen, LG webOS, Android TV, Google TV, Amazon Fire TV,
 * Sony Bravia, Mi/OnePlus/TCL/Hisense/Jio STB/Airtel Xstream, HbbTV/CE-HTML,
 * consoles, and keyboards.
 */
export function normalizeTvRemoteKey(event: TvKeyEventLike): TvRemoteAction | null {
  const key = event.key || '';
  const code = event.code || '';
  const keyCode =
    typeof event.keyCode === 'number' && event.keyCode > 0
      ? event.keyCode
      : typeof event.which === 'number'
        ? event.which
        : 0;

  // 1. Named standard & Smart TV DOM key values
  switch (key) {
    case 'ArrowUp':
    case 'Up':
    case 'DPAD_UP':
    case 'NavigationUp':
      return 'up';
    case 'ArrowDown':
    case 'Down':
    case 'DPAD_DOWN':
    case 'NavigationDown':
      return 'down';
    case 'ArrowLeft':
    case 'Left':
    case 'DPAD_LEFT':
    case 'NavigationLeft':
    case 'NavigatePrevious':
      return 'left';
    case 'ArrowRight':
    case 'Right':
    case 'DPAD_RIGHT':
    case 'NavigationRight':
    case 'NavigateNext':
      return 'right';
    case 'Enter':
    case 'Select':
    case 'Accept':
    case 'OK':
    case 'Center':
    case 'DPAD_CENTER':
    case 'NavigationAccept':
      return 'select';
    case 'Escape':
    case 'GoBack':
    case 'BrowserBack':
    case 'XF86Back':
    case 'Back':
    case 'Return':
    case 'Exit':
    case 'NavigationCancel':
    case 'Backspace':
      return 'back';
    case 'MediaPlayPause':
    case 'PlayPause':
      return 'play_pause';
    case 'MediaPlay':
    case 'Play':
      return 'play';
    case 'MediaPause':
    case 'Pause':
      return 'pause';
    case 'MediaRewind':
    case 'MediaTrackPrevious':
    case 'Rewind':
      return key === 'MediaTrackPrevious' ? 'channel_down' : 'rewind';
    case 'MediaFastForward':
    case 'MediaTrackNext':
    case 'FastForward':
      return key === 'MediaTrackNext' ? 'channel_up' : 'fast_forward';
    case 'MediaStop':
    case 'Stop':
      return 'stop';
    case 'ChannelUp':
    case 'TVChannelUp':
    case 'PageUp':
      return 'channel_up';
    case 'ChannelDown':
    case 'TVChannelDown':
    case 'PageDown':
      return 'channel_down';
    case 'AudioVolumeMute':
    case 'VolumeMute':
      return 'mute';
    case 'AudioVolumeUp':
    case 'VolumeUp':
      return 'volume_up';
    case 'AudioVolumeDown':
    case 'VolumeDown':
      return 'volume_down';
    case 'Info':
    case 'Guide':
      return 'info';
    case 'BrowserHome':
    case 'GoHome':
      return 'home';
  }

  // 2. KeyboardEvent.code fallback (important when TV browsers emit key="Unidentified")
  switch (code) {
    case 'ArrowUp':
      return 'up';
    case 'ArrowDown':
      return 'down';
    case 'ArrowLeft':
      return 'left';
    case 'ArrowRight':
      return 'right';
    case 'Enter':
    case 'NumpadEnter':
      return 'select';
    case 'Escape':
    case 'BrowserBack':
      return 'back';
    case 'PageUp':
    case 'MediaTrackNext':
      return 'channel_up';
    case 'PageDown':
    case 'MediaTrackPrevious':
      return 'channel_down';
    case 'MediaPlayPause':
      return 'play_pause';
    case 'MediaStop':
      return 'stop';
  }

  // 3. Vendor-specific Smart TV numeric keyCodes (Samsung Tizen, LG webOS, Android TV, Fire TV, CE-HTML/HbbTV)
  switch (keyCode) {
    case 38:
      return 'up';
    case 40:
    case 20: // Android TV / Fire TV KEYCODE_DPAD_DOWN
      return 'down';
    case 37:
    case 21: // Android TV / Fire TV KEYCODE_DPAD_LEFT
      return 'left';
    case 39:
    case 22: // Android TV / Fire TV KEYCODE_DPAD_RIGHT
      return 'right';
    case 13:
    case 23: // Android TV / Fire TV KEYCODE_DPAD_CENTER
    case 66: // Android TV / Fire TV KEYCODE_ENTER
      return 'select';
    case 4: // Android TV / Fire TV KEYCODE_BACK
    case 8: // Backspace / Return
    case 27: // Escape
    case 111: // Android TV KEYCODE_ESCAPE
    case 461: // LG webOS / HbbTV VK_BACK
    case 10009: // Samsung Tizen Return
      return 'back';
    case 85: // Android TV KEYCODE_MEDIA_PLAY_PAUSE
    case 179: // Standard MediaPlayPause
    case 10252: // Samsung Tizen MediaPlayPause
      return 'play_pause';
    case 126: // Android TV KEYCODE_MEDIA_PLAY
    case 415: // CE-HTML / Tizen / webOS Play
      return 'play';
    case 19: // CE-HTML / Tizen / webOS Pause
    case 127: // Android TV KEYCODE_MEDIA_PAUSE
      return 'pause';
    case 89: // Android TV KEYCODE_MEDIA_REWIND
    case 412: // CE-HTML / Tizen / webOS Rewind
      return 'rewind';
    case 90: // Android TV KEYCODE_MEDIA_FAST_FORWARD
    case 417: // CE-HTML / Tizen / webOS FastForward
      return 'fast_forward';
    case 86: // Android TV KEYCODE_MEDIA_STOP
    case 413: // CE-HTML / Tizen / webOS Stop
      return 'stop';
    case 33: // PageUp
    case 166: // Android TV KEYCODE_CHANNEL_UP
    case 427: // ChannelUp / Next
    case 176: // MediaTrackNext
    case 10233: // Samsung Tizen MediaTrackNext
      return 'channel_up';
    case 34: // PageDown
    case 167: // Android TV KEYCODE_CHANNEL_DOWN
    case 428: // ChannelDown / Prev
    case 177: // MediaTrackPrevious
    case 10232: // Samsung Tizen MediaTrackPrevious
      return 'channel_down';
    case 173:
    case 449: // Tizen / webOS VolumeMute
      return 'mute';
    case 175:
    case 447: // Tizen / webOS VolumeUp
      return 'volume_up';
    case 174:
    case 448: // Tizen / webOS VolumeDown
      return 'volume_down';
    case 457: // Info key on Tizen / webOS / HbbTV
      return 'info';
    default:
      return null;
  }
}

const SMART_TV_UA_PATTERN =
  /\b(tizen|web0s|webos|netcast|smart-?tv|android\s*tv|googletv|bravia|mibox|mitv|oneplustv|realmetv|shield|aft[a-z]{1,4}\b|fire\s*tv|silk|vidaa|hbbtv|ce-html|viera|crkey|chromecast|appletv|roku|xbox|playstation|large\s*screen|philipstv|hisense|jiopages|jio\s*stb|xstream|tv\s*bro|tvbro|leanback|opera\s*tv|vizio|skyworth|set-?top|dtv|nettv|kodi)\b/i;

/**
 * Detects Smart TV, set-top box, streaming stick, TV browser, and living-room console user agents.
 */
export function isSmartTvUserAgent(userAgent: string): boolean {
  if (!userAgent) return false;
  return SMART_TV_UA_PATTERN.test(userAgent);
}

/**
 * Deterministic horizontal row stepping helper for Netflix/OTT-style carousels.
 * Always moves cleanly to the adjacent sibling card even when scrolled off-screen.
 */
export function findHorizontalRowNeighbor<T>(
  rowItems: ReadonlyArray<T>,
  current: T,
  direction: 'left' | 'right'
): T | null {
  const index = rowItems.indexOf(current);
  if (index === -1) return null;
  const nextIndex = direction === 'right' ? index + 1 : index - 1;
  if (nextIndex < 0 || nextIndex >= rowItems.length) return null;
  return rowItems[nextIndex];
}

/**
 * Computes whether two 1D intervals [aStart, aEnd] and [bStart, bEnd] overlap.
 */
function intervalsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return Math.min(aEnd, bEnd) - Math.max(aStart, bStart) > 0;
}

/**
 * Geometric 4-way D-pad spatial navigation resolver optimized for 10-foot OTT grids,
 * horizontal carousels, top navbars, and hero CTA clusters.
 */
export function findNextSpatialCandidate<T>(
  currentRect: SpatialRect,
  candidates: ReadonlyArray<SpatialCandidate<T>>,
  direction: SpatialDirection
): T | null {
  const cx = currentRect.left + currentRect.width / 2;
  const cy = currentRect.top + currentRect.height / 2;

  let bestId: T | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const candidate of candidates) {
    const rect = candidate.rect;
    if (rect.width <= 0 || rect.height <= 0) continue;

    const tx = rect.left + rect.width / 2;
    const ty = rect.top + rect.height / 2;
    const dx = tx - cx;
    const dy = ty - cy;

    let primary = 0;
    let secondary = 0;
    let alignedBand = false;

    if (direction === 'right') {
      if (dx <= 4) continue;
      alignedBand = intervalsOverlap(currentRect.top, currentRect.bottom, rect.top, rect.bottom);
      if (!alignedBand && rect.left < currentRect.right - 8) continue;
      primary = rect.left >= currentRect.right - 2 ? rect.left - currentRect.right + 1 : dx;
      secondary = Math.abs(dy);
      if (!alignedBand && secondary > primary * 1.75) continue;
    } else if (direction === 'left') {
      if (dx >= -4) continue;
      alignedBand = intervalsOverlap(currentRect.top, currentRect.bottom, rect.top, rect.bottom);
      if (!alignedBand && rect.right > currentRect.left + 8) continue;
      primary = currentRect.left >= rect.right - 2 ? currentRect.left - rect.right + 1 : Math.abs(dx);
      secondary = Math.abs(dy);
      if (!alignedBand && secondary > primary * 1.75) continue;
    } else if (direction === 'down') {
      if (dy <= 4) continue;
      alignedBand = intervalsOverlap(currentRect.left, currentRect.right, rect.left, rect.right);
      if (!alignedBand && rect.top < currentRect.bottom - 8) continue;
      primary = rect.top >= currentRect.bottom - 2 ? rect.top - currentRect.bottom + 1 : dy;
      secondary = Math.abs(dx);
    } else {
      if (dy >= -4) continue;
      alignedBand = intervalsOverlap(currentRect.left, currentRect.right, rect.left, rect.right);
      if (!alignedBand && rect.bottom > currentRect.top + 8) continue;
      primary = currentRect.top >= rect.bottom - 2 ? currentRect.top - rect.bottom + 1 : Math.abs(dy);
      secondary = Math.abs(dx);
    }

    // Strongly prefer items in the same horizontal row (for left/right) or vertical column (for up/down)
    const secondaryWeight = alignedBand ? 1.35 : 3.2;
    const alignmentBonus = alignedBand ? 0.72 : 1.0;
    const score = (primary + secondary * secondaryWeight) * alignmentBonus;

    if (score < bestScore) {
      bestScore = score;
      bestId = candidate.id;
    }
  }

  return bestId;
}

interface TizenTvInputDevice {
  registerKeyBatch?: (keys: string[]) => void;
  registerKey?: (key: string) => void;
}

declare global {
  interface Window {
    tizen?: {
      tvinputdevice?: TizenTvInputDevice;
    };
  }
}

const TIZEN_REMOTE_KEYS = [
  'MediaPlayPause',
  'MediaPlay',
  'MediaPause',
  'MediaStop',
  'MediaFastForward',
  'MediaRewind',
  'MediaTrackNext',
  'MediaTrackPrevious',
  'ChannelUp',
  'ChannelDown',
  'Info',
];

/**
 * Safely registers Samsung Tizen hardware remote keys when running inside a Tizen Smart TV WebApp.
 * No-ops gracefully on all other platforms.
 */
export function registerSmartTvRemoteKeys(): void {
  if (typeof window === 'undefined') return;
  const tvInput = window.tizen?.tvinputdevice;
  if (!tvInput) return;

  try {
    if (typeof tvInput.registerKeyBatch === 'function') {
      tvInput.registerKeyBatch(TIZEN_REMOTE_KEYS);
    } else if (typeof tvInput.registerKey === 'function') {
      for (const key of TIZEN_REMOTE_KEYS) {
        try {
          tvInput.registerKey(key);
        } catch {
          // Ignore unsupported key on older Tizen models
        }
      }
    }
  } catch {
    // Non-Tizen or restricted WebView
  }
}
