import { useState, type FC } from 'react'
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native'
import type { SvgProps } from 'react-native-svg'

import { colors, fonts } from '@/theme'

type Props = TextInputProps & {
  label: string
  Icon: FC<SvgProps>
}

// Champ de formulaire avec un libellé et une icône à gauche
export function FormField({ label, Icon, ...inputProps }: Props) {
  const [isFocused, setIsFocused] = useState(false)

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>

      <View
        style={[
          styles.inputContainer,
          isFocused && styles.inputContainerFocused,
        ]}
      >
        <Icon />

        <TextInput
          {...inputProps}
          accessibilityLabel={label}
          placeholderTextColor={colors.placeholder}
          style={styles.input}
          onFocus={(event) => {
            setIsFocused(true)
            inputProps.onFocus?.(event)
          }}
          onBlur={(event) => {
            setIsFocused(false)
            inputProps.onBlur?.(event)
          }}
        />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  field: {
    gap: 2,
  },
  label: {
    color: colors.label,
    fontFamily: fonts.balooSemiBold,
    fontSize: 15,
    lineHeight: 24,
  },
  inputContainer: {
    height: 61,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 15,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  inputContainerFocused: {
    borderColor: colors.orangeButton,
  },
  input: {
    flex: 1,
    height: '100%',
    color: colors.navy,
    fontFamily: fonts.dmRegular,
    fontSize: 16,
  },
})
