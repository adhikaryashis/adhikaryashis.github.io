# AGENTS.md — rules for every agent working in this repository

This file holds the **canonical rules** for AI agents and automation working in this repository: Claude Code, sub-agents, Codex-style tools and scripted helpers.
`CLAUDE.md` imports this file and adds orientation only. If the two ever seem to disagree, this file wins.
The Next.js-specific notes in `apps/web/AGENTS.md` are written by `next dev` and also apply inside `apps/web`.

---

## 1. What this project is

The repository holds a static website, a 3D runtime and a local asset toolchain for an interior architecture, interior design and turnkey-execution studio. The brand is still a placeholder.

- **`apps/web`**: the public site. It is a Next.js static export, deployed **only** to GitHub Pages.
- **`apps/asset-lab`**: a **local-only** 3D Asset Laboratory, used to inspect, validate and approve assets. It is never deployed.
- **`packages/*`**: shared code. `three-engine` is the R3F runtime, `asset-schema` holds the zod contracts and lifecycle, and `asset-inspection` holds the inspection logic.
- **`automation/`**: Node CLIs for the image, asset, CSP and audit work. `automation/blender` is the Python (bpy) side of the Blender pipeline.
- **`assets/`**: the Blender-first asset pipeline: environment definitions, sources, exports, optimized output, reports and manifests.

## 2. Non-negotiable constraints

1. **Zero cost and static only.** Everything runs on GitHub Pages (free). There are no servers, serverless functions, form services, analytics, CDNs or paid tiers. Git LFS and Actions must stay inside the free quotas with no possibility of a charge. If a feature seems to need a service, stop and ask the owner.
2. **No secrets anywhere.** Never put API keys, tokens or credentials in client code, in `NEXT_PUBLIC_*` variables, in committed files or in generated output. `.env.local` and `.env.agent` are gitignored and must never be printed into logs or docs.
3. **No third-party requests from the public site.** That covers fonts, decoders, scripts, images and 3D files. Fonts are self-hosted at build time, and decoders are copied into `public/vendor/`.
4. **Brand content is a placeholder until the owner supplies it.** Never invent a company name, logo, tagline, mission, values, contact details, testimonials, awards, client counts or years in business. Use `[PLACEHOLDER]` values from `apps/web/src/brand/brand.config.ts`, and import brand data only through `@/brand`. The contact email, phone and location were supplied by the owner on 2026-12-21.
5. **Sample work is labelled as sample work.** Every sample project has `status: 'sample-concept'`, a visible "Sample concept" badge, and the location "Illustrative — not a real site". Never present a sample as real client work. `completed` requires a recorded client consent reference, and the schema enforces this.
6. **Honest reporting.** Never claim that tests, builds or audits passed unless you ran them in this session and saw the result. Report failures with their output and skips as skips. If you can't verify something, say so.
7. **Ask before irreversible or outward-facing actions.** That includes deleting or overwriting existing work, replacing approved brand assets or published environments, force-pushing, rewriting history, creating remote resources, and adding any recurring paid infrastructure.
8. **The privacy of the people involved.** Never send the owner's personal details (name, email, machine paths) to external services, and never commit them. The one owner-approved exception is the public site credit (`brand.credit` in `apps/web/src/brand/brand.config.ts`), shown in the footer and in author/creator metadata. Don't add personal details anywhere else.

## 3. Asset pipeline rules

- **Approval is a human decision, with one recorded delegation.** Approvals are recorded by a named human reviewer in the Lab or through the interactive `npm run asset:approve` TTY flow. **Owner delegation (2026-12-17):** the owner delegated approval and publishing of the gallery and hero environments to the agent. The agent uses only `npm run asset:approve -- --env <id> --delegated-agent` and `npm run asset:publish -- --env <id> --delegated-agent`, which record the actor as "Claude (agent), approval delegated by the owner on 2026-12-17" and attach the rendered posters as evidence. Never record an agent approval under a human name, and never hand-write approval records.
- **Published versions are immutable.** `npm run asset:publish` refuses unapproved assets or a checksum mismatch, and never overwrites a version. Do not work around either refusal; ship changes as a new version.
- **An unapproved asset never reaches `apps/web/public/`.** Until the owner approves an environment, the site shows posters and the non-WebGL experience, and tests use the fixture GLBs.
- **Paths are repo-relative only** in every manifest, report, record and doc. Absolute or machine-specific paths are a defect, and `isMachineSpecificPath` / `repoPathSchema` reject them.
- **One Blender project.** All environments live in `assets/blender/studio.blend`, one Blender Scene per environment (`SCN_<id>`), with shared `LIB_materials` and `LIB_furniture`. The file must stay reproducible from `automation/blender/studio_bpy` and `assets/environments/<id>/environment.json`, so put changes in the scripts rather than only in the file.
- **Naming conventions** are enforced by the validators:

  | Element     | Pattern                 |
  | ----------- | ----------------------- |
  | Scenes      | `SCN_<env>`             |
  | Collections | `LYR_<layer>`           |
  | Materials   | `MAT_<slot>__<variant>` |
  | Cameras     | `CAM_<id>`              |
  | Lights      | `LGT_<group>_<name>`    |
  | Hotspots    | `HOT_<id>`              |
  | Doorways    | `DOOR_<env>`            |
  | LOD suffix  | `_LOD0`–`_LOD2`         |

  Units are metric metres at scale 1.

- **Licensing.** Use only CC0 or owner-supplied sources. Record every source in `assets/source/LICENSES.json` at download time.
- **Git LFS budget.** `*.blend`, `*.exr`, `*.hdr`, `assets/source/**`, `assets/renders/**` and `apps/web/content-media/**` go through LFS. Commit `studio.blend` only at checkpoints. Run `npm run lfs:budget` before committing large files. CI never pulls LFS (`lfs: false`).

### Blender access

There are two channels, with different purposes:

| Channel                                                                                     | Used by                                   | Purpose                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **CLI adapter** (`automation/src/blender`, file job protocol in `assets/.work/jobs/<id>/`)  | npm scripts, the Lab, CI-adjacent tooling | Reproducible headless builds, renders, exports and validation. Run `npm run blender:doctor` to check it. Headless runs use `--factory-startup`, so Cycles must be enabled explicitly. |
| **Blender MCP** (`mcp__blender__*` tools, connected to the owner's interactive Blender GUI) | Agents only                               | Authoring, inspecting, screenshotting and iterating scenes. Not callable from Node.                                                                                                   |

Rules for the MCP channel:

- Inspect before you change anything. Never assume scene contents.
- Before opening, replacing or saving a file in the GUI, check `bpy.data.filepath` and `bpy.data.is_dirty`. Proceed only if the session is the unsaved default startup scene or `studio.blend` itself. Otherwise stop and ask the owner, because the GUI may hold their unsaved work.
- Don't destructively modify objects that the pipeline scripts didn't create without confirmation.
- Never let a headless job and the GUI write `studio.blend` at the same time. Respect the `assets/.work` lock, and save from the GUI before running a headless job.
- Prefer running `studio_bpy` functions over ad-hoc code, so the GUI and headless results match.

## 4. Static export rules (`apps/web`)

- Use `output: 'export'` with `trailingSlash: true`. Every route is pre-rendered. Dynamic segments need `generateStaticParams` plus `dynamicParams = false`.
- These are unavailable: Server Actions, route handlers that read the request, cookies or headers, rewrites, redirects, middleware/proxy, ISR, the `next/image` optimizer, `cacheComponents` and `partialPrefetching`.
- `basePath` applies automatically only to `next/link` and the router. **Every reference to a `public/` file** (images, GLB, HDR, decoders, posters, manifests) goes through `withBasePath()` from `@/lib/base-path`.
- Typed routes are written **without** a trailing slash (`href="/projects/alpha"`), because Next appends it.
- Metadata routes (`sitemap`, `robots`, `manifest`) use `export const dynamic = 'force-static'`.
- The CSP is injected after the build as a `<meta>` tag with hashes of the inline scripts. Do not add inline scripts or third-party origins without updating `automation/src/csp`.
- The service worker caches only immutable URLs. Never cache HTML or RSC payloads.

## 5. Web optimization: a gate on every change

Optimization is enforced on every change, not saved for the end. Budgets are compressed bytes as served (gzip):

| Budget                       | Limit                                                                                                                                                                                                                                                                         |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JS, content page             | ≤ 150 KB total, of which site code ≤ 30 KB on top of the ≈ 121 KB React/Next framework floor (measured exception, see `docs/testing/performance-results.md`)                                                                                                                  |
| JS, home before the 3D chunk | ≤ 180 KB                                                                                                                                                                                                                                                                      |
| 3D runtime chunk             | ≤ 320 KB                                                                                                                                                                                                                                                                      |
| Gallery route                | ≤ 450 KB                                                                                                                                                                                                                                                                      |
| HTML per page                | ≤ 60 KB                                                                                                                                                                                                                                                                       |
| CSS per route                | ≤ 40 KB                                                                                                                                                                                                                                                                       |
| 3D environments (adaptive)   | Four tiers (light / balanced / high / ultra) picked at runtime by device and network detection. Tier sizes are reported targets; the hard limit is < 45 MB per file (GitHub hosting). The light tier loads first, and loading 3D must not regress page JS, LCP or frame time. |
| Whole site                   | `out/` ≤ 350 MB                                                                                                                                                                                                                                                               |

LHCI mobile targets: Performance ≥ 0.90; Accessibility, Best Practices and SEO ≥ 0.95; LCP < 2.5 s; CLS < 0.1.

In practice:

- Server Components are the default. Use client components only for interactive islands, and pass them minimal props.
- Content stays visible without JavaScript. Reveal effects are gated by the `html.js` class and never hide the LCP element.
- 3D, GSAP plugins and Lenis load only in the chunks or routes that use them. 3D loads on intent or idle, on a capable tier, without reduced motion or Save-Data.
- Every raster goes through the image pipeline (AVIF/WebP, `srcset`, explicit dimensions, LQIP). Only the LCP image gets `fetchpriority="high"`.
- Animate transform and opacity only. Don't use scroll listeners outside ScrollTrigger. Honour `prefers-reduced-motion` and the site's "Reduce motion" setting.

A change that breaks a budget is not done. Either fix it, or record a measured exception in `docs/testing/performance-results.md` and tell the owner.

## 6. Code conventions

- **TypeScript.** Use strict mode with `noUncheckedIndexedAccess` and `verbatimModuleSyntax`. Node scripts run with native type-stripping, so they use erasable syntax only (no enums, namespaces or parameter properties) and explicit `.ts` relative imports.
- **Validation.** Zod schemas are the contracts for brand, content, environments, asset records and reports. Validate at build time and in tests. Keep zod out of client bundles where possible (`zod/mini` on the client).
- **Styling.** Use CSS Modules with design tokens (`apps/web/src/design-system/tokens`). The cascade layers are `reset, tokens, base, layout, components, utilities`. Module class names are camelCase. Do not use Tailwind or runtime CSS-in-JS.
- **Boundaries.** `apps/web` must not import `@studio/asset-inspection`, `apps/asset-lab` or `automation`, and ESLint enforces this. Packages export TypeScript source, with no build step.
- **Accessibility.** Use semantic HTML and keyboard support everywhere. Keep visible focus and accessible names, including on split text and 3D hotspots, and meet WCAG AA contrast in both themes.
- **Dependencies.** Pins that matter are TypeScript 6.0.3 and ESLint 9.39.5 (peer ranges) and React 19.3.x (R3F requires < 19.4). Don't bump these without checking peers. Every new dependency needs a reason and a look at its size.
- Don't leave TODO stubs behind in shipped code paths. If something is genuinely blocked, document it in `docs/known-limitations.md`.

## 7. Testing requirements

| Change                                                      | Required tests                                                                                                                         |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Logic (utilities, builders, math, schemas, state machines)  | Unit tests (Vitest), with assertions on behaviour, not implementation                                                                  |
| Cross-module behaviour (UI ↔ URL ↔ data, manifest ↔ loader) | Integration tests. Don't mock the internal behaviour under test. MSW stands in only for network responses.                             |
| A route or user journey                                     | Playwright E2E plus an axe check in both themes                                                                                        |
| Output-affecting change (build, CSP, routing, assets)       | `npm run build`, then `npm run test:output` and `npm run test:system` (both base paths)                                                |
| Visual change                                               | `npm run test:visual:docker`. Update baselines only with `npm run test:visual:update` after reviewing the diff, and never auto-accept. |
| Python helpers                                              | `npm run test:py` and `npm run lint:py`. bpy-dependent tests report as skipped when Blender isn't available.                           |

Before declaring work complete, run `npm run verify` and say which suites ran and what they returned.

## 8. Working practices

- **Keep the dev server running.** The owner watches changes live through `npm run dev` (http://localhost:3000, hot reload). Don't stop a server you didn't start. Never leave the site in a broken state between edits.
- **Know the moving parts first.** Read the relevant guide in `node_modules/next/dist/docs/` before using a Next.js API you haven't verified for this version (16.5).
- **Keep documentation current with the change.** Update the relevant doc in `docs/` together with the code, and add a `CHANGELOG.md` entry for user-visible or pipeline-visible changes. `npm run docs:check` fails if a doc names an `npm run` script that doesn't exist.
- **Git.** Work on a branch, keep commits focused, never commit `.env*` secrets, and never skip hooks.
