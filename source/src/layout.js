// Compact (phone-class) layout: narrow viewports, short landscape phones,
// and portrait tablets up to 768px wide.
export function isCompact(width, height) {
  return width < 768 || height < 500 || (width <= 768 && height > width)
}
