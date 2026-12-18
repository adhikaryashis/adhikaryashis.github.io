import type { Project } from '@/content/schema';
import { CATEGORY_LABELS } from '@/content/project-categories';
import { IntentLink } from '@/design-system/components/IntentLink';
import { SampleBadge } from '@/design-system/components/PageParts';
import { Visual } from '@/design-system/components/Visual';
import { cx } from '@/design-system/primitives/Layout';
import styles from './projects.module.css';
import { projectHref } from '@/lib/routes';

interface ProjectCardProps {
  project: Project;
  /** Visual emphasis inside editorial grids. */
  size?: 'large' | 'default';
  headingLevel?: 2 | 3;
  className?: string;
}

export function ProjectCard({
  project,
  size = 'default',
  headingLevel = 3,
  className,
}: ProjectCardProps) {
  const Heading = `h${headingLevel}` as const;
  return (
    <article
      className={cx(styles.card, size === 'large' && styles.cardLarge, className)}
      data-category={project.category}
    >
      <div className={styles.cardMedia}>
        <Visual
          imageKey={project.heroImage}
          alt={project.heroAlt}
          palette={project.palette}
          ratio={size === 'large' ? '3/2' : '4/5'}
          sizes={
            size === 'large'
              ? '(min-width: 64rem) 58vw, 100vw'
              : '(min-width: 64rem) 30vw, (min-width: 40rem) 50vw, 100vw'
          }
        />
        <SampleBadge tone="overlay" className={styles.cardBadge} />
      </div>
      <div className={styles.cardBody}>
        <p className={styles.cardMeta}>
          <span>{CATEGORY_LABELS[project.category]}</span>
          <span aria-hidden="true">·</span>
          <span>{project.typology}</span>
        </p>
        <Heading className={styles.cardTitle}>
          <IntentLink href={projectHref(project.slug)} className={styles.cardLink}>
            {project.title}
          </IntentLink>
        </Heading>
        <p className={styles.cardSummary}>{project.summary}</p>
      </div>
    </article>
  );
}
