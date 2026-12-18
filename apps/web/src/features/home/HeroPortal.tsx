'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { loadGsap } from '@/motion/gsap';
import { heroProgress } from './stores';
import { useAuto3DTier } from './use-auto-3d';
import { useOnScreen } from '@/motion/useOnScreen';
import styles from './home.module.css';

/** three + R3F + the colonnade: its own async chunk, never in the page's initial JS. */
const PortalScene = dynamic(() => import('./three/PortalScene'), { ssr: false });

/**
 * Hosts the hero poster (children, the LCP element) and — after load + idle,
 * on a capable device without reduced motion or Save-Data — the 3D portal,
 * which cross-fades in over the poster once its first frame is drawn. The
 * canvas is decorative; the hero copy carries the meaning.
 */
export function HeroPortal({ children }: { children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null);
  const tier = useAuto3DTier();
  const [ready, setReady] = useState(false);
  // Pause rendering off screen and in background tabs.
  const active = useOnScreen(host, { enabled: tier !== null });
  const onReady = useCallback(() => setReady(true), []);
  const onDispose = useCallback(() => setReady(false), []);

  // Scroll progress for the dolly, written to a store (never React state).
  useEffect(() => {
    const element = host.current;
    if (!tier || !element) return;
    let cancelled = false;
    let kill: (() => void) | undefined;
    void loadGsap().then(({ ScrollTrigger }) => {
      if (cancelled) return;
      const trigger = ScrollTrigger.create({
        trigger: element.closest('section') ?? element,
        start: 'top top',
        end: 'bottom top',
        onUpdate: (self) => heroProgress.set(self.progress),
        onRefresh: (self) => heroProgress.set(self.progress),
      });
      kill = () => trigger.kill();
    });
    return () => {
      cancelled = true;
      kill?.();
    };
  }, [tier]);

  return (
    <div
      ref={host}
      className={styles.portalHost}
      data-portal-ready={tier && ready ? '' : undefined}
    >
      {children}
      {tier ? (
        <div className={styles.portalCanvas} aria-hidden="true">
          <PortalScene tier={tier} active={active} onReady={onReady} onDispose={onDispose} />
        </div>
      ) : null}
    </div>
  );
}
