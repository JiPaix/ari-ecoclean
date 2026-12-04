// Builds parts/export.json, the part numbers of the newest parts/*.xlsx export (kept out of git),
// or writes them to the file given as argument (the pre-commit hook's check).
// The app adds parts/extra.json, the references the export lacks, by itself.
import { readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readSheet } from 'read-excel-file/node'
import { isPartNumber, partNumber } from '../parts/scan.ts'

const dir = fileURLToPath(new URL('../parts/', import.meta.url))
const [xlsx] = readdirSync(dir)
  // Excel keeps a "~$<name>.xlsx" lock file beside a workbook it has open.
  .filter(f => f.endsWith('.xlsx') && !f.startsWith('~$'))
  .map(f => join(dir, f))
  .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
if (!xlsx) {
  console.log('parts/export.json left as is: no .xlsx export in parts/')
  process.exit()
}

const [header, ...rows] = await readSheet(xlsx)
const column = header?.indexOf('ahnumber') ?? -1
if (column < 0) throw new Error(`No "ahnumber" column in ${xlsx}`)

const parts = new Set()
for (const row of rows) {
  const part = partNumber(String(row[column] ?? ''))
  // Rows the scanner could never match, such as a "TEST" entry, stay out.
  if (isPartNumber(part)) parts.add(part)
}

const out = process.argv[2] ?? join(dir, 'export.json')
writeFileSync(out, JSON.stringify([...parts].sort(), null, 2) + '\n')
console.log(`${out}: ${parts.size} part numbers from ${xlsx}`)
