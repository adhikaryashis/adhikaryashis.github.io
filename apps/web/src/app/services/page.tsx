import Link from 'next/link';
import { DISCIPLINE_LABELS, servicesByDiscipline } from '@/content/services';
import { CtaBand, PageIntro } from '@/design-system/components/PageParts';
import { Container, Section } from '@/design-system/primitives/Layout';
import { Accent, Body, Eyebrow, Heading } from '@/design-system/primitives/Typography';
import { Drawing } from '@/design-system/visuals/Drawing';
import { Icon } from '@/design-system/icons/Icon';
import styles from '@/features/services/services.module.css';
import { serviceHref } from '@/lib/routes';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'Services',
  description:
    'Interior architecture, interior design, planning, 3D visualization and turnkey execution — twelve services, one accountable studio.',
  path: '/services',
});

export default function ServicesPage() {
  const groups = servicesByDiscipline();
  return (
    <>
      <PageIntro
        eyebrow="Services"
        index="02"
        title={
          <>
            From the first sketch to the <Accent>last detail</Accent>.
          </>
        }
        lead="Twelve services across four disciplines. Take one, or let us carry the whole project from planning to handover."
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Services' }]}
      >
        <nav aria-label="Disciplines" className={styles.jumpNav}>
          <ul>
            {groups.map(({ discipline }, i) => (
              <li key={discipline}>
                <a href={`#${discipline}`}>
                  <span className={styles.jumpIndex}>{String(i + 1).padStart(2, '0')}</span>
                  {DISCIPLINE_LABELS[discipline].label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </PageIntro>

      {groups.map(({ discipline, services }, groupIndex) => (
        <Section
          key={discipline}
          id={discipline}
          labelledBy={`${discipline}-heading`}
          rule={groupIndex > 0}
          tone={groupIndex % 2 ? 'sunken' : 'canvas'}
        >
          <Container className={styles.discipline}>
            <div className={styles.disciplineHead}>
              <Eyebrow index={String(groupIndex + 1).padStart(2, '0')}>Discipline</Eyebrow>
              <Heading level={2} id={`${discipline}-heading`}>
                {DISCIPLINE_LABELS[discipline].label}
              </Heading>
              <Body>{DISCIPLINE_LABELS[discipline].description}</Body>
            </div>
            <ul className={styles.serviceList}>
              {services.map((service) => (
                <li key={service.slug} className={styles.serviceItem}>
                  <div className={styles.serviceDrawing}>
                    <Drawing motif={service.illustration} seed={service.slug} grid={false} />
                  </div>
                  <div className={styles.serviceText}>
                    <Heading level={3} size="h4">
                      <Link href={serviceHref(service.slug)} className={styles.serviceLink}>
                        {service.title}
                      </Link>
                    </Heading>
                    <p className={styles.serviceSummary}>{service.summary}</p>
                  </div>
                  <Icon name="arrowRight" size={20} className={styles.serviceArrow} />
                </li>
              ))}
            </ul>
          </Container>
        </Section>
      ))}

      <CtaBand />
    </>
  );
}
