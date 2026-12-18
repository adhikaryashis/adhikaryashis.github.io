import { needsPhysical, physicalParams, textureRepeat } from '@studio/three-engine/materials';
import {
  CanvasTexture,
  Color,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  MirroredRepeatWrapping,
  SRGBColorSpace,
  type Material,
} from 'three';
import { swatchArtwork } from '@/design-system/visuals/patterns';
import type { StudioMaterial } from '../types';

/**
 * Procedural PBR materials for the Custom Studio. Textures are drawn on a
 * canvas from the same seeded artwork as the site's SVG swatches (no image
 * downloads), and mirrored-repeat wrapping hides tile seams.
 */

const textureCache = new Map<string, CanvasTexture>();

function drawSwatch(material: StudioMaterial, size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const art = swatchArtwork(material.pattern, material.id);
  ctx.fillStyle = material.swatch;
  ctx.fillRect(0, 0, size, size);
  ctx.scale(size / 100, size / 100);
  if (material.pattern === 'cloud') ctx.filter = `blur(${(size / 100) * 5}px)`;
  ctx.fillStyle = material.vein;
  for (const dot of art.dots) {
    ctx.globalAlpha = dot.opacity;
    ctx.beginPath();
    ctx.arc(dot.cx, dot.cy, dot.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.filter = 'none';
  ctx.strokeStyle = material.vein;
  ctx.lineCap = 'round';
  for (const stroke of art.strokes) {
    ctx.globalAlpha = stroke.opacity;
    ctx.lineWidth = stroke.width;
    ctx.stroke(new Path2D(stroke.d));
  }
  return canvas;
}

export function swatchTexture(material: StudioMaterial, size: number): CanvasTexture {
  const key = `${material.id}:${size}`;
  let texture = textureCache.get(key);
  if (!texture) {
    texture = new CanvasTexture(drawSwatch(material, size));
    texture.colorSpace = SRGBColorSpace;
    texture.wrapS = MirroredRepeatWrapping;
    texture.wrapT = MirroredRepeatWrapping;
    texture.anisotropy = 4;
    textureCache.set(key, texture);
  }
  return texture;
}

/** Builds a material; `surfaceSize` (metres) sets texture repeat for floors and walls. */
export function createStudioMaterial(
  material: StudioMaterial,
  textureSize: number,
  surfaceSize?: [number, number],
): Material {
  const params = physicalParams(material.pbr, material.swatch);
  let map = swatchTexture(material, textureSize);
  if (surfaceSize) {
    map = map.clone();
    map.repeat.set(
      textureRepeat(surfaceSize[0], material.pbr.tileSizeMeters),
      textureRepeat(surfaceSize[1], material.pbr.tileSizeMeters),
    );
    map.needsUpdate = true;
  }
  const common = {
    map,
    color: new Color('#ffffff'),
    roughness: params.roughness,
    metalness: params.metalness,
    envMapIntensity: params.envMapIntensity,
  };
  if (!needsPhysical(material.pbr)) return new MeshStandardMaterial(common);
  return new MeshPhysicalMaterial({
    ...common,
    clearcoat: params.clearcoat,
    clearcoatRoughness: params.clearcoatRoughness,
    sheen: params.sheen,
    sheenColor: new Color(params.sheenColor),
    sheenRoughness: params.sheenRoughness,
    anisotropy: params.anisotropy,
  });
}

/** Releases every cached texture (call when the Studio unmounts). */
export function clearTextureCache(): void {
  for (const texture of textureCache.values()) texture.dispose();
  textureCache.clear();
}
