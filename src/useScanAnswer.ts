import { useCallback, useEffect, useRef, useState } from 'react'
import { toClean } from '../parts'
import { confirmer, pickPart } from '../parts/scan'

// Takes the codes of each frame and calls onScan once with the part number to show. The camera
// sweeping onto the sheet may decode another code a few frames before the listed part, so it
// answers 300 ms after the first part number read twice, from every code confirmed by then.
export function useScanAnswer(onScan: (code: string) => void): (codes: string[]) => void {
  const [confirm] = useState(confirmer)
  const answer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(answer.current), [])

  return useCallback(
    codes => {
      const confirmed = confirm(codes)
      if (answer.current === undefined && pickPart(confirmed, toClean) !== undefined) {
        // confirmed only grows, so a part found now is still found then.
        answer.current = setTimeout(() => onScan(pickPart(confirmed, toClean)!), 300)
      }
    },
    [confirm, onScan],
  )
}
