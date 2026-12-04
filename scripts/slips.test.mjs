// Reads every fake store slip with ZXing and checks that the scan rules land on its part number.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader'
import { pickPart, readCounter } from '../parts/scan.ts'
import { slips } from './slips.mjs'

prepareZXingModule({
  overrides: { wasmBinary: readFileSync(new URL('../node_modules/zxing-wasm/dist/reader/zxing_reader.wasm', import.meta.url)) },
  fireImmediately: true,
})

const list = name => JSON.parse(readFileSync(new URL(`../parts/${name}`, import.meta.url)))
const toClean = new Set([...list('export.json'), ...list('extra.json')])

for (const slip of await slips()) {
  test(`ZXing reads ${slip.name}`, async () => {
    const codes = (await readBarcodes(new Uint8Array(slip.jpg), { formats: ['Code39'], maxNumberOfSymbols: 10 }))
      .filter(c => c.isValid)
      .map(c => c.text)
    // A still image is one frame: one read is all it can give.
    assert.equal(pickPart(readCounter()(codes), toClean, 1), slip.expected, `codes read: ${JSON.stringify(codes)}`)
  })
}
