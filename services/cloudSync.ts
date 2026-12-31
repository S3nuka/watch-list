import { supabase } from '@/services/supabase';
import { MediaItem, WatchedEpisode } from '@/types/media';
import { normalizeRating } from '@/utils/rating';

function getSupabaseClient() {
  if (!supabase) {
    throw new Error(
      'Cloud sync is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.'
    );
  }
  return supabase;
}

interface CloudMediaRow {
  user_id: string;
  id: string;
  tmdb_id: number;
  media_type: 'movie' | 'tv';
  title: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_year: string;
  vote_average: number;
  genres: string[] | null;
  runtime: number | null;
  total_seasons: number | null;
  total_episodes: number | null;
  season_counts: Record<string, number> | null;
  status: 'watchlist' | 'watching' | 'finished';
  user_rating: number | null;
  notes: string;
  added_at: number;
  updated_at: number;
  finished_at: number | null;
}

interface CloudEpisodeRow {
  user_id: string;
  media_id: string;
  season_number: number;
  episode_number: number;
  watched_at: number;
}

function toCloudMediaRow(userId: string, item: MediaItem): CloudMediaRow {
  const seasonCounts: Record<string, number> = {};
  if (item.seasonCounts) {
    for (const [k, v] of Object.entries(item.seasonCounts)) {
      seasonCounts[String(k)] = Number(v);
    }
  }
  return {
    user_id: userId,
    id: item.id,
    tmdb_id: item.tmdbId,
    media_type: item.mediaType,
    title: item.title,
    overview: item.overview ?? '',
    poster_path: item.posterPath ?? null,
    backdrop_path: item.backdropPath ?? null,
    release_year: item.releaseYear ?? '',
    vote_average: Number(item.voteAverage ?? 0),
    genres: Array.isArray(item.genres) ? item.genres : [],
    runtime: item.runtime ?? null,
    total_seasons: item.totalSeasons ?? null,
    total_episodes: item.totalEpisodes ?? null,
    season_counts: seasonCounts,
    status: item.status,
    user_rating: normalizeRating(item.userRating),
    notes: item.notes ?? '',
    added_at: item.addedAt,
    updated_at: item.updatedAt,
    finished_at: item.finishedAt ?? null,
  };
}

function fromCloudMediaRow(row: CloudMediaRow): MediaItem {
  const seasonCounts: Record<number, number> = {};
  if (row.season_counts && typeof row.season_counts === 'object') {
    for (const [k, v] of Object.entries(row.season_counts)) {
      const numK = Number(k);
      const numV = Number(v);
      if (!Number.isNaN(numK) && !Number.isNaN(numV)) {
        seasonCounts[numK] = numV;
      }
    }
  }

  return {
    id: row.id,
    tmdbId: Number(row.tmdb_id),
    mediaType: row.media_type,
    title: row.title,
    overview: row.overview ?? '',
    posterPath: row.poster_path ?? null,
    backdropPath: row.backdrop_path ?? null,
    releaseYear: row.release_year ?? '',
    voteAverage: Number(row.vote_average ?? 0),
    genres: Array.isArray(row.genres) ? row.genres : [],
    runtime: row.runtime !== null ? Number(row.runtime) : null,
    totalSeasons:
      row.total_seasons !== null ? Number(row.total_seasons) : null,
    totalEpisodes:
      row.total_episodes !== null ? Number(row.total_episodes) : null,
    seasonCounts,
    status: row.status,
    userRating:
      row.user_rating !== null ? normalizeRating(Number(row.user_rating)) : null,
    notes: row.notes ?? '',
    addedAt: Number(row.added_at),
    updatedAt: Number(row.updated_at),
    finishedAt: row.finished_at !== null ? Number(row.finished_at) : null,
  };
}

function toCloudEpisodeRow(
  userId: string,
  ep: WatchedEpisode
): CloudEpisodeRow {
  return {
    user_id: userId,
    media_id: ep.mediaId,
    season_number: ep.seasonNumber,
    episode_number: ep.episodeNumber,
    watched_at: ep.watchedAt,
  };
}

function fromCloudEpisodeRow(row: CloudEpisodeRow): WatchedEpisode {
  return {
    mediaId: row.media_id,
    seasonNumber: Number(row.season_number),
    episodeNumber: Number(row.episode_number),
    watchedAt: Number(row.watched_at),
  };
}

const CHUNK_SIZE = 200;

async function upsertInChunks<T extends object>(
  table: 'media_items' | 'watched_episodes',
  rows: T[],
  onConflict: string
): Promise<void> {
  const client = getSupabaseClient();
  for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
    const chunk = rows.slice(i, i + CHUNK_SIZE);
    const { error } = await client.from(table).upsert(chunk, { onConflict });
    if (error) throw error;
  }
}

export async function pushMediaItemToCloud(
  userId: string,
  item: MediaItem
): Promise<void> {
  const { error } = await getSupabaseClient()
    .from('media_items')
    .upsert(toCloudMediaRow(userId, item), { onConflict: 'user_id,id' });
  if (error) throw error;
}

export async function deleteMediaItemFromCloud(
  userId: string,
  mediaId: string
): Promise<void> {
  const { error } = await getSupabaseClient()
    .from('media_items')
    .delete()
    .eq('user_id', userId)
    .eq('id', mediaId);
  if (error) throw error;
}

export async function pushEpisodeStateToCloud(
  userId: string,
  mediaId: string,
  seasonNumber: number,
  episodeNumber: number,
  watched: boolean,
  watchedAt: number
): Promise<void> {
  const client = getSupabaseClient();
  if (watched) {
    const { error } = await client.from('watched_episodes').upsert(
      {
        user_id: userId,
        media_id: mediaId,
        season_number: seasonNumber,
        episode_number: episodeNumber,
        watched_at: watchedAt,
      },
      { onConflict: 'user_id,media_id,season_number,episode_number' }
    );
    if (error) throw error;
  } else {
    const { error } = await client
      .from('watched_episodes')
      .delete()
      .eq('user_id', userId)
      .eq('media_id', mediaId)
      .eq('season_number', seasonNumber)
      .eq('episode_number', episodeNumber);
    if (error) throw error;
  }
}

export async function pushSeasonEpisodesToCloud(
  userId: string,
  mediaId: string,
  seasonNumber: number,
  episodeNumbers: number[],
  watched: boolean,
  watchedAt: number
): Promise<void> {
  if (episodeNumbers.length === 0) return;
  if (watched) {
    const rows: CloudEpisodeRow[] = episodeNumbers.map((epNum) => ({
      user_id: userId,
      media_id: mediaId,
      season_number: seasonNumber,
      episode_number: epNum,
      watched_at: watchedAt,
    }));
    await upsertInChunks(
      'watched_episodes',
      rows,
      'user_id,media_id,season_number,episode_number'
    );
  } else {
    const { error } = await getSupabaseClient()
      .from('watched_episodes')
      .delete()
      .eq('user_id', userId)
      .eq('media_id', mediaId)
      .eq('season_number', seasonNumber)
      .in('episode_number', episodeNumbers);
    if (error) throw error;
  }
}

export async function pushAllShowEpisodesToCloud(
  userId: string,
  episodes: WatchedEpisode[]
): Promise<void> {
  if (episodes.length === 0) return;
  await upsertInChunks(
    'watched_episodes',
    episodes.map((ep) => toCloudEpisodeRow(userId, ep)),
    'user_id,media_id,season_number,episode_number'
  );
}

/**
 * Full two-way offline-first merge between local SQLite/AsyncStorage and Supabase.
 * - Keeps the newest version of each item by `updatedAt`
 * - Unions watched episodes for all merged items
 * - Pushes any local-only or newer-local changes to Supabase
 */
export async function syncLibraryWithCloud(
  userId: string,
  localItems: MediaItem[],
  localEpisodes: WatchedEpisode[]
): Promise<{
  items: MediaItem[];
  watchedEpisodes: WatchedEpisode[];
  pushedItems: number;
  pulledItems: number;
}> {
  const client = getSupabaseClient();
  const [itemsRes, episodesRes] = await Promise.all([
    client
      .from('media_items')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false }),
    client
      .from('watched_episodes')
      .select('*')
      .eq('user_id', userId),
  ]);

  if (itemsRes.error) throw itemsRes.error;
  if (episodesRes.error) throw episodesRes.error;

  const remoteItems = ((itemsRes.data ?? []) as CloudMediaRow[]).map(
    fromCloudMediaRow
  );
  const remoteEpisodes = ((episodesRes.data ?? []) as CloudEpisodeRow[]).map(
    fromCloudEpisodeRow
  );

  const localMap = new Map<string, MediaItem>();
  for (const item of localItems) localMap.set(item.id, item);

  const remoteMap = new Map<string, MediaItem>();
  for (const item of remoteItems) remoteMap.set(item.id, item);

  const allIds = new Set<string>([...localMap.keys(), ...remoteMap.keys()]);
  const mergedItems: MediaItem[] = [];
  const itemsToPush: MediaItem[] = [];
  let pulledItems = 0;

  for (const id of allIds) {
    const local = localMap.get(id);
    const remote = remoteMap.get(id);

    if (local && !remote) {
      mergedItems.push(local);
      itemsToPush.push(local);
    } else if (!local && remote) {
      mergedItems.push(remote);
      pulledItems++;
    } else if (local && remote) {
      if (local.updatedAt > remote.updatedAt) {
        mergedItems.push(local);
        itemsToPush.push(local);
      } else if (remote.updatedAt > local.updatedAt) {
        mergedItems.push(remote);
        pulledItems++;
      } else {
        // Equal timestamp: prefer whichever has rating or notes
        const preferLocal =
          (local.userRating !== null && remote.userRating === null) ||
          (local.notes.length > remote.notes.length);
        if (preferLocal) {
          mergedItems.push(local);
          itemsToPush.push(local);
        } else {
          mergedItems.push(remote);
        }
      }
    }
  }

  mergedItems.sort((a, b) => b.updatedAt - a.updatedAt);

  const mergedIds = new Set(mergedItems.map((i) => i.id));
  const remoteEpKeys = new Set(
    remoteEpisodes.map(
      (e) => `${e.mediaId}_${e.seasonNumber}_${e.episodeNumber}`
    )
  );
  const mergedEpMap = new Map<string, WatchedEpisode>();

  for (const ep of remoteEpisodes) {
    if (!mergedIds.has(ep.mediaId)) continue;
    const key = `${ep.mediaId}_${ep.seasonNumber}_${ep.episodeNumber}`;
    mergedEpMap.set(key, ep);
  }

  const episodesToPush: WatchedEpisode[] = [];
  for (const ep of localEpisodes) {
    if (!mergedIds.has(ep.mediaId)) continue;
    const key = `${ep.mediaId}_${ep.seasonNumber}_${ep.episodeNumber}`;
    const existing = mergedEpMap.get(key);
    if (!existing || ep.watchedAt > existing.watchedAt) {
      mergedEpMap.set(key, ep);
    }
    if (!remoteEpKeys.has(key)) {
      episodesToPush.push(ep);
    }
  }

  if (itemsToPush.length > 0) {
    await upsertInChunks(
      'media_items',
      itemsToPush.map((it) => toCloudMediaRow(userId, it)),
      'user_id,id'
    );
  }

  if (episodesToPush.length > 0) {
    await upsertInChunks(
      'watched_episodes',
      episodesToPush.map((ep) => toCloudEpisodeRow(userId, ep)),
      'user_id,media_id,season_number,episode_number'
    );
  }

  const mergedEpisodes = Array.from(mergedEpMap.values()).sort((a, b) =>
    a.mediaId !== b.mediaId
      ? a.mediaId.localeCompare(b.mediaId)
      : a.seasonNumber !== b.seasonNumber
        ? a.seasonNumber - b.seasonNumber
        : a.episodeNumber - b.episodeNumber
  );

  return {
    items: mergedItems,
    watchedEpisodes: mergedEpisodes,
    pushedItems: itemsToPush.length,
    pulledItems,
  };
}

export async function replaceCloudLibrary(
  userId: string,
  items: MediaItem[],
  watchedEpisodes: WatchedEpisode[]
): Promise<void> {
  const { error: delError } = await getSupabaseClient()
    .from('media_items')
    .delete()
    .eq('user_id', userId);
  if (delError) throw delError;

  if (items.length > 0) {
    await upsertInChunks(
      'media_items',
      items.map((it) => toCloudMediaRow(userId, it)),
      'user_id,id'
    );
  }
  const itemIds = new Set(items.map((i) => i.id));
  const validEps = watchedEpisodes.filter((e) => itemIds.has(e.mediaId));
  if (validEps.length > 0) {
    await upsertInChunks(
      'watched_episodes',
      validEps.map((ep) => toCloudEpisodeRow(userId, ep)),
      'user_id,media_id,season_number,episode_number'
    );
  }
}
