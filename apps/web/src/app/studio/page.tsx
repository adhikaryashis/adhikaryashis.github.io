import { renderMaterials } from '@/content/material-library';
import { CtaBand, PageIntro } from '@/design-system/components/PageParts';
import { Container, Section } from '@/design-system/primitives/Layout';
import { Accent, Body, Eyebrow, Heading } from '@/design-system/primitives/Typography';
import { StudioIsland } from '@/features/studio/StudioIsland';
import styles from '@/features/studio/studio.module.css';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'Custom Studio — plan your room in 3D',
  description:
    'Plan your own room in 3D, right in the browser: set the size, place furniture, choose finishes and lighting, then send the design to us with your enquiry. Free, no sign-up.',
  path: '/studio',
});

const STEPS = [
  {
    title: 'Shape the room',
    body: 'Set the width, depth and ceiling height, then pick the floor, the walls and the light: morning to night.',
  },
  {
    title: 'Furnish it',
    body: 'Add sofas, tables, storage, beds, lamps and rugs. Drag them into place, turn them, and try different finishes.',
  },
  {
    title: 'Send it to us',
    body: 'Attach the design to an enquiry. We see the dimensions, every piece and every finish, and reply with how we would develop it.',
  },
];

export default function StudioPage() {
  return (
    <>
      <PageIntro
        eyebrow="Custom Studio"
        index="06"
        title={
          <>
            Plan your room. <Accent>Then talk to us.</Accent>
          </>
        }
        lead="A free 3D room planner that runs entirely in your browser. Sketch a layout with real dimensions, try finishes and light, and send it to us as the start of a project."
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Custom Studio' }]}
      />

      <section aria-label="Room planner" className={styles.appSection}>
        <Container className={styles.appContainer}>
          <StudioIsland materials={renderMaterials()} />
          <noscript>
            <p className={styles.noscript}>
              The Custom Studio needs JavaScript. You can still describe your room to us on the
              contact page.
            </p>
          </noscript>
        </Container>
      </section>

      <Section labelledBy="studio-how" rule>
        <Container>
          <Eyebrow index="01">How it works</Eyebrow>
          <Heading level={2} id="studio-how">
            From a rough layout to a real brief
          </Heading>
          <ol className={styles.steps}>
            {STEPS.map((step, i) => (
              <li key={step.title} className={styles.step}>
                <span className={styles.stepIndex}>{String(i + 1).padStart(2, '0')}</span>
                <Heading level={3} size="h4">
                  {step.title}
                </Heading>
                <Body>{step.body}</Body>
              </li>
            ))}
          </ol>
        </Container>
      </Section>

      <Section labelledBy="studio-notes" tone="sunken" spacing="tight">
        <Container className={styles.notes}>
          <Heading level={2} size="h4" id="studio-notes">
            Good to know
          </Heading>
          <ul role="list">
            <li>
              Furniture and finishes in the Custom Studio are illustrative types, not specific
              products. Our library is far larger: availability is confirmed for your project when
              we reply.
            </li>
            <li>
              The 3D gallery shows interiors we designed; the Custom Studio is your own sketchpad.
            </li>
            <li>
              Your design stays in your browser. Share links carry the design in the address itself,
              and nothing is uploaded.
            </li>
          </ul>
        </Container>
      </Section>

      <CtaBand
        title={
          <>
            Prefer to <Accent>talk it through</Accent>?
          </>
        }
        body="Skip the planner and tell us about your space. We will reply with how we would approach it."
        primary={{ href: '/contact', label: 'Start a project' }}
        secondary={{ href: '/gallery', label: 'Explore the 3D gallery' }}
      />
    </>
  );
}
