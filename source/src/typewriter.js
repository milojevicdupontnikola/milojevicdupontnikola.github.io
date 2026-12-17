export function splitAt(text, n) {
  return { typed: text.slice(0, n), rest: text.slice(n) }
}

// Types the element's existing text in place. Every text node (including
// those inside child elements such as the tagline arrow span) is split into
// a typed part and a `visibility: hidden` remainder, so the full text keeps
// its layout and wrapped lines never reflow. A zero-width cursor sits at the
// boundary. The element gets `is-typing` while running and `is-typed` once
// finished or cancelled; CSS uses these to hide `.typed` elements until then.
// Returns a cancel function that shows the full text with no cursor.
export function typeInto(el, { msPerChar, onDone } = {}) {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  const originals = []
  while (walker.nextNode()) originals.push(walker.currentNode)

  const parts = originals.map(node => {
    const typed = document.createTextNode('')
    const rest = document.createElement('span')
    rest.className = 'tw-rest'
    node.replaceWith(typed, rest)
    return { node, text: node.nodeValue, typed, rest }
  })
  const total = parts.reduce((sum, p) => sum + p.text.length, 0)

  const cursor = document.createElement('span')
  cursor.className = 'tw-cursor'
  cursor.setAttribute('aria-hidden', 'true')

  let n = 0
  let timer = null
  let finished = false

  function render() {
    let offset = 0
    let cursorPlaced = false
    for (const p of parts) {
      const { typed, rest } = splitAt(p.text, Math.max(0, n - offset))
      p.typed.nodeValue = typed
      p.rest.textContent = rest
      if (!cursorPlaced && rest.length > 0) {
        p.rest.before(cursor)
        cursorPlaced = true
      }
      offset += p.text.length
    }
  }

  function restore() {
    finished = true
    clearInterval(timer)
    cursor.remove()
    for (const p of parts) {
      p.typed.replaceWith(p.node)
      p.rest.remove()
    }
    el.classList.remove('is-typing')
    el.classList.add('is-typed')
  }

  el.classList.remove('is-typed')
  el.classList.add('is-typing')
  render()
  timer = setInterval(() => {
    n++
    render()
    if (n >= total) {
      restore()
      if (onDone) onDone()
    }
  }, msPerChar)

  return function cancel() {
    if (!finished) restore()
  }
}
