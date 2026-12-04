import exportParts from './export.json' with { type: 'json' }
import extraParts from './extra.json' with { type: 'json' }

// The part numbers that go to the Ecoclean washer.
export const toClean: ReadonlySet<string> = new Set([...exportParts, ...extraParts])
