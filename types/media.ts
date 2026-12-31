export type MediaType = 'movie' | 'tv';
export type WatchStatus = 'watchlist' | 'watching' | 'finished';
export type TasteMode = 'tailored' | 'neutral' | 'different';
export type FormatFilter = 'any' | 'movie' | 'tv';

export interface MediaItem {
  id: string; // `${mediaType}_${tmdbId}`
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseYear: string;
  voteAverage: number;
  genres: string[];
  runtime: number | null; // movie minutes or avg tv episode minutes
  totalSeasons: number | null;
  totalEpisodes: number | null;
  seasonCounts?: Record<number, number>;
  status: WatchStatus;
  userRating: number | null; // 0..10 (up to 1 decimal place, e.g. 7.8)
  notes: string;
  addedAt: number;
  updatedAt: number;
  finishedAt: number | null;
}

export interface WatchedEpisode {
  mediaId: string; // `tv_${tmdbId}`
  seasonNumber: number;
  episodeNumber: number;
  watchedAt: number;
}

export interface TmdbSearchResult {
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseYear: string;
  voteAverage: number;
  genres: string[];
}

export interface TmdbEpisode {
  id: number;
  episodeNumber: number;
  seasonNumber: number;
  name: string;
  overview: string;
  airDate: string | null;
  runtime: number | null;
  stillPath: string | null;
  voteAverage: number;
}

export interface TmdbSeasonSummary {
  id: number;
  seasonNumber: number;
  name: string;
  episodeCount: number;
  airDate: string | null;
  posterPath: string | null;
}

export interface TmdbCastMember {
  id: number;
  name: string;
  character: string;
  profilePath: string | null;
}

export interface TmdbMediaDetails extends TmdbSearchResult {
  runtime: number | null;
  totalSeasons: number | null;
  totalEpisodes: number | null;
  tagline: string;
  statusLabel: string;
  originalLanguage: string;
  directors: string[];
  writers: string[];
  creators: string[];
  studioOrNetwork: string;
  cast: TmdbCastMember[];
  seasons: TmdbSeasonSummary[];
}

export interface RecommendationItem {
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseYear: string;
  voteAverage: number;
  genres: string[];
  reason: string;
  source: 'ai' | 'tmdb';
}

export interface LibraryBackup {
  version: 1 | 2;
  exportedAt: string;
  items: MediaItem[];
  watchedEpisodes: WatchedEpisode[];
}
