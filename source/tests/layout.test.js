import { test, expect } from 'vitest'
import { isCompact } from '../src/layout.js'

test.each([
  [375, 812, true], [812, 375, true], [768, 1024, true], [767, 600, true],
  [1280, 800, false], [1024, 768, false], [1920, 1080, false], [768, 500, false],
  [800, 1200, true], [1024, 1366, true], [1366, 1024, false], [500, 500, true],
])('isCompact(%i,%i) = %s', (w, h, want) => expect(isCompact(w, h)).toBe(want))

import { readFileSync } from 'node:fs'
import { COMPACT_QUERY, SIDE_SHEET_QUERY } from '../src/layout.js'

test('style.css uses the same compact media query as the JS', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8')
  expect(css).toContain(`@media ${COMPACT_QUERY} {`)
})

test('style.css uses the same side-sheet media query as the JS', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8')
  expect(css).toContain(`@media ${SIDE_SHEET_QUERY} {`)
})
