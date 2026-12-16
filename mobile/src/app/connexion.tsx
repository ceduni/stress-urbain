// Écran Se connecter. Il collecte le courriel et le mot de passe et appelle login().

import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, StyleSheet, Text } from 'react-native'

import {
  Cadenas as CadenasIcon,
  Email as EmailIcon,
} from '@/assets/icons'
import { AuthLayout } from '@/components/AuthLayout'
import { ErrorMessage } from '@/components/ErrorMessage'
import { FormField } from '@/components/FormField'
import { AuthMascot, authMascotLine, type AuthField } from '@/components/mascot/AuthMascot'
import { PrimaryButton } from '@/components/PrimaryButton'
import { TextLinkRow } from '@/components/TextLinkRow'
import { ApiError, login } from '@/services/authApi'
import { fonts } from '@/theme'

export default function LoginScreen() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  // États utilisés pour afficher une erreur
  // et empêcher plusieurs envois simultanés
  const [errorMessage, setErrorMessage] = useState('')
  // Champ en cours de saisie, pour que Noisette réagisse
  const [focusedField, setFocusedField] = useState<AuthField>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Appelée par le bouton Se connecter. On vérifie que les champs sont remplis,
  // puis on envoie au serveur. En cas d'erreur, on affiche le message reçu.
  async function handleSubmit() {
    setErrorMessage('')

    if (!email.trim() || !password) {
      setErrorMessage('Veuillez entrer votre adresse e-mail et votre mot de passe.')
      return
    }

    setIsSubmitting(true)

    try {
      // Demande au serveur de vérifier les identifiants
      await login({ email: email.trim(), password })

      // La session est créée, la connexion est remplacée par l'accueil
      // On vide l'historique, pour que le bouton retour ne ramène pas à la connexion
      if (router.canDismiss()) {
        router.dismissAll()
      }
      router.replace('/accueil')
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : 'Impossible de se connecter pour le moment.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const mascotLine = authMascotLine('login', focusedField, errorMessage !== '')

  return (
    <AuthLayout
      title={'Bon retour\nparmi nous.'}
      subtitle="Connectez-vous pour continuer"
      onBack={() => router.replace('/acces')}
      mascot={<AuthMascot text={mascotLine.text} mood={mascotLine.mood} />}
    >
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
        placeholder="••••••••"
        autoComplete="current-password"
        textContentType="password"
        secureTextEntry
        autoCapitalize="none"
        returnKeyType="go"
        onSubmitEditing={handleSubmit}
        onFocus={() => setFocusedField('password')}
        onBlur={() => setFocusedField(null)}
      />

      {/* Fonctionnalité prévue, mais pas encore implémentée */}
      <Pressable
        accessibilityRole="button"
        style={styles.forgotPassword}
        hitSlop={8}
      >
        <Text style={styles.forgotPasswordText}>Mot de passe oublié ?</Text>
      </Pressable>

      {errorMessage !== '' && <ErrorMessage message={errorMessage} />}

      <PrimaryButton
        label={isSubmitting ? 'Connexion en cours…' : 'Se connecter'}
        disabled={isSubmitting}
        onPress={handleSubmit}
      />

      <TextLinkRow
        question="Pas encore de compte ?"
        linkLabel="S’inscrire"
        onPress={() => router.replace('/creer-compte')}
      />
    </AuthLayout>
  )
}

const styles = StyleSheet.create({
  forgotPassword: {
    alignSelf: 'flex-end',
    marginTop: -8,
  },
  forgotPasswordText: {
    color: '#FFA91F',
    fontFamily: fonts.dmMedium,
    fontSize: 15,
  },
})
