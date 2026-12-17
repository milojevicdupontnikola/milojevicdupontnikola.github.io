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

// Feeds frames every 1/60 s from `from` (exclusive) to `to` (inclusive).
function step(d, from, to, lastActivity = 0, enabled = true) {
  let v = 0
  for (let t = from + 1 / 60; t <= to + 1e-9; t += 1 / 60) v = d.update(t, lastActivity, enabled)
  return v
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
  step(d, 0, 4)
  expect(d.weight).toBe(0)
  step(d, 4, 5)
  expect(d.weight).toBeGreaterThan(0)
  expect(d.weight).toBeLessThan(1)
  step(d, 5, 6.1)
  expect(d.weight).toBe(1)
  step(d, 6.1, 10)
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
  step(d, 0, 15.9)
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
  expect(step(d, 20.1, 23.9)).toBe(0)
  step(d, 23.9, 25)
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

test('a long frame gap (hidden tab) restarts the idle wait instead of jumping', () => {
  const d = run(30) // drifting at full weight
  const before = Math.abs(d.update(30.02, 0, true))
  expect(before).toBeGreaterThan(0)
  // Tab hidden: no frames for 40 s, no input. The next frame must not jump.
  expect(d.update(70.02, 0, true)).toBe(0)
  expect(d.weight).toBe(0)
  // Drift restarts from zero after a new idle wait, easing in again.
  expect(step(d, 70.02, 73.9)).toBe(0)
  step(d, 73.9, 75)
  expect(d.weight).toBeGreaterThan(0)
  expect(d.weight).toBeLessThan(1)
})

test('a gap while not yet drifting also restarts the idle wait', () => {
  const d = createDrift()
  d.update(0, 0, true)
  d.update(1, 0, true)
  expect(d.update(60, 0, true)).toBe(0) // would otherwise be mid-drift
  expect(step(d, 60, 63.9)).toBe(0)
})
