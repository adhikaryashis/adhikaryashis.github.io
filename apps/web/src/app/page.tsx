import Link from 'next/link';
import { brand, isPlaceholder } from '@/brand';
import { introduction, philosophy, pillars } from '@/content/approach';
import { environmentById, environmentPalette, galleryEnvironments } from '@/content/environments';
import { processSteps } from '@/content/process';
import { featuredProjects } from '@/content/projects';
import { DISCIPLINE_LABELS, servicesByDiscipline } from '@/content/services';
import { CtaBand, SampleBadge, SectionHeading } from '@/design-system/components/PageParts';
import { Visual } from '@/design-system/components/Visual';
import { LinkButton } from '@/design-system/primitives/Button';
import { Container, Section } from '@/design-system/primitives/Layout';
import { Accent, Body, Eyebrow, Heading, Lead } from '@/design-system/primitives/Typography';
import { RoomAnatomy } from '@/features/gallery/EnvironmentParts';
import { BlueprintPlan } from '@/features/home/BlueprintPlan';
import { BlueprintStage } from '@/features/home/BlueprintStage';
import { HeroPortal } from '@/features/home/HeroPortal';
import { PortalPoster } from '@/features/home/PortalPoster';
import styles from '@/features/home/home.module.css';
import { ProjectCard } from '@/features/projects/ProjectCard';
import { environmentHref, serviceHref } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo';
import { DepthLayer, DepthStage } from '@/motion/DepthStage';
import { SmoothScroll } from '@/motion/SmoothScroll';
import { SplitHeadline } from '@/motion/SplitHeadline';
import { DrawPath } from '@/motion/svg/DrawPath';
import { MorphShape } from '@/motion/svg/MorphShape';

export const metadata = pageMetadata({
  title: brand.identity.name,
  description: brand.identity.descriptor,
  path: '/',
});

export default function HomePage() {
  const featured = featuredProjects();
  const [lead, ...rest] = featured;
  const anatomy = environmentById('living-pavilion');
  const blueprintProject = featured[0];

  return (
    <>
      {/* Lenis smooth scrolling: home only, fine pointer only, never with reduced motion. */}
      <SmoothScroll />

      {/* ── Hero: architectural portal ─────────────────────────────── */}
      <section className={styles.hero} aria-labelledby="hero-title">
        <DepthStage anchor="top" range={260} className={styles.heroStage}>
          <DepthLayer depth={0.45} className={styles.heroMedia}>
            <HeroPortal>
              <PortalPoster />
            </HeroPortal>
          </DepthLayer>
        </DepthStage>
        <Container className={styles.heroContent}>
          <p className={styles.heroTagline}>
            {isPlaceholder(brand.identity.tagline) ? (
              <span className={styles.placeholder}>{brand.identity.tagline}</span>
            ) : (
              brand.identity.tagline
            )}
          </p>
          <SplitHeadline>
            <Heading level={1} size="display" id="hero-title" className={styles.heroTitle}>
              Spaces, <Accent>considered</Accent> from structure to surface.
            </Heading>
          </SplitHeadline>
          <p className={styles.heroDescriptor}>{brand.identity.descriptor}</p>
          <div className={styles.heroActions}>
            <LinkButton href="/contact">Start a project</LinkButton>
            <LinkButton href="/projects" variant="secondary" icon={null}>
              Explore the work
            </LinkButton>
          </div>
        </Container>
        <p className={styles.heroScale} aria-hidden="true">
          <span>Scale 1:50</span>
          <span className={styles.heroScaleBar} />
          <span>Portal study</span>
        </p>
      </section>

      {/* ── Introduction ─────────────────────────────────────────────── */}
      <Section labelledBy="intro-heading">
        <Container className={styles.intro}>
          <Eyebrow index="01">{introduction.eyebrow}</Eyebrow>
          <div className={styles.introBody}>
            <Heading level={2} id="intro-heading" className={styles.introHeading}>
              {introduction.heading}
            </Heading>
            <Lead>{introduction.body[1]}</Lead>
          </div>
          <ol className={styles.pillars}>
            {pillars.map((pillar) => (
              <li key={pillar.id} data-reveal="">
                <span className={styles.pillarIndex}>{pillar.index}</span>
                <span className={styles.pillarTitle}>{pillar.title}</span>
              </li>
            ))}
          </ol>
        </Container>
      </Section>

      {/* ── Featured projects ────────────────────────────────────────── */}
      <Section labelledBy="featured-heading" tone="sunken">
        <Container>
          <SectionHeading
            id="featured-heading"
            eyebrow="Selected studies"
            index="02"
            title={
              <>
                Concepts in <Accent>stone, timber</Accent> and light.
              </>
            }
            lead="Sample concept studies that show how we approach different kinds of space."
            action={
              <LinkButton href="/projects" variant="secondary">
                All projects
              </LinkButton>
            }
          />
          <DepthStage className={styles.featured}>
            {lead ? (
              <ProjectCard project={lead} size="large" className={styles.featuredLead} />
            ) : null}
            <DepthLayer depth={-0.35} className={styles.featuredStack}>
              {rest.map((project) => (
                <ProjectCard key={project.slug} project={project} />
              ))}
            </DepthLayer>
          </DepthStage>
        </Container>
      </Section>

      {/* ── Blueprint to reality ─────────────────────────────────────── */}
      {blueprintProject ? (
        <Section labelledBy="blueprint-heading">
          <Container>
            <SectionHeading
              id="blueprint-heading"
              eyebrow="Blueprint to reality"
              index="03"
              title={
                <>
                  Every room begins as a <Accent>line</Accent>.
                </>
              }
              lead="Plans are drawn, tested in three dimensions and resolved into materials and light — before anything is built."
            />
            <svg
              className={styles.lineToArch}
              viewBox="0 0 160 100"
              aria-hidden="true"
              focusable="false"
            >
              <DrawPath d="M8 92H152" className={styles.lineToArchGround} />
              <MorphShape
                from="M44 92H80H116"
                to="M44 92V52A36 36 0 0 1 116 52V92"
                className={styles.lineToArchShape}
              />
            </svg>
            <BlueprintStage
              plan={<BlueprintPlan />}
              reality={
                <Visual
                  imageKey={blueprintProject.heroImage}
                  alt={blueprintProject.heroAlt}
                  palette={blueprintProject.palette}
                  ratio="16/10"
                  sizes="(min-width: 64rem) 60vw, 100vw"
                />
              }
            />
          </Container>
        </Section>
      ) : null}

      {/* ── Philosophy ───────────────────────────────────────────────── */}
      <Section labelledBy="philosophy-heading" tone="sunken">
        <Container className={styles.philosophy}>
          <div className={styles.philosophyHead}>
            <Eyebrow index="04">{philosophy.eyebrow}</Eyebrow>
            <Heading level={2} id="philosophy-heading">
              {philosophy.heading}
            </Heading>
            <LinkButton href="/about" variant="quiet">
              Read our approach
            </LinkButton>
          </div>
          <div className={styles.philosophyColumns}>
            {[philosophy.ai, philosophy.human].map((column) => (
              <div key={column.label} className={styles.philosophyColumn}>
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

      {/* ── Services overview ────────────────────────────────────────── */}
      <Section labelledBy="services-heading">
        <Container>
          <SectionHeading
            id="services-heading"
            eyebrow="Services"
            index="05"
            title="Four disciplines, one team."
            action={
              <LinkButton href="/services" variant="secondary">
                All services
              </LinkButton>
            }
          />
          <div className={styles.disciplines}>
            {servicesByDiscipline().map(({ discipline, services }, i) => (
              <div key={discipline} className={styles.disciplineColumn}>
                <p className={styles.disciplineIndex}>{String(i + 1).padStart(2, '0')}</p>
                <Heading level={3} size="h4">
                  {DISCIPLINE_LABELS[discipline].label}
                </Heading>
                <Body>{DISCIPLINE_LABELS[discipline].description}</Body>
                <ul>
                  {services.map((service) => (
                    <li key={service.slug}>
                      <Link href={serviceHref(service.slug)} prefetch={false}>
                        {service.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Container>
      </Section>

      {/* ── Anatomy of a room ────────────────────────────────────────── */}
      {anatomy ? (
        <Section labelledBy="anatomy-heading" tone="sunken">
          <Container className={styles.anatomy}>
            <div className={styles.anatomyText}>
              <Eyebrow index="06">Anatomy of a room</Eyebrow>
              <Heading level={2} id="anatomy-heading">
                Seven layers, <Accent>one</Accent> space.
              </Heading>
              <Body>
                Floor, structure, wall finishes, furniture, objects, lighting and ceiling — each
                designed and specified on its own, then coordinated so the whole reads as one. In
                the virtual gallery you can pull a room apart and see how it is made.
              </Body>
              <LinkButton href={environmentHref(anatomy.id)} icon="layers">
                Explore the {anatomy.title.toLowerCase()}
              </LinkButton>
            </div>
            <RoomAnatomy environment={anatomy} />
          </Container>
        </Section>
      ) : null}

      {/* ── Process ──────────────────────────────────────────────────── */}
      <Section labelledBy="process-heading">
        <Container>
          <SectionHeading
            id="process-heading"
            eyebrow="Process"
            index="07"
            title="From first conversation to handover."
          />
          <ol className={styles.process}>
            {processSteps.map((step) => (
              <li key={step.id} className={styles.processStep} data-reveal="">
                <span className={styles.processIndex}>{step.index}</span>
                <Heading level={3} size="h5">
                  {step.title}
                </Heading>
                <p className={styles.processSummary}>{step.summary}</p>
              </li>
            ))}
          </ol>
        </Container>
      </Section>

      {/* ── Virtual gallery teaser ───────────────────────────────────── */}
      <Section labelledBy="gallery-heading" tone="sunken">
        <Container>
          <SectionHeading
            id="gallery-heading"
            eyebrow="Virtual Design Gallery"
            index="08"
            title={
              <>
                Rooms you can <Accent>walk into</Accent>.
              </>
            }
            lead="Change finishes, follow the light from morning to night and move between connected spaces."
            action={
              <LinkButton href="/gallery" icon="cube">
                Enter the gallery
              </LinkButton>
            }
          />
          <ul className={styles.galleryTeaser}>
            {galleryEnvironments.map((environment) => (
              <li key={environment.id}>
                <Link
                  href={environmentHref(environment.id)}
                  className={styles.galleryTeaserLink}
                  prefetch={false}
                >
                  <Visual
                    imageKey={`environments/${environment.id}/poster`}
                    alt=""
                    palette={environmentPalette(environment)}
                    ratio="4/5"
                    sizes="(min-width: 64rem) 33vw, 100vw"
                  />
                  <span className={styles.galleryTeaserTitle}>{environment.title}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className={styles.galleryNote}>
            <SampleBadge /> All environments are sample concepts created by the studio.
          </p>
        </Container>
      </Section>

      <CtaBand />
    </>
  );
}
