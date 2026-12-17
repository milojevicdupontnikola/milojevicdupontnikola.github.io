import { test, expect } from 'vitest'
import { placeReadout } from '../src/readout.js'

const vw = 1280
const vh = 800
const box = { width: 80, height: 20 }

test('centred 14px above the point', () => {
  expect(placeReadout({ x: 600, y: 400, ...box, vw, vh })).toEqual({ left: 560, top: 366 })
})

test('clamped at the left and right edges', () => {
  expect(placeReadout({ x: 2, y: 400, ...box, vw, vh }).left).toBe(4)
  expect(placeReadout({ x: 1279, y: 400, ...box, vw, vh }).left).toBe(vw - 80 - 4)
})

test('flips below the point when there is no room above', () => {
  expect(placeReadout({ x: 600, y: 20, ...box, vw, vh }).top).toBe(34)
})

test('stays inside at the bottom edge', () => {
  const { top } = placeReadout({ x: 600, y: vh - 1, ...box, vw, vh })
  expect(top + box.height).toBeLessThanOrEqual(vh - 4)
})

test('inside the viewport everywhere on a phone', () => {
  for (let x = 0; x <= 375; x += 15) {
    for (let y = 0; y <= 812; y += 29) {
      const { left, top } = placeReadout({ x, y, ...box, vw: 375, vh: 812 })
      expect(left).toBeGreaterThanOrEqual(4)
      expect(left + box.width).toBeLessThanOrEqual(375 - 4)
      expect(top).toBeGreaterThanOrEqual(4)
      expect(top + box.height).toBeLessThanOrEqual(812 - 4)
    }
  }
})
