import { type ReactNode, useState } from 'react'
import { Pressable, StyleSheet, Text } from 'react-native'

export function Button({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
    >
      <Text style={styles.buttonLabel}>{label}</Text>
    </Pressable>
  )
}

// Shows the camera, or its error with a retry button; retrying mounts the camera afresh.
export function CameraRetry({ camera }: { camera: (onError: (message: string) => void) => ReactNode }) {
  const [error, setError] = useState<string | null>(null)
  if (error === null) return camera(setError)
  return (
    <>
      <Text style={styles.label}>Erreur de la caméra : {error}</Text>
      <Button label="RÉESSAYER" onPress={() => setError(null)} />
    </>
  )
}

export const styles = StyleSheet.create({
  screen: { flex: 1, flexDirection: 'row', backgroundColor: '#334155' },
  rotate: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 16, backgroundColor: '#334155' },
  main: { flex: 2, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 16 },
  side: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1e293b' },
  code: { color: 'white', fontSize: 36, fontWeight: '600' },
  label: { color: 'white', fontSize: 24, textAlign: 'center' },
  image: { flex: 1, width: '100%' },
  button: { backgroundColor: '#1d4ed8', borderRadius: 8, paddingHorizontal: 32, paddingVertical: 16 },
  buttonPressed: { backgroundColor: '#1e40af' },
  buttonLabel: { color: 'white', fontSize: 24, fontWeight: '500' },
})
