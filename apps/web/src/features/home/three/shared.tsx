'use client';

import { useFrame, useThree } from '@react-three/fiber/legacy';
import { travertineData } from '@studio/three-engine/portal';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NeutralToneMapping,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  type Texture,
} from 'three';
import type { ProgressStore } from '@/motion/progress-store';

/** Neutral tone mapping at a given exposure (renderer settings, not per-frame). */
export function RendererSetup({ exposure = 1 }: { exposure?: number }) {
  const get = useThree((s) => s.get);
  useLayoutEffect(() => {
    // Imperative three.js objects are read from the store inside the effect, not mutated as hook values.
    const { renderer, invalidate } = get();
    renderer.toneMapping = NeutralToneMapping;
    renderer.toneMappingExposure = exposure;
    invalidate();
  }, [get, exposure]);
  return null;
}

/** Calls `onReady` once, on the frame after the first one has been drawn. */
export function FirstFrame({ onReady }: { onReady(): void }) {
  const done = useRef(false);
  useFrame(() => {
    if (done.current) return;
    done.current = true;
    requestAnimationFrame(() => onReady());
  });
  return null;
}

/** Requests a frame whenever the store changes (frameloop="demand"). */
export function useInvalidateOn(store: ProgressStore) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => store.subscribe(() => invalidate()), [store, invalidate]);
}

/**
 * Procedural travertine colour texture (CPU-generated, no download), tiled
 * `repeat` times per metre of UV. Disposed with the component.
 */
export function useTravertine({
  size,
  seed,
  joint = 0,
  repeat,
}: {
  size: number;
  seed: number;
  joint?: number;
  repeat: [number, number];
}): Texture {
  const [rx, ry] = repeat;
  const texture = useMemo(() => {
    const t = new DataTexture(travertineData({ size, seed, joint }), size, size, RGBAFormat);
    t.colorSpace = SRGBColorSpace;
    t.wrapS = RepeatWrapping;
    t.wrapT = RepeatWrapping;
    t.repeat.set(rx, ry);
    t.anisotropy = 4;
    // DataTexture defaults to nearest filtering; stone wants smooth, mipmapped sampling.
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  }, [size, seed, joint, rx, ry]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}
