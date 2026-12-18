'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  MOTION_CHANGE_EVENT,
  MOTION_STORAGE_KEY,
  parseMotionPreference,
  shouldReduceMotion,
} from '@/features/preferences/logic/preferences';

interface MotionState {
  /** True when the OS setting or the site toggle asks for reduced motion. */
  reducedMotion: boolean;
}

const MotionContext = createContext<MotionState>({ reducedMotion: false });

/**
 * Single source of truth for motion preference across GSAP timelines, Motion
 * components, Lenis and the 3D engine. Defaults to reduced until the client
 * has resolved the preference (safe first paint, no unexpected movement).
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  const [reducedMotion, setReducedMotion] = useState(true);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const readStored = () => {
      try {
        return parseMotionPreference(localStorage.getItem(MOTION_STORAGE_KEY));
      } catch {
        return 'system' as const;
      }
    };
    const update = () => setReducedMotion(shouldReduceMotion(readStored(), query.matches));
    update();
    query.addEventListener('change', update);
    window.addEventListener(MOTION_CHANGE_EVENT, update);
    return () => {
      query.removeEventListener('change', update);
      window.removeEventListener(MOTION_CHANGE_EVENT, update);
    };
  }, []);

  return <MotionContext.Provider value={{ reducedMotion }}>{children}</MotionContext.Provider>;
}

export function useReducedMotion(): boolean {
  return useContext(MotionContext).reducedMotion;
}
