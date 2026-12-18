import { brand, isPlaceholder } from '@/brand';
import { expertise, introduction, philosophy, pillars, qualityStandards } from '@/content/approach';
import { processSteps } from '@/content/process';
import { CtaBand, PageIntro } from '@/design-system/components/PageParts';
import { Container, Section } from '@/design-system/primitives/Layout';
import { Accent, Body, Eyebrow, Heading, Lead } from '@/design-system/primitives/Typography';
import { Drawing } from '@/design-system/visuals/Drawing';
import styles from '@/features/about/about.module.css';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'Approach',
  description:
    'How the studio works: architectural thinking, AI-assisted exploration, designer judgment and accountable execution.',
  path: '/about',
});

function BrandValue({ value }: { value: string }) {
  return isPlaceholder(value) ? <span className={styles.placeholder}>{value}</span> : <>{value}</>;
}

export default function AboutPage() {
  return (
    <>
      <PageIntro
        eyebrow="Approach"
        index="01"
        title={
          <>
            Architecture first. <Accent>Intelligence</Accent> throughout.
          </>
        }
        lead={introduction.body[0]}
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Approach' }]}
        aside={
          <div className={styles.introDrawing}>
            <Drawing
              motif="axonometric"
              seed="about-intro"
              label="Axonometric drawing of a room shell with a raised ceiling plane."
            />
          </div>
        }
      />

      {/* ── The studio ─────────────────────────────────────────────── */}
      <Section labelledBy="studio-heading">
        <Container className={styles.split}>
          <Eyebrow index="01">{introduction.eyebrow}</Eyebrow>
          <div className={styles.splitMain}>
            <Heading level={2} id="studio-heading" size="h2">
              {introduction.heading}
            </Heading>
            {introduction.body.slice(1).map((paragraph) => (
              <Lead key={paragraph.slice(0, 20)}>{paragraph}</Lead>
            ))}
          </div>
        </Container>
      </Section>

      {/* ── Pillars ────────────────────────────────────────────────── */}
      <Section labelledBy="pillars-heading" tone="sunken">
        <Container>
          <Eyebrow index="02">How we work</Eyebrow>
          <Heading level={2} id="pillars-heading" className={styles.sectionTitle}>
            Four commitments
          </Heading>
          <ol className={styles.pillars}>
            {pillars.map((pillar) => (
              <li key={pillar.id} className={styles.pillar} data-reveal="">
                <span className={styles.pillarIndex} aria-hidden="true">
                  {pillar.index}
                </span>
                <Heading level={3} size="h4">
                  {pillar.title}
                </Heading>
                <Body>{pillar.body}</Body>
              </li>
            ))}
          </ol>
        </Container>
      </Section>

      {/* ── Philosophy: AI vs designers ───────────────────────────── */}
      <Section labelledBy="philosophy-heading">
        <Container>
          <Eyebrow index="03">{philosophy.eyebrow}</Eyebrow>
          <Heading level={2} id="philosophy-heading" className={styles.sectionTitle}>
            {philosophy.heading}
          </Heading>
          <div className={styles.compare}>
            {[philosophy.ai, philosophy.human].map((column, i) => (
              <div
                key={column.label}
                className={styles.compareColumn}
                data-side={i === 0 ? 'ai' : 'human'}
              >
                <Heading level={3} size="h5">
                  {column.label}
                </Heading>
                <ul>
                  {column.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Container>
      </Section>

      {/* ── Process ────────────────────────────────────────────────── */}
      <Section labelledBy="process-heading" tone="sunken">
        <Container>
          <Eyebrow index="04">Process</Eyebrow>
          <Heading level={2} id="process-heading" className={styles.sectionTitle}>
            Six steps, one accountable team
          </Heading>
          <ol className={styles.process}>
            {processSteps.map((step) => (
              <li key={step.id} className={styles.processStep}>
                <span className={styles.processIndex} aria-hidden="true">
                  {step.index}
                </span>
                <div className={styles.processBody}>
                  <Heading level={3} size="h4">
                    {step.title}
                  </Heading>
                  <Body>{step.summary}</Body>
                  <dl className={styles.roles}>
                    <div>
                      <dt>AI assists</dt>
                      <dd>{step.aiRole}</dd>
                    </div>
                    <div>
                      <dt>Designers decide</dt>
                      <dd>{step.humanRole}</dd>
                    </div>
                  </dl>
                </div>
              </li>
            ))}
          </ol>
        </Container>
      </Section>

      {/* ── Expertise & standards ─────────────────────────────────── */}
      <Section labelledBy="expertise-heading">
        <Container className={styles.twoCol}>
          <div>
            <Eyebrow index="05">Expertise</Eyebrow>
            <Heading level={2} id="expertise-heading" size="h3" className={styles.colHeading}>
              What we design
            </Heading>
            <ul className={styles.expertise}>
              {expertise.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div>
            <Eyebrow index="06">Standards</Eyebrow>
            <Heading level={2} size="h3" className={styles.colHeading}>
              Quality and execution
            </Heading>
            <ol className={styles.standards}>
              {qualityStandards.map((standard) => (
                <li key={standard.id}>
                  <span className={styles.pillarIndex} aria-hidden="true">
                    {standard.index}
                  </span>
                  <div>
                    <Heading level={3} size="h5">
                      {standard.title}
                    </Heading>
                    <Body>{standard.body}</Body>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </Container>
      </Section>

      {/* ── Mission / vision / values (brand config) ──────────────── */}
      <Section labelledBy="values-heading" tone="sunken">
        <Container>
          <Eyebrow index="07">The studio</Eyebrow>
          <Heading level={2} id="values-heading" className={styles.sectionTitle}>
            Mission, vision and values
          </Heading>
          <dl className={styles.statements}>
            <div>
              <dt>Mission</dt>
              <dd>
                <BrandValue value={brand.identity.mission} />
              </dd>
            </div>
            <div>
              <dt>Vision</dt>
              <dd>
                <BrandValue value={brand.identity.vision} />
              </dd>
            </div>
            <div>
              <dt>Values</dt>
              <dd>
                <ul>
                  {brand.identity.values.map((value) => (
                    <li key={value.title} className={styles.value}>
                      <strong>
                        <BrandValue value={value.title} />
                      </strong>
                      <span>
                        <BrandValue value={value.description} />
                      </span>
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          </dl>
        </Container>
      </Section>

      <CtaBand />
    </>
  );
}
