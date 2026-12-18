# Approval and publishing (owner only)

Agents and CI never approve or publish. Both commands refuse to run without an interactive terminal (TTY).

## Lifecycle

`source → exported → optimized → validated → approved → published`, with `needs-changes` and `rejected` as side states. The state machine is in `packages/asset-schema/src/lifecycle.ts`. The asset record is `assets/manifests/<id>.asset.json`. Check it with `npm run asset:status`.

## `npm run asset:approve -- --env <id>`

1. Shows the state, the validation result, the optimised `high.glb` checksum, the report folder and the posters.
2. Asks for the **reviewer's name**. Names like `agent`, `claude`, `ci`, `bot` or `automation` are rejected.
3. Asks for the scope (`technical`, `visual` or `both`) and for the **first 12 characters of the reviewed checksum**.
4. Records the approval against that checksum. Visual approval cites the posters as evidence.

The state becomes `approved` only when both approvals match the current checksum and validation has passed. Re-optimising resets both approvals.

## `npm run asset:publish -- --env <id>`

The command refuses to publish when any of these hold:

- The state is not `approved`.
- Technical or visual approval is missing, or doesn't match the current checksum.
- Validation failed.
- `high.glb` or `mobile.glb` on disk no longer matches the recorded checksums.
- `apps/web/public/environments/<id>/<version>/` already exists. Published versions are immutable, so bump `version` in `environment.json` instead.

Once you confirm by typing `<id>@<version>`, it does three things:

1. Copies `high.glb`, `mobile.glb` and the posters whose checksum still matches into `apps/web/public/environments/<id>/<version>/`.
2. Updates `apps/web/src/content/environments.published.json` with the strict public subset (`publishedEnvironmentSchema`). This includes no source paths, reviewer names, notes or checksums, and a leak scan enforces it.
3. Records the `publish` event.

Until an environment is published, the website shows posters and the non-WebGL experience.
