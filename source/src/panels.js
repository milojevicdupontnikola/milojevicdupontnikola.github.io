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
  if (!el.hasAttribute('aria-label') && !el.hasAttribute('aria-labelledby')) {
    const heading = el.querySelector('h2[id]')
    if (heading) el.setAttribute('aria-labelledby', heading.id)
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
    if (el.contains(document.activeElement)) {
      if (returnFocus && returnFocus !== document.body && returnFocus.isConnected) {
        returnFocus.focus({ preventScroll: true })
      } else {
        document.activeElement.blur()
      }
    }
    returnFocus = null
    if (onClosed) onClosed()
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
