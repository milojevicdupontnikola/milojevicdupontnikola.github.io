// Shared open/close/focus behaviour for the side panels and the project info
// panel. Visual movement (scene slide/scale, panel slide) stays with the caller;
// this module toggles `is-open`, wires `[data-close]` buttons and Esc, sets the
// dialog semantics, and moves keyboard focus in on open and back on close.
//
// `canClose` lets the caller veto a close request (e.g. while a slide is still
// running); a direct `close()` call is never vetoed.
export function createPanel(el, { side, onClosed, canClose = () => true } = {}) {
  el.setAttribute('role', 'dialog')
  el.tabIndex = -1
  if (side) el.dataset.side = side
  // A static name: the heading types in, so pointing aria-labelledby at it
  // would give a partial name while it types.
  if (!el.hasAttribute('aria-label')) {
    const heading = el.querySelector('h2')
    if (heading) el.setAttribute('aria-label', heading.textContent.trim())
  }

  let isOpen = false
  let returnFocus = null

  function open() {
    if (isOpen) return
    isOpen = true
    returnFocus = document.activeElement
    el.classList.add('is-open')
    el.focus({ preventScroll: true })
  }

  function close() {
    if (!isOpen) return
    isOpen = false
    el.classList.remove('is-open')
    // Before focus moves: the caller may un-hide what focus returns to.
    if (onClosed) onClosed()
    if (el.contains(document.activeElement)) {
      if (returnFocus && returnFocus !== document.body && returnFocus.isConnected) {
        returnFocus.focus({ preventScroll: true })
      } else {
        document.activeElement.blur()
      }
    }
    returnFocus = null
  }

  function requestClose() {
    if (isOpen && canClose()) close()
  }

  for (const btn of el.querySelectorAll('[data-close]')) {
    btn.addEventListener('click', requestClose)
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && isOpen) requestClose()
  })

  return { open, close, isOpen: () => isOpen, el }
}
