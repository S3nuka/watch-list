import {
  genreNamesToTmdbIds,
  mapGenreIdsToNames,
  normalizeGenreName,
} from '@/constants/genres';
import {
  FormatFilter,
  MediaType,
  RecommendationItem,
  TmdbEpisode,
  TmdbMediaDetails,
  TmdbSearchResult,
  TmdbSeasonSummary,
} from '@/types/media';

const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMG = 'https://image.tmdb.org/t/p';

export function getPosterUrl(
  path: string | null,
  size: 'w185' | 'w342' | 'w500' = 'w342'
): string | null {
  if (!path) return null;
  return `${TMDB_IMG}/${size}${path}`;
}

export function getBackdropUrl(
  path: string | null,
  size: 'w780' | 'w1280' = 'w780'
): string | null {
  if (!path) return null;
  return `${TMDB_IMG}/${size}${path}`;
}

export function getStillUrl(
  path: string | null,
  size: 'w300' | 'w500' = 'w300'
): string | null {
  if (!path) return null;
  return `${TMDB_IMG}/${size}${path}`;
}

export function getProfileUrl(
  path: string | null,
  size: 'w185' | 'h632' = 'w185'
): string | null {
  if (!path) return null;
  return `${TMDB_IMG}/${size}${path}`;
}

async function tmdbFetch<T>(
  endpoint: string,
  apiKey: string,
  params: Record<string, string> = {}
): Promise<T> {
  const key = apiKey.trim();
  if (!key) {
    throw new Error('TMDB API key is missing. Add it in Settings.');
  }
  const url = new URL(`${TMDB_BASE}${endpoint}`);
  const isBearer = key.length > 60 || key.startsWith('eyJ');
  if (!isBearer) {
    url.searchParams.set('api_key', key);
  }
  url.searchParams.set('language', 'en-US');
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }

  const res = await fetch(url.toString(), {
    headers: isBearer ? { Authorization: `Bearer ${key}` } : undefined,
  });

  if (!res.ok) {
    if (res.status === 401) {
      throw new Error('Invalid TMDB API key. Please check Settings.');
    }
    throw new Error(`TMDB error (${res.status})`);
  }
  return (await res.json()) as T;
}

interface RawSearchItem {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  genre_ids?: number[];
  popularity?: number;
}

export async function searchTmdb(
  query: string,
  apiKey: string,
  filterType: FormatFilter = 'any'
): Promise<TmdbSearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const endpoint =
    filterType === 'movie'
      ? '/search/movie'
      : filterType === 'tv'
        ? '/search/tv'
        : '/search/multi';

  const data = await tmdbFetch<{ results: RawSearchItem[] }>(endpoint, apiKey, {
    query: trimmed,
    include_adult: 'false',
    page: '1',
  });

  const mapped: TmdbSearchResult[] = [];
  for (const item of data.results || []) {
    const resolvedType: MediaType | null =
      filterType === 'movie'
        ? 'movie'
        : filterType === 'tv'
          ? 'tv'
          : item.media_type === 'movie' || item.media_type === 'tv'
            ? item.media_type
            : null;

    if (!resolvedType) continue;

    const title = item.title || item.name || 'Untitled';
    const rawDate = item.release_date || item.first_air_date || '';
    const releaseYear = rawDate ? rawDate.slice(0, 4) : '';

    mapped.push({
      tmdbId: item.id,
      mediaType: resolvedType,
      title,
      overview: item.overview || '',
      posterPath: item.poster_path ?? null,
      backdropPath: item.backdrop_path ?? null,
      releaseYear,
      voteAverage: typeof item.vote_average === 'number' ? item.vote_average : 0,
      genres: mapGenreIdsToNames(item.genre_ids),
    });
  }

  return mapped.slice(0, 15);
}

interface RawDetails {
  id: number;
  title?: string;
  name?: string;
  overview?: string;
  tagline?: string;
  status?: string;
  original_language?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  genres?: { id: number; name: string }[];
  runtime?: number | null;
  episode_run_time?: number[];
  number_of_seasons?: number | null;
  number_of_episodes?: number | null;
  created_by?: { id: number; name: string }[];
  production_companies?: { id: number; name: string }[];
  networks?: { id: number; name: string }[];
  credits?: {
    cast?: {
      id: number;
      name: string;
      character?: string;
      profile_path?: string | null;
      order?: number;
    }[];
    crew?: {
      id: number;
      name: string;
      job?: string;
      department?: string;
    }[];
  };
  seasons?: {
    id: number;
    season_number: number;
    name: string;
    episode_count: number;
    air_date?: string | null;
    poster_path?: string | null;
  }[];
}

export async function getMediaDetails(
  mediaType: MediaType,
  tmdbId: number,
  apiKey: string
): Promise<TmdbMediaDetails> {
  const data = await tmdbFetch<RawDetails>(`/${mediaType}/${tmdbId}`, apiKey, {
    append_to_response: 'credits',
  });
  const rawDate = data.release_date || data.first_air_date || '';
  const genreSet = new Set<string>();
  for (const g of data.genres || []) {
    if (g.id === 10765) {
      genreSet.add('Sci-Fi');
      genreSet.add('Fantasy');
    } else if (g.id === 10759) {
      genreSet.add('Action');
      genreSet.add('Adventure');
    } else if (g.id === 10768) {
      genreSet.add('War');
      genreSet.add('Drama');
    } else {
      genreSet.add(normalizeGenreName(g.name));
    }
  }

  const seasons: TmdbSeasonSummary[] = (data.seasons || [])
    .filter((s) => s.season_number >= 1 && s.episode_count > 0)
    .map((s) => ({
      id: s.id,
      seasonNumber: s.season_number,
      name: s.name || `Season ${s.season_number}`,
      episodeCount: s.episode_count,
      airDate: s.air_date ?? null,
      posterPath: s.poster_path ?? null,
    }));

  const runtime =
    mediaType === 'movie'
      ? (data.runtime ?? null)
      : data.episode_run_time && data.episode_run_time.length > 0
        ? data.episode_run_time[0]
        : null;

  const crew = data.credits?.crew || [];
  const directors = Array.from(
    new Set(crew.filter((c) => c.job === 'Director').map((c) => c.name))
  ).slice(0, 3);

  const writers = Array.from(
    new Set(
      crew
        .filter(
          (c) =>
            c.job === 'Screenplay' ||
            c.job === 'Writer' ||
            c.job === 'Story'
        )
        .map((c) => c.name)
    )
  ).slice(0, 3);

  const creators = Array.from(
    new Set((data.created_by || []).map((c) => c.name))
  ).slice(0, 3);

  const studioOrNetwork =
    mediaType === 'tv'
      ? (data.networks?.[0]?.name || data.production_companies?.[0]?.name || '')
      : (data.production_companies?.[0]?.name || '');

  const cast = (data.credits?.cast || [])
    .slice(0, 14)
    .map((c) => ({
      id: c.id,
      name: c.name,
      character: c.character || '',
      profilePath: c.profile_path ?? null,
    }));

  return {
    tmdbId: data.id,
    mediaType,
    title: data.title || data.name || 'Untitled',
    overview: data.overview || '',
    tagline: data.tagline || '',
    statusLabel: data.status || '',
    originalLanguage: (data.original_language || '').toUpperCase(),
    directors,
    writers,
    creators,
    studioOrNetwork,
    cast,
    posterPath: data.poster_path ?? null,
    backdropPath: data.backdrop_path ?? null,
    releaseYear: rawDate ? rawDate.slice(0, 4) : '',
    voteAverage: typeof data.vote_average === 'number' ? data.vote_average : 0,
    genres: Array.from(genreSet),
    runtime,
    totalSeasons:
      mediaType === 'tv' ? (data.number_of_seasons ?? seasons.length) : null,
    totalEpisodes:
      mediaType === 'tv'
        ? (data.number_of_episodes ??
          seasons.reduce((acc, s) => acc + s.episodeCount, 0))
        : null,
    seasons,
  };
}

interface RawSeasonResponse {
  episodes?: {
    id: number;
    episode_number: number;
    season_number: number;
    name?: string;
    overview?: string;
    air_date?: string | null;
    runtime?: number | null;
    still_path?: string | null;
    vote_average?: number;
  }[];
}

export async function getSeasonEpisodes(
  tvId: number,
  seasonNumber: number,
  apiKey: string
): Promise<TmdbEpisode[]> {
  const data = await tmdbFetch<RawSeasonResponse>(
    `/tv/${tvId}/season/${seasonNumber}`,
    apiKey
  );
  return (data.episodes || []).map((ep) => ({
    id: ep.id,
    episodeNumber: ep.episode_number,
    seasonNumber: ep.season_number,
    name: ep.name || `Episode ${ep.episode_number}`,
    overview: ep.overview || '',
    airDate: ep.air_date ?? null,
    runtime: ep.runtime ?? null,
    stillPath: ep.still_path ?? null,
    voteAverage: typeof ep.vote_average === 'number' ? ep.vote_average : 0,
  }));
}

export async function discoverFallback(
  options: {
    format: FormatFilter;
    genres: string[];
    excludeIds: Set<string>;
  },
  apiKey: string
): Promise<RecommendationItem[]> {
  const targets: MediaType[] =
    options.format === 'any' ? ['movie', 'tv'] : [options.format];
  const results: RecommendationItem[] = [];
  const randomPage = String(Math.floor(Math.random() * 3) + 1);

  for (const mediaType of targets) {
    const genreIds = genreNamesToTmdbIds(options.genres, mediaType);
    const params: Record<string, string> = {
      sort_by: 'vote_average.desc',
      'vote_count.gte': mediaType === 'movie' ? '500' : '250',
      include_adult: 'false',
      page: randomPage,
    };
    if (genreIds.length > 0) {
      params.with_genres = genreIds.join(',');
    }

    const data = await tmdbFetch<{ results: RawSearchItem[] }>(
      `/discover/${mediaType}`,
      apiKey,
      params
    );

    for (const item of data.results || []) {
      const key = `${mediaType}_${item.id}`;
      if (options.excludeIds.has(key)) continue;
      const rawDate = item.release_date || item.first_air_date || '';
      const mappedGenres = mapGenreIdsToNames(item.genre_ids);
      results.push({
        tmdbId: item.id,
        mediaType,
        title: item.title || item.name || 'Untitled',
        overview: item.overview || '',
        posterPath: item.poster_path ?? null,
        backdropPath: item.backdrop_path ?? null,
        releaseYear: rawDate ? rawDate.slice(0, 4) : '',
        voteAverage:
          typeof item.vote_average === 'number' ? item.vote_average : 0,
        genres: mappedGenres,
        reason:
          options.genres.length > 0
            ? `Highly rated ${options.genres.join(' & ')} pick from TMDB.`
            : 'Critically acclaimed pick from TMDB matching your filter.',
        source: 'tmdb',
      });
    }
  }

  return results.slice(0, 6);
}

export async function testTmdbKey(apiKey: string): Promise<boolean> {
  await tmdbFetch<{ genres: unknown[] }>('/genre/movie/list', apiKey);
  return true;
}
