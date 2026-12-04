// The browsers' scanner. Chrome on Android decodes with its built-in BarcodeDetector (Google's
// engine); Safari, which lacks it, with ZXing compiled to WebAssembly. Only a horizontal band
// across the middle of the visible frame is decoded, at the camera's full resolution.
import { useEffect, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { getZXingModule, purgeZXingModule, readBarcodes, setZXingModuleOverrides } from 'zxing-wasm/reader'
import { CameraRetry, styles } from './ui'
import { useScanAnswer } from './useScanAnswer'

// Served from public/ by the site itself (npm run wasm), not from a CDN.
const zxingOverrides = {
  locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? `${process.env.EXPO_BASE_URL}/${path}` : prefix + path),
}
setZXingModuleOverrides(zxingOverrides)

type Detector = { detect(source: HTMLCanvasElement): Promise<{ rawValue: string }[]> }
type DetectorClass = { new (options: { formats: string[] }): Detector; getSupportedFormats(): Promise<string[]> }
const NativeDetector = (globalThis as { BarcodeDetector?: DetectorClass }).BarcodeDetector

// The decoded band: the middle 40 % of the visible frame's height.
const BAND = 0.4

// Set once the built-in detector failed for 5 s, so the retry decodes with ZXing instead.
let nativeDetectorFailed = false

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error(message)), ms)))
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

type Decode = (canvas: HTMLCanvasElement) => Promise<string[]>

async function decoder(): Promise<{ decode: Decode; native: boolean }> {
  if (NativeDetector && !nativeDetectorFailed && (await NativeDetector.getSupportedFormats()).includes('code_39')) {
    const detector = new NativeDetector({ formats: ['code_39'] })
    return { decode: async canvas => (await detector.detect(canvas)).map(b => b.rawValue), native: true }
  }
  // Loaded now, so a failed download brings up the retry screen; purged then, since ZXing keeps a
  // failed load and would hand it to every retry. Purging also drops the overrides, which would
  // send the retry to ZXing's CDN: they are set again. A stalled download counts as failed.
  try {
    await withTimeout(getZXingModule(), 20000, 'le lecteur de codes-barres ne se charge pas')
  } catch (error) {
    purgeZXingModule()
    setZXingModuleOverrides(zxingOverrides)
    throw error
  }
  const decode: Decode = async canvas => {
    const image = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
    const codes = await readBarcodes(image, { formats: ['Code39'], maxNumberOfSymbols: 8 })
    return codes.filter(c => c.isValid).map(c => c.text)
  }
  return { decode, native: false }
}

// The back camera at the highest resolution it offers. Chrome on Android may pick an ultra-wide,
// which cannot focus on a slip held close; its back cameras are labelled "camera2 N, facing
// back", the main one first. Elsewhere the browser's pick stands: on an iPhone Pro it is the
// virtual camera that switches to the macro lens up close.
async function openBackCamera(): Promise<MediaStream> {
  const video = { width: { ideal: 2560 }, height: { ideal: 1440 } }
  const stream = await navigator.mediaDevices.getUserMedia({ video: { ...video, facingMode: { ideal: 'environment' } } })
  let backs: MediaDeviceInfo[]
  try {
    backs = (await navigator.mediaDevices.enumerateDevices())
      .filter(d => d.kind === 'videoinput' && /back|arrière|environment/i.test(d.label))
      .sort((a, b) => a.label.localeCompare(b.label))
  } catch {
    return stream
  }
  const current = stream.getVideoTracks()[0].getSettings().deviceId
  if (backs.length < 2 || !backs.every(d => d.label.startsWith('camera2 ')) || backs[0].deviceId === current) return stream
  stream.getTracks().forEach(t => t.stop())
  const main = () => navigator.mediaDevices.getUserMedia({ video: { ...video, deviceId: { exact: backs[0].deviceId } } })
  // Android may not have released the first stream yet: ask again after a moment.
  try {
    return await main()
  } catch {
    await new Promise(resolve => setTimeout(resolve, 500))
  }
  try {
    return await main()
  } catch {
    // The phone refuses that camera: keep its default.
    return navigator.mediaDevices.getUserMedia({ video: { ...video, facingMode: { ideal: 'environment' } } })
  }
}

// A hidden page, as when the user switches apps, releases the camera; Safari would otherwise
// leave a frozen frame on return. Showing the page again opens it afresh.
export function Scanner({ onScan }: { onScan: (code: string) => void }) {
  const [visible, setVisible] = useState(document.visibilityState === 'visible')
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  if (!visible) return null
  return <CameraRetry camera={onError => <LiveCamera onScan={onScan} onError={onError} />} />
}

function LiveCamera({ onScan, onError }: { onScan: (code: string) => void; onError: (message: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const addCodes = useScanAnswer(onScan)

  useEffect(() => {
    let stopped = false
    let stream: MediaStream | undefined
    const canvas = document.createElement('canvas')
    ;(async () => {
      stream = await openBackCamera()
      if (stopped) return stream.getTracks().forEach(t => t.stop())
      const track = stream.getVideoTracks()[0]
      track.addEventListener('ended', () => stopped || onError("la caméra s'est arrêtée"))
      // Chrome on Android can be asked to keep focusing; Safari always does. Optional: a browser
      // without the API, or refusing the mode, scans with its own focus.
      const focusModes = (track.getCapabilities?.() as { focusMode?: string[] } | undefined)?.focusMode ?? []
      if (focusModes.includes('continuous')) {
        await track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] }).catch(() => {})
      }
      video.current!.srcObject = stream
      // play() waits for a first frame, which a stream that sends none never gives.
      await withTimeout(video.current!.play(), 5000, "la caméra n'envoie pas d'image")
      const { decode, native } = await decoder()
      let lastDecoded = performance.now()
      let lastFrame = performance.now()
      while (!stopped) {
        await new Promise(requestAnimationFrame)
        // A stream that restarts, after a lens switch for one, briefly has no frame; one that
        // stays without for 5 s brings up the retry screen.
        const { videoWidth: w, videoHeight: h } = video.current!
        if (w === 0 || h === 0) {
          if (performance.now() - lastFrame > 5000) throw new Error("la caméra n'envoie pas d'image")
          continue
        }
        lastFrame = performance.now()
        // The video covers its box: a box wider than the frame hides the frame's top and bottom,
        // a narrower one its sides. The band is the middle of the part on screen, as shaded.
        const { clientWidth: bw, clientHeight: bh } = video.current!
        if (bw === 0 || bh === 0) continue
        const scale = Math.max(bw / w, bh / h)
        const width = Math.round(Math.min(w, bw / scale))
        const band = Math.round(Math.min(h, bh / scale) * BAND)
        // Setting a canvas's size, even unchanged, discards and reallocates its pixels.
        if (canvas.width !== width || canvas.height !== band) [canvas.width, canvas.height] = [width, band]
        canvas
          .getContext('2d', { willReadFrequently: true })!
          .drawImage(video.current!, (w - width) / 2, (h - band) / 2, width, band, 0, 0, width, band)
        // A frame the decoder fails on is skipped, as on Android: the next one tries again. A
        // decoder failing on every frame for 5 s brings up the retry screen.
        const codes = await decode(canvas).then(
          c => ((lastDecoded = performance.now()), c),
          () => [],
        )
        if (performance.now() - lastDecoded > 5000) {
          nativeDetectorFailed ||= native
          throw new Error('le lecteur de codes-barres ne répond pas')
        }
        addCodes(codes)
      }
    })().catch(e => stopped || onError(e instanceof Error ? e.message : String(e)))
    return () => {
      stopped = true
      stream?.getTracks().forEach(t => t.stop())
    }
  }, [addCodes, onError])

  const shade = (1 - BAND) / 2
  return (
    <View style={StyleSheet.absoluteFill}>
      {/* playsInline keeps Safari from opening the stream full screen. */}
      <video ref={video} muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      <View style={[local.shade, { top: 0, height: `${shade * 100}%` }]} />
      <View style={[local.shade, { bottom: 0, height: `${shade * 100}%` }]}>
        <Text style={styles.label}>Placez le code-barres de la référence dans la bande claire</Text>
      </View>
    </View>
  )
}

const local = StyleSheet.create({
  shade: { position: 'absolute', left: 0, right: 0, backgroundColor: 'rgba(0, 0, 0, 0.5)', justifyContent: 'center' },
})
