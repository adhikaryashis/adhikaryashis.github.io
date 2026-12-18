/**
 * glTF extensions the three.js r187 `GLTFLoader` handles (with the Draco, KTX2
 * and meshopt decoders the runtime registers). This is an ALLOW-list on purpose:
 * anything not listed is reported as unsupported, so a newly ratified extension
 * is flagged until someone verifies the loader and adds it here.
 *
 * Deliberately NOT listed (treated as unsupported):
 * - KHR_materials_pbrSpecularGlossiness — removed from GLTFLoader in r147.
 * - KHR_materials_diffuse_transmission, KHR_materials_variants,
 *   KHR_animation_pointer, KHR_node_visibility, KHR_accessor_float16/64,
 *   KHR_mesh_primitive_restart, EXT_mesh_features, EXT_structural_metadata —
 *   no core loader support we have verified; the runtime would silently ignore
 *   or mis-render them.
 */
export const THREE_GLTF_SUPPORTED_EXTENSIONS: ReadonlySet<string> = new Set([
  'KHR_draco_mesh_compression',
  'KHR_lights_punctual',
  'KHR_materials_anisotropy',
  'KHR_materials_clearcoat',
  'KHR_materials_dispersion',
  'KHR_materials_emissive_strength',
  'KHR_materials_ior',
  'KHR_materials_iridescence',
  'KHR_materials_sheen',
  'KHR_materials_specular',
  'KHR_materials_transmission',
  'KHR_materials_unlit',
  'KHR_materials_volume',
  'KHR_mesh_quantization',
  'KHR_texture_basisu',
  'KHR_texture_transform',
  'KHR_xmp_json_ld', // metadata only; ignored safely
  'EXT_mesh_gpu_instancing',
  'EXT_meshopt_compression',
  'EXT_texture_avif',
  'EXT_texture_webp',
  'MSFT_texture_dds',
]);

/** Returns the extension names (sorted, unique) the runtime loader does not support. */
export function unsupportedExtensions(names: Iterable<string>): string[] {
  return [...new Set(names)].filter((name) => !THREE_GLTF_SUPPORTED_EXTENSIONS.has(name)).sort();
}
