import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLibrary } from '@/context/LibraryContext';
import { useAppTheme } from '@/context/ThemeContext';
import { generateLatestWatchRecommendations } from '@/services/gemini';
import { getPosterUrl } from '@/services/tmdb';
import { RecommendationItem } from '@/types/media';
import { formatRating, getRankedItems } from '@/utils/rating';

export default function StatsScreen() {
  const { theme } = useAppTheme();
  const {
    items,
    watchedEpisodes,
    tmdbApiKey,
    geminiApiKey,
    getItemByKey,
    addFromSearch,
  } = useLibrary();

  const [recs, setRecs] = useState<RecommendationItem[]>([]);
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [addingKey, setAddingKey] = useState<string | null>(null);
  const [shownTitles, setShownTitles] = useState<string[]>([]);
  const lastSignatureRef = useRef<string>('');

  const stats = useMemo(() => {
    const watchlistMovies = items.filter(
      (i) => i.mediaType === 'movie' && i.status !== 'finished'
    ).length;
    const watchlistShows = items.filter(
      (i) => i.mediaType === 'tv' && i.status === 'watchlist'
    ).length;
    const watchingShows = items.filter(
      (i) => i.mediaType === 'tv' && i.status === 'watching'
    ).length;
    const finishedMovies = items.filter(
      (i) => i.mediaType === 'movie' && i.status === 'finished'
    ).length;
    const finishedShows = items.filter(
      (i) => i.mediaType === 'tv' && i.status === 'finished'
    ).length;

    const showsWithEpisodes = new Set(watchedEpisodes.map((e) => e.mediaId))
      .size;

    const rated = items.filter((i) => typeof i.userRating === 'number');
    const avgRating =
      rated.length > 0
        ? (
            rated.reduce((sum, i) => sum + (i.userRating ?? 0), 0) /
            rated.length
          ).toFixed(1)
        : null;

    const genreFreq = new Map<string, number>();
    for (const item of items) {
      for (const g of item.genres) {
        genreFreq.set(g, (genreFreq.get(g) || 0) + 1);
      }
    }
    const topGenres = Array.from(genreFreq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([name, count]) => ({ name, count }));

    const rankedMovies = getRankedItems(items, 'movie');
    const rankedShows = getRankedItems(items, 'tv');

    return {
      watchlistTotal: watchlistMovies + watchlistShows,
      watchlistMovies,
      watchlistShows,
      watchingShows,
      finishedTotal: finishedMovies + finishedShows,
      finishedMovies,
      finishedShows,
      episodes: watchedEpisodes.length,
      showsWithEpisodes,
      ratedCount: rated.length,
      topMovie: rankedMovies[0] ?? null,
      topShow: rankedShows[0] ?? null,
      avgRating,
      topGenres,
      topGenre: topGenres[0]?.name ?? null,
    };
  }, [items, watchedEpisodes]);

  // Most recent watched or currently watching titles (fallback to recent watchlist if brand new)
  const latestWatches = useMemo(() => {
    const active = items
      .filter((i) => i.status === 'finished' || i.status === 'watching')
      .sort(
        (a, b) =>
          (b.finishedAt ?? b.updatedAt) - (a.finishedAt ?? a.updatedAt)
      );
    if (active.length > 0) return active.slice(0, 5);
    return [...items].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 5);
  }, [items]);

  const latestSignature = useMemo(
    () => latestWatches.map((i) => i.id).join(','),
    [latestWatches]
  );

  const basedOnLabel = useMemo(() => {
    if (latestWatches.length === 0) return 'Add or finish titles to personalize';
    const names = latestWatches.slice(0, 3).map((i) => i.title);
    if (names.length === 1) return `Based on ${names[0]}`;
    if (names.length === 2) return `Based on ${names[0]} & ${names[1]}`;
    return `Based on ${names[0]}, ${names[1]} & ${names[2]}`;
  }, [latestWatches]);

  const fetchPicks = useCallback(
    async (isManualRefresh = false) => {
      if (!tmdbApiKey || latestWatches.length === 0) {
        setRecs([]);
        return;
      }
      setLoadingRecs(true);
      try {
        const res = await generateLatestWatchRecommendations({
          latestWatches,
          library: items,
          previousTitles: isManualRefresh ? shownTitles : [],
          tmdbApiKey,
          geminiApiKey,
        });
        setRecs(res.items);
        setShownTitles((prev) => [
          ...(isManualRefresh ? prev : []),
          ...res.items.map((r) => r.title),
        ]);
      } catch {
        // Silent fail; user can retry with refresh
      } finally {
        setLoadingRecs(false);
      }
    },
    [tmdbApiKey, geminiApiKey, latestWatches, items, shownTitles]
  );

  // Auto-load picks whenever the user's latest watched set changes
  useEffect(() => {
    if (!latestSignature || latestSignature === lastSignatureRef.current) return;
    lastSignatureRef.current = latestSignature;
    fetchPicks(false);
  }, [latestSignature, fetchPicks]);

  const handleRefresh = () => {
    if (loadingRecs) return;
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    fetchPicks(true);
  };

  const handleAddRec = async (rec: RecommendationItem) => {
    const key = `${rec.mediaType}_${rec.tmdbId}`;
    setAddingKey(key);
    try {
      if (Platform.OS !== 'web') {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
      await addFromSearch(rec, 'watchlist');
    } finally {
      setAddingKey(null);
    }
  };

  const maxGenreCount = stats.topGenres[0]?.count || 1;

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.colors.canvas }]}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <View style={styles.titleCluster}>
              <Ionicons
                name="stats-chart"
                size={23}
                color={theme.colors.primary}
              />
              <Text
                style={[
                  styles.pageTitle,
                  {
                    color: theme.colors.text,
                    fontFamily: theme.fonts.headingBold,
                  },
                ]}
              >
                Stats
              </Text>
            </View>
            <Text
              style={[
                styles.pageSubtitle,
                {
                  color: theme.colors.textMuted,
                  fontFamily: theme.fonts.body,
                },
              ]}
            >
              Your watch overview & picks from recent watches
            </Text>
          </View>

          <Pressable
            onPress={handleRefresh}
            disabled={loadingRecs || latestWatches.length === 0}
            style={[
              styles.refreshCircle,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            {loadingRecs ? (
              <ActivityIndicator size="small" color={theme.colors.primary} />
            ) : (
              <Ionicons name="refresh" size={19} color={theme.colors.text} />
            )}
          </Pressable>
        </View>

        {/* 2x2 Bento Stats Grid */}
        <View style={styles.pad}>
          <View style={styles.bentoGrid}>
            <View style={styles.bentoRow}>
              <View
                style={[
                  styles.bentoCard,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.bentoLabel,
                    {
                      color: theme.colors.textSecondary,
                      fontFamily: theme.fonts.headingMedium,
                    },
                  ]}
                >
                  Still on Watchlist
                </Text>
                <Text
                  style={[
                    styles.bentoNum,
                    {
                      color: theme.colors.text,
                      fontFamily: theme.fonts.headingBold,
                    },
                  ]}
                >
                  {stats.watchlistTotal}
                </Text>
                <Text
                  style={[
                    styles.bentoSub,
                    {
                      color: theme.colors.textMuted,
                      fontFamily: theme.fonts.body,
                    },
                  ]}
                >
                  {stats.watchlistMovies}{' '}
                  {stats.watchlistMovies === 1 ? 'Movie' : 'Movies'} ·{' '}
                  {stats.watchlistShows} TV
                </Text>
              </View>

              <View
                style={[
                  styles.bentoCard,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.bentoLabel,
                    {
                      color: theme.colors.textSecondary,
                      fontFamily: theme.fonts.headingMedium,
                    },
                  ]}
                >
                  Finished
                </Text>
                <Text
                  style={[
                    styles.bentoNum,
                    {
                      color: theme.colors.primary,
                      fontFamily: theme.fonts.headingBold,
                    },
                  ]}
                >
                  {stats.finishedTotal}
                </Text>
                <Text
                  style={[
                    styles.bentoSub,
                    {
                      color: theme.colors.textMuted,
                      fontFamily: theme.fonts.body,
                    },
                  ]}
                >
                  {stats.finishedMovies}{' '}
                  {stats.finishedMovies === 1 ? 'Movie' : 'Movies'} ·{' '}
                  {stats.finishedShows} TV
                </Text>
              </View>
            </View>

            <View style={styles.bentoRow}>
              <View
                style={[
                  styles.bentoCard,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.bentoLabel,
                    {
                      color: theme.colors.textSecondary,
                      fontFamily: theme.fonts.headingMedium,
                    },
                  ]}
                >
                  Watching Now
                </Text>
                <Text
                  style={[
                    styles.bentoNum,
                    {
                      color: theme.colors.text,
                      fontFamily: theme.fonts.headingBold,
                    },
                  ]}
                >
                  {stats.watchingShows}
                </Text>
                <Text
                  style={[
                    styles.bentoSub,
                    {
                      color: theme.colors.textMuted,
                      fontFamily: theme.fonts.body,
                    },
                  ]}
                >
                  Active TV {stats.watchingShows === 1 ? 'Show' : 'Shows'}
                </Text>
              </View>

              <View
                style={[
                  styles.bentoCard,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.bentoLabel,
                    {
                      color: theme.colors.textSecondary,
                      fontFamily: theme.fonts.headingMedium,
                    },
                  ]}
                >
                  Episodes Ticked
                </Text>
                <Text
                  style={[
                    styles.bentoNum,
                    {
                      color: theme.colors.text,
                      fontFamily: theme.fonts.headingBold,
                    },
                  ]}
                >
                  {stats.episodes}
                </Text>
                <Text
                  style={[
                    styles.bentoSub,
                    {
                      color: theme.colors.textMuted,
                      fontFamily: theme.fonts.body,
                    },
                  ]}
                >
                  Across {stats.showsWithEpisodes}{' '}
                  {stats.showsWithEpisodes === 1 ? 'Series' : 'Series'}
                </Text>
              </View>
            </View>
          </View>

          {/* Taste Snapshot Pills */}
          {stats.topGenre || stats.avgRating ? (
            <View style={styles.snapshotRow}>
              {stats.topGenre ? (
                <View
                  style={[
                    styles.snapshotPill,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <Ionicons
                    name="sparkles"
                    size={14}
                    color={theme.colors.primary}
                  />
                  <Text
                    style={[
                      styles.snapshotText,
                      {
                        color: theme.colors.text,
                        fontFamily: theme.fonts.headingSemiBold,
                      },
                    ]}
                  >
                    Top Genre: {stats.topGenre}
                  </Text>
                </View>
              ) : null}

              {stats.avgRating ? (
                <View
                  style={[
                    styles.snapshotPill,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.snapshotText,
                      {
                        color: theme.colors.text,
                        fontFamily: theme.fonts.headingSemiBold,
                      },
                    ]}
                  >
                    Avg Rating:{' '}
                  </Text>
                  <Ionicons
                    name="star"
                    size={13}
                    color={theme.colors.primary}
                  />
                  <Text
                    style={[
                      styles.snapshotText,
                      {
                        color: theme.colors.text,
                        fontFamily: theme.fonts.headingBold,
                      },
                    ]}
                  >
                    {stats.avgRating} / 10
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Highest Rated Spotlight Card */}
          {stats.ratedCount > 0 ? (
            <View
              style={[
                styles.genresCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              <View style={styles.genresHeader}>
                <View style={styles.rankCardTitleRow}>
                  <Ionicons
                    name="trophy"
                    size={17}
                    color={theme.colors.primary}
                  />
                  <Text
                    style={[
                      styles.cardHeading,
                      {
                        color: theme.colors.text,
                        fontFamily: theme.fonts.headingBold,
                      },
                    ]}
                  >
                    Your Top Rated
                  </Text>
                </View>

                <Pressable
                  onPress={() => router.push('/rankings')}
                  style={styles.seeAllBtn}
                  hitSlop={8}
                >
                  <Text
                    style={[
                      styles.seeAllText,
                      {
                        color: theme.colors.primary,
                        fontFamily: theme.fonts.headingSemiBold,
                      },
                    ]}
                  >
                    Full Rankings
                  </Text>
                  <Ionicons
                    name="chevron-forward"
                    size={14}
                    color={theme.colors.primary}
                  />
                </Pressable>
              </View>

              <View style={styles.topLeadersRow}>
                {[
                  { label: '#1 Movie', item: stats.topMovie },
                  { label: '#1 TV Show', item: stats.topShow },
                ]
                  .filter((entry) => entry.item !== null)
                  .map(({ label, item }) => {
                    if (!item) return null;
                    const posterUri = getPosterUrl(item.posterPath, 'w185');
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() =>
                          router.push({
                            pathname: '/title/[type]/[id]',
                            params: {
                              type: item.mediaType,
                              id: String(item.tmdbId),
                            },
                          })
                        }
                        style={[
                          styles.leaderChip,
                          {
                            backgroundColor: theme.colors.surfaceElevated,
                            borderColor: theme.colors.border,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.leaderThumb,
                            { backgroundColor: theme.colors.surface },
                          ]}
                        >
                          {posterUri ? (
                            <Image
                              source={{ uri: posterUri }}
                              style={styles.recPoster}
                              contentFit="cover"
                            />
                          ) : (
                            <Ionicons
                              name={
                                item.mediaType === 'tv'
                                  ? 'tv-outline'
                                  : 'film-outline'
                              }
                              size={16}
                              color={theme.colors.textMuted}
                            />
                          )}
                        </View>
                        <View style={styles.leaderMeta}>
                          <Text
                            style={[
                              styles.leaderTag,
                              {
                                color: theme.colors.primary,
                                fontFamily: theme.fonts.headingBold,
                              },
                            ]}
                          >
                            {label}
                          </Text>
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.leaderTitle,
                              {
                                color: theme.colors.text,
                                fontFamily: theme.fonts.headingSemiBold,
                              },
                            ]}
                          >
                            {item.title}
                          </Text>
                          <View style={styles.leaderScoreRow}>
                            <Ionicons
                              name="star"
                              size={11}
                              color={theme.colors.primary}
                            />
                            <Text
                              style={[
                                styles.leaderScoreText,
                                {
                                  color: theme.colors.textSecondary,
                                  fontFamily: theme.fonts.headingBold,
                                },
                              ]}
                            >
                              {formatRating(item.userRating)}/10
                            </Text>
                          </View>
                        </View>
                      </Pressable>
                    );
                  })}
              </View>
            </View>
          ) : null}

          {/* Top Genres Progress Card */}
          {stats.topGenres.length > 0 ? (
            <View
              style={[
                styles.genresCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              <View style={styles.genresHeader}>
                <Text
                  style={[
                    styles.cardHeading,
                    {
                      color: theme.colors.text,
                      fontFamily: theme.fonts.headingBold,
                    },
                  ]}
                >
                  Top Genres
                </Text>
                <Text
                  style={[
                    styles.allTimeText,
                    {
                      color: theme.colors.textMuted,
                      fontFamily: theme.fonts.body,
                    },
                  ]}
                >
                  All time
                </Text>
              </View>

              <View style={styles.barsList}>
                {stats.topGenres.map((g) => {
                  const pct = Math.max(
                    12,
                    Math.round((g.count / maxGenreCount) * 100)
                  );
                  return (
                    <View key={g.name} style={styles.barItem}>
                      <Text
                        style={[
                          styles.barLabel,
                          {
                            color: theme.colors.textSecondary,
                            fontFamily: theme.fonts.headingMedium,
                          },
                        ]}
                      >
                        {g.name} · {g.count}
                      </Text>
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
                    </View>
                  );
                })}
              </View>
            </View>
          ) : null}
        </View>

        {/* Because You Recently Watched Carousel */}
        <View style={styles.recsSection}>
          <View style={styles.recsHeader}>
            <Text
              style={[
                styles.recsTitle,
                {
                  color: theme.colors.text,
                  fontFamily: theme.fonts.headingBold,
                },
              ]}
            >
              Because You Recently Watched
            </Text>
            <Text
              numberOfLines={1}
              style={[
                styles.recsSub,
                {
                  color: theme.colors.textMuted,
                  fontFamily: theme.fonts.body,
                },
              ]}
            >
              {basedOnLabel}
            </Text>
          </View>

          {latestWatches.length === 0 ? (
            <View style={styles.pad}>
              <View
                style={[
                  styles.emptyRecsCard,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <Ionicons
                  name="sparkles-outline"
                  size={26}
                  color={theme.colors.primary}
                />
                <Text
                  style={[
                    styles.emptyRecsText,
                    {
                      color: theme.colors.textMuted,
                      fontFamily: theme.fonts.body,
                    },
                  ]}
                >
                  Start watching or finish a movie or TV show and tailored picks
                  will automatically appear right here.
                </Text>
              </View>
            </View>
          ) : loadingRecs && recs.length === 0 ? (
            <View style={styles.loaderBox}>
              <ActivityIndicator color={theme.colors.primary} />
              <Text
                style={[
                  styles.loaderText,
                  {
                    color: theme.colors.textMuted,
                    fontFamily: theme.fonts.body,
                  },
                ]}
              >
                Curating picks from your latest watches...
              </Text>
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.recsScroll}
            >
              {recs.map((rec) => {
                const key = `${rec.mediaType}_${rec.tmdbId}`;
                const saved = getItemByKey(rec.mediaType, rec.tmdbId);
                const isAdding = addingKey === key;
                const posterUri = getPosterUrl(rec.posterPath, 'w342');

                return (
                  <View key={key} style={styles.recCard}>
                    <Pressable
                      onPress={() =>
                        router.push({
                          pathname: '/title/[type]/[id]',
                          params: {
                            type: rec.mediaType,
                            id: String(rec.tmdbId),
                          },
                        })
                      }
                      style={[
                        styles.recPosterWrap,
                        {
                          backgroundColor: theme.colors.surface,
                          borderColor: theme.colors.border,
                        },
                      ]}
                    >
                      {posterUri ? (
                        <Image
                          source={{ uri: posterUri }}
                          style={styles.recPoster}
                          contentFit="cover"
                          transition={220}
                        />
                      ) : (
                        <View style={styles.posterPlaceholder}>
                          <Ionicons
                            name={
                              rec.mediaType === 'tv'
                                ? 'tv-outline'
                                : 'film-outline'
                            }
                            size={30}
                            color={theme.colors.textMuted}
                          />
                        </View>
                      )}

                      {rec.voteAverage > 0 ? (
                        <View style={styles.recScoreBadge}>
                          <Ionicons
                            name="star"
                            size={11}
                            color={theme.colors.primary}
                          />
                          <Text
                            style={[
                              styles.recScoreText,
                              { fontFamily: theme.fonts.headingBold },
                            ]}
                          >
                            {rec.voteAverage.toFixed(1)}
                          </Text>
                        </View>
                      ) : null}
                    </Pressable>

                    <Text
                      numberOfLines={1}
                      style={[
                        styles.recTitle,
                        {
                          color: theme.colors.text,
                          fontFamily: theme.fonts.headingBold,
                        },
                      ]}
                    >
                      {rec.title}
                    </Text>

                    <Text
                      numberOfLines={2}
                      style={[
                        styles.recReason,
                        {
                          color: theme.colors.textMuted,
                          fontFamily: theme.fonts.body,
                        },
                      ]}
                    >
                      {rec.reason}
                    </Text>

                    {saved ? (
                      <View
                        style={[
                          styles.recPillBtn,
                          {
                            backgroundColor: theme.colors.surfaceElevated,
                            borderColor: theme.colors.borderStrong,
                            borderWidth: 1,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.recPillText,
                            {
                              color: theme.colors.textSecondary,
                              fontFamily: theme.fonts.headingSemiBold,
                            },
                          ]}
                        >
                          In List ✓
                        </Text>
                      </View>
                    ) : (
                      <Pressable
                        onPress={() => handleAddRec(rec)}
                        disabled={isAdding}
                        style={[
                          styles.recPillBtn,
                          { backgroundColor: theme.colors.primary },
                        ]}
                      >
                        {isAdding ? (
                          <ActivityIndicator
                            size="small"
                            color={theme.colors.onPrimary}
                          />
                        ) : (
                          <Text
                            style={[
                              styles.recPillText,
                              {
                                color: theme.colors.onPrimary,
                                fontFamily: theme.fonts.headingBold,
                              },
                            ]}
                          >
                            + Watchlist
                          </Text>
                        )}
                      </Pressable>
                    )}
                  </View>
                );
              })}
            </ScrollView>
          )}
        </View>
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
    paddingBottom: 118,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 18,
    gap: 12,
  },
  titleCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pageTitle: {
    fontSize: 28,
    letterSpacing: -0.4,
  },
  pageSubtitle: {
    fontSize: 13,
    marginTop: 4,
  },
  refreshCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pad: {
    paddingHorizontal: 16,
  },
  bentoGrid: {
    gap: 12,
  },
  bentoRow: {
    flexDirection: 'row',
    gap: 12,
  },
  bentoCard: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    gap: 6,
  },
  bentoLabel: {
    fontSize: 13,
  },
  bentoNum: {
    fontSize: 30,
    letterSpacing: -0.6,
    marginTop: 2,
  },
  bentoSub: {
    fontSize: 12,
  },
  snapshotRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
  },
  snapshotPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 99,
    borderWidth: 1,
  },
  snapshotText: {
    fontSize: 13,
  },
  genresCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginTop: 16,
    gap: 14,
  },
  genresHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardHeading: {
    fontSize: 17,
  },
  allTimeText: {
    fontSize: 12,
  },
  rankCardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  seeAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  seeAllText: {
    fontSize: 12,
  },
  topLeadersRow: {
    flexDirection: 'row',
    gap: 10,
  },
  leaderChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    gap: 10,
  },
  leaderThumb: {
    width: 40,
    height: 58,
    borderRadius: 8,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  leaderMeta: {
    flex: 1,
    gap: 2,
  },
  leaderTag: {
    fontSize: 10,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  leaderTitle: {
    fontSize: 13,
  },
  leaderScoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 1,
  },
  leaderScoreText: {
    fontSize: 12,
  },
  barsList: {
    gap: 12,
  },
  barItem: {
    gap: 6,
  },
  barLabel: {
    fontSize: 13,
  },
  barTrack: {
    height: 7,
    borderRadius: 99,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 99,
  },
  recsSection: {
    marginTop: 24,
  },
  recsHeader: {
    paddingHorizontal: 16,
    marginBottom: 14,
  },
  recsTitle: {
    fontSize: 19,
  },
  recsSub: {
    fontSize: 13,
    marginTop: 3,
  },
  recsScroll: {
    paddingHorizontal: 16,
    gap: 14,
  },
  recCard: {
    width: 156,
    gap: 6,
  },
  recPosterWrap: {
    width: 156,
    aspectRatio: 2 / 3,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    position: 'relative',
  },
  recPoster: {
    width: '100%',
    height: '100%',
  },
  posterPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recScoreBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 99,
    backgroundColor: 'rgba(14, 13, 16, 0.84)',
  },
  recScoreText: {
    color: '#FAF8F9',
    fontSize: 11,
  },
  recTitle: {
    fontSize: 15,
    marginTop: 2,
  },
  recReason: {
    fontSize: 12,
    lineHeight: 16,
    minHeight: 32,
  },
  recPillBtn: {
    height: 34,
    borderRadius: 99,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  recPillText: {
    fontSize: 12,
  },
  emptyRecsCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    gap: 10,
  },
  emptyRecsText: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
  },
  loaderBox: {
    paddingVertical: 28,
    alignItems: 'center',
    gap: 10,
  },
  loaderText: {
    fontSize: 13,
  },
});
