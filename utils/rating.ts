import { FormatFilter, MediaItem } from '@/types/media';

export const MIN_RATING = 0;
export const MAX_RATING = 10;

/**
 * Clamps a numeric rating to [0, 10] and rounds to 1 decimal place (e.g. 7.8).
 */
export function normalizeRating(
  value: number | null | undefined
): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  const clamped = Math.min(MAX_RATING, Math.max(MIN_RATING, value));
  return Math.round(clamped * 10) / 10;
}

/**
 * Formats a 0–10 rating consistently (e.g. 7.8 -> "7.8", 8 -> "8.0", 10 -> "10").
 */
export function formatRating(value: number | null | undefined): string {
  const normalized = normalizeRating(value);
  if (normalized === null) return '';
  return normalized === 10 ? '10' : normalized.toFixed(1);
}

/**
 * Parses a decimal string typed by the user (supports "." or ",").
 */
export function parseRatingInput(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return null;
  if (!/^\d{1,2}(\.\d?)?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < MIN_RATING || num > MAX_RATING) {
    return null;
  }
  return normalizeRating(num);
}

/**
 * Converts a legacy v1 (1..5 star) rating to the 10-point scale.
 */
export function migrateLegacyRating(
  value: number | null | undefined
): number | null {
  const normalized = normalizeRating(value);
  if (normalized === null) return null;
  if (normalized >= 1 && normalized <= 5 && Number.isInteger(normalized)) {
    return normalized * 2;
  }
  return normalized;
}

/**
 * Short descriptive label for a 0–10 rating.
 */
export function getRatingTierLabel(rating: number): string {
  if (rating >= 9.5) return 'Masterpiece';
  if (rating >= 8.5) return 'Essential';
  if (rating >= 7.5) return 'Great';
  if (rating >= 6.5) return 'Good';
  if (rating >= 5.0) return 'Decent';
  if (rating >= 3.0) return 'Mixed';
  return 'Skip';
}

/**
 * Returns rated items sorted from highest to lowest personal rating.
 * Tie-breakers: TMDB voteAverage, most recently finished/updated, then title.
 */
export function getRankedItems(
  items: MediaItem[],
  filter: FormatFilter = 'any',
  genre?: string | null
): MediaItem[] {
  return items
    .filter((item) => {
      if (typeof item.userRating !== 'number') return false;
      if (filter !== 'any' && item.mediaType !== filter) return false;
      if (genre && !item.genres.includes(genre)) return false;
      return true;
    })
    .sort((a, b) => {
      const ratingDiff = (b.userRating ?? 0) - (a.userRating ?? 0);
      if (ratingDiff !== 0) return ratingDiff;
      const tmdbDiff = b.voteAverage - a.voteAverage;
      if (tmdbDiff !== 0) return tmdbDiff;
      const timeDiff =
        (b.finishedAt ?? b.updatedAt) - (a.finishedAt ?? a.updatedAt);
      if (timeDiff !== 0) return timeDiff;
      return a.title.localeCompare(b.title);
    });
}

/**
 * Finds the 1-based rank of a specific item within a scope ('any' | 'movie' | 'tv').
 */
export function getItemRank(
  items: MediaItem[],
  itemId: string,
  scope: FormatFilter = 'any'
): { rank: number; total: number } | null {
  const ranked = getRankedItems(items, scope);
  const index = ranked.findIndex((i) => i.id === itemId);
  if (index === -1) return null;
  return { rank: index + 1, total: ranked.length };
}

/**
 * Computes what 1-based rank an item would hold with a candidate draft rating.
 */
export function getPreviewRank(
  items: MediaItem[],
  targetItem: MediaItem,
  draftRating: number | null,
  scope: FormatFilter = 'any'
): { rank: number; total: number } | null {
  const normalized = normalizeRating(draftRating);
  if (normalized === null) return null;
  const exists = items.some((i) => i.id === targetItem.id);
  const simulated = exists
    ? items.map((i) =>
        i.id === targetItem.id ? { ...i, userRating: normalized } : i
      )
    : [{ ...targetItem, userRating: normalized }, ...items];
  return getItemRank(simulated, targetItem.id, scope);
}

/**
 * Subtle Beli-inspired ring border color for a 0–10 score badge.
 */
export function getScoreRingColor(
  rating: number,
  primaryColor: string,
  isDark: boolean
): string {
  if (rating >= 9.0) return primaryColor;
  if (rating >= 8.0) return isDark ? 'rgba(242, 84, 91, 0.58)' : 'rgba(223, 59, 68, 0.65)';
  if (rating >= 7.0) return isDark ? 'rgba(212, 204, 208, 0.34)' : 'rgba(22, 18, 21, 0.24)';
  return isDark ? 'rgba(153, 142, 148, 0.24)' : 'rgba(22, 18, 21, 0.16)';
}
