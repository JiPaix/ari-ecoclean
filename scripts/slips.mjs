// Draws fake store slips ("bon d'accompagnement magasin"): the five Code 39 barcodes of the real
// slip, with made-up order, lot and part numbers, each straight, tilted, blurred, far and under
// glare. scripts/slips.test.mjs reads them with ZXing; run directly, this writes them to
// selftest/slips.json for the ML Kit self-test build.
import { writeFileSync } from 'node:fs'
import sharp from 'sharp'

// A4 at 200 dpi. Bars are 3 px narrow and 9 px wide, a 3:1 ratio as on a normal print.
const W = 1654
const H = 2339
const NARROW = 3
const WIDE = 9

// One part on the cleaning list, one not on it.
const contents = [
  { name: 'listed', of: '20009990001', part: '332A32218600', quantity: '   2', lot: '0019990001' },
  { name: 'unlisted', of: '20009990002', part: '350A30000100', quantity: '   1', lot: '0019990002' },
]

// Code 39: nine elements per character, bar first, a set bit for a wide one (ZXing's table).
const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%*'
const PATTERNS = [
  0x034, 0x121, 0x061, 0x160, 0x031, 0x130, 0x070, 0x025, 0x124, 0x064, 0x109, 0x049, 0x148, 0x019, 0x118,
  0x058, 0x00d, 0x10c, 0x04c, 0x01c, 0x103, 0x043, 0x142, 0x013, 0x112, 0x052, 0x007, 0x106, 0x046, 0x016,
  0x181, 0x0c1, 0x1c0, 0x091, 0x190, 0x0d0, 0x085, 0x184, 0x0c4, 0x0a8, 0x0a2, 0x08a, 0x02a, 0x094,
]

function barcode(text, left, top, height = 147) {
  let x = left
  let bars = ''
  for (const char of `*${text}*`) {
    const index = ALPHABET.indexOf(char)
    if (index < 0) throw new Error(`"${char}" in "${text}" has no Code 39 pattern`)
    const pattern = PATTERNS[index]
    for (let i = 0; i < 9; i++) {
      const width = pattern & (1 << (8 - i)) ? WIDE : NARROW
      if (i % 2 === 0) bars += `<rect x="${x}" y="${top}" width="${width}" height="${height}"/>`
      x += width
    }
    x += NARROW
  }
  return bars
}

function slip({ of, part, quantity, lot }) {
  const text = (x, y, s, size = 40) =>
    `<text x="${x}" y="${y}" font-family="monospace" font-size="${size}">${s}</text>`
  const svg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <rect width="${W}" height="${H}" fill="white"/>
    <rect x="53" y="53" width="${W - 106}" height="${H - 106}" fill="none" stroke="black" stroke-width="4"/>
    ${text(507, 173, "BON D'ACCOMPAGNEMENT MAGASIN", 48)}
    ${text(560, 307, 'ENTREE EN STOCK OBLIGATOIRE', 48)}
    ${text(107, 400, 'N°OF / TYPE OF :')}${text(747, 400, of)}${barcode(of, 720, 427)}
    ${text(107, 720, 'REF.ARTICLE / CLASSE :')}${text(747, 720, part)}${barcode(part, 720, 747)}
    ${text(107, 1067, 'NUMEROS DE SERIE : M92,M93')}
    ${text(107, 1200, 'DESIGNATION :')}${text(747, 1200, 'PIECE DE TEST')}
    ${text(107, 1360, 'QUANTITE LIVREE :')}${text(560, 1360, quantity.trim())}${barcode(quantity, 440, 1387)}
    ${text(853, 1360, `LOT : ${lot}`)}${barcode(lot, 827, 1387)}
    ${text(107, 1733, 'N° DE MAGASIN/GARE :')}${text(667, 1733, '6GH')}${text(907, 1733, 'PL6GHMGA1')}
    ${barcode('PL6GHMGA1', 880, 1760)}
  </svg>`
  return sharp(Buffer.from(svg)).png().toBuffer()
}

// How a phone sees the slip: tilted on a grey desk, out of focus, from afar (two pixels per
// narrow bar), under a light on the part number.
const glare = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
  <defs><radialGradient id="g"><stop offset="0" stop-color="white" stop-opacity="0.75"/>
  <stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient></defs>
  <ellipse cx="1013" cy="800" rx="560" ry="347" fill="url(#g)"/></svg>`)
const views = {
  straight: s => s,
  tilted: s => s.rotate(8, { background: '#555' }),
  blurred: s => s.blur(2),
  far: s => s.resize({ width: Math.round((W * 2) / NARROW) }),
  glare: s => s.composite([{ input: glare }]),
}

export async function slips() {
  const out = []
  for (const content of contents) {
    const png = await slip(content)
    for (const [view, apply] of Object.entries(views)) {
      const jpg = await apply(sharp(png)).jpeg({ quality: 85 }).toBuffer()
      const { width, height } = await sharp(jpg).metadata()
      out.push({ name: `${content.name}-${view}`, expected: content.part, width, height, jpg })
    }
  }
  return out
}

if (import.meta.main) {
  const all = (await slips()).map(({ jpg, ...s }) => ({ ...s, jpg: jpg.toString('base64') }))
  writeFileSync(new URL('../selftest/slips.json', import.meta.url), JSON.stringify(all))
  console.log(`selftest/slips.json: ${all.length} slips`)
}
