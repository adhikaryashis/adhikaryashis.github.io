import { z } from 'zod';
import { PROJECT_CATEGORIES } from './project-categories';

/**
 * Content contracts for the static site. All content is typed TypeScript data,
 * validated in unit tests and at build time — no CMS, no runtime fetching.
 */

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const text = z.string().trim().min(1);

export const SERVICE_DISCIPLINES = ['design', 'planning', 'visualization', 'execution'] as const;
export type ServiceDiscipline = (typeof SERVICE_DISCIPLINES)[number];

export const serviceSchema = z.object({
  slug,
  title: text,
  discipline: z.enum(SERVICE_DISCIPLINES),
  /** One-line summary for cards and meta descriptions (≤ 160 chars). */
  summary: text.max(160),
  intro: text,
  scope: z.array(text).min(3),
  deliverables: z.array(text).min(3),
  /** How the service sits inside the overall process. */
  processRole: text,
  /** Ids of process steps this service is active in. */
  processSteps: z.array(slug).min(1),
  relatedServices: z.array(slug),
  /** Illustration motif for the service page's SVG drawing. */
  illustration: z.enum([
    'section',
    'plan',
    'axonometric',
    'elevation',
    'detail',
    'perspective',
    'gantt',
    'material-board',
  ]),
  /** Availability is not confirmed by location until business details are supplied. */
  availability: z.enum(['to-be-confirmed', 'available']),
});
export type Service = z.infer<typeof serviceSchema>;

export const processStepSchema = z.object({
  id: slug,
  index: z.string().regex(/^\d{2}$/),
  title: text,
  summary: text,
  activities: z.array(text).min(2),
  outputs: z.array(text).min(1),
  /** Where AI-assisted exploration participates — and where human judgment decides. */
  aiRole: text,
  humanRole: text,
});
export type ProcessStep = z.infer<typeof processStepSchema>;

export { PROJECT_CATEGORIES, type ProjectCategory } from './project-categories';

export const projectMaterialSchema = z.object({
  materialId: slug,
  application: text,
});

export const projectSchema = z
  .object({
    slug,
    title: text,
    category: z.enum(PROJECT_CATEGORIES),
    typology: text,
    /**
     * "sample-concept": an illustrative study created by the studio — NOT client work.
     * "completed" requires a recorded client consent reference.
     */
    status: z.enum(['sample-concept', 'completed']),
    clientConsent: z.string().nullable(),
    location: text,
    area: text,
    summary: text.max(200),
    description: z.array(text).min(1),
    concept: text,
    objectives: z.array(text).min(2),
    approach: z.array(text).min(1),
    materials: z.array(projectMaterialSchema).min(2),
    decisions: z.array(z.object({ title: text, rationale: text })).min(2),
    specifications: z.array(z.object({ label: text, value: text })).min(3),
    /** Image keys from the image manifest (content-media). */
    heroImage: text,
    gallery: z.array(z.object({ image: text, caption: text, alt: text })).min(2),
    heroAlt: text,
    /** Interactive environment showing this concept, if one exists. */
    environment: slug.nullable(),
    featured: z.boolean(),
    palette: z
      .array(z.string().regex(/^#[0-9a-f]{6}$/i))
      .min(3)
      .max(6),
  })
  .superRefine((project, ctx) => {
    if (project.status === 'completed' && !project.clientConsent) {
      ctx.addIssue({
        code: 'custom',
        path: ['clientConsent'],
        message: 'Completed projects require a recorded client consent reference.',
      });
    }
  });
export type Project = z.infer<typeof projectSchema>;
export type ProjectInput = z.input<typeof projectSchema>;

export function defineProject(project: ProjectInput): Project {
  return projectSchema.parse(project);
}

export const materialCatalogEntrySchema = z.object({
  id: slug,
  label: text,
  category: z.enum(['stone', 'wood', 'metal', 'mineral', 'textile', 'plaster']),
  description: text,
  character: text,
  swatch: z.string().regex(/^#[0-9a-f]{6}$/i),
  /** Secondary tone for the generated swatch pattern. */
  vein: z.string().regex(/^#[0-9a-f]{6}$/i),
  pattern: z.enum(['veined', 'grain', 'brushed', 'speckle', 'weave', 'cloud']),
});
export type MaterialCatalogEntry = z.infer<typeof materialCatalogEntrySchema>;
