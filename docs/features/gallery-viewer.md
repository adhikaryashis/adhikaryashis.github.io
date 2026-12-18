# 3D Gallery viewer

Each environment page (`/gallery/<id>/`) opens on its existing poster image, which is the page's LCP element. A **Load 3D** button sits on top of the poster. Nothing 3D is downloaded until the visitor presses it.

```mermaid
flowchart LR
  P[Poster + "Load 3D"] -->|click| C{WebGL 2?}
  C -- no --> F[Message; the lighting studies, finishes and notes stay below]
  C -- yes --> J[Fetch the 3D chunk]
  J --> S{Published GLB?}
  S -- yes --> G[GLB for this device's tier<br/>KTX2 + Meshopt, self-hosted decoders]
  S -- no --> R[Real-time preview built from layout.json]
  G & R --> W[Compile shaders] --> V[3D view + controls]
```

## Two sources, one viewer

| Source                | When                                                                                                                                                         | What it is                                                                                                                                                                                                                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Published model**   | The environment is in `apps/web/src/content/environments.published.json`. Only `npm run asset:publish` writes that file, after the owner approves the asset. | The optimised Blender export: `high.glb` on the high tier, `mobile.glb` otherwise. Its materials, layers (`LYR_*`) and practical lights come from the GLB.                                                                                                                               |
| **Real-time preview** | Every environment that is not yet published.                                                                                                                 | Generated in the browser from `assets/environments/<id>/layout.json`, the same template the Blender scene is built from. `features/gallery/viewer/procedural.ts` is a TypeScript port of `automation/blender/studio_bpy/{furniture,shell}.py`. It downloads nothing beyond the JS chunk. |

The panel says which source is showing. Unapproved assets never reach `public/`, and the viewer only ever references URLs from the published manifest (see AGENTS.md §3).

## Controls

- **Views:** the environment's `viewpoints` (focal length → FOV). The camera flies between them, or cuts under reduced motion.
- **Light:** the five runtime presets from `@studio/three-engine/lighting`: sun direction and colour temperature, sky, exposure, and practical fixtures that switch on in the evening.
- **Schemes:** the environment's `alternatives`. **Finishes:** one select per material slot. Library finishes use the same procedural swatch textures as the Custom Studio.
- **Anatomy:** a slider separates the `LYR_*` layers by their `explodeOffset`. The camera steps outside to an elevated view while the layers are apart.
- **Points of interest:** hotspots appear as real `<button>`s projected over the canvas and are mirrored in a list. Activating one announces its description in an `aria-live` region and flies to its viewpoint.
- **Reset view**, **Full screen** (with a fixed-overlay fallback where the Fullscreen API is missing) and **Close 3D**, which frees the GPU and returns to the poster.

## Performance

- The poster stays the LCP element, and the viewer island is small. The 3D chunk (`GalleryScene`, R3F v10 legacy runtime) is imported on click.
- `frameloop="demand"`: the GPU is idle unless something changes. Hotspot positions are written straight to the DOM during frames, with no React renders.
- Preview geometry is merged per material per item, and UVs are box-projected in metres, so texture scale is consistent.
- Practical lights are capped at 8. Shadows and texture size follow the quality tier.
- Everything is disposed on close or unmount: geometries, materials, textures and the PMREM environment.

## Tests

`tests/unit/web/gallery-viewer.test.ts` covers:

- Every Blender furniture template has a TypeScript counterpart.
- Every environment builds every layout item with box-projected UVs, practical lights and all layers.
- Material options are complete.
- Unpublished environments never reference a GLB.
- Wall panels leave exact openings.

## Photoreal pipeline

- **Adaptive tiers, not fixed caps.** `npm run asset:optimize` writes `light` (LOD2, 1K), `mobile` (shown as Balanced, LOD1), `high` (LOD0, 2K) and `ultra` (LOD0, 4K hero textures). `pickModelTier` (`@studio/three-engine/capabilities`) chooses one from cores, memory, GPU texture limit, network and Save-Data.
  - The viewer shows the light tier first, then streams the chosen tier and swaps it in once compiled.
  - Visitors can override the choice with the **Quality** picker.
  - Tier sizes are reported targets. The only hard limit is 45 MB per file, because of GitHub hosting.
- **Ray-traced baked lighting.** Cycles bakes `day` and `night` lightmaps per `LYR_` layer, stored on uv1 (`TEXCOORD_1`). The optimizer resizes them in 16-bit linear, encodes them with the sRGB curve to 8-bit (so dark interiors keep precision) and compresses them to UASTC KTX2 (WebP fallback); the viewer samples them as sRGB, so the GPU decodes them for free. Publishing lists them in the manifest, and the viewer applies them by preset with no real-time shadows or practical lights.
- **Fly-through loops.** EEVEE renders (`flythrough-<height>.webm|mp4`) play over the still poster on gallery cards and stages. They start only after the page has loaded and while on screen, and never with reduced motion or Save-Data.
- **Posters.** `npm run images` turns `apps/web/content-media/**` into AVIF/WebP variants. The Cycles stills go in `content-media/environments/<id>/poster.jpg`.
- **Approval.** By owner delegation (2026-12-17), the agent may run `npm run asset:approve -- --env <id> --delegated-agent` and `npm run asset:publish -- --env <id> --delegated-agent`. Both are recorded as "Claude (agent), approval delegated by the owner on 2026-12-17" (see AGENTS.md §3).
