import { imageFor } from '@/content/image-manifest';
import { ArchitecturalPlate } from '../visuals/ArchitecturalPlate';
import type { PlateVariant } from '../visuals/plate';
import { cx } from '../primitives/Layout';
import { ResponsiveImage } from './ResponsiveImage';
import styles from './media.module.css';

interface VisualProps {
  /** Image-manifest key, e.g. "projects/courtyard-residence/hero". */
  imageKey: string;
  alt: string;
  palette: readonly string[];
  sizes: string;
  ratio?: '16/10' | '4/5' | '1/1' | '3/2' | '21/9';
  priority?: boolean;
  variant?: PlateVariant;
  caption?: string;
  className?: string;
}

/**
 * Renders the processed image for `imageKey` when one exists; otherwise a
 * generated architectural plate in the same frame (identical aspect ratio, so
 * swapping in real renders later causes no layout change).
 */
export function Visual({
  imageKey,
  alt,
  palette,
  sizes,
  ratio = '16/10',
  priority,
  variant,
  caption,
  className,
}: VisualProps) {
  const image = imageFor(imageKey);
  if (image) {
    return (
      <div className={cx(styles.visual, className)} style={{ aspectRatio: ratio }}>
        <ResponsiveImage image={image} alt={alt} sizes={sizes} priority={priority} />
      </div>
    );
  }
  return (
    <ArchitecturalPlate
      seed={imageKey}
      palette={palette}
      alt={alt}
      ratio={ratio}
      variant={variant}
      caption={caption}
      className={className}
    />
  );
}
