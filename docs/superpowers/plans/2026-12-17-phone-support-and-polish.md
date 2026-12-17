# Phone Support and Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the 3D city landing page fully usable on phones and tablets, put its content in real HTML, and fix loading, accessibility and typography, without changing the desktop composition.

**Architecture:** Content moves from JS strings into `source/index.html`; styling moves from inline `cssText` into `source/src/style.css` with a single "compact" layout switch. Decisions that are pure logic (layout rule, camera fit, tap picking, intro skip, typewriter split) live in small DOM-free modules built test-first; `main.js` shrinks to wiring those to Three.js and the DOM.

**Tech Stack:** Three.js 0.170, Vite 5, GSAP 3, plain ES modules, Vitest (dev only), `@fontsource/ibm-plex-mono`.

**Spec:** `docs/superpowers/specs/2026-12-17-phone-support-and-polish-design.md`

## Global Constraints

- Node 20, Three.js 0.170, Vite 5. No new runtime dependency other than the font package(s).
- Work on a local branch `phone-support` cut from `new-website`. Commit per task. Never push.
- "Compact" = viewport width < 768px OR height > width OR height < 500px. Everything else is "desktop".
- Desktop (landscape, ≥768 wide, ≥500 tall) must look and behave as today except: body text min 13px, panel width `clamp(360px, 44%, 640px)`, project image width `min(<current px>, 40vw)`, no pointer/hover on Skills/Topics boxes, no construction banner, skip button, year readout, idle drift, Plex Mono.
- No visible menu on desktop; nav buttons are visible there only on keyboard focus.
- Intro sequence and timings unchanged (see `AGENTS.md` state table).
- Text exists once, in HTML. No hidden duplicate copies.
- No request to third-party hosts at runtime (drop Google Fonts link).
- Absolute URLs (canonical, OG) come from one constant, `https://milojevicdupontnikola.github.io/`.
- Deployed output is committed at repo root; all asset paths root-absolute.
- All commands run from `source/` unless stated.

## Review Focus

1. **Skip pressed mid-typing or mid-wave:** no timer or tween keeps writing text or changing colours after the finished state is applied. (Task 3)
2. **Rotate/resize while a panel or project mode is open:** panel, camera and city end in the correct state for the new layout; nothing stuck off-screen or half-slid. (Tasks 4, 5)
3. **`sessionStorage` unavailable (private mode):** intro plays normally, no exception. (Task 1 test)
4. **One tap, two effects:** a tap that opens a sheet must not also hit the close button or a building underneath the sheet; taps during a transition are ignored. (Task 5)
5. **Data or WebGL failure:** the HTML content is shown as a readable page instead of a black screen. (Task 3)

---

## File Structure

| File | Responsibility |
|---|---|
| `source/index.html` | All content as semantic HTML; head metadata; loading line; noscript |
| `source/src/style.css` | All styling; compact/desktop rules; font-face imports |
| `source/src/layout.js` | `isCompact` rule (pure) + `matchMedia`-free helper |
| `source/src/cameraFit.js` | Home camera position for an aspect ratio (pure) |
| `source/src/pick.js` | Nearest target to a tap point (pure) |
| `source/src/introState.js` | Session-skip decision and marker (pure, storage injected) |
| `source/src/typewriter.js` | Wrap-safe typewriter on an existing element |
| `source/src/panels.js` | Shared open/close/focus behaviour for the four side panels and the info panel |
| `source/src/main.js` | Scene, intro state machine, wiring |
| `source/src/loadBuildings.js` | + `year` on each building record |
| `source/tests/*.test.js` | Vitest tests for the pure modules |

---

### Task 1: Pure logic modules, test-first

**Files:**
- Create: `source/src/layout.js`, `source/src/cameraFit.js`, `source/src/pick.js`, `source/src/introState.js`, `source/src/typewriter.js` (only `splitAt` in this task)
- Test: `source/tests/layout.test.js`, `cameraFit.test.js`, `pick.test.js`, `introState.test.js`, `typewriter.test.js`
- Modify: `source/package.json` (devDependency `vitest`, script `"test": "vitest run"`)

**Interfaces — Produces:**
- `isCompact(width: number, height: number): boolean`
- `homeCamera({ aspect: number, fitHalfWidth: number }): { position: [number, number, number], lookAt: [0, 0, 0] }`
- `nearestTarget(tap: {x, y}, candidates: Array<{id: string, x: number, y: number}>, maxDist = 40): string | null`
- `shouldSkipIntro({ storage, reducedMotion: boolean }): boolean`, `markIntroSeen(storage): void` (key `"introSeen"`, value `"1"`)
- `splitAt(text: string, n: number): { typed: string, rest: string }`

- [ ] **Step 1: Branch and install Vitest**

```bash
git checkout -b phone-support
cd source && npm install -D vitest
```

- [ ] **Step 2: Write failing tests**

```js
// layout.test.js
test.each([
  [375, 812, true], [812, 375, true], [768, 1024, true], [767, 600, true],
  [1280, 800, false], [1024, 768, false], [1920, 1080, false], [768, 500, false],
])('isCompact(%i,%i) = %s', (w, h, want) => expect(isCompact(w, h)).toBe(want))

// cameraFit.test.js
test('wide screens get the existing desktop camera exactly', () => {
  expect(homeCamera({ aspect: 16 / 9, fitHalfWidth: 250 }).position).toEqual([0, 280, 540])
  expect(homeCamera({ aspect: 1.0, fitHalfWidth: 250 }).position).toEqual([0, 280, 540])
})
test('portrait pulls back to fit width and tilts to 55 degrees', () => {
  const [x, y, z] = homeCamera({ aspect: 0.46, fitHalfWidth: 250 }).position
  expect(x).toBe(0); expect(y).toBeCloseTo(1074.8, 0); expect(z).toBeCloseTo(752.6, 0)
})
test('distance never shrinks below desktop', () => {
  const [, y, z] = homeCamera({ aspect: 3, fitHalfWidth: 10 }).position
  expect(Math.hypot(y, z)).toBeCloseTo(Math.hypot(280, 540), 5)
})

// pick.test.js
const c = [{ id: 'a', x: 100, y: 100 }, { id: 'b', x: 130, y: 100 }]
test('picks nearest within range', () => expect(nearestTarget({ x: 120, y: 100 }, c)).toBe('b'))
test('null when all are beyond maxDist', () => expect(nearestTarget({ x: 300, y: 300 }, c)).toBeNull())
test('exactly maxDist counts', () => expect(nearestTarget({ x: 60, y: 100 }, c)).toBe('a'))
test('empty list', () => expect(nearestTarget({ x: 0, y: 0 }, [])).toBeNull())

// introState.test.js
const mem = () => { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v } } }
const broken = { getItem() { throw new Error('denied') }, setItem() { throw new Error('denied') } }
test('first visit plays', () => expect(shouldSkipIntro({ storage: mem(), reducedMotion: false })).toBe(false))
test('seen in this session skips', () => { const s = mem(); markIntroSeen(s); expect(shouldSkipIntro({ storage: s, reducedMotion: false })).toBe(true) })
test('reduced motion skips', () => expect(shouldSkipIntro({ storage: mem(), reducedMotion: true })).toBe(true))
test('broken storage plays and does not throw', () => {
  expect(shouldSkipIntro({ storage: broken, reducedMotion: false })).toBe(false)
  expect(() => markIntroSeen(broken)).not.toThrow()
})

// typewriter.test.js
test('splitAt', () => {
  expect(splitAt('hello', 2)).toEqual({ typed: 'he', rest: 'llo' })
  expect(splitAt('hello', 0)).toEqual({ typed: '', rest: 'hello' })
  expect(splitAt('hello', 99)).toEqual({ typed: 'hello', rest: '' })
})
```

- [ ] **Step 3: Run `npm test`** — expected: all fail (modules missing).

- [ ] **Step 4: Implement the five functions.** `homeCamera` is the only one the tests do not fully determine:

```
BASE = [0, 280, 540]; baseDist = hypot(280, 540); baseElev = atan2(280, 540)
tanH = tan(22.5°) * aspect
dist = max(baseDist, fitHalfWidth / tanH)
elev = aspect >= 1 ? baseElev : lerp(baseElev, 55°, clamp((1 - aspect) / 0.5, 0, 1))
if dist == baseDist and elev == baseElev: return BASE exactly
position = [0, dist * sin(elev), dist * cos(elev)]
```

- [ ] **Step 5: Run `npm test`** — expected: all pass.
- [ ] **Step 6: Commit** — `git commit -m "feat: pure layout, camera-fit, pick, intro-state helpers with tests"`

---

### Task 2: Content into HTML, styling into CSS, desktop parity

Deliverable: desktop looks and behaves as before, but `main.js` creates no text content and sets no `cssText`.

**Files:**
- Modify: `source/index.html`, `source/src/main.js`, `source/vite.config.js`, `source/package.json`
- Create: `source/src/style.css`, `source/src/panels.js`, `source/src/typewriter.js` (add `typeInto`)

**Interfaces — Produces:**
- HTML ids: `#title-top`, `#title-bottom`, `#subtitle` (three `<p data-sub>` children), `#nav` (buttons with `data-open="about|projects|topics|skills|contact"`), `#panel-about`, `#panel-contact`, `#panel-skills`, `#panel-topics`, `#project-bar` (heading + close + buttons `data-project="<label>"`), `#info-panel` with one `<article data-project="<label>">` per project (heading, body, `<img>`), `#skip-intro`, `#replay-intro`, `#loading`, `#year-readout`.
- Project labels are exactly: `EUBUCCO`, `DBSM`, `AI Climate Institute`, `CCAI's Data Gaps`, `Academic Research`.
- `typeInto(el: HTMLElement, { msPerChar: number, onDone?: () => void }): () => void` — types the element's existing text in place (typed span + blinking `█` cursor + `visibility:hidden` remainder, so wrapped lines never reflow); returns a cancel function that leaves the full text shown and no cursor.
- `createPanel(el: HTMLElement, { side: 'left'|'right', onClosed?: () => void }): { open(), close(), isOpen(): boolean, el }` — handles close button, Esc, focus in/out, `role="dialog"`. Scene slide/scale stays in `main.js`.
- CSS: class `is-compact` on `<html>` is NOT used; compact rules use the media query `(max-width: 767.98px), (orientation: portrait), (max-height: 499.98px)`. JS reads the same condition through `isCompact(innerWidth, innerHeight)`.

- [ ] **Step 1: Install font, set stable asset names**

`npm install @fontsource/ibm-plex-mono`. In `vite.config.js` add `assetFileNames: 'assets/[name][extname]'`. In `style.css` import only `@fontsource/ibm-plex-mono/latin-400.css` and `latin-700.css`; font stack `'IBM Plex Mono', ui-monospace, monospace`. Remove the Google Fonts `<link>`. Check Plex's `→` at title size; if it looks wrong, add `@fontsource/noto-sans-math` and keep the arrow span.

- [ ] **Step 2: Write `index.html` content.** Copy every string verbatim from `main.js` (`TITLE_LINE1/2`, `SUBTITLES`, `bodyParagraphs`, contact line, `skillNames`, `topicNames`, `infoData`, `extraImages` srcs, heading words `About`, `Contact`, `SKILLS`, `TOPICS`, `Recent Projects`). Title is the `<h1>`; panel headings `<h2>`; About bullets become a `<ul>`; Skills/Topics grids become `<ul>`; all `[ close ]` are `<button type="button">`; external links keep `target="_blank"` and gain `rel="noopener"`; images get descriptive `alt`. Add `<canvas>`-independent `<noscript><style>` that makes content visible and scrollable. Do not include the construction banner.

- [ ] **Step 3: Write `style.css`** reproducing today's desktop rules from each `cssText` block, with the Global Constraints' desktop exceptions. Use `100dvh`, `env(safe-area-inset-*)`. Compact rules are added in Task 5; in this task compact may look wrong.

- [ ] **Step 4: Rewire `main.js`** to query the elements, use `typeInto` for every typewriter (title lines, subtitles, panel headings, project heading, info heading) and `createPanel` for the four side panels. Delete the four copy-pasted panel blocks and all `cssText`. Keep the state machine, timings, slide/scale and project camera untouched.

- [ ] **Step 5: Verify in the browser at 1280×800 and 1920×1080** (`npm run dev`): full intro plays as before; each of the five buildings opens and closes its section; all five project panels open with image reveal; no console errors; Network tab shows no request to `fonts.googleapis.com` or `fonts.gstatic.com`. `npm test` still passes.

- [ ] **Step 6: Commit** — `git commit -m "refactor: content in HTML, styles in CSS, shared panel and typewriter helpers"`

---

### Task 3: Intro — skip, session skip, reduced motion, loading, failure fallback

**Files:** Modify `source/src/main.js`, `source/src/style.css`, `source/index.html`

**Interfaces:**
- Consumes: `shouldSkipIntro`, `markIntroSeen`, `typeInto` cancel functions.
- Produces: `finishIntro(): void` in `main.js` — idempotent; cancels every running typewriter and the GSAP wave tween, sets `overlayActive=false`, edge opacity 1, every building `baseColor` and `scale.z=1`, target highlight colours and glows visible at `scale.z=1`, both title lines fully shown, subtitle hidden, `st=9`, `animDone=true`, labels and nav shown, hides `#skip-intro`, calls `markIntroSeen(sessionStorage)`.

- [ ] **Step 1:** Track all active typewriter cancel functions and the wave tween in one list so `finishIntro` can stop them (Review Focus 1). Natural completion of the intro also goes through `finishIntro`.
- [ ] **Step 2:** `#skip-intro` button (bottom-right, visible from first frame until done) and Esc call `finishIntro`.
- [ ] **Step 3:** At startup, if `shouldSkipIntro({ storage: sessionStorage, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches })`, call `finishIntro()` before the first frame and fade the canvas and title in over 0.6s. Wrap the `sessionStorage` access itself in try/catch (accessing the property can throw).
- [ ] **Step 4:** `#replay-intro` clears the `introSeen` key and reloads.
- [ ] **Step 5:** `#loading` (text `loading` + blinking cursor) is visible in the HTML and removed when `loadBuildings()` resolves.
- [ ] **Step 6:** Wrap `loadBuildings()` and renderer creation in try/catch; on failure add class `no-webgl` to `<html>`, which (in CSS) shows all content sections stacked as a scrollable page on black and hides canvas-only controls (Review Focus 5).
- [ ] **Step 7: Verify in the browser:** press skip at ~3s (mid subtitle), ~9s (mid wave) and ~12s (mid extrusion): each time the finished state appears and, after waiting 10s, no text or colour changes further. Reload: finished state appears directly. Open in a new tab: intro plays. Rename the geojson request (DevTools block) → readable fallback page. Emulate reduced motion → finished state directly.
- [ ] **Step 8: Commit** — `git commit -m "feat: skippable intro, session skip, loading line, no-webgl fallback"`

---

### Task 4: Camera fit, tap input, keyboard nav

**Files:** Modify `source/src/main.js`, `source/src/style.css`, `source/src/loadBuildings.js`

**Interfaces:**
- Consumes: `homeCamera`, `isCompact`, `nearestTarget`.
- Produces: `home` object `{ position: Vector3, lookAt: Vector3 }` in `main.js`, refreshed by `updateHome()`; `openSection(name: 'about'|'projects'|'topics'|'skills'|'contact')`; `pickAt(clientX, clientY, isTouch): { target?, extra? }`.

- [ ] **Step 1:** After loading, measure the bounding box of `group` once; `fitHalfWidth = max(|minX|, |maxX|) * 1.08`. If `homeCamera({ aspect: 16/9, fitHalfWidth })` is not `[0,280,540]`, the desktop view already crops the city by design: cap `fitHalfWidth` at `hypot(280,540) * tan(22.5°) * 1.5` so aspect ≥ 1.5 is unchanged, and note the measured value in a code comment.
- [ ] **Step 2:** `updateHome()` on load and on resize. Replace both hard-coded `(0, 280, 540)` uses (initial camera, `closeProjectMode`). On resize when no mode is open and no animation is running, move the camera to `home` immediately. In compact, shift the rendered city up so its centre sits at ~42% of the viewport height (builder's choice of `setViewOffset` or look-at offset).
- [ ] **Step 3:** Replace the click handler's dependence on `hovered`/`closestExtra` with `pickAt(e.clientX, e.clientY, e.pointerType === 'touch')`: raycast from the event coordinates; if nothing is hit and `isTouch`, project each currently-eligible target's centroid to screen pixels and use `nearestTarget(..., 40)`. Eligible = main targets outside project mode, project extras inside it. Hover highlighting stays on `pointermove` but only for `pointerType === 'mouse'`; clear hover on `pointerleave`.
- [ ] **Step 4:** `#nav` buttons call `openSection`; `#project-bar` buttons call `openInfoPanel` for the matching extra. Both are shown when `animDone`. Desktop CSS: visually hidden, revealed on `:focus-within` as a small row under the top title. Canvas gets `aria-hidden="true"`.
- [ ] **Step 5: Verify in the browser** at 1280×800 (unchanged framing; Tab reveals the menu; Enter opens; Esc closes; focus returns to the button), and at 375×812, 812×375, 768×1024 (whole city visible; clicking each target opens it without first moving the pointer — test by dispatching a `click` at the building's projected coordinates from the console).
- [ ] **Step 6: Commit** — `git commit -m "feat: aspect-aware camera, tap picking, keyboard-accessible nav"`

---

### Task 5: Compact layout — intro text, sheets, project mode

**Files:** Modify `source/src/style.css`, `source/src/main.js`, `source/src/panels.js`

- [ ] **Step 1: Intro text (CSS).** Compact: title top with `max-width: 92vw`, wraps, `font-size: clamp(16px, 4.6vw, 22px)`; tagline at bottom above the nav; subtitles centred, `top: 16%`, `max-width: 88vw`, 14px. Nav: wrapped centred row above the tagline, buttons ≥44px tall, bottom padding `env(safe-area-inset-bottom)`.
- [ ] **Step 2: Side panels as sheets.** Compact: `inset: 0`, background `rgba(0,0,0,0.92)`, slide from bottom (`translateY`), body 15px/1.65, padding `20px` + safe-area insets, close button pinned top-right with a 44×44px hit area, content scrolls. In compact `main.js` does not slide or scale `container`. The slide code chooses axis by `isCompact` at open time and the panel stores which axis it opened with, so a rotate while open still closes correctly; on resize with a panel open, snap panel and container to the open state of the new layout (Review Focus 2).
- [ ] **Step 3: Project mode.** Compact: project camera frames the project buildings in the top 45% of the screen; `#project-bar` (heading, five project buttons, close) sits at the bottom. Info panel is a bottom sheet, `height: 55dvh`, scrollable, image inline at `width: 100%` below the text with the same pixel reveal; `updateInfoPanelPosition` and the separate fixed image box are desktop-only.
- [ ] **Step 4: One tap, one effect (Review Focus 4).** Sheets and bars are `pointer-events: auto` over their whole area so taps never reach the canvas through them; opening is triggered on `click`, and the canvas click handler ignores events while any panel is open or any transition is running; ignore clicks within 350ms of a panel finishing opening.
- [ ] **Step 5: Desktop small-laptop fixes (CSS).** Project image `width: min(<px>, 40vw)`; panel `clamp(360px, 44%, 640px)`; body text `clamp(13px, 1.1vw, 14px)`.
- [ ] **Step 6: Verify in the browser** at 320×568, 375×812, 812×375, 768×1024, 1024×768, 1280×800, 1920×1080: intro text never clipped; every section opens/closes via building and via menu; About scrolls to its last paragraph; each project opens with image; rotate (resize 375×812 ↔ 812×375) with About open and with a project open, then close — city returns to home; no horizontal scroll at any size; no console errors.
- [ ] **Step 7: Commit** — `git commit -m "feat: compact layout with full-screen sheets and project bottom sheet"`

---

### Task 6: Year readout and idle drift

**Files:** Modify `source/src/loadBuildings.js` (add `year` to each `allBuildings` record and set `mesh.userData.year`), `source/src/main.js`, `source/src/style.css`

- [ ] **Step 1:** After `animDone`, with no panel open: mouse hover over any building, or a touch tap that hits a non-target building, shows `#year-readout` with text `built <year>` 14px above the pointer/tap point, clamped inside the viewport; hides on pointer leave, on tap elsewhere, after 2.5s on touch, and whenever a panel opens. Target buildings keep their existing behaviour and show no readout.
- [ ] **Step 2:** Idle drift: when `animDone`, no mode open and no pointer activity for 4s, orbit the camera around the look-at point by `sin(t * 0.1) * 3°` about the vertical axis, easing in over 2s; on any pointer or key activity ease back to `home` over 0.6s. Off under `prefers-reduced-motion`. Must be fully back at `home` before any open animation starts (open functions snap it).
- [ ] **Step 3: Verify in the browser** at 1280×800 and 375×812: readout appears with a plausible year (1630–2009) and never overlaps off-screen; drift starts after idle and stops on movement; opening Projects during drift ends at the same framing as without drift.
- [ ] **Step 4: Commit** — `git commit -m "feat: construction-year readout and idle camera drift"`

---

### Task 7: Weight, metadata, docs, production build

**Files:** Modify `source/prepare_data.py`, `footprints_centered.geojson`, `source/index.html`, `AGENTS.md`; create `imgs/og.jpg` and `source/public/imgs/og.jpg`; replace root `index.html`, `assets/`

- [ ] **Step 1:** In `prepare_data.py` round output coordinates to 2 decimals and write compact JSON (no spaces). Regenerate; confirm feature count is still 320 and the file is smaller; compare the dev page by eye against a screenshot taken before.
- [ ] **Step 2:** Head: `<meta name="description">` (one sentence built from the About intro: freelance scientific consulting in geospatial data and AI for climate and cities, Berlin), `og:title`, `og:description`, `og:type=website`, `og:url`, `og:image`, `twitter:card=summary_large_image`, `<link rel="canonical">`, `theme-color #000000`, viewport with `viewport-fit=cover`. All absolute URLs use `https://milojevicdupontnikola.github.io/`.
- [ ] **Step 3:** Capture the finished desktop state at 1200×630 from the browser, save as `imgs/og.jpg` (and the `source/public/imgs` copy).
- [ ] **Step 4:** Update `AGENTS.md`: file structure, the five sections and five projects, compact rule, skip/session skip, nav, test command, and deploy steps:

```sh
cd source && npm test && npm run build
rm -rf ../assets && cp -r dist/assets ../assets
cp dist/index.html ../index.html
```

- [ ] **Step 5:** Run those deploy steps. Serve the repo root (`npx vite preview` equivalent pointed at root, or `python3 -m http.server` from the repo root) and repeat the Task 5 Step 6 checks at 375×812 and 1280×800 against the built files. Confirm `npm test` passes and the built page makes no third-party requests.
- [ ] **Step 6: Commit** — `git commit -m "chore: smaller data, metadata, docs, production build"`

Not in this plan: `CNAME` file (waiting for the domain), Impressum/privacy pages, year timeline, drag-to-orbit.
