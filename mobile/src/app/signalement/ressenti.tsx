// Étape 4 du signalement, le formulaire.
// Les questions viennent du serveur et changent selon la zone et la catégorie.
// Pour un "moi aussi", seules les questions sur le ressenti sont posées.
// Ordre du formulaire, la photo (facultative), les questions sur le problème,
// celles sur le lieu, puis le ressenti (niveau de stress et nature du stress),
// la situation de la personne et un commentaire. Ensuite on envoie le tout au serveur.

import * as ImagePicker from 'expo-image-picker'
import { router } from 'expo-router'
import { Camera, Check, ChevronDown, ChevronLeft, ImagePlus, Info, Send, X } from 'lucide-react-native'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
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
import { MascotCompanion } from '@/components/mascot/MascotCompanion'
import {
  dangerCategories,
  mascotLines,
  moodForStress,
  pick,
  type MascotLine,
} from '@/components/mascot/mascotMessages'
import { StressFace, stressColors } from '@/components/StressFace'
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
const sectionOrder: ReportQuestion['section'][] = ['category', 'zone', 'common']

// Les 5 niveaux de stress. Chaque niveau a un visage (StressFace), un nom et une phrase
// qui aide la personne à choisir. Seul le chiffre est envoyé au serveur.
const stressLevels = [
  { level: 1, label: 'Un peu gêné', description: 'Ça m’a dérangé, sans plus.' },
  { level: 2, label: 'Gêné', description: 'J’ai dû faire attention ou ralentir.' },
  { level: 3, label: 'Stressé', description: 'J’étais tendu ou mal à l’aise.' },
  { level: 4, label: 'Très stressé', description: 'Je me suis senti en danger ou bloqué.' },
  { level: 5, label: 'Extrêmement stressé', description: 'J’ai eu peur ou j’ai dû renoncer.' },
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
  const { location, selectedContext, selectedCategory, joinedGroup } = draft

  // "Moi aussi" : le problème est déjà décrit par les autres,
  // on ne pose que les questions sur le ressenti
  const isJoining = joinedGroup !== null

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
  const [isScaleInfoVisible, setIsScaleInfoVisible] = useState(false)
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

        setQuestions(
          isJoining
            ? result.questions.filter((question) => question.section === 'common')
            : result.questions,
        )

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

  // Le problème et le lieu d'abord, le ressenti ensuite (voir l'affichage plus bas)
  const problemGroups = choiceQuestionsBySection.filter((group) => group.section !== 'common')
  const commonGroups = choiceQuestionsBySection.filter((group) => group.section === 'common')

  const booleanQuestions = questions.filter((question) => question.answerType === 'boolean')

  // Nombre de réponses obligatoires qui manquent encore, affiché près du bouton
  const remainingCount =
    (stressLevel === null ? 1 : 0) +
    questions.filter((question) => question.required && !isAnswered(question, answers[question.code]))
      .length

  const selectedStress = stressLevels.find((item) => item.level === stressLevel) ?? null

  // Ce que dit Noisette. Au début, selon le problème. Ensuite, selon le stress choisi.
  const categoryCode = selectedCategory?.code ?? ''
  const mascotLine = useMemo<MascotLine>(() => {
    if (stressLevel !== null) {
      return {
        mood: moodForStress(stressLevel),
        text: pick(mascotLines.stress[stressLevel] ?? mascotLines.form),
      }
    }
    if (isJoining) {
      return { mood: 'happy', text: pick(mascotLines.joinForm) }
    }
    if (dangerCategories.has(categoryCode)) {
      return { mood: 'worried', text: pick(mascotLines.categoryDanger) }
    }
    return { mood: 'happy', text: pick(mascotLines.form) }
  }, [stressLevel, isJoining, categoryCode])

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
        joinedReportId: joinedGroup?.id ?? null,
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
        joinedPeopleCount: joinedGroup ? joinedGroup.peopleCount + 1 : null,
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
            <Text style={stepStyles.title}>
              {isJoining ? 'Votre expérience' : 'Décrivez le problème'}
            </Text>

            {isJoining ? (
              // Rappel du problème rejoint avec "moi aussi"
              <View style={styles.joinBanner}>
                <Text style={styles.joinBannerTitle}>
                  Vous rejoignez, {selectedCategory.name.toLowerCase()}
                </Text>
                <Text style={styles.joinBannerText}>
                  {joinedGroup.peopleCount > 1
                    ? `${joinedGroup.peopleCount} personnes ont déjà signalé ce problème.`
                    : 'Une personne a déjà signalé ce problème.'}{' '}
                  Il est déjà décrit, dites-nous seulement comment vous l’avez vécu.
                </Text>
              </View>
            ) : (
              // Rappel de la catégorie et de la zone choisies
              <View style={styles.summaryChip}>
                <Text style={styles.summaryText} numberOfLines={1}>
                  {selectedCategory.name} · {selectedContext.zoneName}
                </Text>
              </View>
            )}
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
              {/* Photo en premier, facultative */}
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

              {/* Questions sur le problème, puis sur le lieu */}
              <QuestionGroups
                groups={problemGroups}
                answers={answers}
                missingCodes={missingCodes}
                onSelect={setAnswer}
                onToggle={toggleMultipleChoice}
                onSectionLayout={(section, y) => {
                  sectionOffsets.current[section] = y
                }}
                onQuestionLayout={(code, section, y) => {
                  questionPositions.current[code] = { section, y }
                }}
              />

              <Text style={styles.sectionTitle}>Votre ressenti</Text>

              {/* Noisette réagit ici, juste au-dessus du niveau de stress */}
              <View style={styles.mascot}>
                <MascotCompanion line={mascotLine} size={72} />
              </View>

              {/* Niveau de stress, avec un visage et une phrase pour chaque niveau */}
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
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Comprendre l’échelle de stress"
                    hitSlop={8}
                    onPress={() => setIsScaleInfoVisible(true)}
                    style={styles.infoButton}
                  >
                    <Info size={16} color={ui.accentText} />
                    <Text style={styles.infoButtonText}>L’échelle</Text>
                  </Pressable>
                </View>
                <Text style={styles.questionHelp}>
                  Touchez le visage qui ressemble le plus à ce que vous avez ressenti.
                </Text>

                <View style={styles.scaleRow} accessibilityRole="radiogroup">
                  {stressLevels.map(({ level, label }) => {
                    const isSelected = stressLevel === level

                    return (
                      <Pressable
                        key={level}
                        accessibilityRole="radio"
                        accessibilityLabel={`${level} sur 5, ${label}`}
                        accessibilityState={{ checked: isSelected }}
                        onPress={() => {
                          setStressLevel(level)
                          setMissingCodes((current) =>
                            current.filter((code) => code !== 'stress_level'),
                          )
                        }}
                        style={[
                          styles.scaleTile,
                          isSelected && [
                            styles.scaleTileSelected,
                            { borderColor: stressColors[level] },
                          ],
                        ]}
                      >
                        <StressFace level={level} size={34} />
                        <Text
                          style={[styles.scaleText, isSelected && { color: stressColors[level] }]}
                        >
                          {level}
                        </Text>
                      </Pressable>
                    )
                  })}
                </View>

                {selectedStress ? (
                  <View style={styles.scaleChoice}>
                    <Text style={styles.scaleChoiceLabel}>{selectedStress.label}</Text>
                    <Text style={styles.scaleChoiceText}>{selectedStress.description}</Text>
                  </View>
                ) : (
                  <View style={styles.scaleLegend}>
                    <Text style={styles.scaleLegendText}>Un peu gêné</Text>
                    <Text style={styles.scaleLegendText}>Extrêmement stressé</Text>
                  </View>
                )}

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

              {/* Questions générales sur le ressenti */}
              <QuestionGroups
                groups={commonGroups}
                answers={answers}
                missingCodes={missingCodes}
                onSelect={setAnswer}
                onToggle={toggleMultipleChoice}
                onSectionLayout={(section, y) => {
                  sectionOffsets.current[section] = y
                }}
                onQuestionLayout={(code, section, y) => {
                  questionPositions.current[code] = { section, y }
                }}
              />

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

              {/* Commentaire facultatif, à la fin */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Autre chose à ajouter ?</Text>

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

      {/* Explication de l'échelle de stress. On ne la rend que quand elle est ouverte,
          sinon une fenêtre cachée peut bloquer les touchers sur iPhone. */}
      {isScaleInfoVisible && (
        <Modal
          transparent
          animationType="fade"
          visible
          onRequestClose={() => setIsScaleInfoVisible(false)}
        >
          <Pressable
            accessibilityLabel="Fermer"
            style={styles.modalBackdrop}
            onPress={() => setIsScaleInfoVisible(false)}
          >
            <Pressable style={styles.modalCard} onPress={() => {}}>
              <Text style={styles.modalTitle}>L’échelle de stress</Text>
              <Text style={styles.questionHelp}>
                Il n’y a pas de mauvaise réponse. Choisissez ce qui décrit le mieux votre
                expérience à cet endroit.
              </Text>

              <View style={styles.modalList}>
                {stressLevels.map(({ level, label, description }) => (
                  <View key={level} style={styles.modalRow}>
                    <View style={styles.modalIcon}>
                      <StressFace level={level} size={30} />
                    </View>
                    <View style={styles.modalRowText}>
                      <Text style={styles.modalRowLabel}>
                        {level}. {label}
                      </Text>
                      <Text style={styles.modalRowDescription}>{description}</Text>
                    </View>
                  </View>
                ))}
              </View>

              <Pressable
                accessibilityRole="button"
                onPress={() => setIsScaleInfoVisible(false)}
                style={styles.modalButton}
              >
                <Text style={styles.modalButtonText}>Compris</Text>
              </Pressable>
            </Pressable>
          </Pressable>
        </Modal>
      )}
    </View>
  )
}

type QuestionGroup = {
  section: ReportQuestion['section']
  questions: ReportQuestion[]
}

type QuestionGroupsProps = {
  groups: QuestionGroup[]
  answers: Record<string, AnswerValue>
  missingCodes: string[]
  onSelect: (code: string, value: string) => void
  onToggle: (code: string, value: string) => void
  onSectionLayout: (section: string, y: number) => void
  onQuestionLayout: (code: string, section: string, y: number) => void
}

// Affiche des groupes de questions, chacun avec son titre et ses cartes.
// Utilisé deux fois, pour le problème et le lieu, puis pour le ressenti.
// Les positions sont remontées pour pouvoir défiler jusqu'à une question oubliée.
function QuestionGroups({
  groups,
  answers,
  missingCodes,
  onSelect,
  onToggle,
  onSectionLayout,
  onQuestionLayout,
}: QuestionGroupsProps) {
  return (
    <>
      {groups.map((group) => (
        <View
          key={group.section}
          style={styles.section}
          onLayout={(event) => onSectionLayout(group.section, event.nativeEvent.layout.y)}
        >
          {group.section !== 'common' && (
            <Text style={styles.sectionTitle}>{sectionTitles[group.section]}</Text>
          )}

          {group.questions.map((question) => (
            <View
              key={question.code}
              style={[stepStyles.card, missingCodes.includes(question.code) && styles.cardMissing]}
              onLayout={(event) =>
                onQuestionLayout(question.code, group.section, event.nativeEvent.layout.y)
              }
            >
              <QuestionField
                question={question}
                value={answers[question.code]}
                onSelect={(value) => onSelect(question.code, value)}
                onToggle={(value) => onToggle(question.code, value)}
              />

              {missingCodes.includes(question.code) && (
                <Text style={styles.missingText}>Veuillez répondre à cette question.</Text>
              )}
            </View>
          ))}
        </View>
      ))}
    </>
  )
}

type QuestionFieldProps = {
  question: ReportQuestion
  value: AnswerValue | undefined
  onSelect: (value: string) => void
  onToggle: (value: string) => void
}

// Une question à choix unique ou multiple, affichée en pastilles.
// Une question facultative est repliée au départ : on voit seulement son titre,
// avec une flèche pour afficher les réponses. Une fois repliée, la réponse choisie
// reste visible sous le titre.
function QuestionField({ question, value, onSelect, onToggle }: QuestionFieldProps) {
  const isMultiple = question.answerType === 'multiple'
  const [isOpen, setIsOpen] = useState(question.required)

  // Texte des réponses déjà choisies, pour le résumé quand la question est repliée
  const selectedLabels = question.options
    .filter((option) =>
      isMultiple
        ? Array.isArray(value) && value.includes(option.value)
        : value === option.value,
    )
    .map((option) => option.label)

  const label = (
    <Text style={styles.questionLabel}>
      {question.label}
      {question.required ? '' : ' (facultatif)'}
    </Text>
  )

  return (
    <View>
      {question.required ? (
        label
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: isOpen }}
          accessibilityHint={isOpen ? 'Masquer les réponses' : 'Afficher les réponses'}
          onPress={() => setIsOpen((open) => !open)}
          hitSlop={6}
          style={styles.optionalHeader}
        >
          <View style={styles.optionalTitle}>{label}</View>
          <View style={[styles.chevron, isOpen && styles.chevronOpen]}>
            <ChevronDown size={20} color={colors.navy} strokeWidth={2.4} />
          </View>
        </Pressable>
      )}

      {!isOpen && selectedLabels.length > 0 && (
        <Text style={styles.selectedSummary}>{selectedLabels.join(', ')}</Text>
      )}

      {isOpen && (
        <>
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
        </>
      )}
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
  mascot: {
    alignItems: 'flex-end',
    marginTop: -8,
    marginBottom: -8,
  },
  joinBanner: {
    gap: 4,
    padding: 14,
    borderRadius: 18,
    backgroundColor: colors.navy,
  },
  joinBannerTitle: {
    color: colors.white,
    fontFamily: fonts.dmBold,
    fontSize: 15,
  },
  joinBannerText: {
    color: '#B8C4D9',
    fontFamily: fonts.dmRegular,
    fontSize: 13.5,
    lineHeight: 19,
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
  optionalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  optionalTitle: {
    flex: 1,
  },
  chevron: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: ui.neutralIcon,
  },
  chevronOpen: {
    transform: [{ rotate: '180deg' }],
  },
  selectedSummary: {
    marginTop: 6,
    color: ui.accentText,
    fontFamily: fonts.dmBold,
    fontSize: 13.5,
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
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  infoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: ui.selectedBackground,
  },
  infoButtonText: {
    color: ui.accentText,
    fontFamily: fonts.dmBold,
    fontSize: 13,
  },
  scaleRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  scaleTile: {
    flex: 1,
    height: 70,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: ui.neutralIcon,
  },
  scaleTileSelected: {
    backgroundColor: colors.white,
    shadowColor: '#0E1A3D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 3,
  },
  scaleText: {
    color: ui.muted,
    fontFamily: fonts.dmBold,
    fontSize: 13,
  },
  scaleChoice: {
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: ui.selectedBackground,
  },
  scaleChoiceLabel: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 15,
  },
  scaleChoiceText: {
    marginTop: 2,
    color: ui.muted,
    fontFamily: fonts.dmMedium,
    fontSize: 14,
    lineHeight: 19,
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

  // Fenêtre qui explique l'échelle de stress
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
    backgroundColor: 'rgba(14, 27, 60, 0.45)',
  },
  modalCard: {
    gap: 10,
    padding: 20,
    borderRadius: 24,
    backgroundColor: ui.background,
  },
  modalTitle: {
    color: colors.navy,
    fontFamily: fonts.balooExtraBold,
    fontSize: 24,
    lineHeight: 30,
  },
  modalList: {
    gap: 10,
    marginTop: 4,
  },
  modalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  modalIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    backgroundColor: ui.neutralIcon,
  },
  modalRowText: {
    flex: 1,
  },
  modalRowLabel: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 15,
  },
  modalRowDescription: {
    color: ui.muted,
    fontFamily: fonts.dmMedium,
    fontSize: 13.5,
    lineHeight: 18,
  },
  modalButton: {
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    borderRadius: 16,
    backgroundColor: colors.orange,
  },
  modalButtonText: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 16,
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
