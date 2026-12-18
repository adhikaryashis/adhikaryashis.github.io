'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { loadGsap } from '@/motion/gsap';
import { blueprintPhase, progressWithin } from '@/motion/math';
import { useMotionGates } from '@/motion/useMotionGates';
import { blueprintRise } from './stores';
import { useAuto3DTier } from './use-auto-3d';
import { useNearViewport, useOnScreen } from '@/motion/useOnScreen';
import styles from './home.module.css';

const BlueprintVolume = dynamic(() => import('./three/BlueprintVolume'), { ssr: false });

const STEPS = [
  { id: 'plan', letter: 'A', label: 'Plan — layout and circulation' },
  { id: 'volume', letter: 'B', label: 'Volume — proportion and light' },
  { id: 'reality', letter: 'C', label: 'Reality — materials resolved' },
] as const;

interface BlueprintStageProps {
  /** The SVG floor plan (server-rendered, fully drawn). */
  plan: ReactNode;
  /** The finished render or poster (server-rendered). */
  reality: ReactNode;
}

/**
 * Blueprint to Reality. Without JavaScript or with reduced motion: plan and
 * render side by side, final state. With motion: the layers stack, the plan
 * draws itself in, cross-fades to the extruded 3D volume whose walls rise
 * (WebGL-capable devices) and then to the render; without WebGL the plan
 * cross-fades straight to the render. Pinned on wide screens, scrubbed in
 * place on narrow ones. Transform/opacity/stroke-dashoffset only.
 */
export function BlueprintStage({ plan, reality }: BlueprintStageProps) {
  const root = useRef<HTMLDivElement>(null);
  const { scrub, pin } = useMotionGates();
  // Timeline, GSAP and the 3D volume are fetched only as the section approaches.
  const wanted = useNearViewport(root, { enabled: scrub, rootMargin: '60% 0px' });
  const tier = useAuto3DTier(scrub && wanted);
  const active = useOnScreen(root, { enabled: tier !== null });
  const [volumeReady, setVolumeReady] = useState(false);
  const onReady = useCallback(() => setVolumeReady(true), []);
  const onDispose = useCallback(() => setVolumeReady(false), []);
  const hasVolume = tier !== null && volumeReady;
  // Read inside the scroll callback, so the volume arriving mid-scroll never rebuilds the pin.
  const hasVolumeRef = useRef(hasVolume);
  const reapply = useRef<(() => void) | null>(null);

  useEffect(() => {
    hasVolumeRef.current = hasVolume;
    reapply.current?.();
  }, [hasVolume]);

  useEffect(() => {
    const element = root.current;
    if (!scrub || !wanted || !element) return;
    let cancelled = false;
    let revert: (() => void) | undefined;
    const paths = Array.from(element.querySelectorAll<SVGPathElement>('[data-plan-path]'));
    const layer = (name: string) => element.querySelector<HTMLElement>(`[data-layer="${name}"]`);

    const apply = (progress: number) => {
      const phase = blueprintPhase(progress, hasVolumeRef.current);
      const n = Math.max(1, paths.length);
      paths.forEach((path, i) => {
        const start = (i / n) * 0.55;
        path.style.strokeDashoffset = String(1 - progressWithin(phase.draw, start, start + 0.45));
      });
      const label = element.querySelector<SVGElement>('[data-plan-label]');
      if (label) label.style.opacity = String(phase.draw);
      const plan = layer('plan');
      const volume = layer('volume');
      const reality = layer('reality');
      if (plan) plan.style.opacity = String(phase.plan);
      if (volume) volume.style.opacity = String(phase.volume);
      if (reality) reality.style.opacity = String(phase.reality);
      blueprintRise.set(phase.rise);
      element.dataset.step = phase.step;
    };

    void loadGsap().then(({ gsap }) => {
      if (cancelled) return;
      for (const path of paths) path.style.strokeDasharray = '1 1';
      const proxy = { progress: 0 };
      const ctx = gsap.context(() => {
        gsap.to(proxy, {
          progress: 1,
          ease: 'none',
          onUpdate: () => apply(proxy.progress),
          scrollTrigger: pin
            ? {
                trigger: element,
                start: 'center center',
                end: '+=160%',
                pin: true,
                scrub: 0.5,
                onRefresh: () => apply(proxy.progress),
              }
            : { trigger: element, start: 'top 75%', end: 'bottom 25%', scrub: 0.5 },
        });
      }, element);
      apply(proxy.progress);
      reapply.current = () => apply(proxy.progress);
      revert = () => {
        reapply.current = null;
        ctx.revert();
        for (const path of paths) {
          path.style.removeProperty('stroke-dasharray');
          path.style.removeProperty('stroke-dashoffset');
        }
        for (const name of ['plan', 'volume', 'reality'])
          layer(name)?.style.removeProperty('opacity');
        element.querySelector<SVGElement>('[data-plan-label]')?.style.removeProperty('opacity');
        delete element.dataset.step;
      };
    });

    return () => {
      cancelled = true;
      revert?.();
    };
  }, [scrub, pin, wanted]);

  return (
    <div ref={root} className={styles.stage} data-animated={scrub ? '' : undefined}>
      <ol className={styles.stageSteps}>
        {STEPS.map((step) => (
          <li key={step.id} data-step-id={step.id}>
            <span className={styles.figIndex}>{step.letter}</span> {step.label}
          </li>
        ))}
      </ol>
      <div className={styles.stageFrame}>
        <div className={styles.stageLayer} data-layer="plan">
          {plan}
        </div>
        {tier ? (
          <div className={styles.stageLayer} data-layer="volume" aria-hidden="true">
            <BlueprintVolume tier={tier} active={active} onReady={onReady} onDispose={onDispose} />
          </div>
        ) : null}
        <div className={styles.stageLayer} data-layer="reality">
          {reality}
        </div>
      </div>
    </div>
  );
}
