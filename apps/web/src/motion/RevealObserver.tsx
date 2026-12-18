'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { LOADER_DONE_EVENT } from '@/features/loader/loader-script';

const SELECTOR = '[data-reveal]:not([data-revealed]), [data-draw]:not([data-drawn])';

function mark(element: Element) {
  if (element.hasAttribute('data-reveal')) element.setAttribute('data-revealed', '');
  if (element.hasAttribute('data-draw')) element.setAttribute('data-drawn', '');
}

/**
 * One IntersectionObserver for every reveal/draw-in element on the page —
 * no per-component observers, no scroll listeners. Re-scans after each client
 * navigation. CSS handles reduced motion (elements show immediately) and a
 * failsafe animation reveals everything even if this script never runs.
 */
export function RevealObserver() {
  const pathname = usePathname();

  useEffect(() => {
    const root = document.documentElement;
    // While the first-visit loader covers the page, hold reveals so they play when it lifts.
    if (root.classList.contains('is-loading')) {
      let cleanup: (() => void) | undefined;
      const start = () => {
        cleanup = observe();
      };
      window.addEventListener(LOADER_DONE_EVENT, start, { once: true });
      return () => {
        window.removeEventListener(LOADER_DONE_EVENT, start);
        cleanup?.();
      };
    }
    return observe();
  }, [pathname]);

  return null;
}

function observe(): () => void {
  // Observer is live: disables the CSS failsafe that reveals content when JS fails.
  document.documentElement.setAttribute('data-reveal-ready', '');
  const elements = document.querySelectorAll(SELECTOR);
  if (!('IntersectionObserver' in window)) {
    elements.forEach(mark);
    return () => {};
  }
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        mark(entry.target);
        observer.unobserve(entry.target);
      }
    },
    { rootMargin: '0px 0px -10% 0px', threshold: 0.15 },
  );
  elements.forEach((element) => observer.observe(element));
  return () => observer.disconnect();
}
