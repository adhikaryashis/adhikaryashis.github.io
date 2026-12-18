'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber/legacy';
import { TIER_SETTINGS, type QualityTier } from '@studio/three-engine/capabilities';
import { damp, kelvinToHex, sunDirection } from '@studio/three-engine/math';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { BoxGeometry, Color, MeshStandardMaterial, PlaneGeometry, type Group } from 'three';
import { buildBlueprintRoom, type Box } from '../logic/blueprint';
import { blueprintRise } from '../stores';
import { FirstFrame, RendererSetup, useInvalidateOn, useTravertine } from './shared';

/*
 * "Volume" step of Blueprint to Reality: the room from the SVG plan, extruded.
 * Walls rise from the floor as the section scrolls (store → useFrame, no React
 * renders). The two walls facing the camera are cut at 1.1 m, as in a
 * cutaway axonometric, so the interior stays visible.
 */

const CUT_HEIGHT = 1.1;
const PAPER = '#e9e4dc';
const PLASTER = '#efe9df';
const FINISHES: Record<string, string> = {
  sofa: '#d6cab6',
  table: '#a5835f',
  chair: '#9a8064',
  console: '#a5835f',
  dining: '#a5835f',
};

const UNIT_BOX = new BoxGeometry(1, 1, 1);

function cutaway(walls: Box[], hx: number, hz: number): Box[] {
  return walls.flatMap((wall) => {
    const facesCamera = wall.z0 >= hz || wall.x0 >= hx;
    if (!facesCamera) return [wall];
    if (wall.y0 > 0) return [];
    return [{ ...wall, y1: Math.min(wall.y1, CUT_HEIGHT) }];
  });
}

function Solid({
  box,
  material,
  shadows,
}: {
  box: Box;
  material: MeshStandardMaterial;
  shadows: boolean;
}) {
  return (
    <mesh
      geometry={UNIT_BOX}
      material={material}
      position={[(box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2, (box.z0 + box.z1) / 2]}
      scale={[box.x1 - box.x0, box.y1 - box.y0, box.z1 - box.z0]}
      castShadow={shadows}
      receiveShadow={shadows}
      dispose={null}
    />
  );
}

function Room({ shadows }: { shadows: boolean }) {
  useInvalidateOn(blueprintRise);
  const room = useMemo(() => buildBlueprintRoom(), []);
  const walls = useMemo(() => cutaway(room.walls, room.width / 2, room.depth / 2), [room]);
  const floorMap = useTravertine({
    size: 128,
    seed: 5,
    joint: 2,
    repeat: [room.width / 0.6, room.depth / 0.6],
  });
  const wallGroup = useRef<Group>(null);
  const furnitureGroup = useRef<Group>(null);
  const rise = useRef(0);

  const materials = useMemo(() => {
    const plaster = new MeshStandardMaterial({ color: PLASTER, roughness: 0.94 });
    const floor = new MeshStandardMaterial({ color: '#dccfb8', map: floorMap, roughness: 0.6 });
    const ground = new MeshStandardMaterial({ color: '#d9d6cf', roughness: 1 });
    const finishes = Object.fromEntries(
      Object.entries(FINISHES).map(([id, color]) => [
        id,
        new MeshStandardMaterial({ color: new Color(color), roughness: 0.8 }),
      ]),
    );
    return { plaster, floor, ground, finishes };
  }, [floorMap]);

  const floorGeometry = useMemo(() => new PlaneGeometry(room.width, room.depth), [room]);
  const groundGeometry = useMemo(() => new PlaneGeometry(60, 60), []);

  useEffect(
    () => () => {
      materials.plaster.dispose();
      materials.floor.dispose();
      materials.ground.dispose();
      Object.values(materials.finishes).forEach((m) => m.dispose());
      floorGeometry.dispose();
      groundGeometry.dispose();
      // Shared unit box: frees its GPU buffers; it re-uploads if the scene mounts again.
      UNIT_BOX.dispose();
    },
    [materials, floorGeometry, groundGeometry],
  );

  useFrame((state, delta) => {
    const target = blueprintRise.get();
    const next = damp(rise.current, target, 8, Math.min(delta, 1 / 20));
    rise.current = Math.abs(next - target) < 0.001 ? target : next;
    const r = rise.current;
    // Walls lead, furniture follows in the last 40 % of the rise.
    wallGroup.current?.scale.set(1, Math.max(0.002, r), 1);
    furnitureGroup.current?.scale.set(1, Math.max(0.002, (r - 0.6) / 0.4), 1);
    if (rise.current !== target) state.invalidate();
  });

  return (
    <>
      <mesh
        geometry={groundGeometry}
        material={materials.ground}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.01, 0]}
        receiveShadow={shadows}
        dispose={null}
      />
      <mesh
        geometry={floorGeometry}
        material={materials.floor}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow={shadows}
        dispose={null}
      />
      <group ref={wallGroup}>
        {walls.map((wall, i) => (
          <Solid key={i} box={wall} material={materials.plaster} shadows={shadows} />
        ))}
      </group>
      <group ref={furnitureGroup}>
        {room.furniture.map((item) => (
          <Solid
            key={item.id}
            box={item}
            material={materials.finishes[item.id] ?? materials.plaster}
            shadows={shadows}
          />
        ))}
      </group>
    </>
  );
}

function CameraAim() {
  const get = useThree((s) => s.get);
  useLayoutEffect(() => {
    const { camera, invalidate } = get();
    camera.lookAt(0.3, 0.2, -0.2);
    invalidate();
  }, [get]);
  return null;
}

function Lighting({ shadows, shadowMapSize }: { shadows: boolean; shadowMapSize: number }) {
  const get = useThree((s) => s.get);
  const [dx, dy, dz] = sunDirection(318, 52);
  useLayoutEffect(() => {
    const { scene } = get();
    scene.background = new Color(PAPER);
    return () => {
      scene.background = null;
    };
  }, [get]);
  return (
    <>
      <hemisphereLight args={['#f5f3ef', '#c9c2b6', 2.2]} />
      <directionalLight position={[6, 8, 12]} color="#fbf6ee" intensity={0.7} />
      <directionalLight
        position={[dx * 20, dy * 20, dz * 20]}
        color={kelvinToHex(5600)}
        intensity={2.6}
        castShadow={shadows}
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-radius={3}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-camera-near={1}
        shadow-camera-far={45}
      />
    </>
  );
}

interface BlueprintVolumeProps {
  tier: QualityTier;
  active: boolean;
  onReady(): void;
  onDispose(): void;
}

export default function BlueprintVolume({
  tier,
  active,
  onReady,
  onDispose,
}: BlueprintVolumeProps) {
  const settings = TIER_SETTINGS[tier];
  useEffect(() => onDispose, [onDispose]);
  return (
    <Canvas
      frameloop={active ? 'demand' : 'never'}
      dpr={[1, settings.maxDpr]}
      camera={{ position: [7.4, 9.4, 11], fov: 30, near: 0.5, far: 80 }}
      gl={{
        antialias: settings.antialias,
        powerPreference: 'high-performance',
        shadows: settings.shadows ? 'percentage' : false,
      }}
    >
      <RendererSetup exposure={1} />
      <CameraAim />
      <Lighting shadows={settings.shadows} shadowMapSize={settings.shadowMapSize} />
      <Room shadows={settings.shadows} />
      <FirstFrame onReady={onReady} />
    </Canvas>
  );
}
