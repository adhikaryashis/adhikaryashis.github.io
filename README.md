# Interior architecture studio: website, 3D runtime and asset toolchain

A static website for an interior architecture, interior design and turnkey-execution studio, with a browser 3D runtime and a local, Blender-first asset pipeline. The studio's brand is configured in one file and is still a placeholder.

- **Public site** (`apps/web`): a Next.js static export, hosted free on GitHub Pages. It includes a **3D Gallery** of approved Blender environments, a **Custom Studio** room planner built with three.js, a materials catalogue, and an enquiry composer that sends nothing itself: visitors send their enquiry from their own mail app.
- **Local tooling** (never deployed): the 3D Asset Laboratory (`apps/asset-lab`), the Node automation CLIs (`automation/`) and the Blender (bpy) pipeline (`automation/blender`).
- **Shared packages** (`packages/*`): the React Three Fiber runtime, zod contracts, and glTF inspection.

Everything runs at zero cost. There are no servers, analytics, form services or third-party requests from the public site.

## Quick start

Requirements: Node 24 (see `.nvmrc`) and npm. Blender, KTX-Software and uv are needed only for the asset pipeline and the Python helpers.

```sh
npm ci
npm run dev        # http://localhost:3000, hot reload
```

Copy `.env.example` to `.env.local` if you need to override a default. Nothing in this project is secret.

## Commands

| Task                                                     | Command                                                                           |
| -------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Dev server                                               | `npm run dev`                                                                     |
| Asset Lab (local only)                                   | `npm run dev:lab`                                                                 |
| Static build (root / `/interior-design-website` subpath) | `npm run build` / `npm run build:subpath`                                         |
| Serve a build like GitHub Pages                          | `npm run preview` / `npm run preview:subpath`                                     |
| Lint (ESLint + Stylelint), format check, types           | `npm run lint`, `npm run format:check`, `npm run typecheck`                       |
| Unit, integration, coverage                              | `npm run test:unit`, `npm run test:integration`, `npm run test:coverage`          |
| Static output and system tests (after a build)           | `npm run test:output`, `npm run test:system`                                      |
| End-to-end, accessibility, visual                        | `npm run test:e2e`, `npm run test:a11y`, `npm run test:visual:docker`             |
| Lighthouse CI                                            | `npm run test:perf`                                                               |
| Python helpers                                           | `npm run test:py`, `npm run lint:py`                                              |
| Web budgets and third-party audit (after a build)        | `npm run audit:web`                                                               |
| Brand placeholders, LFS budget, docs links, unused code  | `npm run brand:check`, `npm run lfs:budget`, `npm run docs:check`, `npm run knip` |
| Full local gate                                          | `npm run verify`                                                                  |
| Asset pipeline                                           | `npm run asset:pipeline` (see `docs/asset-pipeline/`)                             |

`CLAUDE.md` has the complete command table and the quality gates.

## Architecture

- `CLAUDE.md`: architecture map, where things live, conventions.
- `AGENTS.md`: the binding rules (static-only, zero cost, budgets, asset approval).
- `docs/`: the asset pipeline, features, testing and deployment.

## Deployment

Pushes to `main` run `.github/workflows/deploy-pages.yml`: the full CI gate, then a static build using the base path and URL that GitHub Pages reports, then Lighthouse CI against that exact artifact, then deployment with `actions/deploy-pages`. Pull requests run `ci-web.yml` and `security.yml`. CI uses no secrets and never pulls Git LFS content. Setup, custom domains and the $0 budget are covered in [`docs/deployment/github-pages.md`](docs/deployment/github-pages.md).

## Brand

The studio's name, logo, copy and contact details are the studio's own and are configured in `apps/web/src/brand/brand.config.ts`. Until the owner supplies them, they stay `[PLACEHOLDER]` values. `npm run brand:check` lists what remains. Sample projects are labelled as sample concepts, never as client work.

## License

The source code is released under the [MIT License](LICENSE), Copyright (c) 2026 Avishake Adhikary.

- Brand content (name, logo, copy, contact details) belongs to the studio and is not covered by the code licence.
- Third-party 3D and texture sources are CC0, and every source is recorded in `assets/source/LICENSES.json`.
- npm and Python dependencies keep their own licences.

---

Designed & engineered by Avishake Adhikary (https://avishakeadhikary.github.io).
