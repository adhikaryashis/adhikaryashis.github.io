import { buildPlate, type PlatePrimitive, type PlateVariant } from './plate';
import { cx } from '../primitives/Layout';
import styles from './visuals.module.css';

interface ArchitecturalPlateProps {
  seed: string;
  palette: readonly string[];
  /** Accessible description of what the drawing represents. */
  alt: string;
  variant?: PlateVariant;
  /** Small mono caption drawn in the corner, e.g. "Plate 01 · Sample concept". */
  caption?: string;
  className?: string;
  /** Aspect ratio of the frame; the drawing is cropped to cover. */
  ratio?: '16/10' | '4/5' | '1/1' | '3/2' | '21/9';
}

function Primitive({ p }: { p: PlatePrimitive }) {
  switch (p.kind) {
    case 'polygon':
      return <polygon points={p.points} fill={p.fill} opacity={p.opacity} />;
    case 'rect':
      return (
        <rect x={p.x} y={p.y} width={p.width} height={p.height} fill={p.fill} opacity={p.opacity} />
      );
    case 'line':
      return (
        <line
          x1={p.x1}
          y1={p.y1}
          x2={p.x2}
          y2={p.y2}
          stroke={p.stroke}
          strokeWidth={p.width}
          opacity={p.opacity}
        />
      );
    case 'circle':
      return <circle cx={p.cx} cy={p.cy} r={p.radius} fill={p.fill} opacity={p.opacity} />;
  }
}

/**
 * Server-rendered generated interior drawing — the placeholder for imagery that
 * does not exist yet. Zero JS, zero network, no layout shift (aspect-ratio box).
 */
export function ArchitecturalPlate({
  seed,
  palette,
  alt,
  variant = 'perspective',
  caption,
  className,
  ratio = '16/10',
}: ArchitecturalPlateProps) {
  const plate = buildPlate({ seed, palette, variant });
  // alt="" means decorative (as for <img alt="">): hide it rather than expose an unnamed image.
  const semantics = alt ? { role: 'img', 'aria-label': alt } : { 'aria-hidden': true };
  return (
    <div className={cx(styles.plate, className)} style={{ aspectRatio: ratio }}>
      <svg
        className={styles.plateSvg}
        viewBox={plate.viewBox}
        preserveAspectRatio="xMidYMid slice"
        {...semantics}
        focusable="false"
      >
        {plate.primitives.map((p, i) => (
          <Primitive key={i} p={p} />
        ))}
      </svg>
      {caption ? (
        <span className={styles.plateCaption} style={{ color: plate.ink }} aria-hidden="true">
          {caption}
        </span>
      ) : null}
    </div>
  );
}
