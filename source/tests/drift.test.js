import { test, expect } from 'vitest'
import { createDrift, DRIFT } from '../src/drift.js'

const DEG = Math.PI / 180

// Runs a drift from t=0 (last activity at 0, enabled throughout) to `until`,
// in 1/60 s frames, and returns the drift object.
function run(until, { lastActivity = 0, enabled = true } = {}) {
  const d = createDrift()
  for (let t = 0; t <= until + 1e-9; t += 1 / 60) d.update(t, lastActivity, enabled)
  return d
}

test('values from the brief', () => {
  expect(DRIFT).toMatchObject({ idleS: 4, easeInS: 2, easeOutS: 0.6, amplitudeDeg: 3, speed: 0.1 })
})

test('zero before the idle threshold', () => {
  const d = createDrift()
  for (let t = 0; t < 4; t += 0.05) {
    expect(d.update(t, 0, true)).toBe(0)
    expect(d.weight).toBe(0)
  }
})

test('eases in over 2s after the idle threshold', () => {
  const d = createDrift()
  d.update(0, 0, true)
  d.update(4, 0, true)
  expect(d.weight).toBe(0)
  d.update(5, 0, true)
  expect(d.weight).toBeGreaterThan(0)
  expect(d.weight).toBeLessThan(1)
  d.update(6, 0, true)
  expect(d.weight).toBe(1)
  d.update(10, 0, true)
  expect(d.weight).toBe(1)
})

test('angle never exceeds 3 degrees and reaches it', () => {
  const d = createDrift()
  let max = 0
  for (let t = 0; t < 200; t += 0.1) max = Math.max(max, Math.abs(d.update(t, 0, true)))
  expect(max).toBeLessThanOrEqual(3 * DEG + 1e-12)
  expect(max).toBeGreaterThan(2.99 * DEG)
})

test('angle follows sin(t * 0.1) * 3deg, t from the start of the drift', () => {
  const d = createDrift()
  d.update(0, 0, true)
  const t = 4 + 12 // 12 s into the drift, weight 1
  expect(d.update(t, 0, true)).toBeCloseTo(Math.sin(12 * 0.1) * 3 * DEG, 12)
})

test('zero when disabled, whatever the idle time', () => {
  const d = run(30)
  expect(d.update(30.1, 0, false)).toBe(0)
  expect(d.weight).toBe(0)
  expect(run(30, { enabled: false }).weight).toBe(0)
})

test('idle time counts from when the drift became allowed, not from the last activity', () => {
  const d = createDrift()
  d.update(0, 0, false)
  d.update(20, 0, false) // e.g. a panel was open for 20 s with no input
  expect(d.update(20.1, 0, true)).toBe(0) // just re-enabled: no jump
  expect(d.update(23.9, 0, true)).toBe(0)
  d.update(25, 0, true)
  expect(d.weight).toBeGreaterThan(0)
  expect(d.weight).toBeLessThan(1)
})

test('activity eases back to zero over 0.6s', () => {
  const d = run(30) // drifting, weight 1
  const before = Math.abs(d.update(30, 0, true))
  expect(before).toBeGreaterThan(0)
  const activity = 30.01
  d.update(30.01, activity, true)
  d.update(30.3, activity, true)
  expect(d.weight).toBeGreaterThan(0)
  expect(d.weight).toBeLessThan(1)
  expect(d.update(30.61, activity, true)).toBe(0)
  expect(d.weight).toBe(0)
  // Stays zero while activity continues, and the idle wait starts again.
  expect(d.update(33, 32.9, true)).toBe(0)
  expect(d.update(36.8, 32.9, true)).toBe(0)
})

test('ease-back is not restarted by continuing activity', () => {
  const d = run(30)
  d.update(30.0, 30.0, true)
  d.update(30.2, 30.2, true)
  d.update(30.4, 30.4, true)
  expect(d.update(30.61, 30.6, true)).toBe(0)
})

test('reset() returns to zero at once', () => {
  const d = run(30)
  d.reset()
  expect(d.weight).toBe(0)
  expect(d.update(30.05, 0, true)).toBe(0) // counts as freshly enabled
})
