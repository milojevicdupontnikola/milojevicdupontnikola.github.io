import { test, expect } from 'vitest'
import { shouldSkipIntro, markIntroSeen } from '../src/introState.js'

const mem = () => { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v } } }
const broken = { getItem() { throw new Error('denied') }, setItem() { throw new Error('denied') } }
test('first visit plays', () => expect(shouldSkipIntro({ storage: mem(), reducedMotion: false })).toBe(false))
test('seen in this session skips', () => { const s = mem(); markIntroSeen(s); expect(shouldSkipIntro({ storage: s, reducedMotion: false })).toBe(true) })
test('reduced motion skips', () => expect(shouldSkipIntro({ storage: mem(), reducedMotion: true })).toBe(true))
test('broken storage plays and does not throw', () => {
  expect(shouldSkipIntro({ storage: broken, reducedMotion: false })).toBe(false)
  expect(() => markIntroSeen(broken)).not.toThrow()
})
