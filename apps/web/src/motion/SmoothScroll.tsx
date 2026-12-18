'use client';

import { useEffect } from 'react';
import { loadGsap } from './gsap';
import { afterLoadAndIdle } from './idle';
import { useMotionGates } from './useMotionGates';

/**
 * Lenis smooth scrolling for the route that renders it (the home page only).
 * Runs only with a fine pointer (mouse/trackpad) and without reduced motion;
 * touch keeps native scrolling. Lenis is ticked by `gsap.ticker` and feeds
 * ScrollTrigger, so there is one animation loop and no extra scroll listener.
 * Unmounting (navigating away, or a gate turning off) destroys it.
 */
export function SmoothScroll() {
  const { smoothScroll } = useMotionGates();

  useEffect(() => {
    if (!smoothScroll) return;
    const controller = new AbortController();
    let teardown: (() => void) | undefined;

    // Native scrolling until the page has loaded and gone idle; then Lenis takes over.
    void afterLoadAndIdle(2000, controller.signal)
      .then(() => Promise.all([import('lenis'), loadGsap()]))
      .then(([{ default: Lenis }, { gsap, ScrollTrigger }]) => {
        if (controller.signal.aborted) return;
        const root = document.documentElement;
        const previousBehavior = root.style.scrollBehavior;
        // CSS `scroll-behavior: smooth` would fight Lenis' own interpolation.
        root.style.scrollBehavior = 'auto';
        const lenis = new Lenis({ autoRaf: false, lerp: 0.12, wheelMultiplier: 1, anchors: true });
        const onScroll = () => ScrollTrigger.update();
        lenis.on('scroll', onScroll);
        const tick = (time: number) => lenis.raf(time * 1000);
        gsap.ticker.add(tick);
        ScrollTrigger.refresh();
        teardown = () => {
          gsap.ticker.remove(tick);
          lenis.destroy();
          root.style.scrollBehavior = previousBehavior;
        };
      });

    return () => {
      controller.abort();
      teardown?.();
    };
  }, [smoothScroll]);

  return null;
}
