// Entry point of the self-test build (.github/workflows/scan-test.yml), never of the app: reads
// the fake store slips of selftest/slips.json with ML Kit, the app's own scanner, and logs one
// "SCANTEST" line per slip, then "SCANTEST DONE".
import { useEffect } from 'react'
import { Text } from 'react-native'
import { registerRootComponent } from 'expo'
import { loadImage } from 'react-native-nitro-image'
import { createBarcodeScanner } from 'react-native-vision-camera-barcode-scanner'
import { toClean } from '../parts'
import { barcodeFormats, pickPart, readCounter } from '../parts/scan'

type Slip = { name: string; expected: string; width: number; height: number; jpg: string }
// Written by `npm run slips` just before the test build, so a plain require: tsc never sees it.
const slips: Slip[] = require('./slips.json')

async function run() {
  const scanner = createBarcodeScanner({ barcodeFormats })
  let passed = 0
  for (const { name, expected, width, height, jpg } of slips) {
    const bytes = Uint8Array.from(atob(jpg), c => c.charCodeAt(0))
    const image = await loadImage({ encodedImageData: { buffer: bytes.buffer, width, height, imageFormat: 'jpg' } })
    const codes = (await scanner.scanCodesInImageAsync(image)).map(b => b.rawValue ?? '')
    // A still image is one frame: one read is all it can give.
    const ok = pickPart(readCounter()(codes), toClean, 1) === expected
    if (ok) passed++
    console.log(`SCANTEST ${ok ? 'PASS' : 'FAIL'} ${name}: ${JSON.stringify(codes)}`)
  }
  console.log(`SCANTEST DONE ${passed}/${slips.length}`)
}

function SelfTest() {
  useEffect(() => {
    run().catch(error => console.log(`SCANTEST ERROR ${error}`))
  }, [])
  return <Text>Self-test</Text>
}

registerRootComponent(SelfTest)
