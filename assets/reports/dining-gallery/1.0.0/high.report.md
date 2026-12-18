# Quality report: dining-gallery 1.0.0 (high)

- **Status:** PASSED
- **File:** `assets/optimized/dining-gallery/1.0.0/high.glb` (6.98 MB, 7,318,808 bytes)
- **SHA-256:** `016bdcd14af30a3c22b4e4d9d101ff7a4854c84148e166cf15170d339ee3e3a9`
- **Generated:** 2026-12-16T11:18:41.331Z by studio-automation asset:report
- **Complexity score:** 27 / 100 (heuristic)

> GPU texture memory and draw calls in this report are **estimates** derived from the file, not measurements.

## Budget (high)

| Metric | Value | Limit | Unit | Status |
| --- | --- | --- | --- | --- |
| fileBytes | 7,318,808 | 8,388,608 | bytes | ok |
| triangles | 8,388 | 500,000 | triangles | ok |
| drawCalls | 29 | 150 | draw calls (estimate) | ok |
| materials | 12 | 48 | materials | ok |
| maxTextureDimension | 2,048 | 2,048 | px | WARN |
| estimatedTextureBytes | 44,739,237 | 268,435,456 | bytes (estimate) | ok |

## Validation

Khronos glTF validator: 0 error(s), 54 warning(s), 50 info(s), 0 hint(s).

- **info** `KHRONOS_KNOWN`: VALUE_NOT_IN_LIST: Invalid value 'image/ktx2'. Valid values are ('image/jpeg', 'image/png'). (×17)
- **info** `KHRONOS_KNOWN`: MESH_PRIMITIVE_GENERATED_TANGENT_SPACE: Material requires a tangent space but the mesh primitive does not provide it. Runtime-generated tangent space may be non-portable across implementations. (×20)
- **info** `KHRONOS_KNOWN`: IMAGE_UNRECOGNIZED_FORMAT: Image format not recognized. (×17)

## Geometry

| Scenes | Nodes | Meshes | Primitives | Vertices | Triangles | Instanced nodes | Draw calls (est.) | Depth |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 41 | 20 | 29 | 10,676 | 8,388 | 4 | 29 | 2 |

Bounds (m): size 8.51 × 4.60 × 6.50; min -4.25 × -1.00 × -3.25; max 4.25 × 3.60 × 3.25

| Layer | Nodes | Triangles |
| --- | --- | --- |
| ceiling | 1 | 12 |
| decor | 5 | 1,176 |
| floor | 1 | 12 |
| furniture | 4 | 4,712 |
| lighting | 7 | 1,048 |
| structure | 2 | 204 |
| walls | 5 | 1,224 |

- Cameras: CAM_kitchen, CAM_overview, CAM_table
- Lights: LGT_downlight_downlight-1, LGT_downlight_downlight-2, LGT_downlight_downlight-3, LGT_pendant_pendant-1, LGT_pendant_pendant-2
- Hotspots: HOT_chairs, HOT_island, HOT_pendants, HOT_storage-wall, HOT_table
- Doors: DOOR_living-pavilion

## Materials (12)

| Name | Model | Slot | Variant | Textures | Missing | Primitives |
| --- | --- | --- | --- | --- | --- | --- |
| MAT_walls__lime-plaster | metallic-roughness | walls | lime-plaster | baseColor:baseColor, normal:normal, occlusion:orm, metallicRoughness:orm | — | 5 |
| MAT_art__canvas | metallic-roughness | art | canvas | — | — | 1 |
| MAT_joinery__natural-oak | metallic-roughness | joinery | natural-oak | baseColor:baseColor, normal:normal, occlusion:orm, metallicRoughness:orm | — | 5 |
| MAT_ceramic__stoneware | metallic-roughness | ceramic | stoneware | — | — | 3 |
| MAT_soil__earth | metallic-roughness | soil | earth | — | — | 1 |
| MAT_planting__foliage | metallic-roughness | planting | foliage | — | — | 1 |
| MAT_upholstery__linen | metallic-roughness | upholstery | linen | baseColor:baseColor, normal:normal, occlusion:orm, metallicRoughness:orm | — | 3 |
| MAT_worktop__carrara-marble | metallic-roughness | worktop | carrara-marble | baseColor:baseColor, normal:normal, occlusion:orm, metallicRoughness:orm | — | 1 |
| MAT_metal__brushed-brass | metallic-roughness | metal | brushed-brass | normal:normal, occlusion:orm, metallicRoughness:orm | — | 5 |
| MAT_table__walnut | metallic-roughness | table | walnut | baseColor:baseColor, normal:normal, occlusion:orm, metallicRoughness:orm | — | 1 |
| MAT_light__warm | metallic-roughness | light | warm | — | — | 2 |
| MAT_glass__clear | metallic-roughness | glass | clear | — | — | 1 |

Unsupported extensions: none

## Textures (17)

| Name | Format | Size | Bytes | GPU (est.) | Power of two | Used by |
| --- | --- | --- | --- | --- | --- | --- |
| normal | ktx2-uastc | 1024×1024 | 928.7 KB | 1.33 MB | yes | MAT_walls__lime-plaster.normal |
| orm | ktx2-etc1s | 1024×1024 | 187.7 KB | 1.33 MB | yes | MAT_walls__lime-plaster.occlusion, MAT_walls__lime-plaster.metallicRoughness |
| baseColor | ktx2-etc1s | 2048×2048 | 615.6 KB | 5.33 MB | yes | MAT_walls__lime-plaster.baseColor |
| normal | ktx2-uastc | 1024×1024 | 387.7 KB | 1.33 MB | yes | MAT_joinery__natural-oak.normal |
| orm | ktx2-etc1s | 1024×1024 | 188.8 KB | 1.33 MB | yes | MAT_joinery__natural-oak.occlusion, MAT_joinery__natural-oak.metallicRoughness |
| baseColor | ktx2-etc1s | 2048×2048 | 631.5 KB | 5.33 MB | yes | MAT_joinery__natural-oak.baseColor |
| normal | ktx2-uastc | 1024×1024 | 874.1 KB | 1.33 MB | yes | MAT_upholstery__linen.normal |
| orm | ktx2-etc1s | 1024×1024 | 187.1 KB | 1.33 MB | yes | MAT_upholstery__linen.occlusion, MAT_upholstery__linen.metallicRoughness |
| baseColor | ktx2-etc1s | 2048×2048 | 591.7 KB | 5.33 MB | yes | MAT_upholstery__linen.baseColor |
| normal | ktx2-uastc | 1024×1024 | 306.6 KB | 1.33 MB | yes | MAT_worktop__carrara-marble.normal |
| orm | ktx2-etc1s | 1024×1024 | 85.0 KB | 1.33 MB | yes | MAT_worktop__carrara-marble.occlusion, MAT_worktop__carrara-marble.metallicRoughness |
| baseColor | ktx2-etc1s | 2048×2048 | 501.3 KB | 5.33 MB | yes | MAT_worktop__carrara-marble.baseColor |
| normal | ktx2-uastc | 1024×1024 | 320.1 KB | 1.33 MB | yes | MAT_metal__brushed-brass.normal |
| orm | ktx2-etc1s | 1024×1024 | 144.3 KB | 1.33 MB | yes | MAT_metal__brushed-brass.occlusion, MAT_metal__brushed-brass.metallicRoughness |
| normal | ktx2-uastc | 1024×1024 | 342.0 KB | 1.33 MB | yes | MAT_table__walnut.normal |
| orm | ktx2-etc1s | 1024×1024 | 154.9 KB | 1.33 MB | yes | MAT_table__walnut.occlusion, MAT_table__walnut.metallicRoughness |
| baseColor | ktx2-etc1s | 2048×2048 | 566.9 KB | 5.33 MB | yes | MAT_table__walnut.baseColor |

Total: 6.85 MB on disk, 42.67 MB estimated GPU memory.

## LOD

| Level | Nodes | Triangles |
| --- | --- | --- |
| LOD0 | 20 | 8,388 |

Missing levels: none

## Performance

- File: 6.98 MB; geometry data: 142.3 KB; texture data: 6.85 MB; materials: 12
- Measured: not measured yet.

## Recommendations

- **warning**: Near budget: maxTextureDimension is 2,048 px (limit 2,048) — downscale the largest textures for this tier.

## Approval

- Technical: pending
- Visual: pending

Approval is recorded by a named human reviewer, never by automation.
