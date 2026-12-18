import { PROJECT_CATEGORIES, type ProjectCategory } from '../project-categories';
import type { Project } from '../schema';
import atriumHotelLobby from './atrium-hotel-lobby';
import courtyardResidence from './courtyard-residence';
import galleryBoutique from './gallery-boutique';
import hillsideRetreat from './hillside-retreat';
import listeningBar from './listening-bar';
import studioWorkplace from './studio-workplace';

/**
 * All projects, in display order. To add one: create `<slug>.ts` with
 * `defineProject()`, import it here, and run `npm run images` for its media.
 */
export const projects: readonly Project[] = [
  courtyardResidence,
  hillsideRetreat,
  atriumHotelLobby,
  listeningBar,
  studioWorkplace,
  galleryBoutique,
];

export { CATEGORY_LABELS, isProjectCategory } from '../project-categories';

export function projectBySlug(slug: string): Project | undefined {
  return projects.find((project) => project.slug === slug);
}

export function featuredProjects(): Project[] {
  return projects.filter((project) => project.featured);
}

/** Pure filter used by both the server-rendered list and the client filter island. */
export function filterProjects<T extends Pick<Project, 'category'>>(
  list: readonly T[],
  category: ProjectCategory | null,
): T[] {
  return category ? list.filter((project) => project.category === category) : [...list];
}

/**
 * Related projects: same category first, then projects sharing materials,
 * excluding the project itself. Deterministic for static builds.
 */
export function relatedProjects(project: Project, limit = 3): Project[] {
  const materialIds = new Set(project.materials.map((material) => material.materialId));
  return projects
    .filter((candidate) => candidate.slug !== project.slug)
    .map((candidate) => ({
      candidate,
      score:
        (candidate.category === project.category ? 10 : 0) +
        candidate.materials.filter((material) => materialIds.has(material.materialId)).length,
    }))
    .sort(
      (a, b) => b.score - a.score || projects.indexOf(a.candidate) - projects.indexOf(b.candidate),
    )
    .slice(0, limit)
    .map(({ candidate }) => candidate);
}

/** Number of projects in each category, for filter labels. */
export function projectCategoryCounts(): Record<ProjectCategory, number> {
  return PROJECT_CATEGORIES.reduce(
    (counts, category) => ({
      ...counts,
      [category]: projects.filter((p) => p.category === category).length,
    }),
    {} as Record<ProjectCategory, number>,
  );
}
