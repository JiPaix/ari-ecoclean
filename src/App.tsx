import { useState } from 'react'
import { Image, Platform, Text, useWindowDimensions, View } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import { toClean } from '../parts'
import { partNumber } from '../parts/scan'
import { Scanner } from './Scanner'
import { Button, styles } from './ui'

export default function App() {
  const [code, setCode] = useState<string | null>(null)
  const { width, height } = useWindowDimensions()

  // A barcode across a landscape frame spans the camera sensor's long side, so it gets more
  // pixels. The Android app is locked in landscape, though split screen can make its window
  // taller than wide; a browser can only be asked to turn.
  if (Platform.OS === 'web' && height > width) {
    return (
      <View style={styles.rotate}>
        <Text style={styles.label}>Veuillez orienter votre appareil en mode paysage</Text>
        <Image source={require('../assets/landscape.png')} style={styles.image} resizeMode="contain" tintColor="white" />
      </View>
    )
  }

  let content
  if (code === null) {
    content = <Scanner onScan={setCode} />
  } else {
    const clean = toClean.has(partNumber(code))
    content = (
      <>
        <Text style={styles.code}>{code}</Text>
        <Text style={styles.label}>{clean ? "À laver dans l'Ecoclean" : "Pas d'Ecoclean"}</Text>
        <Image
          source={clean ? require('../assets/ecoclean.jpg') : require('../assets/n1.jpg')}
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
