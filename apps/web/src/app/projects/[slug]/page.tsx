import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { environmentById, environmentStatus } from '@/content/environments';
import { materialById } from '@/content/materials';
import { CATEGORY_LABELS } from '@/content/project-categories';
import { projectBySlug, projects, relatedProjects } from '@/content/projects';
import {
  Breadcrumbs,
  CtaBand,
  IndexedList,
  SampleBadge,
  SpecList,
} from '@/design-system/components/PageParts';
import { Visual } from '@/design-system/components/Visual';
import { LinkButton } from '@/design-system/primitives/Button';
import { Container, Section } from '@/design-system/primitives/Layout';
import { Body, Eyebrow, Heading, Lead } from '@/design-system/primitives/Typography';
import { MaterialSwatch } from '@/design-system/visuals/MaterialSwatch';
import { ProjectCard } from '@/features/projects/ProjectCard';
import { ProjectGallery } from '@/features/projects/ProjectGallery';
import styles from '@/features/projects/project-detail.module.css';
import gridStyles from '@/features/projects/projects.module.css';
import { pageMetadata } from '@/lib/seo';
import { environmentHref } from '@/lib/routes';

export const dynamicParams = false;

export function generateStaticParams() {
  return projects.map((project) => ({ slug: project.slug }));
}

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const project = projectBySlug((await params).slug);
  if (!project) return {};
  return pageMetadata({
    title: `${project.title} — sample concept`,
    description: project.summary,
    path: `/projects/${project.slug}`,
    type: 'article',
  });
}

export default async function ProjectPage({ params }: Props) {
  const project = projectBySlug((await params).slug);
  if (!project) notFound();

  const environment = project.environment ? environmentById(project.environment) : undefined;
  const related = relatedProjects(project);

  return (
    <article>
      {/* ── Hero ─────────────────────────────────────────────────────── */}
      <header className={styles.hero}>
        <Container>
          <Breadcrumbs
            items={[
              { label: 'Home', href: '/' },
              { label: 'Projects', href: '/projects' },
              { label: project.title },
            ]}
          />
          <div className={styles.heroHead}>
            <div className={styles.heroTitle}>
              <Eyebrow>{`${CATEGORY_LABELS[project.category]} · ${project.typology}`}</Eyebrow>
              <Heading level={1} size="display">
                {project.title}
              </Heading>
            </div>
            <div className={styles.heroSummary}>
              <SampleBadge />
              <Lead>{project.summary}</Lead>
            </div>
          </div>
        </Container>
        <Container className={styles.heroMedia}>
          <Visual
            imageKey={project.heroImage}
            alt={project.heroAlt}
            palette={project.palette}
            ratio="21/9"
            sizes="100vw"
            priority
            caption="Sample concept · generated study"
          />
        </Container>
      </header>

      {/* ── Overview ─────────────────────────────────────────────────── */}
      <Section labelledBy="overview-heading">
        <Container className={styles.split}>
          <div className={styles.splitAside}>
            <Eyebrow index="01">Overview</Eyebrow>
            <SpecList
              items={[
                { label: 'Status', value: 'Sample concept — not client work' },
                { label: 'Location', value: project.location },
                { label: 'Area', value: project.area },
                ...project.specifications,
              ]}
            />
          </div>
          <div className={styles.splitMain}>
            <Heading level={2} id="overview-heading" size="h2">
              {project.concept}
            </Heading>
            {project.description.map((paragraph) => (
              <Body key={paragraph.slice(0, 24)}>{paragraph}</Body>
            ))}
          </div>
        </Container>
      </Section>

      {/* ── Objectives & approach ───────────────────────────────────── */}
      <Section labelledBy="objectives-heading" tone="sunken">
        <Container className={styles.twoCol}>
          <div>
            <Eyebrow index="02">Objectives</Eyebrow>
            <Heading level={2} id="objectives-heading" size="h3" className={styles.colHeading}>
              What the space needed to do
            </Heading>
            <IndexedList items={project.objectives} />
          </div>
          <div>
            <Eyebrow index="03">Approach</Eyebrow>
            <Heading level={2} size="h3" className={styles.colHeading}>
              How the design responds
            </Heading>
            <IndexedList items={project.approach} />
          </div>
        </Container>
      </Section>

      {/* ── Materials ───────────────────────────────────────────────── */}
      <Section labelledBy="materials-heading">
        <Container>
          <Eyebrow index="04">Materials & finishes</Eyebrow>
          <Heading level={2} id="materials-heading" size="h2" className={styles.sectionTitle}>
            A short, deliberate palette
          </Heading>
          <ul className={styles.materials}>
            {project.materials.map((item) => {
              const material = materialById(item.materialId);
              if (!material) return null;
              return (
                <li key={item.materialId} className={styles.material}>
                  <div className={styles.materialSwatch}>
                    <MaterialSwatch material={material} decorative />
                  </div>
                  <div>
                    <p className={styles.materialName}>{material.label}</p>
                    <p className={styles.materialUse}>{item.application}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </Container>
      </Section>

      {/* ── Gallery ─────────────────────────────────────────────────── */}
      <Section labelledBy="gallery-heading" tone="sunken">
        <Container>
          <Eyebrow index="05">Gallery</Eyebrow>
          <Heading level={2} id="gallery-heading" size="h2" className={styles.sectionTitle}>
            Views of the concept
          </Heading>
          <ProjectGallery
            items={project.gallery.map((item, i) => ({
              ...item,
              variant: i % 2 === 1 ? 'elevation' : 'perspective',
            }))}
            palette={project.palette}
          />
        </Container>
      </Section>

      {/* ── Decisions ───────────────────────────────────────────────── */}
      <Section labelledBy="decisions-heading">
        <Container>
          <Eyebrow index="06">Design decisions</Eyebrow>
          <Heading level={2} id="decisions-heading" size="h2" className={styles.sectionTitle}>
            Choices, and why they were made
          </Heading>
          <ol className={styles.decisions}>
            {project.decisions.map((decision, i) => (
              <li key={decision.title} className={styles.decision}>
                <span className={styles.decisionIndex} aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <Heading level={3} size="h4">
                  {decision.title}
                </Heading>
                <Body>{decision.rationale}</Body>
              </li>
            ))}
          </ol>
        </Container>
      </Section>

      {/* ── Related 3D showcase ─────────────────────────────────────── */}
      {environment ? (
        <Section labelledBy="showcase-heading" tone="sunken">
          <Container className={styles.showcase}>
            <div>
              <Eyebrow index="07">Explore in 3D</Eyebrow>
              <Heading level={2} id="showcase-heading" size="h2" className={styles.sectionTitle}>
                Walk through the {environment.title.toLowerCase()}
              </Heading>
              <Body>{environment.summary}</Body>
              <Body>
                {environmentStatus(environment.id) === 'published'
                  ? 'Change materials, move through the day’s light and explore the room in real time.'
                  : 'The interactive 3D version is in review. You can explore its materials, lighting studies and design notes now.'}
              </Body>
              <div className={styles.showcaseAction}>
                <LinkButton href={environmentHref(environment.id)} icon="cube">
                  Enter the environment
                </LinkButton>
              </div>
            </div>
          </Container>
        </Section>
      ) : null}

      {/* ── Related projects ────────────────────────────────────────── */}
      <Section labelledBy="related-heading">
        <Container>
          <Eyebrow>More studies</Eyebrow>
          <Heading level={2} id="related-heading" size="h2" className={styles.sectionTitle}>
            Related projects
          </Heading>
          <div className={gridStyles.grid}>
            {related.map((item) => (
              <ProjectCard key={item.slug} project={item} />
            ))}
          </div>
        </Container>
      </Section>

      <CtaBand />
    </article>
  );
}
