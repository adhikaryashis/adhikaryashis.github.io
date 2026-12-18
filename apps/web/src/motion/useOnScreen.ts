'use client';

import { useEffect, useState, type RefObject } from 'react';

/**
 * True while `ref` intersects the viewport (grown by `rootMargin`) and the tab
 * is visible. Used to pause 3D rendering off screen and in background tabs,
 * and to start loading a scene shortly before it scrolls into view.
 */
export function useOnScreen(
  ref: RefObject<Element | null>,
  { enabled = true, rootMargin = '0px' } = {},
): boolean {
  const [active, setActive] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!enabled || !element) return;
    let intersecting = false;
    const update = () => setActive(intersecting && document.visibilityState === 'visible');
    const observer = new IntersectionObserver(
      (entries) => {
        intersecting = entries.some((entry) => entry.isIntersecting);
        update();
      },
      { rootMargin },
    );
    observer.observe(element);
    document.addEventListener('visibilitychange', update);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, [ref, enabled, rootMargin]);

  return active;
}

/**
 * Latches to true the first time `ref` comes within `rootMargin` of the
 * viewport (and stays true). Used to fetch optional motion code only when the
 * element that needs it is about to be seen.
 */
export function useNearViewport(
  ref: RefObject<Element | null>,
  { enabled = true, rootMargin = '50% 0px' } = {},
): boolean {
  const near = useOnScreen(ref, { enabled, rootMargin });
  const [latched, setLatched] = useState(false);
  if (near && !latched) setLatched(true);
  return latched;
}
