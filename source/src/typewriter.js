export function splitAt(text, n) {
  return { typed: text.slice(0, n), rest: text.slice(n) }
}
