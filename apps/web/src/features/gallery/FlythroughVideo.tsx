'use client';

import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '@/motion/MotionProvider';
import styles from './gallery.module.css';

export interface FlythroughSource {
  url: string;
  type: 'video/webm' | 'video/mp4';
  width: number;
}

/**
 * A rendered camera fly-through, layered over the still poster (which stays the LCP element).
 * Nothing downloads until the page has loaded and the video is on screen; it pauses off screen
 * and in background tabs, and never plays with reduced motion or Save-Data.
 */
export function FlythroughVideo({
  sources,
  label,
}: {
  sources: FlythroughSource[];
  label: string;
}) {
  const reducedMotion = useReducedMotion();
  const ref = useRef<HTMLVideoElement>(null);
  const [pageLoaded, setPageLoaded] = useState(false);
  const [playing, setPlaying] = useState(false);

  // Start only after the load event, so the video never competes with the poster (LCP).
  useEffect(() => {
    if (document.readyState === 'complete') {
      const frame = requestAnimationFrame(() => setPageLoaded(true));
      return () => cancelAnimationFrame(frame);
    }
    const onLoad = () => setPageLoaded(true);
    window.addEventListener('load', onLoad, { once: true });
    return () => window.removeEventListener('load', onLoad);
  }, []);

  const saveData =
    typeof navigator !== 'undefined' &&
    Boolean(
      (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData,
    );
  const enabled = pageLoaded && !reducedMotion && !saveData && sources.length > 0;

  useEffect(() => {
    const video = ref.current;
    if (!enabled || !video) return;
    let visible = false;
    const sync = () => {
      if (visible && !document.hidden) void video.play().catch(() => {});
      else video.pause();
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      sync();
    });
    observer.observe(video);
    document.addEventListener('visibilitychange', sync);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', sync);
      video.pause();
    };
  }, [enabled]);

  if (!enabled) return null;
  // Smaller files on narrow screens: pick per source type by width.
  const small = typeof window !== 'undefined' && window.innerWidth < 900;
  const ordered = [...sources].sort((a, b) => (small ? a.width - b.width : b.width - a.width));
  const picked = (['video/webm', 'video/mp4'] as const).flatMap((type) => {
    const match = ordered.find((source) => source.type === type);
    return match ? [match] : [];
  });

  return (
    <video
      ref={ref}
      className={styles.flythrough}
      data-playing={playing ? 'true' : 'false'}
      muted
      loop
      playsInline
      preload="none"
      aria-label={label}
      onPlaying={() => setPlaying(true)}
    >
      {picked.map((source) => (
        <source key={source.url} src={source.url} type={source.type} />
      ))}
    </video>
  );
}
