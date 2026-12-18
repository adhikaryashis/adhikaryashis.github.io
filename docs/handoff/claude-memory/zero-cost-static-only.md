---
name: zero-cost-static-only
description: 'Owner requires zero recurring cost and no external services/servers — everything must live on GitHub Pages (free tier, public repo)'
metadata:
  node_type: memory
  type: feedback
  originSessionId: 59887c8f-d157-485d-a1e7-7a082a1bc572
  modified: 2026-12-16T08:56:39.869Z
---

The owner rejected any external form provider, adapter, or server ("No adapter, no server, everything lives in github pages") and requires Git LFS / GitHub usage to stay strictly within free quotas with no possibility of future charges.

**Why:** Cost-sensitive owner; wants a fully self-contained static deployment.

**How to apply:** Never propose paid SaaS, form services, serverless functions, CDNs, or paid GitHub features. Solve needs statically (e.g. mailto composer for enquiries). Keep LFS under the 10 GiB free quota with guards. Related: [[web-optimized-everything]].
