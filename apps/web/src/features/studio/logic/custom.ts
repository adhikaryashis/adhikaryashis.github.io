/**
 * Pure helpers for visitors' own files in the Custom Studio: image textures
 * and 3D models. The files themselves live only in the visitor's browser
 * (IndexedDB); designs refer to them by id, plus a name and size so a design
 * opened elsewhere can say what is missing and stand in a placeholder.
 */

export const CUSTOM_MATERIAL_PREFIX = 'custom:';
const ID_PATTERN = /^[a-z0-9]{6,32}$/;

export const CUSTOM_LIMITS = {
  /** All stored textures and models together. */
  totalBytes: 50 * 1024 * 1024,
  /** A single model file. */
  modelFileBytes: 20 * 1024 * 1024,
  /** A single image before it is downscaled. */
  imageFileBytes: 20 * 1024 * 1024,
  /** Longest side of a stored texture (px). */
  textureMaxSide: 1024,
  /** Triangles in one model. */
  triangles: 300_000,
  /** Largest footprint side (m) and height (m) of a placed model. */
  footprint: 12,
  height: 4,
  /** Smallest largest-dimension of a placed model (m). */
  minSize: 0.05,
} as const;

export const TEXTURE_LIMITS = {
  tile: { min: 0.1, max: 5, step: 0.05 },
  roughness: { min: 0, max: 1, step: 0.05 },
} as const;

export const NAME_MAX_LENGTH = 60;

export function isCustomId(id: unknown): id is string {
  return typeof id === 'string' && ID_PATTERN.test(id);
}

export function customMaterialId(id: string): string {
  return `${CUSTOM_MATERIAL_PREFIX}${id}`;
}

/** The texture id inside a `custom:<id>` material reference, or null. */
export function customTextureIdOf(material: unknown): string | null {
  if (typeof material !== 'string' || !material.startsWith(CUSTOM_MATERIAL_PREFIX)) return null;
  const id = material.slice(CUSTOM_MATERIAL_PREFIX.length);
  return isCustomId(id) ? id : null;
}

/** Random id from the platform CSPRNG (no network, no clock dependence). */
export function newCustomId(): string {
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => (byte % 36).toString(36)).join('');
}

/** A tidy display name from a file name or user input. */
export function cleanName(value: string, fallback = 'Untitled'): string {
  const withoutExtension = Array.from(value.replace(/\.[a-z0-9]{1,5}$/i, ''))
    .filter((char) => char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127)
    .join('');
  const tidy = withoutExtension
    .replace(/[<>]/g, '')
    .replace(/[_\s]+/g, ' ')
    .trim()
    .slice(0, NAME_MAX_LENGTH)
    .trim();
  return tidy || fallback;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Message when adding `incoming` bytes would pass the storage cap, else null. */
export function storageProblem(used: number, incoming: number): string | null {
  if (used + incoming <= CUSTOM_LIMITS.totalBytes) return null;
  return `Not enough room: your files use ${formatBytes(used)} of ${formatBytes(CUSTOM_LIMITS.totalBytes)} and this one needs ${formatBytes(incoming)}. Delete a texture or model you no longer need, then try again.`;
}

/* ── Models ──────────────────────────────────────────────────────────────── */

export const MODEL_FORMATS = ['glb', 'gltf', 'obj', 'fbx', 'stl', 'ply'] as const;
export type ModelFormat = (typeof MODEL_FORMATS)[number];
export const MODEL_ACCEPT = MODEL_FORMATS.map((format) => `.${format}`).join(',');

export function modelFormatOf(fileName: string): ModelFormat | null {
  const extension = /\.([a-z0-9]+)$/i.exec(fileName)?.[1]?.toLowerCase();
  return (MODEL_FORMATS as readonly string[]).includes(extension ?? '')
    ? (extension as ModelFormat)
    : null;
}

export const LENGTH_UNITS = [
  { id: 'm', label: 'Metres', factor: 1 },
  { id: 'cm', label: 'Centimetres', factor: 0.01 },
  { id: 'mm', label: 'Millimetres', factor: 0.001 },
  { id: 'in', label: 'Inches', factor: 0.0254 },
] as const;
export type LengthUnit = (typeof LENGTH_UNITS)[number]['id'];

export function unitFactor(unit: LengthUnit): number {
  return LENGTH_UNITS.find((candidate) => candidate.id === unit)?.factor ?? 1;
}

export function isLengthUnit(value: unknown): value is LengthUnit {
  return LENGTH_UNITS.some((unit) => unit.id === value);
}

/** Plausible largest dimension of a piece of furniture or decor (m). */
const PLAUSIBLE = { min: 0.25, max: 3.5 } as const;

/**
 * Guesses the unit a model was authored in from its bounding box (file units):
 * the unit that makes its largest side most furniture-sized wins, preferring
 * metres, then centimetres, millimetres and inches on ties. glTF is metric by
 * specification, so metres win whenever they give a placeable size.
 */
export function detectUnit(
  size: readonly [number, number, number],
  format?: ModelFormat,
): LengthUnit {
  const largest = Math.max(...size.map((value) => Math.abs(value)));
  if (!(largest > 0) || !Number.isFinite(largest)) return 'm';
  if (
    (format === 'glb' || format === 'gltf') &&
    largest >= CUSTOM_LIMITS.minSize &&
    largest <= CUSTOM_LIMITS.footprint
  )
    return 'm';
  let best: LengthUnit = 'm';
  let bestScore = Infinity;
  for (const unit of LENGTH_UNITS) {
    const metres = largest * unit.factor;
    const score =
      metres < PLAUSIBLE.min
        ? Math.log(PLAUSIBLE.min / metres)
        : metres > PLAUSIBLE.max
          ? Math.log(metres / PLAUSIBLE.max)
          : 0;
    if (score < bestScore - 1e-9) {
      bestScore = score;
      best = unit.id;
    }
  }
  return best;
}

export interface ModelDimensions {
  width: number;
  depth: number;
  height: number;
}

/** Bounding box (file units, [x, y, z]) to metres. */
export function modelDimensions(
  size: readonly [number, number, number],
  unit: LengthUnit,
): ModelDimensions {
  const factor = unitFactor(unit);
  const round = (value: number) => Math.round(value * factor * 1000) / 1000;
  return { width: round(size[0]), height: round(size[1]), depth: round(size[2]) };
}

/** Why a model of these dimensions can't be placed, or null. */
export function modelSizeProblem(
  dimensions: ModelDimensions,
  unitLabel = 'this unit',
): string | null {
  const { width, depth, height } = dimensions;
  const largest = Math.max(width, depth, height);
  if (!(largest >= CUSTOM_LIMITS.minSize))
    return `In ${unitLabel} the model is under ${CUSTOM_LIMITS.minSize * 100} cm across. Try a larger unit.`;
  if (Math.max(width, depth) > CUSTOM_LIMITS.footprint)
    return `In ${unitLabel} the model is ${Math.max(width, depth).toFixed(1)} m wide, more than any room here. Try a smaller unit.`;
  if (height > CUSTOM_LIMITS.height)
    return `In ${unitLabel} the model is ${height.toFixed(1)} m tall, taller than the highest ceiling. Try a smaller unit.`;
  return null;
}

/** A placed custom model as a design refers to it (name and size travel with share links). */
export interface CustomModelRef extends ModelDimensions {
  id: string;
  name: string;
}

/* ── glTF checks (run before any loader, so nothing is ever fetched) ─────── */

/** Reads the JSON chunk of a binary glTF, or null if it isn't one. */
export function glbJson(buffer: ArrayBuffer): unknown {
  if (buffer.byteLength < 20) return null;
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== 0x46546c67) return null; // 'glTF'
  const chunkLength = view.getUint32(12, true);
  const chunkType = view.getUint32(16, true);
  if (chunkType !== 0x4e4f534a || 20 + chunkLength > buffer.byteLength) return null; // 'JSON'
  try {
    return JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, chunkLength)));
  } catch {
    return null;
  }
}

interface GltfLike {
  buffers?: Array<{ uri?: unknown }>;
  images?: Array<{ uri?: unknown }>;
  extensionsUsed?: unknown;
  extensionsRequired?: unknown;
}

/** URIs a glTF would fetch from elsewhere (anything that isn't embedded). */
export function gltfExternalUris(json: unknown): string[] {
  if (!json || typeof json !== 'object') return [];
  const data = json as GltfLike;
  const uris = [...(data.buffers ?? []), ...(data.images ?? [])]
    .map((entry) => entry?.uri)
    .filter((uri): uri is string => typeof uri === 'string');
  return uris.filter((uri) => !uri.startsWith('data:'));
}

export function gltfExtensions(json: unknown): string[] {
  if (!json || typeof json !== 'object') return [];
  const data = json as GltfLike;
  const list = [
    ...(Array.isArray(data.extensionsUsed) ? data.extensionsUsed : []),
    ...(Array.isArray(data.extensionsRequired) ? data.extensionsRequired : []),
  ];
  return [...new Set(list.filter((value): value is string => typeof value === 'string'))];
}
