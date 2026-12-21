# Deploying to GitHub Pages

The public site (`apps/web`) is a Next.js static export, and GitHub Pages is its only host. Everything here is free on a public repository. Nothing needs a secret.

## Target repository

The site is meant to replace the old site at https://github.com/adhikaryashis/adhikaryashis.github.io (`origin`). The account used for development can push to it but cannot change its settings, and Pages there currently serves the `main` branch directly. An admin must switch **Settings → Pages → Source** to **GitHub Actions** before the first push, or the live site will show the README. Replacing the old history also needs a force-push, which only the owner may approve.

## Workflows

| Workflow                             | Runs on                                                                                | What it does                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------ | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/ci-web.yml`       | Pull requests, pushes to branches other than `main`, and called by the deploy workflow | Format, ESLint and Stylelint, types, docs links, brand placeholders (warning only), knip (advisory). Then unit and integration tests with coverage, Python ruff and pytest (bpy tests skip without Blender), both static builds with `test:output`, `audit:web` and `test:system`, and the E2E build with E2E, accessibility and (once baselines exist) visual tests. |
| `.github/workflows/deploy-pages.yml` | Pushes to `main`, manual dispatch                                                      | `quality` (calls `ci-web.yml`) → `build` → `lighthouse` → `deploy`.                                                                                                                                                                                                                                                                                                   |
| `.github/workflows/security.yml`     | Pull requests, Mondays 04:23 UTC, manual dispatch                                      | `npm audit --omit=dev --audit-level=high`, dependency review on pull requests, and the Git LFS budget.                                                                                                                                                                                                                                                                |
| `.github/dependabot.yml`             | Weekly                                                                                 | Grouped updates for npm, GitHub Actions and the uv project in `automation/blender`. React, TypeScript and ESLint stay inside the pins in `AGENTS.md` §6.                                                                                                                                                                                                              |

Every action is pinned to a full commit SHA, with the release tag in a comment. Every checkout uses `lfs: false` and `persist-credentials: false`. Each job gets the least permissions it needs: `contents: read` everywhere, `pages: read` for the build job (to read the Pages configuration), and `pages: write` plus `id-token: write` only on the `deploy` job.

### The deploy pipeline

1. **quality** runs the whole CI gate. A failure stops the deployment.
2. **build** calls `actions/configure-pages`. Its `base_path` output becomes `NEXT_PUBLIC_BASE_PATH`, and its `base_url` output becomes `NEXT_PUBLIC_SITE_URL`. The job then runs `npm run build` and `npm run audit:web` against `apps/web/out`, and uploads `apps/web/out` with `actions/upload-pages-artifact`.
3. **lighthouse** downloads that same artifact, serves it with `tests/support/gh-pages-server.ts` on port 4180 under the real base path, and runs `lhci autorun` with the assertions in `lighthouserc.cjs`. The workflow passes the URLs on the command line, disables `startServerCommand`, and uses filesystem upload only, so no reports leave GitHub. The reports are kept as a workflow artifact for 14 days.
4. **deploy** publishes the artifact with `actions/deploy-pages` in the `github-pages` environment.

The `pages` concurrency group allows one deployment at a time and never cancels a deployment that has started.

## Repository settings (one-time, owner)

1. **Settings → Pages → Build and deployment → Source: GitHub Actions.** Without this, `configure-pages` fails in the build job.
2. **Settings → Environments → `github-pages`.** The first deployment creates this environment. Under _Deployment branches and tags_, choose _Selected branches and tags_ and allow only `main`. Required reviewers are optional; with them, every deployment waits for approval.
3. **Settings → Branches → add a rule (or ruleset) for `main`:**
   - Require a pull request before merging.
   - Require these status checks: _Format, lint, types, docs_; _Unit and integration tests_; _Blender helpers (ruff, pytest)_; _Static build, output and system tests_; _End-to-end, accessibility, visual_; _npm audit (production dependencies)_; _Git LFS storage budget_.
   - Block force pushes and deletions.
4. **Settings → Actions → General → Workflow permissions: Read repository contents.** Each workflow asks for anything more it needs.
5. **Settings → Code security:** enable the dependency graph and Dependabot alerts. Both are free on public repositories, and dependency review needs the graph.

## Base path

GitHub Pages serves a _project_ site under `/<repository>/`, and a _user/organisation_ site or a custom domain at `/`. The build handles both from the same code:

- `configure-pages` reports the base path, and the build passes it through as `NEXT_PUBLIC_BASE_PATH`. `next.config.ts` turns that into `basePath` and `assetPrefix`.
- `next/link` and the router add the base path themselves. Every other reference to a file in `public/` goes through `withBasePath()` from `@/lib/base-path`.
- `NEXT_PUBLIC_SITE_URL` (`base_url`) feeds canonical URLs, Open Graph, the sitemap and `robots.txt`.
- Locally, `npm run build` uses the root base path and `npm run build:subpath` uses `/interior-design-website`. `npm run preview` and `npm run preview:subpath` serve each build the way Pages would. CI tests both base paths.

## Custom domain

1. Add the domain under **Settings → Pages → Custom domain**, then tick **Enforce HTTPS** once the certificate is issued. With an Actions deployment, the setting is stored by GitHub and no `CNAME` file is needed in the artifact.
2. DNS records:
   - **Apex domain** (`example.com`): `A` records to `185.199.108.153`, `185.199.109.153`, `185.199.110.153` and `185.199.111.153`. Optionally add `AAAA` records to `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153` and `2606:50c0:8003::153`.
   - **Subdomain** (`www.example.com`): a `CNAME` to `<owner>.github.io`.
   - To prevent domain takeover, verify the domain under the account's **Settings → Pages → Verified domains**.
3. With a custom domain, `configure-pages` reports an empty base path and the new URL, so the next deployment picks them up with no code change.

## Staying at $0

- **Hosting:** GitHub Pages is free for public repositories. Its soft limits are 1 GB per site and 100 GB of bandwidth a month. `audit:web` fails the build if `out/` exceeds 300 MB.
- **Actions:** minutes are free and unlimited on public repositories. The workflows avoid waste anyway: pull-request runs cancel superseded runs, artifacts are kept for 1 to 14 days, and nothing runs on a timer except the weekly security check.
- **Git LFS:** LFS holds source material only: `.blend`, `.exr` and `.hdr` files, `assets/source/**`, `assets/renders/**` and `apps/web/content-media/**`. CI never downloads it (`lfs: false`), so LFS bandwidth is not used by CI. Storage counts every version ever pushed. `npm run lfs:budget` sums unique objects across all refs from pointer metadata only, warns at 6 GiB and fails at 8 GiB, which stays under GitHub's free storage quota. Run it before committing large files; `security.yml` runs it weekly with full history.
- **No paid features:** dependency review runs only on public repositories, where it is free. Nothing needs a paid plan, a third-party service or a secret.

## Rolling back

- **Redeploy an earlier commit:** revert the change on `main` (the push redeploys), or run the deploy workflow manually from an earlier ref.
- **Service worker emergency switch:** `automation/src/sw/build-sw.ts --kill` emits a worker that clears every cache and unregisters itself. Deploy it if a bad worker ever ships.
