import type { ImageEntry } from '@/content/image-manifest';
import { withBasePath } from '@/lib/base-path';
import { cx } from '../primitives/Layout';
import styles from './media.module.css';

interface ResponsiveImageProps {
  image: ImageEntry;
  alt: string;
  /** `sizes` attribute — describe the rendered width per breakpoint. */
  sizes: string;
  /** Only the LCP image on a page should set this. */
  priority?: boolean;
  className?: string;
}

const srcset = (variants: ImageEntry['avif']) =>
  variants.map((v) => `${withBasePath(v.src)} ${v.width}w`).join(', ');

/**
 * The only way rasters reach the page: AVIF → WebP → JPEG via <picture>, intrinsic
 * dimensions (no CLS), LQIP background, lazy below the fold. `npm run audit:web`
 * fails on any <img> rendered outside this component.
 */
export function ResponsiveImage({
  image,
  alt,
  sizes,
  priority = false,
  className,
}: ResponsiveImageProps) {
  return (
    <picture
      className={cx(styles.picture, className)}
      style={{ backgroundImage: `url("${image.lqip}")` }}
    >
      {image.avif.length ? (
        <source type="image/avif" srcSet={srcset(image.avif)} sizes={sizes} />
      ) : null}
      {image.webp.length ? (
        <source type="image/webp" srcSet={srcset(image.webp)} sizes={sizes} />
      ) : null}
      <img
        className={styles.img}
        src={withBasePath(image.fallback.src)}
        width={image.width}
        height={image.height}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding={priority ? 'sync' : 'async'}
        fetchPriority={priority ? 'high' : undefined}
        data-responsive-image=""
      />
    </picture>
  );
}
