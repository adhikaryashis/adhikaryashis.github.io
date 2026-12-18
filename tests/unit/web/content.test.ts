import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { processSteps } from '@/content/process';
import { DISCIPLINE_LABELS, services, servicesByDiscipline } from '@/content/services';
import { materials } from '@/content/materials';
import {
  filterProjects,
  isProjectCategory,
  projectBySlug,
  projects,
  relatedProjects,
} from '@/content/projects';
import { defineProject, projectSchema, SERVICE_DISCIPLINES } from '@/content/schema';

const ENVIRONMENT_IDS = ['hero-portal', 'living-pavilion', 'dining-gallery', 'hospitality-lounge'];

describe('services', () => {
  it('has twelve services with unique slugs across all four disciplines', () => {
    expect(services).toHaveLength(12);
    expect(new Set(services.map((s) => s.slug)).size).toBe(12);
    for (const discipline of SERVICE_DISCIPLINES) {
      expect(services.some((s) => s.discipline === discipline)).toBe(true);
      expect(DISCIPLINE_LABELS[discipline].label).toBeTruthy();
    }
  });

  it('only references services and process steps that exist', () => {
    const slugs = new Set(services.map((s) => s.slug));
    const stepIds = new Set(processSteps.map((s) => s.id));
    for (const service of services) {
      for (const related of service.relatedServices) {
        expect(slugs.has(related), `${service.slug} → ${related}`).toBe(true);
        expect(related).not.toBe(service.slug);
      }
      for (const step of service.processSteps)
        expect(stepIds.has(step), `${service.slug} → ${step}`).toBe(true);
    }
  });

  it('groups by discipline without losing any service', () => {
    const grouped = servicesByDiscipline();
    expect(grouped.flatMap((g) => g.services)).toHaveLength(services.length);
  });

  it('makes no unconfirmed availability claims', () => {
    expect(services.every((s) => s.availability === 'to-be-confirmed')).toBe(true);
  });
});

describe('process', () => {
  it('has six sequentially indexed steps naming both AI and human roles', () => {
    expect(processSteps.map((s) => s.index)).toEqual(['01', '02', '03', '04', '05', '06']);
    for (const step of processSteps) {
      expect(step.aiRole.length).toBeGreaterThan(10);
      expect(step.humanRole.length).toBeGreaterThan(10);
    }
  });
});

describe('materials', () => {
  it('mirrors the 3D material library (ids, labels, swatches)', () => {
    const libraryPath = fileURLToPath(
      new URL('../../../assets/materials/library.json', import.meta.url),
    );
    const library = JSON.parse(readFileSync(libraryPath, 'utf8')) as Array<{
      id: string;
      label: string;
      swatch: string;
    }>;
    expect(materials.map((m) => m.id)).toEqual(library.map((m) => m.id));
    for (const entry of library) {
      const web = materials.find((m) => m.id === entry.id);
      expect(web?.label).toBe(entry.label);
      expect(web?.swatch.toLowerCase()).toBe(entry.swatch.toLowerCase());
    }
  });
});

describe('projects', () => {
  it('has six sample concepts, each honestly labelled', () => {
    expect(projects).toHaveLength(6);
    for (const project of projects) {
      expect(project.status).toBe('sample-concept');
      expect(project.clientConsent).toBeNull();
      expect(project.location).toMatch(/not a real site/i);
    }
  });

  it('references only known materials and environments', () => {
    const materialIds = new Set(materials.map((m) => m.id));
    for (const project of projects) {
      for (const m of project.materials)
        expect(materialIds.has(m.materialId), `${project.slug}: ${m.materialId}`).toBe(true);
      if (project.environment) expect(ENVIRONMENT_IDS).toContain(project.environment);
    }
  });

  it('covers every category with unique slugs', () => {
    expect(new Set(projects.map((p) => p.slug)).size).toBe(projects.length);
    for (const category of ['residential', 'hospitality', 'commercial']) {
      expect(projects.some((p) => p.category === category)).toBe(true);
    }
  });

  it('rejects a completed project without client consent', () => {
    const base = projectBySlug('courtyard-residence');
    expect(base).toBeDefined();
    expect(() => defineProject({ ...base!, status: 'completed', clientConsent: null })).toThrow(
      /consent/i,
    );
    expect(
      projectSchema.safeParse({ ...base!, status: 'completed', clientConsent: 'CONSENT-001' })
        .success,
    ).toBe(true);
  });

  it('filters by category and validates category input', () => {
    expect(filterProjects(projects, null)).toHaveLength(projects.length);
    expect(filterProjects(projects, 'residential').every((p) => p.category === 'residential')).toBe(
      true,
    );
    expect(isProjectCategory('hospitality')).toBe(true);
    expect(isProjectCategory('villa')).toBe(false);
    expect(isProjectCategory(undefined)).toBe(false);
  });

  it('ranks related projects by category first and never includes itself', () => {
    const project = projectBySlug('courtyard-residence')!;
    const related = relatedProjects(project);
    expect(related).toHaveLength(3);
    expect(related.map((p) => p.slug)).not.toContain(project.slug);
    expect(related[0]?.category).toBe('residential');
  });
});
