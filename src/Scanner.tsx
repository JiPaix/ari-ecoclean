// The Android scanner: ML Kit on the camera stream. src/Scanner.web.tsx is the browsers' one.
import { useEffect, useState } from 'react'
import { AppState, StyleSheet, Text } from 'react-native'
import { Camera, useCameraDevice, useCameraPermission } from 'react-native-vision-camera'
import { useBarcodeScannerOutput } from 'react-native-vision-camera-barcode-scanner'
import { barcodeFormats } from '../parts/scan'
import { Button, CameraRetry, styles } from './ui'
import { useScanAnswer } from './useScanAnswer'
import { useStallWatch } from './useStallWatch'

export function Scanner({ onScan }: { onScan: (code: string) => void }) {
  const camera = useCameraPermission()
  const [foreground, setForeground] = useState(AppState.currentState === 'active')
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => setForeground(state === 'active'))
    // A change between the first render and the subscription would otherwise be missed.
    setForeground(AppState.currentState === 'active')
    return () => subscription.remove()
  }, [])

  if (!camera.hasPermission) {
    return camera.canRequestPermission ? (
      <Button label="AUTORISER LA CAMÉRA" onPress={camera.requestPermission} />
    ) : (
      <Text style={styles.label}>Autorisez la caméra dans les réglages du téléphone</Text>
    )
  }
  // In the background the camera is released; back in the foreground, as after a retry, a new
  // LiveCamera starts afresh: scanner output, read counts and stall watch.
  if (!foreground) return null
  return <CameraRetry camera={onError => <LiveCamera onScan={onScan} onError={onError} />} />
}

function LiveCamera({ onScan, onError }: { onScan: (code: string) => void; onError: (message: string) => void }) {
  const device = useCameraDevice('back')
  const addCodes = useScanAnswer(onScan)
  // Watched from the start, so a camera list that never comes also ends on the retry screen.
  const decoded = useStallWatch(true, () =>
    onError(device === undefined ? 'la caméra arrière est introuvable' : 'le lecteur de codes-barres ne répond pas'),
  )
  const output = useBarcodeScannerOutput({
    barcodeFormats,
    outputResolution: 'full',
    // Called for every frame decoded, with or without a barcode.
    onBarcodeScanned: barcodes => {
      decoded()
      addCodes(barcodes.map(b => b.rawValue ?? ''))
    },
    // Called for each frame the scanner fails to read: the next frame simply tries again.
    onError: () => {},
  })

  if (device === undefined) return <Text style={styles.label}>Ouverture de la caméra…</Text>
  return (
    <Camera
      style={StyleSheet.absoluteFill}
      isActive
      device={device}
      outputs={[output]}
      onError={e => onError(e.message)}
    />
  )
}
