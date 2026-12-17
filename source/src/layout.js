// Compact (phone-class) layout: narrow viewports, any portrait viewport,
// and short landscape phones. This is the readable statement of the rule; the
// app itself uses COMPACT_QUERY through matchMedia (tests pin both, and pin
// the query to style.css).
export function isCompact(width, height) {
  return width < 768 || height > width || height < 500
}

// The same rule as a media query; style.css uses this exact string (a test
// checks it) and main.js reads it with matchMedia, so CSS and JS always agree,
// including for an exactly square viewport (portrait in CSS).
export const COMPACT_QUERY = '(max-width: 767.98px), (orientation: portrait), (max-height: 499.98px)'

// Short landscape phones (compact): project mode puts its bar and info sheet
// in the right half instead of at the bottom. Mirrored in style.css.
export const SIDE_SHEET_QUERY = '(orientation: landscape) and (max-height: 499.98px)'
