'use client';

import { useEffect, useRef } from 'react';
import { loadDrawSVG } from '../gsap';
import { useMotionGates } from '../useMotionGates';
import { useNearViewport } from '../useOnScreen';

interface DrawPathProps {
  d: string;
  className?: string;
  /** Seconds after the parent SVG reaches the trigger line. */
  delay?: number;
  duration?: number;
}

/**
 * An SVG path that draws itself in (GSAP DrawSVG) when its parent SVG scrolls
 * into view. Rendered fully drawn on the server, so without JavaScript or with
 * reduced motion it simply shows the finished line.
 */
export function DrawPath({ d, className, delay = 0, duration = 1.4 }: DrawPathProps) {
  const ref = useRef<SVGPathElement>(null);
  const { scrub } = useMotionGates();
  // The plugin is fetched only when the path is about to scroll into view.
  const near = useNearViewport(ref, { enabled: scrub });

  useEffect(() => {
    const path = ref.current;
    if (!scrub || !near || !path) return;
    let cancelled = false;
    let revert: (() => void) | undefined;
    void loadDrawSVG().then(({ gsap }) => {
      if (cancelled) return;
      const ctx = gsap.context(() => {
        gsap.fromTo(
          path,
          { drawSVG: '0%' },
          {
            drawSVG: '100%',
            delay,
            duration,
            ease: 'power2.inOut',
            scrollTrigger: {
              trigger: path.ownerSVGElement ?? path,
              start: 'top 85%',
              toggleActions: 'play none none none',
            },
          },
        );
      });
      revert = () => ctx.revert();
    });
    return () => {
      cancelled = true;
      revert?.();
    };
  }, [scrub, near, delay, duration]);

  return <path ref={ref} d={d} className={className} />;
}
