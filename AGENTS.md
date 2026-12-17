# New Website — Landing Page

Full-screen 3D geospatial landing page with 320 extruded Dutch building footprints rendered in Three.js on a black background, with an animated (skippable) intro, typewriter subtitle/title overlays, a five-section nav (About, Projects, Topics, Skills, Contact) and a desktop and a compact (phone) layout. All text lives once, in `source/index.html`; JavaScript only animates it.

**Status**: live on GitHub Pages at `https://milojevicdupontnikola.github.io/`, served from the `new-website` branch. Phone-support work was done on the `phone-support` branch.

## File Structure

```
milojevicdupontnikola.github.io/
├── index.html                      # BUILT entry point (copy of source/dist/index.html)
├── assets/                         # BUILT output: index.js, index.css, font files (replaced wholesale on deploy)
├── imgs/                           # Deployed images (webp: profile, EUBUCCO, DBSM, RAF_1922, data_gaps, thesis; og.jpg preview)
├── footprints_centered.geojson     # 320 building footprints (EPSG:3035, centered, 2-decimal coords, compact JSON)
├── .nojekyll                       # Disables Jekyll on GitHub Pages
├── AGENTS.md                       # This file — project context
├── google22f79760268f6855.html     # Google Search Console verification (master)
├── docs/superpowers/               # Specs and plans for the phone-support work
└── source/                         # Vite dev project (all source files)
    ├── index.html                  # Dev entry point: ALL page text, head metadata, loads /src/main.js
    ├── vite.config.js              # Vite config (esnext target, stable asset filenames)
    ├── package.json                # predev/prebuild copy the geojson to public/; scripts dev/build/test
    ├── prepare_data.py             # Centers the raw GeoJSON, rounds coords, writes ../footprints_centered.geojson
    ├── footprints.geojson          # Raw source data (EPSG:3035, uncentered)
    ├── public/                     # Vite static dir: imgs/ (copy of root imgs/), footprints_centered.geojson (git-ignored copy)
    ├── src/
    │   ├── main.js                 # Scene, camera, intro, labels, hover/click/tap, sections, project mode, readout, drift
    │   ├── loadBuildings.js        # GeoJSON fetch, extrusion, glow, colors, target/extra detection by id
    │   ├── waveShader.js           # Vertex + fragment shader for the wave overlay (lens distortion bubble)
    │   ├── pixelReveal.js          # Canvas pixel-reveal of the Contact and project images
    │   ├── typewriter.js           # typeInto(): types an element's own text with a cursor (text stays in HTML)
    │   ├── panels.js               # createPanel(): open/close, [data-close], Esc, dialog role, focus in/out
    │   ├── layout.js               # isCompact(), COMPACT_QUERY, SIDE_SHEET_QUERY (mirrored in style.css)
    │   ├── cameraFit.js            # homeCamera() aspect-aware pose, fitExtent()
    │   ├── pick.js                 # nearestTarget(): tap picking within 40px
    │   ├── readout.js              # placeReadout(): positions the year readout inside the viewport
    │   ├── introState.js           # sessionStorage flag for the session skip
    │   ├── drift.js                # Pure idle-drift model (createDrift)
    │   ├── style.css               # All styling: desktop first, compact @media block, .no-js/.no-webgl plain page
    │   └── fonts/                  # noto-sans-math-arrow.woff2 (one-glyph subset) + README (OFL note)
    └── tests/                      # Vitest: cameraFit, drift, introState, layout, pick, readout, typewriter
```

## Branch Management

The website runs on the **`new-website`** branch. The `master` branch contains the old Jekyll site and is unused.

```sh
git checkout new-website
```

## Build & Deploy

Node 20. `npm test` needs Node >= 20.19 (Vitest 4).

```sh
cd source
npm test && npm run build
rm -rf ../assets && cp -r dist/assets ../assets
cp dist/index.html ../index.html
```

Only `assets/` and `index.html` at the root are replaced. `footprints_centered.geojson` and `imgs/` at the root are the canonical copies (Vite also copies `public/` into `dist/`; do not copy those over). Images exist in both `imgs/` (deployed) and `source/public/imgs/` (dev/build input); keep them in step. The site updates automatically on GitHub Pages after pushing `new-website`. All asset paths are root-absolute (`/assets/...`, `/imgs/...`), so the site must be served from the domain root. Check a build locally with `python3 -m http.server 4173` in the repo root.

### Absolute URLs (canonical, Open Graph)

`source/index.html` `<head>` has `canonical`, `og:url` and `og:image` as `https://milojevicdupontnikola.github.io/...`. When the custom domain arrives, change those three (search the file for `milojevicdupontnikola.github.io`), rebuild and redeploy. `og:image` is `/imgs/og.jpg` (1200x630, screenshot of the finished desktop state; retake it if the look changes). Also add a `CNAME` file then.

## Quick Dev

```sh
cd source
npm install
npm run dev      # Vite dev server at localhost:5173 (predev copies the geojson to public/)
npm test         # Vitest (pure modules)
```

`.claude/launch.json` defines the `site-dev` configuration for the same server.

## Layouts

Desktop is the original design. **Compact** (phones, portrait, short landscape) is `isCompact(w, h)`: `width < 768 || height > width || height < 500`, expressed as `COMPACT_QUERY` in `layout.js`, repeated verbatim in the `@media` query of `style.css` (a test checks they match) and read in `main.js` with `matchMedia`, so CSS and JS never disagree. `SIDE_SHEET_QUERY` (landscape and `max-height: 499.98px`) is the short-landscape sub-case.

Compact differences:
- Camera: `homeCamera({ aspect, fitHalfWidth })` returns the desktop pose `[0, 280, 540]` for aspect >= ~1.19; for narrower aspects it pulls back to fit the city width (`fitHalfWidth` is measured from the city box) and tilts the elevation from the desktop angle toward 55 degrees at aspect 0.5. `camera.setViewOffset` moves the city's screen centre to 42% of the viewport height (`COMPACT_CITY_CENTRE`); raycasting stays exact because the offset is in the projection.
- Sections (About, Contact, Skills, Topics) open as full-screen sheets; the city does not slide.
- Project mode uses a bottom sheet (side sheet in short landscape) and a camera direction `PROJ_DIR_COMPACT`; the top title is hidden and the tagline hidden in project mode.
- Resizing or rotating re-fits camera, open panels and project pose live.

## Navigation

- `<nav id="nav">` (About, Projects, Topics, Skills, Contact + `replay intro`) is real buttons, hidden until the intro finishes, `data-open` attributes name the section. It is the keyboard and screen-reader route; the 3D labels and canvas are `aria-hidden` and clicking the labelled buildings does the same.
- Sections: `about` (right panel, slides city left), `contact` (left panel with portrait), `skills` and `topics` (box-grid panels, plain headings), plus Projects.
- Panels are static HTML (`.side-panel`, `#project-bar`, `#info-panel`); `createPanel()` adds `role="dialog"`, `is-open`, Esc to close, focus into the panel on open and back to the opener on close. One mode at a time, blocked during transitions; `clickBlockUntil` ignores clicks for 350 ms after a panel finishes opening.

## Intro Animation (Event-Driven State Machine)

After 2.5s, the animation switches to an event-driven state machine (states 0–9) replacing rigid phase timing for all subsequent transitions.

| # | Phase | Trigger | What happens |
|---|-------|---------|-------------|
| 0 | SUB1_TYPING | 2.5s elapsed | First subtitle types at 30ms/char with terminal cursor |
| 1 | SUB1_HOLD | typing done | 2s hold |
| 2 | SUB2_TYPING | hold done | Second subtitle types (before wave, not during extrusion). |
| 3 | SUB2_HOLD | typing done | 2s hold |
| 4 | WAVE | hold done | GSAP-driven wave overlay: buildings start dark, wave bubble expands (1.8s, power4.in ease), revealing colored buildings behind. ShaderMaterial with lens distortion + linearToSRGB(). |
| 5 | EXTRUDE | wave done | Buildings extrude 0→1 over 1.5s (staggered 0–0.8s). No subtitle. |
| 6 | GLOW+SUB3 | 2s after extrude starts | Target buildings: instant highlight color + sine-wave pulsing. Third subtitle types. |
| 7 | SUB3_HOLD | typing done | 2s hold |
| 8 | TITLE | hold done | Title typewriter: line 1 at 30ms/char, line 2 at 25ms/char |
| 9 | DONE | 1s after title done | Labels visible, nav shown, hover/click/bounce enabled |

Full intro takes **~22s** from page load until clickable. Extrusion runs only during state 5, never repeats.

### Skip, session skip, replay

- `finishIntro()` (idempotent) jumps to the finished state: stops typewriters and the wave tween, sets colors, extrusion, glows, titles, shows labels/nav/project list and the replay button, hides the skip button, sets state 9 and `animDone`.
- A `[ skip ]` button (`#skip-intro`, shown from the start) and Esc call it.
- Seen once in this browser session (`sessionStorage` key `introSeen`, via `introState.js`) or `prefers-reduced-motion`: the page starts directly in the finished state with a fade-in (`is-fading-in`). Storage that throws is tolerated.
- `replay intro` button in the nav clears the flag and reloads.
- A `#loading` line shows while the geojson loads.

### Wave Overlay

- Renders buildings in dark state on an overlay render target, then reveals via a GSAP-animated bubble (round lens distortion, `radius` 0→1.6, `origin` at screen center)
- Custom `ShaderMaterial` with `getCoverUV`, `getLensDistortion` and `linearToSRGB()` (Three.js r170 doesn't auto-encode custom ShaderMaterial)
- Render targets sized with `renderer.getDrawingBufferSize()` (physical pixels)
- While `overlayActive`, only the overlay renders (skips main scene)

## Subtitles and Title

Three subtitle lines type at the top right (right-aligned, 30ms/char; centered in compact), each held 2s, then fade away:
1. `Where sensing our environment produced digital representations...`
2. `...using AI critically to enhance sense-making capabilities...`
3. `...to target action on socio-environmental challenges.`

Title overlay (fixed, centered, monospace bold): top `Nikola Milojevic-Dupont – Scientific Consulting`, bottom `Geospatial Data + AI  →  Climate + Cities`. All of it is HTML (`.title-line.typed`, `#subtitle [data-sub]`); `typeInto()` types the element's own text, with a blinking █ cursor. The arrow is `<span class="arrow">` in the self-hosted Noto Sans Math subset (see Fonts).

## Target Buildings

Targets are found by feature id in `loadBuildings.js`; each gets a label, a highlight color and pulsing neon glow.

| Label | Glow color |
|-------|------------|
| About | warm orange `#ff8800` |
| Projects | blue `#6688ff` |
| Contact | `#ee6677` |
| TOPICS | `#aa66cc` |
| SKILLS | `#44cccc` |

Project extras (only labelled/clickable in project mode, ids in `PROJECT_EXTRA_IDS`): EUBUCCO `#44dd88`, DBSM `#8844dd`, AI Climate Institute `#dd8844`, CCAI's Data Gaps `#44aadd`, Academic Research `#dd6677`.

## Key Technical Details

- **Node 20**, **Three.js 0.170.0**, **Vite 5.4**, **GSAP**, **Vitest 4** (dev)
- **Camera**: perspective 45°; home pose from `homeCamera()` (desktop `(0, 280, 540)`), looking at origin
- **Buildings**: ExtrudeGeometry with `rotation.x = -PI/2` (northing → -Z); heights: top 15% by area 20–25m, rest 10–15m, randomized with `Math.random()` per load
- **Colors**: year range 1630–2009 through a navy → teal → amber ramp; saturation 1.8× for targets/extras, 0.75× otherwise
- **Edges**: shared white `LineBasicMaterial`, fades in at 0.8–2.3s
- **Glow**: 3 additive layers per glowing building (scales 1.008/1.02/1.04), sine pulsing
- **Container group**: scene slides/scales via `container` for About-like sections (desktop)
- **Hover (mouse only)**: glow ×1.8, fill 40% toward white, pointer cursor. Touch has no hover; a tap picks the nearest target within 40px (`pick.js`).
- **Bounce**: main labels `sin(elapsed * 1.5 + centroid.x) * 4`; extras `sin(elapsed * 1.5) * 2`
- **Layering**: canvas base; CSS2D labels z-index 10; title/subtitle 20; side panels 25; project info 30
- **CSS2DRenderer**: `pointer-events: none`; labels monospace uppercase white with black stroke

## Construction-Year Readout

Hovering (mouse) or tapping (touch, shown 2.5s) an ordinary building shows `built <year>` in `#year-readout`, placed above the point by `placeReadout()` and kept inside the viewport. Hidden when the scene starts moving.

## Idle Drift

After 4s without input (`pointermove`, `pointerdown`, `keydown`, `wheel`, `touchstart`) and only while the finished scene is at rest (no panel, no animation, not reduced motion), the camera orbits the look-at point about the vertical axis by `sin(t * 0.1) * 3°`, easing in over 2s; input eases it back over 0.6s. Model in `drift.js` (pure, tested). A gap between frames > 0.5s (hidden tab) counts as activity, so the drift restarts from zero instead of jumping. `home` is never modified; `stopDrift()` snaps the camera back to it.

## About / Contact / Skills / Topics Panels

- Desktop: city slides (About: x -200, scale 0.8; Contact: +120; Topics: +200; Skills: -200) over 1.2s easeInOutQuad while the panel slides in; title/labels fade. After 900ms the heading types (About, Contact); body text fades in after; Skills/Topics have a static heading and only the close button fades in.
- Compact: full-screen sheet, no slide.
- Close via `[ close ]` or Esc reverses everything. The Contact photo and project images appear with a pixel reveal (`pixelReveal.js`).
- Body text is monospace 14px (`--body-size`), line-height 1.7; About bullets (`.about-expertise`) bold.

## Project Mode

**Trigger**: PROJECTS building, nav button, or label, after the intro.

- Camera frames the combined box of Projects + the five project buildings from `PROJ_DIR` (-200, 320, 450 normalized; `PROJ_DIR_COMPACT` in compact) over 1s easeInOutQuad. "Recent Projects" heading types; `#project-bar` has a button per project (`.project-list`, same effect as clicking the building) and `[ close ]`. Esc closes (an open info panel first).
- Selecting a project opens `#info-panel article[data-project=...]`: an `.info-card` (heading typewriter, body, `[ close ]`) with an `.info-figure` image (pixel reveal). Desktop: card next to the building in screen space, image beside it (`data-image-side="left"` flips); compact: bottom sheet (side sheet in short landscape). Switching projects closes the current one and opens the new one.
- Five projects: EUBUCCO, DBSM, AI Climate Institute, CCAI's Data Gaps, Academic Research (links open in a new tab with `rel="noopener"`).
- Extra labels and clickability exist only in project mode.

## Fallback Page

`<html class="no-js">` is removed by an inline script. Without JavaScript, or if WebGL or the geojson fails (`main.js` adds `no-webgl`, removes `#loading`, stops), `style.css` shows the same HTML as a plain scrolling page (every section, project and image visible, no canvas, nav or close buttons).

## Accessibility

Real headings and buttons, `aria-label`s on sections, panels as dialogs with focus management, visible `:focus-visible` outlines, canvas/labels `aria-hidden`, `lang="en"`, image alt texts, `prefers-reduced-motion` skips the intro and drift.

## Fonts

IBM Plex Mono 400/700 from `@fontsource/ibm-plex-mono` (bundled by Vite, no third-party requests). Plex's latin subset lacks U+2192, so the tagline arrow uses `src/fonts/noto-sans-math-arrow.woff2`, a subset of Noto Sans Math (OFL) containing only that glyph, declared in `style.css` with `unicode-range: U+2192`, `font-display: block`. Nothing is loaded from Google. To regenerate: `pyftsubset <noto-sans-math-latin-400-normal.woff2> --unicodes=U+2192 --flavor=woff2 --output-file=src/fonts/noto-sans-math-arrow.woff2`.

## Head Metadata

`description`, `theme-color #000000`, `canonical`, Open Graph (`og:type/title/description/url/image`) and `twitter:card=summary_large_image` are in `source/index.html`; viewport has `viewport-fit=cover` (the CSS uses `env(safe-area-inset-*)`).

## GeoJSON Data

- Source: 320 Dutch building footprints from EUBUCCO (EPSG:3035). Each feature has `id` (string) and `year` (1630–2009) in `properties` (other columns present but unused).
- `prepare_data.py` (run in `source/`, needs geopandas) centers the raw file, rounds coordinates to 2 decimals (1 cm) and writes compact JSON to the repo-root `footprints_centered.geojson` (~625 KB; the unrounded pretty-printed version was ~1.7 MB).
- Single canonical file at the repo root; copied to `source/public/` (git-ignored) by `predev`/`prebuild`.

## Tests

`cd source && npm test` (Vitest, pure modules): `cameraFit` (home pose, fitExtent), `drift`, `introState`, `layout` (including that `COMPACT_QUERY` equals the CSS query), `pick`, `readout`, `typewriter`. Rendering, panels and animation are checked by hand in the browser (375×812, 768×1024, 1280×800).

## Build Config

- `vite.config.js`: `build.target: 'esnext'`, stable names `assets/index.js`, `assets/[name][extname]` (CSS and font files are emitted to `assets/` too)
- `package.json`: `predev`/`prebuild` copy the geojson to `public/`
