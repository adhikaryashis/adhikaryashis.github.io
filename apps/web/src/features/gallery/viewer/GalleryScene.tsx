'use client';

import type { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { Canvas, useFrame, useThree } from '@react-three/fiber/legacy';
import { TIER_SETTINGS, type QualityTier } from '@studio/three-engine/capabilities';
import { disposeObject3D } from '@studio/three-engine/disposal';
import { runtimeLighting, resolveLighting } from '@studio/three-engine/lighting';
import {
  clamp,
  easeInOut,
  focalLengthToFov,
  frameDistance,
  kelvinToHex,
} from '@studio/three-engine/math';
import { type MutableRefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Color,
  type Group,
  type Light,
  type Mesh,
  MeshStandardMaterial,
  NeutralToneMapping,
  SRGBColorSpace,
  type Object3D,
  PerspectiveCamera,
  PMREMGenerator,
  type Texture,
  TextureLoader,
  Vector3,
  type Material,
  type WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { clearTextureCache } from '@/features/studio/three/materials';
import { withBasePath } from '@/lib/base-path';
import { hostKtx2Worker } from '@/lib/ktx2';
import { ViewerMaterials } from './materials';
import { buildEnvironment, layoutExtent, type PlacedLight } from './procedural';
import type { Vec3, ViewerEnvironment, ViewerFile, ViewerSelection } from './types';

/**
 * The gallery's interactive 3D view (lazy chunk, loaded on "Load 3D").
 *
 * Source:
 * - an owner-approved, published Blender GLB when the environment is in the
 *   published manifest (KTX2 + Meshopt, decoders self-hosted in /vendor), or
 * - a real-time preview generated from the same layout the Blender scene is
 *   built from (no downloads at all).
 *
 * Rendering is on demand: the GPU is idle unless the view changes.
 */

export interface GallerySceneHandle {
  resetView(): void;
}

export interface GallerySceneProps {
  environment: ViewerEnvironment;
  selection: ViewerSelection;
  /** Viewpoint to frame; a new nonce re-frames the same viewpoint. */
  viewpoint: { id: string; nonce: number };
  tier: QualityTier;
  /**
   * Published GLBs to load in order: a quick first view (light tier), then the device's
   * tier, swapped in once compiled. Ignored for the procedural preview.
   */
  files: ViewerFile[];
  reducedMotion: boolean;
  hotspotRefs: MutableRefObject<Map<string, HTMLElement>>;
  handleRef: MutableRefObject<GallerySceneHandle | null>;
  onProgress(progress: number, stage: string): void;
  onReady(source: 'published' | 'preview'): void;
  onError(message: string): void;
}

const MAX_PRACTICALS = 8;
const ANATOMY_FOV = 40;
const MATERIAL_NAME = /^MAT_([a-z0-9-]+)__([a-z0-9-]+)/;

/* ── Loading ─────────────────────────────────────────────────────────────── */

interface LoadedScene {
  root: Group;
  layers: Map<string, Object3D>;
  basePositions: Map<Object3D, Vector3>;
  /** Practical lights placed by us (preview) — null when the GLB brings its own. */
  practicals: PlacedLight[] | null;
  /** GLB: meshes with their authored material, for slot swaps. */
  authored: { mesh: Mesh; slot: string; variant: string; material: Material }[];
  /** GLB: punctual lights with their exported intensity. */
  glbLights: { light: Light; base: number }[];
  /** Meshes carrying a baked ray-traced lightmap (uv1), keyed by LYR_ layer. */
  lightmapped: { mesh: Mesh; layer: string }[];
  /** Lightmap normalisation scale written by the bake. */
  lightmapScale: number;
  source: 'published' | 'preview';
}

type SharedKtx2 = KTX2Loader;

let ktx2Shared: { loader: SharedKtx2; users: number } | null = null;

/** One KTX2 transcoder worker pool for the model and its lightmaps (three warns about several). */
async function acquireKtx2(renderer: WebGLRenderer): Promise<SharedKtx2> {
  const { KTX2Loader } = await import('three/examples/jsm/loaders/KTX2Loader.js');
  if (!ktx2Shared) {
    ktx2Shared = {
      loader: hostKtx2Worker(
        new KTX2Loader(),
        withBasePath('/vendor/three-0.187.0/basis/'),
      ).detectSupport(renderer),
      users: 0,
    };
  }
  ktx2Shared.users++;
  return ktx2Shared.loader;
}

function releaseKtx2(): void {
  if (!ktx2Shared) return;
  ktx2Shared.users--;
  if (ktx2Shared.users <= 0) {
    ktx2Shared.loader.dispose();
    ktx2Shared = null;
  }
}

async function loadPublished(
  url: string,
  bytes: number,
  renderer: WebGLRenderer,
  shadows: boolean,
  onProgress: (fraction: number) => void,
): Promise<LoadedScene> {
  const [{ GLTFLoader }, { MeshoptDecoder }, ktx2] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
    acquireKtx2(renderer),
  ]);
  const loader = new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  try {
    const gltf = await loader.loadAsync(url, (event) => {
      const total = event.total || bytes;
      if (total > 0) onProgress(clamp(event.loaded / total, 0, 1));
    });
    const root = gltf.scene as unknown as Group;
    const layers = new Map<string, Object3D>();
    const basePositions = new Map<Object3D, Vector3>();
    const authored: LoadedScene['authored'] = [];
    const glbLights: LoadedScene['glbLights'] = [];
    const lightmapped: LoadedScene['lightmapped'] = [];
    const perLayer = new Map<string, Material>();
    root.traverse((node) => {
      const layer = node.userData.lightmap;
      const bakedMesh = node as Mesh;
      if (typeof layer === 'string' && bakedMesh.isMesh && !Array.isArray(bakedMesh.material)) {
        // One material instance per (material, layer): each layer has its own lightmap.
        const key = `${bakedMesh.material.uuid}:${layer}`;
        let material = perLayer.get(key);
        if (!material) {
          material = bakedMesh.material.clone();
          perLayer.set(key, material);
        }
        bakedMesh.material = material;
        lightmapped.push({ mesh: bakedMesh, layer });
      }
      if (node.name.startsWith('LYR_')) {
        layers.set(node.name.slice(4), node);
        basePositions.set(node, node.position.clone());
      }
      const light = node as Light;
      if (light.isLight) glbLights.push({ light, base: light.intensity });
      const mesh = node as Mesh;
      if (mesh.isMesh) {
        // Baked scenes carry their (ray-traced) shadows in the lightmaps.
        mesh.castShadow = shadows && typeof mesh.userData.lightmap !== 'string';
        mesh.receiveShadow = mesh.castShadow;
        const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        const match = material ? MATERIAL_NAME.exec(material.name) : null;
        if (material && match?.[1] && match[2])
          authored.push({ mesh, slot: match[1], variant: match[2], material });
      }
    });
    return {
      root,
      layers,
      basePositions,
      practicals: null,
      authored,
      glbLights,
      lightmapped,
      lightmapScale: lightmapScaleOf(root),
      source: 'published',
    };
  } finally {
    releaseKtx2();
  }
}

function buildPreview(
  environment: ViewerEnvironment,
  materials: ViewerMaterials,
  selection: ViewerSelection,
  shadows: boolean,
): LoadedScene {
  const built = buildEnvironment(
    environment.layout,
    environment.dimensions,
    environment.layers.map((layer) => layer.id),
    (slot) => materials.resolve(slot, selection.materials),
    shadows,
  );
  const basePositions = new Map<Object3D, Vector3>();
  for (const group of built.layers.values()) basePositions.set(group, group.position.clone());
  return {
    root: built.root,
    layers: built.layers,
    basePositions,
    practicals: [...built.lights].sort((a, b) => b.power - a.power).slice(0, MAX_PRACTICALS),
    authored: [],
    glbLights: [],
    lightmapped: [],
    lightmapScale: 1,
    source: 'preview',
  };
}

/* ── Scene parts ─────────────────────────────────────────────────────────── */

function EnvironmentLight() {
  const { renderer, scene, invalidate } = useThree();
  useEffect(() => {
    const pmrem = new PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const target = pmrem.fromScene(room, 0.04);
    scene.environment = target.texture;
    invalidate();
    return () => {
      scene.environment = null;
      target.dispose();
      pmrem.dispose();
      disposeObject3D(room);
    };
  }, [renderer, scene, invalidate]);
  return null;
}

/** Which baked anchor (day/night) and strength each lighting preset uses. */
const BAKED_PRESETS: Record<string, { anchor: 'day' | 'night'; strength: number }> = {
  morning: { anchor: 'day', strength: 0.9 },
  afternoon: { anchor: 'day', strength: 1 },
  'golden-hour': { anchor: 'day', strength: 0.82 },
  evening: { anchor: 'night', strength: 0.8 },
  night: { anchor: 'night', strength: 1 },
};

function lightmapScaleOf(root: Object3D): number {
  const raw: unknown = root.userData.lightmaps;
  try {
    const parsed = (typeof raw === 'string' ? JSON.parse(raw) : raw) as { intensity?: unknown };
    return typeof parsed?.intensity === 'number' && parsed.intensity > 0 ? parsed.intensity : 1;
  } catch {
    return 1;
  }
}

/**
 * Applies the Cycles-baked lightmaps for the preset's anchor (day or night). Textures load on
 * demand — only the anchor in use is fetched — and are shared across tier swaps.
 */
function useBakedLighting(
  enabled: boolean,
  environment: ViewerEnvironment,
  loaded: LoadedScene,
  presetId: string,
) {
  const { renderer, invalidate } = useThree();
  const cache = useRef(new Map<string, Promise<Texture>>());
  const ktx2 = useRef<SharedKtx2 | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const { anchor, strength } = BAKED_PRESETS[presetId] ?? { anchor: 'day', strength: 1 };
    const load = async (url: string): Promise<Texture> => {
      if (url.endsWith('.ktx2')) {
        ktx2.current ??= await acquireKtx2(renderer);
        return ktx2.current.loadAsync(url);
      }
      const texture = await new TextureLoader().loadAsync(url);
      texture.flipY = false;
      return texture;
    };
    const textureFor = (url: string) => {
      let pending = cache.current.get(url);
      if (!pending) {
        pending = load(url).then((texture) => {
          texture.channel = 1;
          // Lightmaps ship sRGB-encoded (see automation convertLightmaps); the GPU decodes them.
          texture.colorSpace = SRGBColorSpace;
          return texture;
        });
        cache.current.set(url, pending);
      }
      return pending;
    };
    (async () => {
      const byLayer = new Map(
        environment.lightmaps
          .filter((map) => map.preset === anchor)
          .map((map) => [map.layer, map.url]),
      );
      for (const { mesh, layer } of loaded.lightmapped) {
        const url = byLayer.get(layer);
        if (!url) continue;
        const texture = await textureFor(url);
        if (cancelled) return;
        const material = mesh.material as MeshStandardMaterial;
        if (material.lightMap !== texture) {
          material.lightMap = texture;
          material.needsUpdate = true;
        }
        material.lightMapIntensity = strength * loaded.lightmapScale * Math.PI;
      }
      invalidate();
    })().catch(() => {
      // A missing lightmap leaves the environment-map lighting in place.
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, environment.lightmaps, loaded, presetId, renderer, invalidate]);

  useEffect(
    () => () => {
      for (const pending of cache.current.values())
        void pending.then((texture) => texture.dispose());
      cache.current.clear();
      if (ktx2.current) {
        ktx2.current = null;
        releaseKtx2();
      }
    },
    [],
  );
}

function Lighting({
  environment,
  selection,
  loaded,
  materials,
  shadows,
  shadowMapSize,
}: {
  environment: ViewerEnvironment;
  selection: ViewerSelection;
  loaded: LoadedScene;
  materials: ViewerMaterials;
  shadows: boolean;
  shadowMapSize: number;
}) {
  const preset = runtimeLighting(selection.lighting);
  const resolved = resolveLighting(preset, 18);
  const { renderer, scene, invalidate } = useThree();
  const baked = loaded.lightmapped.length > 0 && environment.lightmaps.length > 0;
  useBakedLighting(baked, environment, loaded, selection.lighting);
  const extent = layoutExtent(environment.layout, environment.dimensions) + 1;
  const groundDrop =
    Math.min(0, ...environment.layers.map((layer) => layer.explodeOffset[1])) - 0.3;

  useEffect(() => {
    renderer.toneMapping = NeutralToneMapping;
    renderer.toneMappingExposure = preset.exposure;
    scene.environmentIntensity = 0.1 + preset.sky.intensity * 0.2;
    materials.setEmissiveScale(preset.practicals);
    // Published GLB: scale the exported fixtures and emissive shades.
    for (const { light, base } of loaded.glbLights) {
      light.intensity = base * preset.practicals;
      // With baked lighting the lamps' light is already in the lightmaps.
      light.visible = !baked && preset.practicals > 0;
    }
    loaded.root.traverse((node) => {
      const mesh = node as Mesh;
      if (!mesh.isMesh) return;
      const material = mesh.material as MeshStandardMaterial;
      if (material instanceof MeshStandardMaterial && material.name.startsWith('MAT_light')) {
        material.userData.emissiveBase ??= material.emissiveIntensity;
        material.emissiveIntensity =
          (material.userData.emissiveBase as number) * (0.2 + preset.practicals);
      }
    });
    invalidate();
  }, [renderer, scene, preset, materials, loaded, invalidate, baked]);

  return (
    <>
      <color attach="background" args={[preset.background]} />
      {baked ? null : (
        <hemisphereLight args={[preset.sky.color, preset.sky.ground, preset.sky.intensity * 0.5]} />
      )}
      {baked ? null : (
        <directionalLight
          position={resolved.sunPosition}
          color={resolved.sunColor}
          intensity={resolved.sunIntensity * 1.15}
          castShadow={shadows}
          shadow-mapSize={[shadowMapSize, shadowMapSize]}
          shadow-bias={-0.0003}
          shadow-normalBias={0.025}
          shadow-camera-left={-extent}
          shadow-camera-right={extent}
          shadow-camera-top={extent}
          shadow-camera-bottom={-extent}
          shadow-camera-near={1}
          shadow-camera-far={60}
        />
      )}
      {!baked && preset.practicals > 0 && loaded.practicals
        ? loaded.practicals.map((light, index) =>
            light.kind === 'spot' ? (
              <spotLight
                key={index}
                position={light.position}
                color={kelvinToHex(light.kelvin)}
                intensity={(light.power / 30) * 6 * preset.practicals}
                angle={0.62}
                penumbra={0.65}
                distance={6}
                decay={2}
                target-position={[light.position[0], 0, light.position[2]]}
              />
            ) : (
              <pointLight
                key={index}
                position={light.position}
                color={kelvinToHex(light.kelvin)}
                intensity={(light.power / 30) * 3 * preset.practicals}
                distance={6}
                decay={2}
              />
            ),
          )
        : null}
      {/* Ground beyond the glazing, so the view out never ends in a void.
          It sinks with the floor layer when the layers are separated. */}
      <mesh
        rotation-x={-Math.PI / 2}
        position={[0, -0.21 + groundDrop * easeInOut(clamp(selection.explode, 0, 1)), 0]}
        receiveShadow={shadows}
      >
        <circleGeometry args={[60, 48]} />
        <meshStandardMaterial color={new Color(preset.sky.ground)} roughness={0.95} />
      </mesh>
    </>
  );
}

/** Applies material choices and the explode amount to the loaded scene. */
function SceneState({
  loaded,
  environment,
  selection,
  materials,
}: {
  loaded: LoadedScene;
  environment: ViewerEnvironment;
  selection: ViewerSelection;
  materials: ViewerMaterials;
}) {
  const invalidate = useThree((state) => state.invalidate);
  const bakedSwaps = useRef(new Map<string, MeshStandardMaterial>());
  useEffect(
    () => () => {
      for (const material of bakedSwaps.current.values()) material.dispose();
      bakedSwaps.current.clear();
    },
    [],
  );

  useEffect(() => {
    if (loaded.source === 'preview') {
      loaded.root.traverse((node) => {
        const mesh = node as Mesh;
        const slot = mesh.userData.slot as string | undefined;
        if (mesh.isMesh && slot) mesh.material = materials.resolve(slot, selection.materials);
      });
    } else {
      for (const entry of loaded.authored) {
        const chosen = selection.materials[entry.slot];
        if (!chosen || chosen === entry.variant) {
          entry.mesh.material = entry.material;
          continue;
        }
        const resolved = materials.resolve(entry.slot, selection.materials);
        const layer = entry.mesh.userData.lightmap;
        if (typeof layer !== 'string') {
          entry.mesh.material = resolved;
          continue;
        }
        // Baked meshes keep their layer's lightmap on the swapped finish.
        const key = `${resolved.uuid}:${layer}`;
        let swapped = bakedSwaps.current.get(key);
        if (!swapped) {
          swapped = resolved.clone() as MeshStandardMaterial;
          bakedSwaps.current.set(key, swapped);
        }
        const baked = entry.mesh.material as MeshStandardMaterial;
        const source = entry.material as MeshStandardMaterial;
        swapped.lightMap = source.lightMap ?? baked.lightMap ?? null;
        swapped.lightMapIntensity = source.lightMapIntensity;
        swapped.needsUpdate = true;
        entry.mesh.material = swapped;
      }
    }
    invalidate();
  }, [loaded, materials, selection.materials, invalidate]);

  useEffect(() => {
    const t = easeInOut(clamp(selection.explode, 0, 1));
    for (const layer of environment.layers) {
      const node = loaded.layers.get(layer.id);
      const base = node ? loaded.basePositions.get(node) : undefined;
      if (!node || !base) continue;
      node.position.set(
        base.x + layer.explodeOffset[0] * t,
        base.y + layer.explodeOffset[1] * t,
        base.z + layer.explodeOffset[2] * t,
      );
    }
    invalidate();
  }, [loaded, environment.layers, selection.explode, invalidate]);

  return <primitive object={loaded.root} />;
}

interface Flight {
  fromPosition: Vector3;
  fromTarget: Vector3;
  toPosition: Vector3;
  toTarget: Vector3;
  fromFov: number;
  toFov: number;
  start: number;
  duration: number;
}

function CameraRig({
  environment,
  viewpoint,
  explode,
  reducedMotion,
  hotspotRefs,
  handleRef,
}: {
  environment: ViewerEnvironment;
  viewpoint: { id: string; nonce: number };
  explode: number;
  reducedMotion: boolean;
  hotspotRefs: MutableRefObject<Map<string, HTMLElement>>;
  handleRef: MutableRefObject<GallerySceneHandle | null>;
}) {
  const { camera, renderer, invalidate, size } = useThree();
  const controlsRef = useRef<OrbitControls | null>(null);
  const flight = useRef<Flight | null>(null);
  const projected = useMemo(() => new Vector3(), []);
  const { orbit } = environment;

  useEffect(() => {
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !reducedMotion;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.rotateSpeed = 0.55;
    controls.zoomSpeed = 0.7;
    controls.target.set(...orbit.target);
    controls.addEventListener('change', () => invalidate());
    controlsRef.current = controls;
    return () => {
      controls.dispose();
      controlsRef.current = null;
    };
  }, [camera, renderer, orbit.target, reducedMotion, invalidate]);

  const aspect = size.width / Math.max(1, size.height);
  const lifted = explode > 0.01;

  /** Flies (or, under reduced motion, cuts) to a camera pose. */
  const flyTo = useCallback(
    (toPosition: Vector3, toTarget: Vector3, toFov: number, instant: boolean) => {
      const controls = controlsRef.current;
      if (!controls || !(camera instanceof PerspectiveCamera)) return;
      if (instant) {
        camera.position.copy(toPosition);
        controls.target.copy(toTarget);
        camera.fov = toFov;
        camera.updateProjectionMatrix();
        controls.update();
        flight.current = null;
      } else {
        flight.current = {
          fromPosition: camera.position.clone(),
          fromTarget: controls.target.clone(),
          toPosition,
          toTarget,
          fromFov: camera.fov,
          toFov,
          start: performance.now(),
          duration: 1100,
        };
      }
      invalidate();
    },
    [camera, invalidate],
  );

  // Separating the layers lifts them through the ceiling: step outside to an
  // elevated "anatomy" view while they are apart, and back in afterwards.
  const anatomy = useMemo(() => {
    const { width, depth, height } = environment.dimensions;
    const spread = Math.max(0, ...environment.layers.map((layer) => layer.explodeOffset[1]));
    const radius = Math.hypot(width / 2, depth / 2, (height + spread) / 2);
    const distance = frameDistance(radius, ANATOMY_FOV, aspect) * 0.9;
    const position = new Vector3(0.85, 1.45, 1.1).normalize().multiplyScalar(distance);
    return {
      position: position.add(new Vector3(0, height / 2, 0)),
      target: new Vector3(0, (height + spread) / 2 - 0.4, 0),
      distance,
    };
  }, [environment.dimensions, environment.layers, aspect]);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    controls.minDistance = orbit.minDistance;
    controls.maxDistance = lifted
      ? Math.max(orbit.maxDistance, anatomy.distance * 1.4)
      : orbit.maxDistance;
    controls.minPolarAngle = (orbit.minPolarDeg * Math.PI) / 180;
    controls.maxPolarAngle =
      ((lifted ? Math.min(orbit.maxPolarDeg, 85) : orbit.maxPolarDeg) * Math.PI) / 180;
    invalidate();
  }, [lifted, orbit, anatomy.distance, invalidate]);

  const wasLifted = useRef(false);
  useEffect(() => {
    if (lifted === wasLifted.current) return;
    wasLifted.current = lifted;
    if (lifted) {
      flyTo(anatomy.position.clone(), anatomy.target.clone(), ANATOMY_FOV, reducedMotion);
      return;
    }
    const view =
      environment.viewpoints.find((candidate) => candidate.id === viewpoint.id) ??
      environment.viewpoints[0];
    if (view)
      flyTo(
        new Vector3(...view.position),
        new Vector3(...view.target),
        focalLengthToFov(view.focalLengthMm),
        reducedMotion,
      );
    // Only the lift transition triggers this; viewpoint changes are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lifted]);

  // Frame a viewpoint (fly, or jump under reduced motion / on first frame).
  useEffect(() => {
    const view =
      environment.viewpoints.find((candidate) => candidate.id === viewpoint.id) ??
      environment.viewpoints[0];
    if (!view) return;
    flyTo(
      new Vector3(...view.position),
      new Vector3(...view.target),
      focalLengthToFov(view.focalLengthMm),
      reducedMotion || viewpoint.nonce === 0,
    );
  }, [viewpoint, environment.viewpoints, reducedMotion, flyTo]);

  useEffect(() => {
    handleRef.current = {
      resetView: () => {
        const view = environment.viewpoints.find(
          (candidate) => candidate.id === environment.defaultViewpoint,
        );
        const controls = controlsRef.current;
        if (!view || !controls || !(camera instanceof PerspectiveCamera)) return;
        camera.position.set(...view.position);
        controls.target.set(...view.target);
        camera.fov = focalLengthToFov(view.focalLengthMm);
        camera.updateProjectionMatrix();
        controls.update();
        invalidate();
      },
    };
    return () => {
      handleRef.current = null;
    };
  }, [environment, camera, handleRef, invalidate]);

  const boundsMin = useMemo(() => new Vector3(...orbit.bounds.min), [orbit.bounds.min]);
  const boundsMax = useMemo(() => new Vector3(...orbit.bounds.max), [orbit.bounds.max]);

  useFrame(() => {
    const controls = controlsRef.current;
    if (!controls || !(camera instanceof PerspectiveCamera)) return;
    const active = flight.current;
    if (active) {
      const t = clamp((performance.now() - active.start) / active.duration, 0, 1);
      const k = easeInOut(t);
      camera.position.lerpVectors(active.fromPosition, active.toPosition, k);
      controls.target.lerpVectors(active.fromTarget, active.toTarget, k);
      camera.fov = active.fromFov + (active.toFov - active.fromFov) * k;
      camera.updateProjectionMatrix();
      if (t >= 1) flight.current = null;
      invalidate();
    }
    if (controls.update()) invalidate();
    // Stay inside the room unless the layers are exploded.
    if (explode <= 0.01 && !active) {
      const before = camera.position.clone();
      camera.position.clamp(boundsMin, boundsMax);
      if (!before.equals(camera.position)) controls.update();
    }
    // Project hotspot anchors to screen space (DOM buttons, no React renders).
    const hide = explode > 0.05;
    for (const hotspot of environment.hotspots) {
      const element = hotspotRefs.current.get(hotspot.id);
      if (!element) continue;
      projected.set(...hotspot.position).project(camera);
      const visible =
        !hide && projected.z < 1 && Math.abs(projected.x) < 1.05 && Math.abs(projected.y) < 1.05;
      element.dataset.visible = visible ? 'true' : 'false';
      if (visible) {
        const x = ((projected.x + 1) / 2) * size.width;
        const y = ((1 - projected.y) / 2) * size.height;
        element.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      }
    }
  });

  return null;
}

/* ── Root ────────────────────────────────────────────────────────────────── */

function SceneContents(props: GallerySceneProps) {
  const { environment, selection, tier, files, onProgress, onReady, onError } = props;
  const settings = TIER_SETTINGS[tier];
  const { renderer, scene, camera, invalidate } = useThree();
  const library = useMemo(
    () => new Map(environment.materials.map((material) => [material.id, material])),
    [environment.materials],
  );
  const materials = useMemo(
    () => new ViewerMaterials(library, settings.textureSize),
    [library, settings.textureSize],
  );
  const [loaded, setLoaded] = useState<LoadedScene | null>(null);
  const initialSelection = useRef(selection);
  const callbacks = useRef({ onProgress, onReady, onError });
  callbacks.current = { onProgress, onReady, onError };

  const fileKey = files.map((file) => file.url).join('|');
  useEffect(() => {
    let cancelled = false;
    const owned: LoadedScene[] = [];
    let shown: LoadedScene | null = null;
    const prepare = async (result: LoadedScene) => {
      scene.add(result.root);
      // compileAsync() logs a warning when KHR_parallel_shader_compile is
      // missing (Firefox, headless Chromium); fall back to a sync compile.
      if (renderer.extensions.has('KHR_parallel_shader_compile')) {
        await renderer.compileAsync(scene, camera);
      } else {
        renderer.compile(scene, camera);
      }
      scene.remove(result.root);
    };
    (async () => {
      try {
        if (!environment.glb || files.length === 0) {
          callbacks.current.onProgress(0.35, 'Building the room');
          // Yield so the progress update paints before the synchronous build.
          await new Promise((resolve) => setTimeout(resolve, 30));
          const result = buildPreview(
            environment,
            materials,
            initialSelection.current,
            settings.shadows,
          );
          owned.push(result);
          if (cancelled) return;
          callbacks.current.onProgress(0.9, 'Preparing materials and light');
          await prepare(result);
          if (!cancelled) setLoaded(result);
          return;
        }
        // Progressive: the first file gives a quick view; later ones swap in once compiled.
        for (const [index, file] of files.entries()) {
          const first = index === 0;
          if (first) callbacks.current.onProgress(0.2, 'Downloading the 3D model');
          const result = await loadPublished(
            file.url,
            file.bytes,
            renderer,
            settings.shadows,
            (f) => {
              if (first) callbacks.current.onProgress(0.2 + f * 0.65, 'Downloading the 3D model');
            },
          );
          owned.push(result);
          if (cancelled) return;
          if (first) callbacks.current.onProgress(0.9, 'Preparing materials and light');
          await prepare(result);
          if (cancelled) return;
          const previous = shown;
          shown = result;
          setLoaded(result);
          if (previous) {
            // Dispose the replaced tier after the swap has rendered.
            owned.splice(owned.indexOf(previous), 1);
            requestAnimationFrame(() =>
              requestAnimationFrame(() => disposeObject3D(previous.root)),
            );
          }
        }
      } catch (error) {
        if (!cancelled)
          callbacks.current.onError(
            error instanceof Error ? error.message : 'The 3D view could not be loaded.',
          );
      }
    })();
    return () => {
      cancelled = true;
      for (const result of owned) disposeObject3D(result.root);
    };
    // fileKey stands in for `files` (a new array each render).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [environment, materials, renderer, scene, camera, fileKey, settings.shadows]);

  useEffect(
    () => () => {
      materials.dispose();
      clearTextureCache();
    },
    [materials],
  );

  // Report ready after the first frame with the loaded scene has rendered.
  const reported = useRef(false);
  useFrame(() => {
    if (!loaded || reported.current) return;
    reported.current = true;
    requestAnimationFrame(() => callbacks.current.onReady(loaded.source));
  });
  useEffect(() => {
    if (loaded) invalidate();
  }, [loaded, invalidate]);

  return (
    <>
      <EnvironmentLight />
      <CameraRig
        environment={environment}
        viewpoint={props.viewpoint}
        explode={selection.explode}
        reducedMotion={props.reducedMotion}
        hotspotRefs={props.hotspotRefs}
        handleRef={props.handleRef}
      />
      {loaded ? (
        <>
          <Lighting
            environment={environment}
            selection={selection}
            loaded={loaded}
            materials={materials}
            shadows={settings.shadows}
            shadowMapSize={settings.shadowMapSize}
          />
          <SceneState
            loaded={loaded}
            environment={environment}
            selection={selection}
            materials={materials}
          />
        </>
      ) : null}
    </>
  );
}

export default function GalleryScene(props: GallerySceneProps) {
  const settings = TIER_SETTINGS[props.tier];
  const start = props.environment.viewpoints.find(
    (view) => view.id === props.environment.defaultViewpoint,
  );
  const position: Vec3 = start?.position ?? [0, 1.6, 3];
  return (
    <Canvas
      frameloop="demand"
      dpr={[1, settings.maxDpr]}
      camera={{
        position,
        fov: start ? focalLengthToFov(start.focalLengthMm) : 50,
        near: 0.05,
        far: 200,
      }}
      gl={{
        antialias: settings.antialias,
        powerPreference: 'high-performance',
        shadows: settings.shadows ? 'percentage' : false,
      }}
      aria-label={`Interactive 3D view of the ${props.environment.title}. Drag to look around, scroll or pinch to zoom; use the controls panel to change views, finishes and light.`}
      role="img"
    >
      <SceneContents {...props} />
    </Canvas>
  );
}
