import exportParts from './export.json'
import extraParts from './extra.json'

// The part numbers that go to the Ecoclean washer.
export const toClean: ReadonlySet<string> = new Set([...exportParts, ...extraParts])
