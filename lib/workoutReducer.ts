import type {
  Annotation,
  Workout,
  WorkoutExercise,
  WorkoutSet,
  WorkoutTemplate,
} from "./types";

/** Default rest between sets, in seconds. */
export const REST_TIME_S = 150;

export type RestTimer = {
  /**
   * Epoch ms the current rest period began. Only used as the lower bound of the
   * Live Activity's timer range; SwiftUI needs the full interval, not just the
   * deadline, and deriving it from `endsAt` breaks once the timer is adjusted.
   */
  startedAt: number;
  /** Epoch ms at which rest ends. */
  endsAt: number;
  /** Epoch ms the timer was paused at, or null when running. */
  pausedAt: number | null;
};

export type ActiveWorkout = {
  workout: Workout;
  startedAt: Date;
  /** WorkoutExercise.id of the exercise last opened. Sticky until another is opened. */
  currentExerciseId: string | null;
  rest: RestTimer | null;
};

/** An exercise is done when it has sets and all of them are checked. */
export function isExerciseComplete(we: WorkoutExercise): boolean {
  return we.sets.length > 0 && we.sets.every((s) => s.completed);
}

/** Milliseconds left on a rest timer, frozen at the pause point when paused. */
export function restRemainingMs(rest: RestTimer | null, now: number = Date.now()): number {
  if (!rest) return 0;
  return Math.max(0, rest.endsAt - (rest.pausedAt ?? now));
}

export type WorkoutState = {
  active: ActiveWorkout | null;
  completedWorkout: Workout | null;
};

export type WorkoutAction =
  | { type: "START_WORKOUT"; payload: { template?: WorkoutTemplate } }
  | { type: "ADD_EXERCISE"; payload: { exerciseId: string } }
  | { type: "ADD_SET"; payload: { exerciseId: string } }
  | {
      type: "UPDATE_SET";
      payload: {
        workoutExerciseId: string;
        setId: string;
        field: "weight" | "reps";
        value: number;
      };
    }
  | {
      type: "TOGGLE_SET_COMPLETE";
      payload: { workoutExerciseId: string; setId: string };
    }
  | {
      type: "SET_ANNOTATION";
      payload: { workoutExerciseId: string; annotation: Annotation };
    }
  | {
      type: "SET_NOTES";
      payload: { workoutExerciseId: string; notes: string };
    }
  | { type: "SET_CURRENT_EXERCISE"; payload: { workoutExerciseId: string } }
  | { type: "START_REST"; payload: { durationS: number } }
  | { type: "PAUSE_REST" }
  | { type: "RESUME_REST" }
  | { type: "ADJUST_REST"; payload: { deltaS: number } }
  | { type: "FINISH_WORKOUT"; payload: Workout }
  | { type: "DISCARD_WORKOUT" }
  | { type: "LOAD_WORKOUT"; payload: ActiveWorkout };

export const initialWorkoutState: WorkoutState = {
  active: null,
  completedWorkout: null,
};

export function generateId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function workoutReducer(state: WorkoutState, action: WorkoutAction): WorkoutState {
  switch (action.type) {
    case "START_WORKOUT": {
      const { template } = action.payload;
      const now = new Date();

      const exercises: WorkoutExercise[] = template
        ? template.exercises.map((te) => ({
            id: generateId(),
            exerciseId: te.exerciseId,
            order: te.order,
            sets: Array.from({ length: te.targetSets }, (_, i) => ({
              id: generateId(),
              setNumber: i + 1,
              weight: 0,
              reps: te.targetReps,
              completed: false,
            })),
            notes: te.notes,
            annotation: "stay",
          }))
        : [];

      const workout: Workout = {
        id: generateId(),
        templateId: template?.id,
        templateName: template?.name,
        startedAt: now.toISOString(),
        exercises,
      };

      return {
        ...state,
        active: { workout, startedAt: now, currentExerciseId: null, rest: null },
        completedWorkout: null,
      };
    }

    case "ADD_EXERCISE": {
      if (!state.active) return state;
      const { exerciseId } = action.payload;
      const newExercise: WorkoutExercise = {
        id: generateId(),
        exerciseId,
        order: state.active.workout.exercises.length,
        sets: [{ id: generateId(), setNumber: 1, weight: 0, reps: 0, completed: false }],
        annotation: "stay",
      };
      return {
        ...state,
        active: {
          ...state.active,
          workout: {
            ...state.active.workout,
            exercises: [...state.active.workout.exercises, newExercise],
          },
        },
      };
    }

    case "ADD_SET": {
      if (!state.active) return state;
      const { exerciseId: weId } = action.payload;
      const exercises = state.active.workout.exercises.map((we) => {
        if (we.id !== weId) return we;
        const lastSet = we.sets[we.sets.length - 1];
        const newSet: WorkoutSet = {
          id: generateId(),
          setNumber: we.sets.length + 1,
          weight: lastSet?.weight ?? 0,
          reps: lastSet?.reps ?? 0,
          completed: false,
        };
        return { ...we, sets: [...we.sets, newSet] };
      });
      return {
        ...state,
        active: { ...state.active, workout: { ...state.active.workout, exercises } },
      };
    }

    case "UPDATE_SET": {
      if (!state.active) return state;
      const { workoutExerciseId, setId, field, value } = action.payload;
      const exercises = state.active.workout.exercises.map((we) => {
        if (we.id !== workoutExerciseId) return we;
        const updatedSet = we.sets.find((s) => s.id === setId);
        const sets = we.sets.map((s) => {
          if (s.id === setId) return { ...s, [field]: value };
          return s;
        });
        return { ...we, sets };
      });
      return {
        ...state,
        active: { ...state.active, workout: { ...state.active.workout, exercises } },
      };
    }

    case "TOGGLE_SET_COMPLETE": {
      if (!state.active) return state;
      const { workoutExerciseId, setId } = action.payload;
      const wasCompleted =
        state.active.workout.exercises
          .find((we) => we.id === workoutExerciseId)
          ?.sets.find((s) => s.id === setId)?.completed ?? false;
      const exercises = state.active.workout.exercises.map((we) => {
        if (we.id !== workoutExerciseId) return we;
        const sets = we.sets.map((s) =>
          s.id === setId ? { ...s, completed: !s.completed } : s
        );
        return { ...we, sets };
      });
      // Checking a set starts rest; unchecking leaves the timer alone.
      const startedAt = Date.now();
      const rest = wasCompleted
        ? state.active.rest
        : { startedAt, endsAt: startedAt + REST_TIME_S * 1000, pausedAt: null };

      // Toggling a set makes that exercise the current one — except when the
      // toggle finished it, in which case there is nothing left to work on and
      // the Live Activity should fall back to showing the workout as a whole.
      // Unchecking a set on a finished exercise makes it current again.
      const toggled = exercises.find((we) => we.id === workoutExerciseId);
      const currentExerciseId =
        toggled && isExerciseComplete(toggled) ? null : workoutExerciseId;

      return {
        ...state,
        active: {
          ...state.active,
          rest,
          currentExerciseId,
          workout: { ...state.active.workout, exercises },
        },
      };
    }

    case "SET_CURRENT_EXERCISE": {
      if (!state.active) return state;
      const { workoutExerciseId } = action.payload;
      if (state.active.currentExerciseId === workoutExerciseId) return state;
      return { ...state, active: { ...state.active, currentExerciseId: workoutExerciseId } };
    }

    case "START_REST": {
      if (!state.active) return state;
      const startedAt = Date.now();
      return {
        ...state,
        active: {
          ...state.active,
          rest: {
            startedAt,
            endsAt: startedAt + action.payload.durationS * 1000,
            pausedAt: null,
          },
        },
      };
    }

    case "PAUSE_REST": {
      if (!state.active?.rest || state.active.rest.pausedAt !== null) return state;
      return {
        ...state,
        active: {
          ...state.active,
          rest: { ...state.active.rest, pausedAt: Date.now() },
        },
      };
    }

    case "RESUME_REST": {
      const rest = state.active?.rest;
      if (!state.active || !rest || rest.pausedAt === null) return state;
      // Slide the whole interval forward by the time spent paused, so its length
      // (and therefore the rest duration) is unchanged.
      const pausedFor = Date.now() - rest.pausedAt;
      return {
        ...state,
        active: {
          ...state.active,
          rest: {
            startedAt: rest.startedAt + pausedFor,
            endsAt: rest.endsAt + pausedFor,
            pausedAt: null,
          },
        },
      };
    }

    case "ADJUST_REST": {
      if (!state.active) return state;
      // Adjusting before any rest exists seeds a paused timer at the default duration,
      // so the idle "2:30" on the exercise screen stays adjustable.
      const now = Date.now();
      const rest = state.active.rest ?? {
        startedAt: now,
        endsAt: now + REST_TIME_S * 1000,
        pausedAt: now,
      };
      const floor = rest.pausedAt ?? now;
      return {
        ...state,
        active: {
          ...state.active,
          rest: { ...rest, endsAt: Math.max(floor, rest.endsAt + action.payload.deltaS * 1000) },
        },
      };
    }

    case "SET_ANNOTATION": {
      if (!state.active) return state;
      const { workoutExerciseId, annotation } = action.payload;
      const exercises = state.active.workout.exercises.map((we) =>
        we.id === workoutExerciseId ? { ...we, annotation } : we
      );
      return {
        ...state,
        active: { ...state.active, workout: { ...state.active.workout, exercises } },
      };
    }

    case "SET_NOTES": {
      if (!state.active) return state;
      const { workoutExerciseId, notes } = action.payload;
      const exercises = state.active.workout.exercises.map((we) =>
        we.id === workoutExerciseId ? { ...we, notes } : we
      );
      return {
        ...state,
        active: { ...state.active, workout: { ...state.active.workout, exercises } },
      };
    }

    case "FINISH_WORKOUT": {
      return { active: null, completedWorkout: action.payload };
    }

    case "DISCARD_WORKOUT": {
      return { active: null, completedWorkout: null };
    }

    case "LOAD_WORKOUT": {
      // Payloads persisted by older builds lack currentExerciseId/rest.
      const active: ActiveWorkout = {
        ...action.payload,
        currentExerciseId: action.payload.currentExerciseId ?? null,
        rest: action.payload.rest ?? null,
      };
      return { active, completedWorkout: null };
    }

    default:
      return state;
  }
}
