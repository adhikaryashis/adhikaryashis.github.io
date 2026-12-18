---
name: commit-to-main
description: Owner wants commits made directly on main, with no feature branches; delete stray branches
metadata:
  type: feedback
---

Commit straight to `main` in this repo. Don't create feature branches, and delete any other branches.

**Why:** on 2026-12-18 the owner stopped a commit on `feat/photoreal-gallery` and said "commit straight to main, delete any other branches". It's a solo project and branches add overhead.

**How to apply:** still commit only when asked. This overrides AGENTS.md §8 "Work on a branch" and the default branch-first habit, but the other git rules still apply (no secrets, never skip hooks, ask before a force push). Related: [[quality-and-token-feedback]].
