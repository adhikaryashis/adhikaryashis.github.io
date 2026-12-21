# Quality report: hero-portal 1.0.0 (high)

- **Status:** PASSED
- **File:** `assets/optimized/hero-portal/1.0.0/high.glb` (5.25 MB, 5,510,200 bytes)
- **SHA-256:** `fe11ce2b14bf1bfbf5ba9159fea4ee500890c74ce18d700004527e5850323baf`
- **Generated:** 2026-12-21T08:51:57.353Z by studio-automation asset:report
- **Complexity score:** 36.9 / 100 (heuristic)

> GPU texture memory and draw calls in this report are **estimates** derived from the file, not measurements.

## Budget (high)

| Metric | Value | Limit | Unit | Status |
| --- | --- | --- | --- | --- |
| fileBytes | 5,510,200 | 2,621,440 | bytes | FAIL |
| triangles | 50,742 | 250,000 | triangles | ok |
| drawCalls | 27 | 80 | draw calls (estimate) | ok |
| materials | 4 | 48 | materials | ok |
| maxTextureDimension | 2,048 | 2,048 | px | WARN |
| estimatedTextureBytes | 25,165,821 | 268,435,456 | bytes (estimate) | ok |

## Validation

Khronos glTF validator: 0 error(s), 44 warning(s), 42 info(s), 0 hint(s).

- **info** `KHRONOS_KNOWN`: VALUE_NOT_IN_LIST: Invalid value 'image/ktx2'. Valid values are ('image/jpeg', 'image/png'). (×9)
- **info** `KHRONOS_KNOWN`: MESH_PRIMITIVE_GENERATED_TANGENT_SPACE: Material requires a tangent space but the mesh primitive does not provide it. Runtime-generated tangent space may be non-portable across implementations. (×26)
- **info** `KHRONOS_KNOWN`: IMAGE_UNRECOGNIZED_FORMAT: Image format not recognized. (×9)
- **info** `BUDGET_EXCEEDED` (fileBytes): fileBytes: 5510200 bytes (target 2621440)

## Geometry

| Scenes | Nodes | Meshes | Primitives | Vertices | Triangles | Instanced nodes | Draw calls (est.) | Depth |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 40 | 24 | 27 | 101,742 | 50,742 | 1 | 27 | 2 |

Bounds (m): size 14.40 × 9.41 × 50.90; min -7.20 × -0.61 × -43.90; max 7.20 × 8.80 × 7.00

| Layer | Nodes | Triangles |
| --- | --- | --- |
| ceiling | 1 | 120 |
| decor | 9 | 18,454 |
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
| normal | ktx2-uastc | 1024×1024 | 217.0 KB | 1.33 MB | yes | MAT_stone__travertine.normal |
| orm | ktx2-etc1s | 1024×1024 | 71.0 KB | 1.33 MB | yes | MAT_stone__travertine.occlusion, MAT_stone__travertine.metallicRoughness |
| baseColor | ktx2-etc1s | 2048×2048 | 578.1 KB | 5.33 MB | yes | MAT_stone__travertine.baseColor |
| normal | ktx2-uastc | 1024×1024 | 1.12 MB | 1.33 MB | yes | MAT_bark__olive.normal |
| orm | ktx2-etc1s | 1024×1024 | 211.7 KB | 1.33 MB | yes | MAT_bark__olive.occlusion, MAT_bark__olive.metallicRoughness |
| baseColor | ktx2-etc1s | 2048×2048 | 770.2 KB | 5.33 MB | yes | MAT_bark__olive.baseColor |
| normal | ktx2-uastc | 1024×1024 | 502.8 KB | 1.33 MB | yes | MAT_planting__foliage.normal |
| orm | ktx2-etc1s | 1024×1024 | 88.9 KB | 1.33 MB | yes | MAT_planting__foliage.occlusion, MAT_planting__foliage.metallicRoughness |
| baseColor | ktx2-etc1s | 2048×2048 | 438.1 KB | 5.33 MB | yes | MAT_planting__foliage.baseColor |

Total: 3.93 MB on disk, 24.00 MB estimated GPU memory.

## LOD

| Level | Nodes | Triangles |
| --- | --- | --- |
| LOD0 | 24 | 50,742 |

Missing levels: none

## Performance

- File: 5.25 MB; geometry data: 2.23 MB; texture data: 3.93 MB; materials: 4
- Measured: not measured yet.

## Recommendations

- **error**: Over budget: fileBytes is 5,510,200 bytes (limit 2,621,440) — compress geometry (Draco/meshopt) and textures (KTX2), or drop unused data.
- **warning**: Near budget: maxTextureDimension is 2,048 px (limit 2,048) — downscale the largest textures for this tier.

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
