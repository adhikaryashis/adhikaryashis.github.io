# Handoff: continuing the project on another computer

Updated 2026-12-21. Read this first, then `AGENTS.md` and `CLAUDE.md`.

## 1. Set up the new computer

1. Install:
   - Node 26 (`.nvmrc`)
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
- **Commits:** commit straight to `main`, with no feature branches, and push.
- **Versions:** environments stay at **1.0.0** until launch. Rework overwrites unpublished artefacts and doesn't bump the version.
- **Approval:** the agent approves and publishes environments by delegation (AGENTS.md §3, `--delegated-agent`).
- **Photoreal and adaptive:** photoreal visuals and adaptive tiers (light/balanced/high/ultra), with no performance regression.
- **Small checks first:** before any multi-hour bake or render, run a small end-to-end check first.
- **Keep it lean:** lean token use, at most one helper agent, short reports.

## 3. Where things stand (2026-12-21)

| Environment        | Stills (path-traced, 2560 × 1440) | 60 fps fly-through | State                 |
| ------------------ | --------------------------------- | ------------------ | --------------------- |
| living-pavilion    | yes                               | yes                | published             |
| hospitality-lounge | yes                               | yes                | published             |
| dining-gallery     | yes                               | yes                | published             |
| hero-portal        | yes                               | yes                | approved, unpublished |

- All day lightmaps are baked with window light. `hero-portal` is not used by any page.
- `origin` is the `adhikaryashis.github.io` repository. Commit to `main` and push; Pages deploys through GitHub Actions only when CI passes.
- The old site's history is kept under a merge commit. Don't force-push.

## 4. Remaining work

- **Renders on a 2 GB card:** EEVEE crashes now and then during fly-throughs. Rerun the same command; finished frames are kept and black ones are discarded.
- **Rendering commands:** `npm run asset:bake -- --env <id> --device gpu`, `npm run asset:render -- --env <id> --device gpu`, `npm run asset:flythrough -- --env <id>`.
- **Publishing** is immutable. Replacing files in a published version needs the owner's approval.
- **Visual baselines** are current. Without Docker, review the screenshots CI attaches to a failed run and copy the accepted ones over.
- **Check 3D against a build or the live site.** The dev server sends no Content-Security-Policy, so it can pass what the built site blocks.
- **Open items:** bedroom bed/bench overlap; Lighthouse TBT on `/` (the Studio's was fixed on 2026-12-21); `test:lab` (the asset-lab app has no sources); `test:integration` finds no tests; Dependabot pull requests are waiting for review.
- **Brand:** name, tagline, mission, values and social links are still placeholders.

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
