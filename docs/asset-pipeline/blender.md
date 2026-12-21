# Blender pipeline

All 3D environments are built procedurally into **one** Blender project, `assets/blender/studio.blend`, from two inputs per environment:

- `assets/environments/<id>/environment.json`: the zod-validated definition (viewpoints, hotspots, layers, material slots, lighting presets, connections, budgets).
- `assets/environments/<id>/layout.json`: the scene template input (room shell and openings, the hero colonnade, furniture and fixtures). It uses glTF axes: metres, Y up, -Z north. Items are placed by their base centre, with a rotation in degrees about +Y (0 means the front faces +Z).

The `.blend` file is a build artefact you can open and inspect. Put changes in `automation/blender/studio_bpy` or in the JSON inputs, never only in the file.

## What the builder produces

| Element              | How it is built                                                                                                                                                                                                                                                                                                                                                      |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scenes               | One per environment, `SCN_<id>`, with metric units at scale 1, Cycles and AgX.                                                                                                                                                                                                                                                                                       |
| Room shell           | The floor and ceiling slabs, plus walls split into solid panels around each opening (`geometry.wall_panels`). There are **no boolean cuts**. Windows get metal frames, mullions and a glass pane. Doors get a lined reveal and a `DOOR_<target>` empty.                                                                                                              |
| Hero colonnade       | `layout.portals` generates nested travertine apertures: an outer ring, an inner reveal ring and a slight taper. Roof slabs leave skylight slots behind each frame, and uplights sit at every third frame.                                                                                                                                                            |
| Furniture            | `studio_bpy/furniture.py` holds parametric templates (sofa, chairs, tables, island, fluted bar, back bar, storage wall, lamps, decor and more). Identical items share one mesh datablock (`LIB_<kind>-<hash>`, with prototypes in the fake-user collection `LIB_furniture`). They export as glTF mesh instances.                                                     |
| Materials            | `MAT_<slot>__<variant>` are Principled BSDF materials restricted to glTF-exportable node setups: UV Map → Mapping (exported as `KHR_texture_transform`) → Image Texture, ORM through Separate Color, and the `glTF Material Output` group for occlusion. They are shared fake-user datablocks with **external** textures (`//../source/textures/...`), never packed. |
| Lights               | Practical fixtures are `LGT_<group>_<name>` point or spot lights, exported as `KHR_lights_punctual`.                                                                                                                                                                                                                                                                 |
| Layers               | Each declared layer gets an `LYR_<layer>` empty that parents its objects (for exploded views) and a matching collection.                                                                                                                                                                                                                                             |
| Cameras and hotspots | `CAM_<viewpoint>` cameras use a full-frame equivalent focal length with a vertical 24 mm sensor fit. `HOT_<id>` empties mark the hotspots.                                                                                                                                                                                                                           |
| Render rig           | The sun lamp and the window light portals live in `RIG_render~<id>` and are tagged `studio_render_only`. The export removes them.                                                                                                                                                                                                                                    |

Blender names are unique per file, so object names inside `studio.blend` carry a `~<env-id>` scope suffix (for example `CAM_overview~living-pavilion`). The export job strips the suffix in a throwaway session, so glTF node names follow the conventions exactly.

## Running it

| Step                       | Command                                                                                             | Blender job                                                      |
| -------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Health check               | `npm run blender:doctor`                                                                            | `probe`                                                          |
| Build or rebuild scenes    | `npm run asset:build -- --env <id>\|all`                                                            | `build-scene` (takes the write lock, backs up, saves compressed) |
| Posters and thumbnails     | `npm run asset:render -- --env <id> [--preset golden-hour] [--device gpu] [--resolution 1920x1080]` | `render`                                                         |
| Lightmap bake (day, night) | `node automation/src/cli/asset.ts bake --env <id> [--samples 256] [--device cpu\|gpu\|both]`        | `bake` (takes the write lock, resumable per layer, saves)        |
| Fly-through loop (EEVEE)   | `node automation/src/cli/asset.ts flythrough --env <id>`                                            | `flythrough` (needs the bake; never saves)                       |
| Raw GLB export             | `npm run asset:export -- --env <id>`                                                                | `export-glb` (active scene only)                                 |
| Everything after the build | `npm run asset:pipeline -- --skip-build [--render]`                                                 |                                                                  |

The headless CLI adapter (`automation/src/blender`) runs `blender -b --factory-startup --python automation/blender/run.py -- --job <job.json>`, passing the arguments as an array. Each job writes `result.json`, `log.txt` and finally a `done` sentinel into `assets/.work/jobs/<job-id>/`. The adapter polls for the sentinel because the Microsoft Store launcher forwards no stdout. The timeout comes from `BLENDER_JOB_TIMEOUT_MINUTES`, and `BLENDER_EXECUTABLE` is read from `.env.local` or auto-detected.

`--factory-startup` lists only EEVEE, so every job enables Cycles explicitly (`studio_bpy.project.enable_cycles`) and sets the device to CPU by default. The bake takes `--device cpu|gpu|both`; `gpu` picks OptiX, then CUDA, then HIP, and fails with a clear error if Cycles finds none.

## Safety: one writer at a time

- Write jobs acquire `assets/.work/studio.blend.lock` atomically and refuse to run while another owner (the GUI or another job) holds it. A lock older than 6 hours is treated as abandoned.
- Before each write, a timestamped copy goes to `assets/.work/backups/studio-<UTC>.blend`, and the newest 5 are kept. Blender's own `.blend1` files are switched off.
- Render, export, inspect and validate jobs only read the saved file and never save it.
- When the interactive GUI builds scenes (see [blender-mcp-integration.md](blender-mcp-integration.md)), it holds the lock with owner `gui`. Headless build jobs then refuse to run until it is released.

## Renders

Posters are path-traced with Cycles at 2560×1440 by default, with a 480×270 thumbnail (`<preset>-thumb.jpg`), one per lighting preset (`assets/renders/<id>/<version>/<preset>.jpg`). Path tracing needs no bake: adaptive sampling at up to 128 samples, OpenImageDenoise, and capped bounces with caustics off. `--device cpu|gpu|both` picks the hardware (CPU by default) and `--resolution WxH` the size. `--engine eevee` renders faster on the GPU with the baked lightmaps (see Lightmaps), 96 TAA samples and screen-space ray-traced reflections. On that path each preset uses its own map and strength: morning uses day at 0.9, afternoon day at 1.0, golden-hour day at 0.82, evening night at 0.8 and night night at 1.0. The job stops if EEVEE falls back to software rendering. Self-lit stone (the backlit onyx) keeps its own glow on top of the baked light. Glazing gets a dithered, mostly transparent reflective variant, because EEVEE does not see through thin transmissive panes. The view white point comes from the baked illuminant of the room's main surfaces. It removes 80% of the cast by day and 55% at night, then applies a camera-style grey-world correction to the preview's mid-tones. Surfaces get 5% of the world light (camera rays still see the full sky), because EEVEE has no probes indoors and would otherwise reflect the open sky off every surface. Auto exposure may range ±6 stops on this path.

Each preset (`studio_bpy/presets.py`) pairs a CC0 HDRI with a sun bearing relative to the environment's main glazing (`layout.glazingBearingDeg`). The HDRI is rotated so its own sun lines up with the sun lamp. Practical lights and emissive levels are scaled per preset, and a low-resolution preview pass sets the exposure automatically. The exposure moves the median towards the preset's target, then pulls back (by at most 1 stop) when the 95th percentile would wash out, for example a sunlit courtyard seen through glazing.

In path-traced night stills the sky seen through glazing is shown at 5% of its brightness, so it reads as night; the light it casts into the room is unchanged. Window glass is hidden from shadow and diffuse rays, so daylight is not blocked and no caustics are needed.

## Sourced models, trees and lamps

- **CC0 models.** `npm run asset:source` also downloads the Poly Haven glTF models listed under `models` in `assets/materials/sources.json` into `assets/source/models/<key>/` and records them in `assets/source/LICENSES.json`. `studio_bpy/layout.py` (`MODEL_FOR_KIND`) maps layout kinds to models: armchairs and lounge chairs, dining chairs, stools, pedestal tables, vases, bowls, books and potted plants. `studio_bpy/sourced.py` imports each model once per build, joins and decimates it, and scales it uniformly to the item (by footprint or by height). `params.model: false` keeps the procedural template, which is also the fallback when a model is missing. Model materials are named `MAT_model__<key>-<n>`.
- **Procedural detail.** Upholstery uses piped cushions with a seated sag. Floors are laid as jointed tiles or planks (`shell.floorPattern`). Walls get profiled skirting and a ceiling cove (`shell.skirting`, `shell.cove`), and frames are bevelled. Every mesh gets face-area weighted normals.
- **Trees and plants.** `studio_bpy/branching.py` grows a recursive, tapered skeleton (trunk, leaders, branches, twigs). Each child starts on its parent's axis, and every leaf card (CC0 LeafSet022, alpha MASK, double-sided) sits on a twig, so nothing floats.
- **Lamps.** Each fitting has an emissive bulb (`MAT_bulb__warm`), a transmissive opal diffuser (`MAT_diffuser__opal`) and an `LGT_<group>_<name>` light exported through KHR_lights_punctual. Fittings cast no shadows, so the light leaves the shade. Practical lights switch on in the evening and night presets.
- **Signature elements** are described in each `environment.json` `designBrief`: a travertine light-well (`shell.skylights`) with a cantilevered stone bench, a ribbed timber vault with a hidden light line, a sunken backlit onyx pit (`shell.pits`), and the travertine colonnade.

## Lightmaps

Device benchmark (2026-12-21, `dining-gallery` floor, i7-1165G7 and MX450 2 GB): at 512 px and 64 samples the CPU took 12.6 s and OptiX, CUDA and GPU+CPU 4.7 s each; at 2048 px and 16 samples OptiX and CUDA took 17.4 s and GPU+CPU 19.6 s. Video memory peaked at about 1.5 GB. Use `--device gpu` on this PC.

The `bake` job gives every bakeable mesh (opaque, not alpha foliage, not a pure emitter) its own mesh and a second UV map, `lightmap`. The charts of every mesh in one `LYR_` layer are packed into one atlas. Cycles then path-traces the diffuse direct and indirect light per layer, for `day` (the afternoon lighting) and `night` (the night lighting with the practical lights on).

The settings are kept light for a CPU and 8 GB of RAM:

- adaptive sampling from 128 to 256 samples, with the light tree on;
- 4 bounces (2 glossy), caustics off and indirect light clamped;
- a Simplify texture limit of 2K and persistent data off;
- one layer at a time, at 1024 px (2048 px for floor, walls, structure and ceiling).

While baking, window glass is hidden from every ray type, so sun and sky light reach the room; with refractive caustics off, Cycles would otherwise drop light refracted by glass. `force` (a list of presets, layers or `<layer>-<preset>` keys) re-bakes those maps if they were baked before the open-glazing fix, so an interrupted forced bake still resumes. Each map is denoised with OIDN through the compositor. The raw and denoised maps are kept in `assets/.work/bake/<id>/` with a `state.json`, so an interrupted bake resumes at the next layer.

Contract with the web viewer:

- Each map is written as a 16-bit linear PNG, `assets/exports/<id>/<version>/lightmaps/<layer>-<preset>.png`, divided by one intensity per environment. The intensity is the highest 99.5th percentile among the maps. The `lighting` layer is left out, because lamp housings next to bulbs would otherwise set it, and those texels clip at 1.0. Daylit interiors sit about 30× below the sunlit exterior, so an 8-bit encoding needs care.
- Baked meshes export the lightmap UVs as `TEXCOORD_1` and carry the node extra `lightmap: "<layer>"`.
- The scene extra `lightmaps` is `{"presets":["day","night"],"layers":[…],"intensity":<scale>}`.
- The export strips every other custom property, so the extras hold only this contract.

The `flythrough` job uses the same baked shading (`studio_bpy/baked_shading.py`, afternoon, so the day map at 1.0). It renders a seamless 9 s loop on the GPU with EEVEE at 60 fps (540 frames, 16 TAA samples). If frame 0 at 8 samples is indistinguishable, the job uses 8. The camera follows `lightmap.camera_loop`, a closed spline through the viewpoints, smoothed so acceleration has no jumps. The heading is eased separately, and speed is constant, counting metres plus 0.5 m per radian turned. Frame 540 would equal frame 0 and is not rendered. Frames in `assets/.work/flythrough/<id>/` are reused only when the fps, size, samples, exposure and path match; otherwise they are discarded. Blender's built-in FFmpeg encodes `assets/renders/<id>/<version>/flythrough-{720,480}.{webm,mp4}` (VP9 and H.264, 60 fps, GOP 120). The bitrates are about 4.4 and 5 Mbit/s at 720p and 2 and 2.3 Mbit/s at 480p.

## Tests

`npm run test:py` runs pytest over the pure helpers: naming, the job schema, layout math, the lock and backups, validation rules, presets and colour, and the spec checks. The bpy-dependent tests are reported as **skipped** outside Blender. `npm run lint:py` runs ruff (lint and format check).
