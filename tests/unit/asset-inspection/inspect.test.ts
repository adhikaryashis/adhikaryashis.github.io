import { Document, type Material, type Primitive } from '@gltf-transform/core';
import {
  EXTMeshGPUInstancing,
  KHRMaterialsClearcoat,
  KHRMaterialsPBRSpecularGlossiness,
  KHRMaterialsUnlit,
  KHRMaterialsVariants,
} from '@gltf-transform/extensions';
import { geometryStatsSchema, materialStatSchema, textureStatSchema } from '@studio/asset-schema';
import { describe, expect, it } from 'vitest';
import {
  inspectDocument,
  primitiveTriangles,
  unsupportedExtensions,
} from '@studio/asset-inspection';
import {
  buildBadScale,
  buildLodSet,
  buildMissingCamera,
  buildMissingTexture,
  buildOversizedTexture,
  buildValidRoom,
  createBox,
  createGrid,
  encodePng,
  LOD_GRID_SIZES,
  OVERSIZED_TEXTURE_SIZE,
} from '../../support/fixtures/generate.ts';

function primitiveWith(
  doc: Document,
  mode: number,
  positions: number,
  indices?: number,
): Primitive {
  const buffer = doc.getRoot().listBuffers()[0] ?? doc.createBuffer();
  const prim = doc
    .createPrimitive()
    .setMode(mode as Parameters<Primitive['setMode']>[0])
    .setAttribute(
      'POSITION',
      doc
        .createAccessor()
        .setType('VEC3')
        .setArray(new Float32Array(positions * 3))
        .setBuffer(buffer),
    );
  if (indices !== undefined) {
    prim.setIndices(
      doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(indices)).setBuffer(buffer),
    );
  }
  return prim;
}

describe('inspectDocument — valid-room fixture', () => {
  const inspection = inspectDocument(buildValidRoom());
  const { geometry } = inspection;

  it('produces schema-valid geometry, material and texture stats', () => {
    expect(() => geometryStatsSchema.parse(geometry)).not.toThrow();
    for (const m of inspection.materials.items)
      expect(() => materialStatSchema.parse(m)).not.toThrow();
    for (const t of inspection.textures.items)
      expect(() => textureStatSchema.parse(t)).not.toThrow();
  });

  it('counts scene graph elements', () => {
    expect(geometry.scenes).toBe(1);
    // 3 layers + floor + 2 walls + sofa + 2 chairs + camera + hotspot + door + light
    expect(geometry.nodes).toBe(13);
    expect(geometry.meshes).toBe(5); // chair mesh shared by two nodes
    expect(geometry.primitives).toBe(5);
    expect(geometry.hierarchyDepth).toBe(2);
  });

  it('counts a shared mesh once per node instance', () => {
    // 6 mesh-bearing nodes × 12 triangles / 8 vertices
    expect(geometry.triangles).toBe(72);
    expect(geometry.vertices).toBe(48);
    expect(geometry.drawCallsEstimate).toBe(6);
    expect(geometry.instancedNodes).toBe(2);
  });

  it('computes metric world-space bounds', () => {
    expect(geometry.bounds.min).toEqual([-3.05, -0.1, -2.55]);
    expect(geometry.bounds.max).toEqual([3, 3, 2.5]);
    expect(geometry.bounds.size).toEqual([6.05, 3.1, 5.05]);
  });

  it('aggregates nodes and triangles per LYR_ layer', () => {
    expect(geometry.layers).toEqual({
      floor: { nodes: 1, triangles: 12 },
      walls: { nodes: 2, triangles: 24 },
      furniture: { nodes: 3, triangles: 36 },
    });
  });

  it('lists conventional cameras, lights, hotspots and doors', () => {
    expect(geometry.cameras).toEqual(['CAM_overview']);
    expect(geometry.lights).toEqual(['LGT_pendant_table']);
    expect(geometry.hotspots).toEqual(['HOT_sofa']);
    expect(geometry.doors).toEqual(['DOOR_other-room']);
  });

  it('describes materials with slot/variant, textures and primitive usage', () => {
    const floor = inspection.materials.items.find((m) => m.name === 'MAT_floor__travertine');
    expect(floor).toMatchObject({
      model: 'metallic-roughness',
      slot: 'floor',
      variant: 'travertine',
      roughness: 0.7,
      metalness: 0,
      textures: ['baseColor:T_floor_travertine'],
      missingTextures: [],
      usedByPrimitives: 1,
    });
    const walls = inspection.materials.items.find((m) => m.name === 'MAT_walls__plaster');
    expect(walls?.usedByPrimitives).toBe(2);
    expect(walls?.baseColor[0]).toBeCloseTo(0.92);
    expect(inspection.materials.count).toBe(4);
    expect(inspection.materials.unsupportedFeatures).toEqual([]);
  });

  it('describes textures from their image bytes', () => {
    expect(inspection.textures.count).toBe(1);
    const [texture] = inspection.textures.items;
    expect(texture).toMatchObject({
      name: 'T_floor_travertine',
      mimeType: 'image/png',
      width: 4,
      height: 4,
      compression: 'png',
      powerOfTwo: true,
      usage: ['MAT_floor__travertine.baseColor'],
    });
    expect(texture!.bytes).toBeGreaterThan(0);
    expect(inspection.textures.totalBytes).toBe(texture!.bytes);
    expect(inspection.textureBytes).toBe(texture!.bytes);
    expect(inspection.textures.totalEstimatedGpuBytes).toBe(Math.round((4 * 4 * 4 * 4) / 3));
  });

  it('sums accessor bytes as geometry bytes', () => {
    // 5 meshes × (8×3 + 8×2 floats + 36 uint16)
    expect(inspection.geometryBytes).toBe(5 * (8 * 3 * 4 + 8 * 2 * 4 + 36 * 2));
  });

  it('reports all meshes at LOD0 when no LOD names are present', () => {
    expect(inspection.lods).toEqual({
      levels: [{ level: 0, nodes: 6, triangles: 72 }],
      missingLevels: [],
    });
  });
});

describe('inspectDocument — other fixtures', () => {
  it('reports no cameras for missing-camera', () => {
    expect(inspectDocument(buildMissingCamera()).geometry.cameras).toEqual([]);
  });

  it('exposes centimetre authoring through 100× bounds', () => {
    expect(inspectDocument(buildBadScale()).geometry.bounds.size).toEqual([605, 310, 505]);
  });

  it('flags a texture with no image data as missing', () => {
    const inspection = inspectDocument(buildMissingTexture());
    expect(inspection.materials.items[0]?.missingTextures).toEqual(['T_missing']);
    expect(inspection.textures.items[0]).toMatchObject({
      bytes: 0,
      width: 0,
      height: 0,
      compression: 'png',
      powerOfTwo: false,
    });
    expect(inspection.textures.items[0]?.estimatedGpuBytes).toBe(0);
  });

  it('reads oversized texture dimensions without decoding', () => {
    const [texture] = inspectDocument(buildOversizedTexture()).textures.items;
    expect(texture?.width).toBe(OVERSIZED_TEXTURE_SIZE);
    expect(texture?.height).toBe(OVERSIZED_TEXTURE_SIZE);
    expect(texture?.bytes).toBeLessThan(10_000);
  });

  it('groups LOD levels with decreasing triangles', () => {
    const { lods } = inspectDocument(buildLodSet());
    expect(lods.levels).toEqual(
      LOD_GRID_SIZES.map((n, level) => ({ level, nodes: 1, triangles: 2 * n * n })),
    );
    expect(lods.missingLevels).toEqual([]);
  });
});

describe('inspectDocument — ad-hoc documents', () => {
  it('handles an empty document', () => {
    const inspection = inspectDocument(new Document());
    expect(inspection.geometry).toMatchObject({
      scenes: 0,
      nodes: 0,
      triangles: 0,
      hierarchyDepth: 0,
      bounds: { min: [0, 0, 0], max: [0, 0, 0], size: [0, 0, 0] },
      layers: {},
    });
    expect(inspection.lods).toEqual({ levels: [], missingLevels: [] });
    expect(inspection.geometryBytes).toBe(0);
  });

  it('counts triangles per topology', () => {
    const doc = new Document();
    doc.createBuffer();
    expect(primitiveTriangles(primitiveWith(doc, 4, 9))).toBe(3); // TRIANGLES, non-indexed
    expect(primitiveTriangles(primitiveWith(doc, 4, 4, 6))).toBe(2); // TRIANGLES, indexed
    expect(primitiveTriangles(primitiveWith(doc, 5, 6))).toBe(4); // TRIANGLE_STRIP
    expect(primitiveTriangles(primitiveWith(doc, 6, 5, 5))).toBe(3); // TRIANGLE_FAN
    expect(primitiveTriangles(primitiveWith(doc, 6, 1))).toBe(0); // degenerate fan
    expect(primitiveTriangles(primitiveWith(doc, 1, 10))).toBe(0); // LINES
    expect(primitiveTriangles(primitiveWith(doc, 0, 10))).toBe(0); // POINTS
    expect(primitiveTriangles(doc.createPrimitive())).toBe(0); // no POSITION
  });

  it('multiplies triangles by EXT_mesh_gpu_instancing count but keeps one draw call per primitive', () => {
    const doc = new Document();
    const buffer = doc.createBuffer();
    const ext = doc.createExtension(EXTMeshGPUInstancing);
    const translations = doc
      .createAccessor()
      .setType('VEC3')
      .setArray(new Float32Array(10 * 3))
      .setBuffer(buffer);
    const instanced = ext.createInstancedMesh().setAttribute('TRANSLATION', translations);
    const node = doc
      .createNode('Chairs')
      .setMesh(createBox(doc, buffer, 'Chair', [1, 1, 1], null))
      .setExtension('EXT_mesh_gpu_instancing', instanced);
    const emptyInstancing = doc
      .createNode('Empty')
      .setMesh(createBox(doc, buffer, 'Stool', [1, 1, 1], null))
      .setExtension('EXT_mesh_gpu_instancing', ext.createInstancedMesh());
    doc.createScene().addChild(node).addChild(emptyInstancing);

    const { geometry, lods } = inspectDocument(doc);
    expect(geometry.triangles).toBe(12 * 10 + 12);
    expect(geometry.vertices).toBe(8 * 10 + 8);
    expect(geometry.drawCallsEstimate).toBe(2);
    expect(geometry.instancedNodes).toBe(1);
    expect(lods.levels[0]?.triangles).toBe(132);
  });

  it('applies node world transforms and normalized (quantized) positions to bounds', () => {
    const doc = new Document();
    const buffer = doc.createBuffer();
    const positions = doc
      .createAccessor()
      .setType('VEC3')
      .setNormalized(true)
      .setArray(new Int16Array([-32767, 0, 0, 32767, 32767, 32767]))
      .setBuffer(buffer);
    const mesh = doc
      .createMesh('Q')
      .addPrimitive(doc.createPrimitive().setAttribute('POSITION', positions));
    const parent = doc.createNode('Parent').setTranslation([10, 0, 0]).setScale([2, 2, 2]);
    const child = doc.createNode('Child').setMesh(mesh).setTranslation([0, 1, 0]);
    // An empty POSITION accessor must not affect bounds.
    const empty = doc
      .createMesh('Empty')
      .addPrimitive(
        doc
          .createPrimitive()
          .setAttribute(
            'POSITION',
            doc.createAccessor().setType('VEC3').setArray(new Float32Array(0)).setBuffer(buffer),
          ),
      );
    parent.addChild(child).addChild(doc.createNode('Nothing').setMesh(empty));
    doc.createScene().addChild(parent);

    const { geometry } = inspectDocument(doc);
    expect(geometry.bounds.min).toEqual([8, 2, 0]);
    expect(geometry.bounds.max).toEqual([12, 4, 2]);
    expect(geometry.hierarchyDepth).toBe(2);
  });

  it('attributes nodes to the top-most LYR_ ancestor and measures depth', () => {
    const doc = new Document();
    const buffer = doc.createBuffer();
    const deep = doc.createNode('Lamp').setMesh(createBox(doc, buffer, 'Lamp', [1, 1, 1], null));
    const inner = doc.createNode('LYR_lighting').addChild(doc.createNode('Group').addChild(deep));
    const outer = doc.createNode('LYR_decor').addChild(inner);
    const meshLayer = doc
      .createNode('LYR_structure')
      .setMesh(createBox(doc, buffer, 'Slab', [1, 1, 1], null));
    doc
      .createScene()
      .addChild(outer)
      .addChild(meshLayer)
      .addChild(doc.createNode('LYR_not-a-layer'));

    const { geometry } = inspectDocument(doc);
    expect(geometry.layers).toEqual({
      decor: { nodes: 3, triangles: 12 },
      structure: { nodes: 0, triangles: 12 },
    });
    expect(geometry.hierarchyDepth).toBe(4);
  });

  it('identifies material models, extension texture channels and fallback names', () => {
    const doc = new Document();
    const buffer = doc.createBuffer();
    const unlit = doc.createExtension(KHRMaterialsUnlit);
    const specGloss = doc.createExtension(KHRMaterialsPBRSpecularGlossiness);
    const clearcoat = doc.createExtension(KHRMaterialsClearcoat);
    doc.createExtension(KHRMaterialsVariants);

    const png = encodePng(3, 5);
    const unnamedTexture = doc.createTexture().setMimeType('image/png').setImage(png);
    const uriTexture = doc
      .createTexture()
      .setMimeType('image/png')
      .setURI('textures/coat.png')
      .setImage(encodePng(8, 8));
    const unnamedLeft = doc.createTexture(); // no name, no URI, no image

    const unlitMat: Material = doc
      .createMaterial('MAT_screen__glow')
      .setExtension('KHR_materials_unlit', unlit.createUnlit());
    const sgMat = doc
      .createMaterial('Legacy')
      .setExtension('KHR_materials_pbrSpecularGlossiness', specGloss.createPBRSpecularGlossiness());
    const coatMat = doc
      .createMaterial()
      .setBaseColorTexture(unnamedTexture)
      .setNormalTexture(unnamedTexture)
      .setOcclusionTexture(unnamedLeft)
      .setExtension(
        'KHR_materials_clearcoat',
        clearcoat.createClearcoat().setClearcoatTexture(uriTexture),
      );
    doc.createMaterial('MAT_unused__thing');

    doc
      .createScene()
      .addChild(doc.createNode('A').setMesh(createBox(doc, buffer, 'A', [1, 1, 1], unlitMat)))
      .addChild(doc.createNode('B').setMesh(createBox(doc, buffer, 'B', [1, 1, 1], sgMat)))
      .addChild(doc.createNode('C').setMesh(createBox(doc, buffer, 'C', [1, 1, 1], coatMat)));

    const { materials, textures } = inspectDocument(doc);
    const [screen, legacy, coat, unused] = materials.items;
    expect(screen).toMatchObject({
      model: 'unlit',
      slot: 'screen',
      variant: 'glow',
      extensions: ['KHR_materials_unlit'],
    });
    expect(legacy).toMatchObject({ model: 'specular-glossiness', slot: null, variant: null });
    expect(coat?.name).toBe('material-2');
    expect(coat?.textures).toEqual([
      'baseColor:texture-0',
      'normal:texture-0',
      'occlusion:texture-2',
      'clearcoat:textures/coat.png',
    ]);
    expect(coat?.missingTextures).toEqual(['texture-2']);
    expect(unused?.usedByPrimitives).toBe(0);
    expect(materials.unsupportedFeatures).toEqual([
      'KHR_materials_pbrSpecularGlossiness',
      'KHR_materials_variants',
    ]);

    expect(textures.items.map((t) => t.name)).toEqual([
      'texture-0',
      'textures/coat.png',
      'texture-2',
    ]);
    expect(textures.items[0]).toMatchObject({
      width: 3,
      height: 5,
      powerOfTwo: false,
      usage: ['material-2.baseColor', 'material-2.normal'],
    });
    expect(textures.items[1]?.usage).toEqual(['material-2.clearcoat']);
    expect(textures.items[2]).toMatchObject({ mimeType: '', compression: 'unknown', bytes: 0 });
  });

  it('derives LOD levels from node names, then mesh names, and reports gaps', () => {
    const doc = new Document();
    const buffer = doc.createBuffer();
    const scene = doc.createScene();
    scene.addChild(
      doc.createNode('Table_LOD0').setMesh(createGrid(doc, buffer, 'TableHigh', 4, 1, null)),
    );
    scene.addChild(
      doc.createNode('TableLow').setMesh(createGrid(doc, buffer, 'Table_LOD2', 1, 1, null)),
    );
    scene.addChild(
      doc.createNode('Vase_LOD1').setMesh(createGrid(doc, buffer, 'Vase', 2, 1, null)),
    );
    scene.addChild(
      doc.createNode('Lamp_LOD1').setMesh(createGrid(doc, buffer, 'Lamp1', 2, 1, null)),
    );
    scene.addChild(
      doc.createNode('Lamp_LOD2').setMesh(createGrid(doc, buffer, 'Lamp2', 1, 1, null)),
    );
    scene.addChild(doc.createNode('Plain').setMesh(createGrid(doc, buffer, 'Plain', 1, 1, null)));

    const { lods } = inspectDocument(doc);
    expect(lods.levels).toEqual([
      { level: 0, nodes: 2, triangles: 32 + 2 },
      { level: 1, nodes: 2, triangles: 8 + 8 },
      { level: 2, nodes: 2, triangles: 2 + 2 },
    ]);
    // Table has 0 and 2 (missing 1); Lamp has 1 and 2 (missing 0); Vase alone is not a set.
    expect(lods.missingLevels).toEqual([0, 1]);
  });

  it('counts primitives of meshes that no node references without rendering them', () => {
    const doc = new Document();
    const buffer = doc.createBuffer();
    createBox(doc, buffer, 'Orphan', [1, 1, 1], null);
    const { geometry } = inspectDocument(doc);
    expect(geometry.meshes).toBe(1);
    expect(geometry.primitives).toBe(1);
    expect(geometry.triangles).toBe(0);
    expect(geometry.drawCallsEstimate).toBe(0);
  });
});

describe('unsupportedExtensions', () => {
  it('returns sorted unique names outside the three.js allow-list', () => {
    expect(
      unsupportedExtensions([
        'KHR_texture_basisu',
        'KHR_materials_variants',
        'EXT_foo',
        'KHR_materials_variants',
      ]),
    ).toEqual(['EXT_foo', 'KHR_materials_variants']);
    expect(
      unsupportedExtensions(['KHR_draco_mesh_compression', 'EXT_meshopt_compression']),
    ).toEqual([]);
  });
});
