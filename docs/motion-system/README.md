# Motion system and hero 3D portal

This document covers how the public site moves: GSAP, Lenis, parallax, SVG drawing, split text, the home hero's 3D "Architectural Portal" and the Blueprint-to-Reality sequence. Every piece is a progressive enhancement. Content is complete and visible without JavaScript, and reduced motion switches every animation off.

## Principles

- **Reduced motion wins.** The site's "Reduce motion" setting or the OS `prefers-reduced-motion` turns everything off, live and without a reload: no Lenis, no pinning, no scrubbing, no parallax, no split text and no auto-loaded 3D. Elements sit in their final state. `MotionProvider` holds the merged preference, and `motionGates()` in `motion/math` is the single rule.
- **Transform, opacity and stroke-dashoffset only.** There are no layout-affecting animations and no scroll listeners outside ScrollTrigger and Lenis.
- **Nothing optional loads before the page has.** GSAP, Lenis and three.js are dynamic imports, and each is requested only when it is needed:

  | Code                                                    | Requested when                                           |
  | ------------------------------------------------------- | -------------------------------------------------------- |
  | GSAP and ScrollTrigger, Lenis                           | After window `load` and idle                             |
  | Hero 3D portal                                          | After `load` and idle, and only if the device qualifies  |
  | DrawSVG, MorphSVG, the Blueprint timeline and 3D volume | When the element is within half a viewport of the screen |
  | SplitText                                               | Only while the first-visit loader covers the page        |

- **Scroll never re-renders React.** ScrollTrigger writes progress into tiny observable stores (`motion/progress-store.ts`), and R3F reads them in `useFrame` with `frameloop="demand"`.

## Files

| Path                                                   | What it does                                                                                                                                                                                                                                                                                   |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/motion/gsap.ts`                          | Single registration point: `loadGsap()` (core + ScrollTrigger), `loadSplitText()`, `loadDrawSVG()`, `loadMorphSVG()`. Each plugin is its own lazy chunk and is registered once.                                                                                                                |
| `apps/web/src/motion/math/index.ts`                    | Pure maths, unit-tested: easing, `progressWithin`, `parallaxOffset`, `crossfade`, `blueprintPhase` and `motionGates`.                                                                                                                                                                          |
| `apps/web/src/motion/useMotionGates.ts`                | Live gates for this device: reduced motion, fine pointer (`(pointer: fine) and (hover: hover)`) and wide viewport (≥ 64rem).                                                                                                                                                                   |
| `apps/web/src/motion/idle.ts`                          | `afterLoadAndIdle()`: waits for window `load`, then `requestIdleCallback` (with a timeout fallback for Safari).                                                                                                                                                                                |
| `apps/web/src/motion/useOnScreen.ts`                   | `useOnScreen` (on screen and tab visible: pauses 3D) and `useNearViewport` (latching: starts lazy loads).                                                                                                                                                                                      |
| `apps/web/src/motion/SmoothScroll.tsx`                 | Lenis, mounted by the home page only. Requires a fine pointer, so touch keeps native scrolling. Ticked by `gsap.ticker`, feeds `ScrollTrigger.update` and is destroyed on unmount (route change). Sets `scroll-behavior: auto` inline while active, so the CSS smooth scroll doesn't fight it. |
| `apps/web/src/motion/DepthStage.tsx`                   | `DepthStage` and `DepthLayer`: one scrubbed ScrollTrigger per stage that translates each `[data-depth]` layer on Y. `anchor="top"` (hero) keeps the first paint exact, and `anchor="center"` aligns the layers mid-viewport.                                                                   |
| `apps/web/src/motion/svg/DrawPath.tsx`                 | A path that draws in with DrawSVG when it scrolls into view. It is server-rendered fully drawn.                                                                                                                                                                                                |
| `apps/web/src/motion/svg/MorphShape.tsx`               | A path that morphs from `from` to `to` with MorphSVG, scrubbed. It is server-rendered in its final shape.                                                                                                                                                                                      |
| `apps/web/src/motion/SplitHeadline.tsx`                | Word-by-word entrance for the home `<h1>` only (see below).                                                                                                                                                                                                                                    |
| `apps/web/src/motion/RevealObserver.tsx`               | The existing IntersectionObserver reveal system (`data-reveal`, `data-draw`). It still waits for the loader's `studio:loaded` event.                                                                                                                                                           |
| `apps/web/src/features/home/HeroPortal.tsx`            | Hosts the poster and the lazy 3D portal, cross-fades on the first frame, and drives the dolly store.                                                                                                                                                                                           |
| `apps/web/src/features/home/three/PortalScene.tsx`     | The R3F colonnade scene. It is its own async chunk.                                                                                                                                                                                                                                            |
| `apps/web/src/features/home/BlueprintStage.tsx`        | The Blueprint-to-Reality sequence.                                                                                                                                                                                                                                                             |
| `apps/web/src/features/home/three/BlueprintVolume.tsx` | The extruded room for the "Volume" step, in its own async chunk.                                                                                                                                                                                                                               |
| `apps/web/src/features/home/logic/blueprint.ts`        | One room model, used for both the SVG plan and the 3D volume.                                                                                                                                                                                                                                  |
| `packages/three-engine/src/portal/`                    | Pure portal code: `buildColonnade`, `slabOutline`, `archOutline`, `posterFraming`, `lensShift`, `dollyZ` and `travertineData`.                                                                                                                                                                 |

## Hero "Architectural Portal"

1. **The poster first.** `PortalPoster` (server-rendered SVG from `design-system/visuals/portal.ts`) paints immediately and needs no requests. The hero copy, not the canvas, is the accessible content.
2. **Then 3D, if the device qualifies.** `useAuto3DTier()` waits for `load` and idle, then probes WebGL2 and the device tier once per page. It returns a tier only when `shouldAutoLoad3D()` is true: WebGL2, a tier of medium or above, no reduced motion and no Save-Data.
3. **A cross-fade.** The canvas (`aria-hidden`) starts at opacity 0 and fades in once `FirstFrame` reports that a frame has been drawn.
4. **The same picture.** `buildColonnade()` reads the poster's proportions as a pinhole camera: a 3.2 m aperture, 2.59 m eye height, 5.18 m crown and 50° FOV. `posterFraming()` reproduces `preserveAspectRatio="xMidYMid slice"` for the current viewport, and `lensShift()` moves the principal point with `camera.setViewOffset`. Together they keep the vanishing point where the poster has it, including the drift to the right on phones. A unit test projects the 3D frames and checks that they land on the poster's pixels.
5. **The dolly.** ScrollTrigger (from the top of the hero to the bottom of the hero leaving the top) writes `heroProgress`. `Dolly` damps the camera Z towards `dollyZ(progress)` and requests frames only while it is still moving.
6. **Cost control.** The scene renders on demand (`frameloop="demand"`) and switches to `"never"` while it is off screen or the tab is hidden. Every geometry, material and texture is disposed on unmount. If reduced motion is switched on, the scene unmounts and the poster returns.
7. **Look.** The scene has a low (12°), nearly on-axis 3300 K sun behind the colonnade, so light runs through every arch onto the floor and lights the right-hand reveals, as in the poster. A hemisphere fill and a soft front bounce add light, fog fades the far arches into the sky colour, and PCF shadows run on medium and high tiers. The travertine bands, pores and floor-tile joints come from `travertineData()` as a 128 px `DataTexture`.

## Blueprint to Reality

The section has three states:

| State                     | When                             | What shows                                                                                                                                                              |
| ------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Static                    | No JavaScript, or reduced motion | The plan and the render side by side, with the steps A/B/C above them                                                                                                   |
| Animated with a volume    | WebGL device                     | The layers stack in one 16:10 frame. The plan draws in, then cross-fades to the 3D volume while its walls rise (`blueprintRise` store), then cross-fades to the render. |
| Animated without a volume | No WebGL, or a low tier          | The plan draws in, then cross-fades straight to the render (poster)                                                                                                     |

Pinning applies to wide viewports only. On phones the sequence is scrubbed in place. `blueprintPhase(progress, hasVolume)` holds the whole timeline as a pure function. The volume can arrive mid-scroll: `hasVolume` is read through a ref, so the pin is never rebuilt. The walls facing the camera are cut at 1.1 m, a cutaway axonometric that keeps the interior visible.

## Split headline

`SplitHeadline` wraps the home `<h1>` and animates only while the first-visit loader (`html.is-loading`) still covers the page. It splits the moment the loader dispatches `studio:loaded`, so the painted headline, which can be the LCP element, is never hidden again after first paint. SplitText runs with `aria: 'auto'`: the heading gets an `aria-label` with the full text and the word spans are `aria-hidden`. The split is reverted when the animation completes and on unmount, which restores the original DOM.

## Contour patterns

Seeded contour and veining generators already exist in `design-system/visuals/patterns.ts` (material swatches) and `design-system/visuals/random.ts` (seeded RNG). The motion system reuses them rather than adding another generator.

## Adding motion

- **A parallax section:** wrap it in `<DepthStage>` and give moving children `<DepthLayer depth={…}>`, where depth runs from −1 to 1. Keep depths small (≤ 0.5) for content.
- **A drawn line:** render `<DrawPath d=… />` inside a server-rendered `<svg>`.
- **A scroll-linked 3D value:** create a store with `createProgressStore()`, write it from a ScrollTrigger and read it in `useFrame`. Call `useInvalidateOn(store)` so that demand rendering wakes up.
- Gate new behaviour through `useMotionGates()`, and load GSAP through `motion/gsap.ts`, never by importing `gsap` statically in a component.

## Budgets

These are estimates from an esbuild production bundle (minified, gzip -9), with React external. The build audit (`npm run audit:web`) gives the authoritative numbers.

| Chunk                                                   | Approx. gzip     | When it is requested                      |
| ------------------------------------------------------- | ---------------- | ----------------------------------------- |
| Home motion and 3D islands (initial JS)                 | ≈ 5 KB           | With the page                             |
| GSAP core + ScrollTrigger                               | ≈ 46 KB          | After load and idle                       |
| Lenis                                                   | ≈ 6 KB           | After load and idle (fine pointer only)   |
| SplitText                                               | ≈ 4 KB           | First visit only                          |
| DrawSVG / MorphSVG                                      | ≈ 2 KB / ≈ 10 KB | Near the viewport                         |
| Hero 3D chunk (three + R3F + portal)                    | ≈ 294 KB         | After load and idle, capable devices only |
| Blueprint volume (on top of the shared three/R3F chunk) | ≈ 2 KB           | Near the viewport, capable devices only   |

The 3D chunk is under the 320 KB budget, but most of it is fixed cost. R3F v10's legacy entry imports three as a namespace (`import * as THREE`), so all of three core is included, along with R3F's environment loaders.

## Verifying

- `npm run test:unit` covers the motion maths, the portal geometry and framing, the blueprint model and the reduced-motion gating (`tests/unit/motion`, `tests/unit/home`).
- In `npm run dev`, check `/` at 1440×900 and 390×844. Toggle **Reduce motion** in the footer: the canvas, Lenis, pins and transforms disappear immediately.
