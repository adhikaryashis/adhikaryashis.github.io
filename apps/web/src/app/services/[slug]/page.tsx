import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { processSteps } from '@/content/process';
import { projects } from '@/content/projects';
import { DISCIPLINE_LABELS, serviceBySlug, services } from '@/content/services';
import { CtaBand, IndexedList, PageIntro } from '@/design-system/components/PageParts';
import { Container, Section, cx } from '@/design-system/primitives/Layout';
import { Body, Eyebrow, Heading, Lead } from '@/design-system/primitives/Typography';
import { Drawing } from '@/design-system/visuals/Drawing';
import { ProjectCard } from '@/features/projects/ProjectCard';
import gridStyles from '@/features/projects/projects.module.css';
import styles from '@/features/services/services.module.css';
import { serviceHref } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo';

export const dynamicParams = false;

export function generateStaticParams() {
  return services.map((service) => ({ slug: service.slug }));
}

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const service = serviceBySlug((await params).slug);
  if (!service) return {};
  return pageMetadata({
    title: service.title,
    description: service.summary,
    path: `/services/${service.slug}`,
  });
}

/** Sample projects whose material palette or category fits the service's discipline. */
function relatedSampleProjects(discipline: string) {
  const byDiscipline: Record<string, string[]> = {
    design: ['courtyard-residence', 'hillside-retreat', 'listening-bar'],
    planning: ['studio-workplace', 'courtyard-residence', 'atrium-hotel-lobby'],
    visualization: ['atrium-hotel-lobby', 'hillside-retreat', 'gallery-boutique'],
    execution: ['atrium-hotel-lobby', 'studio-workplace', 'gallery-boutique'],
  };
  const slugs = byDiscipline[discipline] ?? [];
  return projects.filter((project) => slugs.includes(project.slug));
}

export default async function ServicePage({ params }: Props) {
  const service = serviceBySlug((await params).slug);
  if (!service) notFound();

  const related = service.relatedServices.map(serviceBySlug).filter((s) => s !== undefined);
  const discipline = DISCIPLINE_LABELS[service.discipline];

  return (
    <>
      <PageIntro
        eyebrow={`${discipline.label} · Service`}
        title={service.title}
        lead={service.summary}
        breadcrumbs={[
          { label: 'Home', href: '/' },
          { label: 'Services', href: '/services' },
          { label: service.title },
        ]}
        aside={
          <div className={styles.heroDrawing}>
            <Drawing
              motif={service.illustration}
              seed={service.slug}
              label={`Architectural ${service.illustration.replace('-', ' ')} drawing illustrating ${service.title.toLowerCase()}.`}
            />
          </div>
        }
      />

      <Section labelledBy="intro-heading">
        <Container className={styles.split}>
          <div>
            <Eyebrow index="01">The service</Eyebrow>
          </div>
          <div className={styles.splitMain}>
            <Heading level={2} id="intro-heading" size="h3">
              {service.intro}
            </Heading>
          </div>
        </Container>
      </Section>

      <Section labelledBy="scope-heading" tone="sunken">
        <Container className={styles.twoCol}>
          <div>
            <Eyebrow index="02">Scope</Eyebrow>
            <Heading level={2} id="scope-heading" size="h3" className={styles.colHeading}>
              What it covers
            </Heading>
            <IndexedList items={service.scope} />
          </div>
          <div>
            <Eyebrow index="03">Deliverables</Eyebrow>
            <Heading level={2} size="h3" className={styles.colHeading}>
              What you receive
            </Heading>
            <IndexedList items={service.deliverables} />
          </div>
        </Container>
      </Section>

      <Section labelledBy="process-heading">
        <Container>
          <Eyebrow index="04">In the process</Eyebrow>
          <Heading level={2} id="process-heading" className={styles.sectionTitle}>
            Where it fits
          </Heading>
          <Lead>{service.processRole}</Lead>
          <ol
            className={styles.processTrack}
            aria-label="Process steps — this service's steps are highlighted"
          >
            {processSteps.map((step) => {
              const active = service.processSteps.includes(step.id);
              return (
                <li
                  key={step.id}
                  className={cx(styles.processStep, active && styles.processStepActive)}
                >
                  <span className={styles.processIndex}>{step.index}</span>
                  <span className={styles.processTitle}>{step.title}</span>
                  {active ? <span className="visually-hidden"> (this service)</span> : null}
                </li>
              );
            })}
          </ol>
          <Body className={styles.availability}>
            Availability by location is being confirmed. Get in touch and we will tell you whether
            we can take on your project.
          </Body>
        </Container>
      </Section>

      <Section labelledBy="related-services-heading" tone="sunken">
        <Container>
          <Eyebrow>Related services</Eyebrow>
          <Heading
            level={2}
            id="related-services-heading"
            size="h3"
            className={styles.sectionTitle}
          >
            Often combined with
          </Heading>
          <ul className={styles.relatedServices}>
            {related.map((item) => (
              <li key={item.slug}>
                <Link href={serviceHref(item.slug)} className={styles.relatedLink}>
                  <span className={styles.relatedDrawing}>
                    <Drawing motif={item.illustration} seed={item.slug} grid={false} />
                  </span>
                  <span className={styles.relatedTitle}>{item.title}</span>
                  <span className={styles.serviceSummary}>{item.summary}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Container>
      </Section>

      <Section labelledBy="projects-heading">
        <Container>
          <Eyebrow>Sample concepts</Eyebrow>
          <Heading level={2} id="projects-heading" size="h3" className={styles.sectionTitle}>
            Studies that show this thinking
          </Heading>
          <div className={gridStyles.grid}>
            {relatedSampleProjects(service.discipline).map((project) => (
              <ProjectCard key={project.slug} project={project} />
            ))}
          </div>
        </Container>
      </Section>

      <CtaBand title={<>Talk to us about {service.title.toLowerCase()}.</>} />
    </>
  );
}
