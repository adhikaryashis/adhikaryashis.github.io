/**
 * The single place GSAP and its plugins are loaded and registered.
 *
 * Nothing here is imported eagerly: every loader is a dynamic `import()`, so
 * GSAP core + ScrollTrigger land in one async chunk shared by the motion
 * islands, and each extra plugin (SplitText, DrawSVG, MorphSVG) gets its own
 * chunk that only the islands which use it ever request. Registration happens
 * once per plugin, however many islands ask for it.
 */
import type { gsap as Gsap } from 'gsap';
import type { ScrollTrigger as ScrollTriggerType } from 'gsap/ScrollTrigger';

export interface GsapCore {
  gsap: typeof Gsap;
  ScrollTrigger: typeof ScrollTriggerType;
}

let core: Promise<GsapCore> | null = null;

export function loadGsap(): Promise<GsapCore> {
  core ??= Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([g, st]) => {
    g.gsap.registerPlugin(st.ScrollTrigger);
    // Lenis (when active) drives ScrollTrigger; keep GSAP's own lag smoothing off so they stay in step.
    g.gsap.ticker.lagSmoothing(0);
    return { gsap: g.gsap, ScrollTrigger: st.ScrollTrigger };
  });
  return core;
}

function plugin<T extends object>(load: () => Promise<T>): () => Promise<GsapCore & T> {
  let pending: Promise<GsapCore & T> | null = null;
  return () => {
    pending ??= Promise.all([loadGsap(), load()]).then(([c, p]) => {
      c.gsap.registerPlugin(...(Object.values(p) as object[]));
      return { ...c, ...p };
    });
    return pending;
  };
}

export const loadSplitText = plugin(() =>
  import('gsap/SplitText').then((m) => ({ SplitText: m.SplitText })),
);
export const loadDrawSVG = plugin(() =>
  import('gsap/DrawSVGPlugin').then((m) => ({ DrawSVGPlugin: m.DrawSVGPlugin })),
);
export const loadMorphSVG = plugin(() =>
  import('gsap/MorphSVGPlugin').then((m) => ({ MorphSVGPlugin: m.MorphSVGPlugin })),
);
