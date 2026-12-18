'use client';

import {
  getInitialQualityTier,
  probeWebGL2,
  readDeviceSignals,
  shouldAutoLoad3D,
  type QualityTier,
} from '@studio/three-engine/capabilities';
import { useEffect, useState } from 'react';
import { afterLoadAndIdle } from '@/motion/idle';
import { useReducedMotion } from '@/motion/MotionProvider';

interface Probe {
  webgl: boolean;
  tier: QualityTier;
  saveData: boolean;
}

let probed: Probe | null = null;

/** WebGL2 probe + device tier, computed once per page load. */
function probe(): Probe {
  if (!probed) {
    const maxTextureSize = probeWebGL2();
    const signals = readDeviceSignals(maxTextureSize);
    probed = {
      webgl: maxTextureSize !== null,
      tier: getInitialQualityTier(signals),
      saveData: signals.saveData === true,
    };
  }
  return probed;
}

/**
 * The quality tier to auto-load decorative 3D with, or `null` when it should
 * not load: no WebGL2, a low tier, reduced motion (OS or site toggle) or
 * Save-Data. Waits for `enabled` (e.g. "near the viewport"), then for load +
 * idle, so 3D never competes with the first paint. Turning reduced motion on
 * later returns `null` again, which unmounts the scene.
 */
export function useAuto3DTier(enabled = true): QualityTier | null {
  const reducedMotion = useReducedMotion();
  const [resolved, setResolved] = useState<QualityTier | null>(null);
  const allowed = enabled && !reducedMotion;

  useEffect(() => {
    if (!allowed) return;
    const controller = new AbortController();
    void afterLoadAndIdle(2500, controller.signal).then(() => {
      if (controller.signal.aborted) return;
      const { webgl, tier: deviceTier, saveData } = probe();
      setResolved(
        shouldAutoLoad3D({ webgl, tier: deviceTier, reducedMotion: false, saveData })
          ? deviceTier
          : null,
      );
    });
    return () => controller.abort();
  }, [allowed]);

  return allowed ? resolved : null;
}
