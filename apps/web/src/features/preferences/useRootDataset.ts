'use client';

import { useSyncExternalStore } from 'react';

/**
 * <html data-theme / data-motion> is the live source of truth for visitor
 * preferences: the inline bootstrap script sets it from localStorage before first
 * paint, and the controls update it. Components read it as an external store, so
 * hydration uses the server value and the stored value follows without an effect.
 */
function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme', 'data-motion'],
  });
  return () => observer.disconnect();
}

export function useRootDataset<T extends string | boolean>(
  read: (dataset: DOMStringMap) => T,
  serverValue: T,
): T {
  return useSyncExternalStore(
    subscribe,
    () => read(document.documentElement.dataset),
    () => serverValue,
  );
}
