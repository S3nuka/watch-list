# Watch List — Movies & TV Tracker

Cross-platform **Android & iOS** mobile app built with **React Native + Expo Router**, featuring dual **Cinema Dark** and **Crisp Light** themes, offline-first SQLite storage, optional **Supabase** cloud sync, **TMDB** search, and **Google Gemini** mood-based recommendations.

## Features
- **Live TMDB Search:** Search movies and TV shows worldwide with poster thumbnails, release year, `MOVIE`/`TV` badges, ratings, official genres, and one-tap `+ Add`.
- **Library Shelves & Editorial Rankings:** Track **Watchlist**, **Watching**, and **Finished** titles with **0–10 decimal ratings**, personal notes, custom rankings, sorting, and type/genre filtering.
- **TV Episode Tracker:** Season-by-season episode lists with stills, air dates, progress bars, individual checkboxes, **"Mark Next Episode Watched"**, **"Mark Season Done"**, and **Continue Watching** quick `+1 Ep` cards.
- **Official Genre Browser & Stats:** Browse your library grouped by official TMDB genres and review watching statistics.
- **AI + TMDB Mood Recommender:** Combine **Format** (Any / Movies / TV), **Genre**, **Taste Alignment** (**My Taste** / **Fresh** / **Different**), and a custom vibe note — powered by **Google Gemini** and verified live against TMDB.
- **Offline-First Storage & Cloud Sync:** Local **SQLite** database with JSON Export/Restore, plus optional two-way **Supabase** authentication and cross-device sync.

## Tech Stack
- **Framework:** React Native, Expo (Expo Router), TypeScript
- **Local Storage:** `expo-sqlite`, `@react-native-async-storage/async-storage`
- **Cloud Sync (Optional):** Supabase (`@supabase/supabase-js`)
- **APIs:** TMDB API v3, Google Gemini API

## Getting Started

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and fill in your keys:
   ```bash
   cp .env.example .env
   ```
   ```env
   EXPO_PUBLIC_TMDB_API_KEY=your_tmdb_api_key_here
   EXPO_PUBLIC_GEMINI_API_KEY=your_gemini_api_key_here
   EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key_here
   ```
   *(Supabase is optional — the app runs fully offline if Supabase environment variables are omitted. TMDB and Gemini keys can also be configured inside the app's **Settings** tab.)*

3. **Run the app**
   ```bash
   npm start
   ```
   Scan the QR code with **Expo Go** (or run `npm run android` / `npm run ios`).

## Building a Standalone Android APK (EAS Build)

```bash
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile apk
```
Configure your `EXPO_PUBLIC_*` environment variables in your Expo EAS project settings before running cloud builds.

## License
[MIT](LICENSE)
