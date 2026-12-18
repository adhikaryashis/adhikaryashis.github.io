'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber/legacy';
import { TIER_SETTINGS, type QualityTier } from '@studio/three-engine/capabilities';
import { damp, kelvinToHex, sunDirection } from '@studio/three-engine/math';
import {
  buildColonnade,
  dollyZ,
  lensShift,
  posterFraming,
  slabOutline,
  type Colonnade,
} from '@studio/three-engine/portal';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  Color,
  ExtrudeGeometry,
  Fog,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  type DirectionalLight,
  type PerspectiveCamera,
} from 'three';
import { heroProgress } from '../stores';
import { FirstFrame, RendererSetup, useInvalidateOn, useTravertine } from './shared';

/*
 * Hero "Architectural Portal" in 3D: the same colonnade as the SVG poster
 * (same proportions, same vanishing point), lit by a warm low sun so the
 * arches throw light onto the floor. The camera dollies through the portals
 * as the hero scrolls away. Decorative: the canvas is aria-hidden by its host.
 */

const STONE = '#e3d6c0';
const STONE_FAR = '#f1e9dc';
const FLOOR = '#d2c4ab';
const SKY = '#f4ecdf';
// Low, nearly on-axis sun behind the colonnade: light runs through every opening onto the floor.
const SUN = { azimuthDeg: 347, elevationDeg: 12, kelvin: 3300, intensity: 3.6 };

/** Keeps the camera's vanishing point where the poster has it, at every viewport size. */
function PosterCamera({ colonnade }: { colonnade: Colonnade }) {
  const get = useThree((s) => s.get);
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => s.size.height);
  useLayoutEffect(() => {
    const { camera: cam, invalidate } = get();
    const camera = cam as PerspectiveCamera;
    const framing = posterFraming(width, height, colonnade.fovDeg);
    const shift = lensShift(width, height, framing.focusX, framing.focusY);
    camera.fov = framing.fovDeg;
    camera.setViewOffset(width, height, shift.x, shift.y, width, height);
    camera.updateProjectionMatrix();
    invalidate();
  }, [get, width, height, colonnade]);
  return null;
}

/** Scroll → camera Z, damped; requests frames only while still moving. */
function Dolly({ colonnade }: { colonnade: Colonnade }) {
  useInvalidateOn(heroProgress);
  const current = useRef<number | null>(null);
  useFrame((state, delta) => {
    const target = dollyZ(heroProgress.get(), colonnade);
    const previous = current.current ?? target;
    const z = damp(previous, target, 7, Math.min(delta, 1 / 20));
    current.current = Math.abs(z - target) < 0.0005 ? target : z;
    state.camera.position.z = current.current;
    if (current.current !== target) state.invalidate();
  });
  return null;
}

function Colonnade({ colonnade, shadows }: { colonnade: Colonnade; shadows: boolean }) {
  const wallMap = useTravertine({ size: 128, seed: 11, repeat: [0.55, 0.55] });
  const floorMap = useTravertine({ size: 128, seed: 23, joint: 2, repeat: [40 / 1.2, 80 / 1.2] });

  const slab = useMemo(() => {
    const points = slabOutline(colonnade);
    const shape = new Shape();
    points.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
    shape.closePath();
    return new ExtrudeGeometry(shape, { depth: colonnade.wallThickness, bevelEnabled: false });
  }, [colonnade]);

  const floor = useMemo(() => new PlaneGeometry(40, 80), []);

  const materials = useMemo(() => {
    const near = new Color(STONE);
    const far = new Color(STONE_FAR);
    return colonnade.frames.map((frame) => {
      const color = near.clone().lerp(far, frame.depthTone * 0.35);
      // Subtle per-slab variation: each block was cut from a slightly different bed.
      color.offsetHSL(
        0,
        ((frame.index * 37) % 7) * 0.003 - 0.009,
        ((frame.index * 53) % 5) * 0.004 - 0.008,
      );
      return new MeshStandardMaterial({ color, map: wallMap, roughness: 0.86, metalness: 0 });
    });
  }, [colonnade, wallMap]);

  const floorMaterial = useMemo(
    () => new MeshStandardMaterial({ color: FLOOR, map: floorMap, roughness: 0.62, metalness: 0 }),
    [floorMap],
  );

  useEffect(
    () => () => {
      slab.dispose();
      floor.dispose();
      materials.forEach((m) => m.dispose());
      floorMaterial.dispose();
    },
    [slab, floor, materials, floorMaterial],
  );

  return (
    <group>
      {colonnade.frames.map((frame) => (
        <mesh
          key={frame.index}
          geometry={slab}
          material={materials[frame.index]}
          position={[0, 0, frame.z - colonnade.wallThickness]}
          castShadow={shadows}
          receiveShadow={shadows}
          dispose={null}
        />
      ))}
      <mesh
        geometry={floor}
        material={floorMaterial}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, -30]}
        receiveShadow={shadows}
        dispose={null}
      />
    </group>
  );
}

function Lighting({
  colonnade,
  shadows,
  shadowMapSize,
}: {
  colonnade: Colonnade;
  shadows: boolean;
  shadowMapSize: number;
}) {
  const get = useThree((s) => s.get);
  const sun = useRef<DirectionalLight>(null);
  const centreZ = -((colonnade.frames.length - 1) * colonnade.spacing) / 2;
  const [dx, dy, dz] = sunDirection(SUN.azimuthDeg, SUN.elevationDeg);

  useLayoutEffect(() => {
    const light = sun.current;
    if (!light) return;
    const { scene } = get();
    light.target.position.set(0, 0, centreZ);
    scene.add(light.target);
    return () => {
      scene.remove(light.target);
    };
  }, [get, centreZ]);

  useLayoutEffect(() => {
    const { scene } = get();
    const fog = new Fog(SKY, 10, 46);
    scene.fog = fog;
    scene.background = new Color(SKY);
    return () => {
      scene.fog = null;
      scene.background = null;
    };
  }, [get]);

  const extent = 14;
  return (
    <>
      <hemisphereLight args={['#f7f0e6', '#c2b6a3', 2.1]} />
      {/* Soft bounce from the sunlit ground behind the viewer: keeps the shaded faces luminous, like the poster. */}
      <directionalLight position={[-4, 6, 20]} color="#fbf5ec" intensity={0.9} />
      <directionalLight
        ref={sun}
        position={[dx * 30, dy * 30, centreZ + dz * 30]}
        color={kelvinToHex(SUN.kelvin)}
        intensity={SUN.intensity}
        castShadow={shadows}
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.04}
        shadow-radius={3}
        shadow-camera-left={-extent}
        shadow-camera-right={extent}
        shadow-camera-top={extent}
        shadow-camera-bottom={-extent}
        shadow-camera-near={1}
        shadow-camera-far={70}
      />
    </>
  );
}

function PausedWhenHidden({ active }: { active: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  // Coming back on screen: draw once at the current scroll position.
  useEffect(() => {
    if (active) invalidate();
  }, [active, invalidate]);
  return null;
}

interface PortalSceneProps {
  tier: QualityTier;
  /** False while the hero is off screen or the tab is hidden: no frames are drawn. */
  active: boolean;
  onReady(): void;
  /** Called when the scene unmounts, so the host can fall back to the poster. */
  onDispose(): void;
}

export default function PortalScene({ tier, active, onReady, onDispose }: PortalSceneProps) {
  const settings = TIER_SETTINGS[tier];
  useEffect(() => onDispose, [onDispose]);
  const colonnade = useMemo(() => buildColonnade(), []);
  return (
    <Canvas
      frameloop={active ? 'demand' : 'never'}
      dpr={[1, settings.maxDpr]}
      camera={{
        position: [0, colonnade.eyeHeight, colonnade.cameraDistance],
        rotation: [0, 0, 0],
        fov: colonnade.fovDeg,
        near: 0.1,
        far: 90,
      }}
      gl={{
        antialias: settings.antialias,
        powerPreference: 'high-performance',
        shadows: settings.shadows ? 'percentage' : false,
      }}
    >
      <RendererSetup exposure={1.02} />
      <PosterCamera colonnade={colonnade} />
      <Dolly colonnade={colonnade} />
      <Lighting
        colonnade={colonnade}
        shadows={settings.shadows}
        shadowMapSize={settings.shadowMapSize}
      />
      <Colonnade colonnade={colonnade} shadows={settings.shadows} />
      <PausedWhenHidden active={active} />
      <FirstFrame onReady={onReady} />
    </Canvas>
  );
}
