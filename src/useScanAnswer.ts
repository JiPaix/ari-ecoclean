import { useCallback, useEffect, useRef, useState } from 'react'
import { toClean } from '../parts'
import { pickPart, readCounter } from '../parts/scan'

// Takes the codes of each frame and calls onScan once with the part number to show: the part
// most read 300 ms after the first one read twice, so that a misread caught early loses to the
// true code read since.
export function useScanAnswer(onScan: (code: string) => void): (codes: string[]) => void {
  const [count] = useState(readCounter)
  const answer = useRef<ReturnType<typeof setTimeout>>(undefined)
  // A decode still running when the scanner closes must not answer afterwards.
  const closed = useRef(false)
  useEffect(() => {
    closed.current = false
    return () => {
      closed.current = true
      clearTimeout(answer.current)
      answer.current = undefined
    }
  }, [])

  return useCallback(
    codes => {
      if (closed.current) return
      const reads = count(codes)
      if (answer.current === undefined && pickPart(reads, toClean) !== undefined) {
        // Read counts only grow, so a part found now is still found then.
        answer.current = setTimeout(() => onScan(pickPart(reads, toClean)!), 300)
      }
    },
    [count, onScan],
  )
}
