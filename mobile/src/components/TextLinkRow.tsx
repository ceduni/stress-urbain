import { Pressable, StyleSheet, Text, View } from 'react-native'

import { colors, fonts } from '@/theme'

type Props = {
  question: string
  linkLabel: string
  onPress: () => void
}

// Ligne du type "Déjà inscrit ? Se connecter", avec un lien cliquable
export function TextLinkRow({ question, linkLabel, onPress }: Props) {
  return (
    <View style={styles.row}>
      <Text style={styles.question}>{question}</Text>

      <Pressable accessibilityRole="link" hitSlop={8} onPress={onPress}>
        <Text style={styles.link}>{linkLabel}</Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  question: {
    color: colors.sectionLabel,
    fontFamily: fonts.dmMedium,
    fontSize: 15,
  },
  link: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 15,
  },
})
