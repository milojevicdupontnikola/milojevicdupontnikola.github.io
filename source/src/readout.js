// Top-left corner (px) of a `width` x `height` box shown `gap` px above the
// point (x, y), centred on it, kept `margin` px inside the viewport. Below the
// point when there is no room above.
export function placeReadout({ x, y, width, height, vw, vh, gap = 14, margin = 4 }) {
  const left = Math.max(margin, Math.min(x - width / 2, vw - width - margin))
  let top = y - gap - height
  if (top < margin) top = y + gap
  top = Math.max(margin, Math.min(top, vh - height - margin))
  return { left, top }
}
