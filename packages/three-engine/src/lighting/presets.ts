import type { LightingPresetId } from '@studio/asset-schema/lighting-ids';
import { kelvinToHex, sunDirection } from '../math/index.ts';

/**
 * Real-time lighting conditions shared by the Custom Studio and as the default
 * for environments without baked presets. Artist-scale intensities.
 */
export interface RuntimeLightingPreset {
  id: LightingPresetId;
  label: string;
  sun: { azimuthDeg: number; elevationDeg: number; colorTemperatureK: number; intensity: number };
  /** Hemisphere sky / ground colours and intensity. */
  sky: { color: string; ground: string; intensity: number };
  exposure: number;
  /** Multiplier for practical fixtures (lamps). */
  practicals: number;
  background: string;
}

export const RUNTIME_LIGHTING: readonly RuntimeLightingPreset[] = [
  {
    id: 'morning',
    label: 'Morning',
    sun: { azimuthDeg: 110, elevationDeg: 22, colorTemperatureK: 5200, intensity: 2.6 },
    sky: { color: '#dfe8f2', ground: '#b9ad9c', intensity: 1.1 },
    exposure: 1,
    practicals: 0,
    background: '#e7e9ea',
  },
  {
    id: 'afternoon',
    label: 'Afternoon',
    sun: { azimuthDeg: 200, elevationDeg: 48, colorTemperatureK: 5800, intensity: 3.1 },
    sky: { color: '#eef1f4', ground: '#c4b8a6', intensity: 1.25 },
    exposure: 1,
    practicals: 0,
    background: '#ecebe7',
  },
  {
    id: 'golden-hour',
    label: 'Golden hour',
    sun: { azimuthDeg: 255, elevationDeg: 9, colorTemperatureK: 3000, intensity: 2.8 },
    sky: { color: '#f3d9b8', ground: '#8f7356', intensity: 0.85 },
    exposure: 1.05,
    practicals: 0.4,
    background: '#ead8c2',
  },
  {
    id: 'evening',
    label: 'Evening',
    sun: { azimuthDeg: 280, elevationDeg: 2, colorTemperatureK: 2400, intensity: 0.7 },
    sky: { color: '#8f98b4', ground: '#4b4038', intensity: 0.55 },
    exposure: 1.1,
    practicals: 1,
    background: '#5b5d6b',
  },
  {
    id: 'night',
    label: 'Night',
    sun: { azimuthDeg: 300, elevationDeg: 30, colorTemperatureK: 7500, intensity: 0.12 },
    sky: { color: '#3b4460', ground: '#1d1a17', intensity: 0.28 },
    exposure: 1.15,
    practicals: 1.6,
    background: '#1b1c22',
  },
];

export function runtimeLighting(id: LightingPresetId): RuntimeLightingPreset {
  return (
    RUNTIME_LIGHTING.find((preset) => preset.id === id) ??
    (RUNTIME_LIGHTING[1] as RuntimeLightingPreset)
  );
}

/** Resolved values ready to hand to three.js lights. */
export function resolveLighting(preset: RuntimeLightingPreset, distance = 12) {
  const [x, y, z] = sunDirection(preset.sun.azimuthDeg, preset.sun.elevationDeg);
  return {
    sunPosition: [x * distance, y * distance, z * distance] as [number, number, number],
    sunColor: kelvinToHex(preset.sun.colorTemperatureK),
    sunIntensity: preset.sun.intensity,
    practicalColor: kelvinToHex(2700),
    practicalIntensity: preset.practicals,
  };
}
