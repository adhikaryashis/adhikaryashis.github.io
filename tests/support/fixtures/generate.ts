/**
 * Fixture GLB generator for asset-inspection, validation and loader tests.
 *
 *   node tests/support/fixtures/generate.ts      → writes tests/support/fixtures/glb/*.glb
 *
 * Every fixture is also available as an in-memory builder so unit tests do not
 * depend on the generated files. All fixtures are tiny (< 100 KB) and fully
 * synthetic (no third-party content).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import {
  Document,
  NodeIO,
  type Buffer as GltfBuffer,
  type Material,
  type Mesh,
  type Node,
} from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRLightsPunctual } from '@gltf-transform/extensions';

type Vec3 = [number, number, number];

// ---------------------------------------------------------------------------
// Minimal PNG encoder (valid, zlib-compressed, no filtering).
// ---------------------------------------------------------------------------

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  const typeAndData = new Uint8Array(4 + data.length);
  for (let i = 0; i < 4; i++) typeAndData[i] = type.charCodeAt(i);
  typeAndData.set(data, 4);
  out.set(typeAndData, 4);
  view.setUint32(8 + data.length, crc32(typeAndData));
  return out;
}

export interface PngOptions {
  /** 'rgb' = 8-bit RGB (colour type 2); 'bilevel' = 1-bit greyscale (colour type 0, tiny when compressed). */
  format?: 'rgb' | 'bilevel';
  /** RGB fill colour for 'rgb' images. */
  color?: Vec3;
}

/** Encodes a solid-colour PNG. Large bilevel images compress to a few KB. */
export function encodePng(width: number, height: number, options: PngOptions = {}): Uint8Array {
  const format = options.format ?? 'rgb';
  const [r, g, b] = options.color ?? [200, 190, 170];
  const rowBytes = format === 'rgb' ? width * 3 : Math.ceil(width / 8);
  const raw = new Uint8Array((rowBytes + 1) * height); // filter byte 0 per row
  if (format === 'rgb') {
    for (let y = 0; y < height; y++) {
      const row = y * (rowBytes + 1) + 1;
      for (let x = 0; x < width; x++) {
        raw[row + x * 3] = r;
        raw[row + x * 3 + 1] = g;
        raw[row + x * 3 + 2] = b;
      }
    }
  }
  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width);
  ihdrView.setUint32(4, height);
  ihdr[8] = format === 'rgb' ? 8 : 1; // bit depth
  ihdr[9] = format === 'rgb' ? 2 : 0; // colour type
  const signature = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const parts = [
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', new Uint8Array(deflateSync(raw, { level: 9 }))),
    pngChunk('IEND', new Uint8Array(0)),
  ];
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Geometry helpers.
// ---------------------------------------------------------------------------

/** Axis-aligned box centred on the origin: 8 vertices, 12 triangles. */
export function createBox(
  doc: Document,
  buffer: GltfBuffer,
  name: string,
  size: Vec3,
  material: Material | null,
): Mesh {
  const [hx, hy, hz] = size.map((v) => v / 2) as Vec3;
  // prettier-ignore
  const positions = new Float32Array([
    -hx, -hy, -hz, hx, -hy, -hz, hx, hy, -hz, -hx, hy, -hz,
    -hx, -hy, hz, hx, -hy, hz, hx, hy, hz, -hx, hy, hz,
  ]);
  const uvs = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1]);
  // prettier-ignore
  const indices = new Uint16Array([
    0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5,
  ]);
  const primitive = doc
    .createPrimitive()
    .setAttribute(
      'POSITION',
      doc.createAccessor(`${name}_POSITION`).setType('VEC3').setArray(positions).setBuffer(buffer),
    )
    .setAttribute(
      'TEXCOORD_0',
      doc.createAccessor(`${name}_UV`).setType('VEC2').setArray(uvs).setBuffer(buffer),
    )
    .setIndices(
      doc.createAccessor(`${name}_INDICES`).setType('SCALAR').setArray(indices).setBuffer(buffer),
    )
    .setMaterial(material);
  return doc.createMesh(name).addPrimitive(primitive);
}

/** Flat n×n quad grid on the XZ plane: (n+1)² vertices, 2n² triangles. */
export function createGrid(
  doc: Document,
  buffer: GltfBuffer,
  name: string,
  n: number,
  extent: number,
  material: Material | null,
): Mesh {
  const positions = new Float32Array((n + 1) * (n + 1) * 3);
  for (let z = 0; z <= n; z++) {
    for (let x = 0; x <= n; x++) {
      const i = (z * (n + 1) + x) * 3;
      positions[i] = (x / n - 0.5) * extent;
      positions[i + 2] = (z / n - 0.5) * extent;
    }
  }
  const indices = new Uint16Array(n * n * 6);
  let k = 0;
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      const a = z * (n + 1) + x;
      const b = a + 1;
      const c = a + n + 1;
      const d = c + 1;
      indices.set([a, c, b, b, c, d], k);
      k += 6;
    }
  }
  const primitive = doc
    .createPrimitive()
    .setAttribute(
      'POSITION',
      doc.createAccessor(`${name}_POSITION`).setType('VEC3').setArray(positions).setBuffer(buffer),
    )
    .setIndices(
      doc.createAccessor(`${name}_INDICES`).setType('SCALAR').setArray(indices).setBuffer(buffer),
    )
    .setMaterial(material);
  return doc.createMesh(name).addPrimitive(primitive);
}

function meshNode(doc: Document, name: string, mesh: Mesh, translation: Vec3, scale: number): Node {
  return doc
    .createNode(name)
    .setMesh(mesh)
    .setTranslation(translation.map((v) => v * scale) as Vec3);
}

// ---------------------------------------------------------------------------
// Fixture builders.
// ---------------------------------------------------------------------------

export interface RoomOptions {
  /** Units per metre: 1 = metric (valid); 100 = authored in centimetres. */
  scale?: number;
  /** Include the CAM_overview camera node (default true). */
  camera?: boolean;
  sceneName?: string;
}

/**
 * A small conventional room (~6 × 3 × 5 m): LYR_floor / LYR_walls / LYR_furniture
 * groups, two chairs sharing one mesh (instancing), CAM_overview, HOT_sofa,
 * DOOR_other-room, LGT_pendant_table (KHR_lights_punctual) and a 4×4 PNG texture.
 */
export function buildValidRoom(options: RoomOptions = {}): Document {
  const s = options.scale ?? 1;
  const doc = new Document();
  const buffer = doc.createBuffer('data');
  const lights = doc.createExtension(KHRLightsPunctual);

  const floorTexture = doc
    .createTexture('T_floor_travertine')
    .setMimeType('image/png')
    .setImage(encodePng(4, 4, { color: [214, 200, 178] }));
  const floorMat = doc
    .createMaterial('MAT_floor__travertine')
    .setBaseColorTexture(floorTexture)
    .setRoughnessFactor(0.7)
    .setMetallicFactor(0);
  const wallMat = doc
    .createMaterial('MAT_walls__plaster')
    .setBaseColorFactor([0.92, 0.9, 0.86, 1])
    .setRoughnessFactor(0.9);
  const sofaMat = doc
    .createMaterial('MAT_upholstery__boucle')
    .setBaseColorFactor([0.85, 0.82, 0.76, 1]);
  const chairMat = doc
    .createMaterial('MAT_chair__oak')
    .setBaseColorFactor([0.55, 0.4, 0.25, 1])
    .setRoughnessFactor(0.5);

  const box = (name: string, size: Vec3, material: Material) =>
    createBox(doc, buffer, name, size.map((v) => v * s) as Vec3, material);

  const floor = doc
    .createNode('LYR_floor')
    .addChild(meshNode(doc, 'Floor', box('Floor', [6, 0.1, 5], floorMat), [0, -0.05, 0], s));
  const walls = doc
    .createNode('LYR_walls')
    .addChild(meshNode(doc, 'Wall_back', box('Wall_back', [6, 3, 0.1], wallMat), [0, 1.5, -2.5], s))
    .addChild(meshNode(doc, 'Wall_left', box('Wall_left', [0.1, 3, 5], wallMat), [-3, 1.5, 0], s));
  const chairMesh = box('Chair', [0.5, 0.9, 0.5], chairMat);
  const furniture = doc
    .createNode('LYR_furniture')
    .addChild(meshNode(doc, 'Sofa', box('Sofa', [2, 0.8, 0.9], sofaMat), [0, 0.4, -1.5], s))
    .addChild(meshNode(doc, 'Chair_A', chairMesh, [1.5, 0.45, 0.5], s))
    .addChild(meshNode(doc, 'Chair_B', chairMesh, [-1.5, 0.45, 0.5], s));

  const scene = doc
    .createScene(options.sceneName ?? 'SCN_valid-room')
    .addChild(floor)
    .addChild(walls)
    .addChild(furniture);

  if (options.camera ?? true) {
    const camera = doc
      .createCamera('overview')
      .setType('perspective')
      .setYFov(0.8)
      .setZNear(0.1)
      .setZFar(100 * s)
      .setAspectRatio(1.5);
    scene.addChild(
      doc
        .createNode('CAM_overview')
        .setCamera(camera)
        .setTranslation([0, 1.6 * s, 4 * s]),
    );
  }
  scene.addChild(doc.createNode('HOT_sofa').setTranslation([0, 1 * s, -1.5 * s]));
  scene.addChild(doc.createNode('DOOR_other-room').setTranslation([3 * s, 1 * s, 0]));
  const pendant = lights
    .createLight('pendant')
    .setType('point')
    .setIntensity(5)
    .setRange(6 * s);
  scene.addChild(
    doc
      .createNode('LGT_pendant_table')
      .setExtension('KHR_lights_punctual', pendant)
      .setTranslation([0, 2.6 * s, 0]),
  );

  doc.getRoot().setDefaultScene(scene);
  return doc;
}

/** Valid room without any CAM_ node. */
export function buildMissingCamera(): Document {
  return buildValidRoom({ camera: false, sceneName: 'SCN_missing-camera' });
}

/** The same room authored in centimetres (~600 × 300 × 500 units). */
export function buildBadScale(): Document {
  return buildValidRoom({ scale: 100, sceneName: 'SCN_bad-scale' });
}

/**
 * A material whose base colour texture has no image data (an empty, zero-byte
 * image). Unlike a dangling external URI, this still loads with glTF-Transform,
 * so the inspection — not the reader — reports it.
 */
export function buildMissingTexture(): Document {
  const doc = new Document();
  const buffer = doc.createBuffer('data');
  const texture = doc
    .createTexture('T_missing')
    .setMimeType('image/png')
    .setImage(new Uint8Array(0));
  const material = doc.createMaterial('MAT_floor__missing').setBaseColorTexture(texture);
  const node = doc
    .createNode('Floor')
    .setMesh(createBox(doc, buffer, 'Floor', [6, 0.1, 5], material));
  doc
    .getRoot()
    .setDefaultScene(
      doc.createScene('SCN_missing-texture').addChild(doc.createNode('LYR_floor').addChild(node)),
    );
  return doc;
}

export const OVERSIZED_TEXTURE_SIZE = 4096;

/** A 4096×4096 PNG (1-bit, so the file stays a few KB) — over every tier's dimension budget. */
export function buildOversizedTexture(): Document {
  const doc = new Document();
  const buffer = doc.createBuffer('data');
  const texture = doc
    .createTexture('T_floor_oversized')
    .setMimeType('image/png')
    .setImage(encodePng(OVERSIZED_TEXTURE_SIZE, OVERSIZED_TEXTURE_SIZE, { format: 'bilevel' }));
  const material = doc.createMaterial('MAT_floor__oversized').setBaseColorTexture(texture);
  const node = doc
    .createNode('Floor')
    .setMesh(createBox(doc, buffer, 'Floor', [6, 0.1, 5], material));
  doc
    .getRoot()
    .setDefaultScene(
      doc.createScene('SCN_oversized-texture').addChild(doc.createNode('LYR_floor').addChild(node)),
    );
  return doc;
}

/** Grid sizes per LOD level → 512, 128 and 32 triangles. */
export const LOD_GRID_SIZES = [16, 8, 4] as const;

/** Chair_LOD0 … Chair_LOD2 with decreasing triangle counts. */
export function buildLodSet(): Document {
  const doc = new Document();
  const buffer = doc.createBuffer('data');
  const material = doc.createMaterial('MAT_chair__oak');
  const group = doc.createNode('LYR_furniture');
  LOD_GRID_SIZES.forEach((n, level) => {
    const name = `Chair_LOD${level}`;
    group.addChild(doc.createNode(name).setMesh(createGrid(doc, buffer, name, n, 0.5, material)));
  });
  doc.getRoot().setDefaultScene(doc.createScene('SCN_lod-set').addChild(group));
  return doc;
}

/** A GLB header that promises more data than follows, then garbage. */
export function buildCorruptGlb(): Uint8Array {
  const bytes = new Uint8Array(96);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x46546c67, true); // "glTF"
  view.setUint32(4, 2, true); // version
  view.setUint32(8, 4096, true); // declared length > actual
  view.setUint32(12, 512, true); // JSON chunk length > remaining bytes
  view.setUint32(16, 0x4e4f534a, true); // "JSON"
  for (let i = 20; i < bytes.length; i++) bytes[i] = (i * 37 + 11) & 0xff;
  return bytes;
}

export const DOCUMENT_FIXTURES = {
  'valid-room': buildValidRoom,
  'missing-texture': buildMissingTexture,
  'oversized-texture': buildOversizedTexture,
  'lod-set': buildLodSet,
  'missing-camera': buildMissingCamera,
  'bad-scale': buildBadScale,
} as const satisfies Record<string, () => Document>;

export type DocumentFixtureName = keyof typeof DOCUMENT_FIXTURES;

export function createFixtureIO(): NodeIO {
  return new NodeIO().registerExtensions(ALL_EXTENSIONS);
}

/** Serialises every fixture to GLB bytes (corrupt.glb included). */
export async function buildFixtureBinaries(): Promise<Record<string, Uint8Array>> {
  const io = createFixtureIO();
  const out: Record<string, Uint8Array> = {};
  for (const [name, build] of Object.entries(DOCUMENT_FIXTURES)) {
    out[`${name}.glb`] = await io.writeBinary(build());
  }
  out['corrupt.glb'] = buildCorruptGlb();
  return out;
}

export const FIXTURE_DIR = path.join(import.meta.dirname, 'glb');

/** Writes all fixtures into `dir` and returns their names and sizes. */
export async function writeFixtures(
  dir: string = FIXTURE_DIR,
): Promise<Array<{ file: string; bytes: number }>> {
  mkdirSync(dir, { recursive: true });
  const binaries = await buildFixtureBinaries();
  return Object.entries(binaries).map(([file, bytes]) => {
    writeFileSync(path.join(dir, file), bytes);
    return { file, bytes: bytes.byteLength };
  });
}

const isMain =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const written = await writeFixtures();
  for (const { file, bytes } of written)
    console.log(`tests/support/fixtures/glb/${file}  ${bytes.toLocaleString('en-US')} bytes`);
}
