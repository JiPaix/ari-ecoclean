// Shared by the scanner (App.tsx) and the list builder (scripts/parts.mjs).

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
