import { Ionicons } from '@expo/vector-icons';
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
import { ContinueWatchingCard } from '@/components/ContinueWatchingCard';
import { PosterCard } from '@/components/PosterCard';
import { SearchDropdownModal } from '@/components/SearchDropdownModal';
import { StatusPillBar } from '@/components/StatusPillBar';
import { useLibrary } from '@/context/LibraryContext';
import { useAppTheme } from '@/context/ThemeContext';
import { FormatFilter, MediaItem, WatchStatus } from '@/types/media';

type SortOption = 'recent' | 'year' | 'rating' | 'title';

export default function LibraryScreen() {
  const { theme, isDark, toggleTheme } = useAppTheme();
  const {
    items,
    getWatchedForShow,
    getNextEpisodeLabel,
    markNextEpisodeWatched,
  } = useLibrary();

  const [activeStatus, setActiveStatus] = useState<WatchStatus>('watchlist');
  const [typeFilter, setTypeFilter] = useState<FormatFilter>('any');
  const [genreFilter, setGenreFilter] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>('recent');
  const [searchOpen, setSearchOpen] = useState(false);

  const counts = useMemo(() => {
    let watchlist = 0;
    let watching = 0;
    let finished = 0;
    for (const item of items) {
      if (item.status === 'watchlist') watchlist++;
      else if (item.status === 'watching') watching++;
      else finished++;
    }
    return { watchlist, watching, finished };
  }, [items]);

  const activeShows = useMemo(
    () =>
      items.filter(
        (i) => i.mediaType === 'tv' && i.status === 'watching'
      ),
    [items]
  );

  const availableGenres = useMemo(() => {
    const freq = new Map<string, number>();
    for (const item of items) {
      if (item.status !== activeStatus) continue;
      for (const g of item.genres) {
        freq.set(g, (freq.get(g) || 0) + 1);
      }
    }
    return Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([g]) => g);
  }, [items, activeStatus]);

  const filteredItems = useMemo(() => {
    const list = items.filter((item) => {
      if (item.status !== activeStatus) return false;
      if (typeFilter !== 'any' && item.mediaType !== typeFilter) return false;
      if (genreFilter && !item.genres.includes(genreFilter)) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'year') {
        return (b.releaseYear || '').localeCompare(a.releaseYear || '');
      }
      if (sortBy === 'rating') {
        return (
          (b.userRating ?? b.voteAverage) -
          (a.userRating ?? a.voteAverage)
        );
      }
      if (sortBy === 'title') {
        return a.title.localeCompare(b.title);
      }
      return b.updatedAt - a.updatedAt;
    });
  }, [items, activeStatus, typeFilter, genreFilter, sortBy]);

  const openDetail = (item: MediaItem) => {
    router.push({
      pathname: '/title/[type]/[id]',
      params: { type: item.mediaType, id: String(item.tmdbId) },
    });
  };

  const cycleSort = () => {
    const order: SortOption[] = ['recent', 'rating', 'year', 'title'];
    const idx = order.indexOf(sortBy);
    setSortBy(order[(idx + 1) % order.length]);
  };

  const sortLabelMap: Record<SortOption, string> = {
    recent: 'Recent',
    rating: 'Rating',
    year: 'Year',
    title: 'A–Z',
  };

  // Chunk into 2-column rows for clean vertical scrolling inside ScrollView
  const rows = useMemo(() => {
    const pairs: MediaItem[][] = [];
    for (let i = 0; i < filteredItems.length; i += 2) {
      pairs.push(filteredItems.slice(i, i + 2));
    }
    return pairs;
  }, [filteredItems]);

  const sectionTitle =
    activeStatus === 'watchlist'
      ? 'Your Watchlist'
      : activeStatus === 'watching'
        ? 'Currently Watching'
        : 'Finished Titles';

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: theme.colors.canvas }]}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Top App Bar */}
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <Ionicons name="film" size={24} color={theme.colors.primary} />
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

          <View style={styles.headerActions}>
            <Pressable
              onPress={() => setSearchOpen(true)}
              style={[
                styles.iconBtn,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                },
              ]}
              hitSlop={8}
            >
              <Ionicons name="search" size={20} color={theme.colors.text} />
            </Pressable>

            <Pressable
              onPress={toggleTheme}
              style={[
                styles.iconBtn,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                },
              ]}
              hitSlop={8}
            >
              <Ionicons
                name={isDark ? 'sunny-outline' : 'moon-outline'}
                size={20}
                color={theme.colors.primary}
              />
            </Pressable>
          </View>
        </View>

        {/* 3-Segment Status Bar */}
        <View style={styles.sectionPad}>
          <StatusPillBar
            value={activeStatus}
            onChange={(next) => {
              setActiveStatus(next);
              setGenreFilter(null);
            }}
            options={[
              { key: 'watchlist', label: `Watchlist (${counts.watchlist})` },
              { key: 'watching', label: `Watching (${counts.watching})` },
              { key: 'finished', label: `Finished (${counts.finished})` },
            ]}
          />
        </View>

        {/* Type & Genre Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsScroll}
        >
          {(
            [
              { key: 'any', label: 'All' },
              { key: 'movie', label: 'Movies' },
              { key: 'tv', label: 'TV Shows' },
            ] as { key: FormatFilter; label: string }[]
          ).map((f) => {
            const active = typeFilter === f.key && !genreFilter;
            return (
              <Pressable
                key={f.key}
                onPress={() => {
                  setTypeFilter(f.key);
                  setGenreFilter(null);
                }}
                style={[
                  styles.chip,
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
                    styles.chipText,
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

          {availableGenres.map((genre) => {
            const active = genreFilter === genre;
            return (
              <Pressable
                key={genre}
                onPress={() =>
                  setGenreFilter(active ? null : genre)
                }
                style={[
                  styles.chip,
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
                    styles.chipText,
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
        </ScrollView>

        {/* Continue Watching Carousel (TV Shows in progress) */}
        {activeShows.length > 0 && activeStatus !== 'finished' ? (
          <View style={styles.continueSection}>
            <View style={styles.sectionHeaderRow}>
              <Text
                style={[
                  styles.sectionTitle,
                  {
                    color: theme.colors.text,
                    fontFamily: theme.fonts.headingBold,
                  },
                ]}
              >
                Continue Watching
              </Text>
              <Text
                style={[
                  styles.sectionAccent,
                  {
                    color: theme.colors.primary,
                    fontFamily: theme.fonts.headingSemiBold,
                  },
                ]}
              >
                {activeShows.length} Active
              </Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.carouselPad}
            >
              {activeShows.map((show) => {
                const watched = getWatchedForShow(show.id);
                const next = getNextEpisodeLabel(show.id);
                return (
                  <ContinueWatchingCard
                    key={show.id}
                    item={show}
                    watchedCount={watched.length}
                    nextLabel={next.label}
                    onPress={() => openDetail(show)}
                    onQuickAdvance={() => markNextEpisodeWatched(show)}
                  />
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {/* Main Poster Grid Section */}
        <View style={styles.sectionPad}>
          <View style={styles.sectionHeaderRowNoPad}>
            <Text
              style={[
                styles.sectionTitle,
                {
                  color: theme.colors.text,
                  fontFamily: theme.fonts.headingBold,
                },
              ]}
            >
              {genreFilter ? `${sectionTitle} · ${genreFilter}` : sectionTitle}
            </Text>

            <View style={styles.rightMetaRow}>
              <Pressable
                onPress={cycleSort}
                style={[
                  styles.sortBtn,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                  },
                ]}
              >
                <Ionicons
                  name="swap-vertical"
                  size={13}
                  color={theme.colors.primary}
                />
                <Text
                  style={[
                    styles.sortBtnText,
                    {
                      color: theme.colors.textSecondary,
                      fontFamily: theme.fonts.headingMedium,
                    },
                  ]}
                >
                  {sortLabelMap[sortBy]}
                </Text>
              </Pressable>
              <Text
                style={[
                  styles.countLabel,
                  {
                    color: theme.colors.textMuted,
                    fontFamily: theme.fonts.body,
                  },
                ]}
              >
                {filteredItems.length}{' '}
                {filteredItems.length === 1 ? 'Title' : 'Titles'}
              </Text>
            </View>
          </View>

          {filteredItems.length === 0 ? (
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
                  name="film-outline"
                  size={30}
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
                {items.length === 0
                  ? 'Start Your Watch List'
                  : 'Nothing Here Yet'}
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
                {items.length === 0
                  ? 'Search any movie or TV show online to save posters, genres, and track every episode.'
                  : 'Try clearing a filter or search online to add titles to this shelf.'}
              </Text>
              <Pressable
                onPress={() => setSearchOpen(true)}
                style={[
                  styles.primaryCta,
                  { backgroundColor: theme.colors.primary },
                ]}
              >
                <Ionicons
                  name="add"
                  size={18}
                  color={theme.colors.onPrimary}
                />
                <Text
                  style={[
                    styles.primaryCtaText,
                    {
                      color: theme.colors.onPrimary,
                      fontFamily: theme.fonts.headingBold,
                    },
                  ]}
                >
                  Search & Add Title
                </Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.grid}>
              {rows.map((pair, idx) => (
                <View key={idx} style={styles.gridRow}>
                  {pair.map((item) => (
                    <PosterCard
                      key={item.id}
                      item={item}
                      watchedCount={
                        item.mediaType === 'tv'
                          ? getWatchedForShow(item.id).length
                          : 0
                      }
                      onPress={() => openDetail(item)}
                    />
                  ))}
                  {pair.length === 1 ? <View style={{ flex: 1 }} /> : null}
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Floating Quick-Add Button */}
      <Pressable
        onPress={() => setSearchOpen(true)}
        style={({ pressed }) => [
          styles.fab,
          {
            backgroundColor: theme.colors.primary,
            opacity: pressed ? 0.9 : 1,
          },
        ]}
      >
        <Ionicons name="add" size={28} color={theme.colors.onPrimary} />
      </Pressable>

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
    paddingBottom: 170,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandTitle: {
    fontSize: 23,
    letterSpacing: -0.3,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 10,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionPad: {
    paddingHorizontal: 16,
  },
  chipsScroll: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 8,
  },
  chip: {
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 99,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 13,
  },
  continueSection: {
    marginBottom: 20,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  sectionHeaderRowNoPad: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 17,
  },
  sectionAccent: {
    fontSize: 13,
  },
  carouselPad: {
    paddingHorizontal: 16,
  },
  rightMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sortBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
  },
  sortBtnText: {
    fontSize: 12,
  },
  countLabel: {
    fontSize: 12,
  },
  grid: {
    gap: 16,
  },
  gridRow: {
    flexDirection: 'row',
    gap: 14,
  },
  emptyCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 28,
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 18,
  },
  emptyDesc: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 6,
  },
  primaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 99,
  },
  primaryCtaText: {
    fontSize: 14,
  },
  fab: {
    position: 'absolute',
    right: 18,
    bottom: 98,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
});
