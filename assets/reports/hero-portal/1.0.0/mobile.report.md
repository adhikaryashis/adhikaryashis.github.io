# Quality report: hero-portal 1.0.0 (mobile)

- **Status:** PASSED
- **File:** `assets/optimized/hero-portal/1.0.0/mobile.glb` (2.31 MB, 2,420,028 bytes)
- **SHA-256:** `12be987c561f90d2f141ef594e55835bf02d7d5cd984ccedd0ba713c7fe6a303`
- **Generated:** 2026-12-21T08:51:57.353Z by studio-automation asset:report
- **Complexity score:** 56.9 / 100 (heuristic)

> GPU texture memory and draw calls in this report are **estimates** derived from the file, not measurements.

## Budget (mobile)

| Metric | Value | Limit | Unit | Status |
| --- | --- | --- | --- | --- |
| fileBytes | 2,420,028 | 1,258,291.2 | bytes | FAIL |
| triangles | 49,130 | 80,000 | triangles | ok |
| drawCalls | 27 | 40 | draw calls (estimate) | ok |
| materials | 4 | 32 | materials | ok |
| maxTextureDimension | 1,024 | 1,024 | px | WARN |
| estimatedTextureBytes | 6,291,453 | 100,663,296 | bytes (estimate) | ok |

## Validation

Khronos glTF validator: 0 error(s), 44 warning(s), 42 info(s), 0 hint(s).

- **info** `KHRONOS_KNOWN`: VALUE_NOT_IN_LIST: Invalid value 'image/ktx2'. Valid values are ('image/jpeg', 'image/png'). (×9)
- **info** `KHRONOS_KNOWN`: MESH_PRIMITIVE_GENERATED_TANGENT_SPACE: Material requires a tangent space but the mesh primitive does not provide it. Runtime-generated tangent space may be non-portable across implementations. (×26)
- **info** `KHRONOS_KNOWN`: IMAGE_UNRECOGNIZED_FORMAT: Image format not recognized. (×9)
- **info** `BUDGET_EXCEEDED` (fileBytes): fileBytes: 2420028 bytes (target 1258291.2)

## Geometry

| Scenes | Nodes | Meshes | Primitives | Vertices | Triangles | Instanced nodes | Draw calls (est.) | Depth |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 40 | 24 | 27 | 100,207 | 49,130 | 1 | 27 | 2 |

Bounds (m): size 14.40 × 9.41 × 50.90; min -7.20 × -0.61 × -43.90; max 7.20 × 8.80 × 7.00

| Layer | Nodes | Triangles |
| --- | --- | --- |
| ceiling | 1 | 120 |
| decor | 9 | 16,842 |
| floor | 2 | 29,504 |
| structure | 18 | 2,640 |
| walls | 2 | 24 |

- Cameras: CAM_portal-end, CAM_portal-mid, CAM_portal-start
- Lights: LGT_uplight_portal-01-east, LGT_uplight_portal-01-west, LGT_uplight_portal-04-east, LGT_uplight_portal-04-west, LGT_uplight_portal-07-east, LGT_uplight_portal-07-west, LGT_uplight_portal-10-east, LGT_uplight_portal-10-west
- Hotspots: none
- Doors: none

## Materials (4)

| Name | Model | Slot | Variant | Textures | Missing | Primitives |
| --- | --- | --- | --- | --- | --- | --- |
| MAT_stone__travertine | metallic-roughness | stone | travertine | baseColor:baseColor, normal:normal, occlusion:orm, metallicRoughness:orm | — | 22 |
| MAT_bark__olive | metallic-roughness | bark | olive | baseColor:baseColor, normal:normal, occlusion:orm, metallicRoughness:orm | — | 2 |
| MAT_planting__foliage | metallic-roughness | planting | foliage | baseColor:baseColor, normal:normal, occlusion:orm, metallicRoughness:orm | — | 2 |
| MAT_water__still | metallic-roughness | water | still | — | — | 1 |

Unsupported extensions: none

## Textures (9)

| Name | Format | Size | Bytes | GPU (est.) | Power of two | Used by |
| --- | --- | --- | --- | --- | --- | --- |
| normal | ktx2-uastc | 512×512 | 53.3 KB | 341.3 KB | yes | MAT_stone__travertine.normal |
| orm | ktx2-etc1s | 512×512 | 20.7 KB | 341.3 KB | yes | MAT_stone__travertine.occlusion, MAT_stone__travertine.metallicRoughness |
| baseColor | ktx2-etc1s | 1024×1024 | 149.1 KB | 1.33 MB | yes | MAT_stone__travertine.baseColor |
| normal | ktx2-uastc | 512×512 | 293.4 KB | 341.3 KB | yes | MAT_bark__olive.normal |
| orm | ktx2-etc1s | 512×512 | 60.6 KB | 341.3 KB | yes | MAT_bark__olive.occlusion, MAT_bark__olive.metallicRoughness |
| baseColor | ktx2-etc1s | 1024×1024 | 191.2 KB | 1.33 MB | yes | MAT_bark__olive.baseColor |
| normal | ktx2-uastc | 512×512 | 149.1 KB | 341.3 KB | yes | MAT_planting__foliage.normal |
| orm | ktx2-etc1s | 512×512 | 33.7 KB | 341.3 KB | yes | MAT_planting__foliage.occlusion, MAT_planting__foliage.metallicRoughness |
| baseColor | ktx2-etc1s | 1024×1024 | 72.6 KB | 1.33 MB | yes | MAT_planting__foliage.baseColor |

Total: 1023.5 KB on disk, 6.00 MB estimated GPU memory.

## LOD

| Level | Nodes | Triangles |
| --- | --- | --- |
| LOD1 | 24 | 49,130 |

Missing levels: none

## Performance

- File: 2.31 MB; geometry data: 2.20 MB; texture data: 1023.5 KB; materials: 4
- Measured: not measured yet.

## Recommendations

- **error**: Over budget: fileBytes is 2,420,028 bytes (limit 1,258,291.2) — compress geometry (Draco/meshopt) and textures (KTX2), or drop unused data.
- **warning**: Near budget: maxTextureDimension is 1,024 px (limit 1,024) — downscale the largest textures for this tier.

## Screenshots

- `assets/renders/hero-portal/1.0.0/afternoon.jpg`
- `assets/renders/hero-portal/1.0.0/evening.jpg`
- `assets/renders/hero-portal/1.0.0/golden-hour.jpg`
- `assets/renders/hero-portal/1.0.0/morning.jpg`
- `assets/renders/hero-portal/1.0.0/night.jpg`

## Approval

- Technical: pending
- Visual: pending

Approval is recorded by a named human reviewer, never by automation.
