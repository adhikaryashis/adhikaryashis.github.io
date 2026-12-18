# Validation and reports

## In Blender (`validate-scene` job)

`studio_bpy/validation.py` checks every scene snapshot for these issues:

- The scene name, and metric units at scale 1.
- Naming patterns and duplicate names.
- A `CAM_` camera for every viewpoint, `HOT_` for every hotspot, `DOOR_` for every connection, and an `LYR_` node for every layer.
- `MAT_<slot>__<variant>` material names with known slots.
- Textures that are external, present on disk and stored relative to the `.blend` (`//...`).
- Meshes that are empty or have no material, and unapplied object scale.
- Wall bounds against the declared `dimensions` (scale).

## In Node (`npm run asset:validate`)

Both optimised tiers (`high.glb`, `mobile.glb`) are checked:

| Source                                    | Checks                                                                                                                                                                                                                                                        |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Khronos glTF-Validator (`gltf-validator`) | Errors fail. Warnings are grouped by message. Three findings are expected for this pipeline and recorded as info: generated tangent space (three.js derives tangents per pixel), and the validator not recognising KTX2 images or the `image/ktx2` MIME type. |
| Naming                                    | Prefixed names must match their pattern, with no duplicates.                                                                                                                                                                                                  |
| Required nodes                            | `CAM_<viewpoint>`, `HOT_<hotspot>`, `DOOR_<target>`, `LYR_<layer>`, and conventional `LGT_` lights.                                                                                                                                                           |
| Scale                                     | Each scene bound must be between 0.5× and 3× the declared size. This catches centimetre or inch exports.                                                                                                                                                      |
| Budgets                                   | File size, triangles, estimated draw calls, materials, texture edge and estimated texture memory, from `budgets.ts`. Over the limit is an error. Over 90 % is a warning, except a texture edge exactly at its tier limit.                                     |
| Textures                                  | Missing images, non-power-of-two sizes, non-KTX2 textures (`KTX2_NOT_APPLIED`) and extensions that three.js cannot load.                                                                                                                                      |

The result goes to `assets/reports/<id>/<version>/validation.json`, and the lifecycle moves to `validated`, or `needs-changes` on failure. Any change to the optimised file resets validation and approvals.

## Quality reports (`npm run asset:report`)

`packages/asset-inspection` inspects each tier: geometry, materials, textures (including **estimated** GPU memory), LODs, budget checks, recommendations and a complexity score. The result is a `QualityReport` (`packages/asset-schema/src/report.ts`), written as:

- `assets/reports/<id>/<version>/high.report.json` and `high.report.md`
- `assets/reports/<id>/<version>/mobile.report.json` and `mobile.report.md`

Draw calls and GPU memory are labelled as estimates. Measured performance is filled in only from a real device measurement. Every path in a report is repo-relative.

## Fixtures and tests

`npm run fixtures` writes the test GLBs: valid room, missing texture, oversized texture, corrupt binary, LOD set, missing camera and bad scale. They go to `tests/support/fixtures/glb/`. The unit tests in `tests/unit/asset-inspection` and `tests/unit/automation` run with `npm run test:unit`.
