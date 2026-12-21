# Optimisation

`npm run asset:optimize -- --env <id>|all` turns `assets/exports/<id>/<version>/<id>.glb` into three files in `assets/optimized/<id>/<version>/`:

| File         | LOD  | Geometry                 | Textures (max edge: colour / normal / data) | Published           |
| ------------ | ---- | ------------------------ | ------------------------------------------- | ------------------- |
| `high.glb`   | LOD0 | full                     | 2048 / 1024 / 1024                          | yes                 |
| `mobile.glb` | LOD1 | simplified to about 50 % | 1024 / 512 / 512                            | yes                 |
| `lod2.glb`   | LOD2 | simplified to about 20 % | 512 / 256 / 256                             | no (reference only) |

## The chain (gltf-transform 4.5, `automation/src/optimize`)

1. `dedup`, then `prune` (with `keepLeaves`, so the empty `HOT_`, `DOOR_` and `LYR_` nodes survive), then `weld`.
2. `simplify` with the meshoptimizer simplifier (`lockBorder`, error 0.002) for LOD1 and LOD2.
3. **Layer-preserving GPU instancing** (`instanceWithinParents`). Repeated meshes become one `EXT_mesh_gpu_instancing` node _inside_ their `LYR_` parent, so exploded views keep working. gltf-transform's own `instance()` would move them to the scene root.
4. Mesh names get the `_LOD<n>` suffix.
5. Textures are resized to powers of two per tier and per role, then encoded:
   - **KTX2** through the KTX-Software `ktx` CLI (`KTX_EXECUTABLE`, the project-local `.tools/ktx/` (`npm run tools:ktx`, Windows x64), PATH or the default Windows install). Colour maps use ETC1S/BasisLZ (sRGB), normal maps UASTC with RDO and Zstandard, and ORM data maps ETC1S (linear). All get mipmaps.
   - **WebP fallback** if `ktx` is missing or fails (`EXT_texture_webp`). Validation then raises `KTX2_NOT_APPLIED`, and the report says "KTX2 not applied".
6. `meshopt` (reorder, quantisation through `KHR_mesh_quantization`, and `EXT_meshopt_compression`). The site self-hosts the meshopt decoder.

## Budgets

The budgets come from `packages/asset-schema/src/budgets.ts`, unless `environment.json` overrides them:

| Kind                 | High                                    | Mobile                                  |
| -------------------- | --------------------------------------- | --------------------------------------- |
| Hero (`hero-portal`) | ≤ 2.5 MB, 250k triangles, 80 draw calls | ≤ 1.2 MB, 80k triangles, 40 draw calls  |
| Gallery              | ≤ 8 MB, 500k triangles, 150 draw calls  | ≤ 3.5 MB, 150k triangles, 60 draw calls |

When a tier is over 97 % of its file budget, the optimiser halves every texture size and runs again, up to 3 times. Each texture keeps a floor of 256 px and never exceeds the tier's `maxTextureDimension`. The number of passes per tier is recorded in the asset record's history notes.

## Source textures

The sourced maps are calibrated so that their mean matches the material library: the base colour (multiplied by its tint) matches the swatch, and the ORM green channel matches the roughness (see [sourcing-licenses.md](sourcing-licenses.md)). Because of that, glTF factors stay at 1 when a texture is present.
