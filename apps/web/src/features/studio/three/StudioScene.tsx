'use client';

import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber/legacy';
import { TIER_SETTINGS, type QualityTier } from '@studio/three-engine/capabilities';
import { disposeMaterial, disposeObject3D } from '@studio/three-engine/disposal';
import { resolveLighting, runtimeLighting } from '@studio/three-engine/lighting';
import { frameDistance } from '@studio/three-engine/math';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  type Group,
  LineBasicMaterial,
  LineLoop,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  PMREMGenerator,
  Plane,
  Raycaster,
  RepeatWrapping,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  SRGBColorSpace,
  Texture,
  Vector2,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { ModelTemplate } from '../custom/importers';
import { loadTemplate } from '../custom/runtime';
import { furniture, ROOM_SURFACES } from '../logic/catalog';
import { customTextureIdOf } from '../logic/custom';
import { pieceShape } from '../logic/geometry';
import { roomBounds, roomOutline } from '../logic/room';
import type { StudioAction, StudioDesign, StudioItem } from '../logic/state';
import type { StudioMaterial } from '../types';
import { clearTextureCache, createStudioMaterial } from './materials';
import { furnitureParts, lightAnchor, type Part } from './parts';
import { buildRoomShell, SLAB_DEPTH, type MeshData } from './roomGeometry';

export interface StudioSceneHandle {
  /** Renders the current view and returns it as a PNG blob. */
  capture(): Promise<Blob | null>;
  resetView(): void;
}

/** A visitor's own texture, as the scene needs it. */
export interface SceneTexture {
  tileSize: number;
  roughness: number;
  blob: Blob;
}

interface StudioSceneProps {
  design: StudioDesign;
  selected: string | null;
  materials: readonly StudioMaterial[];
  tier: QualityTier;
  dispatch: Dispatch<StudioAction>;
  handleRef: MutableRefObject<StudioSceneHandle | null>;
  onReady(): void;
  /** The visitor's own textures, by texture id. */
  customTextures: ReadonlyMap<string, SceneTexture>;
  /** Ids of the visitor's own models stored in this browser. */
  customModels: ReadonlySet<string>;
}

const ACCENT = '#b07a43';
const DRAG_SNAP = 0.05;
const deg = (value: number) => (value * Math.PI) / 180;

/* ── Shared geometry (unit primitives, scaled per part) ───────────────────── */

const UNIT_BOX = new BoxGeometry(1, 1, 1);
const UNIT_SPHERE = new SphereGeometry(1, 20, 14);
const cylinderCache = new Map<string, CylinderGeometry>();
function unitCylinder(rTop: number, rBottom: number): CylinderGeometry {
  const ratio = rBottom === 0 ? 1 : Math.round((rTop / rBottom) * 100) / 100;
  const key = String(ratio);
  let geometry = cylinderCache.get(key);
  if (!geometry) {
    geometry = new CylinderGeometry(ratio, 1, 1, 28);
    cylinderCache.set(key, geometry);
  }
  return geometry;
}

function partTransform(part: Part): { geometry: BufferGeometry; scale: [number, number, number] } {
  const [a, b, c] = part.size;
  if (part.shape === 'box') return { geometry: UNIT_BOX, scale: [a, b, c] };
  if (part.shape === 'sphere') return { geometry: UNIT_SPHERE, scale: [a, b, c] };
  return { geometry: unitCylinder(a, c), scale: [c, b, c] };
}

/* ── Materials ───────────────────────────────────────────────────────────── */

/** Furniture parts have unit UVs per face; textures assume faces of about this size (m). */
const FURNITURE_FACE = 0.6;

function useMaterialLibrary(
  materials: readonly StudioMaterial[],
  textureSize: number,
  customTextures: ReadonlyMap<string, SceneTexture>,
  invalidate: () => void,
) {
  const library = useMemo(() => {
    const cache = new Map<string, Material>();
    const fixed = new Map<string, MeshStandardMaterial>();
    const byId = new Map(materials.map((material) => [material.id, material]));
    const bitmaps = new Map<string, Promise<ImageBitmap | null>>();
    let disposed = false;

    const bitmap = (id: string, blob: Blob) => {
      let pending = bitmaps.get(id);
      if (!pending) {
        pending = createImageBitmap(blob, { imageOrientation: 'flipY' }).catch(() => null);
        bitmaps.set(id, pending);
      }
      return pending;
    };

    /** A material for one of the visitor's textures; its image arrives asynchronously. */
    const custom = (id: string, repeat: number): MeshStandardMaterial | null => {
      const spec = customTextures.get(id);
      if (!spec) return null;
      const material = new MeshStandardMaterial({ color: '#ffffff', roughness: spec.roughness });
      void bitmap(id, spec.blob).then((image) => {
        if (!image || disposed) return;
        const texture = new Texture(image);
        texture.flipY = false;
        texture.colorSpace = SRGBColorSpace;
        texture.wrapS = RepeatWrapping;
        texture.wrapT = RepeatWrapping;
        texture.anisotropy = 4;
        texture.repeat.set(repeat, repeat);
        texture.needsUpdate = true;
        material.map = texture;
        material.needsUpdate = true;
        invalidate();
      });
      return material;
    };

    return {
      get(id: string): Material {
        let material = cache.get(id);
        if (!material) {
          const customId = customTextureIdOf(id);
          const spec = customId ? customTextures.get(customId) : undefined;
          const definition = byId.get(id);
          material =
            (customId && spec
              ? custom(customId, Math.min(10, Math.max(0.2, FURNITURE_FACE / spec.tileSize)))
              : null) ??
            (definition
              ? createStudioMaterial(definition, textureSize)
              : new MeshStandardMaterial({ color: '#cccccc' }));
          cache.set(id, material);
        }
        return material;
      },
      /** A material for surfaces with UVs in metres (floor, walls). The caller disposes it. */
      surface(id: string): Material | null {
        const customId = customTextureIdOf(id);
        if (customId) {
          const spec = customTextures.get(customId);
          return spec ? custom(customId, 1 / spec.tileSize) : null;
        }
        const definition = byId.get(id);
        return definition ? createStudioMaterial(definition, textureSize, [1, 1]) : null;
      },
      fixed(color: string, roughness: number, emissive: boolean): MeshStandardMaterial {
        const key = `${color}:${roughness}:${emissive}`;
        let material = fixed.get(key);
        if (!material) {
          material = new MeshStandardMaterial({
            color,
            roughness,
            emissive: emissive ? color : '#000000',
          });
          fixed.set(key, material);
        }
        return material;
      },
      dispose() {
        disposed = true;
        // Catalogue maps are the shared swatch cache (cleared on unmount); own maps are per material.
        for (const [id, material] of cache)
          if (customTextureIdOf(id)) disposeMaterial(material);
          else material.dispose();
        for (const material of fixed.values()) material.dispose();
        for (const pending of bitmaps.values()) void pending.then((image) => image?.close());
      },
    };
  }, [materials, textureSize, customTextures, invalidate]);
  useEffect(() => () => library.dispose(), [library]);
  return library;
}

type Library = ReturnType<typeof useMaterialLibrary>;

/** A material id this browser can show: the visitor's missing textures fall back to `fallback`. */
function usable(id: string, fallback: string, customTextures: ReadonlyMap<string, SceneTexture>) {
  const customId = customTextureIdOf(id);
  return customId && !customTextures.has(customId) ? fallback : id;
}

/* ── Room shell ──────────────────────────────────────────────────────────── */

function toGeometry(data: MeshData): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(data.positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(data.normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(data.uvs, 2));
  geometry.setIndex(data.indices);
  geometry.computeBoundingSphere();
  return geometry;
}

const SURFACE_DEFAULT = Object.fromEntries(
  ROOM_SURFACES.map((surface) => [surface.id, surface.default]),
) as Record<'floor' | 'walls', string>;

function Room({
  design,
  library,
  shadows,
  customTextures,
}: {
  design: StudioDesign;
  library: Library;
  shadows: boolean;
  customTextures: ReadonlyMap<string, SceneTexture>;
}) {
  const { room } = design;
  const floorId = usable(design.floor, SURFACE_DEFAULT.floor, customTextures);
  const wallsId = usable(design.walls, SURFACE_DEFAULT.walls, customTextures);
  const floorMaterial = useMemo(() => library.surface(floorId), [library, floorId]);
  const wallMaterial = useMemo(() => library.surface(wallsId), [library, wallsId]);
  // Surface maps are per-material clones, so they go with the material.
  useEffect(() => () => void (floorMaterial && disposeMaterial(floorMaterial)), [floorMaterial]);
  useEffect(() => () => void (wallMaterial && disposeMaterial(wallMaterial)), [wallMaterial]);

  const glassMaterial = useMemo(
    () =>
      new MeshPhysicalMaterial({
        color: '#dfeaef',
        roughness: 0.04,
        metalness: 0,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      }),
    [],
  );
  useEffect(() => () => glassMaterial.dispose(), [glassMaterial]);

  const geometry = useMemo(() => {
    const outline = roomOutline(room);
    const floorShape = new Shape(outline.map((p) => new Vector2(p.x, -p.z)));
    const floor = new ShapeGeometry(floorShape).rotateX(-Math.PI / 2);
    const slab = new ExtrudeGeometry(floorShape, { depth: SLAB_DEPTH, bevelEnabled: false })
      .rotateX(-Math.PI / 2)
      .translate(0, -SLAB_DEPTH, 0);
    const ceiling = new ShapeGeometry(new Shape(outline.map((p) => new Vector2(p.x, p.z))))
      .rotateX(Math.PI / 2)
      .translate(0, room.height, 0);
    const shell = buildRoomShell(room);
    return {
      floor,
      slab,
      ceiling,
      walls: shell.walls.map((wall) => ({
        edge: wall.edge,
        anchor: wall.anchor,
        normal: wall.normal,
        wall: toGeometry(wall.wall),
        frame: wall.frame.indices.length > 0 ? toGeometry(wall.frame) : null,
        glass: wall.glass.indices.length > 0 ? toGeometry(wall.glass) : null,
      })),
      corners: shell.corners.map((corner) => ({
        edges: corner.edges,
        geometry: toGeometry(corner.data),
      })),
    };
  }, [room]);
  useEffect(
    () => () => {
      geometry.floor.dispose();
      geometry.slab.dispose();
      geometry.ceiling.dispose();
      for (const wall of geometry.walls) {
        wall.wall.dispose();
        wall.frame?.dispose();
        wall.glass?.dispose();
      }
      for (const corner of geometry.corners) corner.geometry.dispose();
    },
    [geometry],
  );

  const wallRefs = useRef<Array<Group | null>>([]);
  const cornerRefs = useRef<Array<Group | null>>([]);
  const ceilingRef = useRef<Group | null>(null);
  const camera = useThree((state) => state.camera);

  // Dollhouse cut-away: hide any wall standing between the camera and the room,
  // and the ceiling whenever the camera is above it.
  useFrame(() => {
    const visible = geometry.walls.map(
      (wall) =>
        (camera.position.x - wall.anchor.x) * wall.normal.x +
          (camera.position.z - wall.anchor.z) * wall.normal.z <
        0.2,
    );
    geometry.walls.forEach((_, i) => {
      const group = wallRefs.current[i];
      if (group) group.visible = visible[i]!;
    });
    geometry.corners.forEach((corner, i) => {
      const group = cornerRefs.current[i];
      if (group) group.visible = visible[corner.edges[0]]! && visible[corner.edges[1]]!;
    });
    if (ceilingRef.current) ceilingRef.current.visible = camera.position.y < room.height - 0.05;
  });

  return (
    <group>
      <mesh geometry={geometry.slab} receiveShadow>
        <meshStandardMaterial color="#8d867b" roughness={0.9} />
      </mesh>
      <mesh
        geometry={geometry.floor}
        position={[0, 0.001, 0]}
        receiveShadow
        material={floorMaterial ?? undefined}
      />
      <group ref={ceilingRef}>
        <mesh geometry={geometry.ceiling} material={library.fixed('#f4f0ea', 0.95, false)} />
      </group>
      {geometry.walls.map((wall, i) => (
        <group
          key={wall.edge}
          ref={(node) => {
            wallRefs.current[i] = node;
          }}
        >
          <mesh
            geometry={wall.wall}
            castShadow={shadows}
            receiveShadow
            material={wallMaterial ?? undefined}
          />
          {wall.frame ? (
            <mesh
              geometry={wall.frame}
              castShadow={shadows}
              receiveShadow
              material={library.fixed('#ece6dc', 0.55, false)}
            />
          ) : null}
          {wall.glass ? (
            <mesh geometry={wall.glass} material={glassMaterial} renderOrder={2} />
          ) : null}
        </group>
      ))}
      {geometry.corners.map((corner, i) => (
        <group
          key={`c${corner.edges[1]}`}
          ref={(node) => {
            cornerRefs.current[i] = node;
          }}
        >
          <mesh
            geometry={corner.geometry}
            castShadow={shadows}
            receiveShadow
            material={wallMaterial ?? undefined}
          />
        </group>
      ))}
    </group>
  );
}

/* ── Furniture ───────────────────────────────────────────────────────────── */

interface DragState {
  uid: string;
  offset: Vector3;
  moved: boolean;
  startX: number;
  startY: number;
}

type PiecePointerDown = (event: ThreeEvent<PointerEvent>, item: StudioItem) => void;

function PieceGroup({
  item,
  onPointerDown,
  children,
}: {
  item: StudioItem;
  onPointerDown: PiecePointerDown;
  children: ReactNode;
}) {
  return (
    <group
      position={[item.x, 0, item.z]}
      rotation={[0, -deg(item.rotation), 0]}
      onPointerDown={(event) => onPointerDown(event, item)}
      onPointerOver={(event) => {
        event.stopPropagation();
        document.body.style.cursor = 'grab';
      }}
      onPointerOut={() => {
        document.body.style.cursor = '';
      }}
    >
      {children}
    </group>
  );
}

function FurniturePiece({
  item,
  library,
  shadows,
  practicals,
  customTextures,
  onPointerDown,
}: {
  item: StudioItem;
  library: Library;
  shadows: boolean;
  practicals: number;
  customTextures: ReadonlyMap<string, SceneTexture>;
  onPointerDown: PiecePointerDown;
}) {
  const parts = useMemo(() => furnitureParts(item.type), [item.type]);
  const defaults = useMemo(
    () => new Map((furniture(item.type)?.slots ?? []).map((slot) => [slot.id, slot.default])),
    [item.type],
  );
  return (
    <PieceGroup item={item} onPointerDown={onPointerDown}>
      {parts.map((part, i) => {
        const { geometry, scale } = partTransform(part);
        const slot = part.slot ?? '';
        const fallback = defaults.get(slot) ?? '';
        const material = part.fixed
          ? library.fixed(
              part.fixed.color,
              part.fixed.roughness,
              Boolean(part.fixed.emissive) && practicals > 0,
            )
          : library.get(usable(item.materials[slot] ?? fallback, fallback, customTextures));
        return (
          <mesh
            key={i}
            geometry={geometry}
            material={material}
            position={part.position}
            scale={scale}
            castShadow={shadows && part.castShadow !== false}
            receiveShadow
          />
        );
      })}
    </PieceGroup>
  );
}

/** A visitor's model, or a plain placeholder box of its size when it isn't stored in this browser. */
function CustomPiece({
  item,
  available,
  shadows,
  library,
  onPointerDown,
}: {
  item: StudioItem;
  available: boolean;
  shadows: boolean;
  library: Library;
  onPointerDown: PiecePointerDown;
}) {
  const id = item.custom?.id ?? '';
  const [loaded, setLoaded] = useState<{ id: string; template: ModelTemplate | null } | null>(null);
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    if (!available || !id) return;
    let live = true;
    void loadTemplate(id).then((template) => {
      if (!live) return;
      setLoaded({ id, template });
      invalidate();
    });
    return () => {
      live = false;
    };
  }, [id, available, invalidate]);
  const template = available && loaded?.id === id ? loaded.template : null;
  const object = useMemo<Object3D | null>(() => template?.clone() ?? null, [template]);
  if (!item.custom) return null;
  const { width, depth, height } = item.custom;
  if (object && template) {
    const largest = Math.max(...template.size);
    const scale = largest > 0 ? Math.max(width, height, depth) / largest : 1;
    return (
      <PieceGroup item={item} onPointerDown={onPointerDown}>
        <primitive object={object} scale={[scale, scale, scale]} />
      </PieceGroup>
    );
  }
  return (
    <PieceGroup item={item} onPointerDown={onPointerDown}>
      <mesh
        geometry={UNIT_BOX}
        position={[0, height / 2, 0]}
        scale={[width, height, depth]}
        castShadow={shadows}
        receiveShadow
        material={library.fixed('#c9c2b8', 0.9, false)}
      />
    </PieceGroup>
  );
}

function SelectionOutline({ item }: { item: StudioItem }) {
  const line = useMemo(() => {
    const geometry = new BufferGeometry();
    const material = new LineBasicMaterial({ color: ACCENT });
    return new LineLoop(geometry, material);
  }, []);
  const shape = pieceShape(item);
  const width = shape?.width ?? 0;
  const depth = shape?.depth ?? 0;
  useEffect(() => {
    if (!width || !depth) return;
    const hx = width / 2 + 0.04;
    const hz = depth / 2 + 0.04;
    line.geometry.setAttribute(
      'position',
      new Float32BufferAttribute([-hx, 0, -hz, hx, 0, -hz, hx, 0, hz, -hx, 0, hz], 3),
    );
    line.geometry.computeBoundingSphere();
  }, [width, depth, line]);
  useEffect(
    () => () => {
      line.geometry.dispose();
      (line.material as Material).dispose();
    },
    [line],
  );
  return (
    <primitive
      object={line}
      position={[item.x, 0.012, item.z]}
      rotation={[0, -deg(item.rotation), 0]}
    />
  );
}

/* ── Lighting, environment, controls ─────────────────────────────────────── */

function Lighting({
  design,
  shadows,
  shadowMapSize,
}: {
  design: StudioDesign;
  shadows: boolean;
  shadowMapSize: number;
}) {
  const preset = runtimeLighting(design.lighting);
  const resolved = resolveLighting(preset, 14);
  const { renderer: gl, scene, invalidate } = useThree();
  const bounds = roomBounds(design.room);
  const extent =
    Math.max(
      Math.abs(bounds.minX),
      Math.abs(bounds.maxX),
      Math.abs(bounds.minZ),
      Math.abs(bounds.maxZ),
    ) + 1.5;
  const lamps = design.items.filter((item) => lightAnchor(item.type)).slice(0, 4);

  useEffect(() => {
    gl.toneMapping = NeutralToneMapping;
    gl.toneMappingExposure = preset.exposure;
    scene.environmentIntensity = 0.12 + preset.sky.intensity * 0.22;
    invalidate();
  }, [gl, scene, preset, invalidate]);

  return (
    <>
      <color attach="background" args={[preset.background]} />
      <hemisphereLight args={[preset.sky.color, preset.sky.ground, preset.sky.intensity * 0.55]} />
      <directionalLight
        position={resolved.sunPosition}
        color={resolved.sunColor}
        intensity={resolved.sunIntensity}
        castShadow={shadows}
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-extent}
        shadow-camera-right={extent}
        shadow-camera-top={extent}
        shadow-camera-bottom={-extent}
        shadow-camera-near={1}
        shadow-camera-far={40}
      />
      {preset.practicals > 0
        ? lamps.map((item) => {
            const [ax, ay, az] = lightAnchor(item.type)!;
            return (
              <pointLight
                key={item.uid}
                position={[item.x + ax, ay, item.z + az]}
                color={resolved.practicalColor}
                intensity={resolved.practicalIntensity * 3.2}
                distance={7}
                decay={2}
              />
            );
          })
        : null}
    </>
  );
}

function Environment() {
  const { renderer: gl, scene, invalidate } = useThree();
  useEffect(() => {
    const pmrem = new PMREMGenerator(gl);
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
  }, [gl, scene, invalidate]);
  return null;
}

const CAMERA_FOV = 38;
const HOME_DIRECTION = new Vector3(0.58, 0.72, 0.78).normalize();

function homeTarget(design: StudioDesign): [number, number, number] {
  const bounds = roomBounds(design.room);
  return [bounds.cx, 0.5, bounds.cz];
}

/** Camera position that frames the whole room for the viewport's aspect ratio. */
function cameraHome(design: StudioDesign, aspect = 1.4): [number, number, number] {
  const bounds = roomBounds(design.room);
  const radius = Math.hypot(bounds.width / 2, bounds.depth / 2, design.room.height / 2) * 0.92;
  const distance = frameDistance(radius, CAMERA_FOV, aspect);
  const position = HOME_DIRECTION.clone().multiplyScalar(distance);
  return [bounds.cx + position.x, position.y + 0.5, bounds.cz + position.z];
}

function Controls({
  design,
  controlsRef,
  handleRef,
}: {
  design: StudioDesign;
  controlsRef: MutableRefObject<OrbitControls | null>;
  handleRef: MutableRefObject<StudioSceneHandle | null>;
}) {
  const { camera, renderer: gl, scene, invalidate, size } = useThree();
  const bounds = roomBounds(design.room);
  const span = Math.max(bounds.width, bounds.depth);
  const aspect = size.width / Math.max(1, size.height);
  const framed = useRef(false);

  useEffect(() => {
    const controls = new OrbitControls(camera, gl.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.09;
    controls.maxPolarAngle = deg(84);
    controls.minDistance = 1.5;
    controls.target.set(0, 0.5, 0);
    controls.addEventListener('change', () => invalidate());
    controlsRef.current = controls;
    return () => {
      controls.dispose();
      controlsRef.current = null;
    };
  }, [camera, gl, invalidate, controlsRef]);

  useEffect(() => {
    if (controlsRef.current) controlsRef.current.maxDistance = span * 3.2 + 4;
  }, [span, controlsRef]);

  // Frame the room once the real viewport size is known.
  useEffect(() => {
    if (framed.current || size.width === 0) return;
    framed.current = true;
    camera.position.set(...cameraHome(design, aspect));
    controlsRef.current?.target.set(...homeTarget(design));
    controlsRef.current?.update();
    invalidate();
  }, [size.width, aspect, camera, design, controlsRef, invalidate]);

  useEffect(() => {
    handleRef.current = {
      capture: () =>
        new Promise((resolve) => {
          gl.render(scene, camera);
          gl.domElement.toBlob((blob) => resolve(blob), 'image/png');
        }),
      resetView: () => {
        camera.position.set(...cameraHome(design, aspect));
        controlsRef.current?.target.set(...homeTarget(design));
        controlsRef.current?.update();
        invalidate();
      },
    };
  }, [gl, scene, camera, design, aspect, controlsRef, handleRef, invalidate]);

  useFrame(() => {
    if (controlsRef.current?.update()) invalidate();
  });
  return null;
}

function FirstFrame({ onReady }: { onReady(): void }) {
  const done = useRef(false);
  useFrame(() => {
    if (done.current) return;
    done.current = true;
    requestAnimationFrame(() => onReady());
  });
  return null;
}

/* ── Scene root ──────────────────────────────────────────────────────────── */

function SceneContents({
  design,
  selected,
  materials,
  tier,
  dispatch,
  handleRef,
  onReady,
  customTextures,
  customModels,
}: StudioSceneProps) {
  const settings = TIER_SETTINGS[tier];
  const { camera, renderer: gl, invalidate } = useThree();
  const library = useMaterialLibrary(materials, settings.textureSize, customTextures, invalidate);
  const controlsRef = useRef<OrbitControls | null>(null);
  const drag = useRef<DragState | null>(null);
  const floor = useMemo(() => new Plane(new Vector3(0, 1, 0), 0), []);
  const raycaster = useMemo(() => new Raycaster(), []);
  const preset = runtimeLighting(design.lighting);
  const selectedItem = design.items.find((item) => item.uid === selected);

  useEffect(() => invalidate(), [design, selected, invalidate]);
  useEffect(() => () => clearTextureCache(), []);

  const onPiecePointerDown = (event: ThreeEvent<PointerEvent>, item: StudioItem) => {
    event.stopPropagation();
    dispatch({ type: 'select', uid: item.uid });
    if (event.button !== 0) return;
    const hit = new Vector3();
    if (!event.ray.intersectPlane(floor, hit)) return;
    drag.current = {
      uid: item.uid,
      offset: new Vector3(item.x - hit.x, 0, item.z - hit.z),
      moved: false,
      startX: event.nativeEvent.clientX,
      startY: event.nativeEvent.clientY,
    };
    if (controlsRef.current) controlsRef.current.enabled = false;
    document.body.style.cursor = 'grabbing';

    const element = gl.domElement;
    const pointer = new Vector2();
    const point = new Vector3();
    const onMove = (moveEvent: PointerEvent) => {
      const state = drag.current;
      if (!state) return;
      if (!state.moved) {
        if (Math.hypot(moveEvent.clientX - state.startX, moveEvent.clientY - state.startY) < 4)
          return;
        state.moved = true;
        dispatch({ type: 'checkpoint' });
      }
      const rect = element.getBoundingClientRect();
      pointer.set(
        ((moveEvent.clientX - rect.left) / rect.width) * 2 - 1,
        -((moveEvent.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      if (!raycaster.ray.intersectPlane(floor, point)) return;
      const snap = (value: number) => Math.round(value / DRAG_SNAP) * DRAG_SNAP;
      dispatch({
        type: 'move',
        uid: state.uid,
        x: snap(point.x + state.offset.x),
        z: snap(point.z + state.offset.z),
        record: false,
      });
    };
    const onUp = () => {
      drag.current = null;
      if (controlsRef.current) controlsRef.current.enabled = true;
      document.body.style.cursor = '';
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  return (
    <>
      <Environment />
      <Lighting design={design} shadows={settings.shadows} shadowMapSize={settings.shadowMapSize} />
      <Room
        design={design}
        library={library}
        shadows={settings.shadows}
        customTextures={customTextures}
      />
      {design.items.map((item) =>
        item.custom ? (
          <CustomPiece
            key={item.uid}
            item={item}
            available={customModels.has(item.custom.id)}
            shadows={settings.shadows}
            library={library}
            onPointerDown={onPiecePointerDown}
          />
        ) : (
          <FurniturePiece
            key={item.uid}
            item={item}
            library={library}
            shadows={settings.shadows}
            practicals={preset.practicals}
            customTextures={customTextures}
            onPointerDown={onPiecePointerDown}
          />
        ),
      )}
      {selectedItem ? <SelectionOutline item={selectedItem} /> : null}
      <Controls design={design} controlsRef={controlsRef} handleRef={handleRef} />
      <FirstFrame onReady={onReady} />
    </>
  );
}

export default function StudioScene(props: StudioSceneProps) {
  const settings = TIER_SETTINGS[props.tier];
  return (
    <Canvas
      frameloop="demand"
      dpr={[1, settings.maxDpr]}
      camera={{ position: cameraHome(props.design), fov: CAMERA_FOV, near: 0.1, far: 120 }}
      gl={{
        antialias: settings.antialias,
        powerPreference: 'high-performance',
        shadows: settings.shadows ? 'percentage' : false,
      }}
      onPointerMissed={() => props.dispatch({ type: 'select', uid: null })}
      aria-label="3D view of your room. Use the plan view or the item list for keyboard editing."
      role="img"
    >
      <SceneContents {...props} />
    </Canvas>
  );
}
