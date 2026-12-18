import { describe, expect, it } from 'vitest';
import { blueprintPlan, buildBlueprintRoom, type Box } from '@/features/home/logic/blueprint';

const overlaps = (a: Box, b: Box) =>
  a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1 && a.y0 < b.y1 && b.y0 < a.y1;

describe('buildBlueprintRoom', () => {
  const room = buildBlueprintRoom();

  it('wall solids never overlap one another (no z-fighting when extruded)', () => {
    room.walls.forEach((a, i) => {
      room.walls.slice(i + 1).forEach((b) => expect(overlaps(a, b)).toBe(false));
    });
  });

  it('keeps every wall within the room height and every box non-degenerate', () => {
    for (const box of [...room.walls, ...room.furniture]) {
      expect(box.x1).toBeGreaterThan(box.x0);
      expect(box.z1).toBeGreaterThan(box.z0);
      expect(box.y1).toBeGreaterThan(box.y0);
      expect(box.y1).toBeLessThanOrEqual(room.height);
    }
  });

  it('places all furniture inside the room and clear of the door swing', () => {
    const { hingeX, hingeZ, width } = room.door;
    for (const item of room.furniture) {
      expect(item.x0).toBeGreaterThanOrEqual(-room.width / 2);
      expect(item.x1).toBeLessThanOrEqual(room.width / 2);
      expect(item.z0).toBeGreaterThanOrEqual(-room.depth / 2);
      expect(item.z1).toBeLessThanOrEqual(room.depth / 2);
      // Nearest point of the item to the hinge is outside the swing radius.
      const nx = Math.max(item.x0, Math.min(hingeX, item.x1));
      const nz = Math.max(item.z0, Math.min(hingeZ, item.z1));
      expect(Math.hypot(nx - hingeX, nz - hingeZ)).toBeGreaterThan(width);
    }
  });

  it('leaves the door opening clear from the floor to the door head', () => {
    const { hingeX, width } = room.door;
    const doorway: Box = {
      x0: hingeX + 0.01,
      x1: hingeX + width - 0.01,
      z0: room.depth / 2,
      z1: room.depth / 2 + room.wall,
      y0: 0,
      y1: 2,
    };
    for (const wall of room.walls) expect(overlaps(wall, doorway)).toBe(false);
  });
});

describe('blueprintPlan', () => {
  const room = buildBlueprintRoom();
  const plan = blueprintPlan(room);

  it('draws only the full-height wall solids heavy (cut plane above the sills)', () => {
    const fullHeight = room.walls.filter((w) => w.y0 === 0 && w.y1 === room.height).length;
    expect(plan.paths.filter((p) => p.weight === 'heavy')).toHaveLength(fullHeight);
  });

  it('includes glazing for each window, the door leaf and swing, and every furniture outline', () => {
    expect(plan.paths.filter((p) => p.weight === 'medium')).toHaveLength(room.windows.length + 1);
    expect(plan.paths.filter((p) => p.weight === 'accent')).toHaveLength(1);
    expect(plan.paths.find((p) => p.weight === 'accent')?.d).toMatch(/A36 36 0 0 1/);
    const furnitureLines = room.furniture.reduce((n, f) => n + 1 + (f.details?.length ?? 0), 0);
    expect(plan.paths.filter((p) => p.weight === 'light')).toHaveLength(furnitureLines + 1);
  });

  it('fits inside its 16:10 view box and labels the overall width', () => {
    expect(plan.viewBox).toBe('0 0 400 250');
    const numbers = plan.paths.flatMap((p) => p.d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? []);
    expect(Math.min(...numbers)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...numbers)).toBeLessThanOrEqual(400);
    expect(plan.dimension.text).toBe('6.40 m');
  });
});
