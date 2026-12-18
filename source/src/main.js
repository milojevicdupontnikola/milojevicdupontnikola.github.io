import * as THREE from 'three'
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js'
import { loadBuildings } from './loadBuildings.js'
import { gsap } from 'gsap'
import { vertexShader, fragmentShader } from './waveShader.js'
import { pixelReveal } from './pixelReveal.js'
import { typeInto } from './typewriter.js'
import { createPanel } from './panels.js'
import { shouldSkipIntro, markIntroSeen, clearIntroSeen } from './introState.js'
import { homeCamera, fitExtent } from './cameraFit.js'
import { COMPACT_QUERY, SIDE_SHEET_QUERY } from './layout.js'
import { nearestTarget } from './pick.js'
import { createDrift } from './drift.js'

// Reading `window.sessionStorage` itself can throw (blocked storage).
const introStorage = (() => { try { return window.sessionStorage } catch { return null } })()

const scene = new THREE.Scene()
scene.background = new THREE.Color(0x000000)

// Placed at `home` once the buildings are loaded (updateHome below).
const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 5000)

// WebGL context and building data. If either fails (no WebGL, fetch rejected,
// non-OK response), `no-webgl` on <html> turns the page into the plain
// scrolling version of the content (style.css) and the module stops here.
const loadingEl = document.getElementById('loading')
let loaded
try {
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  loaded = { renderer, ...await loadBuildings() }
} catch (err) {
  console.error('3D scene unavailable, showing plain page:', err)
  document.documentElement.classList.add('no-webgl')
  loadingEl?.remove()
  await new Promise(() => {}) // never resolves: nothing below runs
}
// Optional: a visitor with cached old HTML may not have the element.
loadingEl?.remove()
const { renderer, group, glowTargets, allBuildings, projectExtras } = loaded

renderer.setSize(window.innerWidth, window.innerHeight)
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.domElement.setAttribute('aria-hidden', 'true')
document.body.appendChild(renderer.domElement)

const labelRenderer = new CSS2DRenderer()
labelRenderer.setSize(window.innerWidth, window.innerHeight)
labelRenderer.domElement.classList.add('label-layer')
// Labels repeat the #nav names; screen readers use the nav.
labelRenderer.domElement.setAttribute('aria-hidden', 'true')
document.body.appendChild(labelRenderer.domElement)

// --- Home camera ---
// City extent, measured once. Buildings are still flat here (scale.z = 0), so
// the top comes from the tallest building. Measured: x in [-217.3, 278.3], so
// fitHalfWidth = 300.6; homeCamera() returns the desktop pose (0, 280, 540) for
// every aspect >= ~1.19 (16:9, 16:10, 3:2, 4:3), so the cap is not needed. It
// is kept as a guard in case the data changes.
const cityBox = new THREE.Box3().setFromObject(group)
cityBox.max.y = Math.max(...allBuildings.map(b => b.height))
const DESKTOP_HOME = [0, 280, 540]
let fitHalfWidth = Math.max(Math.abs(cityBox.min.x), Math.abs(cityBox.max.x)) * 1.08
if (homeCamera({ aspect: 16 / 9, fitHalfWidth }).position.some((v, i) => v !== DESKTOP_HOME[i])) {
  fitHalfWidth = Math.min(fitHalfWidth, Math.hypot(280, 540) * Math.tan(22.5 * Math.PI / 180) * 1.5)
}

// Compact layout (phones, portrait, short landscape): read from the same media
// query as style.css so CSS and JS never disagree.
const compactQuery = window.matchMedia(COMPACT_QUERY)
const sideSheetQuery = window.matchMedia(SIDE_SHEET_QUERY)
const isCompactNow = () => compactQuery.matches

// prefers-reduced-motion: the intro is skipped, and after it nothing bounces,
// pulses, slides, flies or types; images appear without the pixel reveal.
// Read live, so a change of the setting applies from the next action.
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
const reduceMotion = () => motionQuery.matches

// In compact layouts the camera moves in or out until the buildings fill
// COMPACT_CITY_REGION (viewport fractions: almost the full width, between the
// title and the tagline), and the rendered image is shifted with a view offset
// so they sit centred in it. Project mode uses its own offset (projectPose).
// The offset is part of the projection matrix, so raycasting and
// Vector3.project() stay exact.
const COMPACT_CITY_REGION = { left: 0.03, right: 0.97, top: 0.14, bottom: 0.86 }
// Footprint corners of every building at ground and roof level (world space).
const cityPoints = []
for (const b of allBuildings) {
  b.mesh.geometry.computeBoundingBox()
  const { min, max } = b.mesh.geometry.boundingBox
  for (const y of [0, b.height]) {
    for (const x of [min.x, max.x]) {
      for (const n of [min.y, max.y]) cityPoints.push(new THREE.Vector3(x, y, -n))
    }
  }
}
const home = { position: new THREE.Vector3(), lookAt: new THREE.Vector3(), offset: new THREE.Vector2() }
const homeProbe = new THREE.PerspectiveCamera(45, 1, 0.1, 5000)
const cornerVec = new THREE.Vector3()

// Screen extent of `box` (viewport fractions, y down) seen from `position`
// looking at `lookAt`, without any view offset.
function projectedExtent(box, position, lookAt) {
  homeProbe.aspect = window.innerWidth / window.innerHeight
  homeProbe.updateProjectionMatrix()
  homeProbe.position.copy(position)
  homeProbe.lookAt(lookAt)
  homeProbe.updateMatrixWorld()
  const ext = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity }
  for (let i = 0; i < 8; i++) {
    cornerVec.set(
      i & 1 ? box.max.x : box.min.x,
      i & 2 ? box.max.y : box.min.y,
      i & 4 ? box.max.z : box.min.z,
    ).project(homeProbe)
    const x = (cornerVec.x + 1) / 2
    const y = (1 - cornerVec.y) / 2 // 0 = top of the viewport, 1 = bottom
    ext.left = Math.min(ext.left, x)
    ext.right = Math.max(ext.right, x)
    ext.top = Math.min(ext.top, y)
    ext.bottom = Math.max(ext.bottom, y)
  }
  return ext
}

// Screen extent of the buildings (viewport fractions, y down) seen from
// `position` looking at `lookAt`, without any view offset.
function cityExtent(position, lookAt) {
  homeProbe.aspect = window.innerWidth / window.innerHeight
  homeProbe.updateProjectionMatrix()
  homeProbe.position.copy(position)
  homeProbe.lookAt(lookAt)
  homeProbe.updateMatrixWorld()
  const ext = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity }
  for (const p of cityPoints) {
    cornerVec.copy(p).project(homeProbe)
    const x = (cornerVec.x + 1) / 2
    const y = (1 - cornerVec.y) / 2
    ext.left = Math.min(ext.left, x)
    ext.right = Math.max(ext.right, x)
    ext.top = Math.min(ext.top, y)
    ext.bottom = Math.max(ext.bottom, y)
  }
  return ext
}

function updateHome() {
  const w = window.innerWidth
  const h = window.innerHeight
  const pose = homeCamera({ aspect: w / h, fitHalfWidth })
  home.position.fromArray(pose.position)
  home.lookAt.fromArray(pose.lookAt)
  camera.aspect = w / h
  home.offset.set(0, 0)
  if (!isCompactNow()) return
  // The extent shrinks only roughly as 1/distance: a few rounds settle it.
  let fit
  for (let i = 0; i < 4; i++) {
    fit = fitExtent(cityExtent(home.position, home.lookAt), COMPACT_CITY_REGION)
    home.position.sub(home.lookAt).multiplyScalar(fit.scale).add(home.lookAt)
  }
  fit = fitExtent(cityExtent(home.position, home.lookAt), COMPACT_CITY_REGION)
  home.offset.set(fit.dx * w, fit.dy * h)
}

// Shift the rendered image by `offset` (px, positive = left/up).
function applyViewOffset(offset) {
  const w = window.innerWidth
  const h = window.innerHeight
  camera.aspect = w / h
  if (offset.x === 0 && offset.y === 0) camera.clearViewOffset()
  else camera.setViewOffset(w, h, offset.x, offset.y, w, h)
  camera.updateProjectionMatrix()
}

function moveCameraHome() {
  camera.position.copy(home.position)
  camera.lookAt(home.lookAt)
  applyViewOffset(home.offset)
}

updateHome()
moveCameraHome()

// Tagline height for the compact layout (nav row above the tagline). Its full
// text is always laid out. The title's bottom edge is cached for the desktop
// project card (updateInfoPanelPosition), which must stay below it.
const rootStyle = document.documentElement.style
let titleTopBottom = 0
function measureTitles() {
  // A title that wraps breaks at the dash, which is then dropped (style.css).
  // Measured without the class, so the answer does not depend on itself.
  titleTop.classList.remove('is-wrapped')
  const wraps = titleTop.getBoundingClientRect().height > titleDash.getBoundingClientRect().height * 1.5
  titleTop.classList.toggle('is-wrapped', wraps)
  rootStyle.setProperty('--tagline-h', Math.ceil(titleBottom.getBoundingClientRect().height) + 'px')
  titleTopBottom = titleTop.getBoundingClientRect().bottom
}

window.addEventListener('resize', () => {
  // The drift is off while the layout changes: the code below puts the
  // camera at the new home (or project pose) itself.
  stopDrift()
  noteActivity()
  measureTitles()
  updateHome()
  renderer.setSize(window.innerWidth, window.innerHeight)
  labelRenderer.setSize(window.innerWidth, window.innerHeight)
  // The wave's snapshots do not survive a resize: end it.
  if (overlayActive) endWave()
  const s = new THREE.Vector2()
  renderer.getDrawingBufferSize(s)
  if (targetA) targetA.setSize(s.x, s.y)
  if (targetB) targetB.setSize(s.x, s.y)
  if (overlayQuad) {
    overlayQuad.material.uniforms.uResolution.value.set(s.x, s.y)
  }
  infoPositionDirty = true

  // Put camera, city and panels in the right state for the new layout.
  if (projectActive) {
    // Open or entering: reframe the project buildings. An entry already
    // running keeps animating, toward the new pose.
    projectPose(projCamB, projOffB)
    projLookB.copy(projCenter)
    if (projectAnimDir === 1) projOffA.copy(home.offset)
    if (projectAnimDir === 0) {
      camera.position.copy(projCamB)
      camera.lookAt(projLookB)
      applyViewOffset(projOffB)
    }
  } else if (projectAnimDir === -1) {
    // Exit running: retarget it to the new home.
    projCamB.copy(home.position)
    projOffB.copy(home.offset)
  } else {
    if (slideDir !== 0) finishSlide()
    if (activeSection) {
      setSectionAxis(activeSection)
      setSheetModal(activeSection)
      applySlide(activeSection, 1, 1)
    }
    moveCameraHome()
  }
})

// Fixed intro timings (s). Everything after STATE_MACHINE_START is driven by
// the state machine in animate().
const EDGES_START = 0.8
const EDGES_DUR = 1.5
const STATE_MACHINE_START = 2.5
const EXTRUDE_DUR = 1.5

const container = new THREE.Group()
scene.add(container)

container.add(group)

const labels = []
for (const target of glowTargets) {
  const el = document.createElement('div')
  el.className = 'building-label'
  el.textContent = target.label

  const yOff = target.height + 2
  const lx = target.centroid.x
  const lz = -target.centroid.z

  const label = new CSS2DObject(el)
  label.position.set(lx, yOff, lz)
  container.add(label)
  labels.push({ label, target, el, baseY: yOff })
  // The label is drawn over its building's roof and catches the click there.
  el.addEventListener('click', () => {
    if (!clicksBlocked() && el.classList.contains('is-visible')) openTarget(target)
  })
  // The label sits above the canvas: keep its building hovered while the
  // mouse is on it (the canvas sees a pointerleave).
  el.addEventListener('pointerenter', e => {
    if (e.pointerType === 'mouse' && animDone && el.classList.contains('is-visible')) hovered.add(target)
  })
  el.addEventListener('pointerleave', () => hovered.delete(target))
}

function setLabelsVisible(visible) {
  for (const l of labels) l.el.classList.toggle('is-visible', visible)
}

const titleTop = document.getElementById('title-top')
const titleDash = titleTop.querySelector('.title-dash')
const titleBottom = document.getElementById('title-bottom')
const subtitleEl = document.getElementById('subtitle')
const subtitleLines = subtitleEl.querySelectorAll('[data-sub]')
measureTitles()
const titleObserver = new ResizeObserver(measureTitles)
titleObserver.observe(titleBottom)
titleObserver.observe(titleTop)

let titleStarted = false
let titleComplete = false
let titleEndTime = 0

// Stop functions for everything the intro has running (typewriters, the wave
// tween); finishIntro() calls them all so nothing keeps changing afterwards.
const introStoppers = []

function runTitleWriter() {
  titleStarted = true
  introStoppers.push(typeInto(titleTop, {
    msPerChar: 30,
    onDone: () => introStoppers.push(typeInto(titleBottom, {
      msPerChar: 25,
      onDone: () => { titleComplete = true },
    })),
  }))
}

// animation state machine
let st = 0 // 0=sub1 typing, 1=sub1 hold, 2=sub2 typing, 3=sub2 hold, 4=wave, 5=extrusion, 6=glow+sub3, 7=sub3 hold, 8=title, 9=done
let stStart = 0

let subIdx = -1
let subTypingDone = false
let subHoldUntil = 0

function startSubtitle(idx) {
  if (idx >= subtitleLines.length) return
  subIdx = idx
  subTypingDone = false
  subtitleLines.forEach((p, i) => p.classList.toggle('is-current', i === idx))
  subtitleEl.classList.add('is-visible')
  introStoppers.push(typeInto(subtitleLines[idx], {
    msPerChar: 30,
    onDone: () => { subTypingDone = true },
  }))
}

function startWaveTransition() {
  overlayActive = true
  overlayDone = false
  for (const b of allBuildings) {
    b._origColor = b.material.color.clone()
    if (b.colorPhase === 2) {
      b.material.color.copy(b.baseColor)
    } else {
      b.material.color.set(0x000000)
    }
  }
  renderer.setRenderTarget(targetA)
  renderer.render(scene, camera)
  for (const b of allBuildings) {
    b.material.color.copy(b.baseColor)
  }
  renderer.setRenderTarget(targetB)
  renderer.render(scene, camera)
  renderer.setRenderTarget(null)
  for (const b of allBuildings) {
    b.material.color.copy(b._origColor)
    delete b._origColor
  }
  overlayQuad.material.uniforms.uTexture1.value = targetA.texture
  overlayQuad.material.uniforms.uTexture2.value = targetB.texture
  overlayQuad.material.uniforms.uTexture1Size.value.set(targetA.width, targetA.height)
  overlayQuad.material.uniforms.uTexture2Size.value.set(targetB.width, targetB.height)
  overlayQuad.material.uniforms.uProgress.value = 0
  waveTween = gsap.to(overlayQuad.material.uniforms.uProgress, {
    value: 1,
    duration: 1.8,
    ease: 'power4.in',
    onComplete: endWave,
  })
}

// The wave is over (its tween completed, or a resize cut it short: the
// render targets are resized then and no longer hold the snapshots). The
// state machine (state 4) switches back to the scene on the next frame.
let waveTween = null
function endWave() {
  if (waveTween) waveTween.kill()
  waveTween = null
  overlayDone = true
}

// The finished intro state, reached by the intro running to its end, by the
// skip button / Esc, or directly at startup (seen this session, reduced motion).
// Idempotent. Every per-frame intro branch in animate() is gated on
// `introFinished`, and all running typewriters and the wave tween are stopped.
let introFinished = false
const skipBtn = document.getElementById('skip-intro')
const navEl = document.getElementById('nav')
const replayBtn = document.getElementById('replay-intro')
const projectList = document.querySelector('#project-bar .project-list')

function finishIntro() {
  if (introFinished) return
  introFinished = true
  for (const stop of introStoppers) stop()
  introStoppers.length = 0
  if (waveTween) waveTween.kill()
  waveTween = null

  overlayActive = false
  overlayDone = false
  disposeWave()
  if (allBuildings.length > 0) allBuildings[0].line.material.opacity = 1 // shared edge material
  for (const b of allBuildings) {
    b.material.color.copy(b.baseColor)
    b.mesh.scale.z = 1
    b.line.scale.z = 1
  }
  for (const target of glowTargets) {
    target.material.color.copy(target.highlightColor)
    for (const g of target.glows) {
      g.mesh.visible = true
      g.mesh.scale.set(1, 1, 1)
      g.material.opacity = g.baseOpacity
    }
  }

  for (const el of [titleTop, titleBottom]) {
    el.classList.remove('is-typing')
    el.classList.add('is-typed')
  }
  subtitleEl.classList.remove('is-visible')
  // No hidden half-typed line left for screen readers.
  for (const p of subtitleLines) p.classList.remove('is-current', 'is-typing')
  titleStarted = true
  titleComplete = true

  st = 9
  animDone = true
  setLabelsVisible(true)
  navEl.hidden = false
  projectList.hidden = false
  replayBtn.hidden = false
  skipBtn.hidden = true
  markIntroSeen(introStorage)
}

skipBtn.addEventListener('click', e => {
  finishIntro()
  // Keyboard activation (no pointer, detail 0): continue in the menu.
  if (e.detail === 0) navEl.querySelector('button').focus({ preventScroll: true })
})
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !introFinished) finishIntro()
})
replayBtn.addEventListener('click', () => {
  clearIntroSeen(introStorage)
  location.reload()
})

// --- Side panels (About, Contact, Skills, Topics) ---

const SLIDE_X = 200
const SLIDE_DUR = 1.2
document.documentElement.style.setProperty('--slide-dur', SLIDE_DUR + 's')
let slideStartTime = 0
let slideDuration = SLIDE_DUR // of the running slide: 0 under reduced motion
let slideDir = 0 // 1 = entering, -1 = exiting, 0 = idle
let slideSection = null // section currently sliding in or out
let activeSection = null // section currently open
// Canvas and label clicks are ignored until this time (performance.now() ms):
// set when a panel finishes opening, so one tap never has two effects.
let clickBlockUntil = 0
const CLICK_GRACE_MS = 350
// Project info panel fade-in/out (s); style.css reads it as --info-fade.
const INFO_FADE = 0.4
document.documentElement.style.setProperty('--info-fade', INFO_FADE + 's')

function easeInOutQuad(t) {
  return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t
}

// slideX/scale: where the city moves while the panel is open (desktop only;
// in compact the panel is a full-screen sheet and the city stays put).
// typed: heading types 900ms into the slide, then body and close fade in;
// otherwise only the close button fades in, at 1300ms.
const sections = {
  about: { id: 'panel-about', side: 'right', slideX: -SLIDE_X, scale: 0.8, typed: true },
  contact: { id: 'panel-contact', side: 'left', slideX: 120, scale: 1.0, typed: true },
  skills: { id: 'panel-skills', side: 'right', slideX: -SLIDE_X, scale: 0.8, typed: false },
  topics: { id: 'panel-topics', side: 'left', slideX: SLIDE_X, scale: 0.8, typed: false },
}
for (const section of Object.values(sections)) {
  section.el = document.getElementById(section.id)
  section.heading = section.el.querySelector('h2')
  section.figure = section.el.querySelector('.reveal-figure')
  section.timers = []
  section.cancelTyping = null
  section.panel = createPanel(section.el, {
    side: section.side,
    canClose: () => slideDir === 0,
    onClosed: () => closeSection(section),
  })
}

// name: 'about' | 'projects' | 'topics' | 'skills' | 'contact'
function openSection(name) {
  if (name === 'projects') { openProjectMode(); return }
  const section = sections[name]
  if (activeSection || slideDir !== 0 || projectActive || projectAnimDir !== 0) return
  clearHover()
  stopDrift()
  activeSection = section
  startSlide(section, 1)
  setLabelsVisible(false)
  document.documentElement.classList.add('is-section-open')
  setSectionAxis(section)
  section.el.classList.remove('is-revealed')
  if (section.figure) resetFigure(section.figure)
  setSheetModal(section)
  section.panel.open() // remembers the focused menu button, focuses the panel
  // The menu is behind the panel: out of the tab order until it closes.
  navEl.inert = true
  if (reduceMotion()) {
    section.heading.classList.add('is-typed')
    section.el.classList.add('is-revealed')
    if (section.figure) revealFigure(section.figure)
  } else if (section.typed) {
    section.heading.classList.remove('is-typed')
    section.timers.push(setTimeout(() => {
      section.cancelTyping = typeInto(section.heading, {
        msPerChar: 30,
        onDone: () => {
          section.el.classList.add('is-revealed')
          if (section.figure) section.timers.push(setTimeout(() => revealFigure(section.figure), 500))
        },
      })
    }, 900))
  } else {
    section.timers.push(setTimeout(() => section.el.classList.add('is-revealed'), 1300))
  }
}

// Called by the panel after its close button or Esc closed it.
function closeSection(section) {
  activeSection = null
  for (const t of section.timers) clearTimeout(t)
  section.timers.length = 0
  if (section.cancelTyping) section.cancelTyping()
  section.cancelTyping = null
  section.el.removeAttribute('aria-modal')
  navEl.inert = false
  startSlide(section, -1)
  setLabelsVisible(true)
  document.documentElement.classList.remove('is-section-open')
}

function startSlide(section, dir) {
  slideSection = section
  slideDir = dir
  slideStartTime = clock.getElapsedTime()
  slideDuration = reduceMotion() ? 0 : SLIDE_DUR
  // The CSS visibility delays follow the slide.
  rootStyle.setProperty('--slide-dur', slideDuration + 's')
}

// Compact sections are full-screen sheets: modal for assistive technology.
// Desktop side panels leave the city visible beside them: not modal.
function setSheetModal(section) {
  if (isCompactNow()) section.el.setAttribute('aria-modal', 'true')
  else section.el.removeAttribute('aria-modal')
}

// Desktop panels slide in sideways while the city slides and shrinks ('x');
// compact sheets slide up and the city stays ('y'). Chosen at open time and
// stored, so the slide always ends where it started; a resize while open
// switches the open panel to the new layout's axis (see the resize handler).
function setSectionAxis(section) {
  section.axis = isCompactNow() ? 'y' : 'x'
  section.el.dataset.axis = section.axis
}

// The slide at eased progress `et` (0..1) in direction `dir` (1 = opening,
// -1 = closing); `t` is linear progress for the panel's fade.
function applySlide(section, dir, et, t = et) {
  const openX = section.axis === 'x' ? section.slideX : 0
  const openS = section.axis === 'x' ? section.scale : 1
  const k = dir === 1 ? et : 1 - et // 1 = fully open
  container.position.x = openX * k
  container.scale.setScalar(1 + (openS - 1) * k)
  // --panel-shift: 0 = in place, 1 = fully off-screen (direction set in CSS)
  section.el.style.setProperty('--panel-shift', String(1 - k))
  section.el.style.opacity = String(dir === 1 ? t : 1 - t)
}

// Jump a running slide to its end state.
function finishSlide() {
  applySlide(slideSection, slideDir, 1)
  if (slideDir === 1) clickBlockUntil = performance.now() + CLICK_GRACE_MS
  slideDir = 0
}

// --- Image pixel reveal (Contact photo, project images) ---

// Back to the unrevealed state: the stylesheet clips the image fully again.
function resetFigure(figure) {
  hideFigure(figure)
  figure.classList.remove('is-revealed')
  figure.querySelector('img').style.clipPath = ''
}

// Running pixel reveals, stopped when their figure is hidden so a stale
// reveal never touches the image of a reopened panel.
const revealTweens = new WeakMap()

function hideFigure(figure) {
  figure.classList.remove('is-shown')
  const tween = revealTweens.get(figure)
  if (tween) tween.kill()
  revealTweens.delete(figure)
  const oldGrid = figure.querySelector('.pixel-reveal-grid')
  if (oldGrid) oldGrid.remove()
}

function revealFigure(figure) {
  figure.classList.add('is-shown')
  if (reduceMotion()) {
    figure.classList.add('is-revealed') // the stylesheet unclips the image
    return
  }
  const img = figure.querySelector('img')
  const reveal = () => {
    if (!figure.classList.contains('is-shown') || figure.classList.contains('is-revealed')) return
    figure.classList.add('is-revealed')
    revealTweens.set(figure, pixelReveal(figure))
  }
  if (img.complete) reveal()
  else img.addEventListener('load', reveal, { once: true })
}

// --- Project info panels ---

const infoPanelEl = document.getElementById('info-panel')
const infoArticles = new Map()
for (const article of infoPanelEl.querySelectorAll('article[data-project]')) {
  infoArticles.set(article.dataset.project, article)
}

let infoTarget = null
let infoArticle = null
let infoFigure = null
let cancelInfoTyping = null
let switchingInfo = false
const infoTimers = []
const infoVec3 = new THREE.Vector3()

const infoPanel = createPanel(infoPanelEl, { onClosed: onInfoPanelClosed })

function openInfoPanel(extra) {
  if (projectAnimDir !== 0) return
  const wasOpen = infoPanel.isOpen()
  if (wasOpen) {
    if (infoTarget === extra) return
    switchingInfo = true // keeps is-info-open: no flash of the bar under the sheet
    infoPanel.close()
    switchingInfo = false
  }
  infoTarget = extra
  for (const l of extraLabels) l.el.classList.toggle('is-current', l.extra === extra)

  if (infoArticle) infoArticle.classList.remove('is-active')
  const article = infoArticles.get(extra.label)
  const heading = article.querySelector('h3')
  const figure = article.querySelector('.info-figure')
  infoArticle = article
  infoFigure = figure
  article.classList.remove('is-revealed')
  heading.classList.remove('is-typed')
  resetFigure(figure)
  article.classList.add('is-active')
  document.documentElement.classList.add('is-info-open')
  infoPanel.open()
  // Fade-in plus the grace period.
  clickBlockUntil = performance.now() + INFO_FADE * 1000 + CLICK_GRACE_MS

  infoPositionDirty = true
  if (!wasOpen) reframeProject()

  if (reduceMotion()) {
    heading.classList.add('is-typed')
    article.classList.add('is-revealed')
    revealFigure(figure)
    return
  }
  cancelInfoTyping = typeInto(heading, {
    msPerChar: 30,
    onDone: () => {
      cancelInfoTyping = null
      article.classList.add('is-revealed')
      infoTimers.push(setTimeout(() => revealFigure(figure), 600))
    },
  })
}

function onInfoPanelClosed() {
  infoTarget = null
  if (!switchingInfo) for (const l of extraLabels) l.el.classList.remove('is-current')
  if (!switchingInfo) document.documentElement.classList.remove('is-info-open')
  if (cancelInfoTyping) cancelInfoTyping()
  cancelInfoTyping = null
  for (const t of infoTimers) clearTimeout(t)
  infoTimers.length = 0
  if (infoFigure) hideFigure(infoFigure)
  if (!switchingInfo) reframeProject()
}

// Desktop only: the card sits beside the buildings. Compact uses a sheet (CSS).
// Not per frame: on open, on resize (infoPositionDirty) and while the project
// camera moves; the camera is static otherwise.
let infoPositionDirty = false
function updateInfoPanelPosition() {
  infoPositionDirty = false
  if (!infoPanel.isOpen() || !infoTarget || isCompactNow()) return
  camera.updateMatrixWorld() // the camera may have moved since the last render
  const pw = window.innerWidth * 0.43
  const ph = window.innerHeight * 0.66
  const GAP = 30
  const BUFFER = 60

  infoVec3.set(infoTarget.centroid.x, infoTarget.height * 0.5, -infoTarget.centroid.z)
  infoVec3.project(camera)
  const sx = (infoVec3.x * 0.5 + 0.5) * window.innerWidth

  const projTarget = projectsTarget
  let px = sx
  if (projTarget) {
    infoVec3.set(projTarget.centroid.x, projTarget.height * 0.5, -projTarget.centroid.z)
    infoVec3.project(camera)
    px = (infoVec3.x * 0.5 + 0.5) * window.innerWidth
  }

  const anchor = Math.max(sx, px) + BUFFER
  let left = anchor + GAP
  if (left + pw > window.innerWidth - GAP) {
    left = Math.min(sx, px) - BUFFER - pw - GAP
  }
  const shift = infoFigure.offsetWidth + 40
  left += infoArticle.dataset.imageSide === 'left' ? shift : -shift
  left = Math.max(GAP, Math.min(left, window.innerWidth - pw - GAP))

  let top = (window.innerHeight - ph) / 2
  top = Math.max(GAP, Math.min(top, window.innerHeight * 0.74 - ph))
  // Never over the title line.
  top = Math.max(top, titleTopBottom + 12)
  infoPanelEl.style.setProperty('--info-left', left + 'px')
  infoPanelEl.style.setProperty('--info-top', top + 'px')
}

function openProjectMode() {
  if (projectActive || projectAnimDir !== 0 || activeSection || slideDir !== 0) return
  clearHover()
  stopDrift() // the camera is exactly at home before its pose is captured below
  projectActive = true
  projectAnimDir = 1
  projectAnimStart = clock.getElapsedTime()
  projectAnimDur = reduceMotion() ? 0 : PROJ_DUR

  setLabelsVisible(false)
  for (const l of extraLabels) l.el.classList.add('is-visible')
  document.documentElement.classList.add('is-project-mode')
  projectBar.classList.add('is-open')
  // The project names replace the menu row. Opened from the menu by keyboard:
  // focus moves to the first project name and returns to the menu on close.
  projectReturnFocus = navEl.contains(document.activeElement) ? document.activeElement : null
  navEl.hidden = true
  navEl.inert = true
  if (projectReturnFocus) projectList.querySelector('button').focus({ preventScroll: true })
  projHeading.classList.remove('is-typed')
  if (reduceMotion()) projHeading.classList.add('is-typed')
  else cancelProjTyping = typeInto(projHeading, { msPerChar: 30 })

  // Measured now: the buildings have their full height after the intro.
  projectBox.setFromObject(projectsTarget.mesh)
  extrasBox.makeEmpty()
  for (const extra of projectExtras) {
    projectBox.expandByObject(extra.mesh)
    extrasBox.expandByObject(extra.mesh)
  }

  projCamA.copy(camera.position)
  projLookA.copy(home.lookAt)
  projOffA.copy(home.offset)
  projectPose(projCamB, projOffB)
  projLookB.copy(projCenter)
}

// Compact: the project buildings sit in the middle of the screen, and move to
// the top when a project's sheet covers the lower part (and back).
const PROJ_REFRAME_DUR = 0.4
function reframeProject() {
  if (!projectActive || !isCompactNow()) return
  projCamA.copy(camera.position)
  projLookA.copy(projLookB)
  projOffA.copy(projOffB)
  projectPose(projCamB, projOffB)
  projLookB.copy(projCenter)
  projectAnimDir = 2
  projectAnimStart = clock.getElapsedTime()
  projectAnimDur = reduceMotion() ? 0 : PROJ_REFRAME_DUR
}

// Camera position and view offset framing the project buildings for the
// current viewport; leaves the point to look at in projCenter. Desktop: the
// Projects building and the project buildings, no offset. Compact: the row of
// project buildings alone, close up, in the middle of the screen above
// [ close ]; while a project is open, above the bottom sheet or, on short
// landscape screens, left of the side sheet.
function projectPose(position, offset) {
  const compact = isCompactNow()
  const box = compact ? extrasBox : projectBox
  box.getCenter(projCenter)
  const size = box.getSize(projSize)
  const width = Math.max(size.x, size.z)
  const w = window.innerWidth
  const h = window.innerHeight
  const vFov = 45 * Math.PI / 180
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * (w / h))
  let d = Math.max((width * 1.4) / (2 * Math.tan(hFov / 2)), 15)
  const dir = compact ? PROJ_DIR_COMPACT : PROJ_DIR
  offset.set(0, 0)
  if (compact) {
    // The title is faded out in compact project mode (style.css). The regions
    // leave room above the buildings for their two-line labels.
    let region
    const sheetUp = infoPanel.isOpen()
    if (sideSheetQuery.matches) {
      region = sheetUp
        ? { left: 0.08, right: 0.44, top: 0.24, bottom: 0.9 }
        : { left: 0.1, right: 0.9, top: 0.2, bottom: 0.92 }
    } else {
      region = sheetUp
        ? { left: 0.2, right: 0.8, top: 0.13, bottom: 0.41 }
        : { left: 0.04, right: 0.96, top: 0.2, bottom: 0.84 }
    }
    // The extent shrinks ~1/distance; a few passes settle the perspective.
    let fit
    for (let i = 0; i < 4; i++) {
      position.copy(projCenter).addScaledVector(dir, d)
      fit = fitExtent(projectedExtent(box, position, projCenter), region)
      if (i < 3) d *= fit.scale
    }
    offset.set(fit.dx * w, fit.dy * h)
  }
  position.copy(projCenter).addScaledVector(dir, d)
}

function closeProjectMode() {
  if (!projectActive || projectAnimDir !== 0) return
  projectActive = false
  projectAnimDir = -1
  projectAnimStart = clock.getElapsedTime()
  projectAnimDur = reduceMotion() ? 0 : PROJ_DUR
  if (infoPanel.isOpen()) infoPanel.close()

  projCamA.copy(camera.position)
  projLookA.copy(projLookB)
  projOffA.copy(projOffB)
  projCamB.copy(home.position)
  projLookB.copy(home.lookAt)
  projOffB.copy(home.offset)

  setLabelsVisible(true)
  for (const l of extraLabels) l.el.classList.remove('is-visible')
  document.documentElement.classList.remove('is-project-mode')
  const focusInBar = projectBar.contains(document.activeElement)
  projectBar.classList.remove('is-open')
  navEl.hidden = false
  navEl.inert = false
  if (focusInBar && projectReturnFocus && projectReturnFocus.isConnected) {
    projectReturnFocus.focus({ preventScroll: true })
  } else if (projectBar.contains(document.activeElement)) {
    document.activeElement.blur()
  }
  projectReturnFocus = null
  if (cancelProjTyping) cancelProjTyping()
  cancelProjTyping = null
  projHeading.classList.remove('is-typed')
}

// --- Project mode ---

const PROJ_DUR = 1.0
let projectActive = false
let projectAnimDir = 0 // 1=entering, -1=exiting, 2=reframing (compact, sheet up/down)
let projectAnimStart = 0
let projectAnimDur = PROJ_DUR // of the running move: 0 under reduced motion
const projCamA = new THREE.Vector3()
const projCamB = new THREE.Vector3()
const projLookA = new THREE.Vector3()
const projLookB = new THREE.Vector3()
const projLook = new THREE.Vector3()
const projOffA = new THREE.Vector2()
const projOffB = new THREE.Vector2()
const projOff = new THREE.Vector2()
const projCenter = new THREE.Vector3()
const projSize = new THREE.Vector3()
const projectBox = new THREE.Box3() // Projects building + project buildings
const extrasBox = new THREE.Box3() // project buildings only
// Camera direction from the buildings. The five project buildings stand in an
// east-west row; compact views it from the south-west and higher, so the row
// runs diagonally and the labels stack instead of overlapping on a narrow screen.
const PROJ_DIR = new THREE.Vector3(-200, 320, 450).normalize()
const PROJ_DIR_COMPACT = new THREE.Vector3(-450, 500, 120).normalize()
const extraLabels = []

const projectBar = document.getElementById('project-bar')
const projHeading = projectBar.querySelector('h2')
const projectsTarget = glowTargets.find(t => t.label === 'Projects')
let cancelProjTyping = null
let projectReturnFocus = null
projectBar.querySelector('[data-close]').addEventListener('click', closeProjectMode)
for (const btn of projectList.querySelectorAll('button[data-project]')) {
  btn.addEventListener('click', () => {
    const extra = projectExtras.find(e => e.label === btn.dataset.project)
    if (projectActive && extra) openInfoPanel(extra)
  })
}
// Esc leaves project mode when no info panel is open. Capture phase, so it
// sees the info panel's state before the panel's own Esc handler closes it.
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && projectActive && !infoPanel.isOpen()) closeProjectMode()
}, true)

for (const btn of navEl.querySelectorAll('button[data-open]')) {
  btn.addEventListener('click', () => { if (animDone) openSection(btn.dataset.open) })
}

for (const extra of projectExtras) {
  const el = document.createElement('div')
  el.className = 'building-label building-label--extra'
  el.innerHTML = extra.displayLabel

  const yOff = extra.height + 2
  const lx = extra.centroid.x
  const lz = -extra.centroid.z
  const label = new CSS2DObject(el)
  label.position.set(lx, yOff, lz)
  container.add(label)
  extraLabels.push({ label, extra, el, baseY: yOff })
}

let animDone = false
let targetA, targetB, overlayScene, overlayCamera, overlayQuad, overlayActive = false, overlayDone = false

// overlay setup
const dSize = new THREE.Vector2()
renderer.getDrawingBufferSize(dSize)
targetA = new THREE.WebGLRenderTarget(dSize.x, dSize.y)
targetB = new THREE.WebGLRenderTarget(dSize.x, dSize.y)
overlayScene = new THREE.Scene()
overlayCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
const overlayMat = new THREE.ShaderMaterial({
  uniforms: {
    uTexture1: { value: null },
    uTexture2: { value: null },
    uProgress: { value: 0 },
    uResolution: { value: new THREE.Vector2(dSize.x, dSize.y) },
    uTexture1Size: { value: new THREE.Vector2(dSize.x, dSize.y) },
    uTexture2Size: { value: new THREE.Vector2(dSize.x, dSize.y) },
  },
  vertexShader,
  fragmentShader,
  side: THREE.DoubleSide,
  depthWrite: false,
  depthTest: false,
})
const overlayGeo = new THREE.PlaneGeometry(2, 2)
overlayQuad = new THREE.Mesh(overlayGeo, overlayMat)
overlayScene.add(overlayQuad)

// The wave runs once: its GPU resources go when the intro is finished.
function disposeWave() {
  if (!targetA) return
  targetA.dispose()
  targetB.dispose()
  overlayGeo.dispose()
  overlayMat.dispose()
  targetA = targetB = overlayQuad = overlayScene = null
}

const raycaster = new THREE.Raycaster()
const pointer = new THREE.Vector2()
const hovered = new Set()
const extraHovered = new Set()
const pickVec = new THREE.Vector3()

const SECTION_OF_TARGET = { About: 'about', Projects: 'projects', TOPICS: 'topics', SKILLS: 'skills', Contact: 'contact' }
function openTarget(target) {
  const name = SECTION_OF_TARGET[target.label]
  if (name) openSection(name)
}

// Buildings that can be picked now: the main targets outside project mode,
// the project buildings inside it.
function eligibleTargets() {
  return projectActive ? projectExtras : glowTargets
}

// The finished scene at rest: intro done, no panel or mode open, nothing
// moving. The idle drift only runs then.
function sceneAtRest() {
  return animDone && activeSection === null && slideDir === 0 && !projectActive && projectAnimDir === 0
}

// The eligible buildings under a screen point, nearest first.
function raycastAt(clientX, clientY) {
  pointer.x = (clientX / window.innerWidth) * 2 - 1
  pointer.y = -(clientY / window.innerHeight) * 2 + 1
  raycaster.setFromCamera(pointer, camera)
  const eligible = eligibleTargets()
  const hits = []
  for (const hit of raycaster.intersectObjects(eligible.map(t => t.mesh))) {
    // Double-sided meshes are hit twice (front and back face); keep the first.
    const t = eligible.find(e => e.mesh === hit.object)
    if (t && !hits.includes(t)) hits.push(t)
  }
  return hits
}

// What a click/tap at (clientX, clientY) picks. Raycast first; a touch that
// misses every building takes the eligible building whose on-screen centre is
// nearest, within 40px. `extraHits` lists every project building under the
// point (nearest first) so overlapping ones can be cycled.
function pickAt(clientX, clientY, isTouch) {
  let hits = raycastAt(clientX, clientY)
  if (hits.length === 0 && isTouch) {
    const eligible = eligibleTargets()
    const candidates = []
    eligible.forEach((t, i) => {
      pickVec.set(t.centroid.x, t.height * 0.5, -t.centroid.z)
      container.localToWorld(pickVec).project(camera)
      if (pickVec.z > 1) return // behind the camera / beyond the far plane
      candidates.push({
        id: String(i),
        x: (pickVec.x * 0.5 + 0.5) * window.innerWidth,
        y: (-pickVec.y * 0.5 + 0.5) * window.innerHeight,
      })
    })
    const id = nearestTarget({ x: clientX, y: clientY }, candidates, 40)
    if (id !== null) hits = [eligible[Number(id)]]
  }
  if (hits.length === 0) return {}
  return projectActive ? { extra: hits[0], extraHits: hits } : { target: hits[0] }
}

function clearHover() {
  hovered.clear()
  extraHovered.clear()
  renderer.domElement.style.cursor = 'default'
}

// Hover highlight: mouse only.
renderer.domElement.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse') return
  hovered.clear()
  extraHovered.clear()
  if (!animDone) {
    renderer.domElement.style.cursor = 'default'
    return
  }
  const hits = raycastAt(e.clientX, e.clientY)
  for (const t of hits) (projectActive ? extraHovered : hovered).add(t)
  renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'default'
})

renderer.domElement.addEventListener('pointerleave', clearHover)

// `click` is a PointerEvent in current browsers; older ones lack pointerType,
// so remember it from pointerdown.
let lastPointerType = 'mouse'
renderer.domElement.addEventListener('pointerdown', e => { lastPointerType = e.pointerType })

// Clicks on the city (canvas, building labels) do nothing during the intro,
// any slide or camera move, under an open section panel, and just after a
// panel finished opening. With a project's info panel open, the buildings
// still visible stay clickable (switching projects); the panel itself takes
// its own clicks, so none reach the canvas through it.
function clicksBlocked() {
  return !animDone || slideDir !== 0 || projectAnimDir !== 0 || activeSection !== null
    || performance.now() < clickBlockUntil
}

renderer.domElement.addEventListener('click', e => {
  if (clicksBlocked()) return
  const pointerType = e.pointerType || lastPointerType
  const isTouch = pointerType === 'touch'
  const { target, extra, extraHits } = pickAt(e.clientX, e.clientY, isTouch)
  if (target) openTarget(target)
  if (extra) {
    // Clicking the open one while another is also under the pointer switches to it.
    const other = extraHits.find(x => x !== extra)
    if (extra === infoTarget && other) openInfoPanel(other)
    else openInfoPanel(extra)
  }
})

const clock = new THREE.Clock()

// Seen this session or reduced motion: start in the finished state, fading in.
if (shouldSkipIntro({ storage: introStorage, reducedMotion: reduceMotion() })) {
  finishIntro()
  document.documentElement.classList.add('is-fading-in')
} else {
  skipBtn.hidden = false
}

// --- Idle drift ---
// Applied on top of `home` (never changing it): the home position rotated
// about the vertical axis through the look-at point. Only while the finished
// scene is at rest; anything else stops it at once (stopDrift).

const drift = createDrift()
const UP = new THREE.Vector3(0, 1, 0)
const driftVec = new THREE.Vector3()
let driftApplied = false // the camera is currently off home by a drift
let lastActivity = 0 // s, performance.now() clock

function noteActivity() { lastActivity = performance.now() / 1000 }
for (const type of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart']) {
  window.addEventListener(type, noteActivity, { passive: true, capture: true })
}

// Drift to zero now, camera back exactly at home.
function stopDrift() {
  drift.reset()
  if (!driftApplied) return
  driftApplied = false
  camera.position.copy(home.position)
  camera.lookAt(home.lookAt)
}

function updateDrift() {
  if (!sceneAtRest() || reduceMotion()) {
    stopDrift()
    return
  }
  const angle = drift.update(performance.now() / 1000, lastActivity, true)
  if (angle === 0 && !driftApplied) return
  if (!driftApplied) {
    // The scene starts moving under a mouse at rest: drop hover state instead
    // of leaving it on a building that moves away; the next mouse move picks again.
    clearHover()
    }
  driftVec.subVectors(home.position, home.lookAt).applyAxisAngle(UP, angle)
  camera.position.copy(home.lookAt).add(driftVec)
  camera.lookAt(home.lookAt)
  driftApplied = angle !== 0
}

function animate() {
  requestAnimationFrame(animate)
  const elapsed = clock.getElapsedTime()

  // edges fade in (fixed time); finishIntro() sets the final opacity itself
  if (!introFinished) {
    if (elapsed >= EDGES_START && elapsed < EDGES_START + EDGES_DUR) {
      const p = (elapsed - EDGES_START) / EDGES_DUR
      if (allBuildings.length > 0) allBuildings[0].line.material.opacity = p
    } else if (elapsed >= EDGES_START + EDGES_DUR) {
      if (allBuildings.length > 0) allBuildings[0].line.material.opacity = 1
    }
  }

  // phase 2+: snapshot 20% + state machine
  if (!introFinished && elapsed >= STATE_MACHINE_START) {
    for (const b of allBuildings) {
      if (b.colorPhase === 2) b.material.color.copy(b.baseColor)
    }

    if (subIdx === -1) {
      startSubtitle(0)
      stStart = elapsed
    }

    // 0: sub1 typing
    if (st === 0 && subTypingDone) {
      st = 1
      subHoldUntil = elapsed + 2.0
    }
    // 1: sub1 hold
    if (st === 1 && elapsed >= subHoldUntil) {
      subtitleEl.classList.remove('is-visible')
      st = 2
      stStart = elapsed
      startSubtitle(1)
    }
    // 2: sub2 typing
    if (st === 2 && subTypingDone && subIdx === 1) {
      st = 3
      subHoldUntil = elapsed + 2.0
    }
    // 3: sub2 hold
    if (st === 3 && elapsed >= subHoldUntil) {
      subtitleEl.classList.remove('is-visible')
      st = 4
      stStart = elapsed
    }
    // 4: wave overlay
    if (st === 4) {
      if (!overlayActive && !overlayDone) {
        startWaveTransition()
      }
      if (overlayDone) {
        for (const b of allBuildings) {
          b.material.color.copy(b.baseColor)
        }
        overlayActive = false
        overlayDone = false
        st = 5
        stStart = elapsed
      }
    }
    // 5: extrusion
    if (st === 5) {
      for (const b of allBuildings) {
        const start = stStart + b.extrudeDelay
        const p = elapsed <= start ? 0 : Math.min(1, (elapsed - start) / EXTRUDE_DUR)
        b.mesh.scale.z = p
        b.line.scale.z = p
      }
      for (const target of glowTargets) {
        const start = stStart + target.extrudeDelay
        const p = elapsed <= start ? 0 : Math.min(1, (elapsed - start) / EXTRUDE_DUR)
        for (const g of target.glows) g.mesh.scale.z = p
      }
      if (elapsed - stStart >= 3.2) {
        st = 6
        stStart = elapsed
        startSubtitle(2)
      }
    }
    // 6: glow + sub3 typing
    if (st >= 6 && st < 8) {
      for (const target of glowTargets) {
        target.material.color.copy(target.highlightColor)
        for (const g of target.glows) {
          g.mesh.visible = true
        }
      }
      const puls = Math.sin(elapsed * 2) * 0.5 + 0.5
      for (const target of glowTargets) {
        for (const g of target.glows) {
          g.material.opacity = g.baseOpacity * (0.85 + puls * 0.15)
          const s = 1 + puls * 0.002
          g.mesh.scale.set(s, s, s)
        }
      }
      if (st === 6 && subTypingDone && subIdx === 2) {
        st = 7
        subHoldUntil = elapsed + 2.0
      }
    }
    // 7: sub3 hold
    if (st === 7 && elapsed >= subHoldUntil) {
      subtitleEl.classList.remove('is-visible')
      st = 8
      if (!titleStarted) runTitleWriter()
    }
    // 8: title typing - glow static
    if (st === 8) {
      for (const target of glowTargets) {
        target.material.color.copy(target.highlightColor)
        for (const g of target.glows) {
          g.mesh.visible = true
          g.material.opacity = g.baseOpacity
        }
      }
    }
  }

  // 1s after title completes, enable bounce/hover/click
  if (!introFinished && titleComplete) {
    if (titleEndTime === 0) titleEndTime = elapsed
    if (elapsed - titleEndTime >= 1.0) finishIntro()
  }

  // slide scene for side panels
  if (slideDir !== 0) {
    const t = slideDuration > 0 ? Math.min(1, (elapsed - slideStartTime) / slideDuration) : 1
    applySlide(slideSection, slideDir, easeInOutQuad(t), t)
    if (t >= 1) finishSlide()
  }

  // project mode camera zoom (and view offset, compact)
  if (projectAnimDir !== 0) {
    const t = projectAnimDur > 0 ? Math.min(1, (elapsed - projectAnimStart) / projectAnimDur) : 1
    const et = easeInOutQuad(t)
    camera.position.lerpVectors(projCamA, projCamB, et)
    projLook.lerpVectors(projLookA, projLookB, et)
    camera.lookAt(projLook)
    projOff.lerpVectors(projOffA, projOffB, et)
    applyViewOffset(projOff)
    if (t >= 1) {
      if (projectAnimDir === 1) clickBlockUntil = performance.now() + CLICK_GRACE_MS
      projectAnimDir = 0
    }
  }

  updateDrift()
  if (infoPositionDirty || projectAnimDir !== 0) updateInfoPanelPosition()

  if (st < 9) {
    if (overlayActive && overlayQuad) {
      renderer.render(overlayScene, overlayCamera)
    } else {
      renderer.render(scene, camera)
      labelRenderer.render(scene, camera)
    }
    return
  }

  // post-animation: glow pulse, hover, bounce (static under reduced motion)
  const still = reduceMotion()
  const t = still ? 0.5 : Math.sin(elapsed * 2) * 0.5 + 0.5

  for (const target of glowTargets) {
    const isHovered = !projectActive && hovered.has(target)
    const boost = isHovered ? 1.8 : 1
    const intensity = 0.85 + t * 0.15 * boost

    for (const g of target.glows) {
      g.material.opacity = g.baseOpacity * intensity
      const s = 1 + t * 0.002 * boost
      g.mesh.scale.set(s, s, s)
    }

    if (isHovered) {
      const c = target.highlightColor.clone()
      c.lerp(new THREE.Color(0xffffff), 0.4)
      target.material.color.copy(c)
    } else {
      target.material.color.copy(target.highlightColor)
    }
  }

  // project extras glow + hover (only during project mode)
  if (projectActive) {
    for (const extra of projectExtras) {
      const isHovered = extraHovered.has(extra)
      const boost = isHovered ? 1.8 : 1
      const intensity = 0.85 + t * 0.15 * boost
      for (const g of extra.glows) {
        g.mesh.visible = true
        g.material.opacity = g.baseOpacity * intensity
        const s = 1 + t * 0.002 * boost
        g.mesh.scale.set(s, s, s)
      }
      const c = extra.highlightColor.clone()
      c.lerp(new THREE.Color(0xffffff), isHovered ? 0.4 : 0.2)
      extra.material.color.copy(c)
    }
  }
  // extra labels bounce
  for (const l of extraLabels) {
    l.label.position.y = l.baseY + (still ? 0 : Math.sin(elapsed * 1.5) * 2)
  }

  for (const l of labels) {
    const bounce = still ? 0 : Math.sin(elapsed * 1.5 + l.target.centroid.x) * 4
    l.label.position.y = l.baseY + bounce
  }

  renderer.render(scene, camera)
  labelRenderer.render(scene, camera)
}
animate()
// The first frame ran: from now on a runtime error no longer switches the page
// to the plain fallback (index.html <head> script).
window.__appReady = true
