import { discoverFallback, searchTmdb } from '@/services/tmdb';
import {
  FormatFilter,
  MediaItem,
  MediaType,
  RecommendationItem,
  TasteMode,
} from '@/types/media';
import { formatRating } from '@/utils/rating';

const GEMINI_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite',
  'gemini-flash-latest',
];

interface AiCandidate {
  title: string;
  year?: string | number;
  mediaType?: 'movie' | 'tv';
  reason?: string;
}

function buildRecommendationPrompt(params: {
  format: FormatFilter;
  genres: string[];
  tasteMode: TasteMode;
  vibePrompt: string;
  library: MediaItem[];
  previousTitles: string[];
}): string {
  const { format, genres, tasteMode, vibePrompt, library, previousTitles } =
    params;

  const formatInstruction =
    format === 'movie'
      ? 'ONLY movies (no TV shows).'
      : format === 'tv'
        ? 'ONLY TV shows / series (no movies).'
        : 'a mix of movies and TV shows.';

  const genreInstruction =
    genres.length > 0
      ? `Genre requirement: MUST strongly belong to these genres: ${genres.join(', ')}.`
      : 'Genre requirement: Open to ANY genre (user did not restrict genres).';

  const finished = library
    .filter((i) => i.status === 'finished')
    .sort((a, b) => (b.userRating ?? 6) - (a.userRating ?? 6))
    .slice(0, 25);

  const watchingOrSaved = library
    .filter((i) => i.status !== 'finished')
    .slice(0, 20);

  const allLibraryTitles = library.map(
    (i) => `${i.title}${i.releaseYear ? ` (${i.releaseYear})` : ''}`
  );
  const excludeList = [...allLibraryTitles, ...previousTitles].slice(0, 80);

  let tasteBlock = '';
  if (tasteMode === 'tailored') {
    const tasteSummary = finished.length
      ? finished
          .map(
            (i) =>
              `- ${i.title} (${i.mediaType}, ${i.genres.join('/')}${
                typeof i.userRating === 'number'
                  ? `, rated ${formatRating(i.userRating)}/10`
                  : ''
              })`
          )
          .join('\n')
      : watchingOrSaved.length
        ? watchingOrSaved
            .map((i) => `- ${i.title} (${i.mediaType}, ${i.genres.join('/')})`)
            .join('\n')
        : 'User has an empty library so pick widely beloved, high-craft titles.';

    tasteBlock = `Taste Mode: MATCH USER TASTE.
Analyze the user's watch history below and recommend titles that align with their sensibility, tone, quality bar, and themes:
${tasteSummary}`;
  } else if (tasteMode === 'different') {
    const usualGenres = new Map<string, number>();
    for (const item of library) {
      for (const g of item.genres) {
        usualGenres.set(g, (usualGenres.get(g) || 0) + 1);
      }
    }
    const topUsual = Array.from(usualGenres.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([g]) => g);

    const historySample = library
      .slice(0, 15)
      .map((i) => `${i.title} (${i.genres.join('/')})`)
      .join(', ');

    tasteBlock = `Taste Mode: SOMETHING COMPLETELY DIFFERENT (OUT OF COMFORT ZONE).
The user wants to break out of their usual pattern and experience something refreshing and unexpected!
Their usual library includes: ${historySample || 'general mainstream titles'} (frequent genres: ${topUsual.join(', ') || 'none yet'}).
Deliberately pick critically acclaimed, memorable titles with a noticeably DIFFERENT tone, storytelling style, era, or international cinema/TV perspective than what they usually watch — while STILL respecting their chosen genre/format filter if they selected one.`;
  } else {
    tasteBlock = `Taste Mode: FRESH / NOT TAILORED.
Ignore the user's personal taste profile completely. Simply pick 8 outstanding, varied, crowd-pleasing or critically acclaimed titles that fit the requested format and genre(s).`;
  }

  const vibeInstruction = vibePrompt.trim()
    ? `Extra mood/vibe note from user: "${vibePrompt.trim()}". Honor this closely.`
    : '';

  const excludeBlock = excludeList.length
    ? `DO NOT recommend any of these already-saved/seen titles: ${excludeList.join(', ')}.`
    : '';

  return `You are a world-class film & TV curator.
Recommend exactly 8 REAL, existing titles that can be found on TMDB.
Format requirement: ${formatInstruction}
${genreInstruction}
${tasteBlock}
${vibeInstruction}
${excludeBlock}

Return ONLY a valid JSON array of 8 objects with this exact schema:
[
  {
    "title": "Exact official English title",
    "year": "YYYY",
    "mediaType": "movie" or "tv",
    "reason": "One punchy sentence (max 20 words) explaining why this fits the user's current mood."
  }
]`;
}

async function callGeminiJson(
  prompt: string,
  geminiApiKey: string
): Promise<AiCandidate[]> {
  const key = geminiApiKey.trim();
  if (!key) {
    throw new Error('Gemini API key not set');
  }

  let lastError: Error | null = null;

  for (const model of GEMINI_MODELS) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': key,
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.9,
              responseMimeType: 'application/json',
            },
          }),
        }
      );

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        lastError = new Error(`Gemini ${model} (${res.status}): ${text}`);
        continue;
      }

      const data = await res.json();
      const rawText: string =
        data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (!rawText) {
        lastError = new Error(`Empty response from ${model}`);
        continue;
      }

      // Strip accidental markdown fences if any
      const cleaned = rawText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();

      const parsed = JSON.parse(cleaned);
      if (Array.isArray(parsed)) {
        return parsed as AiCandidate[];
      }
      if (parsed && Array.isArray(parsed.recommendations)) {
        return parsed.recommendations as AiCandidate[];
      }
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }

  throw lastError || new Error('Gemini recommendation request failed.');
}

export async function generateMoodRecommendations(params: {
  format: FormatFilter;
  genres: string[];
  tasteMode: TasteMode;
  vibePrompt: string;
  library: MediaItem[];
  previousTitles?: string[];
  tmdbApiKey: string;
  geminiApiKey: string;
}): Promise<{ items: RecommendationItem[]; usedFallback: boolean; note?: string }> {
  const excludeIds = new Set(params.library.map((i) => i.id));
  const previousTitles = params.previousTitles || [];

  // Try Gemini AI first, then verify every pick on TMDB
  if (params.geminiApiKey.trim()) {
    try {
      const prompt = buildRecommendationPrompt({
        format: params.format,
        genres: params.genres,
        tasteMode: params.tasteMode,
        vibePrompt: params.vibePrompt,
        library: params.library,
        previousTitles,
      });

      const candidates = await callGeminiJson(prompt, params.geminiApiKey);
      const verified: RecommendationItem[] = [];
      const seenKeys = new Set<string>(excludeIds);

      const lookups = await Promise.all(
        candidates.slice(0, 8).map(async (cand) => {
          const wantedType: FormatFilter =
            params.format !== 'any'
              ? params.format
              : cand.mediaType === 'movie' || cand.mediaType === 'tv'
                ? cand.mediaType
                : 'any';
          try {
            const results = await searchTmdb(
              cand.title,
              params.tmdbApiKey,
              wantedType
            );
            if (!results.length) return null;
            const yearStr = cand.year ? String(cand.year).slice(0, 4) : '';
            const best =
              results.find(
                (r) =>
                  yearStr &&
                  r.releaseYear === yearStr &&
                  r.title.toLowerCase() === cand.title.toLowerCase()
              ) ||
              results.find((r) => yearStr && r.releaseYear === yearStr) ||
              results[0];

            return { best, reason: cand.reason || '' };
          } catch {
            return null;
          }
        })
      );

      for (const entry of lookups) {
        if (!entry) continue;
        const { best, reason } = entry;
        const key = `${best.mediaType}_${best.tmdbId}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        verified.push({
          tmdbId: best.tmdbId,
          mediaType: best.mediaType as MediaType,
          title: best.title,
          overview: best.overview,
          posterPath: best.posterPath,
          backdropPath: best.backdropPath,
          releaseYear: best.releaseYear,
          voteAverage: best.voteAverage,
          genres: best.genres,
          reason:
            reason ||
            'Picked by AI and verified on TMDB for your current mood.',
          source: 'ai',
        });

        if (verified.length >= 6) break;
      }

      if (verified.length > 0) {
        return { items: verified, usedFallback: false };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI unavailable';
      const fallbackItems = await discoverFallback(
        {
          format: params.format,
          genres: params.genres,
          excludeIds,
        },
        params.tmdbApiKey
      );
      return {
        items: fallbackItems,
        usedFallback: true,
        note: `AI unavailable (${msg.slice(0, 60)}), showing TMDB picks instead.`,
      };
    }
  }

  const fallbackItems = await discoverFallback(
    {
      format: params.format,
      genres: params.genres,
      excludeIds,
    },
    params.tmdbApiKey
  );
  return {
    items: fallbackItems,
    usedFallback: true,
    note: 'Add a Gemini API key in Settings for AI-tailored mood picks.',
  };
}

export async function generateLatestWatchRecommendations(params: {
  latestWatches: MediaItem[];
  library: MediaItem[];
  previousTitles?: string[];
  tmdbApiKey: string;
  geminiApiKey: string;
}): Promise<{ items: RecommendationItem[]; usedFallback: boolean }> {
  const { latestWatches, library, previousTitles = [], tmdbApiKey, geminiApiKey } =
    params;

  const excludeIds = new Set(library.map((i) => i.id));
  const excludeTitles = [
    ...library.map((i) => `${i.title}${i.releaseYear ? ` (${i.releaseYear})` : ''}`),
    ...previousTitles,
  ].slice(0, 80);

  const recentSummary = latestWatches
    .slice(0, 5)
    .map(
      (i) =>
        `- ${i.title} (${i.mediaType}, ${i.genres.join('/')}${
          typeof i.userRating === 'number'
            ? `, rated ${formatRating(i.userRating)}/10`
            : ''
        })`
    )
    .join('\n');

  if (geminiApiKey.trim() && latestWatches.length > 0) {
    try {
      const prompt = `You are a film & TV curator.
The user MOST RECENTLY watched or is actively watching:
${recentSummary}

Recommend exactly 6 REAL movies or TV shows (found on TMDB) directly inspired by the tone, themes, or craft of these latest watches.
${excludeTitles.length ? `DO NOT recommend any of these titles: ${excludeTitles.join(', ')}.` : ''}

Return ONLY a valid JSON array of 6 objects:
[
  {
    "title": "Exact official English title",
    "year": "YYYY",
    "mediaType": "movie" or "tv",
    "reason": "Ultra-concise 6 to 10 word hook referencing their recent watch."
  }
]`;

      const candidates = await callGeminiJson(prompt, geminiApiKey);
      const verified: RecommendationItem[] = [];
      const seenKeys = new Set<string>(excludeIds);

      const lookups = await Promise.all(
        candidates.slice(0, 7).map(async (cand) => {
          const wantedType: FormatFilter =
            cand.mediaType === 'movie' || cand.mediaType === 'tv'
              ? cand.mediaType
              : 'any';
          try {
            const results = await searchTmdb(cand.title, tmdbApiKey, wantedType);
            if (!results.length) return null;
            const yearStr = cand.year ? String(cand.year).slice(0, 4) : '';
            const best =
              results.find(
                (r) =>
                  yearStr &&
                  r.releaseYear === yearStr &&
                  r.title.toLowerCase() === cand.title.toLowerCase()
              ) ||
              results.find((r) => yearStr && r.releaseYear === yearStr) ||
              results[0];
            return { best, reason: cand.reason || '' };
          } catch {
            return null;
          }
        })
      );

      for (const entry of lookups) {
        if (!entry) continue;
        const { best, reason } = entry;
        const key = `${best.mediaType}_${best.tmdbId}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        verified.push({
          tmdbId: best.tmdbId,
          mediaType: best.mediaType as MediaType,
          title: best.title,
          overview: best.overview,
          posterPath: best.posterPath,
          backdropPath: best.backdropPath,
          releaseYear: best.releaseYear,
          voteAverage: best.voteAverage,
          genres: best.genres,
          reason: reason || 'Inspired by your recent watches.',
          source: 'ai',
        });
        if (verified.length >= 6) break;
      }

      if (verified.length > 0) {
        return { items: verified, usedFallback: false };
      }
    } catch {
      // Fall back to TMDB discover below
    }
  }

  const recentGenres = Array.from(
    new Set(latestWatches.flatMap((i) => i.genres))
  ).slice(0, 2);

  const fallback = await discoverFallback(
    {
      format: 'any',
      genres: recentGenres,
      excludeIds,
    },
    tmdbApiKey
  );
  return { items: fallback, usedFallback: true };
}

export async function testGeminiKey(geminiApiKey: string): Promise<string> {
  const key = geminiApiKey.trim();
  if (!key) throw new Error('Gemini API key is empty.');

  for (const model of GEMINI_MODELS) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: 'Reply with OK' }] }],
        }),
      }
    );
    if (res.ok) {
      return model;
    }
  }
  throw new Error('Could not connect with this Gemini API key.');
}
