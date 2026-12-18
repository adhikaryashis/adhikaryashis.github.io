---
name: smoke-test-before-long-runs
description: Before any multi-hour bake/render/optimize run, do a small end-to-end check (one layer/room, low res) and look at the result
metadata:
  type: feedback
---

Before starting any long pipeline run (Cycles bakes, full render sets, fly-throughs, full optimize), first run a tiny end-to-end check: one layer or one room at low resolution, through bake → encode → still. Look at the result, then start the full run.

**Why:** on 2026-12-18 the owner called out repeated retries eating their time. A glass-blocks-daylight bake defect and EEVEE colour/window bugs were only found after hours of full runs, and a quick check would have caught them in minutes.

**How to apply:** brief every Blender/pipeline agent with this rule, and check the small result yourself before you approve the long run. Related: [[quality-and-token-feedback]].
