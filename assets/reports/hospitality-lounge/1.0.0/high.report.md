# Quality report: hospitality-lounge 1.0.0 (high)

- **Status:** PASSED
- **File:** `assets/optimized/hospitality-lounge/1.0.0/high.glb` (7.14 MB, 7,488,736 bytes)
- **SHA-256:** `6d1d5852c80caad801dc859ed947ae4004642a20f354777cfcefa3a69614b976`
- **Generated:** 2026-12-16T11:18:41.431Z by studio-automation asset:report
- **Complexity score:** 32.1 / 100 (heuristic)

> GPU texture memory and draw calls in this report are **estimates** derived from the file, not measurements.

## Budget (high)

| Metric | Value | Limit | Unit | Status |
| --- | --- | --- | --- | --- |
| fileBytes | 7,488,736 | 8,388,608 | bytes | ok |
| triangles | 24,116 | 500,000 | triangles | ok |
| drawCalls | 50 | 150 | draw calls (estimate) | ok |
| materials | 12 | 48 | materials | ok |
| maxTextureDimension | 2,048 | 2,048 | px | WARN |
| estimatedTextureBytes | 44,739,237 | 268,435,456 | bytes (estimate) | ok |

## Validation

Khronos glTF validator: 0 error(s), 64 warning(s), 79 info(s), 0 hint(s).

- **info** `KHRONOS_KNOWN`: VALUE_NOT_IN_LIST: Invalid value 'image/ktx2'. Valid values are ('image/jpeg', 'image/png'). (×17)
- **info** `KHRONOS_KNOWN`: MESH_PRIMITIVE_GENERATED_TANGENT_SPACE: Material requires a tangent space but the mesh primitive does not provide it. Runtime-generated tangent space may be non-portable across implementations. (×30)
- **info** `KHRONOS_KNOWN`: IMAGE_UNRECOGNIZED_FORMAT: Image format not recognized. (×17)

## Geometry

| Scenes | Nodes | Meshes | Primitives | Vertices | Triangles | Instanced nodes | Draw calls (est.) | Depth |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 56 | 30 | 50 | 28,562 | 24,116 | 9 | 50 | 2 |

Bounds (m): size 14.60 × 5.45 × 10.60; min -7.30 × -1.00 × -5.30; max 7.30 × 4.45 × 5.30

| Layer | Nodes | Triangles |
| --- | --- | --- |
| ceiling | 1 | 12 |
| decor | 8 | 3,080 |
| floor | 1 | 12 |
| furniture | 9 | 17,908 |
| lighting | 15 | 1,712 |
| structure | 3 | 1,164 |
| walls | 4 | 228 |

- Cameras: CAM_arrival, CAM_bar, CAM_lounge
- Lights: LGT_downlight_downlight-1, LGT_downlight_downlight-2, LGT_downlight_downlight-3, LGT_downlight_downlight-4, LGT_pendant_pendant-bar-1, LGT_pendant_pendant-bar-2, LGT_pendant_pendant-bar-3, LGT_pendant_pendant-lounge-1, LGT_pendant_pendant-lounge-2, LGT_wall_wall-light-1, LGT_wall_wall-light-2
- Hotspots: HOT_back-bar, HOT_banquette, HOT_bar, HOT_columns, HOT_lounge
- Doors: none

## Materials (12)

| Name | Model | Slot | Variant | Textures | Missing | Primitives |
| --- | --- | --- | --- | --- | --- | --- |
| MAT_walls__lime-plaster | metallic-roughness | walls | lime-plaster | baseColor:baseColor, normal:normal, occlusion:orm, metallicRoughness:orm | — | 5 |
| MAT_art__canvas | metallic-roughness | art | canvas | — | — | 2 |
| MAT_metal__bronze | metallic-roughness | metal | bronze | normal:normal, occlusion:orm, metallicRoughness:orm | — | 12 |
| MAT_ceramic__stoneware | metallic-roughness | ceramic | stoneware | — | — | 5 |
| MAT_upholstery__boucle | metallic-roughness | upholstery | boucle | baseColor:baseColor, normal:normal, occlusion:orm, metallicRoughness:orm | — | 5 |
| MAT_soil__earth | metallic-roughness | soil | earth | — | — | 3 |
| MAT_planting__foliage | metallic-roughness | planting | foliage | — | — | 3 |
| MAT_floor__travertine | metallic-roughness | floor | travertine | baseColor:baseColor, normal:normal, occlusion:orm, metallicRoughness:orm | — | 2 |
| MAT_light__warm | metallic-roughness | light | warm | — | — | 5 |
| MAT_glass__clear | metallic-roughness | glass | clear | — | — | 2 |
| MAT_joinery__walnut | metallic-roughness | joinery | walnut | baseColor:baseColor, normal:normal, occlusion:orm, metallicRoughness:orm | — | 3 |
| MAT_bar__nero-marquina | metallic-roughness | bar | nero-marquina | baseColor:baseColor, normal:normal, occlusion:orm, metallicRoughness:orm | — | 3 |

Unsupported extensions: none

## Textures (17)

| Name | Format | Size | Bytes | GPU (est.) | Power of two | Used by |
| --- | --- | --- | --- | --- | --- | --- |
| normal | ktx2-uastc | 1024×1024 | 928.7 KB | 1.33 MB | yes | MAT_walls__lime-plaster.normal |
| orm | ktx2-etc1s | 1024×1024 | 187.7 KB | 1.33 MB | yes | MAT_walls__lime-plaster.occlusion, MAT_walls__lime-plaster.metallicRoughness |
| baseColor | ktx2-etc1s | 2048×2048 | 615.6 KB | 5.33 MB | yes | MAT_walls__lime-plaster.baseColor |
| normal | ktx2-uastc | 1024×1024 | 320.1 KB | 1.33 MB | yes | MAT_metal__bronze.normal |
| orm | ktx2-etc1s | 1024×1024 | 144.5 KB | 1.33 MB | yes | MAT_metal__bronze.occlusion, MAT_metal__bronze.metallicRoughness |
| normal | ktx2-uastc | 1024×1024 | 1.01 MB | 1.33 MB | yes | MAT_upholstery__boucle.normal |
| orm | ktx2-etc1s | 1024×1024 | 226.4 KB | 1.33 MB | yes | MAT_upholstery__boucle.occlusion, MAT_upholstery__boucle.metallicRoughness |
| baseColor | ktx2-etc1s | 2048×2048 | 587.1 KB | 5.33 MB | yes | MAT_upholstery__boucle.baseColor |
| normal | ktx2-uastc | 1024×1024 | 217.0 KB | 1.33 MB | yes | MAT_floor__travertine.normal |
| orm | ktx2-etc1s | 1024×1024 | 71.0 KB | 1.33 MB | yes | MAT_floor__travertine.occlusion, MAT_floor__travertine.metallicRoughness |
| baseColor | ktx2-etc1s | 2048×2048 | 578.1 KB | 5.33 MB | yes | MAT_floor__travertine.baseColor |
| normal | ktx2-uastc | 1024×1024 | 342.0 KB | 1.33 MB | yes | MAT_joinery__walnut.normal |
| orm | ktx2-etc1s | 1024×1024 | 154.9 KB | 1.33 MB | yes | MAT_joinery__walnut.occlusion, MAT_joinery__walnut.metallicRoughness |
| baseColor | ktx2-etc1s | 2048×2048 | 566.9 KB | 5.33 MB | yes | MAT_joinery__walnut.baseColor |
| normal | ktx2-uastc | 1024×1024 | 250.4 KB | 1.33 MB | yes | MAT_bar__nero-marquina.normal |
| orm | ktx2-etc1s | 1024×1024 | 93.8 KB | 1.33 MB | yes | MAT_bar__nero-marquina.occlusion, MAT_bar__nero-marquina.metallicRoughness |
| baseColor | ktx2-etc1s | 2048×2048 | 678.8 KB | 5.33 MB | yes | MAT_bar__nero-marquina.baseColor |

Total: 6.83 MB on disk, 42.67 MB estimated GPU memory.

## LOD

| Level | Nodes | Triangles |
| --- | --- | --- |
| LOD0 | 30 | 24,116 |

Missing levels: none

## Performance

- File: 7.14 MB; geometry data: 422.0 KB; texture data: 6.83 MB; materials: 12
- Measured: not measured yet.

## Recommendations

- **warning**: Near budget: maxTextureDimension is 2,048 px (limit 2,048) — downscale the largest textures for this tier.

## Approval

- Technical: pending
- Visual: pending

Approval is recorded by a named human reviewer, never by automation.
