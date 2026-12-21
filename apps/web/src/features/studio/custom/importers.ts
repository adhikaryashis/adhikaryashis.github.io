import { disposeObject3D } from '@studio/three-engine/disposal';
import {
  Box3,
  type BufferGeometry,
  Group,
  LoadingManager,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
  WebGLRenderer,
  type Material,
  type Object3D,
  type Texture,
} from 'three';
import { withBasePath } from '@/lib/base-path';
import { hostKtx2Worker } from '@/lib/ktx2';
import {
  CUSTOM_LIMITS,
  glbJson,
  gltfExtensions,
  gltfExternalUris,
  type ModelFormat,
} from '../logic/custom';
import { CustomFileError } from './textures';

/**
 * Parses a visitor's 3D file with three.js's example loaders. This module and
 * each loader are separate lazy chunks, imported only when a file is opened.
 * Files are parsed from memory (`parse()` on an ArrayBuffer or text), never
 * fetched; a loading manager swaps any reference to an outside file for an
 * empty image, so no request can leave the page. Compressed glTF uses the
 * self-hosted Draco and Basis decoders and the bundled Meshopt decoder.
 */

export interface ModelTemplate {
  /** Origin at the centre of the footprint, resting on y = 0, in file units. */
  root: Group;
  /** Bounding box [x, y, z] in file units. */
  size: [number, number, number];
  triangles: number;
  clone(): Object3D;
  dispose(): void;
}

const EMPTY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

function localOnlyManager(): LoadingManager {
  const manager = new LoadingManager();
  manager.setURLModifier((url) =>
    url.startsWith('data:') || url.startsWith('blob:') ? url : EMPTY_PNG,
  );
  return manager;
}

const VENDOR = '/vendor/three-0.187.0';

async function parseGltf(data: ArrayBuffer | string, json: unknown): Promise<Object3D> {
  const external = gltfExternalUris(json);
  if (external.length > 0)
    throw new CustomFileError(
      'This .gltf refers to separate files (textures or .bin data). Export it as a single .glb, or as .gltf with embedded data, and try again.',
    );
  const extensions = gltfExtensions(json);
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const loader = new GLTFLoader(localOnlyManager());
  const cleanup: Array<() => void> = [];
  if (extensions.includes('KHR_draco_mesh_compression')) {
    const { DRACOLoader } = await import('three/examples/jsm/loaders/DRACOLoader.js');
    const draco = new DRACOLoader().setDecoderPath(withBasePath(`${VENDOR}/draco/`));
    draco.setDecoderConfig({ type: 'wasm' });
    loader.setDRACOLoader(draco);
    cleanup.push(() => draco.dispose());
  }
  if (extensions.includes('EXT_meshopt_compression')) {
    const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  if (extensions.includes('KHR_texture_basisu')) {
    const { KTX2Loader } = await import('three/examples/jsm/loaders/KTX2Loader.js');
    const ktx2 = hostKtx2Worker(new KTX2Loader(), withBasePath(`${VENDOR}/basis/`));
    // Only reads which compressed formats this GPU supports.
    const probe = new WebGLRenderer({ canvas: document.createElement('canvas') });
    ktx2.detectSupport(probe);
    probe.dispose();
    probe.forceContextLoss();
    loader.setKTX2Loader(ktx2);
    cleanup.push(() => ktx2.dispose());
  }
  try {
    const gltf = await new Promise<{ scene?: Object3D; scenes?: Object3D[] }>((resolve, reject) =>
      loader.parse(data, '', resolve, reject),
    );
    const scene = gltf.scene ?? gltf.scenes?.[0];
    if (!scene) throw new CustomFileError('This glTF file has no scene to show.');
    return scene;
  } catch (error) {
    if (error instanceof CustomFileError) throw error;
    throw new CustomFileError(
      'This glTF file couldn’t be read. It may be damaged or use an unsupported extension.',
    );
  } finally {
    for (const release of cleanup) release();
  }
}

/** Swaps legacy (Phong, Lambert, Basic) materials for PBR ones so models sit in the room's light. */
function toStandard(material: Material): Material {
  if ((material as MeshStandardMaterial).isMeshStandardMaterial) return material;
  const source = material as Material & {
    color?: MeshStandardMaterial['color'];
    map?: Texture | null;
    vertexColors?: boolean;
  };
  const standard = new MeshStandardMaterial({
    color: source.color?.clone() ?? 0xcccccc,
    map: source.map ?? null,
    roughness: 0.75,
    metalness: 0,
    transparent: source.transparent,
    opacity: source.opacity,
    side: source.side,
    vertexColors: Boolean(source.vertexColors),
  });
  if (standard.map) standard.map.colorSpace = SRGBColorSpace;
  standard.name = source.name;
  source.map = null;
  material.dispose();
  return standard;
}

function meshFromGeometry(geometry: BufferGeometry): Mesh {
  if (!geometry.index && geometry.getAttribute('position').count % 3 !== 0)
    throw new CustomFileError('This file holds a point cloud, which can’t be placed as furniture.');
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
  const material = new MeshStandardMaterial({
    color: 0xd9d4cc,
    roughness: 0.7,
    vertexColors: Boolean(geometry.getAttribute('color')),
  });
  return new Mesh(geometry, material);
}

async function parseByFormat(buffer: ArrayBuffer, format: ModelFormat): Promise<Object3D> {
  switch (format) {
    case 'glb': {
      const json = glbJson(buffer);
      if (!json) throw new CustomFileError('This isn’t a valid .glb file.');
      return parseGltf(buffer, json);
    }
    case 'gltf': {
      const text = new TextDecoder().decode(buffer);
      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        throw new CustomFileError('This isn’t a valid .gltf file.');
      }
      return parseGltf(text, json);
    }
    case 'obj': {
      const { OBJLoader } = await import('three/examples/jsm/loaders/OBJLoader.js');
      return new OBJLoader(localOnlyManager()).parse(new TextDecoder().decode(buffer));
    }
    case 'fbx': {
      const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
      try {
        return new FBXLoader(localOnlyManager()).parse(buffer, '');
      } catch {
        throw new CustomFileError(
          'This FBX file couldn’t be read. Binary FBX 7.0 or later and ASCII FBX are supported.',
        );
      }
    }
    case 'stl': {
      const { STLLoader } = await import('three/examples/jsm/loaders/STLLoader.js');
      return meshFromGeometry(new STLLoader().parse(buffer));
    }
    case 'ply': {
      const { PLYLoader } = await import('three/examples/jsm/loaders/PLYLoader.js');
      return meshFromGeometry(new PLYLoader().parse(buffer));
    }
  }
}

function countTriangles(root: Object3D): number {
  let triangles = 0;
  root.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    const geometry = mesh.geometry;
    const count = geometry.index ? geometry.index.count : geometry.getAttribute('position').count;
    triangles += Math.floor(count / 3);
  });
  return triangles;
}

/** Parses a model file into a reusable template (validated for size and complexity). */
export async function parseModel(buffer: ArrayBuffer, format: ModelFormat): Promise<ModelTemplate> {
  let content: Object3D;
  try {
    content = await parseByFormat(buffer, format);
  } catch (error) {
    if (error instanceof CustomFileError) throw error;
    throw new CustomFileError(
      `This .${format} file couldn’t be read. It may be damaged or saved in a variant this reader doesn’t support.`,
    );
  }
  const triangles = countTriangles(content);
  if (triangles === 0) {
    disposeObject3D(content);
    throw new CustomFileError('This file has no surfaces to show (only points, lines or nothing).');
  }
  if (triangles > CUSTOM_LIMITS.triangles) {
    disposeObject3D(content);
    throw new CustomFileError(
      `This model has ${triangles.toLocaleString('en')} triangles. Models up to ${CUSTOM_LIMITS.triangles.toLocaleString('en')} keep the planner smooth: simplify it (for example with a decimate modifier) and try again.`,
    );
  }
  content.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map(toStandard)
      : toStandard(mesh.material);
  });
  content.updateMatrixWorld(true);
  const box = new Box3().setFromObject(content);
  if (box.isEmpty()) {
    disposeObject3D(content);
    throw new CustomFileError('This file has no surfaces to show.');
  }
  const inner = new Group();
  inner.add(content);
  inner.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  const root = new Group();
  root.add(inner);
  const { clone } = await import('three/examples/jsm/utils/SkeletonUtils.js');
  return {
    root,
    size: [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z],
    triangles,
    clone: () => clone(root),
    dispose: () => disposeObject3D(root),
  };
}
