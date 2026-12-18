'use client';

import { useEffect } from 'react';
import { BASE_PATH, withBasePath } from '@/lib/base-path';

/**
 * Registers the immutable-asset service worker after the page is idle.
 * Skipped in development and in E2E builds (tests opt in explicitly), and
 * whenever the browser lacks support. The worker never caches HTML.
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (process.env.NEXT_PUBLIC_TEST_HOOKS === '1' && !window.location.search.includes('sw=1'))
      return;
    if (!('serviceWorker' in navigator)) return;

    const register = () => {
      navigator.serviceWorker
        .register(withBasePath('/sw.js'), { scope: `${BASE_PATH}/` })
        .catch(() => {
          // A failed registration only disables the cache optimisation.
        });
    };
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 2000));
    const handle = idle(register);
    return () => {
      if (window.cancelIdleCallback && typeof handle === 'number')
        window.cancelIdleCallback(handle);
    };
  }, []);
  return null;
}
