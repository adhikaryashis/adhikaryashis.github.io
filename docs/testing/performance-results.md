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
