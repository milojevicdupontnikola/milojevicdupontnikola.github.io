import { test, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8')

// Browsers without dvh (iOS < 15.4, Chrome < 108) drop the dvh declaration;
// the same declaration in vh just before it keeps a value for them.
test('every dvh declaration has a vh fallback right before it', () => {
  const decls = css.split(/[;{}]/).map(d => d.trim())
  let count = 0
  decls.forEach((d, i) => {
    if (!/\ddvh\b/.test(d)) return
    count++
    expect(decls[i - 1]).toBe(d.replace(/(\d)dvh\b/g, '$1vh'))
  })
  expect(count).toBeGreaterThan(0)
})
