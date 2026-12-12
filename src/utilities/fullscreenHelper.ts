interface FullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
  msRequestFullscreen?: () => Promise<void> | void;
}

interface FullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null;
  msFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  msExitFullscreen?: () => Promise<void> | void;
}

export function isAppFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDocument;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement || doc.msFullscreenElement);
}

/**
 * Must be called synchronously inside a user click gesture (e.g., Play button onClick)
 * so the browser immediately transitions into true fullscreen as playback opens.
 */
export function requestImmediateFullscreen(target?: HTMLElement | null): Promise<boolean> {
  if (typeof document === 'undefined') return Promise.resolve(false);
  if (isAppFullscreen()) return Promise.resolve(true);

  const el = (target || document.documentElement) as FullscreenElement | null;
  if (!el) return Promise.resolve(false);

  try {
    if (typeof el.requestFullscreen === 'function') {
      const res = el.requestFullscreen();
      if (res && typeof res.then === 'function') {
        return res.then(() => true).catch(() => false);
      }
      return Promise.resolve(true);
    }
    if (typeof el.webkitRequestFullscreen === 'function') {
      el.webkitRequestFullscreen();
      return Promise.resolve(true);
    }
    if (typeof el.msRequestFullscreen === 'function') {
      el.msRequestFullscreen();
      return Promise.resolve(true);
    }
  } catch {
    // Fullscreen may be restricted in sandboxed preview iframes; player still fills 100% viewport.
  }

  return Promise.resolve(false);
}

export function exitAppFullscreen(): Promise<void> {
  if (typeof document === 'undefined' || !isAppFullscreen()) return Promise.resolve();
  const doc = document as FullscreenDocument;
  try {
    if (typeof doc.exitFullscreen === 'function') {
      return doc.exitFullscreen().catch(() => {});
    }
    if (typeof doc.webkitExitFullscreen === 'function') {
      doc.webkitExitFullscreen();
      return Promise.resolve();
    }
    if (typeof doc.msExitFullscreen === 'function') {
      doc.msExitFullscreen();
      return Promise.resolve();
    }
  } catch {
    // Ignore fullscreen exit errors
  }
  return Promise.resolve();
}
