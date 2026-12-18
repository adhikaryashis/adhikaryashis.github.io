'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { LOADER_DONE_EVENT } from '@/features/loader/loader-script';
import { loadSplitText } from './gsap';
import { useMotionGates } from './useMotionGates';
import styles from './motion.module.css';

/**
 * Word-by-word entrance for one headline (the home hero). The heading renders
 * normally on the server; this island only enhances it.
 *
 * - Plays only while the first-visit loader still covers the page, timed to
 *   the loader lifting — so the visible, painted headline (an LCP candidate)
 *   is never hidden again after first paint.
 * - SplitText `aria: 'auto'` puts the full text in an `aria-label` on the
 *   heading and marks the split spans `aria-hidden`, so the accessible name is
 *   unchanged. The split is reverted on cleanup and when the animation ends.
 * - Reduced motion (OS or site toggle): no split, no animation.
 */
export function SplitHeadline({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const { splitText } = useMotionGates();

  useEffect(() => {
    const wrapper = ref.current;
    const heading = wrapper?.querySelector<HTMLElement>('h1, h2');
    if (!splitText || !heading) return;
    const root = document.documentElement;
    if (!root.classList.contains('is-loading')) return;

    let cancelled = false;
    let revert: (() => void) | undefined;
    // Load the plugin and fonts while the loader is still up, then split the moment it lifts.
    const ready = Promise.all([loadSplitText(), document.fonts.ready]);

    const play = () => {
      void ready.then(([{ gsap, SplitText }]) => {
        if (cancelled) return;
        const split = SplitText.create(heading, {
          type: 'lines,words',
          mask: 'lines',
          aria: 'auto',
        });
        const tween = gsap.from(split.words, {
          yPercent: 110,
          duration: 1.1,
          ease: 'expo.out',
          stagger: 0.06,
          onComplete: () => split.revert(),
        });
        revert = () => {
          tween.kill();
          split.revert();
        };
      });
    };

    if (root.classList.contains('is-loading'))
      window.addEventListener(LOADER_DONE_EVENT, play, { once: true });
    else play();

    return () => {
      cancelled = true;
      window.removeEventListener(LOADER_DONE_EVENT, play);
      revert?.();
    };
  }, [splitText]);

  return (
    <div ref={ref} className={styles.contents}>
      {children}
    </div>
  );
}
