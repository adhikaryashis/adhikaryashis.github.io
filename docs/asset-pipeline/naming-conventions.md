# Naming conventions

The bpy validator (`studio_bpy/validation.py`), the Node validator (`automation/src/validate/rules.ts`) and the three.js runtime all rely on these names. The single source is `packages/asset-schema/src/naming.ts`, mirrored in `automation/blender/studio_bpy/naming.py`.

| Element             | Pattern                                                                                           | Example                     |
| ------------------- | ------------------------------------------------------------------------------------------------- | --------------------------- |
| Scene               | `SCN_<env>`                                                                                       | `SCN_living-pavilion`       |
| Layer (parent node) | `LYR_<layer>`, where layer is one of structure, walls, floor, ceiling, lighting, furniture, decor | `LYR_furniture`             |
| Material            | `MAT_<slot>__<variant>`                                                                           | `MAT_floor__travertine`     |
| Camera              | `CAM_<viewpoint-id>`                                                                              | `CAM_overview`              |
| Light               | `LGT_<group>_<name>`                                                                              | `LGT_pendant_pendant-bar-1` |
| Hotspot anchor      | `HOT_<hotspot-id>`                                                                                | `HOT_sofa`                  |
| Doorway             | `DOOR_<target-environment>`                                                                       | `DOOR_dining-gallery`       |
| LOD suffix          | `_LOD0` to `_LOD2`                                                                                | `LIB_chair-1a2b3c4d_LOD1`   |

All `<...>` parts are kebab-case. Unprefixed names (for example `sofa`, `wall-north`) are allowed. A prefixed name that breaks its pattern is an error.

## Rules worth knowing

- **Scope suffix inside `studio.blend`.** Objects are named `<name>~<env-id>` because Blender names are file-global. The export strips the suffix and fails on any collision.
- **Material slots.** `<slot>` must be one of the environment's `materialSlots` ids, or a fixed slot: `glass`, `light`, `planting`, `bark`, `ceramic`, `art`, `paving`, `soil`, `water`. The runtime swaps materials by slot.
- **Layers.** The objects of a layer are children of the `LYR_<layer>` node. GPU instancing batches stay inside their layer, and batch nodes are named `<mesh>_instances`.
- **LOD.** `high.glb` meshes end in `_LOD0`, `mobile.glb` meshes in `_LOD1`, and the reference `lod2.glb` in `_LOD2`. Node names are never suffixed, so hotspots, cameras and doors keep identical names in every tier.
- **Units.** Metres at scale 1. The validator compares the scene bounds with `environment.json` `dimensions` and flags centimetre or inch exports.
