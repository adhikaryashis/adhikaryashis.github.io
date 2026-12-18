---
name: site-scope-decisions
description: 'Owner decisions 2026-12-16 on studios, textures catalogue, loader, author credit and SEO for the interior design site'
metadata:
  node_type: memory
  type: project
  originSessionId: 59887c8f-d157-485d-a1e7-7a082a1bc572
  modified: 2026-12-16T10:41:11.019Z
---

Owner decisions (2026-12-16):

- Asset library may be millions of items: the site shows textures/material swatches only and clearly says the full range is available on request when contacting.
- Two 3D experiences: **Custom Studio** (`/studio/`, procedural three.js only, no Blender) where visitors plan a room, pick models/finishes and send it with an enquiry; the normal 3D gallery (`/gallery/`) shows the Blender-authored environments featured on the site.
- Site must be fully responsive and mobile-friendly.
- A loader that waits for key assets before revealing the page (kept short, JS-gated, so perf/LCP budgets still hold).
- Credit "Made by Avishake Adhikary" linking to https://avishakeadhikary.github.io is owner-approved public content (exception to the no-personal-details rule, for that credit only). Company brand name stays placeholder; distinctive branding and top SEO expected.

**Why:** stated directly by the owner mid-build.
**How to apply:** keep studio procedural; never promise specific stock; keep the credit in brand config, footer and SEO metadata. Related: [[zero-cost-static-only]], [[web-optimized-everything]].
