# Quality report: living-pavilion 1.0.0 (high)

- **Status:** PASSED
- **File:** `assets/optimized/living-pavilion/1.0.0/high.glb` (6.86 MB, 7,195,136 bytes)
- **SHA-256:** `d9b68adfdf17eb0eb2af52a79a7e6504a672a0215ee7fe5fb561e11d0bb0c3a3`
- **Generated:** 2026-12-16T11:18:41.489Z by studio-automation asset:report
- **Complexity score:** 28.5 / 100 (heuristic)

> GPU texture memory and draw calls in this report are **estimates** derived from the file, not measurements.

## Budget (high)

| Metric | Value | Limit | Unit | Status |
| --- | --- | --- | --- | --- |
| fileBytes | 7,195,136 | 8,388,608 | bytes | ok |
| triangles | 8,076 | 500,000 | triangles | ok |
| drawCalls | 40 | 150 | draw calls (estimate) | ok |
| materials | 13 | 48 | materials | ok |
| maxTextureDimension | 2,048 | 2,048 | px | WARN |
| estimatedTextureBytes | 44,739,237 | 268,435,456 | bytes (estimate) | ok |

## Validation

Khronos glTF validator: 0 error(s), 60 warning(s), 39 info(s), 0 hint(s).

- **info** `KHRONOS_KNOWN`: VALUE_NOT_IN_LIST: Invalid value 'image/ktx2'. Valid values are ('image/jpeg', 'image/png'). (×17)
- **info** `KHRONOS_KNOWN`: MESH_PRIMITIVE_GENERATED_TANGENT_SPACE: Material requires a tangent space but the mesh primitive does not provide it. Runtime-generated tangent space may be non-portable across implementations. (×26)
- **info** `KHRONOS_KNOWN`: IMAGE_UNRECOGNIZED_FORMAT: Image format not recognized. (×17)

## Geometry

| Scenes | Nodes | Meshes | Primitives | Vertices | Triangles | Instanced nodes | Draw calls (est.) | Depth |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 54 | 30 | 40 | 8,243 | 8,076 | 2 | 40 | 2 |

Bounds (m): size 11.00 × 5.11 × 14.10; min -5.50 × -0.51 × -10.35; max 5.50 × 4.60 × 3.75

| Layer | Nodes | Triangles |
| --- | --- | --- |
| ceiling | 1 | 12 |
| decor | 13 | 2,880 |
| floor | 1 | 12 |
| furniture | 6 | 3,656 |
| lighting | 9 | 1,180 |
| structure | 2 | 204 |
| walls | 4 | 132 |

- Cameras: CAM_courtyard, CAM_joinery, CAM_overview, CAM_seating
- Lights: LGT_downlight_downlight-1, LGT_downlight_downlight-2, LGT_downlight_downlight-3, LGT_downlight_downlight-4, LGT_lamp_floor-lamp, LGT_pendant_pendant
- Hotspots: HOT_coffee-table, HOT_credenza, HOT_floor, HOT_floor-lamp, HOT_glazing, HOT_sofa
- Doors: DOOR_dining-gallery

## Materials (13)

| Name | Model | Slot | Variant | Textures | Missing | Primitives |
| --- | --- | --- | --- | --- | --- | --- |
| MAT_walls__lime-plaster | metallic-roughness | walls | lime-plaster | baseColor:baseColor, normal:normal, occlusion:orm, metallicRoughness:orm | — | 7 |
| MAT_art__canvas | metallic-roughness | art | canvas | — | — | 2 |
| MAT_joinery__walnut | metallic-roughness | joinery | walnut | baseColor:baseColor, normal:normal, occlusion:orm, metallicRoughness:orm | — | 5 |
| MAT_ceramic__stoneware | metallic-roughness | ceramic | stoneware | — | — | 3 |
| MAT_paving__travertine | metallic-roughness | paving | travertine | baseColor:baseColor, normal:normal, occlusion:orm, metallicRoughness:orm | — | 4 |
| MAT_planting__foliage | metallic-roughness | planting | foliage | — | — | 3 |
| MAT_bark__olive | metallic-roughness | bark | olive | — | — | 1 |
| MAT_soil__earth | metallic-roughness | soil | earth | — | — | 1 |
| MAT_upholstery__boucle | metallic-roughness | upholstery | boucle | baseColor:baseColor, normal:normal, occlusion:orm, metallicRoughness:orm | — | 4 |
| MAT_stone__carrara-marble | metallic-roughness | stone | carrara-marble | baseColor:baseColor, normal:normal, occlusion:orm, metallicRoughness:orm | — | 1 |
| MAT_metal__brushed-brass | metallic-roughness | metal | brushed-brass | normal:normal, occlusion:orm, metallicRoughness:orm | — | 5 |
| MAT_light__warm | metallic-roughness | light | warm | — | — | 3 |
| MAT_glass__clear | metallic-roughness | glass | clear | — | — | 1 |

Unsupported extensions: none

## Textures (17)

| Name | Format | Size | Bytes | GPU (est.) | Power of two | Used by |
| --- | --- | --- | --- | --- | --- | --- |
| normal | ktx2-uastc | 1024×1024 | 928.7 KB | 1.33 MB | yes | MAT_walls__lime-plaster.normal |
| orm | ktx2-etc1s | 1024×1024 | 187.7 KB | 1.33 MB | yes | MAT_walls__lime-plaster.occlusion, MAT_walls__lime-plaster.metallicRoughness |
| baseColor | ktx2-etc1s | 2048×2048 | 615.6 KB | 5.33 MB | yes | MAT_walls__lime-plaster.baseColor |
| normal | ktx2-uastc | 1024×1024 | 342.0 KB | 1.33 MB | yes | MAT_joinery__walnut.normal |
| orm | ktx2-etc1s | 1024×1024 | 154.9 KB | 1.33 MB | yes | MAT_joinery__walnut.occlusion, MAT_joinery__walnut.metallicRoughness |
| baseColor | ktx2-etc1s | 2048×2048 | 566.9 KB | 5.33 MB | yes | MAT_joinery__walnut.baseColor |
| normal | ktx2-uastc | 1024×1024 | 217.0 KB | 1.33 MB | yes | MAT_paving__travertine.normal |
| orm | ktx2-etc1s | 1024×1024 | 71.0 KB | 1.33 MB | yes | MAT_paving__travertine.occlusion, MAT_paving__travertine.metallicRoughness |
| baseColor | ktx2-etc1s | 2048×2048 | 578.1 KB | 5.33 MB | yes | MAT_paving__travertine.baseColor |
| normal | ktx2-uastc | 1024×1024 | 1.01 MB | 1.33 MB | yes | MAT_upholstery__boucle.normal |
| orm | ktx2-etc1s | 1024×1024 | 226.4 KB | 1.33 MB | yes | MAT_upholstery__boucle.occlusion, MAT_upholstery__boucle.metallicRoughness |
| baseColor | ktx2-etc1s | 2048×2048 | 587.1 KB | 5.33 MB | yes | MAT_upholstery__boucle.baseColor |
| normal | ktx2-uastc | 1024×1024 | 306.6 KB | 1.33 MB | yes | MAT_stone__carrara-marble.normal |
| orm | ktx2-etc1s | 1024×1024 | 85.0 KB | 1.33 MB | yes | MAT_stone__carrara-marble.occlusion, MAT_stone__carrara-marble.metallicRoughness |
| baseColor | ktx2-etc1s | 2048×2048 | 501.3 KB | 5.33 MB | yes | MAT_stone__carrara-marble.baseColor |
| normal | ktx2-uastc | 1024×1024 | 320.1 KB | 1.33 MB | yes | MAT_metal__brushed-brass.normal |
| orm | ktx2-etc1s | 1024×1024 | 144.3 KB | 1.33 MB | yes | MAT_metal__brushed-brass.occlusion, MAT_metal__brushed-brass.metallicRoughness |

Total: 6.71 MB on disk, 42.67 MB estimated GPU memory.

## LOD

| Level | Nodes | Triangles |
| --- | --- | --- |
| LOD0 | 30 | 8,076 |

Missing levels: none

## Performance

- File: 6.86 MB; geometry data: 157.4 KB; texture data: 6.71 MB; materials: 13
- Measured: not measured yet.

## Recommendations

- **warning**: Near budget: maxTextureDimension is 2,048 px (limit 2,048) — downscale the largest textures for this tier.

## Approval

- Technical: pending
- Visual: pending

Approval is recorded by a named human reviewer, never by automation.
