# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npx expo start          # Start dev server (scan QR with Expo Go or dev client)
npx expo run:ios        # Build and run on iOS simulator
npx expo run:ios --device  # Build and deploy to physical iPhone (USB)
npx expo lint           # Run ESLint
supabase db push        # Apply pending migrations to Supabase
supabase migration new <name>  # Create a new migration file
```

## Architecture

### Stack
- **Expo SDK 58 beta** (React Native 0.88.0-rc.3, React 19.3). New Architecture and React Compiler are both on. iOS uses the UIScene life cycle (`SceneDelegate` from the SDK 58 template), which the iOS 27 SDK requires. `.npmrc` sets `legacy-peer-deps` because RN RC versions miss peer ranges — drop it once on RN 0.88 stable.
- **Expo Router** — file-based routing. Tab screens live in `app/(tabs)/`, modal screens at the root `app/` level.
- **Supabase** — PostgreSQL backend with Row Level Security. Client singleton in `lib/supabase.ts`. All data access goes through `lib/api.ts`.
- **AppDataContext** (`lib/AppDataContext.tsx`) — session-level cache for exercises, templates, and workouts. Loads all three in parallel on startup via `Promise.all`. Exposes `refreshExercises()`, `refreshTemplates()`, `refreshWorkouts()` for targeted re-fetches after mutations. All screens read from this context — no per-screen fetches.
- **WorkoutContext** (`lib/WorkoutContext.tsx`) — global state for the in-progress workout. Uses `useReducer`. Side effects (async saves) happen in provider callbacks, not in the reducer. Calls `refreshWorkouts()` after saving a finished workout. Also owns the rest timer and the currently-open exercise (see below).

### Rest Timer
`ActiveWorkout.rest` is `{ endsAt, pausedAt }` — a **deadline**, not a countdown. Screens derive remaining time with `restRemainingMs(rest, now)` and re-render on a 1 Hz interval; they never decrement a counter. This is what keeps the timer correct across navigation and app backgrounding, where JS is suspended and intervals stop firing.

`ActiveWorkout.currentExerciseId` tracks the last exercise screen opened and is sticky — it is not cleared on navigating back.

Both live in the `current_workout` AsyncStorage key alongside the rest of the workout. `LOAD_WORKOUT` defaults them, so payloads written by older builds still rehydrate.

### Data Flow
All data is loaded once at startup in `AppDataContext` and cached for the session. Screens read from `useAppData()` — no `useEffect` data fetches in screen components. After mutations (create/update/delete), screens call the relevant `refresh*()` method to update the cache.

Exercise names are not stored on workout rows — only `exerciseId` is stored. `AppDataContext` derives `exerciseMap: Map<string, Exercise>` alongside `exercises` for O(1) lookup everywhere.

### Provider Nesting
```
AppDataProvider       ← session cache; fetches all data on mount
  AppReadyGate        ← shows spinner until loading = false
    WorkoutProvider   ← in-progress workout state
      Stack           ← Expo Router navigation
```

### Database Schema (Supabase)
- `exercises` — global catalog (`user_id = NULL`) + user-created customs (`user_id = <uid>`)
- `workout_templates` → `template_exercises` — user's saved workout templates
- `workouts` → `workout_exercises` → `workout_sets` — completed workout history

`saveWorkout` uses a Postgres RPC (`save_workout`) for atomic insert of the full workout tree. All other reads use PostgREST nested selects (e.g. `workout_exercises(*, workout_sets(*))`).

RLS policies use `auth.uid()`. The app auto-signs in on startup (`app/_layout.tsx`) using credentials from `.env`.

### Navigation Structure
```
app/_layout.tsx          ← Root Stack; handles auth init; wraps in AppDataProvider → AppReadyGate → WorkoutProvider
  (tabs)/
    index.tsx            ← Home: workout history + heatmap
    templates/           ← Template CRUD (nested Stack)
  select-template.tsx    ← Modal: pick template or start empty
  workout/
    active.tsx           ← Active workout screen
    exercise/[exerciseId].tsx  ← Per-exercise set logging
    summary.tsx          ← Post-workout summary
  [workoutId].tsx        ← Past workout detail
```

### Git Workflow
- Run `git add . && git commit` with a descriptive message whenever a feature is completed and the user confirms they're happy with it.
- Remote is `git@github.com:mfleckser/Git-Gains.git`. Push only when the user explicitly asks.

### Key Conventions
- Navigate home with `router.dismissAll()`, never `router.replace("/")`.
- All DB rows use snake_case; `lib/api.ts` maps them to camelCase TypeScript types from `lib/types.ts`.
- `Exercise.userId` being `undefined` means it's a global exercise; being set means user-created.
- Migration files must have unique timestamps — use `supabase migration new` to generate them, never create filenames manually.

### Environment Variables (`.env`)
```
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_KEY=   # publishable/anon key
EXPO_PUBLIC_USER_EMAIL=
EXPO_PUBLIC_USER_PASSWORD=
```
