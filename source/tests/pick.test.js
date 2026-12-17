import { test, expect } from 'vitest'
import { nearestTarget } from '../src/pick.js'

const c = [{ id: 'a', x: 100, y: 100 }, { id: 'b', x: 130, y: 100 }]
test('picks nearest within range', () => expect(nearestTarget({ x: 120, y: 100 }, c)).toBe('b'))
test('null when all are beyond maxDist', () => expect(nearestTarget({ x: 300, y: 300 }, c)).toBeNull())
test('exactly maxDist counts', () => expect(nearestTarget({ x: 60, y: 100 }, c)).toBe('a'))
test('empty list', () => expect(nearestTarget({ x: 0, y: 0 }, [])).toBeNull())
