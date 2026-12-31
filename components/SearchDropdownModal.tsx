import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLibrary } from '@/context/LibraryContext';
import { useAppTheme } from '@/context/ThemeContext';
import { getPosterUrl, searchTmdb } from '@/services/tmdb';
import { FormatFilter, TmdbSearchResult } from '@/types/media';

interface SearchDropdownModalProps {
  visible: boolean;
  onClose: () => void;
}

export function SearchDropdownModal({
  visible,
  onClose,
}: SearchDropdownModalProps) {
  const { theme } = useAppTheme();
  const {
    tmdbApiKey,
    getItemByKey,
    addFromSearch,
    recentSearches,
    addRecentSearch,
    clearRecentSearches,
  } = useLibrary();

  const [query, setQuery] = useState('');
  const [filterType, setFilterType] = useState<FormatFilter>('any');
  const [results, setResults] = useState<TmdbSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [addingKey, setAddingKey] = useState<string | null>(null);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (visible) {
      const t = setTimeout(() => inputRef.current?.focus(), 140);
      return () => clearTimeout(t);
    } else {
      setQuery('');
      setResults([]);
      setErrorMsg(null);
    }
  }, [visible]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setSearching(false);
      setErrorMsg(null);
      return;
    }

    let cancelled = false;
    setSearching(true);
    setErrorMsg(null);

    const timer = setTimeout(async () => {
      try {
        const res = await searchTmdb(trimmed, tmdbApiKey, filterType);
        if (!cancelled) {
          setResults(res);
          setSearching(false);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Search failed. Check connection.'
          );
          setResults([]);
          setSearching(false);
        }
      }
    }, 320);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, filterType, tmdbApiKey]);

  const handleQuickAdd = async (item: TmdbSearchResult) => {
    const key = `${item.mediaType}_${item.tmdbId}`;
    setAddingKey(key);
    try {
      if (Platform.OS !== 'web') {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      }
      addRecentSearch(item.title);
      await addFromSearch(item, 'watchlist');
    } finally {
      setAddingKey(null);
    }
  };

  const handleOpenDetail = (item: TmdbSearchResult) => {
    addRecentSearch(item.title);
    Keyboard.dismiss();
    onClose();
    router.push({
      pathname: '/title/[type]/[id]',
      params: { type: item.mediaType, id: String(item.tmdbId) },
    });
  };

  const filters: { key: FormatFilter; label: string }[] = [
    { key: 'any', label: 'All' },
    { key: 'movie', label: 'Movies' },
    { key: 'tv', label: 'TV Shows' },
  ];

  return (
    <Modal
      visible={visible}
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <SafeAreaView
        style={[styles.safe, { backgroundColor: theme.colors.canvas }]}
      >
        <View style={styles.container}>
          {/* Focused search bar */}
          <View style={styles.searchRow}>
            <View
              style={[
                styles.inputBox,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.primary,
                },
              ]}
            >
              <Ionicons name="search" size={18} color={theme.colors.primary} />
              <TextInput
                ref={inputRef}
                value={query}
                onChangeText={setQuery}
                placeholder="Search any movie or TV show..."
                placeholderTextColor={theme.colors.textMuted}
                returnKeyType="search"
                autoCorrect={false}
                style={[
                  styles.input,
                  {
                    color: theme.colors.text,
                    fontFamily: theme.fonts.body,
                  },
                ]}
              />
              {query.length > 0 ? (
                <Pressable
                  onPress={() => setQuery('')}
                  hitSlop={10}
                  style={[
                    styles.clearBtn,
                    { backgroundColor: theme.colors.surfaceElevated },
                  ]}
                >
                  <Ionicons
                    name="close"
                    size={14}
                    color={theme.colors.textMuted}
                  />
                </Pressable>
              ) : null}
            </View>

            <Pressable onPress={onClose} hitSlop={8}>
              <Text
                style={[
                  styles.cancelText,
                  {
                    color: theme.colors.primary,
                    fontFamily: theme.fonts.headingSemiBold,
                  },
                ]}
              >
                Cancel
              </Text>
            </Pressable>
          </View>

          {/* Type Filter Pills */}
          <View style={styles.filterRow}>
            {filters.map((f) => {
              const active = filterType === f.key;
              return (
                <Pressable
                  key={f.key}
                  onPress={() => setFilterType(f.key)}
                  style={[
                    styles.filterPill,
                    {
                      backgroundColor: active
                        ? theme.colors.primary
                        : theme.colors.surface,
                      borderColor: active
                        ? theme.colors.primary
                        : theme.colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterPillText,
                      {
                        color: active
                          ? theme.colors.onPrimary
                          : theme.colors.textSecondary,
                        fontFamily: theme.fonts.headingSemiBold,
                      },
                    ]}
                  >
                    {f.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Live Autocomplete Dropdown */}
          {query.trim().length > 0 ? (
            <View
              style={[
                styles.dropdownCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              {searching ? (
                <View style={styles.centerState}>
                  <ActivityIndicator color={theme.colors.primary} />
                  <Text
                    style={[
                      styles.stateText,
                      {
                        color: theme.colors.textMuted,
                        fontFamily: theme.fonts.body,
                      },
                    ]}
                  >
                    Searching online database...
                  </Text>
                </View>
              ) : errorMsg ? (
                <View style={styles.centerState}>
                  <Ionicons
                    name="alert-circle-outline"
                    size={26}
                    color={theme.colors.danger}
                  />
                  <Text
                    style={[
                      styles.stateText,
                      {
                        color: theme.colors.textSecondary,
                        fontFamily: theme.fonts.body,
                      },
                    ]}
                  >
                    {errorMsg}
                  </Text>
                </View>
              ) : results.length === 0 ? (
                <View style={styles.centerState}>
                  <Ionicons
                    name="film-outline"
                    size={26}
                    color={theme.colors.textMuted}
                  />
                  <Text
                    style={[
                      styles.stateText,
                      {
                        color: theme.colors.textMuted,
                        fontFamily: theme.fonts.body,
                      },
                    ]}
                  >
                    No matching movies or TV shows found.
                  </Text>
                </View>
              ) : (
                <FlatList
                  data={results}
                  keyExtractor={(item) => `${item.mediaType}_${item.tmdbId}`}
                  keyboardShouldPersistTaps="handled"
                  ItemSeparatorComponent={() => (
                    <View
                      style={[
                        styles.separator,
                        { backgroundColor: theme.colors.border },
                      ]}
                    />
                  )}
                  renderItem={({ item }) => {
                    const saved = getItemByKey(item.mediaType, item.tmdbId);
                    const key = `${item.mediaType}_${item.tmdbId}`;
                    const isAdding = addingKey === key;
                    const posterUri = getPosterUrl(item.posterPath, 'w185');
                    const isTv = item.mediaType === 'tv';

                    return (
                      <Pressable
                        onPress={() => handleOpenDetail(item)}
                        style={({ pressed }) => [
                          styles.resultRow,
                          { opacity: pressed ? 0.84 : 1 },
                        ]}
                      >
                        <View
                          style={[
                            styles.thumbWrap,
                            { backgroundColor: theme.colors.surfaceElevated },
                          ]}
                        >
                          {posterUri ? (
                            <Image
                              source={{ uri: posterUri }}
                              style={styles.thumb}
                              contentFit="cover"
                            />
                          ) : (
                            <Ionicons
                              name={isTv ? 'tv-outline' : 'film-outline'}
                              size={20}
                              color={theme.colors.textMuted}
                            />
                          )}
                        </View>

                        <View style={styles.resultMeta}>
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.resultTitle,
                              {
                                color: theme.colors.text,
                                fontFamily: theme.fonts.headingSemiBold,
                              },
                            ]}
                          >
                            {item.title}
                          </Text>

                          <View style={styles.metaLine}>
                            {item.releaseYear ? (
                              <Text
                                style={[
                                  styles.metaText,
                                  {
                                    color: theme.colors.textMuted,
                                    fontFamily: theme.fonts.body,
                                  },
                                ]}
                              >
                                {item.releaseYear}
                              </Text>
                            ) : null}

                            <View
                              style={[
                                styles.miniBadge,
                                {
                                  backgroundColor: isTv
                                    ? theme.colors.primarySoft
                                    : theme.colors.surfaceElevated,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.miniBadgeText,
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

                            {item.voteAverage > 0 ? (
                              <View style={styles.scoreRow}>
                                <Ionicons
                                  name="star"
                                  size={12}
                                  color={theme.colors.primary}
                                />
                                <Text
                                  style={[
                                    styles.scoreText,
                                    {
                                      color: theme.colors.primary,
                                      fontFamily: theme.fonts.bodySemiBold,
                                    },
                                  ]}
                                >
                                  {item.voteAverage.toFixed(1)}
                                </Text>
                              </View>
                            ) : null}
                          </View>

                          {item.genres.length > 0 ? (
                            <Text
                              numberOfLines={1}
                              style={[
                                styles.genreLine,
                                {
                                  color: theme.colors.textMuted,
                                  fontFamily: theme.fonts.body,
                                },
                              ]}
                            >
                              {item.genres.slice(0, 3).join(' · ')}
                            </Text>
                          ) : null}
                        </View>

                        {saved ? (
                          <Pressable
                            onPress={() => handleOpenDetail(item)}
                            style={[
                              styles.actionPill,
                              {
                                backgroundColor: theme.colors.surfaceElevated,
                                borderColor: theme.colors.borderStrong,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.actionPillText,
                                {
                                  color: theme.colors.textSecondary,
                                  fontFamily: theme.fonts.headingSemiBold,
                                },
                              ]}
                            >
                              {saved.status === 'finished'
                                ? 'Finished ✓'
                                : saved.status === 'watching'
                                  ? 'Watching'
                                  : 'In List ✓'}
                            </Text>
                          </Pressable>
                        ) : (
                          <Pressable
                            onPress={() => handleQuickAdd(item)}
                            disabled={isAdding}
                            style={[
                              styles.actionPill,
                              {
                                backgroundColor: theme.colors.primary,
                                borderColor: theme.colors.primary,
                              },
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
                                  styles.actionPillText,
                                  {
                                    color: theme.colors.onPrimary,
                                    fontFamily: theme.fonts.headingBold,
                                  },
                                ]}
                              >
                                + Add
                              </Text>
                            )}
                          </Pressable>
                        )}
                      </Pressable>
                    );
                  }}
                />
              )}
            </View>
          ) : (
            /* Recent Searches */
            <View style={styles.recentSection}>
              {recentSearches.length > 0 ? (
                <>
                  <View style={styles.recentHeader}>
                    <Text
                      style={[
                        styles.recentLabel,
                        {
                          color: theme.colors.textMuted,
                          fontFamily: theme.fonts.headingSemiBold,
                        },
                      ]}
                    >
                      RECENT SEARCHES
                    </Text>
                    <Pressable onPress={clearRecentSearches}>
                      <Text
                        style={[
                          styles.clearAllText,
                          {
                            color: theme.colors.textMuted,
                            fontFamily: theme.fonts.body,
                          },
                        ]}
                      >
                        Clear
                      </Text>
                    </Pressable>
                  </View>

                  <View style={styles.recentWrap}>
                    {recentSearches.map((term) => (
                      <Pressable
                        key={term}
                        onPress={() => setQuery(term)}
                        style={[
                          styles.recentChip,
                          {
                            backgroundColor: theme.colors.surface,
                            borderColor: theme.colors.border,
                          },
                        ]}
                      >
                        <Ionicons
                          name="time-outline"
                          size={14}
                          color={theme.colors.textMuted}
                        />
                        <Text
                          style={[
                            styles.recentChipText,
                            {
                              color: theme.colors.textSecondary,
                              fontFamily: theme.fonts.body,
                            },
                          ]}
                        >
                          {term}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </>
              ) : (
                <View style={styles.emptyTip}>
                  <Ionicons
                    name="sparkles-outline"
                    size={28}
                    color={theme.colors.primary}
                  />
                  <Text
                    style={[
                      styles.emptyTipTitle,
                      {
                        color: theme.colors.text,
                        fontFamily: theme.fonts.headingSemiBold,
                      },
                    ]}
                  >
                    Search Any Movie or TV Show
                  </Text>
                  <Text
                    style={[
                      styles.emptyTipBody,
                      {
                        color: theme.colors.textMuted,
                        fontFamily: theme.fonts.body,
                      },
                    ]}
                  >
                    Powered by TMDB — covers Hollywood, international, anime,
                    indie films, and full TV episode lists.
                  </Text>
                </View>
              )}
            </View>
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  container: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'android' ? 42 : 12,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  inputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    gap: 10,
  },
  input: {
    flex: 1,
    fontSize: 15,
  },
  clearBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 15,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
    marginBottom: 14,
  },
  filterPill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 99,
    borderWidth: 1,
  },
  filterPillText: {
    fontSize: 13,
  },
  dropdownCard: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 16,
  },
  centerState: {
    padding: 36,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  stateText: {
    fontSize: 14,
    textAlign: 'center',
  },
  separator: {
    height: 1,
    marginHorizontal: 14,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 12,
  },
  thumbWrap: {
    width: 48,
    height: 70,
    borderRadius: 8,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumb: {
    width: '100%',
    height: '100%',
  },
  resultMeta: {
    flex: 1,
    gap: 4,
  },
  resultTitle: {
    fontSize: 15,
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  metaText: {
    fontSize: 12,
  },
  miniBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  miniBadgeText: {
    fontSize: 10,
    letterSpacing: 0.4,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  scoreText: {
    fontSize: 12,
  },
  genreLine: {
    fontSize: 12,
  },
  actionPill: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 99,
    borderWidth: 1,
    minWidth: 74,
    alignItems: 'center',
  },
  actionPillText: {
    fontSize: 12,
  },
  recentSection: {
    marginTop: 8,
  },
  recentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  recentLabel: {
    fontSize: 12,
    letterSpacing: 0.8,
  },
  clearAllText: {
    fontSize: 13,
  },
  recentWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  recentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 99,
    borderWidth: 1,
  },
  recentChipText: {
    fontSize: 13,
  },
  emptyTip: {
    marginTop: 48,
    alignItems: 'center',
    paddingHorizontal: 28,
    gap: 10,
  },
  emptyTipTitle: {
    fontSize: 16,
  },
  emptyTipBody: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
  },
});
