// Draws fake store slips ("bon d'accompagnement magasin"): the five Code 39 barcodes of the real
// slip, with made-up order, lot and part numbers, each straight, tilted, blurred, far and under
// glare. scripts/slips.test.mjs reads them with ZXing; run directly, this writes them to
// selftest/slips.json for the ML Kit self-test build.
import { readFileSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'
import { prepareZXingModule, writeBarcode } from 'zxing-wasm/writer'

prepareZXingModule({
  overrides: { wasmBinary: readFileSync(new URL('../node_modules/zxing-wasm/dist/writer/zxing_writer.wasm', import.meta.url)) },
  fireImmediately: true,
})

const W = 1240
const H = 1754

// One part on the cleaning list, one not on it.
const contents = [
  { name: 'listed', of: '20009990001', part: '332A32218600', quantity: '   2', lot: '0019990001' },
  { name: 'unlisted', of: '20009990002', part: '350A30000100', quantity: '   1', lot: '0019990002' },
]

async function barcode(text, left, top, height = 110) {
  const { image } = await writeBarcode(text, { format: 'Code39', scale: 3, withQuietZones: true })
  const input = await sharp(Buffer.from(await image.arrayBuffer()))
    .resize({ height, fit: 'fill', kernel: 'nearest' })
    .png()
    .toBuffer()
  return { input, left, top }
}

async function slip({ of, part, quantity, lot }) {
  const text = (x, y, s, size = 30) =>
    `<text x="${x}" y="${y}" font-family="monospace" font-size="${size}">${s}</text>`
  const labels = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <rect x="40" y="40" width="${W - 80}" height="${H - 80}" fill="none" stroke="black" stroke-width="3"/>
    ${text(380, 130, "BON D'ACCOMPAGNEMENT MAGASIN", 36)}
    ${text(420, 230, 'ENTREE EN STOCK OBLIGATOIRE', 36)}
    ${text(80, 300, 'N°OF / TYPE OF :')}${text(560, 300, of)}
    ${text(80, 540, 'REF.ARTICLE / CLASSE :')}${text(560, 540, part)}
    ${text(80, 800, 'NUMEROS DE SERIE : M92,M93')}
    ${text(80, 900, 'DESIGNATION :')}${text(560, 900, 'PIECE DE TEST')}
    ${text(80, 1020, 'QUANTITE LIVREE :')}${text(420, 1020, quantity.trim())}
    ${text(640, 1020, `LOT : ${lot}`)}
    ${text(80, 1300, 'N° DE MAGASIN/GARE :')}${text(500, 1300, '6GH')}${text(680, 1300, 'PL6GHMGA1')}
  </svg>`
  return sharp({ create: { width: W, height: H, channels: 3, background: 'white' } })
    .composite([
      { input: Buffer.from(labels), left: 0, top: 0 },
      await barcode(of, 540, 320),
      await barcode(part, 540, 560),
      await barcode(quantity, 330, 1040),
      await barcode(lot, 620, 1040),
      await barcode('PL6GHMGA1', 660, 1320),
    ])
    .png()
    .toBuffer()
}

// How a phone sees the slip: tilted on a grey desk, out of focus, from afar, under a light.
const glare = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
  <defs><radialGradient id="g"><stop offset="0" stop-color="white" stop-opacity="0.75"/>
  <stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient></defs>
  <ellipse cx="760" cy="600" rx="420" ry="260" fill="url(#g)"/></svg>`)
const views = {
  straight: s => s,
  tilted: s => s.rotate(8, { background: '#555' }),
  blurred: s => s.blur(1.5),
  far: s => s.resize({ width: 820 }),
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

if (import.meta.url === `file://${process.argv[1]}`) {
  const all = (await slips()).map(({ jpg, ...s }) => ({ ...s, jpg: jpg.toString('base64') }))
  writeFileSync(new URL('../selftest/slips.json', import.meta.url), JSON.stringify(all))
  console.log(`selftest/slips.json: ${all.length} slips`)
}
