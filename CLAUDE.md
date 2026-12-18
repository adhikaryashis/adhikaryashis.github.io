@AGENTS.md

# CLAUDE.md: orientation

The rules are in `AGENTS.md`, imported above. This file adds orientation only: what lives where, the commands, and the quality gates. Rules are not repeated here.

## Status

The project is **under active construction**. Some npm scripts below point at modules that are still being built. A script whose module doesn't exist yet fails loudly instead of pretending to succeed. The implementation plan and task list (T01–T23, owner checkpoint CP) are in `docs/architecture/overview.md` once written; until then they are in the session plan.

## Architecture map

```mermaid
flowchart LR
  subgraph Public["Public · GitHub Pages"]
    WEB[apps/web<br/>Next.js static export]
  end
  subgraph Local["Local only"]
    LAB[apps/asset-lab<br/>Vite SPA + dev FS bridge]
    AUTO[automation<br/>Node CLIs]
    BPY[automation/blender<br/>bpy · uv]
    MCP[(Blender MCP<br/>interactive GUI)]
  end
  ENG[packages/three-engine] --> WEB & LAB
  SCHEMA[packages/asset-schema] --> WEB & LAB & AUTO & ENG
  INSP[packages/asset-inspection] --> LAB & AUTO
  AUTO -- file job protocol --> BPY
  MCP -. agent authoring .- BPY
  AUTO -- publish approved only --> WEB
```

| Path                         | What's there                                                                                                                                                                                                                                                                                                           |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/app`           | Routes (App Router). `layout.tsx` holds the shell, bootstrap script, header and footer.                                                                                                                                                                                                                                |
| `apps/web/src/brand`         | Brand config (placeholders), theme colours and fonts. Import only via `@/brand`.                                                                                                                                                                                                                                       |
| `apps/web/src/content`       | Typed content: services, process, projects, materials, navigation. Zod schemas are in `schema.ts`.                                                                                                                                                                                                                     |
| `apps/web/src/design-system` | Tokens (`light-dark()`), global CSS layers, primitives (Layout, Typography, Button) and icons.                                                                                                                                                                                                                         |
| `apps/web/src/features`      | Feature islands: layout (header, nav, footer), preferences (theme, motion), pwa (service worker), loader (first-visit overlay), materials, enquiry, gallery (the "Load 3D" environment viewer, see `docs/features/gallery-viewer.md`) and studio (the Custom Studio 3D planner, see `docs/features/custom-studio.md`). |
| `apps/web/src/motion`        | `MotionProvider` and, later, the GSAP/Lenis/SVG motion system.                                                                                                                                                                                                                                                         |
| `apps/web/src/lib`           | `base-path.ts` (`withBasePath`), `site.ts` (site URL, routes) and `seo.ts`.                                                                                                                                                                                                                                            |
| `apps/web/src/sw`            | Service worker template, rendered at build into `out/sw.js`.                                                                                                                                                                                                                                                           |
| `apps/web/scripts/build.ts`  | Build orchestration: decoders → SW → `next build` → flatten segments → CSP → `.nojekyll`.                                                                                                                                                                                                                              |
| `packages/asset-schema`      | Environment definitions, asset records, lifecycle FSM, published manifest, budgets, report schema.                                                                                                                                                                                                                     |
| `packages/three-engine`      | Capabilities and tiers, loaders, materials, lighting, camera, hotspots, explode, transitions, viewer, disposal.                                                                                                                                                                                                        |
| `automation/src`             | CSP, segment flattening, SW, decoders. Also image, OG, asset CLIs, audits and the Blender adapter.                                                                                                                                                                                                                     |
| `automation/blender`         | `run.py` with the `studio_bpy` commands (job protocol), and pytest/ruff via uv.                                                                                                                                                                                                                                        |
| `assets/environments/<id>`   | `environment.json`, the single source of truth for each 3D environment.                                                                                                                                                                                                                                                |
| `tests/`                     | `unit/`, `integration/`, `system/`, `e2e/`, `visual/`, `accessibility/`, `performance/` and `support/` (including `gh-pages-server.ts` and fixtures).                                                                                                                                                                  |

Environments: `hero-portal`, `living-pavilion` ↔ `dining-gallery` (connected) and `hospitality-lounge`.

Two 3D experiences: the **3D Gallery** (`/gallery/`) shows approved, published Blender environments, with a real-time preview built from the same `layout.json` until then; the **Custom Studio** (`/studio/`) is procedural three.js only and never uses pipeline assets.

## Commands

| Task                                                                                        | Command                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Dev server, hot reload, http://localhost:3000 (**keep it running**)                         | `npm run dev`                                                                                                                                                                        |
| Asset Lab (local)                                                                           | `npm run dev:lab`                                                                                                                                                                    |
| Static build (root base path / `/interior-design-website` subpath)                          | `npm run build` / `npm run build:subpath`                                                                                                                                            |
| Serve the build like GitHub Pages                                                           | `npm run preview` / `npm run preview:subpath`                                                                                                                                        |
| Lint, format, types                                                                         | `npm run lint`, `npm run format:check`, `npm run typecheck`                                                                                                                          |
| Unit and integration tests (with coverage)                                                  | `npm run test:unit`, `npm run test:integration`, `npm run test:coverage`                                                                                                             |
| Output and system tests                                                                     | `npm run test:output`, `npm run test:system`                                                                                                                                         |
| End-to-end, accessibility, visual                                                           | `npm run test:e2e`, `npm run test:a11y`, `npm run test:visual:docker`                                                                                                                |
| Performance (Lighthouse CI)                                                                 | `npm run test:perf`                                                                                                                                                                  |
| Asset Lab tests                                                                             | `npm run test:lab`                                                                                                                                                                   |
| Python helpers: tests, lint                                                                 | `npm run test:py`, `npm run lint:py`                                                                                                                                                 |
| Full local gate                                                                             | `npm run verify`                                                                                                                                                                     |
| Images, OG images, decoders                                                                 | `npm run images`, `npm run og`, `npm run decoders`                                                                                                                                   |
| Audits                                                                                      | `npm run audit:web`, `npm run brand:check`, `npm run lfs:budget`, `npm run docs:check`, `npm run knip`                                                                               |
| Blender health check                                                                        | `npm run blender:doctor`                                                                                                                                                             |
| Asset pipeline                                                                              | `npm run asset:pipeline`, or the steps one by one: `asset:source`, `asset:build`, `asset:render`, `asset:export`, `asset:optimize`, `asset:validate`, `asset:report`, `asset:status` |
| Approval and publishing (owner TTY, or the agent with `--delegated-agent` per AGENTS.md §3) | `npm run asset:approve`, `npm run asset:publish`                                                                                                                                     |

## Conventions at a glance

- **Imports:** `@/…` resolves to `apps/web/src`, and `@brand-config` resolves to the brand config (the E2E build swaps in a fixture). Node scripts use relative `.ts` imports.
- **New page:** a Server Component in `app/<route>/page.tsx`, using `pageMetadata()` from `@/lib/seo` and the primitives from `@/design-system/primitives`. Add any interactive part as a small `'use client'` island under `features/<feature>/`.
- **New project or service:** add the typed content in `apps/web/src/content/`. The listings, filters, sitemap and related links update from the data.
- **Public files:** always use `withBasePath('/media/…')`.
- **Theme:** use the semantic tokens (`--color-surface`, `--color-ink`, `--color-line`, `--color-accent`…), never raw colours in components.

## Quality gates (summary)

A change is done only when all of these hold:

1. `npm run verify` passes, and you report what actually ran.
2. Output-affecting changes pass a build plus `npm run test:output` and `npm run test:system`.
3. Route budgets and LHCI thresholds hold (`AGENTS.md` §5).
4. Docs and `CHANGELOG.md` are updated.
5. The dev server still renders the change without console errors.
