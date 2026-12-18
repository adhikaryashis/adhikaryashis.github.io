import { brand } from '@/brand';
import styles from './loader.module.css';

/**
 * Branded first-visit loader overlay. Hidden by default; shown only while
 * `html.is-loading` is set by the head flag. Decorative for assistive tech —
 * the page beneath is already rendered and reachable.
 */
export function SiteLoader() {
  return (
    <div className={styles.loader} aria-hidden="true" data-site-loader="">
      <div className={styles.inner}>
        <svg viewBox="0 0 120 120" width="120" height="120" className={styles.portal}>
          <rect x="4" y="4" width="112" height="112" className={styles.frame} pathLength={1} />
          <rect x="24" y="16" width="72" height="100" className={styles.frame} pathLength={1} />
          <rect x="40" y="28" width="40" height="88" className={styles.frame} pathLength={1} />
          <path d="M52 116V40h16v76" className={styles.frame} pathLength={1} />
        </svg>
        <p className={styles.name}>{brand.logo.wordmark}</p>
        <div className={styles.track}>
          <span className={styles.bar} />
        </div>
        <p className={styles.meta}>
          <span>Preparing the studio</span>
          <span className={styles.pct} />
        </p>
      </div>
    </div>
  );
}
