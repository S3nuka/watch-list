import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/context/ThemeContext';
import {
  formatRating,
  getRatingTierLabel,
  getScoreRingColor,
  normalizeRating,
} from '@/utils/rating';

interface RatingControlProps {
  rating: number | null;
  mediaType: 'movie' | 'tv';
  rankLabel?: string | null;
  onPressRate: () => void;
  onPressRank?: () => void;
}

/**
 * Clean, minimal detail-screen rating trigger row.
 * Tapping opens the Stitch precision decimal RatingSheetModal.
 */
export function RatingControl({
  rating,
  mediaType,
  rankLabel,
  onPressRate,
  onPressRank,
}: RatingControlProps) {
  const { theme, isDark } = useAppTheme();
  const normalized = normalizeRating(rating);

  const handlePress = () => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    onPressRate();
  };

  if (normalized === null) {
    return (
      <Pressable
        onPress={handlePress}
        style={({ pressed }) => [
          styles.card,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
            opacity: pressed ? 0.86 : 1,
          },
        ]}
      >
        <View
          style={[
            styles.emptyCircle,
            {
              backgroundColor: theme.colors.primarySoft,
              borderColor: isDark
                ? 'rgba(242, 84, 91, 0.28)'
                : 'rgba(223, 59, 68, 0.24)',
            },
          ]}
        >
          <Ionicons name="star-outline" size={19} color={theme.colors.primary} />
        </View>

        <View style={styles.textCol}>
          <Text
            style={[
              styles.title,
              {
                color: theme.colors.text,
                fontFamily: theme.fonts.headingSemiBold,
              },
            ]}
          >
            Rate this {mediaType === 'tv' ? 'series' : 'movie'}
          </Text>
          <Text
            style={[
              styles.subtitle,
              {
                color: theme.colors.textMuted,
                fontFamily: theme.fonts.body,
              },
            ]}
          >
            Score out of 10 with decimals
          </Text>
        </View>

        <View
          style={[
            styles.ctaPill,
            { backgroundColor: theme.colors.primary },
          ]}
        >
          <Text
            style={[
              styles.ctaText,
              {
                color: theme.colors.onPrimary,
                fontFamily: theme.fonts.headingBold,
              },
            ]}
          >
            Rate
          </Text>
        </View>
      </Pressable>
    );
  }

  const ringColor = getScoreRingColor(normalized, theme.colors.primary, isDark);

  return (
    <Pressable
      onPress={handlePress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          opacity: pressed ? 0.86 : 1,
        },
      ]}
    >
      <View
        style={[
          styles.scoreRing,
          {
            borderColor: ringColor,
            backgroundColor: theme.colors.surfaceElevated,
          },
        ]}
      >
        <Text
          style={[
            styles.scoreRingNum,
            {
              color: theme.colors.text,
              fontFamily: theme.fonts.headingBold,
            },
          ]}
        >
          {formatRating(normalized)}
        </Text>
      </View>

      <View style={styles.textCol}>
        <View style={styles.titleRow}>
          <Text
            style={[
              styles.title,
              {
                color: theme.colors.text,
                fontFamily: theme.fonts.headingSemiBold,
              },
            ]}
          >
            Your Rating
          </Text>
          {rankLabel && onPressRank ? (
            <Pressable
              onPress={onPressRank}
              hitSlop={6}
              style={[
                styles.rankChip,
                {
                  backgroundColor: theme.colors.primarySoft,
                  borderColor: theme.colors.borderStrong,
                },
              ]}
            >
              <Text
                style={[
                  styles.rankChipText,
                  {
                    color: theme.colors.primary,
                    fontFamily: theme.fonts.headingBold,
                  },
                ]}
              >
                {rankLabel}
              </Text>
            </Pressable>
          ) : null}
        </View>

        <Text
          style={[
            styles.subtitle,
            {
              color: theme.colors.textMuted,
              fontFamily: theme.fonts.body,
            },
          ]}
        >
          {getRatingTierLabel(normalized)} · {formatRating(normalized)} / 10
        </Text>
      </View>

      <View
        style={[
          styles.editPill,
          {
            backgroundColor: theme.colors.surfaceElevated,
            borderColor: theme.colors.border,
          },
        ]}
      >
        <Ionicons
          name="pencil-outline"
          size={13}
          color={theme.colors.textSecondary}
        />
        <Text
          style={[
            styles.editText,
            {
              color: theme.colors.textSecondary,
              fontFamily: theme.fonts.headingSemiBold,
            },
          ]}
        >
          Edit
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 16,
    borderWidth: 1,
    gap: 13,
  },
  emptyCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreRing: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1.8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreRingNum: {
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  textCol: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  title: {
    fontSize: 15,
  },
  subtitle: {
    fontSize: 12,
  },
  rankChip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 99,
    borderWidth: 1,
  },
  rankChipText: {
    fontSize: 11,
  },
  ctaPill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 99,
  },
  ctaText: {
    fontSize: 13,
  },
  editPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
    borderWidth: 1,
  },
  editText: {
    fontSize: 12,
  },
});
