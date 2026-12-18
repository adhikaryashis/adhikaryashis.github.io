---
name: prelaunch-versioning
description: Keep all 3D environment versions at 1.0.0 until the website launches; rebuild in place instead of bumping
metadata:
  node_type: memory
  type: project
  originSessionId: 59887c8f-d157-485d-a1e7-7a082a1bc572
  modified: 2026-12-18T05:31:26.637Z
---

Owner decision (2026-12-18): until the website is finished, environment versions stay at 1.0.0. Rework overwrites the unpublished 1.0.0 artefacts instead of creating 2.0.0. The owner also prefers keeping no old asset-record history.

**Why:** the site hasn't launched, so version history has no value yet and only takes up space.

**How to apply:** don't bump `environment.json` versions or create new version folders before launch. Immutability still applies once a version is actually published. Related: [[quality-and-token-feedback]].
