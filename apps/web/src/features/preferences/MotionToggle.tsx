'use client';

import { MOTION_CHANGE_EVENT, MOTION_STORAGE_KEY, applyMotion } from './logic/preferences';
import { useRootDataset } from './useRootDataset';
import styles from './preferences.module.css';

const readReduced = (dataset: DOMStringMap) => dataset.motion === 'reduced';

/**
 * Site-level "Reduce motion" switch. Mirrors the OS setting: when either is on,
 * camera flights, scroll choreography and parallax are replaced by static states.
 */
export function MotionToggle() {
  const reduced = useRootDataset(readReduced, false);

  function toggle() {
    const next = !reduced;
    applyMotion(document.documentElement, next ? 'reduced' : 'system');
    try {
      if (next) localStorage.setItem(MOTION_STORAGE_KEY, 'reduced');
      else localStorage.removeItem(MOTION_STORAGE_KEY);
    } catch {
      // ignore
    }
    window.dispatchEvent(new CustomEvent(MOTION_CHANGE_EVENT, { detail: { reduced: next } }));
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={reduced}
      onClick={toggle}
      className={styles.toggle}
    >
      <span className={styles.toggleTrack} aria-hidden="true">
        <span className={styles.toggleThumb} />
      </span>
      <span>Reduce motion</span>
    </button>
  );
}
