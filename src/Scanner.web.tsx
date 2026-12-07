// The browsers' scanner, for iPhones above all: ZXing compiled to WebAssembly decodes a
// horizontal band across the middle of the visible frame, at the camera's full resolution.
// Chrome on Android has a built-in BarcodeDetector, left aside: Android phones have the app,
// with ML Kit, and one decoder spares the web its own fallbacks and time limits.
import { useEffect, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { getZXingModule, purgeZXingModule, readBarcodes, setZXingModuleOverrides } from 'zxing-wasm/reader'
import { CameraRetry, styles } from './ui'
import { useScanAnswer } from './useScanAnswer'
import { useStallWatch } from './useStallWatch'

// Served from public/ by the site itself (npm run wasm), not from a CDN.
const zxingOverrides = {
  locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? `${process.env.EXPO_BASE_URL}/${path}` : prefix + path),
}
setZXingModuleOverrides(zxingOverrides)

// ZXing keeps the module it loaded, even a failed or crashed one, and hands it to every later
// call; purging drops it, overrides included, which would send the next load to ZXing's CDN.
function resetZXing() {
  purgeZXingModule()
  setZXingModuleOverrides(zxingOverrides)
}

// The decoded band: the middle 40 % of the visible frame's height.
const BAND = 0.4

// Below 1280 pixels on its long side, a camera image reads no store slip: a bar of the code
// gets thinner than a pixel, and up close, where it would not, the camera cannot focus.
const MIN_LONG_SIDE = 1280

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error(message)), ms)))
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

type Decode = (canvas: HTMLCanvasElement) => Promise<string[]>

async function decoder(): Promise<Decode> {
  // Loaded now, so a failed or stalled download shows the retry screen, after which the retry
  // loads afresh.
  try {
    await withTimeout(getZXingModule(), 20000, 'le lecteur de codes-barres ne se charge pas')
  } catch (error) {
    resetZXing()
    throw error
  }
  return async canvas => {
    const image = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
    // The code lies along the band: searching it at a right angle doubles the time per image
    // and reads nothing more.
    const codes = await readBarcodes(image, { formats: ['Code39'], maxNumberOfSymbols: 8, tryRotate: false })
    return codes.filter(c => c.isValid).map(c => c.text)
  }
}

// The back camera at the highest resolution it offers. Chrome on Android may pick an ultra-wide,
// which cannot focus on a slip held close; its back cameras are labelled "camera2 N, facing
// back", the main one first. Elsewhere the browser's pick stands: on an iPhone Pro it is the
// virtual camera that switches to the macro lens up close.
const DENIED = "autorisez la caméra pour ce site dans les réglages du navigateur"

// A camera request gets 10 s, and the device list 3 s. The first request waits as long as the
// user takes on the permission prompt, or 60 s where the browser does not say whether it will ask.
// Once the scanner has closed (closed() true), the opening stops and releases what it holds.
async function openBackCamera(closed: () => boolean): Promise<MediaStream> {
  // Browsers expose the camera to secure pages only: https, or localhost.
  if (!navigator.mediaDevices) throw new Error('la caméra ne fonctionne que sur une adresse https')
  const video = { width: { ideal: 2560 }, height: { ideal: 1440 } }
  // A stream granted after its request's time limit is stopped at once, or its camera stays on.
  const request = (constraints: MediaTrackConstraints, limit?: number) => {
    const asked = navigator.mediaDevices.getUserMedia({ video: { ...video, ...constraints } })
    if (limit === undefined) return asked
    return withTimeout(asked, limit, "la caméra ne s'ouvre pas").catch(error => {
      asked.then(late => late.getTracks().forEach(t => t.stop()), () => {})
      throw error
    })
  }
  const browsersPick = (limit?: number) => request({ facingMode: { ideal: 'environment' } }, limit)
  const bail = (held?: MediaStream) => {
    if (!closed()) return
    held?.getTracks().forEach(t => t.stop())
    throw new Error('scanner closed')
  }
  // Safari before 16 has no navigator.permissions: the then() turns that TypeError into "unknown".
  const query = Promise.resolve().then(() => navigator.permissions.query({ name: 'camera' as PermissionName }))
  const permission = await withTimeout(query, 1000, 'permission').then(p => p.state, () => 'unknown')
  if (permission === 'denied') throw new Error(DENIED)
  bail()
  const stream = await browsersPick(permission === 'prompt' ? undefined : permission === 'granted' ? 10000 : 60000).catch(error => {
    throw error instanceof DOMException && error.name === 'NotAllowedError' ? new Error(DENIED) : error
  })
  bail(stream)
  let backs: MediaDeviceInfo[]
  try {
    backs = (await withTimeout(navigator.mediaDevices.enumerateDevices(), 3000, 'device list'))
      .filter(d => d.kind === 'videoinput' && /back|arrière|environment/i.test(d.label))
      .sort((a, b) => a.label.localeCompare(b.label))
  } catch {
    return stream
  }
  bail(stream)
  const current = stream.getVideoTracks()[0].getSettings().deviceId
  if (backs.length < 2 || !backs.every(d => d.label.startsWith('camera2 ')) || backs[0].deviceId === current) return stream
  stream.getTracks().forEach(t => t.stop())
  const main = () => request({ deviceId: { exact: backs[0].deviceId } }, 10000)
  // Android may not have released the first stream yet: ask again after a moment.
  try {
    return await main()
  } catch {
    await new Promise(resolve => setTimeout(resolve, 500))
  }
  bail()
  try {
    return await main()
  } catch {
    bail()
    // The phone refuses that camera: keep its default, once the last attempt has released it.
    await new Promise(resolve => setTimeout(resolve, 500))
    bail()
    return browsersPick(10000)
  }
}

// A hidden page, as when the user switches apps, releases the camera; Safari would otherwise
// leave a frozen frame on return. Showing the page again opens it afresh.
export function Scanner({ onScan }: { onScan: (code: string) => void }) {
  const [visible, setVisible] = useState(document.visibilityState === 'visible')
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', update)
    // A change between the first render and the subscription would otherwise be missed.
    update()
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  if (!visible) return null
  return <CameraRetry camera={onError => <LiveCamera onScan={onScan} onError={onError} />} />
}

function LiveCamera({ onScan, onError }: { onScan: (code: string) => void; onError: (message: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const addCodes = useScanAnswer(onScan)
  // Watched once the decoder is ready: the camera and ZXing's download have their own time
  // limits before that.
  const [ready, setReady] = useState(false)
  // The camera image's size, while too small to read from.
  const [small, setSmall] = useState<string | null>(null)
  const decodeFailing = useRef(false)
  const decoded = useStallWatch(ready, () => {
    // A crashed ZXing fails every frame: the retry loads a fresh one. A stall without failed
    // decodes (no frames) keeps the module, sparing a new download.
    if (decodeFailing.current) resetZXing()
    onError('le lecteur de codes-barres ne répond pas')
  })

  useEffect(() => {
    let stopped = false
    let stream: MediaStream | undefined
    const canvas = document.createElement('canvas')
    ;(async () => {
      stream = await openBackCamera(() => stopped)
      if (stopped) return stream.getTracks().forEach(t => t.stop())
      const track = stream.getVideoTracks()[0]
      track.addEventListener('ended', () => stopped || onError("la caméra s'est arrêtée"))
      // Chrome on Android can be asked to keep focusing; Safari always does. Optional: a browser
      // without the API, or refusing the mode, scans with its own focus.
      const focusModes = (track.getCapabilities?.() as { focusMode?: string[] } | undefined)?.focusMode ?? []
      if (focusModes.includes('continuous')) {
        const focus = track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] })
        await withTimeout(focus, 3000, 'focus').catch(() => {})
      }
      video.current!.srcObject = stream
      // play() waits for a first frame, which a stream that sends none never gives.
      await withTimeout(video.current!.play(), 5000, "la caméra n'envoie pas d'image")
      const decode = await decoder()
      setReady(true)
      // One pass per new camera frame: decoding a frame twice would count one misread as two
      // reads. Browsers without the per-frame callback (before Safari 15.4) wait one frame
      // interval instead.
      const el = video.current!
      const frameInterval = 1000 / (track.getSettings().frameRate || 30)
      const nextFrame = () =>
        new Promise<void>(resolve =>
          'requestVideoFrameCallback' in el ? el.requestVideoFrameCallback(() => resolve()) : setTimeout(resolve, frameInterval),
        )
      while (!stopped) {
        await nextFrame()
        // A stream that restarts, after a lens switch for one, briefly has no frame.
        const { videoWidth: w, videoHeight: h } = video.current!
        if (w === 0 || h === 0) continue
        setSmall(Math.max(w, h) < MIN_LONG_SIDE ? `${w}×${h}` : null)
        // The video covers its box: a box wider than the frame hides the frame's top and bottom,
        // a narrower one its sides. The band is the middle of the part on screen, as shaded.
        const { clientWidth: bw, clientHeight: bh } = video.current!
        if (bw === 0 || bh === 0) continue
        const scale = Math.max(bw / w, bh / h)
        const width = Math.round(Math.min(w, bw / scale))
        const band = Math.round(Math.min(h, bh / scale) * BAND)
        // Setting a canvas's size, even unchanged, discards and reallocates its pixels.
        if (canvas.width !== width || canvas.height !== band) [canvas.width, canvas.height] = [width, band]
        // From a whole pixel: a copy starting half a pixel in blurs every bar of the code.
        canvas
          .getContext('2d', { willReadFrequently: true })!
          .drawImage(video.current!, Math.round((w - width) / 2), Math.round((h - band) / 2), width, band, 0, 0, width, band)
        // A frame the decoder fails on is skipped, as on Android: the next one tries again.
        await decode(canvas).then(
          codes => {
            decodeFailing.current = false
            decoded()
            addCodes(codes)
          },
          () => (decodeFailing.current = true),
        )
      }
    })().catch(e => stopped || onError(e instanceof Error ? e.message : String(e)))
    return () => {
      stopped = true
      stream?.getTracks().forEach(t => t.stop())
    }
  }, [addCodes, decoded, onError])

  const shade = (1 - BAND) / 2
  return (
    <View style={StyleSheet.absoluteFill}>
      {/* playsInline keeps Safari from opening the stream full screen. */}
      <video ref={video} muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      <View style={[local.shade, { top: 0, height: `${shade * 100}%` }]}>
        {small && (
          <Text style={styles.label}>
            Image de la caméra trop petite ({small}) : essayez Chrome sur Android, Safari sur iPhone
          </Text>
        )}
      </View>
      <View style={[local.shade, { bottom: 0, height: `${shade * 100}%` }]}>
        <Text style={styles.label}>Placez le code-barres de la référence dans la bande claire</Text>
      </View>
    </View>
  )
}

const local = StyleSheet.create({
  shade: { position: 'absolute', left: 0, right: 0, backgroundColor: 'rgba(0, 0, 0, 0.5)', justifyContent: 'center' },
})
