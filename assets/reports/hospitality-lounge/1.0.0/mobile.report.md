# Quality report: hospitality-lounge 1.0.0 (mobile)

- **Status:** PASSED
- **File:** `assets/optimized/hospitality-lounge/1.0.0/mobile.glb` (1.99 MB, 2,082,272 bytes)
- **SHA-256:** `e0c53291b142af1c562d25e8cf8f8d4707d377fe2068feeb2f38606aac9168ae`
- **Generated:** 2026-12-16T11:18:41.431Z by studio-automation asset:report
- **Complexity score:** 40 / 100 (heuristic)

> GPU texture memory and draw calls in this report are **estimates** derived from the file, not measurements.

## Budget (mobile)

| Metric | Value | Limit | Unit | Status |
| --- | --- | --- | --- | --- |
| fileBytes | 2,082,272 | 3,670,016 | bytes | ok |
| triangles | 22,362 | 150,000 | triangles | ok |
| drawCalls | 50 | 60 | draw calls (estimate) | ok |
| materials | 12 | 32 | materials | ok |
| maxTextureDimension | 1,024 | 1,024 | px | WARN |
| estimatedTextureBytes | 11,184,805 | 100,663,296 | bytes (estimate) | ok |

## Validation

Khronos glTF validator: 0 error(s), 64 warning(s), 79 info(s), 0 hint(s).

- **info** `KHRONOS_KNOWN`: VALUE_NOT_IN_LIST: Invalid value 'image/ktx2'. Valid values are ('image/jpeg', 'image/png'). (×17)
- **info** `KHRONOS_KNOWN`: MESH_PRIMITIVE_GENERATED_TANGENT_SPACE: Material requires a tangent space but the mesh primitive does not provide it. Runtime-generated tangent space may be non-portable across implementations. (×30)
- **info** `KHRONOS_KNOWN`: IMAGE_UNRECOGNIZED_FORMAT: Image format not recognized. (×17)

## Geometry

| Scenes | Nodes | Meshes | Primitives | Vertices | Triangles | Instanced nodes | Draw calls (est.) | Depth |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 56 | 30 | 50 | 27,288 | 22,362 | 9 | 50 | 2 |

Bounds (m): size 14.60 × 5.45 × 10.60; min -7.30 × -1.00 × -5.30; max 7.30 × 4.45 × 5.30

| Layer | Nodes | Triangles |
| --- | --- | --- |
| ceiling | 1 | 12 |
| decor | 8 | 2,846 |
| floor | 1 | 12 |
| furniture | 9 | 16,772 |
| lighting | 15 | 1,700 |
| structure | 3 | 792 |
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
| normal | ktx2-uastc | 512×512 | 161.8 KB | 341.3 KB | yes | MAT_walls__lime-plaster.normal |
| orm | ktx2-etc1s | 512×512 | 55.4 KB | 341.3 KB | yes | MAT_walls__lime-plaster.occlusion, MAT_walls__lime-plaster.metallicRoughness |
| baseColor | ktx2-etc1s | 1024×1024 | 152.1 KB | 1.33 MB | yes | MAT_walls__lime-plaster.baseColor |
| normal | ktx2-uastc | 512×512 | 60.9 KB | 341.3 KB | yes | MAT_metal__bronze.normal |
| orm | ktx2-etc1s | 512×512 | 44.9 KB | 341.3 KB | yes | MAT_metal__bronze.occlusion, MAT_metal__bronze.metallicRoughness |
| normal | ktx2-uastc | 512×512 | 268.8 KB | 341.3 KB | yes | MAT_upholstery__boucle.normal |
| orm | ktx2-etc1s | 512×512 | 63.9 KB | 341.3 KB | yes | MAT_upholstery__boucle.occlusion, MAT_upholstery__boucle.metallicRoughness |
| baseColor | ktx2-etc1s | 1024×1024 | 168.9 KB | 1.33 MB | yes | MAT_upholstery__boucle.baseColor |
| normal | ktx2-uastc | 512×512 | 53.3 KB | 341.3 KB | yes | MAT_floor__travertine.normal |
| orm | ktx2-etc1s | 512×512 | 20.7 KB | 341.3 KB | yes | MAT_floor__travertine.occlusion, MAT_floor__travertine.metallicRoughness |
| baseColor | ktx2-etc1s | 1024×1024 | 149.1 KB | 1.33 MB | yes | MAT_floor__travertine.baseColor |
| normal | ktx2-uastc | 512×512 | 78.1 KB | 341.3 KB | yes | MAT_joinery__walnut.normal |
| orm | ktx2-etc1s | 512×512 | 37.7 KB | 341.3 KB | yes | MAT_joinery__walnut.occlusion, MAT_joinery__walnut.metallicRoughness |
| baseColor | ktx2-etc1s | 1024×1024 | 143.0 KB | 1.33 MB | yes | MAT_joinery__walnut.baseColor |
| normal | ktx2-uastc | 512×512 | 69.6 KB | 341.3 KB | yes | MAT_bar__nero-marquina.normal |
| orm | ktx2-etc1s | 512×512 | 31.1 KB | 341.3 KB | yes | MAT_bar__nero-marquina.occlusion, MAT_bar__nero-marquina.metallicRoughness |
| baseColor | ktx2-etc1s | 1024×1024 | 174.4 KB | 1.33 MB | yes | MAT_bar__nero-marquina.baseColor |

Total: 1.69 MB on disk, 10.67 MB estimated GPU memory.

## LOD

| Level | Nodes | Triangles |
| --- | --- | --- |
| LOD1 | 30 | 22,362 |

Missing levels: none

## Performance

- File: 1.99 MB; geometry data: 394.6 KB; texture data: 1.69 MB; materials: 12
- Measured: not measured yet.

## Recommendations

- **warning**: Near budget: maxTextureDimension is 1,024 px (limit 1,024) — downscale the largest textures for this tier.

## Approval

- Technical: pending
- Visual: pending

Approval is recorded by a named human reviewer, never by automation.
