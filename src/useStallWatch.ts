import { useCallback, useEffect, useRef } from 'react'

// Calls onStall when no frame has been decoded for 5 s while active, or 15 s for the first one:
// opening the camera and a first full-resolution pass take a while on a slow phone. The returned
// function marks a decoded frame. A timer does the checking, so a decoder that never returns
// still trips it, and becoming active (back from the background, decoder ready) starts afresh.
export function useStallWatch(active: boolean, onStall: () => void): () => void {
  const lastDecoded = useRef(0)
  const stall = useRef(onStall)
  stall.current = onStall
  useEffect(() => {
    if (!active) return
    lastDecoded.current = Date.now() + 10000
    const timer = setInterval(() => Date.now() - lastDecoded.current > 5000 && stall.current(), 1000)
    return () => clearInterval(timer)
  }, [active])
  return useCallback(() => {
    lastDecoded.current = Date.now()
  }, [])
}
