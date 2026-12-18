# Quality report: hero-portal 1.0.0 (high)

- **Status:** PASSED
- **File:** `assets/optimized/hero-portal/1.0.0/high.glb` (985.6 KB, 1,009,216 bytes)
- **SHA-256:** `0593d3efe8699f5f8b7e3d93e3742bf6236330a5738ea6122b96d90033214626`
- **Generated:** 2026-12-16T11:18:41.380Z by studio-automation asset:report
- **Complexity score:** 16.3 / 100 (heuristic)

> GPU texture memory and draw calls in this report are **estimates** derived from the file, not measurements.

## Budget (high)

| Metric | Value | Limit | Unit | Status |
| --- | --- | --- | --- | --- |
| fileBytes | 1,009,216 | 2,621,440 | bytes | ok |
| triangles | 5,020 | 250,000 | triangles | ok |
| drawCalls | 23 | 80 | draw calls (estimate) | ok |
| materials | 4 | 48 | materials | ok |
| maxTextureDimension | 2,048 | 2,048 | px | WARN |
| estimatedTextureBytes | 8,388,607 | 268,435,456 | bytes (estimate) | ok |

## Validation

Khronos glTF validator: 0 error(s), 25 warning(s), 30 info(s), 0 hint(s).

- **info** `KHRONOS_KNOWN`: VALUE_NOT_IN_LIST: Invalid value 'image/ktx2'. Valid values are ('image/jpeg', 'image/png'). (×3)
- **info** `KHRONOS_KNOWN`: MESH_PRIMITIVE_GENERATED_TANGENT_SPACE: Material requires a tangent space but the mesh primitive does not provide it. Runtime-generated tangent space may be non-portable across implementations. (×19)
- **info** `KHRONOS_KNOWN`: IMAGE_UNRECOGNIZED_FORMAT: Image format not recognized. (×3)

## Geometry

| Scenes | Nodes | Meshes | Primitives | Vertices | Triangles | Instanced nodes | Draw calls (est.) | Depth |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 37 | 21 | 23 | 8,029 | 5,020 | 4 | 23 | 2 |

Bounds (m): size 14.40 × 9.52 × 50.90; min -7.20 × -0.72 × -43.90; max 7.20 × 8.80 × 7.00

| Layer | Nodes | Triangles |
| --- | --- | --- |
| ceiling | 1 | 120 |
| decor | 7 | 2,212 |
| floor | 2 | 24 |
| structure | 18 | 2,640 |
| walls | 1 | 24 |

- Cameras: CAM_portal-end, CAM_portal-mid, CAM_portal-start
- Lights: LGT_uplight_portal-01-east, LGT_uplight_portal-01-west, LGT_uplight_portal-04-east, LGT_uplight_portal-04-west, LGT_uplight_portal-07-east, LGT_uplight_portal-07-west, LGT_uplight_portal-10-east, LGT_uplight_portal-10-west
- Hotspots: none
- Doors: none

## Materials (4)

| Name | Model | Slot | Variant | Textures | Missing | Primitives |
| --- | --- | --- | --- | --- | --- | --- |
| MAT_stone__travertine | metallic-roughness | stone | travertine | baseColor:baseColor, normal:normal, occlusion:orm, metallicRoughness:orm | — | 19 |
| MAT_bark__olive | metallic-roughness | bark | olive | — | — | 1 |
| MAT_planting__foliage | metallic-roughness | planting | foliage | — | — | 2 |
| MAT_water__still | metallic-roughness | water | still | — | — | 1 |

Unsupported extensions: none

## Textures (3)

| Name | Format | Size | Bytes | GPU (est.) | Power of two | Used by |
| --- | --- | --- | --- | --- | --- | --- |
| normal | ktx2-uastc | 1024×1024 | 217.0 KB | 1.33 MB | yes | MAT_stone__travertine.normal |
| orm | ktx2-etc1s | 1024×1024 | 71.0 KB | 1.33 MB | yes | MAT_stone__travertine.occlusion, MAT_stone__travertine.metallicRoughness |
| baseColor | ktx2-etc1s | 2048×2048 | 578.1 KB | 5.33 MB | yes | MAT_stone__travertine.baseColor |

Total: 866.1 KB on disk, 8.00 MB estimated GPU memory.

## LOD

| Level | Nodes | Triangles |
| --- | --- | --- |
| LOD0 | 21 | 5,020 |

Missing levels: none

## Performance

- File: 985.6 KB; geometry data: 121.6 KB; texture data: 866.1 KB; materials: 4
- Measured: not measured yet.

## Recommendations

- **warning**: Near budget: maxTextureDimension is 2,048 px (limit 2,048) — downscale the largest textures for this tier.

## Approval

- Technical: pending
- Visual: pending

Approval is recorded by a named human reviewer, never by automation.
