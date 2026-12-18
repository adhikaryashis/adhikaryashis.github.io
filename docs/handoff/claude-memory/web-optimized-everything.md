---
name: web-optimized-everything
description: 'Owner insists every task/feature be web optimized, enforced per task rather than as an end-of-project tuning pass'
metadata:
  node_type: memory
  type: feedback
  originSessionId: 59887c8f-d157-485d-a1e7-7a082a1bc572
  modified: 2026-12-16T08:56:42.960Z
---

When reviewing the implementation plan the owner commented "Make sure everything is web optimized" on the task checklist.

**Why:** Performance is a first-class requirement for this premium 3D-heavy site hosted on GitHub Pages (fixed ~10 min cache headers, 100 GB/month soft bandwidth).

**How to apply:** Every task carries explicit web-optimization acceptance criteria (bundle/HTML/CSS/image/font/3D budgets, lazy loading, server components by default) and the output audit + LHCI gates must stay green in CI. Related: [[zero-cost-static-only]].
