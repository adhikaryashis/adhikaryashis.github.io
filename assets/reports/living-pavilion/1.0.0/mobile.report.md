# Quality report: living-pavilion 1.0.0 (mobile)

- **Status:** PASSED
- **File:** `assets/optimized/living-pavilion/1.0.0/mobile.glb` (1.81 MB, 1,897,172 bytes)
- **SHA-256:** `8179cc0ec80ce085f4d130ce17183e85ee6a1cca18c990d1731a229152f70411`
- **Generated:** 2026-12-16T11:18:41.489Z by studio-automation asset:report
- **Complexity score:** 31.1 / 100 (heuristic)

> GPU texture memory and draw calls in this report are **estimates** derived from the file, not measurements.

## Budget (mobile)

| Metric | Value | Limit | Unit | Status |
| --- | --- | --- | --- | --- |
| fileBytes | 1,897,172 | 3,670,016 | bytes | ok |
| triangles | 6,988 | 150,000 | triangles | ok |
| drawCalls | 40 | 60 | draw calls (estimate) | ok |
| materials | 13 | 32 | materials | ok |
| maxTextureDimension | 1,024 | 1,024 | px | WARN |
| estimatedTextureBytes | 11,184,805 | 100,663,296 | bytes (estimate) | ok |

## Validation

Khronos glTF validator: 0 error(s), 60 warning(s), 39 info(s), 0 hint(s).

- **info** `KHRONOS_KNOWN`: VALUE_NOT_IN_LIST: Invalid value 'image/ktx2'. Valid values are ('image/jpeg', 'image/png'). (×17)
- **info** `KHRONOS_KNOWN`: MESH_PRIMITIVE_GENERATED_TANGENT_SPACE: Material requires a tangent space but the mesh primitive does not provide it. Runtime-generated tangent space may be non-portable across implementations. (×26)
- **info** `KHRONOS_KNOWN`: IMAGE_UNRECOGNIZED_FORMAT: Image format not recognized. (×17)

## Geometry

| Scenes | Nodes | Meshes | Primitives | Vertices | Triangles | Instanced nodes | Draw calls (est.) | Depth |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 54 | 30 | 40 | 7,416 | 6,988 | 2 | 40 | 2 |

Bounds (m): size 11.00 × 5.11 × 14.10; min -5.50 × -0.51 × -10.35; max 5.50 × 4.60 × 3.75

| Layer | Nodes | Triangles |
| --- | --- | --- |
| ceiling | 1 | 12 |
| decor | 13 | 2,552 |
| floor | 1 | 12 |
| furniture | 6 | 2,912 |
| lighting | 9 | 1,164 |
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
| normal | ktx2-uastc | 512×512 | 161.8 KB | 341.3 KB | yes | MAT_walls__lime-plaster.normal |
| orm | ktx2-etc1s | 512×512 | 55.4 KB | 341.3 KB | yes | MAT_walls__lime-plaster.occlusion, MAT_walls__lime-plaster.metallicRoughness |
| baseColor | ktx2-etc1s | 1024×1024 | 152.1 KB | 1.33 MB | yes | MAT_walls__lime-plaster.baseColor |
| normal | ktx2-uastc | 512×512 | 78.1 KB | 341.3 KB | yes | MAT_joinery__walnut.normal |
| orm | ktx2-etc1s | 512×512 | 37.7 KB | 341.3 KB | yes | MAT_joinery__walnut.occlusion, MAT_joinery__walnut.metallicRoughness |
| baseColor | ktx2-etc1s | 1024×1024 | 143.0 KB | 1.33 MB | yes | MAT_joinery__walnut.baseColor |
| normal | ktx2-uastc | 512×512 | 53.3 KB | 341.3 KB | yes | MAT_paving__travertine.normal |
| orm | ktx2-etc1s | 512×512 | 20.7 KB | 341.3 KB | yes | MAT_paving__travertine.occlusion, MAT_paving__travertine.metallicRoughness |
| baseColor | ktx2-etc1s | 1024×1024 | 149.1 KB | 1.33 MB | yes | MAT_paving__travertine.baseColor |
| normal | ktx2-uastc | 512×512 | 268.8 KB | 341.3 KB | yes | MAT_upholstery__boucle.normal |
| orm | ktx2-etc1s | 512×512 | 63.9 KB | 341.3 KB | yes | MAT_upholstery__boucle.occlusion, MAT_upholstery__boucle.metallicRoughness |
| baseColor | ktx2-etc1s | 1024×1024 | 168.9 KB | 1.33 MB | yes | MAT_upholstery__boucle.baseColor |
| normal | ktx2-uastc | 512×512 | 80.9 KB | 341.3 KB | yes | MAT_stone__carrara-marble.normal |
| orm | ktx2-etc1s | 512×512 | 28.1 KB | 341.3 KB | yes | MAT_stone__carrara-marble.occlusion, MAT_stone__carrara-marble.metallicRoughness |
| baseColor | ktx2-etc1s | 1024×1024 | 134.5 KB | 1.33 MB | yes | MAT_stone__carrara-marble.baseColor |
| normal | ktx2-uastc | 512×512 | 60.9 KB | 341.3 KB | yes | MAT_metal__brushed-brass.normal |
| orm | ktx2-etc1s | 512×512 | 45.0 KB | 341.3 KB | yes | MAT_metal__brushed-brass.occlusion, MAT_metal__brushed-brass.metallicRoughness |

Total: 1.66 MB on disk, 10.67 MB estimated GPU memory.

## LOD

| Level | Nodes | Triangles |
| --- | --- | --- |
| LOD1 | 30 | 6,988 |

Missing levels: none

## Performance

- File: 1.81 MB; geometry data: 140.9 KB; texture data: 1.66 MB; materials: 13
- Measured: not measured yet.

## Recommendations

- **warning**: Near budget: maxTextureDimension is 1,024 px (limit 1,024) — downscale the largest textures for this tier.

## Approval

- Technical: pending
- Visual: pending

Approval is recorded by a named human reviewer, never by automation.
