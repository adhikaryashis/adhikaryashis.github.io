# Quality report: hero-portal 1.0.0 (mobile)

- **Status:** PASSED
- **File:** `assets/optimized/hero-portal/1.0.0/mobile.glb` (340.1 KB, 348,244 bytes)
- **SHA-256:** `7e087cb7ce9031cf5a3d5ae1e01d59b19e608dcb2e5920be9cc751eb2b8f1385`
- **Generated:** 2026-12-16T11:18:41.380Z by studio-automation asset:report
- **Complexity score:** 22.2 / 100 (heuristic)

> GPU texture memory and draw calls in this report are **estimates** derived from the file, not measurements.

## Budget (mobile)

| Metric | Value | Limit | Unit | Status |
| --- | --- | --- | --- | --- |
| fileBytes | 348,244 | 1,258,291.2 | bytes | ok |
| triangles | 4,650 | 80,000 | triangles | ok |
| drawCalls | 23 | 40 | draw calls (estimate) | ok |
| materials | 4 | 32 | materials | ok |
| maxTextureDimension | 1,024 | 1,024 | px | WARN |
| estimatedTextureBytes | 2,097,151 | 100,663,296 | bytes (estimate) | ok |

## Validation

Khronos glTF validator: 0 error(s), 25 warning(s), 30 info(s), 0 hint(s).

- **info** `KHRONOS_KNOWN`: VALUE_NOT_IN_LIST: Invalid value 'image/ktx2'. Valid values are ('image/jpeg', 'image/png'). (×3)
- **info** `KHRONOS_KNOWN`: MESH_PRIMITIVE_GENERATED_TANGENT_SPACE: Material requires a tangent space but the mesh primitive does not provide it. Runtime-generated tangent space may be non-portable across implementations. (×19)
- **info** `KHRONOS_KNOWN`: IMAGE_UNRECOGNIZED_FORMAT: Image format not recognized. (×3)

## Geometry

| Scenes | Nodes | Meshes | Primitives | Vertices | Triangles | Instanced nodes | Draw calls (est.) | Depth |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 37 | 21 | 23 | 7,738 | 4,650 | 4 | 23 | 2 |

Bounds (m): size 14.40 × 9.52 × 50.90; min -7.20 × -0.72 × -43.90; max 7.20 × 8.80 × 7.00

| Layer | Nodes | Triangles |
| --- | --- | --- |
| ceiling | 1 | 120 |
| decor | 7 | 1,842 |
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
| normal | ktx2-uastc | 512×512 | 53.3 KB | 341.3 KB | yes | MAT_stone__travertine.normal |
| orm | ktx2-etc1s | 512×512 | 20.7 KB | 341.3 KB | yes | MAT_stone__travertine.occlusion, MAT_stone__travertine.metallicRoughness |
| baseColor | ktx2-etc1s | 1024×1024 | 149.1 KB | 1.33 MB | yes | MAT_stone__travertine.baseColor |

Total: 223.0 KB on disk, 2.00 MB estimated GPU memory.

## LOD

| Level | Nodes | Triangles |
| --- | --- | --- |
| LOD1 | 21 | 4,650 |

Missing levels: none

## Performance

- File: 340.1 KB; geometry data: 116.1 KB; texture data: 223.0 KB; materials: 4
- Measured: not measured yet.

## Recommendations

- **warning**: Near budget: maxTextureDimension is 1,024 px (limit 1,024) — downscale the largest textures for this tier.

## Approval

- Technical: pending
- Visual: pending

Approval is recorded by a named human reviewer, never by automation.
