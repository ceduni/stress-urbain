import { router } from 'expo-router'
import { Camera, ChevronRight } from 'lucide-react-native'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import {
  formatRelativeDate,
  statusColors,
  statusLabels,
  type ReportSummary,
} from '@/services/reportApi'
import { colors, fonts } from '@/theme'

import { getCategoryIcon } from './categoryIcons'

// Carte d'un signalement dans la liste.
// Icône de la catégorie à gauche, texte au centre, statut à droite.
export function ReportCard({ report }: { report: ReportSummary }) {
  const status = statusColors[report.status]
  const place = report.featureName ?? report.addressLabel
  const CategoryIcon = getCategoryIcon(report.categoryCode)

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${report.categoryName}, ${statusLabels[report.status]}`}
      onPress={() => router.push(`/mes-signalements/${report.id}`)}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      <View style={styles.icon}>
        <CategoryIcon size={24} color="#E08A00" />
      </View>

      <View style={styles.information}>
        <Text style={styles.title} numberOfLines={1}>
          {report.categoryName}
        </Text>

        <Text style={styles.details} numberOfLines={1}>
          {place ? `${place} · ` : ''}
          {formatRelativeDate(report.createdAt)}
        </Text>

        {(report.zoneName || report.photoCount > 0 || report.isJoined) && (
          <View style={styles.metaRow}>
            {/* "Moi aussi" : j'ai rejoint le signalement de quelqu'un d'autre */}
            {report.isJoined && <Text style={styles.joinedBadge}>Rejoint</Text>}

            {report.zoneName && (
              <Text style={styles.zoneBadge} numberOfLines={1}>
                {report.zoneName}
              </Text>
            )}

            {report.photoCount > 0 && <Camera size={14} color="#8A8FA3" />}
          </View>
        )}
      </View>

      <View style={styles.side}>
        <Text style={[styles.status, { backgroundColor: status.background, color: status.text }]}>
          {statusLabels[report.status]}
        </Text>
        <ChevronRight size={18} color="#B5B0A4" />
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 20,
    backgroundColor: colors.white,
  },
  cardPressed: {
    backgroundColor: '#FFF7E6',
  },
  icon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    backgroundColor: '#FFF1D2',
  },
  information: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 16,
  },
  details: {
    color: '#6B7186',
    fontFamily: fonts.dmRegular,
    fontSize: 14,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  joinedBadge: {
    overflow: 'hidden',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: '#FFF3DC',
    color: '#8A5200',
    fontFamily: fonts.dmBold,
    fontSize: 11,
  },
  zoneBadge: {
    flexShrink: 1,
    overflow: 'hidden',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: '#F2EEE5',
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 11,
  },
  side: {
    alignItems: 'flex-end',
    gap: 8,
  },
  status: {
    overflow: 'hidden',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 99,
    fontFamily: fonts.dmBold,
    fontSize: 12,
  },
})
