import { readFileSync } from 'node:fs';
import { MeshBasicMaterial, type Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { viewerEnvironment } from '@/content/environment-viewer';
import { galleryEnvironments, publishedEnvironment } from '@/content/environments';
import {
  BUILDERS,
  Parts,
  boxProjectUvs,
  buildEnvironment,
  wallPanels,
} from '@/features/gallery/viewer/procedural';

const material = new MeshBasicMaterial();

describe('gallery viewer data', () => {
  it.each(galleryEnvironments.map((environment) => [environment.id, environment] as const))(
    '%s: carries a layout, every finish it can show, and a model only when published',
    (_id, environment) => {
      const viewer = viewerEnvironment(environment);
      expect(viewer.layout.shell).not.toBeNull();
      expect(viewer.layout.items.length).toBeGreaterThan(10);
      // Only approved, published environments reference a GLB (light tier first when present).
      if (publishedEnvironment(environment.id)) {
        expect(viewer.glb?.balanced.url).toMatch(/\.glb$/);
        expect(viewer.lightmaps.length).toBeGreaterThan(0);
      } else {
        expect(viewer.glb).toBeNull();
      }
      const available = new Set(viewer.materials.map((entry) => entry.id));
      for (const slot of viewer.materialSlots) {
        for (const option of slot.options)
          expect(available, `${slot.id}:${option}`).toContain(option);
      }
      for (const alternative of viewer.alternatives) {
        for (const id of Object.values(alternative.materials)) expect(available).toContain(id);
      }
    },
  );
});

describe('procedural environment builder', () => {
  it('implements every furniture template the Blender builder knows', () => {
    const source = readFileSync('automation/blender/studio_bpy/furniture.py', 'utf8');
    const block = source.slice(source.indexOf('BUILDERS: dict'), source.indexOf('LIGHT_GROUPS'));
    const kinds = [...block.matchAll(/"([a-z-]+)":/g)].map((match) => match[1]);
    expect(kinds.length).toBeGreaterThan(20);
    for (const kind of kinds) expect(Object.keys(BUILDERS), kind).toContain(kind);
  });

  it.each(galleryEnvironments.map((environment) => [environment.id, environment] as const))(
    '%s: builds every item, merged per material, with practical lights',
    (_id, environment) => {
      const viewer = viewerEnvironment(environment);
      const slots = new Set<string>();
      const built = buildEnvironment(
        viewer.layout,
        viewer.dimensions,
        viewer.layers.map((layer) => layer.id),
        (slot) => {
          slots.add(slot);
          return material;
        },
        true,
      );
      const names = new Set<string>();
      built.root.traverse((node) => names.add(node.name));
      for (const item of viewer.layout.items) expect(names, item.id).toContain(item.id);
      // Every mesh has geometry with box-projected UVs.
      built.root.traverse((node) => {
        const mesh = node as Mesh;
        if (!mesh.isMesh) return;
        expect(mesh.geometry.getAttribute('position').count).toBeGreaterThan(0);
        expect(mesh.geometry.getAttribute('uv').count).toBe(
          mesh.geometry.getAttribute('position').count,
        );
      });
      expect(slots).toContain('glass');
      expect(built.lights.length).toBeGreaterThan(0);
      for (const light of built.lights) {
        expect(light.position[1]).toBeGreaterThan(0);
        expect(light.position[1]).toBeLessThanOrEqual(viewer.dimensions.height);
      }
      expect([...built.layers.keys()]).toEqual(
        expect.arrayContaining(viewer.layers.map((layer) => layer.id)),
      );
    },
  );
});

describe('wall panels', () => {
  it('leaves exact holes for windows and doors', () => {
    const panels = wallPanels(9.5, 3.4, [
      { wall: 'north', type: 'window', center: 0, width: 4, sill: 0.6, head: 3, panes: 2 },
      { wall: 'north', type: 'door', center: 3.5, width: 1, sill: 0, head: 2.7, panes: 1 },
    ]);
    const area = panels.reduce((sum, p) => sum + (p.u1 - p.u0) * (p.v1 - p.v0), 0);
    expect(area).toBeCloseTo(9.5 * 3.4 - 4 * 2.4 - 1 * 2.7, 6);
    // No panel overlaps an opening.
    for (const p of panels) {
      const inWindow = p.u0 < 2 && p.u1 > -2 && p.v0 < 3 && p.v1 > 0.6;
      expect(inWindow).toBe(false);
    }
  });
});

describe('box-projected UVs', () => {
  it('maps metres to UV units on every face orientation', () => {
    const parts = new Parts();
    parts.box('floor', [2, 3, 1], [0, 0, 0.5]);
    const geometry = parts.bySlot.get('floor')?.[0];
    expect(geometry).toBeDefined();
    if (!geometry) return;
    boxProjectUvs(geometry);
    const uv = geometry.getAttribute('uv');
    let maxU = -Infinity;
    let minU = Infinity;
    for (let i = 0; i < uv.count; i += 1) {
      maxU = Math.max(maxU, uv.getX(i));
      minU = Math.min(minU, uv.getX(i));
    }
    // Width 2 m (x) or depth 3 m (z) spans in metres, never 0..1 per face.
    expect(maxU - minU).toBeGreaterThanOrEqual(2 - 1e-6);
  });
});
