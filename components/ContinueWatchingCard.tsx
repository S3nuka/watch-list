import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useAppTheme } from '@/context/ThemeContext';
import { getPosterUrl } from '@/services/tmdb';
import { MediaItem } from '@/types/media';

interface ContinueWatchingCardProps {
  item: MediaItem;
  watchedCount: number;
  nextLabel: string;
  onPress: () => void;
  onQuickAdvance: () => Promise<void>;
}

export function ContinueWatchingCard({
  item,
  watchedCount,
  nextLabel,
  onPress,
  onQuickAdvance,
}: ContinueWatchingCardProps) {
  const { theme } = useAppTheme();
  const [advancing, setAdvancing] = useState(false);
  const posterUri = getPosterUrl(item.posterPath, 'w185');
  const total = item.totalEpisodes || 0;
  const pct = total > 0 ? Math.min(100, Math.round((watchedCount / total) * 100)) : 0;

  const handleQuickPlus = async () => {
    if (advancing) return;
    setAdvancing(true);
    try {
      if (Platform.OS !== 'web') {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
      await onQuickAdvance();
    } finally {
      setAdvancing(false);
    }
  };

  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.card,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
        },
      ]}
    >
      <View
        style={[
          styles.posterWrap,
          { backgroundColor: theme.colors.surfaceElevated },
        ]}
      >
        {posterUri ? (
          <Image
            source={{ uri: posterUri }}
            style={styles.poster}
            contentFit="cover"
          />
        ) : (
          <Ionicons name="tv-outline" size={24} color={theme.colors.textMuted} />
        )}
      </View>

      <View style={styles.content}>
        <Text
          numberOfLines={1}
          style={[
            styles.title,
            {
              color: theme.colors.text,
              fontFamily: theme.fonts.headingSemiBold,
            },
          ]}
        >
          {item.title}
        </Text>

        <View style={styles.metaRow}>
          <View
            style={[
              styles.epPill,
              { backgroundColor: theme.colors.primarySoft },
            ]}
          >
            <Text
              style={[
                styles.epPillText,
                {
                  color: theme.colors.primary,
                  fontFamily: theme.fonts.headingSemiBold,
                },
              ]}
            >
              {nextLabel}
            </Text>
          </View>
          {total > 0 ? (
            <Text
              style={[
                styles.countText,
                {
                  color: theme.colors.textMuted,
                  fontFamily: theme.fonts.body,
                },
              ]}
            >
              {watchedCount}/{total} eps
            </Text>
          ) : null}
        </View>

        <View
          style={[
            styles.barTrack,
            { backgroundColor: theme.colors.surfaceElevated },
          ]}
        >
          <View
            style={[
              styles.barFill,
              {
                width: `${pct}%`,
                backgroundColor: theme.colors.primary,
              },
            ]}
          />
        </View>

        <View style={styles.bottomRow}>
          <Pressable
            onPress={handleQuickPlus}
            disabled={advancing}
            style={({ pressed }) => [
              styles.quickBtn,
              {
                backgroundColor: theme.colors.surfaceElevated,
                borderColor: theme.colors.borderStrong,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            {advancing ? (
              <ActivityIndicator size="small" color={theme.colors.primary} />
            ) : (
              <>
                <Ionicons
                  name="checkmark"
                  size={14}
                  color={theme.colors.primary}
                />
                <Text
                  style={[
                    styles.quickBtnText,
                    {
                      color: theme.colors.text,
                      fontFamily: theme.fonts.headingSemiBold,
                    },
                  ]}
                >
                  {nextLabel.includes('All Watched') ? 'Finish' : '+1 Ep'}
                </Text>
              </>
            )}
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 276,
    flexDirection: 'row',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
    marginRight: 12,
  },
  posterWrap: {
    width: 68,
    height: 100,
    borderRadius: 10,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  poster: {
    width: '100%',
    height: '100%',
  },
  content: {
    flex: 1,
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 15,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  epPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  epPillText: {
    fontSize: 11,
  },
  countText: {
    fontSize: 11,
  },
  barTrack: {
    height: 5,
    borderRadius: 99,
    overflow: 'hidden',
    marginTop: 8,
  },
  barFill: {
    height: '100%',
    borderRadius: 99,
  },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 8,
  },
  quickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
  },
  quickBtnText: {
    fontSize: 12,
  },
});
