# Custom Studio (`/studio/`)

The Custom Studio is a browser-only 3D room planner. Visitors set a room size, place procedural furniture, choose finishes and light, then send the design with a project enquiry. It is separate from the **3D Gallery** (`/gallery/`), which shows the Blender-authored environments the studio designed. The Custom Studio never loads Blender assets. Everything in it is generated in the browser with three.js.

## What visitors can do

- Start from a template (living room, bedroom, dining room, workspace or an empty room), or build from scratch.
- Set the width (2.5–12 m), the depth (2.5–12 m) and the ceiling height (2.4–4 m). Width and depth make the room a rectangle again.
- **Shape the room** (Walls tab, plan view): start from a preset (rectangle, L-shape, curved bay, pentagon, hexagon), drag corners, insert a corner at a wall's midpoint (double-click or `Enter` on the ◆ handle), delete corners (minimum 3), and curve any wall into a circular arc (drag the ◆ handle, or the wall's Curve slider). Limits: 3–20 corners, walls 0.5–16 m, floor 4–150 m², no crossing walls.
- **Windows and doors:** add any number per wall (curved walls too), then move, resize, switch kind or remove them. They stay on their wall, never overlap, and are real holes with frames and glass that let the sun in. The old fixed window is migrated into this model.
- **Own textures:** add an image (downscaled to 1024 px, stored as WebP/JPEG), name it, set its tile size and roughness, and use it on the floor, walls or any furniture slot.
- **Own 3D models:** import GLB, GLTF (embedded only), OBJ, FBX, STL or PLY (Draco, Meshopt and KTX2 through the self-hosted decoders). Units (m, cm, mm, in) are detected and can be changed; the footprint comes from the bounding box, and the model moves, rotates and collides like a catalogue piece. Limits: 20 MB per file, 300 000 triangles, 50 MB in total.
- Choose floor and wall finishes from the material library.
- Choose one of five lighting presets, from morning to night. Lamps light up in the evening and at night.
- Add 14 kinds of piece: seating, tables, storage, beds, lighting, rugs and plants.
- Edit pieces in either view:
  - **3D:** drag a piece on the floor to move it; drag empty space to orbit the camera.
  - **Plan:** drag a piece, or Tab to it and use the keyboard.
- Change the finish of every material slot on a piece. Each slot allows only suitable families (for example, textiles for upholstery).
- Rotate, duplicate and remove pieces, and undo or redo any change.
- Keep the design:
  - it autosaves in the browser;
  - **Copy share link** puts the whole design in the URL hash;
  - the current view downloads as a PNG (3D) or an SVG (plan).
- **Send this design with an enquiry**: opens `/contact/?from=studio` with a text summary of the room and its pieces in the description, plus a link that reopens the design.

### Keyboard (piece selected)

| Key                                          | Action                         |
| -------------------------------------------- | ------------------------------ |
| Arrow keys                                   | Move 10 cm (with Shift: 50 cm) |
| `R` / `Shift+R`                              | Rotate +15° / −15°             |
| `D`                                          | Duplicate                      |
| `Delete` / `Backspace`                       | Remove                         |
| `Esc`                                        | Deselect                       |
| `Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z` or `Ctrl+Y` | Undo, redo                     |

### Keyboard (plan handles, Walls tab)

| Handle          | Keys                                                                            |
| --------------- | ------------------------------------------------------------------------------- |
| Corner ●        | Arrows move 5 cm (Shift: 1 cm); `Delete` removes the corner                     |
| Wall midpoint ◆ | Arrows curve the wall; `Enter` inserts a corner; `Delete` or `0` straightens it |
| Window or door  | Arrows slide it along its wall                                                  |

The readout under the plan gives the coordinates and the adjacent wall lengths.

Changes are announced in an `aria-live` region. The plan view is the accessible editing surface: every piece is a focusable control with its position as its label. Without WebGL2, the Studio opens in plan view and says why. On phones, low-tier devices and Save-Data visits it also opens on the plan, with a **View in 3D** button: building the 3D room blocks the main thread on such devices, so it waits until the visitor asks.

## Architecture

| Path                                          | Role                                                                                                                                          |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/app/studio/page.tsx`            | Server page: copy, SEO, and the minimal material props (catalogue swatch plus library PBR values)                                             |
| `features/studio/StudioIsland.tsx`            | Client wrapper. Loads `StudioApp` after hydration (`ssr: false`) with a placeholder of the same size.                                         |
| `features/studio/StudioApp.tsx`               | State (`useReducer`), capability probe, autosave, keyboard handling, toolbar, panels                                                          |
| `features/studio/PlanView.tsx`                | SVG plan, in metres                                                                                                                           |
| `features/studio/three/StudioScene.tsx`       | R3F scene, lazily loaded: dollhouse room, furniture, lighting, drag, OrbitControls, PNG capture                                               |
| `features/studio/three/parts.ts`              | Parametric furniture as primitive parts (pure, tested)                                                                                        |
| `features/studio/three/materials.ts`          | Canvas textures drawn from the same seeded swatch artwork as the site's SVG swatches, plus PBR from `assets/materials/library.json`           |
| `features/studio/logic/polygon.ts`, `room.ts` | Polygon and arc maths, wall panels, room validation and edits (pure, tested)                                                                  |
| `features/studio/three/roomGeometry.ts`       | Wall slabs with real openings, frames, glass and corner posts, built from the room (pure mesh data)                                           |
| `features/studio/custom/*`                    | IndexedDB store, texture downscaling, the lazily imported model importers (`importers.ts`) and the template cache                             |
| `features/studio/logic/*`                     | Catalogue, geometry (clamping and free placement), reducer with history, serialisation, templates, enquiry summary. All pure and unit-tested. |
| `packages/three-engine`                       | Shared math (Kelvin→RGB, sun direction, damping, framing), quality tiers, lighting presets, PBR mapping, disposal                             |

How the runtime behaves:

- **Frame loop:** `frameloop="demand"`, so the GPU idles when nothing changes.
- **Quality tiers:** `getInitialQualityTier` reads device signals (with no network call) and sets the DPR cap, shadows and texture size.
- **Walls:** a wall between the camera and the room is hidden every frame, which gives the dollhouse cut-away.
- **Disposal:** textures and materials are disposed on unmount.

## Honesty and privacy

- Pieces and finishes are illustrative types, not products. The page, the Share panel and the materials page all say that availability is confirmed when the studio replies.
- Nothing is uploaded:
  - designs live in `localStorage` (`studio-design-v1`);
  - share links use the URL hash;
  - the enquiry hand-off uses `sessionStorage` (`studio-enquiry`);
  - own images and models live only in IndexedDB (`studio-custom-files`). Designs refer to them by id; share links and enquiries never carry the files, and a design that refers to a file this browser doesn't have shows a placeholder and a note. The model loaders refuse any URL that isn't `data:` or `blob:`.

  The privacy page lists all of these.

## Tests

- `tests/unit/web/studio.test.ts`: catalogue integrity, geometry, the reducer (including undo, redo and drag history), share-link round-trips and hostile input, the summary, and parts staying within each piece's footprint.
- `tests/unit/web/studio-geometry.test.ts`: polygons and arcs, wall panels, room validation and edits, clamping and placement in polygon rooms, room actions in the reducer, own files, the v2 format and the v1 migration.
- `tests/unit/three-engine/*`: math, tiers, lighting presets, and the PBR mapping against the material library.
