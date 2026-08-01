import type { WorkoutTemplate } from "../types";
import {
  ActiveWorkout,
  initialWorkoutState,
  REST_TIME_S,
  restRemainingMs,
  workoutReducer,
  WorkoutState,
} from "../workoutReducer";

function startFromTemplate(): WorkoutState {
  const template: WorkoutTemplate = {
    id: "tmpl-1",
    name: "Push Day",
    exercises: [
      {
        exerciseId: "ex-bench",
        order: 0,
        targetSets: 3,
        targetReps: 8,
      },
    ],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  return workoutReducer(initialWorkoutState, {
    type: "START_WORKOUT",
    payload: { template },
  });
}

describe("workoutReducer", () => {
  test("START_WORKOUT with template seeds exercises and sets", () => {
    const state = startFromTemplate();
    expect(state.active).not.toBeNull();
    expect(state.completedWorkout).toBeNull();

    const workout = state.active!.workout;
    expect(workout.templateId).toBe("tmpl-1");
    expect(workout.templateName).toBe("Push Day");
    expect(workout.exercises).toHaveLength(1);

    const we = workout.exercises[0];
    expect(we.exerciseId).toBe("ex-bench");
    expect(we.annotation).toBe("stay");
    expect(we.sets).toHaveLength(3);
    expect(we.sets.map((s) => s.setNumber)).toEqual([1, 2, 3]);
    expect(we.sets.every((s) => s.reps === 8)).toBe(true);
    expect(we.sets.every((s) => s.weight === 0)).toBe(true);
    expect(we.sets.every((s) => !s.completed)).toBe(true);
  });

  test("START_WORKOUT without template produces empty exercises list", () => {
    const state = workoutReducer(initialWorkoutState, {
      type: "START_WORKOUT",
      payload: {},
    });
    expect(state.active?.workout.exercises).toEqual([]);
    expect(state.active?.workout.templateId).toBeUndefined();
  });

  test("ADD_SET appends new set inheriting weight/reps from last set", () => {
    let state = startFromTemplate();
    const we = state.active!.workout.exercises[0];
    // mutate last set via UPDATE_SET
    state = workoutReducer(state, {
      type: "UPDATE_SET",
      payload: {
        workoutExerciseId: we.id,
        setId: we.sets[2].id,
        field: "weight",
        value: 135,
      },
    });
    state = workoutReducer(state, {
      type: "ADD_SET",
      payload: { exerciseId: we.id },
    });

    const updated = state.active!.workout.exercises[0];
    expect(updated.sets).toHaveLength(4);
    const newSet = updated.sets[3];
    expect(newSet.setNumber).toBe(4);
    expect(newSet.weight).toBe(135);
    expect(newSet.reps).toBe(8);
    expect(newSet.completed).toBe(false);
  });

  test("ADD_SET returns state unchanged when no active workout", () => {
    const state = workoutReducer(initialWorkoutState, {
      type: "ADD_SET",
      payload: { exerciseId: "whatever" },
    });
    expect(state).toBe(initialWorkoutState);
  });

  test("TOGGLE_SET_COMPLETE flips the set's completed flag", () => {
    let state = startFromTemplate();
    const we = state.active!.workout.exercises[0];
    const target = we.sets[1];

    state = workoutReducer(state, {
      type: "TOGGLE_SET_COMPLETE",
      payload: { workoutExerciseId: we.id, setId: target.id },
    });
    let sets = state.active!.workout.exercises[0].sets;
    expect(sets[1].completed).toBe(true);
    expect(sets[0].completed).toBe(false);
    expect(sets[2].completed).toBe(false);

    state = workoutReducer(state, {
      type: "TOGGLE_SET_COMPLETE",
      payload: { workoutExerciseId: we.id, setId: target.id },
    });
    sets = state.active!.workout.exercises[0].sets;
    expect(sets[1].completed).toBe(false);
  });
});

describe("rest timer", () => {
  const T0 = new Date("2026-07-25T10:00:00Z").getTime();

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(T0);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  function toggleFirstSet(state: WorkoutState): WorkoutState {
    const we = state.active!.workout.exercises[0];
    return workoutReducer(state, {
      type: "TOGGLE_SET_COMPLETE",
      payload: { workoutExerciseId: we.id, setId: we.sets[0].id },
    });
  }

  test("START_WORKOUT leaves rest and currentExerciseId unset", () => {
    const state = startFromTemplate();
    expect(state.active!.rest).toBeNull();
    expect(state.active!.currentExerciseId).toBeNull();
  });

  test("completing a set starts rest; un-completing leaves it alone", () => {
    let state = toggleFirstSet(startFromTemplate());
    expect(state.active!.rest).toEqual({
      startedAt: T0,
      endsAt: T0 + REST_TIME_S * 1000,
      pausedAt: null,
    });

    jest.setSystemTime(T0 + 5_000);
    const started = state.active!.rest;
    state = toggleFirstSet(state);
    expect(state.active!.workout.exercises[0].sets[0].completed).toBe(false);
    expect(state.active!.rest).toBe(started);
  });

  test("pause freezes remaining, resume continues from it", () => {
    let state = toggleFirstSet(startFromTemplate());

    jest.setSystemTime(T0 + 20_000);
    state = workoutReducer(state, { type: "PAUSE_REST" });
    const frozen = restRemainingMs(state.active!.rest);
    expect(frozen).toBe((REST_TIME_S - 20) * 1000);

    // Time passes while paused; remaining must not move.
    jest.setSystemTime(T0 + 80_000);
    expect(restRemainingMs(state.active!.rest)).toBe(frozen);

    state = workoutReducer(state, { type: "RESUME_REST" });
    expect(state.active!.rest!.pausedAt).toBeNull();
    expect(restRemainingMs(state.active!.rest)).toBe(frozen);

    // The interval slides forward rather than stretching, so its length — the
    // rest duration the Live Activity renders — is unchanged.
    const { startedAt, endsAt } = state.active!.rest!;
    expect(endsAt - startedAt).toBe(REST_TIME_S * 1000);
  });

  test("ADJUST_REST shifts the deadline and clamps at zero remaining", () => {
    let state = toggleFirstSet(startFromTemplate());

    state = workoutReducer(state, { type: "ADJUST_REST", payload: { deltaS: 30 } });
    expect(restRemainingMs(state.active!.rest)).toBe((REST_TIME_S + 30) * 1000);

    state = workoutReducer(state, { type: "ADJUST_REST", payload: { deltaS: -9999 } });
    expect(restRemainingMs(state.active!.rest)).toBe(0);
  });

  test("ADJUST_REST with no rest yet seeds a paused timer at the default duration", () => {
    const state = workoutReducer(startFromTemplate(), {
      type: "ADJUST_REST",
      payload: { deltaS: 30 },
    });
    expect(state.active!.rest).toEqual({
      startedAt: T0,
      endsAt: T0 + (REST_TIME_S + 30) * 1000,
      pausedAt: T0,
    });
  });

  test("SET_CURRENT_EXERCISE is sticky and returns the same state when unchanged", () => {
    let state = startFromTemplate();
    const weId = state.active!.workout.exercises[0].id;

    state = workoutReducer(state, {
      type: "SET_CURRENT_EXERCISE",
      payload: { workoutExerciseId: weId },
    });
    expect(state.active!.currentExerciseId).toBe(weId);

    const same = workoutReducer(state, {
      type: "SET_CURRENT_EXERCISE",
      payload: { workoutExerciseId: weId },
    });
    expect(same).toBe(state);
  });

  test("finishing an exercise's last set clears it as the current exercise", () => {
    let state = startFromTemplate();
    const we = state.active!.workout.exercises[0];

    // Checking a set mid-exercise makes it current.
    state = workoutReducer(state, {
      type: "TOGGLE_SET_COMPLETE",
      payload: { workoutExerciseId: we.id, setId: we.sets[0].id },
    });
    expect(state.active!.currentExerciseId).toBe(we.id);

    state = workoutReducer(state, {
      type: "TOGGLE_SET_COMPLETE",
      payload: { workoutExerciseId: we.id, setId: we.sets[1].id },
    });
    expect(state.active!.currentExerciseId).toBe(we.id);

    // The last one finishes the exercise, so there is nothing left to work on.
    state = workoutReducer(state, {
      type: "TOGGLE_SET_COMPLETE",
      payload: { workoutExerciseId: we.id, setId: we.sets[2].id },
    });
    expect(state.active!.currentExerciseId).toBeNull();

    // Unchecking gives it back.
    state = workoutReducer(state, {
      type: "TOGGLE_SET_COMPLETE",
      payload: { workoutExerciseId: we.id, setId: we.sets[2].id },
    });
    expect(state.active!.currentExerciseId).toBe(we.id);
  });

  test("LOAD_WORKOUT defaults the fields missing from older persisted payloads", () => {
    const legacy = {
      workout: startFromTemplate().active!.workout,
      startedAt: new Date(T0),
    } as ActiveWorkout;

    const state = workoutReducer(initialWorkoutState, {
      type: "LOAD_WORKOUT",
      payload: legacy,
    });
    expect(state.active!.rest).toBeNull();
    expect(state.active!.currentExerciseId).toBeNull();
  });
});
