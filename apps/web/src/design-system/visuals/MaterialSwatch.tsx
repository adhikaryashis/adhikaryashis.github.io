import type { MaterialCatalogEntry } from '@/content/schema';
import { cx } from '../primitives/Layout';
import { swatchArtwork } from './patterns';
import styles from './visuals.module.css';

interface MaterialSwatchProps {
  material: Pick<MaterialCatalogEntry, 'id' | 'label' | 'swatch' | 'vein' | 'pattern'>;
  className?: string;
  /** Decorative when a visible label sits beside the swatch. */
  decorative?: boolean;
}

/** Generated material sample — a seeded pattern in the material's own tones. */
export function MaterialSwatch({ material, className, decorative = false }: MaterialSwatchProps) {
  const art = swatchArtwork(material.pattern, material.id);
  const blur = material.pattern === 'cloud';
  const filterId = `swatch-blur-${material.id}`;
  return (
    <svg
      className={cx(styles.swatch, className)}
      viewBox="0 0 100 100"
      preserveAspectRatio="xMidYMid slice"
      {...(decorative
        ? { 'aria-hidden': true }
        : { role: 'img', 'aria-label': `${material.label} sample` })}
      focusable="false"
    >
      {blur ? (
        <defs>
          <filter id={filterId}>
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>
      ) : null}
      <rect width="100" height="100" fill={material.swatch} />
      <g filter={blur ? `url(#${filterId})` : undefined}>
        {art.dots.map((dot, i) => (
          <circle
            key={i}
            cx={dot.cx}
            cy={dot.cy}
            r={dot.radius}
            fill={material.vein}
            opacity={dot.opacity}
          />
        ))}
      </g>
      <g fill="none" stroke={material.vein} strokeLinecap="round">
        {art.strokes.map((stroke, i) => (
          <path key={i} d={stroke.d} strokeWidth={stroke.width} opacity={stroke.opacity} />
        ))}
      </g>
    </svg>
  );
}
