/**
 * Scheduling helper for progressive enhancement: wait until the page has
 * finished loading and the main thread is idle before fetching optional code
 * (GSAP, Lenis, 3D), so none of it competes with first paint or LCP.
 */

/** Resolves after the window `load` event and the next idle period (or `timeout` ms). */
export function afterLoadAndIdle(timeout: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const idle = () => {
      if (signal.aborted) return;
      // Safari has no requestIdleCallback: fall back to a short timeout.
      if (typeof window.requestIdleCallback === 'function') {
        const id = window.requestIdleCallback(() => resolve(), { timeout });
        signal.addEventListener('abort', () => window.cancelIdleCallback(id), { once: true });
      } else {
        const id = setTimeout(resolve, Math.min(timeout, 600));
        signal.addEventListener('abort', () => clearTimeout(id), { once: true });
      }
    };
    if (document.readyState === 'complete') idle();
    else {
      window.addEventListener('load', idle, { once: true });
      signal.addEventListener('abort', () => window.removeEventListener('load', idle), {
        once: true,
      });
    }
  });
}
