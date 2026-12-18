---
name: keep-dev-server-running
description: Owner wants a hot-reload dev server kept running during implementation so they can watch changes live
metadata:
  node_type: memory
  type: feedback
  originSessionId: 59887c8f-d157-485d-a1e7-7a082a1bc572
  modified: 2026-12-16T09:11:43.547Z
---

The owner interrupted implementation to ask that the hot-reload dev server stay running so they can see live updates as changes are made.

**Why:** They want to follow visual progress in their own browser while work happens.

**How to apply:** At the start of any implementation session on this project, start `npm run dev` (Next.js, http://localhost:3000) in the background and keep it alive; restart it if a config change (next.config.ts, new deps) requires it, and never leave the site in a broken/compile-error state for long. Don't stop it when stopping other servers (stop only by its own task id). Related: [[web-optimized-everything]].
