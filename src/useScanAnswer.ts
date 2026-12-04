import { useCallback, useEffect, useRef } from 'react'
import { toClean } from '../parts'
import { pickPart, readTwice } from '../parts/scan'

// Takes the codes of each frame and calls onScan once with the part number to show. The camera
// sweeping onto the sheet may decode another code a few frames before the listed part, so it
// answers 300 ms after the first part number read twice, from every code seen by then.
export function useScanAnswer(onScan: (code: string) => void): (codes: string[]) => void {
  const seen = useRef<string[]>([])
  const answer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(answer.current), [])

  return useCallback(
    codes => {
      seen.current.push(...codes)
      const found = () => pickPart(readTwice(seen.current), toClean)
      if (answer.current === undefined && found() !== undefined) {
        // seen only grows, so a part found now is still found then.
        answer.current = setTimeout(() => onScan(found()!), 300)
      }
    },
    [onScan],
  )
}
