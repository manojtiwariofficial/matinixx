import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  findNextSpatialCandidate,
  isSmartTvUserAgent,
  normalizeTvRemoteKey,
  registerSmartTvRemoteKeys,
  type SpatialCandidate,
  type SpatialDirection,
} from '../utilities/tvRemoteNavigation';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not(:disabled)',
  'input:not(:disabled):not([type="hidden"])',
  'select:not(:disabled)',
  'textarea:not(:disabled)',
  '[tabindex]:not([tabindex="-1"])',
  '[data-tv-focusable="true"]',
].join(', ');

function isVisibleInteractive(el: HTMLElement): boolean {
  if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') return false;
  if (el.getAttribute('aria-hidden') === 'true') return false;
  const style = window.getComputedStyle(el);
  if (
    style.display === 'none' ||
    style.visibility === 'hidden' ||
    style.pointerEvents === 'none' ||
    Number(style.opacity) === 0
  ) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function getActiveFocusScope(): ParentNode {
  const scopes = Array.from(
    document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"], [data-tv-scope="true"]')
  ).filter((d) => {
    const style = window.getComputedStyle(d);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const r = d.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
  return scopes.length > 0 ? scopes[scopes.length - 1] : document;
}

function collectFocusableElements(): HTMLElement[] {
  const scope = getActiveFocusScope();
  const seen = new Set<HTMLElement>();
  const result: HTMLElement[] = [];

  for (const el of Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))) {
    if (seen.has(el)) continue;
    if (!isVisibleInteractive(el)) continue;
    seen.add(el);
    result.push(el);
  }
  return result;
}

function isEditableInput(el: HTMLElement | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable) return true;
  if (tag === 'INPUT') {
    const type = (el as HTMLInputElement).type;
    return !['button', 'submit', 'reset', 'checkbox', 'radio', 'range'].includes(type);
  }
  return false;
}

/**
 * Universal Smart TV Remote & D-Pad Spatial Navigation Hook.
 * Works across Samsung Tizen, LG webOS, Android TV, Google TV, Amazon Fire TV,
 * Sony Bravia, Mi/TCL/Hisense Vidaa, game consoles, and desktop keyboards.
 */
export function useSpatialNavigation(enabled = true) {
  const location = useLocation();
  const navigate = useNavigate();

  // Detect Smart TV user agent once and register hardware remote keys (e.g. Samsung Tizen)
  useEffect(() => {
    if (!enabled) return;
    registerSmartTvRemoteKeys();

    const isTv = isSmartTvUserAgent(navigator.userAgent);
    if (isTv) {
      document.documentElement.classList.add('tv-device', 'tv-remote-mode');
    }

    let lastMouseX = -1;
    let lastMouseY = -1;
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || isTv) return;
      if (lastMouseX >= 0 && Math.hypot(e.clientX - lastMouseX, e.clientY - lastMouseY) > 16) {
        document.documentElement.classList.remove('tv-remote-mode');
      }
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', onPointerMove);
  }, [enabled]);

  // Scroll to top on route change and auto-focus primary element in Smart TV remote mode
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });

    if (!enabled || location.pathname.startsWith('/watch/')) return;
    if (!document.documentElement.classList.contains('tv-remote-mode')) return;

    let attempts = 0;
    const focusInitial = () => {
      const focusables = collectFocusableElements();
      const preferred =
        focusables.find((el) => el.getAttribute('data-tv-initial') === 'true') ||
        focusables.find((el) => Boolean(el.closest('main')));
      if (preferred) {
        if (document.activeElement !== preferred) {
          preferred.focus({ preventScroll: true });
        }
        return;
      }
      if (attempts < 6) {
        attempts += 1;
        timer = window.setTimeout(focusInitial, 80);
      }
    };

    let timer = window.setTimeout(focusInitial, 80);
    return () => window.clearTimeout(timer);
  }, [enabled, location.pathname]);

  useEffect(() => {
    if (!enabled) return;
    // Video player handles its own full TV remote & media key set directly
    if (location.pathname.startsWith('/watch/')) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const action = normalizeTvRemoteKey(e);
      if (!action) return;

      const active = document.activeElement as HTMLElement | null;
      const inEditable = isEditableInput(active);

      // Inside text inputs / selects: allow typing & horizontal cursor motion; Escape/Back blurs, Up/Down exits text inputs
      if (inEditable) {
        if (action === 'back' && e.key !== 'Backspace') {
          e.preventDefault();
          active?.blur();
          return;
        }
        if (active?.tagName === 'SELECT') return;
        if (action !== 'up' && action !== 'down') return;
      }

      // Activate crisp 10-foot TV focus styling on D-pad / TV remote input
      if (action === 'up' || action === 'down' || action === 'left' || action === 'right') {
        document.documentElement.classList.add('tv-remote-mode');

        const focusables = collectFocusableElements();
        if (focusables.length === 0) return;

        const isValidActive = Boolean(active && active !== document.body && focusables.includes(active));
        if (!isValidActive) {
          e.preventDefault();
          const preferred =
            focusables.find((el) => el.getAttribute('data-tv-initial') === 'true') ||
            focusables.find((el) => el.getAttribute('data-tv-focusable') === 'true') ||
            focusables[0];
          preferred.focus({ preventScroll: false });
          preferred.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
          return;
        }

        const currentRect = active!.getBoundingClientRect();
        const candidates: SpatialCandidate<HTMLElement>[] = focusables
          .filter((el) => el !== active)
          .map((el) => ({ id: el, rect: el.getBoundingClientRect() }));

        const next = findNextSpatialCandidate(currentRect, candidates, action as SpatialDirection);
        if (next) {
          e.preventDefault();
          next.focus({ preventScroll: false });
          next.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
        } else if (action === 'down') {
          // Smooth page nudge at lower boundary so lazy/below-fold elements scroll into view
          window.scrollBy({ top: 320, behavior: 'smooth' });
        } else if (action === 'up') {
          window.scrollBy({ top: -320, behavior: 'smooth' });
        }
        return;
      }

      // Channel Up / Down remote keys act as smooth Page Up / Page Down on browse screens
      if (action === 'channel_up') {
        e.preventDefault();
        window.scrollBy({ top: -Math.round(window.innerHeight * 0.7), behavior: 'smooth' });
        return;
      }
      if (action === 'channel_down') {
        e.preventDefault();
        window.scrollBy({ top: Math.round(window.innerHeight * 0.7), behavior: 'smooth' });
        return;
      }

      // TV Remote OK / Select
      if (action === 'select') {
        if (active && active !== document.body) {
          const isNativeEnterKey = e.key === 'Enter' || e.code === 'NumpadEnter';
          const isNativeClickable =
            active.tagName === 'BUTTON' || active.tagName === 'A' || active.tagName === 'INPUT';
          // Android TV / Fire TV DPAD_CENTER (keyCode 23) or non-native interactive elements need explicit click()
          if (!isNativeClickable || !isNativeEnterKey) {
            e.preventDefault();
            active.click();
          }
        }
        return;
      }

      // Universal Smart TV Back / Return (Tizen 10009, webOS 461, Android TV 4, Escape, Backspace outside input)
      if (action === 'back') {
        // Allow open menus/popovers/modals to intercept Back first
        const backEvent = new CustomEvent('matinixx:tv-back', { cancelable: true });
        const notHandled = window.dispatchEvent(backEvent);
        if (!notHandled) {
          e.preventDefault();
          return;
        }

        // If a modal dialog is open, trigger its close/cancel button if present
        const openDialog = document.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]');
        if (openDialog) {
          const closeBtn = openDialog.querySelector<HTMLElement>(
            'button[aria-label*="Close" i], button[aria-label*="Cancel" i]'
          );
          if (closeBtn) {
            e.preventDefault();
            closeBtn.click();
            return;
          }
        }

        // Otherwise navigate back in history when not on the root home screen
        if (location.pathname !== '/') {
          e.preventDefault();
          navigate(-1);
        }
        return;
      }

      if (action === 'home') {
        e.preventDefault();
        navigate('/');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, location.pathname, navigate]);
}
