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

import { fitExtent } from '../src/cameraFit.js'

test('fitExtent: extent already filling the region needs no change', () => {
  const r = { left: 0.1, right: 0.9, top: 0.2, bottom: 0.4 }
  expect(fitExtent(r, r)).toEqual({ scale: 1, dx: 0, dy: 0 })
})
test('fitExtent: scale is set by the tighter axis', () => {
  const region = { left: 0, right: 1, top: 0, bottom: 0.5 }
  // 0.5 wide (half the region width) but 0.5 tall (the whole region height)
  const { scale } = fitExtent({ left: 0.25, right: 0.75, top: 0.25, bottom: 0.75 }, region)
  expect(scale).toBeCloseTo(1, 10)
  expect(fitExtent({ left: 0, right: 1, top: 0.3, bottom: 0.4 }, region).scale).toBeCloseTo(1, 10)
  expect(fitExtent({ left: 0.4, right: 0.6, top: 0.45, bottom: 0.55 }, region).scale).toBeCloseTo(0.2, 10)
})
test('fitExtent: shift moves the extent centre onto the region centre', () => {
  const { dx, dy } = fitExtent(
    { left: 0.4, right: 0.6, top: 0.4, bottom: 0.6 },
    { left: 0, right: 0.5, top: 0.1, bottom: 0.45 },
  )
  expect(dx).toBeCloseTo(0.25, 10) // 0.5 -> 0.25
  expect(dy).toBeCloseTo(0.225, 10) // 0.5 -> 0.275
})

test('mid-range aspect gives an elevation between desktop and 55 degrees', () => {
  const [x, y, z] = homeCamera({ aspect: 0.75, fitHalfWidth: 250 }).position
  const elev = Math.atan2(y, z)
  expect(x).toBe(0)
  expect(elev).toBeGreaterThan(Math.atan2(280, 540))
  expect(elev).toBeLessThan((55 * Math.PI) / 180)
})
