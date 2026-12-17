import { test, expect } from 'vitest'
import { splitAt } from '../src/typewriter.js'

test('splitAt', () => {
  expect(splitAt('hello', 2)).toEqual({ typed: 'he', rest: 'llo' })
  expect(splitAt('hello', 0)).toEqual({ typed: '', rest: 'hello' })
  expect(splitAt('hello', 99)).toEqual({ typed: 'hello', rest: '' })
})
