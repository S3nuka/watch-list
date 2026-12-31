import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import * as cloudSync from '@/services/cloudSync';
import * as db from '@/services/database';
import {
  registerSupabaseAutoRefresh,
  supabase,
} from '@/services/supabase';
import { getMediaDetails, getSeasonEpisodes } from '@/services/tmdb';
import { migrateLegacyRating, normalizeRating } from '@/utils/rating';
import {
  LibraryBackup,
  MediaItem,
  MediaType,
  TmdbSearchResult,
  TmdbSeasonSummary,
  WatchedEpisode,
  WatchStatus,
} from '@/types/media';

const TMDB_KEY_STORAGE = '@watchlist_tmdb_key';
const GEMINI_KEY_STORAGE = '@watchlist_gemini_key';
const RECENT_SEARCHES_KEY = '@watchlist_recent_searches';
const LAST_SYNCED_KEY = '@watchlist_last_synced_at';

const DEFAULT_TMDB_KEY = process.env.EXPO_PUBLIC_TMDB_API_KEY || '';
const DEFAULT_GEMINI_KEY = process.env.EXPO_PUBLIC_GEMINI_API_KEY || '';

function seasonsToCounts(seasons: TmdbSeasonSummary[]): Record<number, number> {
  const counts: Record<number, number> = {};
  for (const s of seasons) {
    if (s.seasonNumber >= 1 && s.episodeCount > 0) {
      counts[s.seasonNumber] = s.episodeCount;
    }
  }
  return counts;
}

export interface RatingPromptState {
  item: MediaItem;
  reason: 'finished' | 'edit';
}

export interface CloudUser {
  id: string;
  email: string | null;
}

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

interface LibraryContextValue {
  items: MediaItem[];
  watchedEpisodes: WatchedEpisode[];
  loading: boolean;
  tmdbApiKey: string;
  geminiApiKey: string;
  recentSearches: string[];
  cloudUser: CloudUser | null;
  syncStatus: CloudSyncStatus;
  lastSyncedAt: number | null;
  syncError: string | null;
  signInCloud: (email: string, password: string) => Promise<void>;
  signUpCloud: (
    email: string,
    password: string
  ) => Promise<{ needsEmailConfirmation: boolean }>;
  signOutCloud: () => Promise<void>;
  syncNow: () => Promise<void>;
  finishPromptItem: MediaItem | null;
  dismissFinishPrompt: () => void;
  confirmMoveToFinished: () => Promise<void>;
  ratingPrompt: RatingPromptState | null;
  openRatingPrompt: (item: MediaItem, reason?: 'finished' | 'edit') => void;
  dismissRatingPrompt: () => void;
  getItemByKey: (mediaType: MediaType, tmdbId: number) => MediaItem | undefined;
  getWatchedForShow: (mediaId: string) => WatchedEpisode[];
  isEpisodeWatched: (
    mediaId: string,
    seasonNumber: number,
    episodeNumber: number
  ) => boolean;
  getNextEpisodeLabel: (mediaId: string) => {
    seasonNumber: number;
    episodeNumber: number;
    label: string;
    allWatched: boolean;
  };
  addFromSearch: (
    result: TmdbSearchResult,
    status?: WatchStatus
  ) => Promise<MediaItem>;
  updateItemStatus: (id: string, status: WatchStatus) => Promise<void>;
  updateItemRating: (id: string, rating: number | null) => Promise<void>;
  updateItemNotes: (id: string, notes: string) => Promise<void>;
  syncShowTotals: (
    id: string,
    totals: {
      totalSeasons: number | null;
      totalEpisodes: number | null;
      seasonCounts?: Record<number, number>;
      runtime?: number | null;
      genres?: string[];
      overview?: string;
    }
  ) => Promise<void>;
  removeItem: (id: string) => Promise<void>;
  toggleEpisode: (
    mediaId: string,
    seasonNumber: number,
    episodeNumber: number,
    totalEpisodesOverride?: number | null,
    itemOverride?: MediaItem
  ) => Promise<void>;
  markNextEpisodeWatched: (item: MediaItem) => Promise<void>;
  markSeasonWatched: (
    mediaId: string,
    seasonNumber: number,
    episodeNumbers: number[],
    watched: boolean,
    totalEpisodesOverride?: number | null,
    itemOverride?: MediaItem
  ) => Promise<void>;
  setApiKeys: (keys: { tmdbApiKey?: string; geminiApiKey?: string }) => Promise<void>;
  addRecentSearch: (query: string) => void;
  clearRecentSearches: () => void;
  exportBackupJson: () => string;
  importBackupJson: (jsonText: string) => Promise<number>;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

export function LibraryProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [watchedEpisodes, setWatchedEpisodes] = useState<WatchedEpisode[]>([]);
  const [loading, setLoading] = useState(true);
  const [tmdbApiKey, setTmdbApiKey] = useState(DEFAULT_TMDB_KEY);
  const [geminiApiKey, setGeminiApiKey] = useState(DEFAULT_GEMINI_KEY);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [finishPromptItem, setFinishPromptItem] = useState<MediaItem | null>(
    null
  );
  const [ratingPrompt, setRatingPrompt] = useState<RatingPromptState | null>(
    null
  );
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(null);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const itemsRef = useRef<MediaItem[]>([]);
  const watchedEpisodesRef = useRef<WatchedEpisode[]>([]);
  const cloudUserRef = useRef<CloudUser | null>(null);
  const syncingRef = useRef(false);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    watchedEpisodesRef.current = watchedEpisodes;
  }, [watchedEpisodes]);

  useEffect(() => {
    cloudUserRef.current = cloudUser;
  }, [cloudUser]);

  const markSyncedNow = useCallback(() => {
    const now = Date.now();
    setLastSyncedAt(now);
    setSyncStatus('synced');
    setSyncError(null);
    AsyncStorage.setItem(LAST_SYNCED_KEY, String(now)).catch(() => {});
  }, []);

  const runBackgroundPush = useCallback(
    (task: (userId: string) => Promise<void>) => {
      const uid = cloudUserRef.current?.id;
      if (!uid) return;
      task(uid)
        .then(() => {
          markSyncedNow();
        })
        .catch(() => {
          setSyncStatus('offline');
        });
    },
    [markSyncedNow]
  );

  const performCloudSync = useCallback(
    async (userIdOverride?: string) => {
      const uid = userIdOverride ?? cloudUserRef.current?.id;
      if (!uid || syncingRef.current) return;
      syncingRef.current = true;
      setSyncStatus('syncing');
      setSyncError(null);
      try {
        const merged = await cloudSync.syncLibraryWithCloud(
          uid,
          itemsRef.current,
          watchedEpisodesRef.current
        );
        await db.replaceLibraryFromBackup({
          version: 2,
          exportedAt: new Date().toISOString(),
          items: merged.items,
          watchedEpisodes: merged.watchedEpisodes,
        });
        itemsRef.current = merged.items;
        watchedEpisodesRef.current = merged.watchedEpisodes;
        setItems(merged.items);
        setWatchedEpisodes(merged.watchedEpisodes);
        markSyncedNow();
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Cloud sync unavailable.';
        setSyncError(msg);
        setSyncStatus('error');
      } finally {
        syncingRef.current = false;
      }
    },
    [markSyncedNow]
  );

  const signInCloud = useCallback(async (email: string, password: string) => {
    if (!supabase) {
      throw new Error(
        'Cloud sync is not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY to .env.'
      );
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) throw error;
    if (data.user) {
      const nextUser: CloudUser = {
        id: data.user.id,
        email: data.user.email ?? null,
      };
      cloudUserRef.current = nextUser;
      setCloudUser(nextUser);
    }
  }, []);

  const signUpCloud = useCallback(async (email: string, password: string) => {
    if (!supabase) {
      throw new Error(
        'Cloud sync is not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY to .env.'
      );
    }
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
    });
    if (error) throw error;
    if (data.session?.user) {
      const nextUser: CloudUser = {
        id: data.session.user.id,
        email: data.session.user.email ?? null,
      };
      cloudUserRef.current = nextUser;
      setCloudUser(nextUser);
      return { needsEmailConfirmation: false };
    }
    return { needsEmailConfirmation: true };
  }, []);

  const signOutCloud = useCallback(async () => {
    if (supabase) {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    }
    cloudUserRef.current = null;
    setCloudUser(null);
    setSyncStatus('idle');
    setSyncError(null);
  }, []);

  const syncNow = useCallback(async () => {
    await performCloudSync();
  }, [performCloudSync]);

  const openRatingPrompt = useCallback(
    (item: MediaItem, reason: 'finished' | 'edit' = 'edit') => {
      setRatingPrompt({ item, reason });
    },
    []
  );

  const dismissRatingPrompt = useCallback(() => {
    setRatingPrompt(null);
  }, []);

  // Register Supabase auth listener + foreground auto-sync
  useEffect(() => {
    if (!supabase) return;
    registerSupabaseAutoRefresh();
    let active = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        const user = data.session?.user;
        if (user) {
          const nextUser: CloudUser = {
            id: user.id,
            email: user.email ?? null,
          };
          cloudUserRef.current = nextUser;
          setCloudUser(nextUser);
        }
      })
      .catch(() => {});

    const { data: authSub } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (!active) return;
        const user = session?.user;
        if (user) {
          const nextUser: CloudUser = {
            id: user.id,
            email: user.email ?? null,
          };
          cloudUserRef.current = nextUser;
          setCloudUser(nextUser);
        } else {
          cloudUserRef.current = null;
          setCloudUser(null);
          setSyncStatus('idle');
          setSyncError(null);
        }
      }
    );

    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && cloudUserRef.current?.id) {
        performCloudSync(cloudUserRef.current.id).catch(() => {});
      }
    });

    return () => {
      active = false;
      authSub.subscription.unsubscribe();
      appStateSub.remove();
    };
  }, [performCloudSync]);

  // Run automatic two-way merge once local library is loaded and user is signed in
  useEffect(() => {
    if (!loading && cloudUser?.id) {
      performCloudSync(cloudUser.id).catch(() => {});
    }
  }, [loading, cloudUser?.id, performCloudSync]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [data, savedTmdb, savedGemini, savedRecent, savedLastSync] =
          await Promise.all([
            db.loadLibrary(),
            AsyncStorage.getItem(TMDB_KEY_STORAGE),
            AsyncStorage.getItem(GEMINI_KEY_STORAGE),
            AsyncStorage.getItem(RECENT_SEARCHES_KEY),
            AsyncStorage.getItem(LAST_SYNCED_KEY),
          ]);
        if (!mounted) return;
        const activeTmdbKey = savedTmdb || DEFAULT_TMDB_KEY;
        itemsRef.current = data.items;
        watchedEpisodesRef.current = data.watchedEpisodes;
        setItems(data.items);
        setWatchedEpisodes(data.watchedEpisodes);
        if (savedTmdb) setTmdbApiKey(savedTmdb);
        if (savedGemini) setGeminiApiKey(savedGemini);
        if (savedRecent) {
          const parsed = JSON.parse(savedRecent);
          if (Array.isArray(parsed)) setRecentSearches(parsed);
        }
        if (savedLastSync) {
          const ts = Number(savedLastSync);
          if (!Number.isNaN(ts)) setLastSyncedAt(ts);
        }

        // Backfill seasonCounts for any previously saved TV shows so S1->S2 rollover is accurate immediately
        if (activeTmdbKey) {
          const tvNeedingCounts = data.items.filter(
            (i) =>
              i.mediaType === 'tv' &&
              (!i.seasonCounts || Object.keys(i.seasonCounts).length === 0)
          );
          for (const show of tvNeedingCounts) {
            try {
              const details = await getMediaDetails(
                'tv',
                show.tmdbId,
                activeTmdbKey
              );
              const counts = seasonsToCounts(details.seasons);
              const totalFromSeasons = Object.values(counts).reduce(
                (a, b) => a + b,
                0
              );
              const updated: MediaItem = {
                ...show,
                seasonCounts: counts,
                totalSeasons: details.totalSeasons ?? Object.keys(counts).length,
                totalEpisodes: totalFromSeasons || details.totalEpisodes,
              };
              await db.upsertMediaItem(updated);
              if (mounted) {
                setItems((prev) =>
                  prev.map((it) => (it.id === updated.id ? updated : it))
                );
              }
            } catch {
              // Ignore offline backfill errors
            }
          }
        }
      } catch {
        // Keep defaults on error
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const itemMap = useMemo(() => {
    const map = new Map<string, MediaItem>();
    for (const item of items) map.set(item.id, item);
    return map;
  }, [items]);

  const getItemByKey = useCallback(
    (mediaType: MediaType, tmdbId: number) =>
      itemMap.get(`${mediaType}_${tmdbId}`),
    [itemMap]
  );

  const getWatchedForShow = useCallback(
    (mediaId: string) => watchedEpisodes.filter((e) => e.mediaId === mediaId),
    [watchedEpisodes]
  );

  const isEpisodeWatched = useCallback(
    (mediaId: string, seasonNumber: number, episodeNumber: number) =>
      watchedEpisodes.some(
        (e) =>
          e.mediaId === mediaId &&
          e.seasonNumber === seasonNumber &&
          e.episodeNumber === episodeNumber
      ),
    [watchedEpisodes]
  );

  const getNextEpisodeLabel = useCallback(
    (mediaId: string) => {
      const item = itemMap.get(mediaId);
      const eps = watchedEpisodes.filter((e) => e.mediaId === mediaId);
      const watchedSet = new Set(
        eps.map((e) => `${e.seasonNumber}_${e.episodeNumber}`)
      );

      const counts = item?.seasonCounts;
      const seasonNums = counts
        ? Object.keys(counts)
            .map(Number)
            .filter((n) => n >= 1 && (counts[n] ?? 0) > 0)
            .sort((a, b) => a - b)
        : [];

      // Accurate season-aware walk: rolls cleanly from S1·E17 -> S2·E1
      if (seasonNums.length > 0 && counts) {
        for (const s of seasonNums) {
          const epTotal = counts[s];
          for (let ep = 1; ep <= epTotal; ep++) {
            if (!watchedSet.has(`${s}_${ep}`)) {
              return {
                seasonNumber: s,
                episodeNumber: ep,
                label: `S${s} · E${ep}`,
                allWatched: false,
              };
            }
          }
        }
        const lastSeason = seasonNums[seasonNums.length - 1];
        return {
          seasonNumber: lastSeason,
          episodeNumber: counts[lastSeason],
          label: 'All Watched ✓',
          allWatched: true,
        };
      }

      // Fallback if offline and seasonCounts haven't been fetched yet
      if (eps.length === 0) {
        return {
          seasonNumber: 1,
          episodeNumber: 1,
          label: 'S1 · E1',
          allWatched: false,
        };
      }
      const sorted = [...eps].sort((a, b) =>
        a.seasonNumber !== b.seasonNumber
          ? a.seasonNumber - b.seasonNumber
          : a.episodeNumber - b.episodeNumber
      );
      const last = sorted[sorted.length - 1];
      const nextEp = last.episodeNumber + 1;
      return {
        seasonNumber: last.seasonNumber,
        episodeNumber: nextEp,
        label: `S${last.seasonNumber} · E${nextEp}`,
        allWatched: false,
      };
    },
    [itemMap, watchedEpisodes]
  );

  const addFromSearch = useCallback(
    async (
      result: TmdbSearchResult,
      status: WatchStatus = 'watchlist'
    ): Promise<MediaItem> => {
      const id = `${result.mediaType}_${result.tmdbId}`;
      const existing = itemMap.get(id);
      const now = Date.now();

      // Movies don't use 'watching'
      const normalizedStatus: WatchStatus =
        result.mediaType === 'movie' && status === 'watching'
          ? 'watchlist'
          : status;

      let totalSeasons: number | null = existing?.totalSeasons ?? null;
      let totalEpisodes: number | null = existing?.totalEpisodes ?? null;
      let seasonCounts: Record<number, number> = existing?.seasonCounts ?? {};
      let runtime: number | null = existing?.runtime ?? null;
      let genres = result.genres;
      let overview = result.overview;

      if (tmdbApiKey) {
        try {
          const details = await getMediaDetails(
            result.mediaType,
            result.tmdbId,
            tmdbApiKey
          );
          totalSeasons = details.totalSeasons;
          runtime = details.runtime;
          if (result.mediaType === 'tv') {
            seasonCounts = seasonsToCounts(details.seasons);
            const sumEps = Object.values(seasonCounts).reduce(
              (a, b) => a + b,
              0
            );
            totalEpisodes = sumEps || details.totalEpisodes;
          }
          if (details.genres.length > 0) genres = details.genres;
          if (details.overview) overview = details.overview;
        } catch {
          // Proceed cleanly with search metadata
        }
      }

      const item: MediaItem = {
        id,
        tmdbId: result.tmdbId,
        mediaType: result.mediaType,
        title: result.title,
        overview,
        posterPath: result.posterPath,
        backdropPath: result.backdropPath,
        releaseYear: result.releaseYear,
        voteAverage: result.voteAverage,
        genres,
        runtime,
        totalSeasons,
        totalEpisodes,
        seasonCounts,
        status: normalizedStatus,
        userRating: existing?.userRating ?? null,
        notes: existing?.notes ?? '',
        addedAt: existing?.addedAt ?? now,
        updatedAt: now,
        finishedAt:
          normalizedStatus === 'finished' ? (existing?.finishedAt ?? now) : null,
      };

      await db.upsertMediaItem(item);
      setItems((prev) => [item, ...prev.filter((i) => i.id !== id)]);

      let allEps: WatchedEpisode[] = [];
      if (
        result.mediaType === 'tv' &&
        normalizedStatus === 'finished' &&
        Object.keys(seasonCounts).length > 0
      ) {
        allEps = await db.setAllShowEpisodesWatched(id, seasonCounts);
        setWatchedEpisodes((prev) => [
          ...prev.filter((e) => e.mediaId !== id),
          ...allEps,
        ]);
      }

      runBackgroundPush(async (uid) => {
        await cloudSync.pushMediaItemToCloud(uid, item);
        if (allEps.length > 0) {
          await cloudSync.pushAllShowEpisodesToCloud(uid, allEps);
        }
      });

      if (
        normalizedStatus === 'finished' &&
        existing?.status !== 'finished' &&
        item.userRating === null
      ) {
        setRatingPrompt({ item, reason: 'finished' });
      }

      return item;
    },
    [itemMap, tmdbApiKey, runBackgroundPush]
  );

  const updateItemStatus = useCallback(
    async (id: string, status: WatchStatus) => {
      const target = itemMap.get(id);
      if (!target) return;
      const normalizedStatus: WatchStatus =
        target.mediaType === 'movie' && status === 'watching'
          ? 'watchlist'
          : status;
      const now = Date.now();

      let seasonCounts = target.seasonCounts ?? {};
      let totalSeasons = target.totalSeasons;
      let totalEpisodes = target.totalEpisodes;

      // If marking a TV show as Finished, ensure we have season counts and tick all episodes
      if (target.mediaType === 'tv' && normalizedStatus === 'finished') {
        if (Object.keys(seasonCounts).length === 0 && tmdbApiKey) {
          try {
            const details = await getMediaDetails(
              'tv',
              target.tmdbId,
              tmdbApiKey
            );
            seasonCounts = seasonsToCounts(details.seasons);
            totalSeasons = details.totalSeasons ?? Object.keys(seasonCounts).length;
            const sumEps = Object.values(seasonCounts).reduce(
              (a, b) => a + b,
              0
            );
            totalEpisodes = sumEps || details.totalEpisodes;
          } catch {
            // Proceed offline
          }
        }
      }

      const updated: MediaItem = {
        ...target,
        seasonCounts,
        totalSeasons,
        totalEpisodes,
        status: normalizedStatus,
        updatedAt: now,
        finishedAt:
          normalizedStatus === 'finished' ? (target.finishedAt ?? now) : null,
      };
      await db.upsertMediaItem(updated);
      setItems((prev) => prev.map((i) => (i.id === id ? updated : i)));

      let allEps: WatchedEpisode[] = [];
      if (
        target.mediaType === 'tv' &&
        normalizedStatus === 'finished' &&
        Object.keys(seasonCounts).length > 0
      ) {
        allEps = await db.setAllShowEpisodesWatched(id, seasonCounts);
        setWatchedEpisodes((prev) => [
          ...prev.filter((e) => e.mediaId !== id),
          ...allEps,
        ]);
      }

      runBackgroundPush(async (uid) => {
        await cloudSync.pushMediaItemToCloud(uid, updated);
        if (allEps.length > 0) {
          await cloudSync.pushAllShowEpisodesToCloud(uid, allEps);
        }
      });

      if (
        normalizedStatus === 'finished' &&
        target.status !== 'finished' &&
        updated.userRating === null
      ) {
        setRatingPrompt({ item: updated, reason: 'finished' });
      }
    },
    [itemMap, tmdbApiKey, runBackgroundPush]
  );

  const dismissFinishPrompt = useCallback(() => {
    setFinishPromptItem(null);
  }, []);

  const confirmMoveToFinished = useCallback(async () => {
    if (!finishPromptItem) return;
    const targetId = finishPromptItem.id;
    setFinishPromptItem(null);
    // Slight delay lets MoveToFinishedModal close cleanly before RatingSheetModal slides up
    setTimeout(() => {
      updateItemStatus(targetId, 'finished').catch(() => {});
    }, 180);
  }, [finishPromptItem, updateItemStatus]);

  const updateItemRating = useCallback(
    async (id: string, rating: number | null) => {
      const target = itemMap.get(id);
      if (!target) return;
      const updated: MediaItem = {
        ...target,
        userRating: normalizeRating(rating),
        updatedAt: Date.now(),
      };
      await db.upsertMediaItem(updated);
      setItems((prev) => prev.map((i) => (i.id === id ? updated : i)));
      runBackgroundPush((uid) => cloudSync.pushMediaItemToCloud(uid, updated));
    },
    [itemMap, runBackgroundPush]
  );

  const updateItemNotes = useCallback(
    async (id: string, notes: string) => {
      const target = itemMap.get(id);
      if (!target) return;
      const updated: MediaItem = {
        ...target,
        notes,
        updatedAt: Date.now(),
      };
      await db.upsertMediaItem(updated);
      setItems((prev) => prev.map((i) => (i.id === id ? updated : i)));
      runBackgroundPush((uid) => cloudSync.pushMediaItemToCloud(uid, updated));
    },
    [itemMap, runBackgroundPush]
  );

  const syncShowTotals = useCallback(
    async (
      id: string,
      totals: {
        totalSeasons: number | null;
        totalEpisodes: number | null;
        seasonCounts?: Record<number, number>;
        runtime?: number | null;
        genres?: string[];
        overview?: string;
      }
    ) => {
      const target = itemMap.get(id);
      if (!target) return;

      const nextSeasonCounts =
        totals.seasonCounts && Object.keys(totals.seasonCounts).length > 0
          ? totals.seasonCounts
          : target.seasonCounts;

      const sumFromCounts = nextSeasonCounts
        ? Object.values(nextSeasonCounts).reduce((a, b) => a + b, 0)
        : 0;
      const nextTotalEpisodes = sumFromCounts || totals.totalEpisodes;

      const changed =
        target.totalSeasons !== totals.totalSeasons ||
        target.totalEpisodes !== nextTotalEpisodes ||
        JSON.stringify(target.seasonCounts ?? {}) !==
          JSON.stringify(nextSeasonCounts ?? {}) ||
        (totals.runtime !== undefined && target.runtime !== totals.runtime);

      if (!changed) return;

      const updated: MediaItem = {
        ...target,
        totalSeasons: totals.totalSeasons,
        totalEpisodes: nextTotalEpisodes,
        seasonCounts: nextSeasonCounts,
        runtime: totals.runtime ?? target.runtime,
        genres:
          totals.genres && totals.genres.length > 0
            ? totals.genres
            : target.genres,
        overview: totals.overview || target.overview,
      };
      await db.upsertMediaItem(updated);
      setItems((prev) => prev.map((i) => (i.id === id ? updated : i)));
      runBackgroundPush((uid) => cloudSync.pushMediaItemToCloud(uid, updated));
    },
    [itemMap, runBackgroundPush]
  );

  const removeItem = useCallback(
    async (id: string) => {
      await db.deleteMediaItem(id);
      setItems((prev) => prev.filter((i) => i.id !== id));
      setWatchedEpisodes((prev) => prev.filter((e) => e.mediaId !== id));
      runBackgroundPush((uid) => cloudSync.deleteMediaItemFromCloud(uid, id));
    },
    [runBackgroundPush]
  );

  const maybePromptFinished = useCallback(
    (
      item: MediaItem | undefined,
      nextWatchedCount: number,
      totalOverride?: number | null
    ) => {
      if (!item || item.mediaType !== 'tv') return;
      const seasonSum = item.seasonCounts
        ? Object.values(item.seasonCounts).reduce((a, b) => a + b, 0)
        : 0;
      const effectiveTotal =
        totalOverride ?? (seasonSum > 0 ? seasonSum : item.totalEpisodes ?? 0);

      if (
        effectiveTotal > 0 &&
        nextWatchedCount >= effectiveTotal &&
        item.status !== 'finished'
      ) {
        setFinishPromptItem(item);
      }
    },
    []
  );

  const toggleEpisode = useCallback(
    async (
      mediaId: string,
      seasonNumber: number,
      episodeNumber: number,
      totalEpisodesOverride?: number | null,
      itemOverride?: MediaItem
    ) => {
      const currentlyWatched = watchedEpisodes.some(
        (e) =>
          e.mediaId === mediaId &&
          e.seasonNumber === seasonNumber &&
          e.episodeNumber === episodeNumber
      );
      const nextWatched = !currentlyWatched;
      await db.setEpisodeWatched(
        mediaId,
        seasonNumber,
        episodeNumber,
        nextWatched
      );

      const filtered = watchedEpisodes.filter(
        (e) =>
          !(
            e.mediaId === mediaId &&
            e.seasonNumber === seasonNumber &&
            e.episodeNumber === episodeNumber
          )
      );
      const now = Date.now();
      const updatedList = nextWatched
        ? [
            ...filtered,
            {
              mediaId,
              seasonNumber,
              episodeNumber,
              watchedAt: now,
            },
          ]
        : filtered;
      const nextCount = updatedList.filter((e) => e.mediaId === mediaId).length;
      setWatchedEpisodes(updatedList);

      const item = itemOverride ?? itemMap.get(mediaId);
      runBackgroundPush(async (uid) => {
        if (item) {
          await cloudSync.pushMediaItemToCloud(uid, item);
        }
        await cloudSync.pushEpisodeStateToCloud(
          uid,
          mediaId,
          seasonNumber,
          episodeNumber,
          nextWatched,
          now
        );
      });

      if (item && nextWatched) {
        if (item.status === 'watchlist') {
          await updateItemStatus(mediaId, 'watching');
        }
        maybePromptFinished(item, nextCount, totalEpisodesOverride);
      }
    },
    [
      watchedEpisodes,
      itemMap,
      updateItemStatus,
      maybePromptFinished,
      runBackgroundPush,
    ]
  );

  const markNextEpisodeWatched = useCallback(
    async (item: MediaItem) => {
      // First try season-aware local calculation if we already have seasonCounts
      if (item.seasonCounts && Object.keys(item.seasonCounts).length > 0) {
        const next = getNextEpisodeLabel(item.id);
        if (next.allWatched) {
          if (item.status !== 'finished') setFinishPromptItem(item);
          return;
        }
        await toggleEpisode(item.id, next.seasonNumber, next.episodeNumber);
        return;
      }

      // Otherwise fetch from TMDB, sync seasonCounts, and mark the exact next unwatched episode
      const watchedSet = new Set(
        watchedEpisodes
          .filter((e) => e.mediaId === item.id)
          .map((e) => `${e.seasonNumber}_${e.episodeNumber}`)
      );

      if (tmdbApiKey) {
        try {
          const details = await getMediaDetails('tv', item.tmdbId, tmdbApiKey);
          const counts = seasonsToCounts(details.seasons);
          const totalSum = Object.values(counts).reduce((a, b) => a + b, 0);
          await syncShowTotals(item.id, {
            totalSeasons: details.totalSeasons,
            totalEpisodes: totalSum || details.totalEpisodes,
            seasonCounts: counts,
          });
          for (const season of details.seasons) {
            const eps = await getSeasonEpisodes(
              item.tmdbId,
              season.seasonNumber,
              tmdbApiKey
            );
            for (const ep of eps) {
              if (!watchedSet.has(`${season.seasonNumber}_${ep.episodeNumber}`)) {
                await toggleEpisode(
                  item.id,
                  season.seasonNumber,
                  ep.episodeNumber,
                  totalSum || details.totalEpisodes
                );
                return;
              }
            }
          }
          if (item.status !== 'finished') setFinishPromptItem(item);
          return;
        } catch {
          // Fall through to local increment
        }
      }

      const next = getNextEpisodeLabel(item.id);
      await toggleEpisode(item.id, next.seasonNumber, next.episodeNumber);
    },
    [
      watchedEpisodes,
      tmdbApiKey,
      toggleEpisode,
      getNextEpisodeLabel,
      syncShowTotals,
    ]
  );

  const markSeasonWatched = useCallback(
    async (
      mediaId: string,
      seasonNumber: number,
      episodeNumbers: number[],
      watched: boolean,
      totalEpisodesOverride?: number | null,
      itemOverride?: MediaItem
    ) => {
      await db.setSeasonEpisodesWatched(
        mediaId,
        seasonNumber,
        episodeNumbers,
        watched
      );
      const epSet = new Set(episodeNumbers);
      const filtered = watchedEpisodes.filter(
        (e) =>
          !(
            e.mediaId === mediaId &&
            e.seasonNumber === seasonNumber &&
            epSet.has(e.episodeNumber)
          )
      );
      const now = Date.now();
      const additions: WatchedEpisode[] = watched
        ? episodeNumbers.map((ep) => ({
            mediaId,
            seasonNumber,
            episodeNumber: ep,
            watchedAt: now,
          }))
        : [];
      const updatedList = [...filtered, ...additions];
      const nextCount = updatedList.filter((e) => e.mediaId === mediaId).length;
      setWatchedEpisodes(updatedList);

      const item = itemOverride ?? itemMap.get(mediaId);
      runBackgroundPush(async (uid) => {
        if (item) {
          await cloudSync.pushMediaItemToCloud(uid, item);
        }
        await cloudSync.pushSeasonEpisodesToCloud(
          uid,
          mediaId,
          seasonNumber,
          episodeNumbers,
          watched,
          now
        );
      });

      if (item && watched) {
        if (item.status === 'watchlist') {
          await updateItemStatus(mediaId, 'watching');
        }
        maybePromptFinished(item, nextCount, totalEpisodesOverride);
      }
    },
    [
      watchedEpisodes,
      itemMap,
      updateItemStatus,
      maybePromptFinished,
      runBackgroundPush,
    ]
  );

  const setApiKeys = useCallback(
    async (keys: { tmdbApiKey?: string; geminiApiKey?: string }) => {
      if (keys.tmdbApiKey !== undefined) {
        const cleaned = keys.tmdbApiKey.trim();
        setTmdbApiKey(cleaned);
        await AsyncStorage.setItem(TMDB_KEY_STORAGE, cleaned);
      }
      if (keys.geminiApiKey !== undefined) {
        const cleaned = keys.geminiApiKey.trim();
        setGeminiApiKey(cleaned);
        await AsyncStorage.setItem(GEMINI_KEY_STORAGE, cleaned);
      }
    },
    []
  );

  const addRecentSearch = useCallback((query: string) => {
    const cleaned = query.trim();
    if (!cleaned) return;
    setRecentSearches((prev) => {
      const next = [
        cleaned,
        ...prev.filter((q) => q.toLowerCase() !== cleaned.toLowerCase()),
      ].slice(0, 8);
      AsyncStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next)).catch(
        () => {}
      );
      return next;
    });
  }, []);

  const clearRecentSearches = useCallback(() => {
    setRecentSearches([]);
    AsyncStorage.removeItem(RECENT_SEARCHES_KEY).catch(() => {});
  }, []);

  const exportBackupJson = useCallback(() => {
    const backup: LibraryBackup = {
      version: 2,
      exportedAt: new Date().toISOString(),
      items,
      watchedEpisodes,
    };
    return JSON.stringify(backup, null, 2);
  }, [items, watchedEpisodes]);

  const importBackupJson = useCallback(async (jsonText: string) => {
    const parsed = JSON.parse(jsonText) as LibraryBackup;
    if (
      !parsed ||
      !Array.isArray(parsed.items) ||
      !Array.isArray(parsed.watchedEpisodes)
    ) {
      throw new Error('Invalid Watch List backup JSON format.');
    }
    const normalizedItems: MediaItem[] = parsed.items.map((item) => ({
      ...item,
      userRating:
        parsed.version === 1
          ? migrateLegacyRating(item.userRating)
          : normalizeRating(item.userRating),
    }));
    await db.replaceLibraryFromBackup({
      ...parsed,
      version: 2,
      items: normalizedItems,
    });
    setItems(normalizedItems);
    setWatchedEpisodes(parsed.watchedEpisodes);
    runBackgroundPush((uid) =>
      cloudSync.replaceCloudLibrary(uid, normalizedItems, parsed.watchedEpisodes)
    );
    return normalizedItems.length;
  }, [runBackgroundPush]);

  const value = useMemo<LibraryContextValue>(
    () => ({
      items,
      watchedEpisodes,
      loading,
      tmdbApiKey,
      geminiApiKey,
      recentSearches,
      cloudUser,
      syncStatus,
      lastSyncedAt,
      syncError,
      signInCloud,
      signUpCloud,
      signOutCloud,
      syncNow,
      finishPromptItem,
      dismissFinishPrompt,
      confirmMoveToFinished,
      ratingPrompt,
      openRatingPrompt,
      dismissRatingPrompt,
      getItemByKey,
      getWatchedForShow,
      isEpisodeWatched,
      getNextEpisodeLabel,
      addFromSearch,
      updateItemStatus,
      updateItemRating,
      updateItemNotes,
      syncShowTotals,
      removeItem,
      toggleEpisode,
      markNextEpisodeWatched,
      markSeasonWatched,
      setApiKeys,
      addRecentSearch,
      clearRecentSearches,
      exportBackupJson,
      importBackupJson,
    }),
    [
      items,
      watchedEpisodes,
      loading,
      tmdbApiKey,
      geminiApiKey,
      recentSearches,
      cloudUser,
      syncStatus,
      lastSyncedAt,
      syncError,
      signInCloud,
      signUpCloud,
      signOutCloud,
      syncNow,
      finishPromptItem,
      dismissFinishPrompt,
      confirmMoveToFinished,
      ratingPrompt,
      openRatingPrompt,
      dismissRatingPrompt,
      getItemByKey,
      getWatchedForShow,
      isEpisodeWatched,
      getNextEpisodeLabel,
      addFromSearch,
      updateItemStatus,
      updateItemRating,
      updateItemNotes,
      syncShowTotals,
      removeItem,
      toggleEpisode,
      markNextEpisodeWatched,
      markSeasonWatched,
      setApiKeys,
      addRecentSearch,
      clearRecentSearches,
      exportBackupJson,
      importBackupJson,
    ]
  );

  return (
    <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
  );
}

export function useLibrary() {
  const ctx = useContext(LibraryContext);
  if (!ctx) {
    throw new Error('useLibrary must be used within LibraryProvider');
  }
  return ctx;
}
