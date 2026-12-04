// The Android scanner: ML Kit on the camera stream. src/Scanner.web.tsx is the browsers' one.
import { useEffect, useState } from 'react'
import { AppState, StyleSheet, Text } from 'react-native'
import { Camera, useCameraDevice, useCameraPermission } from 'react-native-vision-camera'
import { useBarcodeScannerOutput } from 'react-native-vision-camera-barcode-scanner'
import { barcodeFormats } from '../parts/scan'
import { Button, styles } from './ui'
import { useScanAnswer } from './useScanAnswer'

export function Scanner({ onScan }: { onScan: (code: string) => void }) {
  const camera = useCameraPermission()
  const [error, setError] = useState<string | null>(null)

  if (!camera.hasPermission) {
    return camera.canRequestPermission ? (
      <Button label="AUTORISER LA CAMÉRA" onPress={camera.requestPermission} />
    ) : (
      <Text style={styles.label}>Autorisez la caméra dans les réglages du téléphone</Text>
    )
  }
  if (error !== null) {
    // Retrying mounts a new LiveCamera, and with it a new scanner output.
    return (
      <>
        <Text style={styles.label}>Erreur de la caméra : {error}</Text>
        <Button label="RÉESSAYER" onPress={() => setError(null)} />
      </>
    )
  }
  return <LiveCamera onScan={onScan} onError={setError} />
}

function LiveCamera({ onScan, onError }: { onScan: (code: string) => void; onError: (message: string) => void }) {
  const device = useCameraDevice('back')
  const [foreground, setForeground] = useState(AppState.currentState === 'active')
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => setForeground(state === 'active'))
    return () => subscription.remove()
  }, [])

  const addCodes = useScanAnswer(onScan)
  const output = useBarcodeScannerOutput({
    barcodeFormats,
    outputResolution: 'full',
    onBarcodeScanned: barcodes => addCodes(barcodes.map(b => b.rawValue ?? '')),
    // Called for each frame the scanner fails to read: the next frame simply tries again.
    onError: e => console.warn(e),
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
