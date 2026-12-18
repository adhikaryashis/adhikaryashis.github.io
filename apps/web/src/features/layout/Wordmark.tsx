import { brand } from '@/brand';
import { withBasePath } from '@/lib/base-path';
import styles from './site.module.css';

/**
 * Brand mark. Renders the configured SVG logo when `brand.logo.src` is set;
 * until then, a typographic wordmark with an architectural aperture glyph.
 */
export function Wordmark() {
  if (brand.logo.src) {
    return (
      <img
        src={withBasePath(brand.logo.src)}
        alt=""
        className={styles.logoImage}
        width={160}
        height={32}
      />
    );
  }
  return (
    <span className={styles.wordmark}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" className={styles.glyph}>
        <rect
          x="2.5"
          y="2.5"
          width="19"
          height="19"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.25"
        />
        <rect
          x="7.5"
          y="6.5"
          width="9"
          height="15"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.25"
        />
        <path d="M7.5 11.5h9" stroke="currentColor" strokeWidth="1.25" />
      </svg>
      <span className={styles.wordmarkText}>{brand.logo.wordmark}</span>
    </span>
  );
}
