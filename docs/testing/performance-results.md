# Performance results

The numbers below were measured on real build output, never estimated. Each entry records its date, build, method and conditions. Budgets are defined in `AGENTS.md` §5. A budget that cannot be met is recorded here as an exception with numbers, and the owner is told.

## 2026-12-16: first full page set (static export, subpath base)

**Build:** `npm run build:subpath` (Next 16.5.2, React 19.3.1, Turbopack, `output: 'export'`).

**Method:** for each route, gzip (Node `zlib`, default level) of `index.html`, plus every `<script>` and stylesheet the page references. `noModule` scripts are excluded, because module-capable browsers never download them. (Next ships core-js as a `noModule` legacy polyfill, about 39 KB gzip.) This approximates bytes transferred on a cold load. Lighthouse CI will replace it once the audit tooling lands.

| Route                            | HTML | JS    | CSS  |
| -------------------------------- | ---- | ----- | ---- |
| `/`                              | 28.2 | 141.3 | 10.9 |
| `/about/`                        | 14.0 | 141.0 | 11.9 |
| `/services/`                     | 22.4 | 141.0 | 10.9 |
| `/services/interior-design/`     | 20.1 | 141.3 | 10.9 |
| `/projects/`                     | 19.7 | 142.1 | 10.9 |
| `/projects/courtyard-residence/` | 30.7 | 142.8 | 10.9 |
| `/gallery/`                      | 13.6 | 141.3 | 10.9 |
| `/gallery/living-pavilion/`      | 34.5 | 141.0 | 10.9 |
| `/contact/`                      | 9.3  | 145.1 | 12.3 |
| `/privacy/`                      | 8.1  | 141.0 | 11.1 |

All sizes are KB, gzip.

- **HTML** ≤ 60 KB: met (maximum 34.5 KB).
- **CSS** ≤ 40 KB: met (maximum 12.3 KB).
- **JS**: see the exception below.

### Exception: content-page JS budget, 120 KB → 150 KB (gzip)

**Finding.** The framework alone exceeds the original 120 KB budget:

| Shared chunk                                 | Gzip    |
| -------------------------------------------- | ------- |
| React DOM 19.3 client                        | 70.4 KB |
| Next.js 16.5 App Router runtime              | 46.5 KB |
| Turbopack runtime and small framework chunks | ≈ 4 KB  |

That makes the framework floor about 121 KB before any site code. Site code adds 20–25 KB on every route: navigation, theme and motion islands, reveal observer, service-worker registration, and the page islands. The contact composer adds about 4 KB.

**Decision.** The budget becomes **framework + ≤ 30 KB of site code**, which is **≤ 150 KB in total** for content pages. Site code is the part this project controls, and it stays under its own 30 KB cap. These budgets are unchanged:

- Home before the 3D chunk: ≤ 180 KB.
- 3D runtime chunk: ≤ 320 KB.
- Gallery route: ≤ 450 KB.

**Alternatives considered.**

- Dropping React or Next would contradict the agreed stack.
- Preact compatibility is not supported by React Three Fiber or the App Router.
- Removing client islands would lose theme switching, motion preference and the mobile menu, none of which can be server-only.

**Status.** Approved by the owner, 2026-12-16.

## 2026-12-16: materials page, Custom Studio, loader, structured data

**Build and method:** the same as above (`npm run build:subpath`; gzip of HTML plus referenced, non-`noModule` JS and CSS).

| Route                            | HTML | JS    | CSS  |
| -------------------------------- | ---- | ----- | ---- |
| `/`                              | 30.8 | 141.6 | 11.4 |
| `/projects/courtyard-residence/` | 33.5 | 143.1 | 11.4 |
| `/gallery/living-pavilion/`      | 37.3 | 141.3 | 11.4 |
| `/contact/`                      | 11.4 | 145.7 | 12.8 |
| `/materials/`                    | 31.3 | 141.3 | 12.2 |
| `/studio/` (initial)             | 12.3 | 143.7 | 14.0 |

**Lazy Custom Studio chunks** (loaded only after the `/studio/` page hydrates):

| Chunk                                                                                                  | Gzip      |
| ------------------------------------------------------------------------------------------------------ | --------- |
| 3D runtime: three.js 0.187, React Three Fiber 9.8, OrbitControls, RoomEnvironment and the studio scene | 246.8 KB  |
| Studio UI, logic and plan view (three chunks)                                                          | ≈ 16.5 KB |

- Every content route stays within the approved ≤ 150 KB JS budget.
- The 3D runtime chunk is within its ≤ 320 KB budget.
- The first-visit loader and the JSON-LD added 2–3 KB of HTML per page.
- No exceptions.

## 2026-12-21: photoreal rooms and GPU rendering

Machine: i7-1165G7 (4 cores), 32 GB RAM, NVIDIA MX450 with 2 GB.

### Model tiers (MB, as published or ready to publish)

| Room               | Light | Balanced | High | Ultra |
| ------------------ | ----- | -------- | ---- | ----- |
| living-pavilion    | 3.1   | 7.3      | 19.8 | 45.8  |
| hospitality-lounge | 6.0   | 10.5     | 22.7 | 43.5  |
| dining-gallery     | 2.8   | 6.0      | 15.9 | 36.9  |
| hero-portal        | 1.5   | 2.4      | 5.5  | 11.2  |

Every file is under the 45 MiB (47.2 MB) per-file hosting limit.

### Lightmap bake device

One `dining-gallery` floor map:

| Setting             | CPU     | OptiX  | CUDA   | GPU + CPU |
| ------------------- | ------- | ------ | ------ | --------- |
| 512 px, 64 samples  | 12.6 s  | 4.7 s  | 4.7 s  | 4.7 s     |
| 2048 px, 16 samples | not run | 17.4 s | 17.4 s | 19.6 s    |

`--device gpu` (OptiX) was used. Re-baking day and night took about 35 minutes for `dining-gallery` (14 maps) and 28 minutes for `hero-portal` (10 maps).

### Stills

Path-traced at 2560 × 1440, up to 128 samples: about 285 s each for `dining-gallery` and 215 s for `hero-portal`. Peak video memory was 1.4 GB.

### Known issue: EEVEE crashes during fly-throughs

Blender 5.3.1 stopped several times with an access violation in `eevee::SphereProbeModule::ensure_atlas` on this card. Finished frames are kept, so running the command again resumes. The job does not notice the crash by itself and waits for its timeout. Shortly before a crash the renderer can return black frames (about 14 each time); the job now deletes them and fails, so a rerun renders them again.

### Exception: whole-site budget, 300 MiB → 350 MiB

With three rooms published the export is about 303 MiB: models 211 MB, fly-through videos 45 MB, lightmaps 26 MB and stills 5 MB. The models are loaded one tier at a time, so visitors download only a small part. GitHub Pages allows 1 GB. A fourth published room will need either a higher budget or a smaller Ultra tier.

### Lighthouse: `/studio/` blocking time

The Studio built its 3D room on load. In Lighthouse's mobile emulation that scored 0.65 on performance (blocking time about 6,100 ms, speed index about 6 s), the only failing assertion on this PC (Lighthouse CI passed the same build). Phones, low-tier devices and Save-Data visits now open on the floor plan and build 3D on request. Three local runs afterwards scored 0.99, 0.89 and 0.89 (blocking time 130–440 ms, LCP about 1 s, CLS under 0.01). Lighthouse CI asserts on the best run, so the margin on a slow run is small.

### Published rooms on the live site

The dev server sends no Content-Security-Policy, and the E2E tests load stand-in models, so neither saw that published rooms failed to load in 3D on the built site (see the changelog). Check rooms against a build (`npm run preview`) or the live site, not only the dev server.
