import { useCallback, useEffect, useRef } from 'react'

// Calls onStall when no frame has been decoded for 5 s while active; the returned function marks
// a decoded frame. A timer does the checking, so a decoder that never returns still trips it, and
// becoming active (back from the background, decoder ready) starts the 5 s afresh.
export function useStallWatch(active: boolean, onStall: () => void): () => void {
  const lastDecoded = useRef(0)
  const stall = useRef(onStall)
  stall.current = onStall
  useEffect(() => {
    if (!active) return
    lastDecoded.current = Date.now()
    const timer = setInterval(() => Date.now() - lastDecoded.current > 5000 && stall.current(), 1000)
    return () => clearInterval(timer)
  }, [active])
  return useCallback(() => {
    lastDecoded.current = Date.now()
  }, [])
}
