'use client';

import { useEffect, useRef } from 'react';
import { loadMorphSVG } from '../gsap';
import { useMotionGates } from '../useMotionGates';
import { useNearViewport } from '../useOnScreen';

interface MorphShapeProps {
  /** Starting shape (path data). */
  from: string;
  /** Final shape (path data) — what renders without JavaScript or with reduced motion. */
  to: string;
  className?: string;
}

/**
 * An SVG path that morphs from one shape into another (GSAP MorphSVG), scrubbed
 * by scroll while its parent SVG crosses the viewport. Server-rendered in its
 * final shape; reduced motion leaves it there.
 */
export function MorphShape({ from, to, className }: MorphShapeProps) {
  const ref = useRef<SVGPathElement>(null);
  const { scrub } = useMotionGates();
  // The plugin is fetched only when the path is about to scroll into view.
  const near = useNearViewport(ref, { enabled: scrub });

  useEffect(() => {
    const path = ref.current;
    if (!scrub || !near || !path) return;
    let cancelled = false;
    let revert: (() => void) | undefined;
    void loadMorphSVG().then(({ gsap }) => {
      if (cancelled) return;
      const ctx = gsap.context(() => {
        gsap.fromTo(
          path,
          { morphSVG: from },
          {
            morphSVG: to,
            ease: 'none',
            scrollTrigger: {
              trigger: path.ownerSVGElement ?? path,
              start: 'top 85%',
              end: 'top 40%',
              scrub: 0.6,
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
  }, [scrub, near, from, to]);

  return <path ref={ref} d={to} className={className} />;
}
