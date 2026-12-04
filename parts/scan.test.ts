import assert from 'node:assert/strict'
import { test } from 'node:test'
import { confirmer, isPartNumber, partNumber, pickPart } from './scan.ts'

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

test('a listed part wins over another part number seen first', () => {
  const toClean = new Set(['332A32218600'])
  assert.equal(pickPart(['350A37129200', ...slip, '332A32218600-AA'], toClean), '332A32218600-AA')
})

test('a code read once is not confirmed', () => {
  const confirm = confirmer()
  assert.deepEqual(confirm(['350A3000100', '20002620436']), [])
  assert.deepEqual(confirm(['350A30000100']), [])
  const confirmed = confirm(['350A30000100', '20002620436'])
  assert.deepEqual(confirmed, ['350A30000100', '20002620436'])
  assert.equal(pickPart(confirmed, new Set()), '350A30000100')
  assert.deepEqual(confirmer()(['350A3000100', '350A3000100']), [])
})

test('without a listed part, the first part number answers', () => {
  assert.equal(pickPart(slip, new Set()), '350A37129200')
  assert.equal(pickPart(['20002620436', '   1'], new Set()), undefined)
})
