import { test, expect } from 'vitest'
import { isCompact } from '../src/layout.js'

test.each([
  [375, 812, true], [812, 375, true], [768, 1024, true], [767, 600, true],
  [1280, 800, false], [1024, 768, false], [1920, 1080, false], [768, 500, false],
  [800, 1200, true], [1024, 1366, true], [1366, 1024, false], [500, 500, true],
])('isCompact(%i,%i) = %s', (w, h, want) => expect(isCompact(w, h)).toBe(want))
