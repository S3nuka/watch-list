import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';
import { LibraryBackup, MediaItem, WatchedEpisode } from '@/types/media';
import { migrateLegacyRating, normalizeRating } from '@/utils/rating';

const WEB_ITEMS_KEY = '@watchlist_items_v1';
const WEB_EPISODES_KEY = '@watchlist_episodes_v1';
const WEB_SCHEMA_VERSION_KEY = '@watchlist_schema_version';

let dbInstance: SQLite.SQLiteDatabase | null = null;

function getDb(): SQLite.SQLiteDatabase {
  if (!dbInstance) {
    dbInstance = SQLite.openDatabaseSync('watchlist.db');
    dbInstance.execSync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS media_items (
        id TEXT PRIMARY KEY NOT NULL,
        tmdb_id INTEGER NOT NULL,
        media_type TEXT NOT NULL,
        title TEXT NOT NULL,
        overview TEXT NOT NULL DEFAULT '',
        poster_path TEXT,
        backdrop_path TEXT,
        release_year TEXT NOT NULL DEFAULT '',
        vote_average REAL NOT NULL DEFAULT 0,
        genres_json TEXT NOT NULL DEFAULT '[]',
        runtime INTEGER,
        total_seasons INTEGER,
        total_episodes INTEGER,
        season_counts_json TEXT NOT NULL DEFAULT '{}',
        status TEXT NOT NULL DEFAULT 'watchlist',
        user_rating REAL,
        notes TEXT NOT NULL DEFAULT '',
        added_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        finished_at INTEGER
      );
      CREATE TABLE IF NOT EXISTS watched_episodes (
        media_id TEXT NOT NULL,
        season_number INTEGER NOT NULL,
        episode_number INTEGER NOT NULL,
        watched_at INTEGER NOT NULL,
        PRIMARY KEY (media_id, season_number, episode_number)
      );
      CREATE INDEX IF NOT EXISTS idx_media_status ON media_items(status);
      CREATE INDEX IF NOT EXISTS idx_episodes_media ON watched_episodes(media_id);
    `);

    // Safe migration for existing installs
    const cols = dbInstance.getAllSync<{ name: string }>(
      'PRAGMA table_info(media_items)'
    );
    if (!cols.some((c) => c.name === 'season_counts_json')) {
      dbInstance.execSync(
        "ALTER TABLE media_items ADD COLUMN season_counts_json TEXT NOT NULL DEFAULT '{}'"
      );
    }

    // One-time migration from legacy 1..5 star scale to 0..10 decimal scale
    const versionRow = dbInstance.getFirstSync<{ user_version: number }>(
      'PRAGMA user_version'
    );
    const currentVersion = versionRow?.user_version ?? 0;
    if (currentVersion < 2) {
      dbInstance.withTransactionSync(() => {
        dbInstance!.runSync(
          `UPDATE media_items
           SET user_rating = user_rating * 2.0
           WHERE user_rating IS NOT NULL
             AND user_rating >= 1
             AND user_rating <= 5
             AND user_rating = CAST(user_rating AS INTEGER)`
        );
        dbInstance!.execSync('PRAGMA user_version = 2');
      });
    }
  }
  return dbInstance;
}

interface MediaRow {
  id: string;
  tmdb_id: number;
  media_type: 'movie' | 'tv';
  title: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_year: string;
  vote_average: number;
  genres_json: string;
  runtime: number | null;
  total_seasons: number | null;
  total_episodes: number | null;
  season_counts_json?: string;
  status: 'watchlist' | 'watching' | 'finished';
  user_rating: number | null;
  notes: string;
  added_at: number;
  updated_at: number;
  finished_at: number | null;
}

interface EpisodeRow {
  media_id: string;
  season_number: number;
  episode_number: number;
  watched_at: number;
}

function rowToMediaItem(row: MediaRow): MediaItem {
  let genres: string[] = [];
  try {
    const parsed = JSON.parse(row.genres_json);
    if (Array.isArray(parsed)) genres = parsed;
  } catch {
    genres = [];
  }

  let seasonCounts: Record<number, number> = {};
  try {
    if (row.season_counts_json) {
      const parsed = JSON.parse(row.season_counts_json);
      if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed)) {
          const numK = Number(k);
          const numV = Number(v);
          if (!Number.isNaN(numK) && !Number.isNaN(numV)) {
            seasonCounts[numK] = numV;
          }
        }
      }
    }
  } catch {
    seasonCounts = {};
  }

  return {
    id: row.id,
    tmdbId: row.tmdb_id,
    mediaType: row.media_type,
    title: row.title,
    overview: row.overview,
    posterPath: row.poster_path,
    backdropPath: row.backdrop_path,
    releaseYear: row.release_year,
    voteAverage: row.vote_average,
    genres,
    runtime: row.runtime,
    totalSeasons: row.total_seasons,
    totalEpisodes: row.total_episodes,
    seasonCounts,
    status: row.status,
    userRating: normalizeRating(row.user_rating),
    notes: row.notes,
    addedAt: row.added_at,
    updatedAt: row.updated_at,
    finishedAt: row.finished_at,
  };
}

export async function loadLibrary(): Promise<{
  items: MediaItem[];
  watchedEpisodes: WatchedEpisode[];
}> {
  if (Platform.OS === 'web') {
    const [itemsRaw, epsRaw, schemaVersion] = await Promise.all([
      AsyncStorage.getItem(WEB_ITEMS_KEY),
      AsyncStorage.getItem(WEB_EPISODES_KEY),
      AsyncStorage.getItem(WEB_SCHEMA_VERSION_KEY),
    ]);
    let items: MediaItem[] = itemsRaw ? (JSON.parse(itemsRaw) as MediaItem[]) : [];
    if (schemaVersion !== '2') {
      items = items.map((item) => ({
        ...item,
        userRating: migrateLegacyRating(item.userRating),
      }));
      await Promise.all([
        AsyncStorage.setItem(WEB_ITEMS_KEY, JSON.stringify(items)),
        AsyncStorage.setItem(WEB_SCHEMA_VERSION_KEY, '2'),
      ]);
    } else {
      items = items.map((item) => ({
        ...item,
        userRating: normalizeRating(item.userRating),
      }));
    }
    return {
      items,
      watchedEpisodes: epsRaw ? (JSON.parse(epsRaw) as WatchedEpisode[]) : [],
    };
  }

  const db = getDb();
  const rows = db.getAllSync<MediaRow>(
    'SELECT * FROM media_items ORDER BY updated_at DESC'
  );
  const epRows = db.getAllSync<EpisodeRow>(
    'SELECT * FROM watched_episodes ORDER BY season_number ASC, episode_number ASC'
  );
  return {
    items: rows.map(rowToMediaItem),
    watchedEpisodes: epRows.map((e) => ({
      mediaId: e.media_id,
      seasonNumber: e.season_number,
      episodeNumber: e.episode_number,
      watchedAt: e.watched_at,
    })),
  };
}

export async function upsertMediaItem(item: MediaItem): Promise<void> {
  if (Platform.OS === 'web') {
    const { items } = await loadLibrary();
    const next = [item, ...items.filter((i) => i.id !== item.id)];
    await AsyncStorage.setItem(WEB_ITEMS_KEY, JSON.stringify(next));
    return;
  }

  const db = getDb();
  db.runSync(
    `INSERT INTO media_items (
      id, tmdb_id, media_type, title, overview, poster_path, backdrop_path,
      release_year, vote_average, genres_json, runtime, total_seasons,
      total_episodes, season_counts_json, status, user_rating, notes, added_at, updated_at, finished_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      overview = excluded.overview,
      poster_path = excluded.poster_path,
      backdrop_path = excluded.backdrop_path,
      release_year = excluded.release_year,
      vote_average = excluded.vote_average,
      genres_json = excluded.genres_json,
      runtime = excluded.runtime,
      total_seasons = excluded.total_seasons,
      total_episodes = excluded.total_episodes,
      season_counts_json = excluded.season_counts_json,
      status = excluded.status,
      user_rating = excluded.user_rating,
      notes = excluded.notes,
      updated_at = excluded.updated_at,
      finished_at = excluded.finished_at`,
    [
      item.id,
      item.tmdbId,
      item.mediaType,
      item.title,
      item.overview,
      item.posterPath,
      item.backdropPath,
      item.releaseYear,
      item.voteAverage,
      JSON.stringify(item.genres),
      item.runtime,
      item.totalSeasons,
      item.totalEpisodes,
      JSON.stringify(item.seasonCounts ?? {}),
      item.status,
      normalizeRating(item.userRating),
      item.notes,
      item.addedAt,
      item.updatedAt,
      item.finishedAt,
    ]
  );
}

export async function deleteMediaItem(id: string): Promise<void> {
  if (Platform.OS === 'web') {
    const { items, watchedEpisodes } = await loadLibrary();
    await Promise.all([
      AsyncStorage.setItem(
        WEB_ITEMS_KEY,
        JSON.stringify(items.filter((i) => i.id !== id))
      ),
      AsyncStorage.setItem(
        WEB_EPISODES_KEY,
        JSON.stringify(watchedEpisodes.filter((e) => e.mediaId !== id))
      ),
    ]);
    return;
  }

  const db = getDb();
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM watched_episodes WHERE media_id = ?', [id]);
    db.runSync('DELETE FROM media_items WHERE id = ?', [id]);
  });
}

export async function setEpisodeWatched(
  mediaId: string,
  seasonNumber: number,
  episodeNumber: number,
  watched: boolean
): Promise<void> {
  const now = Date.now();
  if (Platform.OS === 'web') {
    const { watchedEpisodes } = await loadLibrary();
    const filtered = watchedEpisodes.filter(
      (e) =>
        !(
          e.mediaId === mediaId &&
          e.seasonNumber === seasonNumber &&
          e.episodeNumber === episodeNumber
        )
    );
    const next = watched
      ? [...filtered, { mediaId, seasonNumber, episodeNumber, watchedAt: now }]
      : filtered;
    await AsyncStorage.setItem(WEB_EPISODES_KEY, JSON.stringify(next));
    return;
  }

  const db = getDb();
  if (watched) {
    db.runSync(
      `INSERT OR REPLACE INTO watched_episodes (media_id, season_number, episode_number, watched_at)
       VALUES (?, ?, ?, ?)`,
      [mediaId, seasonNumber, episodeNumber, now]
    );
  } else {
    db.runSync(
      `DELETE FROM watched_episodes WHERE media_id = ? AND season_number = ? AND episode_number = ?`,
      [mediaId, seasonNumber, episodeNumber]
    );
  }
}

export async function setSeasonEpisodesWatched(
  mediaId: string,
  seasonNumber: number,
  episodeNumbers: number[],
  watched: boolean
): Promise<void> {
  const now = Date.now();
  if (Platform.OS === 'web') {
    const { watchedEpisodes } = await loadLibrary();
    const epSet = new Set(episodeNumbers);
    const filtered = watchedEpisodes.filter(
      (e) =>
        !(
          e.mediaId === mediaId &&
          e.seasonNumber === seasonNumber &&
          epSet.has(e.episodeNumber)
        )
    );
    const additions: WatchedEpisode[] = watched
      ? episodeNumbers.map((ep) => ({
          mediaId,
          seasonNumber,
          episodeNumber: ep,
          watchedAt: now,
        }))
      : [];
    await AsyncStorage.setItem(
      WEB_EPISODES_KEY,
      JSON.stringify([...filtered, ...additions])
    );
    return;
  }

  const db = getDb();
  db.withTransactionSync(() => {
    for (const epNum of episodeNumbers) {
      if (watched) {
        db.runSync(
          `INSERT OR REPLACE INTO watched_episodes (media_id, season_number, episode_number, watched_at)
           VALUES (?, ?, ?, ?)`,
          [mediaId, seasonNumber, epNum, now]
        );
      } else {
        db.runSync(
          `DELETE FROM watched_episodes WHERE media_id = ? AND season_number = ? AND episode_number = ?`,
          [mediaId, seasonNumber, epNum]
        );
      }
    }
  });
}

export async function setAllShowEpisodesWatched(
  mediaId: string,
  seasonCounts: Record<number, number>
): Promise<WatchedEpisode[]> {
  const now = Date.now();
  const additions: WatchedEpisode[] = [];
  const seasonNums = Object.keys(seasonCounts)
    .map(Number)
    .filter((s) => s >= 1 && (seasonCounts[s] ?? 0) > 0)
    .sort((a, b) => a - b);

  for (const s of seasonNums) {
    const count = seasonCounts[s];
    for (let ep = 1; ep <= count; ep++) {
      additions.push({
        mediaId,
        seasonNumber: s,
        episodeNumber: ep,
        watchedAt: now,
      });
    }
  }

  if (additions.length === 0) return [];

  if (Platform.OS === 'web') {
    const { watchedEpisodes } = await loadLibrary();
    const filtered = watchedEpisodes.filter((e) => e.mediaId !== mediaId);
    await AsyncStorage.setItem(
      WEB_EPISODES_KEY,
      JSON.stringify([...filtered, ...additions])
    );
    return additions;
  }

  const db = getDb();
  db.withTransactionSync(() => {
    for (const ep of additions) {
      db.runSync(
        `INSERT OR REPLACE INTO watched_episodes (media_id, season_number, episode_number, watched_at)
         VALUES (?, ?, ?, ?)`,
        [ep.mediaId, ep.seasonNumber, ep.episodeNumber, ep.watchedAt]
      );
    }
  });
  return additions;
}

export async function replaceLibraryFromBackup(
  backup: LibraryBackup
): Promise<void> {
  const normalizedItems: MediaItem[] = backup.items.map((item) => ({
    ...item,
    userRating:
      backup.version === 1
        ? migrateLegacyRating(item.userRating)
        : normalizeRating(item.userRating),
  }));

  if (Platform.OS === 'web') {
    await Promise.all([
      AsyncStorage.setItem(WEB_ITEMS_KEY, JSON.stringify(normalizedItems)),
      AsyncStorage.setItem(
        WEB_EPISODES_KEY,
        JSON.stringify(backup.watchedEpisodes)
      ),
      AsyncStorage.setItem(WEB_SCHEMA_VERSION_KEY, '2'),
    ]);
    return;
  }

  const db = getDb();
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM watched_episodes');
    db.runSync('DELETE FROM media_items');
    for (const item of normalizedItems) {
      db.runSync(
        `INSERT INTO media_items (
          id, tmdb_id, media_type, title, overview, poster_path, backdrop_path,
          release_year, vote_average, genres_json, runtime, total_seasons,
          total_episodes, season_counts_json, status, user_rating, notes, added_at, updated_at, finished_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          item.id,
          item.tmdbId,
          item.mediaType,
          item.title,
          item.overview,
          item.posterPath,
          item.backdropPath,
          item.releaseYear,
          item.voteAverage,
          JSON.stringify(item.genres),
          item.runtime,
          item.totalSeasons,
          item.totalEpisodes,
          JSON.stringify(item.seasonCounts ?? {}),
          item.status,
          item.userRating,
          item.notes,
          item.addedAt,
          item.updatedAt,
          item.finishedAt,
        ]
      );
    }
    for (const ep of backup.watchedEpisodes) {
      db.runSync(
        `INSERT OR REPLACE INTO watched_episodes (media_id, season_number, episode_number, watched_at)
         VALUES (?, ?, ?, ?)`,
        [ep.mediaId, ep.seasonNumber, ep.episodeNumber, ep.watchedAt]
      );
    }
  });
}
