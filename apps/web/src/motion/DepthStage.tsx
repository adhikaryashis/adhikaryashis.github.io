'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { loadGsap } from './gsap';
import { afterLoadAndIdle } from './idle';
import { parallaxOffset } from './math';
import { useMotionGates } from './useMotionGates';

interface DepthStageProps {
  children: ReactNode;
  className?: string;
  /**
   * `center` (default): layers are at their layout position when the stage is
   * centred in the viewport. `top`: at their layout position when the stage's
   * top is at the top of the viewport — use for the hero so first paint is exact.
   */
  anchor?: 'center' | 'top';
  /** Maximum travel in px for a layer of depth ±1. */
  range?: number;
}

/**
 * DOM parallax. Every `DepthLayer` inside the stage translates on Y as the
 * stage scrolls through the viewport — one ScrollTrigger per stage, scrubbed,
 * transform only. Offsets come from the pure `parallaxOffset`. With reduced
 * motion nothing is created and layers stay where layout put them.
 */
export function DepthStage({
  children,
  className,
  anchor = 'center',
  range = 120,
}: DepthStageProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { parallax } = useMotionGates();

  useEffect(() => {
    const stage = ref.current;
    if (!parallax || !stage) return;
    const controller = new AbortController();
    let revert: (() => void) | undefined;

    // Parallax is decoration: fetch GSAP only after load + idle (layers start at their layout position).
    void afterLoadAndIdle(2000, controller.signal)
      .then(loadGsap)
      .then(({ gsap }) => {
        if (controller.signal.aborted) return;
        const ctx = gsap.context(() => {
          const layers = stage.querySelectorAll<HTMLElement>('[data-depth]');
          if (layers.length === 0) return;
          const a = anchor === 'top' ? 0 : 0.5;
          const timeline = gsap.timeline({
            defaults: { ease: 'none' },
            scrollTrigger: {
              trigger: stage,
              start: anchor === 'top' ? 'top top' : 'top bottom',
              end: 'bottom top',
              scrub: 0.4,
            },
          });
          layers.forEach((layer) => {
            const depth = Number(layer.dataset.depth) || 0;
            timeline.fromTo(
              layer,
              { y: parallaxOffset(0, depth, range, a) },
              { y: parallaxOffset(1, depth, range, a), force3D: true },
              0,
            );
          });
        }, stage);
        revert = () => ctx.revert();
      });

    return () => {
      controller.abort();
      revert?.();
    };
  }, [parallax, anchor, range]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

interface DepthLayerProps {
  /** −1…1: positive sits behind the page and drifts slower; negative moves faster. */
  depth: number;
  children: ReactNode;
  className?: string;
}

export function DepthLayer({ depth, children, className }: DepthLayerProps) {
  return (
    <div data-depth={depth} className={className}>
      {children}
    </div>
  );
}
