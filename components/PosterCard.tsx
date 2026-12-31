import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/context/ThemeContext';
import { getPosterUrl } from '@/services/tmdb';
import { MediaItem } from '@/types/media';
import { formatRating } from '@/utils/rating';

interface PosterCardProps {
  item: MediaItem;
  watchedCount?: number;
  width?: number;
  onPress: () => void;
}

export function PosterCard({
  item,
  watchedCount = 0,
  width,
  onPress,
}: PosterCardProps) {
  const { theme } = useAppTheme();
  const posterUri = getPosterUrl(item.posterPath, 'w342');
  const primaryGenre = item.genres[0] || (item.mediaType === 'tv' ? 'Series' : 'Film');
  const isTv = item.mediaType === 'tv';

  const progressRatio =
    isTv && item.totalEpisodes && item.totalEpisodes > 0
      ? Math.min(1, watchedCount / item.totalEpisodes)
      : 0;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        width ? { width } : { flex: 1 },
        { opacity: pressed ? 0.88 : 1 },
      ]}
    >
      <View
        style={[
          styles.posterWrap,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
          },
        ]}
      >
        {posterUri ? (
          <Image
            source={{ uri: posterUri }}
            style={styles.poster}
            contentFit="cover"
            transition={200}
          />
        ) : (
          <View style={styles.placeholder}>
            <Ionicons
              name={isTv ? 'tv-outline' : 'film-outline'}
              size={32}
              color={theme.colors.textMuted}
            />
          </View>
        )}

        <View
          style={[
            styles.typeBadge,
            {
              backgroundColor: isTv
                ? theme.colors.badgeTvBg
                : theme.colors.badgeMovieBg,
            },
          ]}
        >
          <Text
            style={[
              styles.typeBadgeText,
              {
                color: isTv
                  ? theme.colors.badgeTvText
                  : theme.colors.badgeMovieText,
                fontFamily: theme.fonts.headingBold,
              },
            ]}
          >
            {isTv ? 'TV' : 'MOVIE'}
          </Text>
        </View>

        {typeof item.userRating === 'number' ? (
          <View
            style={[
              styles.ratingBadge,
              { backgroundColor: 'rgba(14, 13, 16, 0.84)' },
            ]}
          >
            <Ionicons name="star" size={11} color={theme.colors.primary} />
            <Text
              style={[
                styles.ratingBadgeText,
                { fontFamily: theme.fonts.headingSemiBold },
              ]}
            >
              {formatRating(item.userRating)}
            </Text>
          </View>
        ) : null}

        {isTv && watchedCount > 0 && item.totalEpisodes ? (
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${Math.round(progressRatio * 100)}%`,
                  backgroundColor: theme.colors.primary,
                },
              ]}
            />
          </View>
        ) : null}
      </View>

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
      <Text
        numberOfLines={1}
        style={[
          styles.subtitle,
          {
            color: theme.colors.textMuted,
            fontFamily: theme.fonts.body,
          },
        ]}
      >
        {item.releaseYear ? `${item.releaseYear} · ` : ''}
        {primaryGenre}
        {isTv && item.totalEpisodes && watchedCount > 0
          ? ` · ${watchedCount}/${item.totalEpisodes}`
          : ''}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 4,
  },
  posterWrap: {
    aspectRatio: 2 / 3,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    position: 'relative',
  },
  poster: {
    width: '100%',
    height: '100%',
  },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  typeBadgeText: {
    fontSize: 10,
    letterSpacing: 0.5,
  },
  ratingBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
  },
  ratingBadgeText: {
    color: '#F8FAFC',
    fontSize: 11,
  },
  progressTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 4,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  progressFill: {
    height: '100%',
  },
  title: {
    fontSize: 14,
    marginTop: 8,
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
  },
});
