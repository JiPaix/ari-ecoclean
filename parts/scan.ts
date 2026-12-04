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

// The codes read at least twice. Code 39 carries no check digit, so a misread (such as
// "350A3000100" for "350A30000100") looks valid; it seldom repeats identically.
export function readTwice(codes: string[]): string[] {
  return codes.filter((code, i) => codes.indexOf(code) !== i)
}

// The part number among scanned codes: one on the cleaning list wins over any other.
export function pickPart(codes: string[], toClean: ReadonlySet<string>): string | undefined {
  const parts = codes.map(c => c.trim()).filter(isPartNumber)
  return parts.find(c => toClean.has(partNumber(c))) ?? parts[0]
}
