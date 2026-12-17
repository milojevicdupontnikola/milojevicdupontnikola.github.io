import { test, expect } from 'vitest'
import { homeCamera } from '../src/cameraFit.js'

test('wide screens get the existing desktop camera exactly', () => {
  expect(homeCamera({ aspect: 16 / 9, fitHalfWidth: 250 }).position).toEqual([0, 280, 540])
  expect(homeCamera({ aspect: 1.0, fitHalfWidth: 250 }).position).toEqual([0, 280, 540])
})
test('portrait pulls back to fit width and tilts to 55 degrees', () => {
  const [x, y, z] = homeCamera({ aspect: 0.46, fitHalfWidth: 250 }).position
  expect(x).toBe(0); expect(y).toBeCloseTo(1074.8, 0); expect(z).toBeCloseTo(752.6, 0)
})
test('distance never shrinks below desktop', () => {
  const [, y, z] = homeCamera({ aspect: 3, fitHalfWidth: 10 }).position
  expect(Math.hypot(y, z)).toBeCloseTo(Math.hypot(280, 540), 5)
})
