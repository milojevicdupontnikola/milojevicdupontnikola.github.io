// Compact (phone-class) layout: narrow viewports, any portrait viewport,
// and short landscape phones.
export function isCompact(width, height) {
  return width < 768 || height > width || height < 500
}
