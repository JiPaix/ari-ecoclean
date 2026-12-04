// The Android scanner: ML Kit on the camera stream. src/Scanner.web.tsx is the browsers' one.
import { useEffect, useRef, useState } from 'react'
import { AppState, StyleSheet, Text } from 'react-native'
import { Camera, useCameraDevice, useCameraPermission } from 'react-native-vision-camera'
import { useBarcodeScannerOutput } from 'react-native-vision-camera-barcode-scanner'
import { barcodeFormats } from '../parts/scan'
import { Button, CameraRetry, styles } from './ui'
import { useScanAnswer } from './useScanAnswer'

export function Scanner({ onScan }: { onScan: (code: string) => void }) {
  const camera = useCameraPermission()

  if (!camera.hasPermission) {
    return camera.canRequestPermission ? (
      <Button label="AUTORISER LA CAMÉRA" onPress={camera.requestPermission} />
    ) : (
      <Text style={styles.label}>Autorisez la caméra dans les réglages du téléphone</Text>
    )
  }
  // A new LiveCamera on retry brings a new scanner output.
  return <CameraRetry camera={onError => <LiveCamera onScan={onScan} onError={onError} />} />
}

function LiveCamera({ onScan, onError }: { onScan: (code: string) => void; onError: (message: string) => void }) {
  const device = useCameraDevice('back')
  const [foreground, setForeground] = useState(AppState.currentState === 'active')
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => setForeground(state === 'active'))
    return () => subscription.remove()
  }, [])

  const addCodes = useScanAnswer(onScan)
  const lastDecoded = useRef(Date.now())
  const output = useBarcodeScannerOutput({
    barcodeFormats,
    outputResolution: 'full',
    // Called for every frame decoded, with or without a barcode.
    onBarcodeScanned: barcodes => {
      lastDecoded.current = Date.now()
      addCodes(barcodes.map(b => b.rawValue ?? ''))
    },
    // Called for each frame the scanner fails to read: the next frame simply tries again. A
    // scanner failing on every frame for 5 s brings up the retry screen.
    onError: () => {
      if (Date.now() - lastDecoded.current > 5000) onError('le lecteur de codes-barres ne répond pas')
    },
  })

  if (device === undefined) return <Text style={styles.label}>Ouverture de la caméra…</Text>
  return (
    <Camera
      style={StyleSheet.absoluteFill}
      isActive={foreground}
      device={device}
      outputs={[output]}
      onError={e => onError(e.message)}
    />
  )
}
