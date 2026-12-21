# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- **GPU rendering:** `--device cpu|gpu|both` for the lightmap bake and for stills (`gpu` picks OptiX, CUDA or HIP), and `--resolution WxH` for stills.
- `npm run tools:ktx` installs a checksum-verified KTX-Software inside the project (`.tools/`, Windows x64).
- Studio contact details: email, phone and Kolkata, West Bengal, India.
- Custom Studio: phones, low-tier devices and Save-Data visits open on the floor plan, and the 3D room is built when **View in 3D** (or **3D**) is pressed. Lighthouse blocking time on `/studio/` fell from about 6 s to under 0.5 s.
- Photoreal gallery pipeline: four adaptive model tiers (light, balanced, high, ultra) picked by device and network detection, with a Quality picker and a light-first progressive load; Cycles ray-traced lightmaps baked per layer and applied at runtime; rendered fly-through video loops on gallery cards and stages; a real `npm run images` pipeline (AVIF/WebP, LQIP). Fixed per-file size caps are replaced by reported targets and the 45 MB hosting limit.
- Owner-delegated agent approval and publishing (`--delegated-agent`), always recorded as the agent, never under a human name.

- **Custom Studio rooms and own files**: room shapes (presets or any polygon with draggable, keyboard-accessible corners), curved walls, any number of windows and doors cut into the walls, and your own image textures and GLB/GLTF/OBJ/FBX/STL/PLY models, kept only in this browser (IndexedDB). Designs use format v2; v1 links still open.
- **3D Gallery viewer** (`/gallery/<id>/`): each environment opens on its poster with a **Load 3D** button.
  - The 3D chunk loads only on demand, with a staged progress bar.
  - It shows the owner-published Blender GLB (KTX2 + Meshopt, tiered) once the environment is approved and published. Until then it shows a real-time preview generated from the same `layout.json` as the Blender scene.
  - Views, five lighting presets, schemes, per-slot finishes, layer explode with an anatomy camera, accessible hotspots, full screen and close.
  - See `docs/features/gallery-viewer.md`.
- **Open Graph share cards**: a 1200 × 630 JPEG for every page, rendered after the export (`npm run og`, also part of the build) from the page's own title and description.
  - Text is converted to vector paths from the site's OFL fonts, so output is identical on every machine.
  - Sample work is badged "Sample concept".
  - The placeholder brand name is no longer sent as `og:site_name`.
- **`/llms.txt`**: a markdown map of the site for language models, generated from the typed content.

- **Browser test suites** (see `docs/testing/browser-suites.md`):
  - `playwright.config.ts` with the system, E2E (five browser projects), accessibility and visual projects, served from static builds by the GitHub Pages-like server.
  - `lighthouserc.cjs` (mobile, plus `npm run test:perf:desktop`) with filesystem-only reports.
  - Output tests over the static exports.
  - The E2E brand fixture (`tests/support/brand.e2e.ts`).
  - A Docker runner for visual baselines.
- **Custom Studio** (`/studio/`): a free, browser-only 3D room planner built with three.js and React Three Fiber.
  - Room size, floor and wall finishes, and five lighting presets.
  - 14 procedural furniture types with per-slot finishes.
  - Drag in 3D or in an accessible SVG plan; keyboard shortcuts and undo/redo.
  - Templates, autosave and share links.
  - PNG or SVG export.
  - "Send this design with an enquiry" hand-off to the contact composer.
  - See `docs/features/custom-studio.md`.
- **Materials page** (`/materials/`): texture swatches by family, with a clear note that the full library is far larger and that availability is confirmed on enquiry.
- **First-visit loader**: a branded overlay that waits for fonts, eager images and window load, shown once per session.
  - Runs from a static inline script with no hydration dependency, so it is CSP-hashed.
  - Lasts at least 650 ms and at most 3.2 s, and has a CSS failsafe.
  - Reveal animations wait for it.
- **Structured data**:
  - `WebSite` JSON-LD with the site creator.
  - `ProfessionalService` once the brand name is configured.
  - `BreadcrumbList` on every page with breadcrumbs.
- **Author metadata**: author, creator, keywords and robots.
- **Site credit**: "Designed & engineered by Avishake Adhikary", linking to avishakeadhikary.github.io, in the footer (`brand.credit`).
- **`@studio/three-engine` core**: math, capabilities and quality tiers, runtime lighting presets, PBR → physical material mapping, and GPU disposal, all with unit tests.
- **`@studio/asset-schema/lighting-ids`**: lighting preset ids without zod, so they are safe to use in client bundles.
- **Blender asset pipeline** (local only, see `docs/asset-pipeline/`):
  - `studio_bpy` scene builders for all four environments in one `assets/blender/studio.blend` (room shells without booleans, the hero travertine colonnade, furniture from `layout.json`, glTF-safe Principled materials, per-preset lighting rigs), with a lock file and timestamped backups.
  - Headless job commands: build, inspect, validate, GLB export and Cycles posters per lighting preset (OIDN, thumbnails). The same builders run in the Blender GUI through the MCP.
  - `npm run asset:*` CLI: optimisation into high, mobile and LOD2 tiers (meshopt, quantisation, layer-preserving GPU instancing, KTX2 via the `ktx` CLI with a flagged WebP fallback), Khronos plus pipeline validation, and JSON/Markdown quality reports. `approve` and `publish` are owner-only and need an interactive terminal.
  - `npm run blender:doctor` checks Blender, Cycles, KTX-Software and the lock.
  - `@studio/asset-inspection`: GLB inspection, budget checks and report rendering.
  - Source textures are calibrated to the material library values; each change is recorded in `assets/source/LICENSES.json` as `derivation`.
- **MIT License** (`LICENSE`, Copyright (c) 2026 Avishake Adhikary), with `"license": "MIT"` in every `package.json`, and a root `README.md`. Brand content stays the studio's own; CC0 asset sources are listed in `assets/source/LICENSES.json`.
- **GitHub Actions CI/CD** (see `docs/deployment/github-pages.md`):
  - `ci-web.yml` runs format, lint, types, docs, unit and integration tests, Python, both static builds with output, audit and system tests, and E2E, accessibility and visual tests.
  - `deploy-pages.yml` runs the CI gate, a build with the Pages base path and URL, Lighthouse CI against the deployed artifact, then `deploy-pages`.
  - `security.yml` runs npm audit, dependency review and the LFS budget.
  - `dependabot.yml` sends weekly grouped updates.
  - Actions are pinned to commit SHAs, permissions are least-privilege, there are no secrets, and LFS is never pulled.
- **Lint configuration**: ESLint 9 flat config (`eslint.config.mjs`) with Next core-web-vitals, typescript-eslint and react-hooks, plus the public-site import boundary. Stylelint now ignores build output and accepts lowercase keywords and global `is-*` state classes.
- **Audit scripts**:
  - `npm run docs:check` fails on Markdown that names a missing `npm run` script.
  - `npm run brand:check` lists the remaining brand placeholders, also in the job summary.
  - `npm run lfs:budget` reads LFS storage from pointer metadata only; it warns at 6 GiB and fails at 8 GiB.
  - `npm run audit:web` checks per-route gzip budgets, three.js chunk size, export size, and third-party requests.
  - `knip.json` configures `npm run knip`.
- **Hero 3D "Architectural Portal"** (home): a procedural React Three Fiber colonnade of travertine arches that matches the SVG poster's proportions and vanishing point at every viewport size.
  - Loads after window load and idle, and only on WebGL2 devices at medium tier or above, without reduced motion or Save-Data. It cross-fades over the poster after its first frame, so the poster stays the first paint.
  - The camera dollies through the arches as the hero scrolls (ScrollTrigger → store → `useFrame`, no React re-renders). Renders on demand, pauses off screen and in background tabs, and disposes all GPU resources on unmount.
  - Low on-axis kelvin sun with soft PCF shadows on capable tiers, and procedural travertine and floor-tile textures generated on the CPU (no image downloads).
  - Pure geometry, framing, dolly and texture code in `@studio/three-engine/portal`.
- **Motion system** (`apps/web/src/motion`, see `docs/motion-system/README.md`):
  - `gsap.ts` is the single place GSAP and its plugins (ScrollTrigger, SplitText, DrawSVG, MorphSVG) are loaded and registered. Every plugin is a lazy chunk.
  - Lenis smooth scrolling on the home page only, with a fine pointer only, driven by `gsap.ticker` and destroyed on route change.
  - `DepthStage` / `DepthLayer` DOM parallax (transform only, scrubbed), plus `DrawPath` and `MorphShape` SVG primitives.
  - SplitText entrance for the home headline, played as the first-visit loader lifts. The accessible name is kept and the split is reverted afterwards.
  - Reduced motion, from the OS or the site toggle, switches all of it off live.
- **Blueprint to Reality** (home): a floor plan that draws itself in, cross-fades to an extruded 3D volume whose walls rise with the scroll, then to the finished render.
  - Without WebGL the plan cross-fades straight to the render. With reduced motion or without JavaScript, the plan and render sit side by side.
  - The sequence is pinned on wide screens and scrubbed in place on phones.
  - The SVG plan and the 3D volume come from one room model (`features/home/logic/blueprint.ts`).

### Changed

- The whole-site budget is 350 MiB (was 300) now that three rooms are published.
- The stills of the published `living-pavilion` and `hospitality-lounge` 1.0.0 were replaced in place with the new renders (owner-approved, before launch); models, lightmaps and videos are unchanged.
- Stills are now path-traced (Cycles) at 2560 × 1440 by default, in place of 1600 × 900 EEVEE renders. `--engine eevee` keeps the fast path.
- `dining-gallery@1.0.0` is published. `hero-portal@1.0.0` is approved but not published.
- Node 26, Next.js 16.5.3, Lenis 1.3.32 and Knip 6.57.0.
- **First published photoreal room** (`living-pavilion@1.0.0`): baked lightmaps with window daylight, EEVEE stills, a 60 fps fly-through and four tiers. New `asset:bake` (with `--force day|night`) and `asset:flythrough` scripts. The web preview gains the cantilever-bench and ribbed-vault pieces, layout params accept any JSON, and model and lightmaps share one KTX2 loader. Baked lightmap PNGs are tracked in Git LFS. Handoff notes are in `docs/handoff/`.
- Asset pipeline: tier budgets are now reported targets (info), and the only hard validation error is the 45 MiB per-file hosting limit (`FILE_TOO_LARGE`). The light tier drops normal maps, uses 512 px colour textures and simplifies harder, so the first 3D view is about half the size. Baked lightmaps are sRGB-encoded UASTC KTX2, so dark interiors keep their precision. Texture and lightmap encodes run three at a time. Environments stay at 1.0.0 until launch.
- **Theme and motion controls** read `<html data-theme / data-motion>` through `useSyncExternalStore` instead of copying localStorage into state in an effect. The enquiry form attaches the Custom Studio summary during render, after hydration, instead of in an effect.
- **Navigation**: Approach · Services · Projects · Materials · 3D Gallery · Custom Studio. "Virtual Gallery" is renamed "3D Gallery".
- **Breakpoints**:
  - The desktop header navigation now appears from 80rem (1280 px); the menu is used below that.
  - The Studio uses three columns from 80rem, two from 56rem, and stacks below that.
- **Privacy notice**: now covers the Studio's local storage, share links, the enquiry hand-off and the loader flag.

### Fixed

- The gallery listing's largest paint could be the fly-through video instead of its poster (13 s on a slow connection in CI). The first poster now loads eagerly. Local Lighthouse also measures `/gallery/`, `/about/` and `/services/`, as CI does.
- **Machine paths inside published media.** Blender wrote the `.blend` file's full path into every still and fly-through. The tags were removed losslessly from all tracked stills and videos (the published 1.0.0 files were replaced in place; pixels and frames are unchanged), renders now write no metadata, and an output test rejects it.
- **Published rooms did not load in 3D on the built site.** The KTX2 texture decoder ran in a `blob:` worker, which inherits the page's Content-Security-Policy and needs `eval`, so **Load 3D** stopped at 85%. The worker is now a file on the site's own origin (`ktx2_worker.js`, written by `npm run decoders`) and the policy is unchanged. A system test loads a published room on both base paths.
- The floor plan's side measurements were clipped on narrow screens; they now read along their walls.
- Night stills: the view through the windows now looks like night instead of a pale blur.
- Fly-through videos: black frames from a failing GPU are discarded and rendered again, never encoded.
- The mobile menu no longer preloads unused CSS.
- Building the subpath or E2E export no longer removes the root export, and folder renames retry on Windows.
- Day lightmaps of `dining-gallery` and `hero-portal`: window glass no longer blocks daylight.
- Studio: buttons no longer take the browser's grey face in the dark theme, the end-to-end specs match the current plan labels, and breadcrumb and button links no longer preload unused CSS.
- Header and footer links prefetch on intent only, removing Chrome's "preloaded but not used" CSS warning; gallery viewer accent buttons now meet 4.5:1 contrast (new `--color-on-accent` token); the viewer no longer logs the three.js `KHR_parallel_shader_compile` warning where that extension is missing.
- The browser no longer warns "CSS preloaded but not used" on every page: the root not-found boundary's styles are bundled with the layout.
- **Accessibility**: decorative architectural plates (`alt=""`) are now `aria-hidden` instead of an unnamed `role="img"` (axe `svg-img-alt` on the home gallery teaser). Project filter counts meet 4.5:1 contrast in both themes and on the active chip.
