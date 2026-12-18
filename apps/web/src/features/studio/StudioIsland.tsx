'use client';

import dynamic from 'next/dynamic';
import type { StudioMaterial } from './types';
import styles from './studio.module.css';

function StudioPlaceholder() {
  return (
    <div className={styles.placeholder} role="status">
      <span className={styles.sceneLoaderBar} />
      <span>Opening the Custom Studio…</span>
    </div>
  );
}

/**
 * The Studio is entirely client-side (it depends on window size, storage and
 * WebGL), so it is loaded after hydration with a same-size placeholder — no
 * layout shift, and none of its code is in the page's initial bundle.
 */
const StudioApp = dynamic(() => import('./StudioApp'), { ssr: false, loading: StudioPlaceholder });

export function StudioIsland({ materials }: { materials: readonly StudioMaterial[] }) {
  return <StudioApp materials={materials} />;
}
