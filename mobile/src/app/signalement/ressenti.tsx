// Étape 4 du signalement, le formulaire.
// Les questions viennent du serveur et changent selon la zone et la catégorie.
// La personne donne son niveau de stress, répond aux questions, peut ajouter
// une description et une photo, puis envoie le tout au serveur.

import * as ImagePicker from 'expo-image-picker'
import { router } from 'expo-router'
import { Camera, Check, ChevronLeft, ImagePlus, Info, Send, X } from 'lucide-react-native'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { ErrorMessage } from '@/components/ErrorMessage'
import { LoadingState } from '@/components/LoadingState'
import { ApiError } from '@/services/authApi'
import {
  createReport,
  getReportQuestions,
  uploadReportPhoto,
  type AnswerValue,
  type ReportQuestion,
} from '@/services/reportApi'
import { clearReportDraft, getReportDraft, setLastSubmittedReport } from '@/services/reportDraft'
import { colors, fonts } from '@/theme'

type SelectedPhoto = {
  uri: string
  mimeType: string
  fileName: string
}

// Titre affiché au-dessus de chaque groupe de questions
const sectionTitles: Record<ReportQuestion['section'], string> = {
  common: 'Votre ressenti',
  category: 'À propos du problème',
  zone: 'À propos du lieu',
}

// Ordre d'affichage des sections dans le formulaire
const sectionOrder: ReportQuestion['section'][] = ['common', 'category', 'zone']

// Libellé et hauteur de chaque niveau de stress (affichage seulement)
const stressLevels = [
  { level: 1, label: 'Très faible', height: 36 },
  { level: 2, label: 'Faible', height: 48 },
  { level: 3, label: 'Moyen', height: 60 },
  { level: 4, label: 'Élevé', height: 72 },
  { level: 5, label: 'Très élevé', height: 84 },
]

// Vrai si la question a une réponse. Une case oui/non compte toujours comme répondue.
function isAnswered(question: ReportQuestion, value: AnswerValue | undefined) {
  if (question.answerType === 'boolean') {
    return true
  }
  if (Array.isArray(value)) {
    return value.length > 0
  }
  return typeof value === 'string' && value !== ''
}

export default function ReportFeelingScreen() {
  const insets = useSafeAreaInsets()
  const draft = useMemo(() => getReportDraft(), [])
  const { location, selectedContext, selectedCategory } = draft

  const scrollReference = useRef<ScrollViewInstance>(null)
  // Position de chaque question dans sa section, et position de chaque section,
  // pour pouvoir défiler jusqu'à une question oubliée
  const questionPositions = useRef<Record<string, { section: string | null; y: number }>>({})
  const sectionOffsets = useRef<Record<string, number>>({})

  const [questions, setQuestions] = useState<ReportQuestion[]>([])
  const [isLoadingQuestions, setIsLoadingQuestions] = useState(true)
  const [loadingError, setLoadingError] = useState('')

  const [stressLevel, setStressLevel] = useState<number | null>(null)
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({})
  const [description, setDescription] = useState('')
  const [photo, setPhoto] = useState<SelectedPhoto | null>(null)
  const [photoError, setPhotoError] = useState('')

  const [missingCodes, setMissingCodes] = useState<string[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')

  // Charge les questions qui correspondent à la zone et à la catégorie
  useEffect(() => {
    if (!selectedContext || !selectedCategory) {
      return
    }

    const controller = new AbortController()

    async function loadQuestions() {
      setIsLoadingQuestions(true)
      setLoadingError('')

      try {
        const result = await getReportQuestions(
          selectedContext!.zoneCode,
          selectedCategory!.code,
          controller.signal,
        )

        if (controller.signal.aborted) {
          return
        }

        setQuestions(result.questions)

        // Les questions oui ou non commencent à non
        const initialAnswers: Record<string, AnswerValue> = {}
        for (const question of result.questions) {
          if (question.answerType === 'boolean') {
            initialAnswers[question.code] = false
          }
        }
        setAnswers(initialAnswers)
      } catch (error) {
        if (controller.signal.aborted) {
          return
        }

        if (error instanceof ApiError && error.status === 401) {
          router.replace('/connexion')
          return
        }

        setLoadingError(
          error instanceof ApiError ? error.message : 'Impossible de charger le formulaire.',
        )
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingQuestions(false)
        }
      }
    }

    void loadQuestions()

    return () => controller.abort()
  }, [selectedContext, selectedCategory])

  // Range les questions à choix par section. Les questions oui/non sont à part.
  const choiceQuestionsBySection = useMemo(() => {
    const groups = sectionOrder.map((section) => ({
      section,
      questions: questions.filter(
        (question) => question.section === section && question.answerType !== 'boolean',
      ),
    }))

    return groups.filter((group) => group.questions.length > 0)
  }, [questions])

  const booleanQuestions = questions.filter((question) => question.answerType === 'boolean')

  // Nombre de réponses obligatoires qui manquent encore, affiché près du bouton
  const remainingCount =
    (stressLevel === null ? 1 : 0) +
    questions.filter((question) => question.required && !isAnswered(question, answers[question.code]))
      .length

  const selectedStress = stressLevels.find((item) => item.level === stressLevel) ?? null

  // Enregistre une réponse et enlève la question de la liste des oublis
  function setAnswer(code: string, value: AnswerValue) {
    setAnswers((current) => ({ ...current, [code]: value }))
    setMissingCodes((current) => current.filter((missingCode) => missingCode !== code))
  }

  // Choix multiple, on coche ou décoche une option
  function toggleMultipleChoice(code: string, value: string) {
    const current = answers[code]
    const selectedValues = Array.isArray(current) ? current : []

    setAnswer(
      code,
      selectedValues.includes(value)
        ? selectedValues.filter((item) => item !== value)
        : [...selectedValues, value],
    )
  }

  // Ajoute une photo, prise avec l'appareil photo ou choisie dans la galerie.
  // On demande la permission d'abord. La qualité est réduite à 70 %,
  // pour que l'envoi soit plus léger.
  async function pickPhoto(source: 'camera' | 'library') {
    setPhotoError('')

    const permission =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync()

    if (!permission.granted) {
      setPhotoError(
        source === 'camera'
          ? 'L’accès à l’appareil photo a été refusé.'
          : 'L’accès à vos photos a été refusé.',
      )
      return
    }

    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      quality: 0.7,
      allowsEditing: false,
    }

    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options)

    const asset = result.canceled ? null : result.assets[0]

    if (!asset) {
      return
    }

    const mimeType = asset.mimeType ?? 'image/jpeg'
    const extension = mimeType.split('/')[1] ?? 'jpg'

    setPhoto({
      uri: asset.uri,
      mimeType,
      fileName: asset.fileName ?? `photo.${extension}`,
    })
  }

  // Bouton Envoyer. Si une réponse obligatoire manque, on défile jusqu'à elle.
  // Sinon on envoie le signalement, puis la photo, et on ouvre l'écran de confirmation.
  async function submitReport() {
    if (!location || !selectedContext || !selectedCategory) {
      return
    }

    setSubmitError('')

    // Liste des questions obligatoires sans réponse
    const missing = [
      ...(stressLevel === null ? ['stress_level'] : []),
      ...questions
        .filter((question) => question.required && !isAnswered(question, answers[question.code]))
        .map((question) => question.code),
    ]

    if (missing.length > 0) {
      setMissingCodes(missing)

      // Fait défiler jusqu'à la première question à compléter
      const firstPosition = questionPositions.current[missing[0]!]
      if (firstPosition) {
        const sectionOffset = firstPosition.section
          ? (sectionOffsets.current[firstPosition.section] ?? 0)
          : 0
        scrollReference.current?.scrollTo({
          y: Math.max(sectionOffset + firstPosition.y - 12, 0),
          animated: true,
        })
      }
      return
    }

    setIsSubmitting(true)

    try {
      const result = await createReport({
        categoryCode: selectedCategory.code,
        stressLevel: stressLevel!,
        description: description.trim() || null,
        location: {
          latitude: location.latitude,
          longitude: location.longitude,
          accuracy: location.accuracy,
          source: location.source,
          addressLabel: location.addressLabel,
        },
        selectedContext: {
          zoneCode: selectedContext.zoneCode,
          contextSubtype: selectedContext.contextSubtype,
          selectionMethod: selectedContext.selectionMethod,
          osmElementType: selectedContext.osmElementType,
          osmId: selectedContext.osmId,
        },
        answers,
      })

      // Le signalement est enregistré. La photo est envoyée ensuite.
      // Si elle échoue, le signalement reste enregistré.
      let photoUploadError: string | null = null

      if (photo) {
        try {
          await uploadReportPhoto(result.report.id, photo)
        } catch (error) {
          photoUploadError =
            error instanceof ApiError ? error.message : 'La photo n’a pas pu être envoyée.'
        }
      }

      setLastSubmittedReport({
        id: result.report.id,
        reference: result.report.reference,
        categoryName: selectedCategory.name,
        zoneName: selectedContext.zoneName,
        place: selectedContext.featureName ?? location.addressLabel,
        photoError: photoUploadError,
      })

      clearReportDraft()
      router.replace('/signalement/confirmation')
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        router.replace('/connexion')
        return
      }

      setSubmitError(
        error instanceof ApiError
          ? error.message
          : 'Impossible d’envoyer le signalement pour le moment.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!location || !selectedContext || !selectedCategory) {
    return <LoadingState isError message="Le signalement en cours est incomplet." />
  }

  const showForm = !isLoadingQuestions && loadingError === ''

  return (
    <View style={stepStyles.screen}>
      <StepHeader
        step={4}
        backLabel="Retour au choix de la catégorie"
        onBack={() => router.back()}
      />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scrollReference}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={stepStyles.content}
        >
          <View style={styles.intro}>
            <Text style={stepStyles.title}>Vos habitudes, votre ressenti</Text>

            {/* Rappel de la catégorie et de la zone choisies */}
            <View style={styles.summaryChip}>
              <Text style={styles.summaryText} numberOfLines={1}>
                {selectedCategory.name} · {selectedContext.zoneName}
              </Text>
            </View>
          </View>

          {isLoadingQuestions && (
            <View style={styles.loading}>
              <ActivityIndicator color={colors.orange} />
              <Text style={styles.loadingText}>Chargement du formulaire…</Text>
            </View>
          )}

          {loadingError !== '' && <ErrorMessage message={loadingError} />}

          {showForm && (
            <>
              {/* Intensité du stress */}
              <View
                style={[stepStyles.card, missingCodes.includes('stress_level') && styles.cardMissing]}
                onLayout={(event) => {
                  questionPositions.current.stress_level = {
                    section: null,
                    y: event.nativeEvent.layout.y,
                  }
                }}
              >
                <View style={styles.scaleHeader}>
                  <Text style={styles.questionLabel}>Niveau de stress</Text>
                  {selectedStress && (
                    <Text style={styles.scaleValue}>{selectedStress.label}</Text>
                  )}
                </View>
                <Text style={styles.questionHelp}>
                  Évaluez le niveau de stress ressenti à cet endroit.
                </Text>

                <View style={styles.scaleRow} accessibilityRole="radiogroup">
                  {stressLevels.map(({ level, height }) => {
                    const isSelected = stressLevel === level

                    return (
                      <Pressable
                        key={level}
                        accessibilityRole="radio"
                        accessibilityLabel={`Stress ${level} sur 5`}
                        accessibilityState={{ checked: isSelected }}
                        onPress={() => {
                          setStressLevel(level)
                          setMissingCodes((current) =>
                            current.filter((code) => code !== 'stress_level'),
                          )
                        }}
                        style={[
                          styles.scaleBar,
                          { height },
                          isSelected && styles.scaleBarSelected,
                        ]}
                      >
                        <Text style={[styles.scaleText, isSelected && styles.scaleTextSelected]}>
                          {level}
                        </Text>
                      </Pressable>
                    )
                  })}
                </View>

                <View style={styles.scaleLegend}>
                  <Text style={styles.scaleLegendText}>Très faible</Text>
                  <Text style={styles.scaleLegendText}>Très élevé</Text>
                </View>

                {missingCodes.includes('stress_level') && (
                  <Text style={styles.missingText}>Veuillez choisir un niveau.</Text>
                )}
              </View>

              <View style={styles.notice}>
                <Info size={18} color={ui.accentText} />
                <Text style={styles.noticeText}>
                  Vos réponses décrivent votre expérience. Il n’y a pas de mauvaise réponse.
                </Text>
              </View>

              {/* Questions à choix, par section */}
              {choiceQuestionsBySection.map((group) => (
                <View
                  key={group.section}
                  style={styles.section}
                  onLayout={(event) => {
                    sectionOffsets.current[group.section] = event.nativeEvent.layout.y
                  }}
                >
                  {group.section !== 'common' && (
                    <Text style={styles.sectionTitle}>{sectionTitles[group.section]}</Text>
                  )}

                  {group.questions.map((question) => (
                    <View
                      key={question.code}
                      style={[
                        stepStyles.card,
                        missingCodes.includes(question.code) && styles.cardMissing,
                      ]}
                      onLayout={(event) => {
                        questionPositions.current[question.code] = {
                          section: group.section,
                          y: event.nativeEvent.layout.y,
                        }
                      }}
                    >
                      <QuestionField
                        question={question}
                        value={answers[question.code]}
                        onSelect={(value) => setAnswer(question.code, value)}
                        onToggle={(value) => toggleMultipleChoice(question.code, value)}
                      />

                      {missingCodes.includes(question.code) && (
                        <Text style={styles.missingText}>Veuillez répondre à cette question.</Text>
                      )}
                    </View>
                  ))}
                </View>
              ))}

              {/* Situation de la personne */}
              {booleanQuestions.length > 0 && (
                <View style={stepStyles.card}>
                  <Text style={styles.questionLabel}>Votre situation</Text>

                  <View style={styles.situationList}>
                    {booleanQuestions.map((question) => {
                      const isOn = answers[question.code] === true

                      return (
                        <View
                          key={question.code}
                          style={[styles.situationRow, isOn && styles.situationRowOn]}
                        >
                          <View style={styles.situationText}>
                            <Text style={styles.situationLabel}>{question.label}</Text>
                            {question.helpText && (
                              <Text style={styles.situationHelp}>{question.helpText}</Text>
                            )}
                          </View>

                          <Switch
                            value={isOn}
                            onValueChange={(value) => setAnswer(question.code, value)}
                            trackColor={{ false: ui.line, true: colors.orange }}
                            thumbColor={colors.white}
                            accessibilityLabel={question.label}
                          />
                        </View>
                      )
                    })}
                  </View>
                </View>
              )}

              {/* Détails facultatifs */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Ajouter des détails</Text>

                <View style={stepStyles.card}>
                  <Text style={styles.questionLabel}>Description (facultatif)</Text>

                  <TextInput
                    value={description}
                    onChangeText={setDescription}
                    placeholder="Décrivez la situation…"
                    placeholderTextColor={ui.placeholder}
                    multiline
                    maxLength={2000}
                    textAlignVertical="top"
                    accessibilityLabel="Description"
                    style={styles.descriptionInput}
                  />

                  <Text style={styles.characterCount}>{description.length} / 2000</Text>
                </View>

                <View style={stepStyles.card}>
                  <Text style={styles.questionLabel}>Photo (facultatif)</Text>
                  <Text style={styles.questionHelp}>
                    Évitez de photographier le visage des personnes ou les plaques
                    d’immatriculation.
                  </Text>

                  {photo ? (
                    <View style={styles.photoPreview}>
                      <Image source={{ uri: photo.uri }} style={styles.photoImage} />

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Retirer la photo"
                        onPress={() => setPhoto(null)}
                        style={styles.photoRemove}
                      >
                        <X size={18} color={colors.white} />
                      </Pressable>
                    </View>
                  ) : (
                    <View style={styles.photoButtons}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => void pickPhoto('camera')}
                        style={styles.photoButton}
                      >
                        <View style={styles.photoIcon}>
                          <Camera size={22} color={ui.orangeIcon} />
                        </View>
                        <Text style={styles.photoButtonText}>Prendre une photo</Text>
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        onPress={() => void pickPhoto('library')}
                        style={styles.photoButton}
                      >
                        <View style={styles.photoIcon}>
                          <ImagePlus size={22} color={ui.orangeIcon} />
                        </View>
                        <Text style={styles.photoButtonText}>Choisir une photo</Text>
                      </Pressable>
                    </View>
                  )}

                  {photoError !== '' && <Text style={styles.missingText}>{photoError}</Text>}
                </View>
              </View>

              {missingCodes.length > 0 && (
                <ErrorMessage
                  message={`Il reste ${missingCodes.length} question${missingCodes.length > 1 ? 's' : ''} à compléter.`}
                />
              )}

              {submitError !== '' && <ErrorMessage message={submitError} />}
            </>
          )}
        </ScrollView>

        {/* Bouton fixé en bas de l'écran */}
        {showForm && (
          <View style={[stepStyles.footer, { paddingBottom: insets.bottom + 16 }]}>
            {remainingCount > 0 && missingCodes.length === 0 && (
              <Text style={styles.remainingText}>
                {remainingCount} question{remainingCount > 1 ? 's' : ''} obligatoire
                {remainingCount > 1 ? 's' : ''} à compléter
              </Text>
            )}

            <Pressable
              accessibilityRole="button"
              disabled={isSubmitting}
              onPress={() => void submitReport()}
              style={({ pressed }) => [
                styles.submitButton,
                pressed && styles.submitButtonPressed,
                isSubmitting && stepStyles.buttonDisabled,
              ]}
            >
              {isSubmitting && <ActivityIndicator color={colors.navy} />}
              <Text style={styles.submitButtonText}>
                {isSubmitting ? 'Envoi en cours…' : 'Envoyer le signalement'}
              </Text>
              {!isSubmitting && <Send size={20} color={colors.navy} />}
            </Pressable>
          </View>
        )}
      </KeyboardAvoidingView>
    </View>
  )
}

type QuestionFieldProps = {
  question: ReportQuestion
  value: AnswerValue | undefined
  onSelect: (value: string) => void
  onToggle: (value: string) => void
}

// Une question à choix unique ou multiple, affichée en pastilles
function QuestionField({ question, value, onSelect, onToggle }: QuestionFieldProps) {
  const isMultiple = question.answerType === 'multiple'

  return (
    <View>
      <Text style={styles.questionLabel}>
        {question.label}
        {question.required ? '' : ' (facultatif)'}
      </Text>

      {question.helpText ? (
        <Text style={styles.questionHelp}>{question.helpText}</Text>
      ) : (
        isMultiple && <Text style={styles.questionHelp}>Plusieurs choix possibles</Text>
      )}

      <View style={styles.options} accessibilityRole={isMultiple ? undefined : 'radiogroup'}>
        {question.options.map((option) => {
          const isSelected = isMultiple
            ? Array.isArray(value) && value.includes(option.value)
            : value === option.value

          return (
            <Pressable
              key={option.value}
              accessibilityRole={isMultiple ? 'checkbox' : 'radio'}
              accessibilityState={{ checked: isSelected }}
              onPress={() => (isMultiple ? onToggle(option.value) : onSelect(option.value))}
              style={[styles.option, isSelected && styles.optionSelected]}
            >
              {isSelected && <Check size={16} color={colors.orange} strokeWidth={3} />}

              <Text style={[styles.optionText, isSelected && styles.optionTextSelected]}>
                {option.label}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

// Couleurs propres à la nouvelle version (à déplacer dans theme.ts si on garde ce style partout)
const ui = {
  background: '#F7F4EE',
  line: '#E4DED1',
  neutralIcon: '#F2EEE5',
  selectedBackground: '#FFF7E6',
  muted: '#6B7186',
  accentText: '#C77A00',
  orangeIcon: '#E08A00',
  eyebrow: '#8A7A55',
  placeholder: '#8A8FA3',
  success: '#1F9D6B',
  error: '#C2303F',
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  intro: {
    gap: 10,
  },
  summaryChip: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    height: 34,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1.5,
    borderColor: ui.line,
    borderRadius: 17,
    backgroundColor: colors.white,
  },
  summaryText: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 13,
  },
  loading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 16,
    borderRadius: 18,
    backgroundColor: colors.white,
  },
  loadingText: {
    color: ui.muted,
    fontFamily: fonts.dmRegular,
    fontSize: 14,
  },
  section: {
    gap: 12,
  },
  sectionTitle: {
    marginTop: 6,
    color: colors.navy,
    fontFamily: fonts.balooExtraBold,
    fontSize: 22,
  },
  cardMissing: {
    borderColor: '#F04455',
  },
  questionLabel: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 16,
    lineHeight: 22,
  },
  questionHelp: {
    marginTop: 2,
    color: ui.placeholder,
    fontFamily: fonts.dmRegular,
    fontSize: 13,
    lineHeight: 18,
  },
  missingText: {
    marginTop: 8,
    color: ui.error,
    fontFamily: fonts.dmMedium,
    fontSize: 13,
  },

  // Échelle de stress
  scaleHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 10,
  },
  scaleValue: {
    color: '#D9480F',
    fontFamily: fonts.dmBold,
    fontSize: 15,
  },
  scaleRow: {
    height: 84,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    marginTop: 14,
  },
  scaleBar: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: ui.neutralIcon,
  },
  scaleBarSelected: {
    backgroundColor: colors.navy,
    shadowColor: '#0E1A3D',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 4,
  },
  scaleText: {
    color: ui.muted,
    fontFamily: fonts.dmBold,
    fontSize: 15,
  },
  scaleTextSelected: {
    color: colors.orange,
    fontSize: 17,
  },
  scaleLegend: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  scaleLegendText: {
    color: ui.placeholder,
    fontFamily: fonts.dmMedium,
    fontSize: 13,
  },

  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: ui.selectedBackground,
  },
  noticeText: {
    flex: 1,
    color: colors.navy,
    fontFamily: fonts.dmRegular,
    fontSize: 13.5,
    lineHeight: 19,
  },

  // Choix de réponse en pastilles
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  option: {
    maxWidth: '100%',
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 22,
    backgroundColor: ui.neutralIcon,
  },
  optionSelected: {
    backgroundColor: colors.navy,
  },
  optionText: {
    flexShrink: 1,
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 14,
    lineHeight: 19,
  },
  optionTextSelected: {
    color: colors.white,
  },

  // Situation
  situationList: {
    gap: 8,
    marginTop: 10,
  },
  situationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 2,
    borderColor: ui.neutralIcon,
    borderRadius: 16,
    backgroundColor: ui.neutralIcon,
  },
  situationRowOn: {
    borderColor: colors.orange,
    backgroundColor: ui.selectedBackground,
  },
  situationText: {
    flex: 1,
  },
  situationLabel: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 14,
  },
  situationHelp: {
    marginTop: 2,
    color: ui.muted,
    fontFamily: fonts.dmRegular,
    fontSize: 12.5,
  },

  // Description et photo
  descriptionInput: {
    minHeight: 110,
    marginTop: 10,
    padding: 14,
    borderWidth: 1.5,
    borderColor: ui.line,
    borderRadius: 16,
    backgroundColor: ui.background,
    color: colors.navy,
    fontFamily: fonts.dmRegular,
    fontSize: 15,
    lineHeight: 21,
  },
  characterCount: {
    marginTop: 6,
    color: ui.placeholder,
    fontFamily: fonts.dmRegular,
    fontSize: 12,
    textAlign: 'right',
  },
  photoButtons: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  photoButton: {
    flex: 1,
    minHeight: 96,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#D6D0C2',
    borderRadius: 18,
    backgroundColor: ui.background,
  },
  photoIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    backgroundColor: '#FFF1D2',
  },
  photoButtonText: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 13,
    textAlign: 'center',
  },
  photoPreview: {
    marginTop: 12,
    overflow: 'hidden',
    borderRadius: 18,
  },
  photoImage: {
    width: '100%',
    height: 200,
    backgroundColor: ui.neutralIcon,
  },
  photoRemove: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 17,
    backgroundColor: 'rgba(14, 27, 60, 0.75)',
  },

  // Envoi
  submitButton: {
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: 18,
    backgroundColor: colors.orange,
  },
  submitButtonPressed: {
    backgroundColor: '#FFB43D',
  },
  submitButtonText: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 18,
  },
  remainingText: {
    color: ui.muted,
    fontFamily: fonts.dmRegular,
    fontSize: 13,
    textAlign: 'center',
  },
})

// ——— Styles et en-tête de la nouvelle version, gardés dans ce fichier ———


const stepStyles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: ui.background,
  },
  content: {
    gap: 16,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 24,
  },
  intro: {
    gap: 6,
  },
  title: {
    color: colors.navy,
    fontFamily: fonts.balooExtraBold,
    fontSize: 30,
    lineHeight: 38,
  },
  subtitle: {
    color: ui.muted,
    fontFamily: fonts.dmRegular,
    fontSize: 15,
    lineHeight: 21,
  },
  eyebrow: {
    color: ui.eyebrow,
    fontFamily: fonts.dmBold,
    fontSize: 13,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  card: {
    gap: 4,
    padding: 18,
    borderWidth: 2,
    borderColor: colors.white,
    borderRadius: 22,
    backgroundColor: colors.white,
  },
  infoMessage: {
    padding: 16,
    borderRadius: 18,
    backgroundColor: colors.white,
    color: ui.muted,
    fontFamily: fonts.dmRegular,
    fontSize: 14,
    textAlign: 'center',
  },
  footer: {
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: ui.background,
    borderTopWidth: 1,
    borderTopColor: ui.line,
  },
  primaryButton: {
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: 18,
    backgroundColor: colors.navy,
  },
  primaryButtonText: {
    color: colors.white,
    fontFamily: fonts.dmBold,
    fontSize: 18,
  },
  buttonDisabled: {
    opacity: 0.4,
  },
})

type StepHeaderProps = {
  step: number
  total?: number
  backLabel: string
  onBack: () => void
}

function StepHeader({ step, total = 4, backLabel, onBack }: StepHeaderProps) {
  const insets = useSafeAreaInsets()

  return (
    <View style={[headerStyles.topBar, { paddingTop: insets.top + 8 }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={backLabel}
        hitSlop={6}
        onPress={onBack}
        style={headerStyles.backButton}
      >
        <ChevronLeft size={24} color={colors.navy} />
      </Pressable>

      <StepProgress step={step} total={total} />

      <Text style={headerStyles.stepText}>
        {step}/{total}
      </Text>
    </View>
  )
}

// Barre de progression seule (utilisée aussi dans le panneau de l'étape 1)
function StepProgress({ step, total = 4 }: { step: number; total?: number }) {
  return (
    <View
      style={headerStyles.progress}
      accessibilityRole="progressbar"
      accessibilityLabel={`Étape ${step} sur ${total}`}
    >
      {Array.from({ length: total }).map((_, index) => (
        <View key={index} style={[headerStyles.segment, index < step && headerStyles.segmentDone]} />
      ))}
    </View>
  )
}

const headerStyles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 20,
    paddingBottom: 6,
    backgroundColor: ui.background,
  },
  backButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: ui.line,
    backgroundColor: colors.white,
  },
  progress: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
  },
  segment: {
    flex: 1,
    height: 5,
    borderRadius: 3,
    backgroundColor: ui.line,
  },
  segmentDone: {
    backgroundColor: colors.orange,
  },
  stepText: {
    color: ui.muted,
    fontFamily: fonts.dmBold,
    fontSize: 14,
  },
})
