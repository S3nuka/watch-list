import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SearchDropdownModal } from '@/components/SearchDropdownModal';
import { StatusPillBar } from '@/components/StatusPillBar';
import { DISCOVER_GENRES } from '@/constants/genres';
import { useLibrary } from '@/context/LibraryContext';
import { useAppTheme } from '@/context/ThemeContext';
import { generateMoodRecommendations } from '@/services/gemini';
import { getPosterUrl } from '@/services/tmdb';
import {
  FormatFilter,
  RecommendationItem,
  TasteMode,
  WatchStatus,
} from '@/types/media';

const TASTE_HINTS: Record<TasteMode, string> = {
  tailored:
    'Aligned with your finished titles, high ratings, and watchlist vibe.',
  neutral:
    'Not tailored — pure top picks for your chosen format & genres.',
  different:
    'Something completely different — breaks out of your usual watch pattern.',
};

export default function DiscoverScreen() {
  const { theme } = useAppTheme();
  const {
    items,
    tmdbApiKey,
    geminiApiKey,
    getItemByKey,
    addFromSearch,
  } = useLibrary();

  const [format, setFormat] = useState<FormatFilter>('any');
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [tasteMode, setTasteMode] = useState<TasteMode>('tailored');
  const [vibePrompt, setVibePrompt] = useState('');
  const [showAllGenres, setShowAllGenres] = useState(false);

  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<RecommendationItem[]>([]);
  const [shownTitles, setShownTitles] = useState<string[]>([]);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [addingKey, setAddingKey] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);

  const visibleGenres = showAllGenres
    ? DISCOVER_GENRES
    : DISCOVER_GENRES.slice(0, 9);

  const toggleGenre = (genre: string) => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    setSelectedGenres((prev) =>
      prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre]
    );
  };

  const handleRecommend = async (shuffleMore = false) => {
    if (loading) return;
    setLoading(true);
    setErrorMsg(null);
    setStatusNote(null);

    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }

    try {
      const prevList = shuffleMore ? shownTitles : [];
      const res = await generateMoodRecommendations({
        format,
        genres: selectedGenres,
        tasteMode,
        vibePrompt,
        library: items,
        previousTitles: prevList,
        tmdbApiKey,
        geminiApiKey,
      });

      setResults(res.items);
      setShownTitles((prev) => [
        ...(shuffleMore ? prev : []),
        ...res.items.map((r) => r.title),
      ]);
      if (res.note) setStatusNote(res.note);
      if (res.items.length === 0) {
        setErrorMsg(
          'No new matches found for that combination. Try broadening the genres!'
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not generate recommendations. Check your internet and API keys.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleQuickAction = async (
    rec: RecommendationItem,
    status: WatchStatus
  ) => {
    const key = `${rec.mediaType}_${rec.tmdbId}_${status}`;
    setAddingKey(key);
    try {
      if (Platform.OS !== 'web') {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
      await addFromSearch(rec, status);
    } finally {
      setAddingKey(null);
    }
  };

  const openDetail = (rec: RecommendationItem) => {
    router.push({
      pathname: '/title/[type]/[id]',
      params: { type: rec.mediaType, id: String(rec.tmdbId) },
    });
  };

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.colors.canvas }]}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Top Row */}
        <View style={styles.topRow}>
          <View style={styles.brandRow}>
            <Ionicons name="film" size={22} color={theme.colors.primary} />
            <Text
              style={[
                styles.brandTitle,
                {
                  color: theme.colors.text,
                  fontFamily: theme.fonts.headingBold,
                },
              ]}
            >
              Watch List
            </Text>
          </View>
          <Pressable
            onPress={() => setSearchOpen(true)}
            style={[
              styles.iconBtn,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <Ionicons name="search" size={20} color={theme.colors.text} />
          </Pressable>
        </View>

        <View style={styles.pad}>
          {/* Page Title */}
          <View style={styles.titleRow}>
            <Ionicons name="sparkles" size={24} color={theme.colors.primary} />
            <Text
              style={[
                styles.pageTitle,
                {
                  color: theme.colors.text,
                  fontFamily: theme.fonts.headingBold,
                },
              ]}
            >
              Discover
            </Text>
          </View>
          <Text
            style={[
              styles.pageSubtitle,
              { color: theme.colors.textMuted, fontFamily: theme.fonts.body },
            ]}
          >
            AI mood picks verified live on TMDB
          </Text>

          {/* Mood Control Card */}
          <View
            style={[
              styles.controlCard,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            {/* 1. Format */}
            <StatusPillBar
              value={format}
              onChange={setFormat}
              options={[
                { key: 'any', label: 'Any' },
                { key: 'movie', label: 'Movies' },
                { key: 'tv', label: 'TV Shows' },
              ]}
            />

            {/* 2. Optional Genres */}
            <View style={styles.block}>
              <View style={styles.genreLabelRow}>
                <Text
                  style={[
                    styles.fieldLabel,
                    {
                      color: theme.colors.textSecondary,
                      fontFamily: theme.fonts.headingMedium,
                    },
                  ]}
                >
                  Genre (optional — leave blank for any)
                </Text>
                <Pressable onPress={() => setShowAllGenres((v) => !v)}>
                  <Text
                    style={[
                      styles.moreLink,
                      {
                        color: theme.colors.primary,
                        fontFamily: theme.fonts.headingSemiBold,
                      },
                    ]}
                  >
                    {showAllGenres ? 'Less' : 'More'}
                  </Text>
                </Pressable>
              </View>

              <View style={styles.genreWrap}>
                <Pressable
                  onPress={() => setSelectedGenres([])}
                  style={[
                    styles.genreChip,
                    {
                      backgroundColor:
                        selectedGenres.length === 0
                          ? theme.colors.primary
                          : theme.colors.surfaceElevated,
                      borderColor:
                        selectedGenres.length === 0
                          ? theme.colors.primary
                          : theme.colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.genreChipText,
                      {
                        color:
                          selectedGenres.length === 0
                            ? theme.colors.onPrimary
                            : theme.colors.textSecondary,
                        fontFamily: theme.fonts.headingSemiBold,
                      },
                    ]}
                  >
                    Any Genre
                  </Text>
                </Pressable>

                {visibleGenres.map((genre) => {
                  const active = selectedGenres.includes(genre);
                  return (
                    <Pressable
                      key={genre}
                      onPress={() => toggleGenre(genre)}
                      style={[
                        styles.genreChip,
                        {
                          backgroundColor: active
                            ? theme.colors.primary
                            : theme.colors.surfaceElevated,
                          borderColor: active
                            ? theme.colors.primary
                            : theme.colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.genreChipText,
                          {
                            color: active
                              ? theme.colors.onPrimary
                              : theme.colors.textSecondary,
                            fontFamily: theme.fonts.headingSemiBold,
                          },
                        ]}
                      >
                        {genre}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* 3. Taste Alignment 3-way control */}
            <View style={styles.block}>
              <Text
                style={[
                  styles.fieldLabel,
                  {
                    color: theme.colors.textSecondary,
                    fontFamily: theme.fonts.headingMedium,
                  },
                ]}
              >
                Taste Alignment
              </Text>
              <StatusPillBar
                value={tasteMode}
                onChange={setTasteMode}
                options={[
                  { key: 'tailored', label: 'My Taste' },
                  { key: 'neutral', label: 'Fresh' },
                  { key: 'different', label: 'Different' },
                ]}
              />
              <Text
                style={[
                  styles.tasteHint,
                  {
                    color: theme.colors.textMuted,
                    fontFamily: theme.fonts.body,
                  },
                ]}
              >
                {TASTE_HINTS[tasteMode]}
              </Text>
            </View>

            {/* 4. Optional Vibe Input */}
            <TextInput
              value={vibePrompt}
              onChangeText={setVibePrompt}
              placeholder="Optional vibe... e.g. under 2 hrs, twist ending"
              placeholderTextColor={theme.colors.textMuted}
              returnKeyType="done"
              style={[
                styles.vibeInput,
                {
                  backgroundColor: theme.colors.canvas,
                  borderColor: theme.colors.border,
                  color: theme.colors.text,
                  fontFamily: theme.fonts.body,
                },
              ]}
            />

            {/* 5. CTA Button */}
            <Pressable
              onPress={() => handleRecommend(false)}
              disabled={loading}
              style={({ pressed }) => [
                styles.ctaBtn,
                {
                  backgroundColor: theme.colors.primary,
                  opacity: pressed || loading ? 0.85 : 1,
                },
              ]}
            >
              {loading ? (
                <>
                  <ActivityIndicator
                    size="small"
                    color={theme.colors.onPrimary}
                  />
                  <Text
                    style={[
                      styles.ctaText,
                      {
                        color: theme.colors.onPrimary,
                        fontFamily: theme.fonts.headingBold,
                      },
                    ]}
                  >
                    Finding Picks...
                  </Text>
                </>
              ) : (
                <>
                  <Ionicons
                    name="sparkles"
                    size={18}
                    color={theme.colors.onPrimary}
                  />
                  <Text
                    style={[
                      styles.ctaText,
                      {
                        color: theme.colors.onPrimary,
                        fontFamily: theme.fonts.headingBold,
                      },
                    ]}
                  >
                    Get Recommendations
                  </Text>
                </>
              )}
            </Pressable>
          </View>

          {/* Status or Error Notices */}
          {statusNote ? (
            <View
              style={[
                styles.noticeBox,
                {
                  backgroundColor: theme.colors.primarySoft,
                  borderColor: theme.colors.primary,
                },
              ]}
            >
              <Ionicons
                name="information-circle-outline"
                size={16}
                color={theme.colors.primary}
              />
              <Text
                style={[
                  styles.noticeText,
                  { color: theme.colors.text, fontFamily: theme.fonts.body },
                ]}
              >
                {statusNote}
              </Text>
            </View>
          ) : null}

          {errorMsg ? (
            <View
              style={[
                styles.noticeBox,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.danger,
                },
              ]}
            >
              <Ionicons
                name="alert-circle-outline"
                size={16}
                color={theme.colors.danger}
              />
              <Text
                style={[
                  styles.noticeText,
                  { color: theme.colors.text, fontFamily: theme.fonts.body },
                ]}
              >
                {errorMsg}
              </Text>
            </View>
          ) : null}

          {/* Results List */}
          {results.length > 0 ? (
            <View style={styles.resultsSection}>
              <View style={styles.resultsHeader}>
                <Text
                  style={[
                    styles.resultsTitle,
                    {
                      color: theme.colors.text,
                      fontFamily: theme.fonts.headingBold,
                    },
                  ]}
                >
                  Recommended For You
                </Text>
                <Pressable
                  onPress={() => handleRecommend(true)}
                  disabled={loading}
                  style={styles.shuffleBtn}
                >
                  <Ionicons
                    name="refresh"
                    size={15}
                    color={theme.colors.primary}
                  />
                  <Text
                    style={[
                      styles.shuffleText,
                      {
                        color: theme.colors.primary,
                        fontFamily: theme.fonts.headingSemiBold,
                      },
                    ]}
                  >
                    Shuffle More
                  </Text>
                </Pressable>
              </View>

              {results.map((rec) => {
                const saved = getItemByKey(rec.mediaType, rec.tmdbId);
                const posterUri = getPosterUrl(rec.posterPath, 'w342');
                const isTv = rec.mediaType === 'tv';
                const addingWatch =
                  addingKey === `${rec.mediaType}_${rec.tmdbId}_watchlist`;
                const addingSeen =
                  addingKey === `${rec.mediaType}_${rec.tmdbId}_finished`;

                return (
                  <Pressable
                    key={`${rec.mediaType}_${rec.tmdbId}`}
                    onPress={() => openDetail(rec)}
                    style={[
                      styles.recCard,
                      {
                        backgroundColor: theme.colors.surface,
                        borderColor: theme.colors.border,
                      },
                    ]}
                  >
                    <View style={styles.recTop}>
                      <View
                        style={[
                          styles.recPosterWrap,
                          { backgroundColor: theme.colors.surfaceElevated },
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
                            name={isTv ? 'tv-outline' : 'film-outline'}
                            size={26}
                            color={theme.colors.textMuted}
                          />
                        )}
                      </View>

                      <View style={styles.recInfo}>
                        <View style={styles.recTitleLine}>
                          <Text
                            numberOfLines={2}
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
                          <View
                            style={[
                              styles.recBadge,
                              {
                                backgroundColor: isTv
                                  ? theme.colors.primarySoft
                                  : theme.colors.surfaceElevated,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.recBadgeText,
                                {
                                  color: isTv
                                    ? theme.colors.primary
                                    : theme.colors.textSecondary,
                                  fontFamily: theme.fonts.headingBold,
                                },
                              ]}
                            >
                              {isTv ? 'TV' : 'MOVIE'}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.recMetaRow}>
                          {rec.releaseYear ? (
                            <Text
                              style={[
                                styles.recMetaText,
                                {
                                  color: theme.colors.textMuted,
                                  fontFamily: theme.fonts.body,
                                },
                              ]}
                            >
                              {rec.releaseYear}
                            </Text>
                          ) : null}
                          {rec.voteAverage > 0 ? (
                            <View style={styles.recScore}>
                              <Ionicons
                                name="star"
                                size={13}
                                color={theme.colors.primary}
                              />
                              <Text
                                style={[
                                  styles.recScoreText,
                                  {
                                    color: theme.colors.primary,
                                    fontFamily: theme.fonts.headingBold,
                                  },
                                ]}
                              >
                                {rec.voteAverage.toFixed(1)}
                              </Text>
                            </View>
                          ) : null}
                        </View>

                        {rec.genres.length > 0 ? (
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.recGenres,
                              {
                                color: theme.colors.textMuted,
                                fontFamily: theme.fonts.body,
                              },
                            ]}
                          >
                            {rec.genres.slice(0, 3).join(' · ')}
                          </Text>
                        ) : null}
                      </View>
                    </View>

                    {/* Why This Fits Box */}
                    <View
                      style={[
                        styles.whyBox,
                        {
                          backgroundColor: theme.colors.primarySoft,
                          borderColor: theme.colors.borderStrong,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.whyText,
                          {
                            color: theme.colors.textSecondary,
                            fontFamily: theme.fonts.body,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color: theme.colors.primary,
                            fontFamily: theme.fonts.headingBold,
                          }}
                        >
                          Why this fits:{' '}
                        </Text>
                        {rec.reason}
                      </Text>
                    </View>

                    {/* Action Buttons */}
                    {saved ? (
                      <View
                        style={[
                          styles.savedBanner,
                          {
                            backgroundColor: theme.colors.surfaceElevated,
                            borderColor: theme.colors.border,
                          },
                        ]}
                      >
                        <Ionicons
                          name="checkmark-circle"
                          size={16}
                          color={theme.colors.primary}
                        />
                        <Text
                          style={[
                            styles.savedBannerText,
                            {
                              color: theme.colors.text,
                              fontFamily: theme.fonts.headingSemiBold,
                            },
                          ]}
                        >
                          {saved.status === 'finished'
                            ? 'Marked as Finished'
                            : saved.status === 'watching'
                              ? 'Currently Watching'
                              : 'Added to Watchlist'}
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.recActions}>
                        <Pressable
                          onPress={() => handleQuickAction(rec, 'watchlist')}
                          disabled={addingWatch || addingSeen}
                          style={[
                            styles.recAddBtn,
                            { backgroundColor: theme.colors.primary },
                          ]}
                        >
                          {addingWatch ? (
                            <ActivityIndicator
                              size="small"
                              color={theme.colors.onPrimary}
                            />
                          ) : (
                            <>
                              <Ionicons
                                name="add"
                                size={17}
                                color={theme.colors.onPrimary}
                              />
                              <Text
                                style={[
                                  styles.recAddText,
                                  {
                                    color: theme.colors.onPrimary,
                                    fontFamily: theme.fonts.headingBold,
                                  },
                                ]}
                              >
                                Watchlist
                              </Text>
                            </>
                          )}
                        </Pressable>

                        <Pressable
                          onPress={() => handleQuickAction(rec, 'finished')}
                          disabled={addingWatch || addingSeen}
                          style={[
                            styles.recSeenBtn,
                            {
                              backgroundColor: theme.colors.surfaceElevated,
                              borderColor: theme.colors.borderStrong,
                            },
                          ]}
                        >
                          {addingSeen ? (
                            <ActivityIndicator
                              size="small"
                              color={theme.colors.text}
                            />
                          ) : (
                            <>
                              <Ionicons
                                name="checkmark"
                                size={16}
                                color={theme.colors.text}
                              />
                              <Text
                                style={[
                                  styles.recSeenText,
                                  {
                                    color: theme.colors.text,
                                    fontFamily: theme.fonts.headingSemiBold,
                                  },
                                ]}
                              >
                                Seen It
                              </Text>
                            </>
                          )}
                        </Pressable>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      </ScrollView>

      <SearchDropdownModal
        visible={searchOpen}
        onClose={() => setSearchOpen(false)}
      />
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
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 14,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandTitle: {
    fontSize: 20,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pad: {
    paddingHorizontal: 16,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pageTitle: {
    fontSize: 28,
    letterSpacing: -0.4,
  },
  pageSubtitle: {
    fontSize: 14,
    marginTop: 4,
    marginBottom: 16,
  },
  controlCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    gap: 16,
  },
  block: {
    gap: 8,
  },
  genreLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  fieldLabel: {
    fontSize: 13,
  },
  moreLink: {
    fontSize: 13,
  },
  genreWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  genreChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 99,
    borderWidth: 1,
  },
  genreChipText: {
    fontSize: 12,
  },
  tasteHint: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  vibeInput: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 14,
  },
  ctaBtn: {
    height: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaText: {
    fontSize: 15,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 14,
  },
  noticeText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
  },
  resultsSection: {
    marginTop: 24,
    gap: 14,
  },
  resultsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  resultsTitle: {
    fontSize: 18,
  },
  shuffleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  shuffleText: {
    fontSize: 13,
  },
  recCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  recTop: {
    flexDirection: 'row',
    gap: 12,
  },
  recPosterWrap: {
    width: 72,
    height: 106,
    borderRadius: 10,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  recPoster: {
    width: '100%',
    height: '100%',
  },
  recInfo: {
    flex: 1,
    gap: 6,
  },
  recTitleLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  recTitle: {
    flex: 1,
    fontSize: 16,
    lineHeight: 21,
  },
  recBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  recBadgeText: {
    fontSize: 10,
    letterSpacing: 0.4,
  },
  recMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  recMetaText: {
    fontSize: 13,
  },
  recScore: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  recScoreText: {
    fontSize: 13,
  },
  recGenres: {
    fontSize: 12,
  },
  whyBox: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  whyText: {
    fontSize: 13,
    lineHeight: 19,
  },
  recActions: {
    flexDirection: 'row',
    gap: 10,
  },
  recAddBtn: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  recAddText: {
    fontSize: 14,
  },
  recSeenBtn: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  recSeenText: {
    fontSize: 14,
  },
  savedBanner: {
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  savedBannerText: {
    fontSize: 13,
  },
});
