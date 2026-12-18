'use client';

import { useEffect, useState } from 'react';
import { motionGates, type MotionGates } from './math';
import { useReducedMotion } from './MotionProvider';

const FINE_POINTER = '(pointer: fine) and (hover: hover)';
const WIDE = '(width >= 64rem)';

/** Everything off until the client has resolved the preferences (safe first paint). */
const OFF: MotionGates = motionGates({ reducedMotion: true, finePointer: false, wide: false });

/**
 * Live motion gates for this device: reduced motion (OS or site toggle),
 * pointer type and viewport width. Re-evaluates when any of them change.
 */
export function useMotionGates(): MotionGates {
  const reducedMotion = useReducedMotion();
  const [gates, setGates] = useState<MotionGates>(OFF);

  useEffect(() => {
    const fine = window.matchMedia(FINE_POINTER);
    const wide = window.matchMedia(WIDE);
    const update = () => {
      const next = motionGates({ reducedMotion, finePointer: fine.matches, wide: wide.matches });
      setGates((prev) =>
        prev.scrub === next.scrub &&
        prev.pin === next.pin &&
        prev.smoothScroll === next.smoothScroll &&
        prev.splitText === next.splitText &&
        prev.parallax === next.parallax
          ? prev
          : next,
      );
    };
    update();
    fine.addEventListener('change', update);
    wide.addEventListener('change', update);
    return () => {
      fine.removeEventListener('change', update);
      wide.removeEventListener('change', update);
    };
  }, [reducedMotion]);

  return gates;
}
