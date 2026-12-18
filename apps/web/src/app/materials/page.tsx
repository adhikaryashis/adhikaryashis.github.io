import Link from 'next/link';
import { materialsByFamily } from '@/content/materials';
import { projects } from '@/content/projects';
import { CtaBand, PageIntro, SampleBadge } from '@/design-system/components/PageParts';
import { Container, Section } from '@/design-system/primitives/Layout';
import { LinkButton } from '@/design-system/primitives/Button';
import { Accent, Body, Eyebrow, Heading } from '@/design-system/primitives/Typography';
import { MaterialSwatch } from '@/design-system/visuals/MaterialSwatch';
import styles from '@/features/materials/materials.module.css';
import { projectHref } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'Materials & textures',
  description:
    'A representative selection of the stones, timbers, plasters, textiles and metals we design with. The full library is far larger — availability is confirmed per project when you get in touch.',
  path: '/materials',
});

/** Sample projects that use each material, for "seen in" links. */
function usage(materialId: string) {
  return projects.filter((project) =>
    project.materials.some((entry) => entry.materialId === materialId),
  );
}

export default function MaterialsPage() {
  const groups = materialsByFamily();
  const total = groups.reduce((sum, group) => sum + group.materials.length, 0);
  return (
    <>
      <PageIntro
        eyebrow="Material library"
        index="04"
        title={
          <>
            Surfaces you can <Accent>feel</Accent> through the screen.
          </>
        }
        lead="Texture is where an interior becomes personal. These are the finishes that appear across our concept studies, 3D gallery and Custom Studio."
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Materials' }]}
      >
        <aside className={styles.notice} aria-labelledby="library-notice">
          <p className={styles.noticeEyebrow} id="library-notice">
            A small window into a much larger library
          </p>
          <Body>
            Shown here: {total} representative textures. Our working library spans a far wider range
            of stones, timbers, metals, textiles and finishes, sourced for each project.
            Availability, lead times and alternatives depend on your region and brief.{' '}
            <strong>Tell us what you have in mind when you get in touch</strong> and we will share
            exactly what is available for your space.
          </Body>
          <LinkButton href="/contact" variant="secondary">
            Ask about availability
          </LinkButton>
        </aside>
      </PageIntro>

      {groups.map(({ family, materials }, groupIndex) => (
        <Section
          key={family.id}
          id={family.id}
          labelledBy={`${family.id}-heading`}
          rule={groupIndex > 0}
          tone={groupIndex % 2 ? 'sunken' : 'canvas'}
          spacing="tight"
        >
          <Container className={styles.family}>
            <header className={styles.familyHead}>
              <Eyebrow index={String(groupIndex + 1).padStart(2, '0')}>Family</Eyebrow>
              <Heading level={2} id={`${family.id}-heading`}>
                {family.label}
              </Heading>
              <Body className={styles.familyDescription}>{family.description}</Body>
            </header>
            <ul role="list" className={styles.grid}>
              {materials.map((material) => {
                const seenIn = usage(material.id);
                return (
                  <li key={material.id} className={styles.card} data-reveal="">
                    <div className={styles.swatchFrame}>
                      <MaterialSwatch material={material} className={styles.swatch} />
                      <span className={styles.code} aria-hidden="true">
                        {material.id.toUpperCase().replace(/-/g, ' ')}
                      </span>
                    </div>
                    <div className={styles.cardText}>
                      <Heading level={3} size="h4">
                        {material.label}
                      </Heading>
                      <p className={styles.character}>{material.character}</p>
                      <Body className={styles.small}>{material.description}</Body>
                      {seenIn.length > 0 ? (
                        <p className={styles.seenIn}>
                          <span>Seen in</span>{' '}
                          {seenIn.map((project, i) => (
                            <span key={project.slug}>
                              {i > 0 ? ', ' : null}
                              <Link href={projectHref(project.slug)}>{project.title}</Link>
                            </span>
                          ))}
                        </p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Container>
        </Section>
      ))}

      <Section label="About these samples" spacing="tight" rule>
        <Container className={styles.disclosure}>
          <SampleBadge />
          <Body className={styles.small}>
            Swatches are rendered illustrations of each finish, not colour-accurate samples. Natural
            materials vary from batch to batch — physical samples are part of our material selection
            stage.
          </Body>
        </Container>
      </Section>

      <CtaBand
        title={
          <>
            Looking for a <Accent>specific</Accent> finish?
          </>
        }
        body="Describe the look, budget and where it will be used. We will come back with options that are actually available for your project."
        primary={{ href: '/contact', label: 'Ask about materials' }}
        secondary={{ href: '/studio', label: 'Try them in the Custom Studio' }}
      />
    </>
  );
}
