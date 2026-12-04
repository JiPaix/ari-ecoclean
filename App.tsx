import { useEffect, useRef, useState } from 'react'
import { AppState, Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import { Camera, useCameraDevice, useCameraPermission } from 'react-native-vision-camera'
import { type Barcode, type TargetBarcodeFormat, useBarcodeScannerOutput } from 'react-native-vision-camera-barcode-scanner'
import { isPartNumber, partNumber } from './parts/partNumber'
import exportParts from './parts/export.json'
import extraParts from './parts/extra.json'

const toClean = new Set([...exportParts, ...extraParts])
// Every barcode on the store slip is Code 39. Kept outside the component: the scanner output
// is rebuilt whenever this array changes identity.
const barcodeFormats: TargetBarcodeFormat[] = ['code-39']

function isToClean(code: string): boolean {
  return toClean.has(partNumber(code))
}

export default function App() {
  const camera = useCameraPermission()
  const [code, setCode] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  let content
  if (!camera.hasPermission) {
    content = camera.canRequestPermission ? (
      <Button label="AUTORISER LA CAMÉRA" onPress={camera.requestPermission} />
    ) : (
      <Text style={styles.label}>Autorisez la caméra dans les réglages du téléphone</Text>
    )
  } else if (error !== null) {
    // Retrying mounts a new Scanner, and with it a new scanner output.
    content = (
      <>
        <Text style={styles.label}>Erreur de la caméra : {error}</Text>
        <Button label="RÉESSAYER" onPress={() => setError(null)} />
      </>
    )
  } else if (code === null) {
    content = <Scanner onScan={setCode} onError={setError} />
  } else {
    const clean = isToClean(code)
    content = (
      <>
        <Text style={styles.code}>{code}</Text>
        <Text style={styles.label}>{clean ? "À laver dans l'Ecoclean" : "Pas d'Ecoclean"}</Text>
        <Image
          source={clean ? require('./assets/ecoclean.jpg') : require('./assets/n1.jpg')}
          style={styles.image}
          resizeMode="contain"
        />
      </>
    )
  }

  return (
    <View style={styles.screen}>
      <StatusBar hidden />
      <View style={styles.main}>{content}</View>
      <View style={styles.side}>
        {code !== null && <Button label="RECOMMENCER" onPress={() => setCode(null)} />}
      </View>
    </View>
  )
}

function Scanner({ onScan, onError }: { onScan: (code: string) => void; onError: (message: string) => void }) {
  const device = useCameraDevice('back')
  const [foreground, setForeground] = useState(AppState.currentState === 'active')
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => setForeground(state === 'active'))
    return () => subscription.remove()
  }, [])

  // A part on the list wins over any other code. The camera sweeping onto the sheet may decode
  // another code a few frames before the listed part, so answer 300 ms after the first one.
  const seen = useRef<string[]>([])
  const answer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(answer.current), [])

  const output = useBarcodeScannerOutput({
    barcodeFormats,
    outputResolution: 'full',
    onBarcodeScanned(barcodes: Barcode[]) {
      seen.current.push(...barcodes.map(b => b.rawValue?.trim() ?? '').filter(isPartNumber))
      if (seen.current.length > 0 && answer.current === undefined) {
        answer.current = setTimeout(() => onScan(seen.current.find(isToClean) ?? seen.current[0]), 300)
      }
    },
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

function Button({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
    >
      <Text style={styles.buttonLabel}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, flexDirection: 'row', backgroundColor: '#334155' },
  main: { flex: 2, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 16 },
  side: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1e293b' },
  code: { color: 'white', fontSize: 36, fontWeight: '600' },
  label: { color: 'white', fontSize: 24, textAlign: 'center' },
  image: { flex: 1, width: '100%' },
  button: { backgroundColor: '#1d4ed8', borderRadius: 8, paddingHorizontal: 32, paddingVertical: 16 },
  buttonPressed: { backgroundColor: '#1e40af' },
  buttonLabel: { color: 'white', fontSize: 24, fontWeight: '500' },
})
