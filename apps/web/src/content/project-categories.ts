/**
 * Dependency-free category constants — safe to import from client islands
 * (no zod, no project data in the client bundle).
 */
export const PROJECT_CATEGORIES = ['residential', 'hospitality', 'commercial'] as const;
export type ProjectCategory = (typeof PROJECT_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<ProjectCategory, string> = {
  residential: 'Residential',
  hospitality: 'Hospitality',
  commercial: 'Commercial',
};

export function isProjectCategory(value: unknown): value is ProjectCategory {
  return typeof value === 'string' && (PROJECT_CATEGORIES as readonly string[]).includes(value);
}
