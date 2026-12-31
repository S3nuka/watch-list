export interface GenreOption {
  id: number;
  name: string;
}

// Official TMDB Movie & TV Genre IDs mapped to clean unified labels
export const TMDB_GENRE_MAP: Record<number, string> = {
  // Movie genres
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10402: 'Music',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Sci-Fi',
  10770: 'TV Movie',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
  // TV-specific genres
  10759: 'Action & Adventure',
  10762: 'Kids',
  10763: 'News',
  10764: 'Reality',
  10765: 'Sci-Fi & Fantasy',
  10766: 'Soap',
  10767: 'Talk',
  10768: 'War & Politics',
};

// Popular selectable genres for the AI Mood Recommender & quick filters
export const DISCOVER_GENRES: string[] = [
  'Action',
  'Adventure',
  'Animation',
  'Comedy',
  'Crime',
  'Documentary',
  'Drama',
  'Family',
  'Fantasy',
  'History',
  'Horror',
  'Mystery',
  'Romance',
  'Sci-Fi',
  'Thriller',
  'War',
];

export function normalizeGenreName(name: string): string {
  if (name === 'Science Fiction') return 'Sci-Fi';
  return name;
}

export function mapGenreIdsToNames(ids?: number[]): string[] {
  if (!ids || ids.length === 0) return [];
  const unique = new Set<string>();
  for (const id of ids) {
    const label = TMDB_GENRE_MAP[id];
    if (label) {
      // Split combined TV genres so Sci-Fi & Fantasy appears under both Sci-Fi and Fantasy cleanly too
      if (id === 10765) {
        unique.add('Sci-Fi');
        unique.add('Fantasy');
      } else if (id === 10759) {
        unique.add('Action');
        unique.add('Adventure');
      } else if (id === 10768) {
        unique.add('War');
        unique.add('Drama');
      } else {
        unique.add(normalizeGenreName(label));
      }
    }
  }
  return Array.from(unique);
}

// Reverse lookup for TMDB discover fallback
export function genreNamesToTmdbIds(
  names: string[],
  mediaType: 'movie' | 'tv'
): number[] {
  const movieLookup: Record<string, number> = {
    Action: 28,
    Adventure: 12,
    Animation: 16,
    Comedy: 35,
    Crime: 80,
    Documentary: 99,
    Drama: 18,
    Family: 10751,
    Fantasy: 14,
    History: 36,
    Horror: 27,
    Music: 10402,
    Mystery: 9648,
    Romance: 10749,
    'Sci-Fi': 878,
    Thriller: 53,
    War: 10752,
    Western: 37,
  };
  const tvLookup: Record<string, number> = {
    Action: 10759,
    Adventure: 10759,
    Animation: 16,
    Comedy: 35,
    Crime: 80,
    Documentary: 99,
    Drama: 18,
    Family: 10751,
    Fantasy: 10765,
    Mystery: 9648,
    'Sci-Fi': 10765,
    Thriller: 9648,
    War: 10768,
    Western: 37,
  };
  const table = mediaType === 'movie' ? movieLookup : tvLookup;
  const ids = new Set<number>();
  for (const n of names) {
    if (table[n]) ids.add(table[n]);
  }
  return Array.from(ids);
}
