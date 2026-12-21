import type { Route } from 'next';
import type { ReactNode } from 'react';
import { LinkButton } from '../primitives/Button';
import { Container, cx } from '../primitives/Layout';
import { Accent, Eyebrow, Heading, Lead } from '../primitives/Typography';
import styles from './components.module.css';
import { IntentLink } from './IntentLink';
import { breadcrumbJsonLd } from '@/lib/structured-data';
import { JsonLd } from './JsonLd';

/* ── Sample badge ─────────────────────────────────────────────────────────── */

/** Mandatory disclosure on every sample concept (AGENTS.md §2.5). */
export function SampleBadge({
  className,
  tone = 'default',
}: {
  className?: string;
  tone?: 'default' | 'overlay';
}) {
  return (
    <span
      className={cx(styles.sampleBadge, tone === 'overlay' && styles.sampleBadgeOverlay, className)}
    >
      Sample concept
    </span>
  );
}

/* ── Tag ──────────────────────────────────────────────────────────────────── */

export function Tag({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx(styles.tag, className)}>{children}</span>;
}

/* ── Breadcrumbs ──────────────────────────────────────────────────────────── */

export interface Crumb {
  label: string;
  href?: Route;
}

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className={styles.breadcrumbs}>
      <JsonLd
        data={breadcrumbJsonLd(
          items.map((item, i) => ({
            name: item.label,
            path: i < items.length - 1 ? item.href : undefined,
          })),
        )}
      />
      <ol>
        {items.map((item, i) => (
          <li key={item.label}>
            {item.href && i < items.length - 1 ? (
              <IntentLink href={item.href}>{item.label}</IntentLink>
            ) : (
              <span aria-current={i === items.length - 1 ? 'page' : undefined}>{item.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/* ── Page intro ───────────────────────────────────────────────────────────── */

interface PageIntroProps {
  eyebrow: string;
  index?: string;
  title: ReactNode;
  lead?: ReactNode;
  breadcrumbs?: Crumb[];
  children?: ReactNode;
  /** Optional element (drawing, figure) placed in the right column on wide screens. */
  aside?: ReactNode;
}

export function PageIntro({
  eyebrow,
  index,
  title,
  lead,
  breadcrumbs,
  children,
  aside,
}: PageIntroProps) {
  return (
    <header className={styles.pageIntro}>
      <Container>
        {breadcrumbs ? <Breadcrumbs items={breadcrumbs} /> : null}
        <div className={cx(styles.pageIntroGrid, aside ? styles.pageIntroWithAside : undefined)}>
          <div className={styles.pageIntroText}>
            <Eyebrow index={index}>{eyebrow}</Eyebrow>
            <Heading level={1} size="display" className={styles.pageIntroTitle}>
              {title}
            </Heading>
            {lead ? <Lead className={styles.pageIntroLead}>{lead}</Lead> : null}
            {children}
          </div>
          {aside ? <div className={styles.pageIntroAside}>{aside}</div> : null}
        </div>
      </Container>
    </header>
  );
}

/* ── Section heading ──────────────────────────────────────────────────────── */

interface SectionHeadingProps {
  id: string;
  eyebrow: string;
  index?: string;
  title: ReactNode;
  lead?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function SectionHeading({
  id,
  eyebrow,
  index,
  title,
  lead,
  action,
  className,
}: SectionHeadingProps) {
  return (
    <div className={cx(styles.sectionHeading, className)}>
      <div className={styles.sectionHeadingText}>
        <Eyebrow index={index}>{eyebrow}</Eyebrow>
        <Heading level={2} id={id}>
          {title}
        </Heading>
        {lead ? <Lead>{lead}</Lead> : null}
      </div>
      {action ? <div className={styles.sectionHeadingAction}>{action}</div> : null}
    </div>
  );
}

/* ── CTA band ─────────────────────────────────────────────────────────────── */

interface CtaBandProps {
  title?: ReactNode;
  body?: string;
  primary?: { href: Route; label: string };
  secondary?: { href: Route; label: string };
}

export function CtaBand({
  title = (
    <>
      Begin with a <Accent>conversation</Accent>.
    </>
  ),
  body = 'Tell us about the space, how you want to use it and what matters most. We will reply with how we would approach it.',
  primary = { href: '/contact', label: 'Start a project' },
  secondary = { href: '/projects', label: 'Explore the work' },
}: CtaBandProps) {
  return (
    <section className={styles.ctaBand} aria-labelledby="cta-band-title">
      <Container>
        <div className={styles.ctaBandInner}>
          <Heading level={2} size="h1" id="cta-band-title" className={styles.ctaBandTitle}>
            {title}
          </Heading>
          <div className={styles.ctaBandBody}>
            <Lead>{body}</Lead>
            <div className={styles.actions}>
              <LinkButton href={primary.href}>{primary.label}</LinkButton>
              <LinkButton href={secondary.href} variant="secondary" icon={null}>
                {secondary.label}
              </LinkButton>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}

/* ── Definition list (specifications) ─────────────────────────────────────── */

export function SpecList({
  items,
  className,
}: {
  items: ReadonlyArray<{ label: string; value: ReactNode }>;
  className?: string;
}) {
  return (
    <dl className={cx(styles.specList, className)}>
      {items.map((item) => (
        <div key={item.label} className={styles.specRow}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ── Numbered list with hairlines ─────────────────────────────────────────── */

export function IndexedList({
  items,
  className,
}: {
  items: readonly ReactNode[];
  className?: string;
}) {
  return (
    <ol className={cx(styles.indexedList, className)}>
      {items.map((item, i) => (
        <li key={i}>
          <span className={styles.indexedListIndex} aria-hidden="true">
            {String(i + 1).padStart(2, '0')}
          </span>
          <span>{item}</span>
        </li>
      ))}
    </ol>
  );
}
