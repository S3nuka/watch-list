import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusPillBar } from '@/components/StatusPillBar';
import { useLibrary } from '@/context/LibraryContext';
import { useAppTheme } from '@/context/ThemeContext';
import { getBackdropUrl, getPosterUrl } from '@/services/tmdb';
import { FormatFilter, MediaItem } from '@/types/media';
import {
  formatRating,
  getRankedItems,
  getScoreRingColor,
} from '@/utils/rating';

type ViewMode = 'list' | 'grid';

function formatRankNumber(rank: number): string {
  return rank < 10 ? `0${rank}` : String(rank);
}

export default function RankingsScreen() {
  const { theme, isDark } = useAppTheme();
  const { items, openRatingPrompt } = useLibrary();

  const [typeFilter, setTypeFilter] = useState<FormatFilter>('any');
  const [genreFilter, setGenreFilter] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('list');

  const availableGenres = useMemo(() => {
    const freq = new Map<string, number>();
    for (const item of items) {
      if (typeof item.userRating !== 'number') continue;
      if (typeFilter !== 'any' && item.mediaType !== typeFilter) continue;
      for (const g of item.genres) {
        freq.set(g, (freq.get(g) || 0) + 1);
      }
    }
    return Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([g]) => g);
  }, [items, typeFilter]);

  const rankedItems = useMemo(
    () => getRankedItems(items, typeFilter, genreFilter),
    [items, typeFilter, genreFilter]
  );

  const totalRatedAny = useMemo(
    () => items.filter((i) => typeof i.userRating === 'number').length,
    [items]
  );

  const scopeAverage = useMemo(() => {
    if (rankedItems.length === 0) return null;
    const sum = rankedItems.reduce((acc, i) => acc + (i.userRating ?? 0), 0);
    return (sum / rankedItems.length).toFixed(1);
  }, [rankedItems]);

  const unratedFinished = useMemo(
    () =>
      items
        .filter((i) => {
          if (typeof i.userRating === 'number') return false;
          if (i.status !== 'finished') return false;
          if (typeFilter !== 'any' && i.mediaType !== typeFilter) return false;
          return true;
        })
        .sort(
          (a, b) =>
            (b.finishedAt ?? b.updatedAt) - (a.finishedAt ?? a.updatedAt)
        )
        .slice(0, 10),
    [items, typeFilter]
  );

  const gridRows = useMemo(() => {
    const chunks: { item: MediaItem; rank: number }[][] = [];
    for (let i = 0; i < rankedItems.length; i += 3) {
      chunks.push(
        rankedItems.slice(i, i + 3).map((item, offset) => ({
          item,
          rank: i + offset + 1,
        }))
      );
    }
    return chunks;
  }, [rankedItems]);

  const openDetail = (item: MediaItem) => {
    router.push({
      pathname: '/title/[type]/[id]',
      params: { type: item.mediaType, id: String(item.tmdbId) },
    });
  };

  const handleToggleView = (next: ViewMode) => {
    if (next === viewMode) return;
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    setViewMode(next);
  };

  const topItem = rankedItems[0] ?? null;
  const remainingItems = rankedItems.slice(1);

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.colors.canvas }]}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Editorial Header */}
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <Text
              style={[
                styles.pageTitle,
                {
                  color: theme.colors.text,
                  fontFamily: theme.fonts.headingBold,
                },
              ]}
            >
              Rankings
            </Text>
            <Text
              style={[
                styles.pageSubtitle,
                {
                  color: theme.colors.textMuted,
                  fontFamily: theme.fonts.body,
                },
              ]}
            >
              {rankedItems.length > 0 && scopeAverage
                ? `${rankedItems.length} rated · ${scopeAverage} avg`
                : 'Your highest rated movies & TV shows'}
            </Text>
          </View>

          {/* List / Grid View Toggle */}
          <View
            style={[
              styles.viewToggle,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <Pressable
              onPress={() => handleToggleView('list')}
              accessibilityLabel="List view"
              style={[
                styles.viewToggleBtn,
                viewMode === 'list' && {
                  backgroundColor: theme.colors.surfaceElevated,
                },
              ]}
            >
              <Ionicons
                name="list"
                size={17}
                color={
                  viewMode === 'list'
                    ? theme.colors.text
                    : theme.colors.textMuted
                }
              />
            </Pressable>
            <Pressable
              onPress={() => handleToggleView('grid')}
              accessibilityLabel="Grid view"
              style={[
                styles.viewToggleBtn,
                viewMode === 'grid' && {
                  backgroundColor: theme.colors.surfaceElevated,
                },
              ]}
            >
              <Ionicons
                name="grid-outline"
                size={16}
                color={
                  viewMode === 'grid'
                    ? theme.colors.text
                    : theme.colors.textMuted
                }
              />
            </Pressable>
          </View>
        </View>

        {/* Format Segmented Control */}
        <View style={styles.pad}>
          <StatusPillBar
            value={typeFilter}
            onChange={(next) => {
              setTypeFilter(next);
              setGenreFilter(null);
            }}
            options={[
              { key: 'any', label: 'All' },
              { key: 'movie', label: 'Movies' },
              { key: 'tv', label: 'TV Shows' },
            ]}
          />
        </View>

        {/* Minimal Genre Filter Chips */}
        {availableGenres.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsScroll}
          >
            <Pressable
              onPress={() => setGenreFilter(null)}
              style={[
                styles.chip,
                {
                  backgroundColor: !genreFilter
                    ? theme.colors.surfaceElevated
                    : theme.colors.surface,
                  borderColor: !genreFilter
                    ? theme.colors.borderStrong
                    : theme.colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  {
                    color: !genreFilter
                      ? theme.colors.text
                      : theme.colors.textSecondary,
                    fontFamily: !genreFilter
                      ? theme.fonts.headingSemiBold
                      : theme.fonts.headingMedium,
                  },
                ]}
              >
                All Genres
              </Text>
            </Pressable>

            {availableGenres.map((genre) => {
              const active = genreFilter === genre;
              return (
                <Pressable
                  key={genre}
                  onPress={() => setGenreFilter(active ? null : genre)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active
                        ? theme.colors.primarySoft
                        : theme.colors.surface,
                      borderColor: active
                        ? theme.colors.primary
                        : theme.colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      {
                        color: active
                          ? theme.colors.primary
                          : theme.colors.textSecondary,
                        fontFamily: active
                          ? theme.fonts.headingSemiBold
                          : theme.fonts.headingMedium,
                      },
                    ]}
                  >
                    {genre}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : (
          <View style={{ height: 18 }} />
        )}

        {/* Main Content */}
        {rankedItems.length === 0 ? (
          <View style={styles.pad}>
            <View
              style={[
                styles.emptyCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              <View
                style={[
                  styles.emptyIconCircle,
                  { backgroundColor: theme.colors.primarySoft },
                ]}
              >
                <Ionicons
                  name="trophy-outline"
                  size={28}
                  color={theme.colors.primary}
                />
              </View>
              <Text
                style={[
                  styles.emptyTitle,
                  {
                    color: theme.colors.text,
                    fontFamily: theme.fonts.headingBold,
                  },
                ]}
              >
                {genreFilter
                  ? `No Rated ${genreFilter} Titles`
                  : totalRatedAny > 0
                    ? `No Rated ${
                        typeFilter === 'movie' ? 'Movies' : 'TV Shows'
                      } Yet`
                    : 'Your Personal Rankings'}
              </Text>
              <Text
                style={[
                  styles.emptyDesc,
                  {
                    color: theme.colors.textMuted,
                    fontFamily: theme.fonts.body,
                  },
                ]}
              >
                {genreFilter
                  ? 'Clear the genre filter to see your full ranked list.'
                  : 'Finish or rate any movie or TV show out of 10 (like 8.7) to build your all-time leaderboard.'}
              </Text>
              <Pressable
                onPress={() =>
                  genreFilter ? setGenreFilter(null) : router.push('/')
                }
                style={[
                  styles.primaryCta,
                  { backgroundColor: theme.colors.primary },
                ]}
              >
                <Text
                  style={[
                    styles.primaryCtaText,
                    {
                      color: theme.colors.onPrimary,
                      fontFamily: theme.fonts.headingBold,
                    },
                  ]}
                >
                  {genreFilter ? 'Clear Filter' : 'Browse Library'}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : viewMode === 'list' ? (
          <View style={styles.pad}>
            {/* #1 Dramatic Widescreen Editorial Hero Card */}
            {topItem ? (
              <Pressable
                onPress={() => openDetail(topItem)}
                style={({ pressed }) => [
                  styles.heroCard,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.borderStrong,
                    opacity: pressed ? 0.92 : 1,
                  },
                ]}
              >
                {getBackdropUrl(topItem.backdropPath, 'w780') ||
                getPosterUrl(topItem.posterPath, 'w500') ? (
                  <Image
                    source={{
                      uri:
                        getBackdropUrl(topItem.backdropPath, 'w780') ??
                        getPosterUrl(topItem.posterPath, 'w500') ??
                        undefined,
                    }}
                    style={styles.heroImg}
                    contentFit="cover"
                    transition={220}
                  />
                ) : (
                  <View
                    style={[
                      styles.heroPlaceholder,
                      { backgroundColor: theme.colors.surfaceElevated },
                    ]}
                  >
                    <Ionicons
                      name={
                        topItem.mediaType === 'tv'
                          ? 'tv-outline'
                          : 'film-outline'
                      }
                      size={40}
                      color={theme.colors.textMuted}
                    />
                  </View>
                )}

                <LinearGradient
                  colors={[
                    'rgba(14,13,16,0.14)',
                    'rgba(14,13,16,0.34)',
                    'rgba(14,13,16,0.92)',
                  ]}
                  style={styles.heroGradient}
                />

                {/* Top Badges */}
                <View style={styles.heroTopRow}>
                  <View style={styles.heroRankBadge}>
                    <Text
                      style={[
                        styles.heroRankText,
                        { fontFamily: theme.fonts.headingBold },
                      ]}
                    >
                      #1
                    </Text>
                  </View>

                  <Pressable
                    onPress={() => openRatingPrompt(topItem, 'edit')}
                    hitSlop={8}
                    style={[
                      styles.heroScoreCircle,
                      { borderColor: theme.colors.primary },
                    ]}
                  >
                    <Text
                      style={[
                        styles.heroScoreText,
                        { fontFamily: theme.fonts.headingBold },
                      ]}
                    >
                      {formatRating(topItem.userRating)}
                    </Text>
                  </Pressable>
                </View>

                {/* Bottom Editorial Title Block */}
                <View style={styles.heroBottom}>
                  <Text
                    numberOfLines={2}
                    style={[
                      styles.heroTitle,
                      { fontFamily: theme.fonts.headingBold },
                    ]}
                  >
                    {topItem.title}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.heroMeta,
                      { fontFamily: theme.fonts.body },
                    ]}
                  >
                    {topItem.releaseYear ? `${topItem.releaseYear} · ` : ''}
                    {topItem.mediaType === 'tv' ? 'TV' : 'Movie'}
                    {topItem.genres[0] ? ` · ${topItem.genres[0]}` : ''}
                  </Text>
                </View>
              </Pressable>
            ) : null}

            {/* Clean Beli × Letterboxd Ranked List (#02+) */}
            {remainingItems.length > 0 ? (
              <View style={styles.listWrap}>
                {remainingItems.map((item, idx) => {
                  const rank = idx + 2;
                  const ratingVal = item.userRating ?? 0;
                  const posterUri = getPosterUrl(item.posterPath, 'w185');
                  const ringColor = getScoreRingColor(
                    ratingVal,
                    theme.colors.primary,
                    isDark
                  );

                  return (
                    <View key={item.id}>
                      {idx > 0 ? (
                        <View
                          style={[
                            styles.divider,
                            { backgroundColor: theme.colors.border },
                          ]}
                        />
                      ) : null}

                      <Pressable
                        onPress={() => openDetail(item)}
                        style={({ pressed }) => [
                          styles.rankRow,
                          { opacity: pressed ? 0.8 : 1 },
                        ]}
                      >
                        <Text
                          style={[
                            styles.rankNum,
                            {
                              color:
                                rank <= 3
                                  ? theme.colors.textSecondary
                                  : theme.colors.textMuted,
                              fontFamily: theme.fonts.headingSemiBold,
                            },
                          ]}
                        >
                          {formatRankNumber(rank)}
                        </Text>

                        <View
                          style={[
                            styles.rowPosterWrap,
                            {
                              backgroundColor: theme.colors.surfaceElevated,
                              borderColor: theme.colors.border,
                            },
                          ]}
                        >
                          {posterUri ? (
                            <Image
                              source={{ uri: posterUri }}
                              style={styles.posterFill}
                              contentFit="cover"
                              transition={180}
                            />
                          ) : (
                            <Ionicons
                              name={
                                item.mediaType === 'tv'
                                  ? 'tv-outline'
                                  : 'film-outline'
                              }
                              size={18}
                              color={theme.colors.textMuted}
                            />
                          )}
                        </View>

                        <View style={styles.rowTextCol}>
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.rowTitle,
                              {
                                color: theme.colors.text,
                                fontFamily: theme.fonts.headingBold,
                              },
                            ]}
                          >
                            {item.title}
                          </Text>
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.rowMeta,
                              {
                                color: theme.colors.textMuted,
                                fontFamily: theme.fonts.body,
                              },
                            ]}
                          >
                            {item.releaseYear ? `${item.releaseYear} · ` : ''}
                            {item.mediaType === 'tv' ? 'TV' : 'Movie'}
                            {item.genres[0] ? ` · ${item.genres[0]}` : ''}
                          </Text>
                        </View>

                        <Pressable
                          onPress={() => openRatingPrompt(item, 'edit')}
                          hitSlop={8}
                          style={[
                            styles.scoreCircle,
                            {
                              borderColor: ringColor,
                              backgroundColor: theme.colors.surface,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.scoreCircleText,
                              {
                                color: theme.colors.text,
                                fontFamily: theme.fonts.headingBold,
                              },
                            ]}
                          >
                            {formatRating(ratingVal)}
                          </Text>
                        </Pressable>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            ) : null}
          </View>
        ) : (
          /* Letterboxd-style 3-Column Poster Grid */
          <View style={[styles.pad, styles.gridWrap]}>
            {gridRows.map((row, rIdx) => (
              <View key={rIdx} style={styles.gridRow}>
                {row.map(({ item, rank }) => {
                  const posterUri = getPosterUrl(item.posterPath, 'w342');
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => openDetail(item)}
                      style={({ pressed }) => [
                        styles.gridCard,
                        { opacity: pressed ? 0.85 : 1 },
                      ]}
                    >
                      <View
                        style={[
                          styles.gridPosterWrap,
                          {
                            backgroundColor: theme.colors.surface,
                            borderColor:
                              rank === 1
                                ? theme.colors.primary
                                : theme.colors.border,
                          },
                        ]}
                      >
                        {posterUri ? (
                          <Image
                            source={{ uri: posterUri }}
                            style={styles.posterFill}
                            contentFit="cover"
                            transition={180}
                          />
                        ) : (
                          <View style={styles.heroPlaceholder}>
                            <Ionicons
                              name={
                                item.mediaType === 'tv'
                                  ? 'tv-outline'
                                  : 'film-outline'
                              }
                              size={24}
                              color={theme.colors.textMuted}
                            />
                          </View>
                        )}

                        <View style={styles.gridRankTag}>
                          <Text
                            style={[
                              styles.gridRankText,
                              { fontFamily: theme.fonts.headingBold },
                            ]}
                          >
                            #{rank}
                          </Text>
                        </View>

                        <Pressable
                          onPress={() => openRatingPrompt(item, 'edit')}
                          hitSlop={6}
                          style={[
                            styles.gridScoreTag,
                            {
                              borderColor:
                                (item.userRating ?? 0) >= 8.5
                                  ? theme.colors.primary
                                  : 'rgba(255,255,255,0.18)',
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.gridScoreText,
                              { fontFamily: theme.fonts.headingBold },
                            ]}
                          >
                            {formatRating(item.userRating)}
                          </Text>
                        </Pressable>
                      </View>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.gridTitle,
                          {
                            color: theme.colors.textSecondary,
                            fontFamily: theme.fonts.headingMedium,
                          },
                        ]}
                      >
                        {item.title}
                      </Text>
                    </Pressable>
                  );
                })}
                {row.length < 3
                  ? Array.from({ length: 3 - row.length }).map((_, padIdx) => (
                      <View key={`pad_${padIdx}`} style={{ flex: 1 }} />
                    ))
                  : null}
              </View>
            ))}
          </View>
        )}

        {/* Unrated Finished Strip — 1-Tap Quick Rate */}
        {unratedFinished.length > 0 ? (
          <View style={styles.unratedSection}>
            <View style={styles.unratedHeader}>
              <Text
                style={[
                  styles.unratedHeading,
                  {
                    color: theme.colors.text,
                    fontFamily: theme.fonts.headingBold,
                  },
                ]}
              >
                Ready to Rate
              </Text>
              <Text
                style={[
                  styles.unratedSub,
                  {
                    color: theme.colors.textMuted,
                    fontFamily: theme.fonts.body,
                  },
                ]}
              >
                Finished titles not ranked yet
              </Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.unratedScroll}
            >
              {unratedFinished.map((item) => {
                const posterUri = getPosterUrl(item.posterPath, 'w185');
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => openRatingPrompt(item, 'finished')}
                    style={({ pressed }) => [
                      styles.unratedCard,
                      { opacity: pressed ? 0.82 : 1 },
                    ]}
                  >
                    <View
                      style={[
                        styles.unratedPosterWrap,
                        {
                          backgroundColor: theme.colors.surface,
                          borderColor: theme.colors.border,
                        },
                      ]}
                    >
                      {posterUri ? (
                        <Image
                          source={{ uri: posterUri }}
                          style={styles.posterFill}
                          contentFit="cover"
                        />
                      ) : (
                        <Ionicons
                          name={
                            item.mediaType === 'tv'
                              ? 'tv-outline'
                              : 'film-outline'
                          }
                          size={22}
                          color={theme.colors.textMuted}
                        />
                      )}
                      <View
                        style={[
                          styles.quickRateOverlay,
                          { backgroundColor: theme.colors.primary },
                        ]}
                      >
                        <Ionicons
                          name="star"
                          size={10}
                          color={theme.colors.onPrimary}
                        />
                        <Text
                          style={[
                            styles.quickRateText,
                            {
                              color: theme.colors.onPrimary,
                              fontFamily: theme.fonts.headingBold,
                            },
                          ]}
                        >
                          Rate
                        </Text>
                      </View>
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.unratedTitle,
                        {
                          color: theme.colors.textSecondary,
                          fontFamily: theme.fonts.headingMedium,
                        },
                      ]}
                    >
                      {item.title}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: Platform.OS === 'android' ? 40 : 12,
    paddingBottom: 120,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 16,
    gap: 12,
  },
  headerLeft: {
    flex: 1,
  },
  pageTitle: {
    fontSize: 28,
    letterSpacing: -0.5,
  },
  pageSubtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  viewToggle: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 99,
    borderWidth: 1,
    gap: 2,
  },
  viewToggleBtn: {
    width: 34,
    height: 30,
    borderRadius: 99,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pad: {
    paddingHorizontal: 16,
  },
  chipsScroll: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 18,
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 99,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
  },
  heroCard: {
    height: 214,
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'space-between',
    padding: 16,
    marginBottom: 10,
  },
  heroImg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  heroPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroRankBadge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 99,
    backgroundColor: 'rgba(14, 13, 16, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  heroRankText: {
    color: '#FAF8F9',
    fontSize: 12,
    letterSpacing: 0.3,
  },
  heroScoreCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.6,
    backgroundColor: 'rgba(14, 13, 16, 0.76)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroScoreText: {
    color: '#FAF8F9',
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  heroBottom: {
    gap: 3,
  },
  heroTitle: {
    color: '#FAF8F9',
    fontSize: 22,
    letterSpacing: -0.3,
  },
  heroMeta: {
    color: 'rgba(250, 248, 249, 0.76)',
    fontSize: 13,
  },
  listWrap: {
    marginTop: 4,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 38,
  },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    gap: 13,
  },
  rankNum: {
    width: 26,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
    textAlign: 'left',
  },
  rowPosterWrap: {
    width: 50,
    height: 74,
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  posterFill: {
    width: '100%',
    height: '100%',
  },
  rowTextCol: {
    flex: 1,
    gap: 4,
  },
  rowTitle: {
    fontSize: 16,
    letterSpacing: -0.1,
  },
  rowMeta: {
    fontSize: 13,
  },
  scoreCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreCircleText: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  gridWrap: {
    gap: 14,
  },
  gridRow: {
    flexDirection: 'row',
    gap: 10,
  },
  gridCard: {
    flex: 1,
    gap: 6,
  },
  gridPosterWrap: {
    aspectRatio: 2 / 3,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  gridRankTag: {
    position: 'absolute',
    top: 6,
    left: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(14, 13, 16, 0.78)',
  },
  gridRankText: {
    color: '#FAF8F9',
    fontSize: 10,
  },
  gridScoreTag: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 99,
    borderWidth: 1,
    backgroundColor: 'rgba(14, 13, 16, 0.84)',
  },
  gridScoreText: {
    color: '#FAF8F9',
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  gridTitle: {
    fontSize: 12,
  },
  emptyCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 28,
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  emptyIconCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 18,
    textAlign: 'center',
  },
  emptyDesc: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 6,
  },
  primaryCta: {
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 99,
  },
  primaryCtaText: {
    fontSize: 14,
  },
  unratedSection: {
    marginTop: 26,
  },
  unratedHeader: {
    paddingHorizontal: 16,
    marginBottom: 12,
    gap: 2,
  },
  unratedHeading: {
    fontSize: 16,
  },
  unratedSub: {
    fontSize: 12,
  },
  unratedScroll: {
    paddingHorizontal: 16,
    gap: 12,
  },
  unratedCard: {
    width: 100,
    gap: 6,
  },
  unratedPosterWrap: {
    width: 100,
    aspectRatio: 2 / 3,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  quickRateOverlay: {
    position: 'absolute',
    bottom: 6,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  quickRateText: {
    fontSize: 10,
  },
  unratedTitle: {
    fontSize: 12,
  },
});
