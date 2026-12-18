# Quality report: dining-gallery 1.0.0 (mobile)

- **Status:** PASSED
- **File:** `assets/optimized/dining-gallery/1.0.0/mobile.glb` (1.70 MB, 1,785,764 bytes)
- **SHA-256:** `8de071d94509a2b97657a8ae5a6d5c9bb0b64013be3d4232c6a3459469ffb965`
- **Generated:** 2026-12-16T11:18:41.331Z by studio-automation asset:report
- **Complexity score:** 26 / 100 (heuristic)

> GPU texture memory and draw calls in this report are **estimates** derived from the file, not measurements.

## Budget (mobile)

| Metric | Value | Limit | Unit | Status |
| --- | --- | --- | --- | --- |
| fileBytes | 1,785,764 | 3,670,016 | bytes | ok |
| triangles | 6,918 | 150,000 | triangles | ok |
| drawCalls | 29 | 60 | draw calls (estimate) | ok |
| materials | 12 | 32 | materials | ok |
| maxTextureDimension | 1,024 | 1,024 | px | WARN |
| estimatedTextureBytes | 11,184,805 | 100,663,296 | bytes (estimate) | ok |

## Validation

Khronos glTF validator: 0 error(s), 54 warning(s), 50 info(s), 0 hint(s).

- **info** `KHRONOS_KNOWN`: VALUE_NOT_IN_LIST: Invalid value 'image/ktx2'. Valid values are ('image/jpeg', 'image/png'). (×17)
- **info** `KHRONOS_KNOWN`: MESH_PRIMITIVE_GENERATED_TANGENT_SPACE: Material requires a tangent space but the mesh primitive does not provide it. Runtime-generated tangent space may be non-portable across implementations. (×20)
- **info** `KHRONOS_KNOWN`: IMAGE_UNRECOGNIZED_FORMAT: Image format not recognized. (×17)

## Geometry

| Scenes | Nodes | Meshes | Primitives | Vertices | Triangles | Instanced nodes | Draw calls (est.) | Depth |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 41 | 20 | 29 | 9,455 | 6,918 | 4 | 29 | 2 |

Bounds (m): size 8.51 × 4.60 × 6.50; min -4.25 × -1.00 × -3.25; max 4.25 × 3.60 × 3.25

| Layer | Nodes | Triangles |
| --- | --- | --- |
| ceiling | 1 | 12 |
| decor | 5 | 1,168 |
| floor | 1 | 12 |
| furniture | 4 | 3,442 |
| lighting | 7 | 856 |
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
| normal | ktx2-uastc | 512×512 | 161.8 KB | 341.3 KB | yes | MAT_walls__lime-plaster.normal |
| orm | ktx2-etc1s | 512×512 | 55.4 KB | 341.3 KB | yes | MAT_walls__lime-plaster.occlusion, MAT_walls__lime-plaster.metallicRoughness |
| baseColor | ktx2-etc1s | 1024×1024 | 152.1 KB | 1.33 MB | yes | MAT_walls__lime-plaster.baseColor |
| normal | ktx2-uastc | 512×512 | 85.6 KB | 341.3 KB | yes | MAT_joinery__natural-oak.normal |
| orm | ktx2-etc1s | 512×512 | 54.0 KB | 341.3 KB | yes | MAT_joinery__natural-oak.occlusion, MAT_joinery__natural-oak.metallicRoughness |
| baseColor | ktx2-etc1s | 1024×1024 | 159.5 KB | 1.33 MB | yes | MAT_joinery__natural-oak.baseColor |
| normal | ktx2-uastc | 512×512 | 143.6 KB | 341.3 KB | yes | MAT_upholstery__linen.normal |
| orm | ktx2-etc1s | 512×512 | 53.9 KB | 341.3 KB | yes | MAT_upholstery__linen.occlusion, MAT_upholstery__linen.metallicRoughness |
| baseColor | ktx2-etc1s | 1024×1024 | 141.5 KB | 1.33 MB | yes | MAT_upholstery__linen.baseColor |
| normal | ktx2-uastc | 512×512 | 80.9 KB | 341.3 KB | yes | MAT_worktop__carrara-marble.normal |
| orm | ktx2-etc1s | 512×512 | 28.1 KB | 341.3 KB | yes | MAT_worktop__carrara-marble.occlusion, MAT_worktop__carrara-marble.metallicRoughness |
| baseColor | ktx2-etc1s | 1024×1024 | 134.5 KB | 1.33 MB | yes | MAT_worktop__carrara-marble.baseColor |
| normal | ktx2-uastc | 512×512 | 60.9 KB | 341.3 KB | yes | MAT_metal__brushed-brass.normal |
| orm | ktx2-etc1s | 512×512 | 45.0 KB | 341.3 KB | yes | MAT_metal__brushed-brass.occlusion, MAT_metal__brushed-brass.metallicRoughness |
| normal | ktx2-uastc | 512×512 | 78.1 KB | 341.3 KB | yes | MAT_table__walnut.normal |
| orm | ktx2-etc1s | 512×512 | 37.7 KB | 341.3 KB | yes | MAT_table__walnut.occlusion, MAT_table__walnut.metallicRoughness |
| baseColor | ktx2-etc1s | 1024×1024 | 143.0 KB | 1.33 MB | yes | MAT_table__walnut.baseColor |

Total: 1.58 MB on disk, 10.67 MB estimated GPU memory.

## LOD

| Level | Nodes | Triangles |
| --- | --- | --- |
| LOD1 | 20 | 6,918 |

Missing levels: none

## Performance

- File: 1.70 MB; geometry data: 132.1 KB; texture data: 1.58 MB; materials: 12
- Measured: not measured yet.

## Recommendations

- **warning**: Near budget: maxTextureDimension is 1,024 px (limit 1,024) — downscale the largest textures for this tier.

## Approval

- Technical: pending
- Visual: pending

Approval is recorded by a named human reviewer, never by automation.
