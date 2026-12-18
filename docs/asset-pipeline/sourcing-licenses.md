# Sourcing and licences

`npm run asset:source` downloads the sources listed in `assets/materials/sources.json`. Every source must be **CC0-1.0**: Poly Haven and ambientCG publish everything under CC0.

| Output                               | Contents                                                                                                                               |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `assets/source/textures/<material>/` | `baseColor.jpg` (sRGB), `normal.jpg` (OpenGL / glTF convention) and `orm.jpg` (R = occlusion, G = roughness, B = metalness), all at 2K |
| `assets/source/hdri/<preset>/`       | `2k.hdr` for the Cycles posters and `1k.hdr` for runtime image-based lighting                                                          |
| `assets/source/LICENSES.json`        | Provider, asset page, licence URL, how the licence was verified, retrieval date, download URLs, and the SHA-256 of every stored file   |

## Metals

`brushed-brass` and `bronze` intentionally have **no base-colour map**. Their colour is the library's `pbr.color` (metallic F0 tint), and they reuse a brushed-metal normal map and ORM map (ambientCG Metal009) with metalness 1 packed into the blue channel.

## Calibration

Downloaded maps rarely match the library's intent. For example, a polished travertine roughness map averages about 0.04 while the library specifies honed travertine at 0.62. `automation/src/sourcing/calibrate.ts` shifts each map's mean while keeping its detail:

- **Base colour:** mean × `pbr.color` ≈ `swatch` (computed in linear light).
- **ORM green:** mean roughness = `pbr.roughness`. Blue is set to the metalness.

Calibration runs as part of `asset:source` and is idempotent. Each calibrated record in `LICENSES.json` notes the step in its `derivation` field, and the recorded hashes are of the calibrated files.

## Storage

`assets/source/**`, `*.hdr`, `*.blend` and `assets/renders/**` go through Git LFS. Run `npm run lfs:budget` before committing large files. `studio.blend` stays small because it is saved compressed and references the textures externally.
