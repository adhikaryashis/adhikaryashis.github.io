# Handoff: continuing the project on another computer

Snapshot taken 2026-12-18, 18:30 IST. Read this first, then `AGENTS.md` and `CLAUDE.md`.

## 1. Set up the new computer

1. Install:
   - Node 24 (`.nvmrc`)
   - Git with Git LFS (`git lfs install`)
   - Blender 5.3.1 (the Microsoft Store build was used)
   - `uv` for the Python helpers
2. Unzip the project, then run `git status`. The zip includes `.git`, so the history and LFS objects are there.
3. Run `npm ci`, then `npm run decoders`.
4. In `automation/blender`, run `uv sync`. Then run `npm run blender:doctor`.
5. Run `npm run dev` and open http://localhost:3000. The owner keeps it running while working.
6. Restore the Claude memory: copy `docs/handoff/claude-memory/*.md` into the new machine's Claude Code project memory folder:
   - Windows: `%USERPROFILE%\.claude\projects\<project-path-slug>\memory\`
   - Elsewhere: `~/.claude/projects/<project-path-slug>/memory/`

   Or tell Claude: "read docs/handoff/claude-memory and save these as memories".

## 2. Owner preferences that matter most

The full set is in `docs/handoff/claude-memory/`.

- **Cost and licences:** everything is free and static. Stay inside the GitHub free-tier storage and bandwidth limits. Use only CC0 or owner-supplied assets.
- **Commits:** commit straight to `main`, with no feature branches, and only when asked.
- **Versions:** environments stay at **1.0.0** until launch. Rework overwrites unpublished artefacts and doesn't bump the version.
- **Approval:** the agent approves and publishes environments by delegation (AGENTS.md §3, `--delegated-agent`).
- **Photoreal and adaptive:** photoreal visuals and adaptive tiers (light/balanced/high/ultra), with no performance regression.
- **Small checks first:** before any multi-hour bake or render, run a small end-to-end check first.
- **Keep it lean:** lean token use, at most one helper agent, short reports.

## 3. Where things stand

| Environment        | Day lightmaps re-baked (window daylight fix) | Stills           | 60 fps fly-through | Published |
| ------------------ | -------------------------------------------- | ---------------- | ------------------ | --------- |
| living-pavilion    | yes                                          | yes              | yes                | **yes**   |
| hospitality-lounge | yes                                          | yes (pit camera) | yes                | **yes**   |
| dining-gallery     | **no** (old day maps lack window light)      | old              | no                 | no        |
| hero-portal        | **no** (old day maps lack window light)      | old              | no                 | no        |

- `living-pavilion@1.0.0` and `hospitality-lounge@1.0.0` are approved and published:
  - their files are in `apps/web/public/environments/<id>/1.0.0/`;
  - they are listed in `apps/web/src/content/environments.published.json`.
- The gallery page plays the fly-through over the AVIF poster.
- **Load 3D** loads `light.glb` first, then the detected tier, with baked lightmaps. The browser console showed 0 errors and 0 warnings.
- **dining-gallery and hero-portal** still have the old, defective day lightmaps: the bake blocked light through glazing, which is now fixed in `commands/bake.py`. Their night maps are good. The lounge fly-through hit the +6 exposure cap (frames average 135-180/255); give it one look.
- The bake's resume cache (`assets/.work/bake`, 4.7 GB) is not in the zip. So on the new computer, re-bake the day maps of any room not yet done:

  ```sh
  # one room at a time; about 25-50 min each on a 12-thread CPU (Cycles on the CPU)
  npm run asset:bake -- --env dining-gallery --force day
  npm run asset:bake -- --env hero-portal --force day
  # without the cache the night maps re-bake too (about 2x the time); that is expected
  ```

## 4. Remaining steps per room

For dining-gallery and hero-portal:

1. **Re-bake** the day lightmaps: `npm run asset:bake -- --env <id> --force day` (CPU, one room at a time). Spot-check the first day map for window light.
2. **Stills** (`npm run asset:render`): EEVEE on the GPU using the baked lightmaps, about 10 s each.
   - Look at one per room.
   - For the lounge, use the camera that shows the onyx pit.
3. **Fly-through** (`npm run asset:flythrough -- --env <id>`): 60 fps, 9 s loop, 720 and 480, WebM and MP4, EEVEE on the GPU, about 10 min per room.
4. **Optimize and validate:**
   - `npm run asset:optimize -- --env <id>`
   - `npm run asset:validate -- --env <id>`
5. **Web poster:**
   - Copy `assets/renders/<id>/1.0.0/afternoon.jpg` to `apps/web/content-media/environments/<id>/poster.jpg`.
   - Run `npm run images`.
6. **Approve and publish:**
   - `npm run asset:approve -- --env <id> --delegated-agent`
   - `npm run asset:publish -- --env <id> --delegated-agent`

   Publishing is immutable, so publish each room once, when it is final.

7. **Browser check:**
   - video plays;
   - Load 3D: the light tier first, then the upgrade;
   - the Quality picker works;
   - presets switch the lightmaps;
   - the console shows 0 errors and 0 warnings.

Then:

- Run `npm run build`, `test:output`, `test:system`, `test:e2e`, `test:a11y` and `npm run verify`. These have not been run since the photoreal changes.
- Update `docs/testing/performance-results.md` with the measured tier sizes.
- Carry-over items:
  - Studio dark-theme contrast;
  - 2 Studio E2E failures;
  - bedroom bed/bench overlap;
  - Lighthouse TBT on `/` and `/studio/`;
  - `test:lab` (the asset-lab project is missing).

## 5. What is and isn't in git

| Path                                                                                                                                     | How it's handled                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `assets/blender/studio.blend`, `assets/source/**`, `assets/renders/**`, `apps/web/content-media/**`, `assets/exports/**/lightmaps/*.png` | Git LFS                                                                                                                              |
| `apps/web/public/environments/**` (published GLBs, KTX2 and videos)                                                                      | Plain git. GitHub Pages can't serve LFS files.                                                                                       |
| `assets/exports/*/*/*.glb`, `assets/optimized/`, `assets/.work/`                                                                         | Ignored, and rebuildable. Export takes about 16 s from `studio.blend` (`npm run asset:export`); optimize takes about 3 min per room. |

GitHub free limits to respect:

- Git LFS: 10 GiB storage and 10 GiB bandwidth per month.
- Pages: about 1 GB site and about 100 GB per month of soft bandwidth.
- Files: a warning at 50 MB, blocked at 100 MB.

Every publish adds its files to the git history permanently.
