// Bulle d'un signalement sur la carte, avec l'icône de sa catégorie.
// Orange si c'est le mien, bleu foncé sinon. Plus grande quand elle est choisie.
// Quand plusieurs personnes ont signalé le même problème, un petit chiffre
// s'affiche en haut à droite de la bulle.

import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Marker } from 'react-native-maps'

import { getCategoryIcon } from '@/components/categoryIcons'
import { colors, fonts } from '@/theme'

type Props = {
  latitude: number
  longitude: number
  categoryCode: string
  isMine: boolean
  isSelected?: boolean
  // Nombre de personnes, affiché seulement à partir de 2
  count?: number
  onPress?: () => void
}

export function ReportBubble({
  latitude,
  longitude,
  categoryCode,
  isMine,
  isSelected = false,
  count = 1,
  onPress,
}: Props) {
  const Icon = getCategoryIcon(categoryCode)

  // Sur iPhone, un marqueur dessiné à la main ralentit la carte s'il se redessine
  // tout le temps. On le laisse se dessiner un court moment, puis on le fige.
  const [tracksViewChanges, setTracksViewChanges] = useState(true)
  useEffect(() => {
    setTracksViewChanges(true)
    const timer = setTimeout(() => setTracksViewChanges(false), 500)
    return () => clearTimeout(timer)
  }, [isSelected, count, isMine])

  const size = isSelected ? 44 : 34
  const background = isMine ? colors.orange : colors.navy

  return (
    <Marker
      coordinate={{ latitude, longitude }}
      anchor={{ x: 0.5, y: 1 }}
      tracksViewChanges={tracksViewChanges}
      onPress={(event) => {
        event.stopPropagation()
        onPress?.()
      }}
    >
      <View style={styles.wrapper}>
        <View
          style={[
            styles.bubble,
            { width: size, height: size, borderRadius: size / 2, backgroundColor: background },
            isSelected && styles.bubbleSelected,
          ]}
        >
          <Icon size={isSelected ? 22 : 18} color={colors.white} strokeWidth={2.2} />
        </View>
        <View style={[styles.tail, { borderTopColor: background }]} />

        {count > 1 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{count}</Text>
          </View>
        )}
      </View>
    </Marker>
  )
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    paddingTop: 8,
    paddingHorizontal: 10,
  },
  bubble: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.white,
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  bubbleSelected: {
    borderWidth: 3,
    borderColor: colors.orange,
  },
  tail: {
    width: 0,
    height: 0,
    marginTop: -1,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  badge: {
    position: 'absolute',
    top: 0,
    right: 0,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.white,
    backgroundColor: colors.orange,
  },
  badgeText: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 11,
    lineHeight: 14,
  },
})
