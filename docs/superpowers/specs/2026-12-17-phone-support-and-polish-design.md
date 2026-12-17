# Phone support and web-practice polish — design

Date: 2026-12-17. Status: awaiting approval.

## Intent

The landing page (3D city, `source/src/main.js`) is the public face of a freelance
scientific-consulting practice. Today it only works on a wide screen with a mouse.
A potential client opening it on a phone sees a cropped city, clipped text and
nothing that reacts to a tap. The site should give phone visitors the same
"explore the city" experience, and along the way fix the things that make it
fragile or invisible (search engines, keyboards, slow connections).

## Goals

1. Phones and tablets, portrait and landscape: whole city visible, every section
   reachable by tapping, all text readable without zooming.
2. Desktop looks and behaves as it does now, except where listed below.
3. The site's text exists as real HTML, so search engines, link previews, screen
   readers and keyboards can use it.
4. Nothing is clipped or overlapping at any width from 320px to ultrawide.

## Non-goals

- No redesign of the intro sequence, colours, glow or wave effect.
- No new content sections, no CMS, no framework. Stays Three.js + Vite + plain JS.
- No change of host (GitHub Pages, `new-website` branch).

## Anti-goals

- A phone version that is a plain text page with the city as decoration
  (options B and C, rejected).
- A desktop regression: the existing desktop composition must stay recognisable.
- Duplicated content (one copy for people, one hidden copy for Google).

## Approaches considered

- **A. Same 3D city, adapted — chosen by Nikola.** Camera reframes for tall
  screens, taps open buildings, panels become full-screen sheets, plus a text menu.
  Keeps what is distinctive; most work.
- **B. Separate simple phone page.** Robust and quick, loses the identity.
- **C. City as non-interactive header above a scrolling page.** Readable, but the
  exploration idea is gone on phones.

## Design

Everything below is my proposal unless marked "(Nikola)".

### 1. Structure: content in HTML, styling in CSS

- Move all text (title, tagline, subtitles, About, Contact, Skills, Topics, the
  five project descriptions and links) out of JS strings into `source/index.html`
  as semantic elements (`<header>`, `<nav>`, `<section>` per panel, `<h1>`/`<h2>`,
  `<p>`, `<ul>`, `<a>`, `<img alt>`). JS finds these elements and animates them;
  it no longer creates them. Typewriter effects read the text from the element.
  The text is in the HTML once, hidden with CSS (opacity/visibility) until its
  animation reveals it; that is not "duplicated content". Only headings, title,
  tagline and subtitles are typed; body text fades in as today, so links and
  line breaks in the project descriptions (currently HTML strings in `infoData`)
  move over as ordinary markup and never pass through the typewriter.
- Move all inline `style.cssText` into one stylesheet `source/src/style.css`.
  Responsive behaviour is done with CSS (media queries, `clamp()`, `dvh`,
  `env(safe-area-inset-*)`), not with JS width checks, wherever possible.
- One layout switch, "compact": viewport width < 768px **or** portrait
  orientation **or** viewport height < 500px (landscape phones). Portrait
  tablets and tall, narrow desktop windows therefore get the compact layout;
  that is intended. "Desktop unchanged" refers to landscape viewports at least
  768px wide and 500px tall. Exposed to JS via `matchMedia` for the few things CSS cannot do
  (camera, panel placement logic).
- `<head>`: meta description, Open Graph/Twitter tags with a preview image
  (`imgs/og.jpg`, 1200×630, a screenshot of the finished city with the title,
  captured from the browser this round and committed), `theme-color` black,
  `viewport-fit=cover`. Absolute URLs in these tags and the canonical URL use
  `https://milojevicdupontnikola.github.io/` for now, from one constant, and are
  switched when the domain is known.
- `<noscript>` and a WebGL-failure path: the same HTML content shown as a plain
  readable page on black.

### 2. Camera framing

- Compute the city's bounding box once. "Home" camera position is derived from it
  instead of the fixed `(0, 280, 540)`: on wide screens it resolves to the current
  view; on narrow aspect ratios the camera pulls back until the full width fits
  with a margin, and tilts steeper (more top-down) so the city fills more of a
  tall screen rather than a thin band.
- Home position is recomputed on resize/orientation change, and used wherever
  `(0, 280, 540)` is hard-coded today (closing project mode).
- Compact layout: the city sits in the upper-middle of the screen, leaving room
  for the tagline and menu below.

### 3. Input: tap, mouse, keyboard

- Clicking/tapping raycasts from the event's own coordinates; it no longer
  depends on a previous hover. Hover highlight remains for mice only.
- On touch, if the tap misses every building, the nearest target building whose
  on-screen centre is within ~40px is chosen.
- A real `<nav>` of `<button>`s — About · Projects · Topics · Skills · Contact —
  fades in when the intro ends. Compact: wrapped row near the bottom, above the
  tagline, ≥44px tap height. Desktop (Nikola: no visible menu on large
  screens): the same buttons exist but are invisible; they appear only while
  someone is navigating with the Tab key, and screen readers can always reach
  them. Mouse users see the city exactly as today. The same applies to the
  project-names row and `replay intro` in project mode / at the end of the row.
  Buttons call the same open functions as the buildings.
- In project mode the menu row is replaced by the five project names (EUBUCCO,
  DBSM, AI Climate Institute, CCAI's Data Gaps, Academic Research — each is its
  own building next to the Projects building, see `PROJECT_EXTRA_IDS` in
  `loadBuildings.js`), which open the same info panels as tapping the buildings.
  The five buildings sit close together, so on phones this row is the dependable
  route; tapping a building still works, and the nearest-centre rule decides
  ambiguous taps.
- All `[ close ]` controls become `<button>`s. Esc closes the open panel.
  Opening a panel moves keyboard focus into it; closing returns it. Visible
  focus outlines. Panels get `role="dialog"` and a label. The canvas is
  `aria-hidden`.

### 4. Panels

- Desktop: unchanged side panels, but body text minimum 13px (today it can
  shrink to 10px) and panel width `clamp(360px, 44%, 640px)`.
- Compact: About, Contact, Skills, Topics open as a full-screen sheet sliding up
  over the city (black, slightly translucent so the glow shows through faintly),
  15–16px body text, scrollable, close button pinned top-right. The city does not
  slide sideways or shrink in compact.
- Project mode, compact: camera zooms to the project buildings, framed in the
  top ~45% of the screen. A project's info opens as a bottom sheet over the lower
  ~55%, so its building stays visible. The project image sits inside the sheet,
  in the text flow, at 100% width — not as a separate fixed-pixel box.
- Project images on desktop: widths become `min(<current px>, 40vw)` so they
  cannot overflow smaller laptops.
- Skills/Topics boxes lose the pointer cursor and hover highlight, since they
  do nothing when clicked.

### 5. Intro

- Sequence and timings unchanged.
- Title, tagline and subtitles wrap instead of being forced onto one line. To
  stop wrapped lines jumping while typing, the full text is laid out invisibly
  and revealed character by character. Compact: subtitles centred near the top,
  title at top, tagline at bottom.
- A `skip` button (bottom-right, real button; Esc also works) jumps straight to
  the finished state: buildings extruded and coloured, glows on, title shown,
  labels and menu active. Implemented as one `finishIntro()` function, also used
  below.
- Visitors with "reduce motion" set in their system start in the finished state.
- **My call, please confirm:** a visitor who has already seen the intro in the
  current tab session (`sessionStorage`; e.g. reloads, or comes back from a
  project link) starts in the finished state with a short fade-in. A new tab or
  a later visit plays the full intro again. A small `replay intro` control sits
  at the end of the menu row.

### 6. Loading and weight

- A minimal "loading" line with the blinking cursor is in the HTML and removed
  when the buildings are ready, instead of a silent black screen.
- Round GeoJSON coordinates to centimetres in `prepare_data.py` (expected to cut
  the 1.7MB file by more than half with no visible change; verify by eye).
- If the data fails to load, show the plain-content fallback from section 1.

### 7. Typeface and third parties

- Replace generic `monospace` (differs per device: Courier on iPhones, Menlo on
  Macs, DejaVu on Linux) with one self-hosted monospace typeface, **IBM Plex
  Mono** (open licence), via the `@fontsource/ibm-plex-mono` npm package.
- The tagline arrow: use IBM Plex Mono's own → if it looks right at title size;
  otherwise self-host Noto Sans Math (`@fontsource/noto-sans-math`). Either way
  drop the Google Fonts `<link>`.
  Loading fonts from Google's servers sends visitor IPs to Google without
  consent, which has drawn legal warnings for German site owners.

### 8. Small creative additions (this round)

- Hovering (mouse) or tapping (touch) any ordinary building shows a small
  readout "built 1887" near it — the colours already encode construction year,
  this makes the data legible.
- A very slow idle camera drift (a few degrees, eases back on interaction;
  disabled under "reduce motion") so the finished scene is not static.

Deferred to a later round, not built now: a year timeline you can drag to light
up the city by construction period; drag-to-orbit.

### 9. Housekeeping

- Remove the "website under construction" banner **(my call, please confirm)**.
- Build config: stable CSS filename (`assets/index.css`) alongside
  `assets/index.js`; deploy steps in `AGENTS.md` updated to copy it and the fonts.
- `AGENTS.md` brought up to date (Contact, Skills, Topics, three newer projects,
  the compact layout, skip, nav).
- `CNAME` file added when the domain is known (Nikola to supply).

## Constraints

- Three.js 0.170, Vite 5, Node 20, no new runtime dependencies beyond the font
  package.
- Deployed output is committed at repo root (`index.html`, `assets/`), paths are
  root-absolute; this keeps working on a custom apex domain.
- Never commit or push without Nikola asking.

## Left to the builder

- How `main.js` is split up (it is 1,580 lines with four near-identical panels;
  a shared panel helper and separate modules for intro, panels, input and camera
  are welcome, as long as behaviour is preserved).
- Exact camera tilt/margins, sheet translucency, drift amplitude, nav styling —
  tuned by eye in the browser at 375×812, 812×375, 768×1024, 1280×800 and
  1920×1080.
- Typewriter reveal mechanics.

## Verification

Status: approved by Nikola on 2026-12-17.

Pure logic is built test-first with Vitest (dev dependency only): camera fit
maths, the compact-layout rule, nearest-target picking for taps, and the intro's
finished-state / session-skip logic. These live in small modules with no DOM or
WebGL dependency so they can be tested directly. Visual and animation behaviour
is not unit-tested. It is verified in the browser pane at the sizes above: intro plays and skips, every
section opens and closes via building, menu and keyboard, nothing clipped or
overlapping, no console errors, production build works from `dist/`. A check on
a real phone is Nikola's, after deploy or via the dev server on the local
network.

## Open points for Nikola

1. Session-skip of the intro (section 5) — yes/no.
2. Remove the construction banner (section 9) — yes/no.
3. Typeface: IBM Plex Mono, or another preference.
4. Legal pages: a German freelancer's commercial site normally needs an
   Impressum and a privacy notice. Not in scope unless you want it; you would
   supply the address details.
