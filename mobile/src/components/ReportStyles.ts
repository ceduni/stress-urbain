// Styles partagés par les écrans du parcours de signalement.
// On les met ici pour ne pas les recopier dans chaque écran.

import { StyleSheet } from 'react-native'

import { colors, fonts } from '@/theme'

export const reportStyles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    gap: 16,
    padding: 18,
  },
  introductionTitle: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 18,
  },
  introductionText: {
    marginTop: 6,
    color: '#68758D',
    fontFamily: fonts.dmRegular,
    fontSize: 13,
    lineHeight: 19,
  },
  confirmButton: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 17,
    backgroundColor: colors.navy,
  },
  confirmButtonDisabled: {
    opacity: 0.5,
  },
  confirmButtonText: {
    color: colors.white,
    fontFamily: fonts.dmBold,
    fontSize: 14,
  },
  successMessage: {
    paddingVertical: 11,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: '#A8D6C2',
    borderRadius: 13,
    backgroundColor: '#EDF9F3',
    color: '#256247',
    fontFamily: fonts.dmMedium,
    fontSize: 12,
    lineHeight: 17,
  },
  infoMessage: {
    padding: 16,
    borderRadius: 15,
    backgroundColor: colors.white,
    color: '#68758D',
    fontFamily: fonts.dmRegular,
    fontSize: 13,
    textAlign: 'center',
  },
  radioOuter: {
    width: 19,
    height: 19,
    borderWidth: 2,
    borderColor: '#C7D1DF',
    borderRadius: 10,
    backgroundColor: colors.white,
  },
  radioOuterSelected: {
    borderWidth: 5,
    borderColor: colors.orange,
    backgroundColor: colors.navy,
  },
})
