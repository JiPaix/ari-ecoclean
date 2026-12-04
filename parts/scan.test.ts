import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isPartNumber, partNumber, pickPart, readCounter } from './scan.ts'

// The five barcodes of a store slip, as decoded from photographed slips.
const slip = ['20002620436', '350A37129200', '   1', '0016596056', 'PL6GHMGA1']

test('only the part number of a store slip passes', () => {
  assert.deepEqual(slip.filter(isPartNumber), ['350A37129200'])
})

test('the ignore rules hold', () => {
  for (const code of ['A12', '000A1234', '2000A1234', '02000A123', 'X1MAD234', 'X1CGA234', 'PL6GHMGA1', '0015504195'])
    assert.equal(isPartNumber(code), false, code)
  for (const code of ['330A33318500', 'M632A3320101', 'AA0296F3101A001', '569K32100103A2'])
    assert.equal(isPartNumber(code), true, code)
})

test('a variant or document suffix reduces to the part number', () => {
  assert.equal(partNumber('332A32216720-AA_DL200'), '332A32216720')
  assert.equal(partNumber('332A32430800 _DL200'), '332A32430800')
  assert.equal(partNumber('332A32216720'), '332A32216720')
})

// Read counts as the scanner builds them, frame after frame.
function reads(...frames: string[][]) {
  const count = readCounter()
  let counts = count([])
  for (const frame of frames) counts = count(frame)
  return counts
}

test('a code read once is not confirmed', () => {
  assert.equal(pickPart(reads(['350A3000100', '20002620436'], ['350A30000100']), new Set()), undefined)
  assert.equal(pickPart(reads(['350A3000100', '350A3000100']), new Set()), undefined, 'twice in one frame is one read')
  assert.equal(pickPart(reads(['350A3000100'], ['350A30000100'], ['350A30000100', '20002620436']), new Set()), '350A30000100')
})

test('the most read part wins, even over a listed misread', () => {
  const misread = new Set(['350A3000100'])
  assert.equal(pickPart(reads(...Array(8).fill(['350A30000100']), ['350A3000100'], ['350A3000100']), misread), '350A30000100')
})

test('a listed part wins a tie', () => {
  const toClean = new Set(['332A32218600'])
  assert.equal(pickPart(reads(['350A37129200', '332A32218600-AA'], ['332A32218600-AA', '350A37129200']), toClean), '332A32218600-AA')
})

test('only part numbers answer', () => {
  assert.equal(pickPart(reads(slip, slip), new Set()), '350A37129200')
  assert.equal(pickPart(reads(['20002620436', '   1'], ['20002620436', '   1']), new Set()), undefined)
})
