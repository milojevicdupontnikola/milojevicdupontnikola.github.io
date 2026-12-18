# New Website — Landing Page

Full-screen 3D geospatial landing page with 320 extruded Dutch building footprints rendered in Three.js on a black background, with an animated (skippable) intro, typewriter subtitle/title overlays, a five-section nav (About, Projects, Topics, Skills, Contact) and a desktop and a compact (phone) layout. All text lives once, in `source/index.html`; JavaScript only animates it.

**Status**: live on GitHub Pages at `https://milojevic-dupont.com/`, served from the `new-website` branch. Phone-support work was done on the `phone-support` branch.

## File Structure

```
milojevicdupontnikola.github.io/
├── index.html                      # BUILT entry point (copy of source/dist/index.html)
├── assets/                         # BUILT output: index.js, index.css, Plex font files (replaced wholesale on deploy)
├── imgs/                           # Deployed images (webp: profile, EUBUCCO, DBSM, RAF_1922, data_gaps, thesis; og.jpg preview; favicon.svg, favicon-180.png)
├── footprints_centered.geojson     # 320 building footprints (EPSG:3035, centered, 2-decimal coords, compact JSON)
├── .nojekyll                       # Disables Jekyll on GitHub Pages
├── CNAME                           # Custom domain for GitHub Pages (milojevic-dupont.com)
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
    │   ├── main.js                 # Scene, camera, intro, labels, hover/click/tap, sections, project mode, drift
    │   ├── loadBuildings.js        # GeoJSON fetch, extrusion, glow, colors, target/extra detection by id
    │   ├── waveShader.js           # Vertex + fragment shader for the wave overlay (lens distortion bubble)
    │   ├── pixelReveal.js          # Pixel reveal (grid of DOM cells, GSAP) of the Contact and project images
    │   ├── typewriter.js           # typeInto(): types an element's own text with a cursor (text stays in HTML)
    │   ├── panels.js               # createPanel(): open/close, [data-close], Esc, dialog role, focus in/out
    │   ├── layout.js               # COMPACT_QUERY, SIDE_SHEET_QUERY (mirrored in style.css); isCompact() states the rule readably
    │   ├── cameraFit.js            # homeCamera() aspect-aware pose, fitExtent()
    │   ├── pick.js                 # nearestTarget(): tap picking within 40px
    │   ├── introState.js           # sessionStorage flag for the session skip
    │   ├── drift.js                # Pure idle-drift model (createDrift)
    │   ├── style.css               # All styling: desktop first, compact @media block, .no-js/.no-webgl plain page
    │   └── fonts/                  # noto-sans-math-arrow.woff2 (one-glyph subset) + README (OFL note)
    └── tests/                      # Vitest: cameraFit, css, drift, introState, layout, pick, typewriter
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

### Custom domain

The site is served at `https://milojevic-dupont.com/` (domain registered and DNS hosted at Cloudflare: four A records for `@` to GitHub Pages' `185.199.108-111.153` and a `www` CNAME to `milojevicdupontnikola.github.io`, all "DNS only", never proxied, or GitHub cannot issue the certificate). The repo-root `CNAME` file holds the domain; `milojevicdupontnikola.github.io` redirects to it. `source/index.html` `<head>` has `canonical`, `og:url` and `og:image` as `https://milojevic-dupont.com/...` (three places to change if the domain ever changes). `og:image` is `/imgs/og.jpg` (1200x630, screenshot of the finished desktop state; retake it if the look changes).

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
- Camera: `homeCamera({ aspect, fitHalfWidth })` gives the starting pose (desktop `[0, 280, 540]` for aspect >= ~1.19; narrower aspects pull back and tilt the elevation from the desktop angle toward 55 degrees at aspect 0.5). In compact, `updateHome()` then moves the camera in or out until the projected building corners (`cityPoints`) fill `COMPACT_CITY_REGION` (3% side margins, between 14% and 86% of the height), and `camera.setViewOffset` centres them in it; raycasting stays exact because the offset is in the projection.
- Sections (About, Contact, Skills, Topics) open as full-screen sheets; the city does not slide.
- Project mode: only `[ close ]` at the bottom (the "Recent Projects" heading is kept for screen readers, the project names for the keyboard). `projectPose()` frames the row of five project buildings alone (`extrasBox`), close up and centred, from `PROJ_DIR_COMPACT`; opening a project moves them above the bottom sheet (left of the side sheet in short landscape) and closing moves them back (`reframeProject()`, 0.4s, `projectAnimDir = 2`). While a sheet is open only the open project's label shows. The top title and tagline are hidden in project mode.
- Resizing or rotating re-fits camera, open panels and project pose live.

## Navigation

- `<nav id="nav">` (About, Projects, Topics, Skills, Contact) is real buttons, hidden until the intro finishes, `data-open` attributes name the section. It is the keyboard and screen-reader route; the 3D labels and canvas are `aria-hidden`. Clicking a labelled building, or its label (labels are `pointer-events: auto` and clickable once visible), does the same.
- Visibility of the menu row: never shown to mouse or touch users, on any screen size (Nikola's decision: the buildings are the menu). It appears under the title only while keyboard focus is inside it, and screen readers always reach it. The project names in project mode follow the same rule, except on **touch screens in the desktop layout** (`@media (hover: none) and (pointer: coarse)` plus the complement of the compact query, e.g. a landscape tablet at 1180×820), where they show between "Recent Projects" and `[ close ]`. `#replay-intro` (`[ replay intro ]`, outside `#nav`) sits in the bottom-right corner on desktop (the `[ skip ]` spot and lettering, grey, white on hover) and small and grey under the tagline in compact (the tagline moves up 28px to make room); hidden while a section or project mode is open.
- While a section panel or project mode is open, `#nav` is `inert`. Keyboard activation of `[ skip ]` moves focus to the first menu button. Compact full-screen section sheets get `aria-modal="true"`; desktop side panels do not.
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

- `finishIntro()` (idempotent) jumps to the finished state: stops typewriters and the wave tween, disposes the wave render targets and overlay material/geometry, sets colors, extrusion, glows, titles, clears the subtitle line classes, shows labels/nav/project list and the replay button, hides the skip button, sets state 9 and `animDone`.
- A `[ skip ]` button (`#skip-intro`, shown from the start) and Esc call it.
- Seen once in this browser session (`sessionStorage` key `introSeen`, via `introState.js`) or `prefers-reduced-motion`: the page starts directly in the finished state with a fade-in (`is-fading-in`). Storage that throws is tolerated.
- The `[ replay intro ]` button clears the flag and reloads.
- A `#loading` line shows while the geojson loads.

### Wave Overlay

- Renders buildings in dark state on an overlay render target, then reveals via a GSAP-animated bubble (round lens distortion, `radius` 0→1.6, `origin` at screen center)
- Custom `ShaderMaterial` with `getCoverUV`, `getLensDistortion` and `linearToSRGB()` (Three.js r170 doesn't auto-encode custom ShaderMaterial)
- Render targets sized with `renderer.getDrawingBufferSize()` (physical pixels)
- While `overlayActive`, only the overlay renders (skips main scene)
- A resize during the wave ends it at once (as if its tween completed): resized targets no longer hold the snapshots

## Subtitles and Title

Three subtitle lines type at the top right (right-aligned, 30ms/char; centered in compact), each held 2s (in compact they sit at the top, where the title later types):
1. `Where sensing our environment produced digital representations...`
2. `...using AI critically to enhance sense-making capabilities...`
3. `...to target action on socio-environmental challenges.`

Title overlay (fixed, centered, monospace bold): top `Nikola Milojevic-Dupont – Scientific Consulting` (the dash is `<span class="title-dash">`; when the title wraps, `measureTitles()` sets `is-wrapped` and CSS turns the dash into the line break, so narrow screens show the two parts on two lines without it), bottom `Geospatial Data + AI  →  Climate + Cities`. All of it is HTML (`.title-line.typed`, `#subtitle [data-sub]`); `typeInto()` types the element's own text, with a blinking █ cursor. The arrow is `<span class="arrow">` in the self-hosted Noto Sans Math subset (see Fonts).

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
- **Bounce**: main labels `sin(elapsed * 1.5 + centroid.x) * 4`; extras `sin(elapsed * 1.5) * 2` (none under reduced motion)
- **Layering**: canvas base; CSS2D labels z-index 10; title/subtitle 20; side panels 25; project info 30
- **CSS2DRenderer**: the layer is `pointer-events: none`; the main labels are `pointer-events: auto` once visible (click opens their section, hover keeps the building hovered); project labels are not clickable. Labels are monospace uppercase white with black stroke
- **Touch CSS**: no text-size inflation, `overscroll-behavior: none` on the page (scrolling sheets use `contain`), no tap highlight / selection / callout on canvas and labels, `touch-action: manipulation` on canvas, labels and buttons. Pinch zoom is not disabled

## Idle Drift

After 4s without input (`pointermove`, `pointerdown`, `keydown`, `wheel`, `touchstart`) and only while the finished scene is at rest (no panel, no animation, not reduced motion), the camera orbits the look-at point about the vertical axis by `sin(t * 0.1) * 3°`, easing in over 2s; input eases it back over 0.6s. Model in `drift.js` (pure, tested). A gap between frames > 0.5s (hidden tab) counts as activity, so the drift restarts from zero instead of jumping. `home` is never modified; `stopDrift()` snaps the camera back to it.

## About / Contact / Skills / Topics Panels

- Desktop: city slides (About: x -200, scale 0.8; Contact: +120; Topics: +200; Skills: -200) over 1.2s easeInOutQuad while the panel slides in; title/labels fade. After 900ms the heading types (About, Contact); body text fades in after; Skills/Topics have a static heading and only the close button fades in.
- Compact: full-screen sheet, no slide.
- Close via `[ close ]` or Esc reverses everything. The Contact photo and project images appear with a pixel reveal (`pixelReveal.js`).
- Body text is monospace `clamp(13px, 1.1vw, 14px)` (`--body-size`; 15px in compact), line-height 1.7; About bullets (`.about-expertise`) bold.

## Project Mode

**Trigger**: PROJECTS building, nav button, or label, after the intro.

- Camera frames the combined box of Projects + the five project buildings from `PROJ_DIR` (-200, 320, 450 normalized; `PROJ_DIR_COMPACT` in compact) over 1s easeInOutQuad. "Recent Projects" heading types; `#project-bar` has a button per project (`.project-list`, same effect as clicking the building) and `[ close ]`. Esc closes (an open info panel first).
- Selecting a project opens `#info-panel article[data-project=...]`: an `.info-card` (`<h3>` heading typewriter under the "Recent Projects" `<h2>`, body, `[ close ]`) with an `.info-figure` image (pixel reveal). Desktop: card next to the building in screen space (computed on open, on resize and during the project camera move, not per frame), image beside it (`data-image-side="left"` flips). The desktop card takes the mouse (`pointer-events: auto`; the rest of `#info-panel` passes clicks to the canvas): the body text scrolls with the wheel between the fixed heading and `[ close ]`. Compact: bottom sheet (side sheet in short landscape). Switching projects closes the current one and opens the new one.
- Five projects: EUBUCCO, DBSM, AI Climate Institute, CCAI's Data Gaps, Academic Research (links open in a new tab with `rel="noopener"`).
- Extra labels and clickability exist only in project mode.

## Fallback Page

`<html class="no-js">` is removed by an inline classic script in `<head>`. Without JavaScript, or if WebGL or the geojson fails (`main.js` adds `no-webgl`, removes `#loading`, stops), `style.css` shows the same HTML as a plain scrolling page (every section, project and image visible, no canvas, nav or close buttons; `display: none !important` because three.js puts an inline display on its canvas).

The same inline script also adds `no-webgl` when the app cannot start at all: at once if the browser lacks module scripts (`!('noModule' in HTMLScriptElement.prototype)`), and from `error` (capture phase; for resource errors only when the target is a `<script>`, so failed images or fonts do not count) and `unhandledrejection` listeners, unless `window.__appReady` is set. `main.js` sets `window.__appReady = true` after the first `animate()` call returned; a later runtime error leaves the 3D page alone. This covers a module that fails to load or parse (e.g. no top-level await) and any throw before the first frame.

## Accessibility

Real headings and buttons, `aria-label`s on sections (and `aria-label="Skip intro"` on `[ skip ]`), panels as dialogs with focus management, visible `:focus-visible` outlines, canvas/labels `aria-hidden`, `lang="en"`, image alt texts.

**Reduced motion** (`prefers-reduced-motion: reduce`, one `motionQuery` in `main.js`, read live): the intro and the idle drift are skipped; labels do not bounce and glows do not pulse (static values); section slides and the project camera move take no time; section, project-bar and project headings appear without typing; images appear without the pixel reveal; `replay intro` is hidden (CSS).

## Fonts

IBM Plex Mono 400/700 from `@fontsource/ibm-plex-mono` (bundled by Vite, no third-party requests). Plex's latin subset lacks U+2192, so the tagline arrow uses `src/fonts/noto-sans-math-arrow.woff2`, a subset of Noto Sans Math (OFL) containing only that glyph, declared in `style.css` with `unicode-range: U+2192`, `font-display: block`. It is small enough that Vite inlines it into `assets/index.css` as a data URL (it is not emitted to `assets/`). Nothing is loaded from Google. To regenerate: `pyftsubset <noto-sans-math-latin-400-normal.woff2> --unicodes=U+2192 --flavor=woff2 --output-file=src/fonts/noto-sans-math-arrow.woff2`.

## Head Metadata

`<title>` `Nikola Milojevic-Dupont – Scientific Consulting`, `description`, `theme-color #000000`, the favicon `/imgs/favicon.svg` (hand-drawn U-shaped building in three oranges on a transparent background, traced from a satellite crop Nikola chose) plus `apple-touch-icon` `/imgs/favicon-180.png` (same shape on black, since phones drop transparency), `canonical`, Open Graph (`og:type/title/description/url/image`, `og:image:width/height/alt`) and `twitter:card=summary_large_image` are in `source/index.html`; viewport has `viewport-fit=cover` (the CSS uses `env(safe-area-inset-*)`). Every `dvh` declaration in `style.css` is preceded by the same declaration in `vh` for browsers without `dvh` (a test checks it).

## GeoJSON Data

- Source: 320 Dutch building footprints from EUBUCCO (EPSG:3035). Each feature has only `id` (string) and `year` (1630–2009) in `properties`.
- `prepare_data.py` (run in `source/`, needs geopandas) keeps only `id`, `year` and the geometry, centers the raw file, rounds coordinates to 2 decimals (1 cm) and writes compact JSON to the repo-root `footprints_centered.geojson` (~605 KB; the unrounded pretty-printed version was ~1.7 MB).
- Single canonical file at the repo root; copied to `source/public/` (git-ignored) by `predev`/`prebuild`.

## Tests

`cd source && npm test` (Vitest, pure modules): `cameraFit` (home pose, fitExtent), `css` (vh fallback before every dvh), `drift`, `introState`, `layout` (including that `COMPACT_QUERY` equals the CSS query), `pick`, `typewriter`. Rendering, panels and animation are checked by hand in the browser (375×812, 768×1024, 1280×800).

## Build Config

- `vite.config.js`: `build.target: 'esnext'`, stable names `assets/index.js`, `assets/[name][extname]` (CSS and the Plex font files are emitted to `assets/` too; the arrow subset is inlined into the CSS)
- `package.json`: `predev`/`prebuild` copy the geojson to `public/`
