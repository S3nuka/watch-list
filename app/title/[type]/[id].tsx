import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AnimatedEpisodeCheck } from '@/components/AnimatedEpisodeCheck';
import { RatingControl } from '@/components/RatingControl';
import { StatusPillBar } from '@/components/StatusPillBar';
import { useLibrary } from '@/context/LibraryContext';
import { useAppTheme } from '@/context/ThemeContext';
import { getItemRank } from '@/utils/rating';
import {
  getBackdropUrl,
  getMediaDetails,
  getPosterUrl,
  getProfileUrl,
  getSeasonEpisodes,
  getStillUrl,
} from '@/services/tmdb';
import {
  MediaType,
  TmdbEpisode,
  TmdbMediaDetails,
  WatchStatus,
} from '@/types/media';

export default function TitleDetailScreen() {
  const { type, id } = useLocalSearchParams<{ type: string; id: string }>();
  const mediaType: MediaType = type === 'tv' ? 'tv' : 'movie';
  const tmdbId = Number(id);
  const mediaKey = `${mediaType}_${tmdbId}`;

  const { theme } = useAppTheme();
  const {
    items,
    tmdbApiKey,
    getItemByKey,
    getWatchedForShow,
    isEpisodeWatched,
    addFromSearch,
    updateItemStatus,
    updateItemNotes,
    openRatingPrompt,
    syncShowTotals,
    removeItem,
    toggleEpisode,
    markSeasonWatched,
  } = useLibrary();

  const savedItem = getItemByKey(mediaType, tmdbId);
  const watchedList = getWatchedForShow(mediaKey);
  const itemRank = useMemo(
    () =>
      savedItem && typeof savedItem.userRating === 'number'
        ? getItemRank(items, mediaKey, mediaType)
        : null,
    [items, mediaKey, mediaType, savedItem]
  );

  const [details, setDetails] = useState<TmdbMediaDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(true);
  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [seasonDropdownOpen, setSeasonDropdownOpen] = useState(false);
  const hasPickedInitialSeason = useRef(false);
  const [episodesBySeason, setEpisodesBySeason] = useState<
    Record<number, TmdbEpisode[]>
  >({});
  const [loadingSeason, setLoadingSeason] = useState(false);
  const [notesDraft, setNotesDraft] = useState(savedItem?.notes ?? '');
  const [savingNotes, setSavingNotes] = useState(false);

  useEffect(() => {
    setNotesDraft(savedItem?.notes ?? '');
  }, [savedItem?.notes]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!tmdbId || !tmdbApiKey) {
        setLoadingDetails(false);
        return;
      }
      setLoadingDetails(true);
      try {
        const res = await getMediaDetails(mediaType, tmdbId, tmdbApiKey);
        if (cancelled) return;
        setDetails(res);
        if (
          mediaType === 'tv' &&
          res.seasons.length > 0 &&
          !hasPickedInitialSeason.current
        ) {
          hasPickedInitialSeason.current = true;
          const watchedSeasons = watchedList
            .map((e) => e.seasonNumber)
            .filter((sn) => res.seasons.some((s) => s.seasonNumber === sn));

          if (watchedSeasons.length > 0) {
            const maxSeasonNum = Math.max(...watchedSeasons);
            const maxSeasonIdx = res.seasons.findIndex(
              (s) => s.seasonNumber === maxSeasonNum
            );
            const maxSeason = res.seasons[maxSeasonIdx];
            const watchedInMax = watchedList.filter(
              (e) => e.seasonNumber === maxSeasonNum
            ).length;

            if (watchedInMax < maxSeason.episodeCount) {
              setSelectedSeason(maxSeasonNum);
            } else if (maxSeasonIdx + 1 < res.seasons.length) {
              setSelectedSeason(res.seasons[maxSeasonIdx + 1].seasonNumber);
            } else {
              setSelectedSeason(maxSeasonNum);
            }
          } else {
            setSelectedSeason(res.seasons[0].seasonNumber);
          }
        }
        if (savedItem) {
          const seasonCounts: Record<number, number> = {};
          for (const s of res.seasons) {
            if (s.seasonNumber >= 1 && s.episodeCount > 0) {
              seasonCounts[s.seasonNumber] = s.episodeCount;
            }
          }
          await syncShowTotals(mediaKey, {
            totalSeasons: res.totalSeasons,
            totalEpisodes: res.totalEpisodes,
            seasonCounts,
            runtime: res.runtime,
            genres: res.genres,
            overview: res.overview,
          });
        }
      } catch {
        // Use savedItem offline fallback
      } finally {
        if (!cancelled) setLoadingDetails(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mediaType, tmdbId, tmdbApiKey]);

  useEffect(() => {
    if (mediaType !== 'tv' || !details || !tmdbApiKey) return;
    if (episodesBySeason[selectedSeason]) return;

    let cancelled = false;
    setLoadingSeason(true);
    getSeasonEpisodes(tmdbId, selectedSeason, tmdbApiKey)
      .then((eps) => {
        if (!cancelled) {
          setEpisodesBySeason((prev) => ({ ...prev, [selectedSeason]: eps }));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingSeason(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mediaType, tmdbId, selectedSeason, details, tmdbApiKey, episodesBySeason]);

  const title = details?.title ?? savedItem?.title ?? 'Loading...';
  const releaseYear = details?.releaseYear ?? savedItem?.releaseYear ?? '';
  const voteAverage = details?.voteAverage ?? savedItem?.voteAverage ?? 0;
  const overview = details?.overview ?? savedItem?.overview ?? '';
  const genres =
    details && details.genres.length > 0
      ? details.genres
      : (savedItem?.genres ?? []);
  const runtime = details?.runtime ?? savedItem?.runtime ?? null;

  const totalEpisodes = useMemo(() => {
    if (details && details.seasons.length > 0) {
      return details.seasons.reduce((acc, s) => acc + s.episodeCount, 0);
    }
    if (savedItem?.seasonCounts) {
      const sum = Object.values(savedItem.seasonCounts).reduce(
        (a, b) => a + b,
        0
      );
      if (sum > 0) return sum;
    }
    return details?.totalEpisodes ?? savedItem?.totalEpisodes ?? 0;
  }, [details, savedItem]);

  const backdropUri = getBackdropUrl(
    details?.backdropPath ?? savedItem?.backdropPath ?? null,
    'w780'
  );
  const posterUri = getPosterUrl(
    details?.posterPath ?? savedItem?.posterPath ?? null,
    'w342'
  );

  const currentSeasonEpisodes = episodesBySeason[selectedSeason] ?? [];

  const activeSeasonMeta = useMemo(
    () => details?.seasons.find((s) => s.seasonNumber === selectedSeason),
    [details, selectedSeason]
  );

  const activeSeasonWatchedCount = useMemo(
    () => watchedList.filter((e) => e.seasonNumber === selectedSeason).length,
    [watchedList, selectedSeason]
  );

  const nextUnwatchedInSeason = useMemo(() => {
    for (const ep of currentSeasonEpisodes) {
      if (!isEpisodeWatched(mediaKey, ep.seasonNumber, ep.episodeNumber)) {
        return ep;
      }
    }
    return null;
  }, [currentSeasonEpisodes, isEpisodeWatched, mediaKey]);

  const isCurrentSeasonAllWatched = useMemo(() => {
    if (currentSeasonEpisodes.length === 0) return false;
    return currentSeasonEpisodes.every((ep) =>
      isEpisodeWatched(mediaKey, ep.seasonNumber, ep.episodeNumber)
    );
  }, [currentSeasonEpisodes, isEpisodeWatched, mediaKey]);

  const watchedCount = watchedList.length;
  const progressPct =
    totalEpisodes > 0
      ? Math.min(100, Math.round((watchedCount / totalEpisodes) * 100))
      : 0;

  const ensureSaved = async (status: WatchStatus) => {
    if (savedItem) {
      await updateItemStatus(mediaKey, status);
      return;
    }
    if (!details) return;
    await addFromSearch(details, status);
  };

  const handleToggleEpisode = async (seasonNum: number, epNum: number) => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    let activeItem = savedItem;
    if (!activeItem && details) {
      activeItem = await addFromSearch(details, 'watching');
    }
    await toggleEpisode(
      mediaKey,
      seasonNum,
      epNum,
      totalEpisodes,
      activeItem
    );
  };

  const handleMarkSeason = async () => {
    if (currentSeasonEpisodes.length === 0) return;
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
    let activeItem = savedItem;
    if (!activeItem && details) {
      activeItem = await addFromSearch(details, 'watching');
    }
    await markSeasonWatched(
      mediaKey,
      selectedSeason,
      currentSeasonEpisodes.map((e) => e.episodeNumber),
      !isCurrentSeasonAllWatched,
      totalEpisodes,
      activeItem
    );
  };

  const handleRemove = () => {
    if (Platform.OS === 'web') {
      removeItem(mediaKey).then(() => router.back());
      return;
    }
    Alert.alert(
      'Remove from Watch List?',
      `This will remove "${title}" and any tracked episode progress.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            removeItem(mediaKey).then(() => router.back());
          },
        },
      ]
    );
  };

  const handleSaveNotes = async () => {
    if (!savedItem) return;
    setSavingNotes(true);
    try {
      await updateItemNotes(mediaKey, notesDraft.trim());
    } finally {
      setSavingNotes(false);
    }
  };

  // Movies only have Watchlist & Finished; TV shows have Watchlist, Watching, Finished
  const statusOptions =
    mediaType === 'movie'
      ? [
          { key: 'watchlist' as WatchStatus, label: 'Watchlist' },
          { key: 'finished' as WatchStatus, label: 'Finished' },
        ]
      : [
          { key: 'watchlist' as WatchStatus, label: 'Watchlist' },
          { key: 'watching' as WatchStatus, label: 'Watching' },
          { key: 'finished' as WatchStatus, label: 'Finished' },
        ];

  const effectiveStatus: WatchStatus =
    savedItem
      ? mediaType === 'movie' && savedItem.status === 'watching'
        ? 'watchlist'
        : savedItem.status
      : 'watchlist';

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.canvas }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Atmospheric Hero Header */}
        <View style={styles.heroWrap}>
          {backdropUri ? (
            <Image
              source={{ uri: backdropUri }}
              style={styles.backdrop}
              contentFit="cover"
            />
          ) : (
            <View
              style={[
                styles.backdrop,
                { backgroundColor: theme.colors.surfaceElevated },
              ]}
            />
          )}
          <LinearGradient
            colors={[
              'rgba(14,13,16,0.25)',
              'rgba(14,13,16,0.55)',
              theme.colors.canvas,
            ]}
            style={styles.heroGradient}
          />

          {/* Floating top bar */}
          <View style={styles.topNav}>
            <Pressable
              onPress={() => router.back()}
              style={styles.floatingBtn}
              hitSlop={8}
            >
              <Ionicons name="arrow-back" size={20} color="#FAF8F9" />
            </Pressable>

            {savedItem ? (
              <Pressable
                onPress={handleRemove}
                style={styles.floatingBtn}
                hitSlop={8}
              >
                <Ionicons name="trash-outline" size={19} color="#FCA5A5" />
              </Pressable>
            ) : (
              <View style={{ width: 40 }} />
            )}
          </View>
        </View>

        {/* Overlapping Poster & Title Block */}
        <View style={styles.headerOverlap}>
          <View
            style={[
              styles.posterCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.borderStrong,
              },
            ]}
          >
            {posterUri ? (
              <Image
                source={{ uri: posterUri }}
                style={styles.posterImg}
                contentFit="cover"
              />
            ) : (
              <Ionicons
                name={mediaType === 'tv' ? 'tv-outline' : 'film-outline'}
                size={34}
                color={theme.colors.textMuted}
              />
            )}
          </View>

          <View style={styles.titleBlock}>
            <Text
              style={[
                styles.titleText,
                {
                  color: theme.colors.text,
                  fontFamily: theme.fonts.headingBold,
                },
              ]}
            >
              {title}
            </Text>

            <View style={styles.metaRow}>
              <Text
                style={[
                  styles.metaText,
                  {
                    color: theme.colors.textSecondary,
                    fontFamily: theme.fonts.body,
                  },
                ]}
              >
                {mediaType === 'tv' ? 'TV Series' : 'Movie'}
                {releaseYear ? ` · ${releaseYear}` : ''}
                {runtime ? ` · ${runtime}m` : ''}
              </Text>
              {voteAverage > 0 ? (
                <View style={styles.tmdbRatingRow}>
                  <Ionicons name="star" size={13} color={theme.colors.primary} />
                  <Text
                    style={[
                      styles.tmdbRatingText,
                      {
                        color: theme.colors.primary,
                        fontFamily: theme.fonts.headingBold,
                      },
                    ]}
                  >
                    {voteAverage.toFixed(1)}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={styles.genreWrap}>
              {genres.slice(0, 4).map((g) => (
                <View
                  key={g}
                  style={[
                    styles.genrePill,
                    {
                      backgroundColor: theme.colors.surfaceElevated,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.genrePillText,
                      {
                        color: theme.colors.textSecondary,
                        fontFamily: theme.fonts.headingMedium,
                      },
                    ]}
                  >
                    {g}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </View>

        <View style={styles.bodyPad}>
          {/* Status Selector or Add Buttons */}
          {savedItem ? (
            <StatusPillBar
              value={effectiveStatus}
              onChange={(next) => updateItemStatus(mediaKey, next)}
              options={statusOptions}
            />
          ) : (
            <View style={styles.addBtnRow}>
              <Pressable
                onPress={() => ensureSaved('watchlist')}
                disabled={!details}
                style={[
                  styles.addPrimaryBtn,
                  { backgroundColor: theme.colors.primary },
                ]}
              >
                <Ionicons name="add" size={18} color={theme.colors.onPrimary} />
                <Text
                  style={[
                    styles.addPrimaryText,
                    {
                      color: theme.colors.onPrimary,
                      fontFamily: theme.fonts.headingBold,
                    },
                  ]}
                >
                  Add to Watchlist
                </Text>
              </Pressable>

              <Pressable
                onPress={() => ensureSaved('finished')}
                disabled={!details}
                style={[
                  styles.addSecondaryBtn,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.borderStrong,
                  },
                ]}
              >
                <Ionicons
                  name="checkmark-done"
                  size={17}
                  color={theme.colors.text}
                />
                <Text
                  style={[
                    styles.addSecondaryText,
                    {
                      color: theme.colors.text,
                      fontFamily: theme.fonts.headingSemiBold,
                    },
                  ]}
                >
                  Finished
                </Text>
              </Pressable>
            </View>
          )}

          {/* Clean Rating Trigger Row -> Opens Stitch Rating Sheet */}
          {savedItem ? (
            <RatingControl
              rating={savedItem.userRating}
              mediaType={mediaType}
              rankLabel={
                itemRank
                  ? `#${itemRank.rank} ${
                      mediaType === 'tv' ? 'TV Show' : 'Movie'
                    }`
                  : null
              }
              onPressRate={() => openRatingPrompt(savedItem, 'edit')}
              onPressRank={() => router.push('/rankings')}
            />
          ) : null}

          {/* TV Show Episode Progress & Checklist */}
          {mediaType === 'tv' ? (
            <View style={styles.tvSection}>
              <View
                style={[
                  styles.progressCard,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <View style={styles.progressTopRow}>
                  <Text
                    style={[
                      styles.progressHeading,
                      {
                        color: theme.colors.text,
                        fontFamily: theme.fonts.headingSemiBold,
                      },
                    ]}
                  >
                    {watchedCount}
                    {totalEpisodes > 0 ? ` / ${totalEpisodes}` : ''} Episodes
                    Watched{totalEpisodes > 0 ? ` (${progressPct}%)` : ''}
                  </Text>
                  {totalEpisodes > 0 ? (
                    <Text
                      style={[
                        styles.leftLabel,
                        {
                          color: theme.colors.primary,
                          fontFamily: theme.fonts.headingSemiBold,
                        },
                      ]}
                    >
                      {Math.max(0, totalEpisodes - watchedCount)} left
                    </Text>
                  ) : null}
                </View>

                <View
                  style={[
                    styles.progressBarTrack,
                    { backgroundColor: theme.colors.surfaceElevated },
                  ]}
                >
                  <View
                    style={[
                      styles.progressBarFill,
                      {
                        width: `${progressPct}%`,
                        backgroundColor: theme.colors.primary,
                      },
                    ]}
                  />
                </View>

                {nextUnwatchedInSeason ? (
                  <Pressable
                    onPress={() =>
                      handleToggleEpisode(
                        nextUnwatchedInSeason.seasonNumber,
                        nextUnwatchedInSeason.episodeNumber
                      )
                    }
                    style={[
                      styles.nextEpBtn,
                      { backgroundColor: theme.colors.primary },
                    ]}
                  >
                    <Ionicons
                      name="checkmark-circle-outline"
                      size={19}
                      color={theme.colors.onPrimary}
                    />
                    <Text
                      style={[
                        styles.nextEpBtnText,
                        {
                          color: theme.colors.onPrimary,
                          fontFamily: theme.fonts.headingBold,
                        },
                      ]}
                    >
                      Mark S{nextUnwatchedInSeason.seasonNumber} · E
                      {nextUnwatchedInSeason.episodeNumber} Watched
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              {/* Season Dropdown Selector + Mark Season Done */}
              {details && details.seasons.length > 0 ? (
                <>
                  <View style={styles.seasonBarRow}>
                    <Pressable
                      onPress={() => setSeasonDropdownOpen(true)}
                      style={[
                        styles.seasonDropdownBtn,
                        {
                          backgroundColor: theme.colors.surface,
                          borderColor: theme.colors.borderStrong,
                        },
                      ]}
                    >
                      <View style={styles.dropdownBtnLeft}>
                        <Text
                          style={[
                            styles.dropdownBtnTitle,
                            {
                              color: theme.colors.text,
                              fontFamily: theme.fonts.headingBold,
                            },
                          ]}
                        >
                          Season {selectedSeason}
                        </Text>
                        <Text
                          style={[
                            styles.dropdownBtnSub,
                            {
                              color: theme.colors.textMuted,
                              fontFamily: theme.fonts.body,
                            },
                          ]}
                        >
                          {activeSeasonWatchedCount}/
                          {activeSeasonMeta?.episodeCount ??
                            currentSeasonEpisodes.length}{' '}
                          eps
                          {isCurrentSeasonAllWatched ? ' ✓' : ''}
                        </Text>
                      </View>
                      <Ionicons
                        name="chevron-down"
                        size={18}
                        color={theme.colors.primary}
                      />
                    </Pressable>

                    <Pressable
                      onPress={handleMarkSeason}
                      hitSlop={8}
                      style={[
                        styles.markSeasonBtn,
                        {
                          backgroundColor: theme.colors.primarySoft,
                          borderColor: theme.colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.markSeasonLink,
                          {
                            color: theme.colors.primary,
                            fontFamily: theme.fonts.headingSemiBold,
                          },
                        ]}
                      >
                        {isCurrentSeasonAllWatched ? 'Uncheck' : 'Mark Season'}
                      </Text>
                    </Pressable>
                  </View>

                  {/* Episode List */}
                  {loadingSeason ? (
                    <View style={styles.seasonLoader}>
                      <ActivityIndicator color={theme.colors.primary} />
                    </View>
                  ) : (
                    <View style={styles.episodeList}>
                      {currentSeasonEpisodes.map((ep) => {
                        const checked = isEpisodeWatched(
                          mediaKey,
                          ep.seasonNumber,
                          ep.episodeNumber
                        );
                        const stillUri = getStillUrl(ep.stillPath, 'w300');
                        return (
                          <Pressable
                            key={ep.id}
                            onPress={() =>
                              handleToggleEpisode(
                                ep.seasonNumber,
                                ep.episodeNumber
                              )
                            }
                            style={({ pressed }) => [
                              styles.episodeRow,
                              {
                                backgroundColor: theme.colors.surface,
                                borderColor: checked
                                  ? theme.colors.primarySoft
                                  : theme.colors.border,
                                transform: [{ scale: pressed ? 0.985 : 1 }],
                              },
                            ]}
                          >
                            <View
                              style={[
                                styles.stillWrap,
                                {
                                  backgroundColor:
                                    theme.colors.surfaceElevated,
                                },
                              ]}
                            >
                              {stillUri ? (
                                <Image
                                  source={{ uri: stillUri }}
                                  style={styles.stillImg}
                                  contentFit="cover"
                                />
                              ) : (
                                <Ionicons
                                  name="play-outline"
                                  size={20}
                                  color={theme.colors.textMuted}
                                />
                              )}
                            </View>

                            <View style={styles.epMeta}>
                              <Text
                                numberOfLines={1}
                                style={[
                                  styles.epTitle,
                                  {
                                    color: theme.colors.text,
                                    fontFamily: theme.fonts.headingSemiBold,
                                  },
                                ]}
                              >
                                E{ep.episodeNumber} · {ep.name}
                              </Text>
                              <Text
                                style={[
                                  styles.epSub,
                                  {
                                    color: theme.colors.textMuted,
                                    fontFamily: theme.fonts.body,
                                  },
                                ]}
                              >
                                {ep.airDate || 'TBA'}
                                {ep.runtime ? ` · ${ep.runtime}m` : ''}
                              </Text>
                            </View>

                            <AnimatedEpisodeCheck checked={checked} />
                          </Pressable>
                        );
                      })}
                    </View>
                  )}
                </>
              ) : loadingDetails ? (
                <ActivityIndicator
                  color={theme.colors.primary}
                  style={{ marginVertical: 20 }}
                />
              ) : null}
            </View>
          ) : null}

          {/* Overview / Synopsis */}
          {overview ? (
            <View style={styles.infoBlock}>
              <Text
                style={[
                  styles.sectionHeading,
                  {
                    color: theme.colors.text,
                    fontFamily: theme.fonts.headingBold,
                  },
                ]}
              >
                Overview
              </Text>
              <Text
                style={[
                  styles.overviewText,
                  {
                    color: theme.colors.textSecondary,
                    fontFamily: theme.fonts.body,
                  },
                ]}
              >
                {overview}
              </Text>
            </View>
          ) : null}

          {/* Director / Creators & Key Crew Card */}
          {details &&
          (details.directors.length > 0 ||
            details.creators.length > 0 ||
            details.writers.length > 0 ||
            details.studioOrNetwork ||
            details.statusLabel) ? (
            <View
              style={[
                styles.crewCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              <View style={styles.crewHeaderRow}>
                <View
                  style={[
                    styles.crewAccentBar,
                    { backgroundColor: theme.colors.primary },
                  ]}
                />
                <Text
                  style={[
                    styles.crewHeaderText,
                    {
                      color: theme.colors.primary,
                      fontFamily: theme.fonts.headingBold,
                    },
                  ]}
                >
                  {mediaType === 'tv'
                    ? 'Creators & Key Info'
                    : 'Director & Key Crew'}
                </Text>
              </View>

              <View style={styles.crewTwoCol}>
                {mediaType === 'movie' && details.directors.length > 0 ? (
                  <View style={styles.crewCol}>
                    <Text
                      style={[
                        styles.crewFieldLabel,
                        {
                          color: theme.colors.textMuted,
                          fontFamily: theme.fonts.body,
                        },
                      ]}
                    >
                      Director
                    </Text>
                    <Text
                      style={[
                        styles.crewFieldVal,
                        {
                          color: theme.colors.text,
                          fontFamily: theme.fonts.headingSemiBold,
                        },
                      ]}
                    >
                      {details.directors.join(', ')}
                    </Text>
                  </View>
                ) : mediaType === 'tv' && details.creators.length > 0 ? (
                  <View style={styles.crewCol}>
                    <Text
                      style={[
                        styles.crewFieldLabel,
                        {
                          color: theme.colors.textMuted,
                          fontFamily: theme.fonts.body,
                        },
                      ]}
                    >
                      Created By
                    </Text>
                    <Text
                      style={[
                        styles.crewFieldVal,
                        {
                          color: theme.colors.text,
                          fontFamily: theme.fonts.headingSemiBold,
                        },
                      ]}
                    >
                      {details.creators.join(', ')}
                    </Text>
                  </View>
                ) : null}

                {details.statusLabel ? (
                  <View style={styles.crewCol}>
                    <Text
                      style={[
                        styles.crewFieldLabel,
                        {
                          color: theme.colors.textMuted,
                          fontFamily: theme.fonts.body,
                        },
                      ]}
                    >
                      Status
                    </Text>
                    <Text
                      style={[
                        styles.crewFieldVal,
                        {
                          color: theme.colors.text,
                          fontFamily: theme.fonts.headingSemiBold,
                        },
                      ]}
                    >
                      {details.statusLabel}
                    </Text>
                  </View>
                ) : null}
              </View>

              {details.writers.length > 0 ? (
                <View style={styles.crewSingleRow}>
                  <Text
                    style={[
                      styles.crewFieldLabel,
                      {
                        color: theme.colors.textMuted,
                        fontFamily: theme.fonts.body,
                      },
                    ]}
                  >
                    Writers
                  </Text>
                  <Text
                    style={[
                      styles.crewFieldVal,
                      {
                        color: theme.colors.text,
                        fontFamily: theme.fonts.headingSemiBold,
                      },
                    ]}
                  >
                    {details.writers.join(', ')}
                  </Text>
                </View>
              ) : null}

              {details.studioOrNetwork || details.originalLanguage ? (
                <View style={styles.crewTwoCol}>
                  {details.studioOrNetwork ? (
                    <View style={styles.crewCol}>
                      <Text
                        style={[
                          styles.crewFieldLabel,
                          {
                            color: theme.colors.textMuted,
                            fontFamily: theme.fonts.body,
                          },
                        ]}
                      >
                        {mediaType === 'tv' ? 'Network' : 'Studio'}
                      </Text>
                      <Text
                        style={[
                          styles.crewFieldVal,
                          {
                            color: theme.colors.text,
                            fontFamily: theme.fonts.headingSemiBold,
                          },
                        ]}
                      >
                        {details.studioOrNetwork}
                      </Text>
                    </View>
                  ) : null}

                  {details.originalLanguage ? (
                    <View style={styles.crewCol}>
                      <Text
                        style={[
                          styles.crewFieldLabel,
                          {
                            color: theme.colors.textMuted,
                            fontFamily: theme.fonts.body,
                          },
                        ]}
                      >
                        Language
                      </Text>
                      <Text
                        style={[
                          styles.crewFieldVal,
                          {
                            color: theme.colors.text,
                            fontFamily: theme.fonts.headingSemiBold,
                          },
                        ]}
                      >
                        {details.originalLanguage}
                      </Text>
                    </View>
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Top Cast Horizontal Carousel */}
          {details && details.cast.length > 0 ? (
            <View style={styles.castSection}>
              <View style={styles.castHeaderRow}>
                <Text
                  style={[
                    styles.sectionHeading,
                    {
                      color: theme.colors.text,
                      fontFamily: theme.fonts.headingBold,
                    },
                  ]}
                >
                  Top Cast
                </Text>
                <Text
                  style={[
                    styles.castCountText,
                    {
                      color: theme.colors.textMuted,
                      fontFamily: theme.fonts.body,
                    },
                  ]}
                >
                  {details.cast.length} featured
                </Text>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.castScroll}
              >
                {details.cast.map((person) => {
                  const avatarUri = getProfileUrl(person.profilePath, 'w185');
                  return (
                    <View key={person.id} style={styles.castCard}>
                      <View
                        style={[
                          styles.castAvatarWrap,
                          {
                            backgroundColor: theme.colors.surface,
                            borderColor: theme.colors.border,
                          },
                        ]}
                      >
                        {avatarUri ? (
                          <Image
                            source={{ uri: avatarUri }}
                            style={styles.castAvatar}
                            contentFit="cover"
                            transition={200}
                          />
                        ) : (
                          <Ionicons
                            name="person-outline"
                            size={30}
                            color={theme.colors.textMuted}
                          />
                        )}
                      </View>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.castName,
                          {
                            color: theme.colors.text,
                            fontFamily: theme.fonts.headingSemiBold,
                          },
                        ]}
                      >
                        {person.name}
                      </Text>
                      {person.character ? (
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.castRole,
                            {
                              color: theme.colors.textMuted,
                              fontFamily: theme.fonts.body,
                            },
                          ]}
                        >
                          {person.character}
                        </Text>
                      ) : null}
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {/* Personal Notes */}
          {savedItem ? (
            <View style={styles.infoBlock}>
              <View style={styles.notesHeader}>
                <Text
                  style={[
                    styles.sectionHeading,
                    {
                      color: theme.colors.text,
                      fontFamily: theme.fonts.headingBold,
                    },
                  ]}
                >
                  Personal Notes
                </Text>
                {notesDraft.trim() !== savedItem.notes ? (
                  <Pressable onPress={handleSaveNotes} disabled={savingNotes}>
                    <Text
                      style={[
                        styles.saveLink,
                        {
                          color: theme.colors.primary,
                          fontFamily: theme.fonts.headingBold,
                        },
                      ]}
                    >
                      {savingNotes ? 'Saving...' : 'Save'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              <TextInput
                value={notesDraft}
                onChangeText={setNotesDraft}
                onBlur={handleSaveNotes}
                multiline
                placeholder="Jot down thoughts, favorite scenes, or who recommended this..."
                placeholderTextColor={theme.colors.textMuted}
                style={[
                  styles.notesInput,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                    color: theme.colors.text,
                    fontFamily: theme.fonts.body,
                  },
                ]}
              />
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* Season Dropdown Menu Modal */}
      <Modal
        visible={seasonDropdownOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSeasonDropdownOpen(false)}
      >
        <Pressable
          onPress={() => setSeasonDropdownOpen(false)}
          style={[
            styles.dropdownOverlay,
            { backgroundColor: theme.colors.overlay },
          ]}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.dropdownSheet,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.borderStrong,
              },
            ]}
          >
            <View style={styles.dropdownHeader}>
              <Text
                style={[
                  styles.dropdownTitle,
                  {
                    color: theme.colors.text,
                    fontFamily: theme.fonts.headingBold,
                  },
                ]}
              >
                Select Season
              </Text>
              <Pressable
                onPress={() => setSeasonDropdownOpen(false)}
                hitSlop={8}
              >
                <Ionicons
                  name="close"
                  size={20}
                  color={theme.colors.textMuted}
                />
              </Pressable>
            </View>

            <ScrollView
              style={styles.dropdownList}
              showsVerticalScrollIndicator={false}
            >
              {(details?.seasons ?? []).map((s) => {
                const active = s.seasonNumber === selectedSeason;
                const sWatched = watchedList.filter(
                  (e) => e.seasonNumber === s.seasonNumber
                ).length;
                const complete =
                  s.episodeCount > 0 && sWatched >= s.episodeCount;

                return (
                  <Pressable
                    key={s.id}
                    onPress={() => {
                      if (Platform.OS !== 'web') {
                        Haptics.selectionAsync().catch(() => {});
                      }
                      setSelectedSeason(s.seasonNumber);
                      setSeasonDropdownOpen(false);
                    }}
                    style={[
                      styles.dropdownOption,
                      {
                        backgroundColor: active
                          ? theme.colors.primarySoft
                          : 'transparent',
                        borderColor: active
                          ? theme.colors.primary
                          : theme.colors.border,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.dropdownOptionTitle,
                          {
                            color: active
                              ? theme.colors.primary
                              : theme.colors.text,
                            fontFamily: theme.fonts.headingSemiBold,
                          },
                        ]}
                      >
                        {s.name || `Season ${s.seasonNumber}`}
                      </Text>
                      <Text
                        style={[
                          styles.dropdownOptionSub,
                          {
                            color: theme.colors.textMuted,
                            fontFamily: theme.fonts.body,
                          },
                        ]}
                      >
                        {sWatched} / {s.episodeCount} episodes watched
                      </Text>
                    </View>

                    {complete ? (
                      <Ionicons
                        name="checkmark-circle"
                        size={20}
                        color={theme.colors.primary}
                      />
                    ) : active ? (
                      <Ionicons
                        name="radio-button-on"
                        size={18}
                        color={theme.colors.primary}
                      />
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 48,
  },
  heroWrap: {
    height: 230,
    position: 'relative',
  },
  backdrop: {
    width: '100%',
    height: '100%',
  },
  heroGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  topNav: {
    position: 'absolute',
    top: Platform.OS === 'android' ? 42 : 52,
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  floatingBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(14, 13, 16, 0.62)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerOverlap: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    marginTop: -72,
    gap: 14,
    alignItems: 'flex-end',
  },
  posterCard: {
    width: 112,
    height: 166,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  posterImg: {
    width: '100%',
    height: '100%',
  },
  titleBlock: {
    flex: 1,
    paddingBottom: 4,
    gap: 6,
  },
  titleText: {
    fontSize: 22,
    lineHeight: 27,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  metaText: {
    fontSize: 13,
  },
  tmdbRatingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  tmdbRatingText: {
    fontSize: 13,
  },
  genreWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  genrePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
    borderWidth: 1,
  },
  genrePillText: {
    fontSize: 11,
  },
  bodyPad: {
    paddingHorizontal: 16,
    marginTop: 20,
    gap: 14,
  },
  addBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  addPrimaryBtn: {
    flex: 1.4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 48,
    borderRadius: 14,
  },
  addPrimaryText: {
    fontSize: 15,
  },
  addSecondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
  },
  addSecondaryText: {
    fontSize: 14,
  },
  tvSection: {
    gap: 14,
  },
  progressCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
  },
  progressTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressHeading: {
    fontSize: 14,
  },
  leftLabel: {
    fontSize: 12,
  },
  progressBarTrack: {
    height: 7,
    borderRadius: 99,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 99,
  },
  nextEpBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: 12,
    marginTop: 2,
  },
  nextEpBtnText: {
    fontSize: 14,
  },
  seasonBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  seasonDropdownBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
  },
  dropdownBtnLeft: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  dropdownBtnTitle: {
    fontSize: 15,
  },
  dropdownBtnSub: {
    fontSize: 12,
  },
  markSeasonBtn: {
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
  },
  markSeasonLink: {
    fontSize: 13,
  },
  seasonLoader: {
    padding: 24,
    alignItems: 'center',
  },
  episodeList: {
    gap: 10,
  },
  episodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
  },
  stillWrap: {
    width: 84,
    height: 50,
    borderRadius: 8,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stillImg: {
    width: '100%',
    height: '100%',
  },
  epMeta: {
    flex: 1,
    gap: 3,
  },
  epTitle: {
    fontSize: 14,
  },
  epSub: {
    fontSize: 12,
  },
  checkCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoBlock: {
    marginTop: 6,
    gap: 8,
  },
  sectionHeading: {
    fontSize: 16,
  },
  overviewText: {
    fontSize: 14,
    lineHeight: 22,
  },
  crewCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  crewHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  crewAccentBar: {
    width: 3.5,
    height: 16,
    borderRadius: 99,
  },
  crewHeaderText: {
    fontSize: 14,
  },
  crewTwoCol: {
    flexDirection: 'row',
    gap: 16,
  },
  crewCol: {
    flex: 1,
    gap: 3,
  },
  crewSingleRow: {
    gap: 3,
  },
  crewFieldLabel: {
    fontSize: 12,
  },
  crewFieldVal: {
    fontSize: 14,
    lineHeight: 20,
  },
  castSection: {
    marginTop: 4,
    gap: 12,
  },
  castHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  castCountText: {
    fontSize: 12,
  },
  castScroll: {
    gap: 12,
    paddingRight: 8,
  },
  castCard: {
    width: 102,
    gap: 5,
  },
  castAvatarWrap: {
    width: 102,
    height: 112,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  castAvatar: {
    width: '100%',
    height: '100%',
  },
  castName: {
    fontSize: 13,
    marginTop: 2,
  },
  castRole: {
    fontSize: 11,
  },
  notesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  saveLink: {
    fontSize: 14,
  },
  notesInput: {
    minHeight: 88,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  dropdownOverlay: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  dropdownSheet: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    maxHeight: '68%',
  },
  dropdownHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  dropdownTitle: {
    fontSize: 17,
  },
  dropdownList: {
    flexGrow: 0,
  },
  dropdownOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  dropdownOptionTitle: {
    fontSize: 15,
  },
  dropdownOptionSub: {
    fontSize: 12,
    marginTop: 2,
  },
});
