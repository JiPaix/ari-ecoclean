// Scan rules, shared by the app (App.tsx, selftest/), the list builder (scripts/parts.mjs)
// and the tests.
import type { TargetBarcodeFormat } from 'react-native-vision-camera-barcode-scanner'

// Every barcode on the store slip is Code 39. Kept at module level: the scanner output is
// rebuilt whenever this array changes identity.
export const barcodeFormats: TargetBarcodeFormat[] = ['code-39']

// The document carries other barcodes: the order number, quantity and lot hold no letter, and
// the store code (such as "PL6GHMGA1") holds MGA, MAD or CGA. Only part numbers pass.
export function isPartNumber(code: string): boolean {
  return (
    code.length >= 5 &&
    /[A-Z]/.test(code) &&
    !code.startsWith('000') &&
    !code.startsWith('2000') &&
    !code.startsWith('02000') &&
    !code.includes('MAD') &&
    !code.includes('CGA') &&
    !code.includes('MGA')
  )
}

// "332A32216720-AA_DL200" is part 332A32216720: drop the document suffix, then the variant.
export function partNumber(code: string): string {
  return code.split('_')[0].split('-')[0].trim()
}

// Takes the codes of each frame and returns every code's read count so far, a code counted
// once per frame. Counting keeps each frame's cost to its own codes, however long the scan lasts.
export function readCounter(): (codes: string[]) => ReadonlyMap<string, number> {
  const counts = new Map<string, number>()
  return codes => {
    for (const code of new Set(codes.map(c => c.trim()))) counts.set(code, (counts.get(code) ?? 0) + 1)
    return counts
  }
}

// The part number to answer with, among the codes read at least minReads times: the most read,
// a part on the cleaning list breaking a tie. Code 39 carries no check digit, so a misread (such
// as "350A3000100" for "350A30000100") looks valid, but it seldom recurs as often as the code
// it garbles.
export function pickPart(reads: ReadonlyMap<string, number>, toClean: ReadonlySet<string>, minReads = 2): string | undefined {
  let best: string | undefined
  let bestScore = 0
  for (const [code, count] of reads) {
    if (count < minReads || !isPartNumber(code)) continue
    const score = count * 2 + (toClean.has(partNumber(code)) ? 1 : 0)
    if (score > bestScore) [best, bestScore] = [code, score]
  }
  return best
}
