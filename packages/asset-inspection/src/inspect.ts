import type {
  Accessor,
  Document,
  ExtensionProperty,
  Material,
  Mesh,
  Node,
  Primitive,
  Property,
  Texture,
} from '@gltf-transform/core';
import {
  parseLayerName,
  parseLodName,
  parseMaterialName,
  PREFIX,
  type GeometryStats,
  type MaterialStat,
  type TextureStat,
} from '@studio/asset-schema';
import { unsupportedExtensions } from './extensions.ts';
import { estimateGpuBytes, isPowerOfTwo, readImageSize } from './image-size.ts';

/**
 * Static inspection of a glTF-Transform `Document`: geometry, materials,
 * textures, LODs and byte sizes. Everything here is derived from the file
 * alone — draw calls and GPU memory are ESTIMATES, not runtime measurements.
 */

export interface LodLevelStat {
  level: number;
  nodes: number;
  triangles: number;
}

export interface Inspection {
  geometry: GeometryStats;
  materials: { count: number; items: MaterialStat[]; unsupportedFeatures: string[] };
  textures: {
    count: number;
    items: TextureStat[];
    totalBytes: number;
    totalEstimatedGpuBytes: number;
  };
  lods: { levels: LodLevelStat[]; missingLevels: number[] };
  geometryBytes: number;
  textureBytes: number;
}

// glTF primitive modes (glTF 2.0 §3.7.2.1).
const MODE_TRIANGLES = 4;
const MODE_TRIANGLE_STRIP = 5;
const MODE_TRIANGLE_FAN = 6;

const EXT_UNLIT = 'KHR_materials_unlit';
const EXT_SPEC_GLOSS = 'KHR_materials_pbrSpecularGlossiness';
const EXT_LIGHTS = 'KHR_lights_punctual';
const EXT_GPU_INSTANCING = 'EXT_mesh_gpu_instancing';

type Vec3 = [number, number, number];

function isType<T extends Property>(property: Property, type: string): property is T {
  return property.propertyType === type;
}

/** Triangles drawn by one primitive, honouring its topology. Points and lines draw none. */
export function primitiveTriangles(primitive: Primitive): number {
  const indices = primitive.getIndices();
  const count = indices
    ? indices.getCount()
    : (primitive.getAttribute('POSITION')?.getCount() ?? 0);
  switch (primitive.getMode()) {
    case MODE_TRIANGLES:
      return Math.floor(count / 3);
    case MODE_TRIANGLE_STRIP:
    case MODE_TRIANGLE_FAN:
      return Math.max(0, count - 2);
    default:
      return 0;
  }
}

function round6(value: number): number {
  const rounded = Math.round(value * 1e6) / 1e6;
  return rounded === 0 ? 0 : rounded; // normalise -0
}

function textureChannel(edgeName: string): string {
  return edgeName.endsWith('Texture') ? edgeName.slice(0, -'Texture'.length) : edgeName;
}

/** Number of GPU instances an EXT_mesh_gpu_instancing node draws (1 when not instanced). */
function gpuInstanceCount(doc: Document, node: Node): number {
  const instanced = node.getExtension<ExtensionProperty>(EXT_GPU_INSTANCING);
  if (!instanced) return 1;
  const accessor = doc
    .getGraph()
    .listChildEdges(instanced)
    .map((edge) => edge.getChild())
    .find((child): child is Accessor => isType<Accessor>(child, 'Accessor'));
  return accessor ? Math.max(1, accessor.getCount()) : 1;
}

function hasExtension(property: { listExtensions(): ExtensionProperty[] }, name: string): boolean {
  return property.listExtensions().some((ext) => ext.extensionName === name);
}

interface MeshTotals {
  vertices: number;
  triangles: number;
  primitives: number;
}

function meshTotals(mesh: Mesh): MeshTotals {
  let vertices = 0;
  let triangles = 0;
  for (const primitive of mesh.listPrimitives()) {
    vertices += primitive.getAttribute('POSITION')?.getCount() ?? 0;
    triangles += primitiveTriangles(primitive);
  }
  return { vertices, triangles, primitives: mesh.listPrimitives().length };
}

function transformPoint(m: ArrayLike<number>, p: Vec3): Vec3 {
  const [x, y, z] = p;
  return [
    m[0]! * x + m[4]! * y + m[8]! * z + m[12]!,
    m[1]! * x + m[5]! * y + m[9]! * z + m[13]!,
    m[2]! * x + m[6]! * y + m[10]! * z + m[14]!,
  ];
}

function inspectGeometry(doc: Document, totalsOf: (mesh: Mesh) => MeshTotals): GeometryStats {
  const root = doc.getRoot();
  const nodes = root.listNodes();
  const meshes = root.listMeshes();

  const meshUsers = new Map<Mesh, number>();
  for (const node of nodes) {
    const mesh = node.getMesh();
    if (mesh) meshUsers.set(mesh, (meshUsers.get(mesh) ?? 0) + 1);
  }

  const depthCache = new Map<Node, number>();
  const depthOf = (node: Node): number => {
    const cached = depthCache.get(node);
    if (cached !== undefined) return cached;
    const parent = node.getParentNode();
    const depth = parent ? depthOf(parent) + 1 : 1;
    depthCache.set(node, depth);
    return depth;
  };

  /** Top-most LYR_<layer> node among the node's ancestors-or-self. */
  const layerNodeOf = (node: Node): Node | null => {
    let found: Node | null = null;
    for (let current: Node | null = node; current; current = current.getParentNode()) {
      if (parseLayerName(current.getName())) found = current;
    }
    return found;
  };

  const layers: GeometryStats['layers'] = {};
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  const cameras: string[] = [];
  const lights: string[] = [];
  const hotspots: string[] = [];
  const doors: string[] = [];
  let vertices = 0;
  let triangles = 0;
  let drawCalls = 0;
  let instancedNodes = 0;
  let hierarchyDepth = 0;

  for (const node of nodes) {
    const name = node.getName();
    hierarchyDepth = Math.max(hierarchyDepth, depthOf(node));
    if (node.getCamera()) cameras.push(name);
    if (node.getExtension(EXT_LIGHTS)) lights.push(name);
    if (name.startsWith(PREFIX.hotspot)) hotspots.push(name);
    if (name.startsWith(PREFIX.door)) doors.push(name);

    const layerNode = layerNodeOf(node);
    if (layerNode) {
      const layerId = parseLayerName(layerNode.getName())!;
      const entry = (layers[layerId] ??= { nodes: 0, triangles: 0 });
      if (layerNode !== node) entry.nodes += 1;
    }

    const mesh = node.getMesh();
    if (!mesh) continue;
    const instances = gpuInstanceCount(doc, node);
    const totals = totalsOf(mesh);
    vertices += totals.vertices * instances;
    triangles += totals.triangles * instances;
    // A GPU-instanced mesh is still one draw call per primitive.
    drawCalls += totals.primitives;
    if ((meshUsers.get(mesh) ?? 0) > 1 || instances > 1) instancedNodes += 1;
    if (layerNode)
      layers[parseLayerName(layerNode.getName())!]!.triangles += totals.triangles * instances;

    // World-space bounds from the POSITION accessor box (GPU instance transforms are not applied).
    const world = node.getWorldMatrix();
    for (const primitive of mesh.listPrimitives()) {
      const position = primitive.getAttribute('POSITION');
      if (!position || position.getCount() === 0) continue;
      const lo = position.getMinNormalized([]);
      const hi = position.getMaxNormalized([]);
      for (let corner = 0; corner < 8; corner++) {
        const point: Vec3 = [
          (corner & 1 ? hi[0] : lo[0]) ?? 0,
          (corner & 2 ? hi[1] : lo[1]) ?? 0,
          (corner & 4 ? hi[2] : lo[2]) ?? 0,
        ];
        const p = transformPoint(world, point);
        for (let axis = 0; axis < 3; axis++) {
          min[axis] = Math.min(min[axis]!, p[axis]!);
          max[axis] = Math.max(max[axis]!, p[axis]!);
        }
      }
    }
  }

  const hasBounds = Number.isFinite(min[0]);
  const bMin: Vec3 = hasBounds ? [round6(min[0]), round6(min[1]), round6(min[2])] : [0, 0, 0];
  const bMax: Vec3 = hasBounds ? [round6(max[0]), round6(max[1]), round6(max[2])] : [0, 0, 0];

  return {
    scenes: root.listScenes().length,
    nodes: nodes.length,
    meshes: meshes.length,
    primitives: meshes.reduce((sum, mesh) => sum + mesh.listPrimitives().length, 0),
    vertices,
    triangles,
    instancedNodes,
    drawCallsEstimate: drawCalls,
    hierarchyDepth,
    bounds: {
      min: bMin,
      max: bMax,
      size: [round6(bMax[0] - bMin[0]), round6(bMax[1] - bMin[1]), round6(bMax[2] - bMin[2])],
    },
    layers,
    cameras,
    lights,
    hotspots,
    doors,
  };
}

interface MaterialPass {
  materials: Inspection['materials'];
  /** Texture → "<material>.<channel>" usages. */
  usage: Map<Texture, string[]>;
}

function isMissingImage(texture: Texture): boolean {
  const image = texture.getImage();
  return !image || image.byteLength === 0;
}

function inspectMaterials(doc: Document): MaterialPass {
  const root = doc.getRoot();
  const graph = doc.getGraph();
  const textures = root.listTextures();
  const usage = new Map<Texture, string[]>();

  const primitiveUse = new Map<Material, number>();
  for (const mesh of root.listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      const material = primitive.getMaterial();
      if (material) primitiveUse.set(material, (primitiveUse.get(material) ?? 0) + 1);
    }
  }

  const textureName = (texture: Texture): string =>
    texture.getName() || texture.getURI() || `texture-${textures.indexOf(texture)}`;

  const items = root.listMaterials().map((material, index): MaterialStat => {
    const name = material.getName() || `material-${index}`;
    const extensions = material.listExtensions().map((ext) => ext.extensionName);
    const textureRefs: string[] = [];
    const missing: string[] = [];

    // Texture slots live on the material itself and on its extension properties.
    const owners: Property[] = [material, ...material.listExtensions()];
    for (const owner of owners) {
      for (const edge of graph.listChildEdges(owner)) {
        const child = edge.getChild();
        if (!isType<Texture>(child, 'Texture')) continue;
        const channel = textureChannel(edge.getName());
        const texName = textureName(child);
        textureRefs.push(`${channel}:${texName}`);
        if (isMissingImage(child)) missing.push(texName);
        const uses = usage.get(child) ?? [];
        uses.push(`${name}.${channel}`);
        usage.set(child, uses);
      }
    }

    const parsed = parseMaterialName(name);
    const [r, g, b, a] = material.getBaseColorFactor();
    let model: MaterialStat['model'] = 'metallic-roughness';
    if (hasExtension(material, EXT_UNLIT)) model = 'unlit';
    else if (hasExtension(material, EXT_SPEC_GLOSS)) model = 'specular-glossiness';

    return {
      name,
      model,
      baseColor: [r, g, b, a],
      roughness: material.getRoughnessFactor(),
      metalness: material.getMetallicFactor(),
      textures: textureRefs,
      missingTextures: [...new Set(missing)],
      extensions,
      slot: parsed?.slot ?? null,
      variant: parsed?.variant ?? null,
      usedByPrimitives: primitiveUse.get(material) ?? 0,
    };
  });

  return {
    materials: {
      count: items.length,
      items,
      unsupportedFeatures: unsupportedExtensions(
        root.listExtensionsUsed().map((ext) => ext.extensionName),
      ),
    },
    usage,
  };
}

function inspectTextures(doc: Document, usage: Map<Texture, string[]>): Inspection['textures'] {
  const textures = doc.getRoot().listTextures();
  const items = textures.map((texture, index): TextureStat => {
    const image = texture.getImage();
    const mimeType = texture.getMimeType();
    const bytes = image?.byteLength ?? 0;
    // A missing image still reports the compression implied by its MIME type, at 0×0.
    const size = readImageSize(image ?? new Uint8Array(0), mimeType);
    return {
      name: texture.getName() || texture.getURI() || `texture-${index}`,
      mimeType,
      width: size.width,
      height: size.height,
      bytes,
      estimatedGpuBytes: estimateGpuBytes(size.width, size.height, size.compression),
      compression: size.compression,
      powerOfTwo: isPowerOfTwo(size.width) && isPowerOfTwo(size.height),
      usage: usage.get(texture) ?? [],
    };
  });
  return {
    count: items.length,
    items,
    totalBytes: items.reduce((sum, item) => sum + item.bytes, 0),
    totalEstimatedGpuBytes: items.reduce((sum, item) => sum + item.estimatedGpuBytes, 0),
  };
}

function inspectLods(doc: Document, totalsOf: (mesh: Mesh) => MeshTotals): Inspection['lods'] {
  const levels = new Map<number, LodLevelStat>();
  const groups = new Map<string, Set<number>>();
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const parsed = parseLodName(node.getName()) ?? parseLodName(mesh.getName());
    const level = parsed?.level ?? 0;
    const entry = levels.get(level) ?? { level, nodes: 0, triangles: 0 };
    entry.nodes += 1;
    entry.triangles += totalsOf(mesh).triangles * gpuInstanceCount(doc, node);
    levels.set(level, entry);
    if (parsed) {
      const group = groups.get(parsed.base) ?? new Set<number>();
      group.add(parsed.level);
      groups.set(parsed.base, group);
    }
  }

  const missing = new Set<number>();
  for (const present of groups.values()) {
    if (present.size < 2) continue;
    const top = Math.max(...present);
    for (let level = 0; level <= top; level++) if (!present.has(level)) missing.add(level);
  }

  return {
    levels: [...levels.values()].sort((a, b) => a.level - b.level),
    missingLevels: [...missing].sort((a, b) => a - b),
  };
}

/** Inspects a glTF document. Pure: never mutates the document. */
export function inspectDocument(doc: Document): Inspection {
  const totalsCache = new Map<Mesh, MeshTotals>();
  const totalsOf = (mesh: Mesh): MeshTotals => {
    let totals = totalsCache.get(mesh);
    if (!totals) {
      totals = meshTotals(mesh);
      totalsCache.set(mesh, totals);
    }
    return totals;
  };

  const geometry = inspectGeometry(doc, totalsOf);
  const { materials, usage } = inspectMaterials(doc);
  const textures = inspectTextures(doc, usage);
  const lods = inspectLods(doc, totalsOf);
  const geometryBytes = doc
    .getRoot()
    .listAccessors()
    .reduce((sum, accessor) => sum + (accessor.getArray()?.byteLength ?? 0), 0);

  return { geometry, materials, textures, lods, geometryBytes, textureBytes: textures.totalBytes };
}
