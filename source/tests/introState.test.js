import { test, expect } from 'vitest'
import { shouldSkipIntro, markIntroSeen, clearIntroSeen } from '../src/introState.js'

const mem = () => { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v }, removeItem: k => { delete m[k] } } }
const broken = { getItem() { throw new Error('denied') }, setItem() { throw new Error('denied') }, removeItem() { throw new Error('denied') } }
test('first visit plays', () => expect(shouldSkipIntro({ storage: mem(), reducedMotion: false })).toBe(false))
test('seen in this session skips', () => { const s = mem(); markIntroSeen(s); expect(shouldSkipIntro({ storage: s, reducedMotion: false })).toBe(true) })
test('reduced motion skips', () => expect(shouldSkipIntro({ storage: mem(), reducedMotion: true })).toBe(true))
test('broken storage plays and does not throw', () => {
  expect(shouldSkipIntro({ storage: broken, reducedMotion: false })).toBe(false)
  expect(() => markIntroSeen(broken)).not.toThrow()
  expect(() => clearIntroSeen(broken)).not.toThrow()
  expect(() => clearIntroSeen(null)).not.toThrow()
})
test('clearing makes the intro play again', () => { const s = mem(); markIntroSeen(s); clearIntroSeen(s); expect(shouldSkipIntro({ storage: s, reducedMotion: false })).toBe(false) })
