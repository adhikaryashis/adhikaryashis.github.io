# Quality report: dining-gallery 1.0.0 (high)

- **Status:** PASSED
- **File:** `assets/optimized/dining-gallery/1.0.0/high.glb` (15.16 MB, 15,898,524 bytes)
- **SHA-256:** `1b7d0c64f7b0f6bdd32ee71ad029728e337a4a4a85f9499daedf965dd3f02100`
- **Generated:** 2026-12-21T08:51:57.196Z by studio-automation asset:report
- **Complexity score:** 43.2 / 100 (heuristic)

> GPU texture memory and draw calls in this report are **estimates** derived from the file, not measurements.

## Budget (high)

| Metric | Value | Limit | Unit | Status |
| --- | --- | --- | --- | --- |
| fileBytes | 15,898,524 | 8,388,608 | bytes | FAIL |
| triangles | 152,370 | 500,000 | triangles | ok |
| drawCalls | 38 | 150 | draw calls (estimate) | ok |
| materials | 15 | 48 | materials | ok |
| maxTextureDimension | 2,048 | 2,048 | px | WARN |
| estimatedTextureBytes | 82,487,967 | 268,435,456 | bytes (estimate) | ok |

## Validation

Khronos glTF validator: 0 error(s), 103 warning(s), 84 info(s), 0 hint(s).

- **info** `KHRONOS_KNOWN`: VALUE_NOT_IN_LIST: Invalid value 'image/ktx2'. Valid values are ('image/jpeg', 'image/png'). (×35)
- **info** `KHRONOS_KNOWN`: MESH_PRIMITIVE_GENERATED_TANGENT_SPACE: Material requires a tangent space but the mesh primitive does not provide it. Runtime-generated tangent space may be non-portable across implementations. (×33)
- **info** `KHRONOS_KNOWN`: IMAGE_UNRECOGNIZED_FORMAT: Image format not recognized. (×35)
- **info** `BUDGET_EXCEEDED` (fileBytes): fileBytes: 15898524 bytes (target 8388608)

## Geometry

| Scenes | Nodes | Meshes | Primitives | Vertices | Triangles | Instanced nodes | Draw calls (est.) | Depth |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 49 | 30 | 38 | 235,722 | 152,370 | 0 | 38 | 2 |

Bounds (m): size 8.51 × 3.82 × 6.50; min -4.25 × -0.22 × -3.25; max 4.25 × 3.60 × 3.25

| Layer | Nodes | Triangles |
| --- | --- | --- |
| ceiling | 2 | 3,756 |
| decor | 5 | 51,102 |
| floor | 1 | 7,492 |
| furniture | 12 | 86,800 |
| lighting | 4 | 720 |
| structure | 2 | 748 |
| walls | 6 | 1,752 |

- Cameras: CAM_kitchen, CAM_overview, CAM_table
- Lights: LGT_pendant_pendant-1, LGT_pendant_pendant-2
- Hotspots: HOT_chairs, HOT_island, HOT_pendants, HOT_storage-wall, HOT_table, HOT_vault
- Doors: DOOR_living-pavilion

## Materials (15)

| Name | Model | Slot | Variant | Textures | Missing | Primitives |
| --- | --- | --- | --- | --- | --- | --- |
| MAT_walls__lime-plaster | metallic-roughness | walls | lime-plaster | baseColor:baseColor, normal:normal, occlusion:orm, metallicRoughness:orm | — | 6 |
| MAT_joinery__natural-oak | metallic-roughness | joinery | natural-oak | baseColor:baseColor, normal:normal, occlusion:orm, metallicRoughness:orm | — | 6 |
| MAT_light__warm | metallic-roughness | light | warm | — | — | 3 |
| MAT_art__canvas | metallic-roughness | art | canvas | — | — | 1 |
| MAT_model__bowl-1 | metallic-roughness | model | bowl-1 | baseColor:wooden_bowl_01_diff_1k, normal:wooden_bowl_01_nor_gl_1k, metallicRoughness:wooden_bowl_01_arm_1k | — | 1 |
| MAT_model__potted-plant-1 | metallic-roughness | model | potted-plant-1 | baseColor:potted_plant_01_pot_diff_2k, normal:potted_plant_01_pot_nor_gl_2k, metallicRoughness:potted_plant_01_pot_rough_2k | — | 1 |
| MAT_model__potted-plant-2 | metallic-roughness | model | potted-plant-2 | baseColor:potted_plant_01_leaves_diff_2k, normal:potted_plant_01_leaves_nor_gl_2k, metallicRoughness:potted_plant_01_leaves_rough_2k | — | 1 |
| MAT_upholstery__linen | metallic-roughness | upholstery | linen | baseColor:baseColor, normal:normal, occlusion:orm, metallicRoughness:orm | — | 1 |
| MAT_model__vase-1 | metallic-roughness | model | vase-1 | baseColor:ceramic_vase_01_diff_1k, normal:ceramic_vase_01_nor_gl_1k, metallicRoughness:ceramic_vase_01_arm_1k | — | 1 |
| MAT_model__dining-chair-1 | metallic-roughness | model | dining-chair-1 | baseColor:dining_chair_02_diff_2k, normal:dining_chair_02_nor_gl_2k, metallicRoughness:dining_chair_02_arm_2k | — | 8 |
| MAT_worktop__carrara-marble | metallic-roughness | worktop | carrara-marble | baseColor:baseColor, normal:normal, occlusion:orm, metallicRoughness:orm | — | 1 |
| MAT_model__bar-stool-1 | metallic-roughness | model | bar-stool-1 | baseColor:bar_chair_round_01_diff_1k, normal:bar_chair_round_01_nor_gl_1k, metallicRoughness:bar_chair_round_01_arm_1k | — | 2 |
| MAT_table__walnut | metallic-roughness | table | walnut | baseColor:baseColor, normal:normal, occlusion:orm, metallicRoughness:orm | — | 1 |
| MAT_metal__brushed-brass | metallic-roughness | metal | brushed-brass | normal:normal, occlusion:orm, metallicRoughness:orm | — | 4 |
| MAT_glass__clear | metallic-roughness | glass | clear | — | — | 1 |

Unsupported extensions: none

## Textures (35)

| Name | Format | Size | Bytes | GPU (est.) | Power of two | Used by |
| --- | --- | --- | --- | --- | --- | --- |
| normal | ktx2-uastc | 1024×1024 | 928.7 KB | 1.33 MB | yes | MAT_walls__lime-plaster.normal |
| orm | ktx2-etc1s | 1024×1024 | 187.7 KB | 1.33 MB | yes | MAT_walls__lime-plaster.occlusion, MAT_walls__lime-plaster.metallicRoughness |
| baseColor | ktx2-etc1s | 2048×2048 | 615.6 KB | 5.33 MB | yes | MAT_walls__lime-plaster.baseColor |
| normal | ktx2-uastc | 1024×1024 | 387.7 KB | 1.33 MB | yes | MAT_joinery__natural-oak.normal |
| orm | ktx2-etc1s | 1024×1024 | 188.8 KB | 1.33 MB | yes | MAT_joinery__natural-oak.occlusion, MAT_joinery__natural-oak.metallicRoughness |
| baseColor | ktx2-etc1s | 2048×2048 | 631.5 KB | 5.33 MB | yes | MAT_joinery__natural-oak.baseColor |
| wooden_bowl_01_nor_gl_1k | ktx2-uastc | 1024×1024 | 636.2 KB | 1.33 MB | yes | MAT_model__bowl-1.normal |
| wooden_bowl_01_diff_1k | ktx2-etc1s | 1024×1024 | 106.5 KB | 1.33 MB | yes | MAT_model__bowl-1.baseColor |
| wooden_bowl_01_arm_1k | ktx2-etc1s | 1024×1024 | 102.8 KB | 1.33 MB | yes | MAT_model__bowl-1.metallicRoughness |
| potted_plant_01_pot_nor_gl_2k | ktx2-uastc | 1024×1024 | 796.9 KB | 1.33 MB | yes | MAT_model__potted-plant-1.normal |
| potted_plant_01_pot_diff_2k | ktx2-etc1s | 2048×2048 | 632.0 KB | 5.33 MB | yes | MAT_model__potted-plant-1.baseColor |
| potted_plant_01_pot_rough_2k | ktx2-etc1s | 1024×1024 | 162.6 KB | 1.33 MB | yes | MAT_model__potted-plant-1.metallicRoughness |
| potted_plant_01_leaves_nor_gl_2k | ktx2-uastc | 1024×1024 | 750.4 KB | 1.33 MB | yes | MAT_model__potted-plant-2.normal |
| potted_plant_01_leaves_diff_2k | ktx2-etc1s | 2048×2048 | 392.6 KB | 5.33 MB | yes | MAT_model__potted-plant-2.baseColor |
| potted_plant_01_leaves_rough_2k | ktx2-etc1s | 1024×1024 | 107.3 KB | 1.33 MB | yes | MAT_model__potted-plant-2.metallicRoughness |
| normal | ktx2-uastc | 1024×1024 | 874.1 KB | 1.33 MB | yes | MAT_upholstery__linen.normal |
| orm | ktx2-etc1s | 1024×1024 | 187.1 KB | 1.33 MB | yes | MAT_upholstery__linen.occlusion, MAT_upholstery__linen.metallicRoughness |
| baseColor | ktx2-etc1s | 2048×2048 | 591.7 KB | 5.33 MB | yes | MAT_upholstery__linen.baseColor |
| ceramic_vase_01_nor_gl_1k | ktx2-uastc | 1024×1024 | 241.4 KB | 1.33 MB | yes | MAT_model__vase-1.normal |
| ceramic_vase_01_diff_1k | ktx2-etc1s | 1024×1024 | 34.9 KB | 1.33 MB | yes | MAT_model__vase-1.baseColor |
| ceramic_vase_01_arm_1k | ktx2-etc1s | 1024×1024 | 86.4 KB | 1.33 MB | yes | MAT_model__vase-1.metallicRoughness |
| dining_chair_02_nor_gl_2k | ktx2-uastc | 1024×1024 | 610.2 KB | 1.33 MB | yes | MAT_model__dining-chair-1.normal |
| dining_chair_02_diff_2k | ktx2-etc1s | 2048×2048 | 375.9 KB | 5.33 MB | yes | MAT_model__dining-chair-1.baseColor |
| dining_chair_02_arm_2k | ktx2-etc1s | 1024×1024 | 169.9 KB | 1.33 MB | yes | MAT_model__dining-chair-1.metallicRoughness |
| normal | ktx2-uastc | 1024×1024 | 306.6 KB | 1.33 MB | yes | MAT_worktop__carrara-marble.normal |
| orm | ktx2-etc1s | 1024×1024 | 85.0 KB | 1.33 MB | yes | MAT_worktop__carrara-marble.occlusion, MAT_worktop__carrara-marble.metallicRoughness |
| baseColor | ktx2-etc1s | 2048×2048 | 501.3 KB | 5.33 MB | yes | MAT_worktop__carrara-marble.baseColor |
| bar_chair_round_01_nor_gl_1k | ktx2-uastc | 1024×1024 | 500.4 KB | 1.33 MB | yes | MAT_model__bar-stool-1.normal |
| bar_chair_round_01_diff_1k | ktx2-etc1s | 1024×1024 | 153.5 KB | 1.33 MB | yes | MAT_model__bar-stool-1.baseColor |
| bar_chair_round_01_arm_1k | ktx2-etc1s | 1024×1024 | 187.8 KB | 1.33 MB | yes | MAT_model__bar-stool-1.metallicRoughness |
| normal | ktx2-uastc | 1024×1024 | 342.0 KB | 1.33 MB | yes | MAT_table__walnut.normal |
| orm | ktx2-etc1s | 1024×1024 | 154.9 KB | 1.33 MB | yes | MAT_table__walnut.occlusion, MAT_table__walnut.metallicRoughness |
| baseColor | ktx2-etc1s | 2048×2048 | 566.9 KB | 5.33 MB | yes | MAT_table__walnut.baseColor |
| normal | ktx2-uastc | 1024×1024 | 320.1 KB | 1.33 MB | yes | MAT_metal__brushed-brass.normal |
| orm | ktx2-etc1s | 1024×1024 | 144.3 KB | 1.33 MB | yes | MAT_metal__brushed-brass.occlusion, MAT_metal__brushed-brass.metallicRoughness |

Total: 12.76 MB on disk, 78.67 MB estimated GPU memory.

## LOD

| Level | Nodes | Triangles |
| --- | --- | --- |
| LOD0 | 30 | 152,370 |

Missing levels: none

## Performance

- File: 15.16 MB; geometry data: 3.40 MB; texture data: 12.76 MB; materials: 15
- Measured: not measured yet.

## Recommendations

- **error**: Over budget: fileBytes is 15,898,524 bytes (limit 8,388,608) — compress geometry (Draco/meshopt) and textures (KTX2), or drop unused data.
- **warning**: Near budget: maxTextureDimension is 2,048 px (limit 2,048) — downscale the largest textures for this tier.

## Screenshots

- `assets/renders/dining-gallery/1.0.0/afternoon.jpg`
- `assets/renders/dining-gallery/1.0.0/evening.jpg`
- `assets/renders/dining-gallery/1.0.0/golden-hour.jpg`
- `assets/renders/dining-gallery/1.0.0/morning.jpg`
- `assets/renders/dining-gallery/1.0.0/night.jpg`

## Approval

- Technical: pending
- Visual: pending

Approval is recorded by a named human reviewer, never by automation.
