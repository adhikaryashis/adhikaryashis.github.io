import { Suspense } from 'react';
import { CATEGORY_LABELS, PROJECT_CATEGORIES } from '@/content/project-categories';
import { projectCategoryCounts, projects } from '@/content/projects';
import { CtaBand, PageIntro } from '@/design-system/components/PageParts';
import { Container, Section } from '@/design-system/primitives/Layout';
import { Accent } from '@/design-system/primitives/Typography';
import { ProjectCard } from '@/features/projects/ProjectCard';
import {
  ProjectFilter,
  ProjectFilterFallback,
  type FilterOption,
} from '@/features/projects/ProjectFilter';
import styles from '@/features/projects/projects.module.css';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'Projects',
  description:
    'Sample concept studies across residential, hospitality and commercial interiors — design narratives, materials and decisions.',
  path: '/projects',
});

const GRID_ID = 'project-grid';

export default function ProjectsPage() {
  const counts = projectCategoryCounts();
  const options: FilterOption[] = [
    { value: null, label: 'All', count: projects.length },
    ...PROJECT_CATEGORIES.map((category) => ({
      value: category,
      label: CATEGORY_LABELS[category],
      count: counts[category],
    })),
  ];

  return (
    <>
      <PageIntro
        eyebrow="Projects"
        index="03"
        title={
          <>
            Studies in <Accent>space</Accent>, light and material.
          </>
        }
        lead="Each project here is a sample concept study created by the studio to show how we think — not completed client work. Real projects will appear with permission."
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Projects' }]}
      />
      <Section spacing="tight" labelledBy="projects-heading">
        <Container>
          <h2 id="projects-heading" className="visually-hidden">
            All projects
          </h2>
          <Suspense fallback={<ProjectFilterFallback options={options} total={projects.length} />}>
            <ProjectFilter gridId={GRID_ID} options={options} total={projects.length} />
          </Suspense>
          <div id={GRID_ID} className={styles.grid}>
            {projects.map((project) => (
              <ProjectCard key={project.slug} project={project} />
            ))}
          </div>
        </Container>
      </Section>
      <CtaBand />
    </>
  );
}
