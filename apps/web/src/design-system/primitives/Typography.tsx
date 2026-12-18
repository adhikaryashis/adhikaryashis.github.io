import type { ElementType, ReactNode } from 'react';
import styles from './typography.module.css';
import { cx } from './Layout';

type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;
type HeadingSize = 'display' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5';

interface HeadingProps {
  /** Semantic level — keeps the document outline correct. */
  level: HeadingLevel;
  /** Visual size — independent of semantics. Defaults to the level. */
  size?: HeadingSize;
  id?: string;
  className?: string;
  children: ReactNode;
}

const DEFAULT_SIZE: Record<HeadingLevel, HeadingSize> = {
  1: 'h1',
  2: 'h2',
  3: 'h3',
  4: 'h4',
  5: 'h5',
  6: 'h5',
};

export function Heading({ level, size, id, className, children }: HeadingProps) {
  const Tag = `h${level}` as ElementType;
  return (
    <Tag id={id} className={cx(styles[size ?? DEFAULT_SIZE[level]], className)}>
      {children}
    </Tag>
  );
}

/** Serif italic emphasis within headings. */
export function Accent({ children }: { children: ReactNode }) {
  return <em className={styles.accent}>{children}</em>;
}

interface EyebrowProps {
  children: ReactNode;
  index?: string;
  className?: string;
  as?: ElementType;
}

/** Architectural label: "01 —— APPROACH" in mono caps. */
export function Eyebrow({ children, index, className, as: As = 'p' }: EyebrowProps) {
  return (
    <As className={cx(styles.eyebrow, className)}>
      {index ? (
        <>
          <span className={styles.eyebrowIndex}>{index}</span>
          <span className={styles.eyebrowRule} aria-hidden="true" />
        </>
      ) : null}
      <span>{children}</span>
    </As>
  );
}

export function Lead({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx(styles.lead, className)}>{children}</p>;
}

export function Body({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx(styles.body, className)}>{children}</p>;
}

export function Annotation({
  children,
  className,
  as: As = 'span',
}: {
  children: ReactNode;
  className?: string;
  as?: ElementType;
}) {
  return <As className={cx(styles.annotation, className)}>{children}</As>;
}
