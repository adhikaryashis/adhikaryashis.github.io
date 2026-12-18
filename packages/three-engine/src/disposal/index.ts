import type { Material, Object3D, Texture } from 'three';

/**
 * Releases GPU resources held by an object tree: geometries, materials and
 * every texture referenced by those materials. Safe to call more than once.
 */
export function disposeObject3D(root: Object3D): void {
  const materials = new Set<Material>();
  root.traverse((node) => {
    const mesh = node as Object3D & {
      geometry?: { dispose(): void };
      material?: Material | Material[];
    };
    mesh.geometry?.dispose();
    const list = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
        ? [mesh.material]
        : [];
    for (const material of list) materials.add(material);
  });
  for (const material of materials) disposeMaterial(material);
}

export function disposeMaterial(material: Material): void {
  for (const value of Object.values(material)) {
    if (value && typeof value === 'object' && (value as Texture).isTexture)
      (value as Texture).dispose();
  }
  material.dispose();
}
