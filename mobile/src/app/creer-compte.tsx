// Écran Créer un compte. Il collecte les informations et appelle register().

import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import {
  Cadenas as CadenasIcon,
  Email as EmailIcon,
  Utilisateur as UtilisateurIcon,
} from '@/assets/icons'
import { AuthLayout } from '@/components/AuthLayout'
import { ErrorMessage } from '@/components/ErrorMessage'
import { FormField } from '@/components/FormField'
import { AuthMascot, authMascotLine, type AuthField } from '@/components/mascot/AuthMascot'
import { PrimaryButton } from '@/components/PrimaryButton'
import { TextLinkRow } from '@/components/TextLinkRow'
import { ApiError, register, type AgeGroup } from '@/services/authApi'
import { colors, fonts } from '@/theme'

const ageRanges: Array<{ label: string; value: AgeGroup }> = [
  { label: '18-24', value: '18_24' },
  { label: '25-44', value: '25_44' },
  { label: '45-64', value: '45_64' },
  { label: '65+', value: '65_plus' },
]

export default function CreateAccountScreen() {
  // En React Native, il n'y a pas de <form>.
  // Chaque champ garde donc sa valeur dans un état.
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [selectedAge, setSelectedAge] = useState<AgeGroup | ''>('')

  const [errorMessage, setErrorMessage] = useState('')
  // Champ en cours de saisie, pour que Noisette réagisse
  const [focusedField, setFocusedField] = useState<AuthField>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Appelée par le bouton Créer mon compte. On vérifie les champs ici d'abord,
  // puis le serveur vérifie encore de son côté avant de créer le compte.
  async function handleSubmit() {
    setErrorMessage('')

    // Ces vérifications remplacent les attributs required et minLength du web
    if (fullName.trim().length < 2) {
      setErrorMessage('Veuillez entrer votre nom complet.')
      return
    }

    if (!email.trim()) {
      setErrorMessage('Veuillez entrer votre adresse e-mail.')
      return
    }

    if (password.length < 8) {
      setErrorMessage('Le mot de passe doit contenir au moins 8 caractères.')
      return
    }

    if (!selectedAge) {
      setErrorMessage('Veuillez sélectionner votre tranche d’âge.')
      return
    }

    setIsSubmitting(true)

    try {
      await register({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        ageGroup: selectedAge,
      })

      // Le compte et la session ont été créés, l'utilisateur accède à l'accueil
      // On vide l'historique, pour que le bouton retour ne ramène pas à l'inscription
      if (router.canDismiss()) {
        router.dismissAll()
      }
      router.replace('/accueil')
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : 'Impossible de créer le compte pour le moment.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const mascotLine = authMascotLine('register', focusedField, errorMessage !== '')

  return (
    <AuthLayout
      title={'Créez votre\ncompte.'}
      subtitle="Rejoignez la communauté CivAlert"
      onBack={() => router.replace('/acces')}
      mascot={<AuthMascot text={mascotLine.text} mood={mascotLine.mood} />}
    >
      <FormField
        label="Nom complet"
        Icon={UtilisateurIcon}
        value={fullName}
        onChangeText={setFullName}
        placeholder="Marie Dupont"
        autoComplete="name"
        textContentType="name"
        maxLength={120}
        returnKeyType="next"
        onFocus={() => setFocusedField('name')}
        onBlur={() => setFocusedField(null)}
      />

      <FormField
        label="Adresse e-mail"
        Icon={EmailIcon}
        value={email}
        onChangeText={setEmail}
        placeholder="vous@exemple.fr"
        autoComplete="email"
        textContentType="emailAddress"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={254}
        returnKeyType="next"
        onFocus={() => setFocusedField('email')}
        onBlur={() => setFocusedField(null)}
      />

      <FormField
        label="Mot de passe"
        Icon={CadenasIcon}
        value={password}
        onChangeText={setPassword}
        placeholder="Min. 8 caractères"
        autoComplete="new-password"
        textContentType="newPassword"
        secureTextEntry
        autoCapitalize="none"
        maxLength={72}
        onFocus={() => setFocusedField('password')}
        onBlur={() => setFocusedField(null)}
      />

      <View style={styles.ageField}>
        <Text style={styles.ageLabel}>Tranche d’âge</Text>

        <View style={styles.ageOptions} accessibilityRole="radiogroup">
          {ageRanges.map((ageRange) => {
            const isSelected = selectedAge === ageRange.value

            return (
              <Pressable
                key={ageRange.value}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
                onPress={() => setSelectedAge(ageRange.value)}
                style={[styles.ageButton, isSelected && styles.ageButtonSelected]}
              >
                <Text
                  style={[
                    styles.ageButtonText,
                    isSelected && styles.ageButtonTextSelected,
                  ]}
                >
                  {ageRange.label}
                </Text>
              </Pressable>
            )
          })}
        </View>
      </View>

      {errorMessage !== '' && <ErrorMessage message={errorMessage} />}

      <PrimaryButton
        label={isSubmitting ? 'Création en cours…' : 'Créer mon compte'}
        disabled={isSubmitting}
        onPress={handleSubmit}
      />

      <TextLinkRow
        question="Déjà inscrit ?"
        linkLabel="Se connecter"
        onPress={() => router.replace('/connexion')}
      />
    </AuthLayout>
  )
}

const styles = StyleSheet.create({
  ageField: {
    gap: 2,
  },
  ageLabel: {
    color: colors.label,
    fontFamily: fonts.balooSemiBold,
    fontSize: 15,
    lineHeight: 24,
  },
  ageOptions: {
    flexDirection: 'row',
    gap: 8,
  },
  ageButton: {
    flex: 1,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.white,
  },
  ageButtonSelected: {
    borderColor: colors.navy,
    backgroundColor: colors.navy,
  },
  ageButtonText: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 11,
  },
  ageButtonTextSelected: {
    color: colors.white,
  },
})
