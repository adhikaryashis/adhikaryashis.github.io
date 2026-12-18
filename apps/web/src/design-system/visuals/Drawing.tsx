import { cx } from '../primitives/Layout';
import { buildDrawing, type DrawingMotif } from './drawings';
import styles from './drawing.module.css';

interface DrawingProps {
  motif: DrawingMotif;
  seed: string;
  /** Provide when the drawing carries meaning; omit for decorative use. */
  label?: string;
  className?: string;
  /** Show the construction grid behind the drawing. */
  grid?: boolean;
}

/** Architectural line drawing in currentColor — adapts to both themes, zero JS. */
export function Drawing({ motif, seed, label, className, grid = true }: DrawingProps) {
  const drawing = buildDrawing(motif, seed);
  return (
    <svg
      className={cx(styles.drawing, grid && styles.withGrid, className)}
      viewBox={drawing.viewBox}
      fill="none"
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      focusable="false"
      data-draw=""
    >
      {drawing.paths.map((path, i) => (
        <path key={i} d={path.d} className={styles[path.weight]} pathLength={1} />
      ))}
    </svg>
  );
}
