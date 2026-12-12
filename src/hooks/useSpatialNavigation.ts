import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  findHorizontalRowNeighbor,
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
  if (el.getAttribute('data-tv-skip') === 'true' || el.closest('[data-tv-skip-subtree="true"]')) {
    return false;
  }

  // Ensure neither the element nor a hidden overlay ancestor is invisible/non-interactive
  let curr: HTMLElement | null = el;
  let depth = 0;
  while (curr && curr !== document.body && depth < 6) {
    const style = window.getComputedStyle(curr);
    if (
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      style.pointerEvents === 'none' ||
      Number(style.opacity) === 0
    ) {
      return false;
    }
    curr = curr.parentElement;
    depth += 1;
  }

  const rect = el.getBoundingClientRect();
  return rect.width > 1 && rect.height > 1;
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

function collectFocusableElements(scopeOverride?: ParentNode): HTMLElement[] {
  const scope = scopeOverride || getActiveFocusScope();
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

function focusElementForTv(el: HTMLElement, scroll = true): void {
  el.focus({ preventScroll: true });
  if (!scroll) return;
  try {
    el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
  } catch {
    el.scrollIntoView();
  }
}

function findPreferredInitialTarget(focusables: HTMLElement[]): HTMLElement | null {
  if (focusables.length === 0) return null;
  return (
    focusables.find((el) => el.getAttribute('data-tv-initial') === 'true') ||
    focusables.find((el) => Boolean(el.closest('main')) && el.getAttribute('data-tv-focusable') === 'true') ||
    focusables.find((el) => Boolean(el.closest('main'))) ||
    focusables.find((el) => el.getAttribute('data-tv-focusable') === 'true') ||
    focusables[0]
  );
}

/**
 * Universal Cursor-Free Smart TV Remote & D-Pad / Tab Focus Navigation Hook.
 * Works across Samsung Tizen, LG webOS, Android TV, Google TV, Amazon Fire TV,
 * Sony Bravia, Mi/OnePlus/TCL/Hisense Vidaa, Jio STB, TV Bro, Silk, consoles, and keyboards.
 */
export function useSpatialNavigation(enabled = true) {
  const location = useLocation();
  const navigate = useNavigate();
  const lastFocusedRef = useRef<HTMLElement | null>(null);

  // Detect Smart TV user agent once, register hardware remote keys, and prevent accidental cursor takeover
  useEffect(() => {
    if (!enabled) return;
    registerSmartTvRemoteKeys();

    const isTv = isSmartTvUserAgent(navigator.userAgent);
    if (isTv) {
      document.documentElement.classList.add('tv-device', 'tv-remote-mode');
    }

    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target !== document.body && target.tagName !== 'IFRAME') {
        lastFocusedRef.current = target;
      }
    };

    // Guard against cross-origin trailer iframes stealing focus and deadlocking the TV remote
    const onWindowBlur = () => {
      if (location.pathname.startsWith('/watch/')) return;
      window.setTimeout(() => {
        if (document.activeElement?.tagName === 'IFRAME') {
          const fallback =
            (lastFocusedRef.current && document.contains(lastFocusedRef.current)
              ? lastFocusedRef.current
              : null) || findPreferredInitialTarget(collectFocusableElements());
          fallback?.focus({ preventScroll: true });
        }
      }, 40);
    };

    let lastMouseX = -1;
    let lastMouseY = -1;
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || isTv) return;
      // Only leave TV focus mode on deliberate desktop mouse motion (ignores TV air-mouse jitter)
      if (lastMouseX >= 0 && Math.hypot(e.clientX - lastMouseX, e.clientY - lastMouseY) > 48) {
        document.documentElement.classList.remove('tv-remote-mode');
      }
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    };

    document.addEventListener('focusin', onFocusIn, true);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => {
      document.removeEventListener('focusin', onFocusIn, true);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [enabled, location.pathname]);

  // Scroll to top on route change and auto-focus primary element in Smart TV / remote mode
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });

    if (!enabled || location.pathname.startsWith('/watch/')) return;
    const shouldAutoFocus =
      document.documentElement.classList.contains('tv-remote-mode') ||
      document.documentElement.classList.contains('tv-device') ||
      isSmartTvUserAgent(navigator.userAgent);
    if (!shouldAutoFocus) return;

    document.documentElement.classList.add('tv-remote-mode');

    let attempts = 0;
    const focusInitial = () => {
      const focusables = collectFocusableElements();
      const preferred = findPreferredInitialTarget(focusables);
      if (preferred) {
        if (document.activeElement !== preferred) {
          focusElementForTv(preferred, false);
        }
        return;
      }
      if (attempts < 10) {
        attempts += 1;
        timer = window.setTimeout(focusInitial, 90);
      }
    };

    let timer = window.setTimeout(focusInitial, 90);
    return () => window.clearTimeout(timer);
  }, [enabled, location.pathname]);

  useEffect(() => {
    if (!enabled) return;
    // Video player handles its own full TV remote & media key set directly
    if (location.pathname.startsWith('/watch/')) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const active = document.activeElement as HTMLElement | null;

      // 1. Tab / Shift+Tab: True TV focus-ring stepping (skips hidden hover overlays & scrolls into center view)
      if (e.key === 'Tab') {
        document.documentElement.classList.add('tv-remote-mode');
        const focusables = collectFocusableElements();
        if (focusables.length === 0) return;

        e.preventDefault();
        e.stopPropagation();

        const currentIdx = active ? focusables.indexOf(active) : -1;
        let nextEl: HTMLElement | null = null;
        if (currentIdx === -1) {
          nextEl = e.shiftKey ? focusables[focusables.length - 1] : findPreferredInitialTarget(focusables);
        } else {
          const nextIdx = e.shiftKey
            ? (currentIdx - 1 + focusables.length) % focusables.length
            : (currentIdx + 1) % focusables.length;
          nextEl = focusables[nextIdx];
        }
        if (nextEl) {
          focusElementForTv(nextEl, true);
        }
        return;
      }

      const action = normalizeTvRemoteKey(e);
      if (!action) return;

      const inEditable = isEditableInput(active);

      // Inside text inputs / selects: allow typing & horizontal cursor motion; Escape/Back blurs, Up/Down exits text inputs
      if (inEditable) {
        if (action === 'back' && e.key !== 'Backspace') {
          e.preventDefault();
          e.stopPropagation();
          active?.blur();
          return;
        }
        if (active?.tagName === 'SELECT') return;
        if (action !== 'up' && action !== 'down') return;
      }

      // 2. 4-Way D-Pad Spatial Navigation (Capture-phase so TV browsers never hijack with virtual cursor!)
      if (action === 'up' || action === 'down' || action === 'left' || action === 'right') {
        document.documentElement.classList.add('tv-remote-mode');

        const focusables = collectFocusableElements();
        if (focusables.length === 0) return;

        const isValidActive = Boolean(active && active !== document.body && focusables.includes(active));
        if (!isValidActive) {
          e.preventDefault();
          e.stopPropagation();
          const preferred = findPreferredInitialTarget(focusables);
          if (preferred) {
            focusElementForTv(preferred, true);
          }
          return;
        }

        // Inside a horizontal OTT carousel row: step smoothly card-by-card on Left / Right (even off-screen cards!)
        const currentRow = active!.closest<HTMLElement>('[data-tv-row="true"]');
        if (currentRow && (action === 'left' || action === 'right')) {
          const rowFocusables = collectFocusableElements(currentRow);
          const neighbor = findHorizontalRowNeighbor(rowFocusables, active!, action);
          if (neighbor) {
            e.preventDefault();
            e.stopPropagation();
            focusElementForTv(neighbor, true);
            return;
          }
          // At row start/end edge, prevent TV browser native cursor jump unless another element sits directly beside the row
        }

        const currentRect = active!.getBoundingClientRect();
        const candidates: SpatialCandidate<HTMLElement>[] = focusables
          .filter((el) => el !== active)
          .map((el) => ({ id: el, rect: el.getBoundingClientRect() }));

        const next = findNextSpatialCandidate(currentRect, candidates, action as SpatialDirection);
        if (next) {
          e.preventDefault();
          e.stopPropagation();
          focusElementForTv(next, true);
        } else if (action === 'down') {
          e.preventDefault();
          e.stopPropagation();
          window.scrollBy({ top: 340, behavior: 'smooth' });
        } else if (action === 'up') {
          e.preventDefault();
          e.stopPropagation();
          window.scrollBy({ top: -340, behavior: 'smooth' });
        }
        return;
      }

      // 3. Channel Up / Down / PageUp / PageDown remote keys scroll smoothly
      if (action === 'channel_up') {
        document.documentElement.classList.add('tv-remote-mode');
        e.preventDefault();
        e.stopPropagation();
        window.scrollBy({ top: -Math.round(window.innerHeight * 0.7), behavior: 'smooth' });
        return;
      }
      if (action === 'channel_down') {
        document.documentElement.classList.add('tv-remote-mode');
        e.preventDefault();
        e.stopPropagation();
        window.scrollBy({ top: Math.round(window.innerHeight * 0.7), behavior: 'smooth' });
        return;
      }

      // 4. TV Remote OK / Select / Enter / DPAD_CENTER
      if (action === 'select') {
        document.documentElement.classList.add('tv-remote-mode');
        if (!active || active === document.body || active.tagName === 'IFRAME') {
          e.preventDefault();
          e.stopPropagation();
          const preferred = findPreferredInitialTarget(collectFocusableElements());
          if (preferred) {
            focusElementForTv(preferred, true);
          }
          return;
        }

        const isNativeEnterKey = e.key === 'Enter' || e.code === 'NumpadEnter';
        const isNativeClickable =
          active.tagName === 'BUTTON' || active.tagName === 'A' || active.tagName === 'INPUT';
        // Android TV / Fire TV DPAD_CENTER (keyCode 23/66) or custom focusable elements need explicit click()
        if (!isNativeClickable || !isNativeEnterKey) {
          e.preventDefault();
          e.stopPropagation();
          active.click();
        }
        return;
      }

      // 5. Universal Smart TV Back / Return (Tizen 10009, webOS 461, Android TV 4/111, Escape, Backspace)
      if (action === 'back') {
        document.documentElement.classList.add('tv-remote-mode');
        const backEvent = new CustomEvent('matinixx:tv-back', { cancelable: true });
        const notHandled = window.dispatchEvent(backEvent);
        if (!notHandled) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }

        const openDialog = document.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]');
        if (openDialog) {
          const closeBtn = openDialog.querySelector<HTMLElement>(
            'button[aria-label*="Close" i], button[aria-label*="Cancel" i]'
          );
          if (closeBtn) {
            e.preventDefault();
            e.stopPropagation();
            closeBtn.click();
            return;
          }
        }

        if (location.pathname !== '/' && location.pathname !== '/login') {
          e.preventDefault();
          e.stopPropagation();
          navigate(-1);
        }
        return;
      }

      if (action === 'home') {
        e.preventDefault();
        e.stopPropagation();
        navigate('/');
      }
    };

    // Capture phase ensures MATINIXX owns TV remote navigation before native TV browser cursor/scroll handlers run
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [enabled, location.pathname, navigate]);
}
