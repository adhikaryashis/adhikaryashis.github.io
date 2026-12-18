---
name: quality-and-token-feedback
description: 'Owner wants photoreal, visually-led 3D (not low-poly/SVG), adaptive tiers over hard caps, no perf hit, and lean token use'
metadata:
  node_type: memory
  type: feedback
  originSessionId: 59887c8f-d157-485d-a1e7-7a082a1bc572
  modified: 2026-12-17T12:38:32.373Z
---

Owner rejected low-poly gallery environments and drawn SVG plates (2026-12-17). Wants photoreal assets (real CC0 models, branching trees, lit lamps, ray-traced baked lighting kept as runtime lighting), visuals that show the 3D without reading (video fly-throughs, real renders), and a device-detected adaptive quality system instead of fixed byte caps — but with no performance hit. Machine: RX 550 + 8 GB RAM, so bake/render with low-memory settings. Owner delegated asset approval and publishing to the agent on 2026-12-17 (record as "Claude (agent), approval delegated by the owner on 2026-12-17"). Keep .blend files in the repo.

**Why:** visitors judge by what they see; owner is sensitive to token cost.
**How to apply:** at most one or two agents, short reports, no screenshot loops; avoid fixed caps (only infra limits: <50 MB/file, out/ <1 GB). See [[web-optimized-everything]], [[site-scope-decisions]].
