import { furniture } from './catalog';
import { customTextureIdOf } from './custom';
import { rectangleSize, roomArea, roomBounds, roomEdges, wallName } from './room';
import type { StudioDesign } from './state';

const m = (value: number, digits = 2) => `${value.toFixed(digits)} m`;

/**
 * Plain-text description of a design for the enquiry composer: room shape
 * (corners, wall lengths, curves), openings, finishes and pieces, grouped and
 * counted ("2 × Armchair — Upholstery: Wool bouclé; Legs: Natural oak").
 * The visitor's own files are listed by name and size; the files themselves
 * stay in their browser.
 */
export function summarizeDesign(
  design: StudioDesign,
  materialLabel: (id: string) => string,
  shareUrl?: string,
): string {
  const { room } = design;
  const label = (id: string) => {
    const custom = customTextureIdOf(id);
    return custom
      ? `${design.textureNames[custom] ?? 'Custom texture'} (own image texture)`
      : materialLabel(id);
  };
  const area = roomArea(room);
  const rectangle = rectangleSize(room);
  const edges = roomEdges(room);
  const lines = ['Custom Studio design'];
  if (rectangle) {
    lines.push(
      `Room: ${rectangle.width.toFixed(1)} × ${rectangle.depth.toFixed(1)} m rectangle, ${m(room.height)} ceiling (${area.toFixed(1)} m²)`,
    );
  } else {
    const bounds = roomBounds(room);
    const curved = edges.filter((edge) => edge.curved).length;
    lines.push(
      `Room: ${room.vertices.length}-cornered plan${curved ? ` with ${curved} curved wall${curved === 1 ? '' : 's'}` : ''}, about ${bounds.width.toFixed(1)} × ${bounds.depth.toFixed(1)} m overall, ${m(room.height)} ceiling (${area.toFixed(1)} m²)`,
    );
    lines.push(
      `Corners (x, z in metres from the plan centre, clockwise from the back): ${room.vertices
        .map((p) => `(${p.x.toFixed(2)}, ${p.z.toFixed(2)})`)
        .join(', ')}`,
    );
  }
  lines.push(
    `Walls: ${edges
      .map(
        (edge, index) =>
          `${index + 1}) ${m(edge.length)}${
            edge.curved
              ? ` curved, ${m(Math.abs(edge.bulge))} ${edge.bulge > 0 ? 'outward' : 'inward'}`
              : ''
          }`,
      )
      .join(' · ')}`,
  );
  if (room.openings.length > 0) {
    lines.push('Openings:');
    for (const opening of [...room.openings].sort((a, b) => a.edge - b.edge || a.t - b.t)) {
      const edge = edges[opening.edge];
      const from = edge ? opening.t * edge.length - opening.width / 2 : 0;
      lines.push(
        `- ${opening.kind === 'door' ? 'Door' : 'Window'} on ${wallName(opening.edge)}: ${opening.width.toFixed(2)} × ${opening.height.toFixed(2)} m${
          opening.kind === 'window' ? `, sill ${m(opening.sill)}` : ''
        }, ${m(from)} from the wall's start`,
      );
    }
  } else {
    lines.push('Openings: none');
  }
  lines.push(`Floor: ${label(design.floor)} · Walls: ${label(design.walls)}`);

  const groups = new Map<string, { label: string; count: number }>();
  let ownModels = 0;
  for (const item of design.items) {
    let key: string;
    if (item.custom) {
      ownModels += 1;
      const { name, width, depth, height } = item.custom;
      key = `${name} (own 3D model) — ${width.toFixed(2)} × ${depth.toFixed(2)} × ${height.toFixed(2)} m`;
    } else {
      const definition = furniture(item.type);
      if (!definition) continue;
      const finishes = definition.slots
        .map((slot) => `${slot.label}: ${label(item.materials[slot.id] ?? slot.default)}`)
        .join('; ');
      key = `${definition.label} — ${finishes}`;
    }
    const existing = groups.get(key);
    if (existing) existing.count += 1;
    else groups.set(key, { label: key, count: 1 });
  }
  if (groups.size > 0) {
    lines.push('Pieces:');
    for (const { label: text, count } of groups.values())
      lines.push(`- ${count > 1 ? `${count} × ` : ''}${text}`);
  } else {
    lines.push('Pieces: none yet');
  }
  const ownTextures = Object.keys(design.textureNames).length;
  if (ownModels > 0 || ownTextures > 0)
    lines.push(
      'Own textures and models are listed by name and size only: the files stay in my browser. I can send them separately.',
    );
  if (shareUrl) lines.push(`Open the design: ${shareUrl}`);
  return lines.join('\n');
}
