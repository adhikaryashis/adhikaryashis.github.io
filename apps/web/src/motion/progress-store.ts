/**
 * A tiny observable number outside React. Scroll-driven values (hero dolly,
 * blueprint wall rise) are written here by ScrollTrigger and read in R3F's
 * `useFrame`, so scrolling never re-renders a React tree.
 */
export interface ProgressStore {
  get(): number;
  set(value: number): void;
  /** Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

export function createProgressStore(initial = 0): ProgressStore {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next) {
      if (next === value || Number.isNaN(next)) return;
      value = next;
      for (const listener of listeners) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
