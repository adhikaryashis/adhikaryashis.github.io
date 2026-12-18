import type { CSSProperties, ElementType, ReactNode } from 'react';
import styles from './layout.module.css';

function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export { cx };

interface ContainerProps {
  children: ReactNode;
  className?: string;
  as?: ElementType;
  bleed?: boolean;
}

export function Container({ children, className, as: As = 'div', bleed = false }: ContainerProps) {
  return (
    <As className={cx(bleed ? styles.containerBleed : styles.container, className)}>{children}</As>
  );
}

interface SectionProps {
  children: ReactNode;
  id?: string;
  className?: string;
  labelledBy?: string;
  label?: string;
  spacing?: 'default' | 'tight' | 'flush';
  tone?: 'canvas' | 'surface' | 'sunken';
  rule?: boolean;
}

export function Section({
  children,
  id,
  className,
  labelledBy,
  label,
  spacing = 'default',
  tone = 'canvas',
  rule = false,
}: SectionProps) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      aria-label={label}
      className={cx(
        styles.section,
        spacing === 'tight' && styles.sectionTight,
        spacing === 'flush' && styles.sectionFlush,
        tone === 'surface' && styles.surface,
        tone === 'sunken' && styles.sunken,
        rule && styles.sectionRule,
        className,
      )}
    >
      {children}
    </section>
  );
}

interface StackProps {
  children: ReactNode;
  gap?: string;
  className?: string;
  as?: ElementType;
}

export function Stack({ children, gap, className, as: As = 'div' }: StackProps) {
  const style = gap ? ({ '--stack-gap': gap } as CSSProperties) : undefined;
  return (
    <As className={cx(styles.stack, className)} style={style}>
      {children}
    </As>
  );
}

export function Grid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx(styles.grid, className)}>{children}</div>;
}
