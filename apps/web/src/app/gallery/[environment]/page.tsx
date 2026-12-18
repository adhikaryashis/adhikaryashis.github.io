import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  environmentById,
  environmentPalette,
  environmentStatus,
  flythroughSources,
  galleryEnvironments,
} from '@/content/environments';
import { projects } from '@/content/projects';
import { CtaBand, PageIntro, SampleBadge } from '@/design-system/components/PageParts';
import { Visual } from '@/design-system/components/Visual';
import { Icon } from '@/design-system/icons/Icon';
import { LinkButton } from '@/design-system/primitives/Button';
import { Container, Section } from '@/design-system/primitives/Layout';
import { Body, Eyebrow, Heading } from '@/design-system/primitives/Typography';
import { viewerEnvironment } from '@/content/environment-viewer';
import { FlythroughVideo } from '@/features/gallery/FlythroughVideo';
import { GalleryViewer } from '@/features/gallery/viewer/GalleryViewer';
import {
  DesignNotes,
  LightingStudies,
  MaterialOptions,
  RoomAnatomy,
} from '@/features/gallery/EnvironmentParts';
import styles from '@/features/gallery/gallery.module.css';
import { pageMetadata } from '@/lib/seo';
import { environmentHref, projectHref } from '@/lib/routes';

export const dynamicParams = false;

export function generateStaticParams() {
  return galleryEnvironments.map((environment) => ({ environment: environment.id }));
}

interface Props {
  params: Promise<{ environment: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const environment = environmentById((await params).environment);
  if (!environment) return {};
  return pageMetadata({
    title: `${environment.title} — virtual environment`,
    description: environment.summary,
    path: `/gallery/${environment.id}`,
  });
}

export default async function EnvironmentPage({ params }: Props) {
  const environment = environmentById((await params).environment);
  if (!environment || environment.kind !== 'gallery') notFound();

  const palette = environmentPalette(environment);
  const status = environmentStatus(environment.id);
  const relatedProject = projects.find((project) => project.environment === environment.id);

  return (
    <>
      <PageIntro
        eyebrow="Virtual environment"
        title={environment.title}
        lead={environment.summary}
        breadcrumbs={[
          { label: 'Home', href: '/' },
          { label: '3D Gallery', href: '/gallery' },
          { label: environment.title },
        ]}
      >
        <SampleBadge />
      </PageIntro>

      <Section spacing="tight" label="Environment viewer">
        <Container>
          <GalleryViewer environment={viewerEnvironment(environment)}>
            <div className={styles.stageMedia}>
              <Visual
                imageKey={`environments/${environment.id}/poster`}
                alt={`Rendered view of the ${environment.title}.`}
                palette={palette}
                ratio="21/9"
                sizes="100vw"
                priority
              />
              <FlythroughVideo
                sources={flythroughSources(environment.id)}
                label={`Fly-through of the ${environment.title}`}
              />
            </div>
          </GalleryViewer>
          <p className={styles.stageNote}>
            <Icon name="info" size={18} />
            <span>
              {`${environment.dimensions.width} × ${environment.dimensions.depth} m · ${
                status === 'published' ? 'Walk it in 3D.' : 'Real-time 3D preview.'
              } `}
              {environment.disclosure}
            </span>
          </p>
        </Container>
      </Section>

      <Section labelledBy="lighting-heading" rule>
        <Container>
          <Eyebrow index="01">Lighting</Eyebrow>
          <Heading level={2} id="lighting-heading" className={styles.sectionTitle}>
            One room, five moods
          </Heading>
          <Body>
            The same space from morning light to night, showing how each preset changes colour and
            atmosphere.
          </Body>
          <div className={styles.block}>
            <LightingStudies environment={environment} palette={palette} />
          </div>
        </Container>
      </Section>

      <Section labelledBy="materials-heading" tone="sunken">
        <Container>
          <Eyebrow index="02">Materials</Eyebrow>
          <Heading level={2} id="materials-heading" className={styles.sectionTitle}>
            Finishes you can change
          </Heading>
          <div className={styles.blockLarge}>
            <MaterialOptions environment={environment} />
          </div>
        </Container>
      </Section>

      <Section labelledBy="notes-heading">
        <Container>
          <Eyebrow index="03">Design notes</Eyebrow>
          <Heading level={2} id="notes-heading" className={styles.sectionTitle}>
            Why each piece is there
          </Heading>
          <div className={styles.blockLarge}>
            <DesignNotes environment={environment} />
          </div>
        </Container>
      </Section>

      <Section labelledBy="anatomy-heading" tone="sunken">
        <Container>
          <Eyebrow index="04">Anatomy of the room</Eyebrow>
          <Heading level={2} id="anatomy-heading" className={styles.sectionTitle}>
            Built in layers
          </Heading>
          <Body>
            From ceiling to floor, every layer is designed and specified separately — then
            coordinated as one.
          </Body>
          <div className={styles.blockLarge}>
            <RoomAnatomy environment={environment} />
          </div>
        </Container>
      </Section>

      {environment.connections.length || relatedProject ? (
        <Section labelledBy="continue-heading">
          <Container>
            <Eyebrow index="05">Continue</Eyebrow>
            <Heading level={2} id="continue-heading" className={styles.sectionTitle}>
              Keep exploring
            </Heading>
            <div className={`${styles.connections} ${styles.block}`}>
              {environment.connections.map((connection) => (
                <LinkButton
                  key={connection.target}
                  href={environmentHref(connection.target)}
                  icon="door"
                >
                  {connection.label}
                </LinkButton>
              ))}
              {relatedProject ? (
                <LinkButton href={projectHref(relatedProject.slug)} variant="secondary">
                  {`Read the ${relatedProject.title} study`}
                </LinkButton>
              ) : null}
            </div>
          </Container>
        </Section>
      ) : null}

      <CtaBand />
    </>
  );
}
