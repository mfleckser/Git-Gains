import type { Exercise, WorkoutExercise } from "./types";
import type { ActiveWorkout } from "./workoutReducer";

/**
 * Everything the Live Activity renders.
 *
 * The widget layout runs in an isolated JS runtime: it is serialized and
 * re-evaluated with only the SwiftUI globals in scope, so it cannot call
 * helpers or read module-level constants. Every display string is therefore
 * formatted here and passed across as a JSON-serializable primitive.
 */
export type WorkoutActivityProps = {
  /** Template name, or "Workout" for an empty one. */
  title: string;
  /** Epoch ms; drives the count-up elapsed timer. */
  startedAtMs: number;
  setsDone: number;
  setsTotal: number;
  /** 0..1, precomputed so the widget doesn't divide by zero. */
  progress: number;
  /** Null renders the no-exercise-selected layout. */
  exerciseName: string | null;
  /** "Set 3 of 4". */
  setLabel: string | null;
  /** "185 × 8" for the most recently completed set of this exercise. */
  lastSetSummary: string | null;
  nextExerciseName: string | null;
  restStartedAtMs: number | null;
  restEndsAtMs: number | null;
  /** Non-null renders the countdown frozen at the pause point. */
  restPausedAtMs: number | null;
};

/** An exercise is done when it has sets and all of them are checked. */
export function isExerciseComplete(we: WorkoutExercise): boolean {
  return we.sets.length > 0 && we.sets.every((s) => s.completed);
}

function formatSet(weight: number, reps: number): string {
  return weight > 0 ? `${weight} × ${reps}` : `BW × ${reps}`;
}

export function deriveActivityProps(
  active: ActiveWorkout,
  exerciseMap: Map<string, Exercise>
): WorkoutActivityProps {
  const exercises = active.workout.exercises;

  let setsDone = 0;
  let setsTotal = 0;
  for (const we of exercises) {
    setsTotal += we.sets.length;
    setsDone += we.sets.filter((s) => s.completed).length;
  }

  const current = active.currentExerciseId
    ? exercises.find((we) => we.id === active.currentExerciseId)
    : undefined;

  // The next set to work is the first unchecked one; once the exercise is
  // finished, keep pointing at the last set rather than falling off the end.
  let setLabel: string | null = null;
  let lastSetSummary: string | null = null;
  if (current && current.sets.length > 0) {
    const nextIdx = current.sets.findIndex((s) => !s.completed);
    const idx = nextIdx === -1 ? current.sets.length - 1 : nextIdx;
    setLabel = `Set ${idx + 1} of ${current.sets.length}`;

    const done = current.sets.filter((s) => s.completed);
    const last = done[done.length - 1];
    if (last) lastSetSummary = formatSet(last.weight, last.reps);
  }

  const next = exercises.find((we) => we.id !== current?.id && !isExerciseComplete(we));

  const rest = active.rest;

  return {
    title: active.workout.templateName ?? "Workout",
    startedAtMs: active.startedAt.getTime(),
    setsDone,
    setsTotal,
    progress: setsTotal > 0 ? setsDone / setsTotal : 0,
    exerciseName: current ? exerciseMap.get(current.exerciseId)?.name ?? "Exercise" : null,
    setLabel,
    lastSetSummary,
    nextExerciseName: next ? exerciseMap.get(next.exerciseId)?.name ?? "Exercise" : null,
    restStartedAtMs: rest?.startedAt ?? null,
    restEndsAtMs: rest?.endsAt ?? null,
    restPausedAtMs: rest?.pausedAt ?? null,
  };
}
