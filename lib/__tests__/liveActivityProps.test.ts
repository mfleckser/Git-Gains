import { deriveActivityProps, isExerciseComplete } from "../liveActivityProps";
import type { Exercise, WorkoutExercise, WorkoutSet } from "../types";
import type { ActiveWorkout } from "../workoutReducer";

const T0 = new Date("2026-07-25T10:00:00Z");

const exerciseMap = new Map<string, Exercise>([
  ["ex-bench", { id: "ex-bench", name: "Bench Press", muscleGroup: "Chest" }],
  ["ex-fly", { id: "ex-fly", name: "Cable Fly", muscleGroup: "Chest" }],
]);

function set(n: number, completed: boolean, weight = 0, reps = 0): WorkoutSet {
  return { id: `s${n}`, setNumber: n, weight, reps, completed };
}

function exercise(id: string, exerciseId: string, sets: WorkoutSet[]): WorkoutExercise {
  return { id, exerciseId, order: 0, sets, annotation: "stay" };
}

function activeWorkout(overrides: Partial<ActiveWorkout> = {}): ActiveWorkout {
  return {
    startedAt: T0,
    currentExerciseId: null,
    rest: null,
    workout: {
      id: "w1",
      templateName: "Push Day",
      startedAt: T0.toISOString(),
      exercises: [
        exercise("we-1", "ex-bench", [
          set(1, true, 185, 8),
          set(2, true, 185, 6),
          set(3, false),
        ]),
        exercise("we-2", "ex-fly", [set(1, false), set(2, false)]),
      ],
    },
    ...overrides,
  };
}

describe("isExerciseComplete", () => {
  test("requires at least one set", () => {
    expect(isExerciseComplete(exercise("we", "ex-bench", []))).toBe(false);
  });

  test("requires every set checked", () => {
    expect(isExerciseComplete(exercise("we", "ex-bench", [set(1, true), set(2, false)]))).toBe(
      false
    );
    expect(isExerciseComplete(exercise("we", "ex-bench", [set(1, true), set(2, true)]))).toBe(
      true
    );
  });
});

describe("deriveActivityProps", () => {
  test("no exercise selected: totals, next up, and no exercise fields", () => {
    const p = deriveActivityProps(activeWorkout(), exerciseMap);

    expect(p.title).toBe("Push Day");
    expect(p.startedAtMs).toBe(T0.getTime());
    expect(p.setsDone).toBe(2);
    expect(p.setsTotal).toBe(5);
    expect(p.progress).toBeCloseTo(2 / 5);
    expect(p.exerciseName).toBeNull();
    expect(p.setLabel).toBeNull();
    expect(p.lastSetSummary).toBeNull();
    expect(p.nextExerciseName).toBe("Bench Press");
  });

  test("falls back to a generic title for an empty workout", () => {
    const active = activeWorkout();
    delete active.workout.templateName;
    active.workout.exercises = [];
    const p = deriveActivityProps(active, exerciseMap);

    expect(p.title).toBe("Workout");
    expect(p.setsTotal).toBe(0);
    expect(p.progress).toBe(0);
    expect(p.nextExerciseName).toBeNull();
  });

  test("selected exercise reports the next unchecked set and the last logged one", () => {
    const p = deriveActivityProps(
      activeWorkout({ currentExerciseId: "we-1" }),
      exerciseMap
    );

    expect(p.exerciseName).toBe("Bench Press");
    expect(p.setLabel).toBe("Set 3 of 3");
    expect(p.lastSetSummary).toBe("185 × 6");
    // "Up next" skips the exercise already on screen.
    expect(p.nextExerciseName).toBe("Cable Fly");
  });

  test("a finished exercise pins the label to its last set rather than overflowing", () => {
    const active = activeWorkout({ currentExerciseId: "we-1" });
    active.workout.exercises[0].sets[2] = set(3, true, 175, 5);
    const p = deriveActivityProps(active, exerciseMap);

    expect(p.setLabel).toBe("Set 3 of 3");
    expect(p.lastSetSummary).toBe("175 × 5");
  });

  test("bodyweight sets render without a weight", () => {
    const active = activeWorkout({ currentExerciseId: "we-2" });
    active.workout.exercises[1].sets[0] = set(1, true, 0, 12);
    const p = deriveActivityProps(active, exerciseMap);

    expect(p.lastSetSummary).toBe("BW × 12");
  });

  test("rest timer fields pass through, including the paused marker", () => {
    const rest = { startedAt: 1000, endsAt: 151000, pausedAt: 5000 };
    const p = deriveActivityProps(activeWorkout({ rest }), exerciseMap);

    expect(p.restStartedAtMs).toBe(1000);
    expect(p.restEndsAtMs).toBe(151000);
    expect(p.restPausedAtMs).toBe(5000);
  });

  test("absent rest timer yields nulls, not zeroes", () => {
    const p = deriveActivityProps(activeWorkout(), exerciseMap);

    expect(p.restStartedAtMs).toBeNull();
    expect(p.restEndsAtMs).toBeNull();
    expect(p.restPausedAtMs).toBeNull();
  });

  test("survives an exercise missing from the catalog", () => {
    const active = activeWorkout({ currentExerciseId: "we-1" });
    active.workout.exercises[0].exerciseId = "ex-unknown";
    const p = deriveActivityProps(active, exerciseMap);

    expect(p.exerciseName).toBe("Exercise");
  });

  test("props are JSON-serializable, since they cross into the widget runtime", () => {
    const p = deriveActivityProps(
      activeWorkout({ currentExerciseId: "we-1", rest: { startedAt: 1, endsAt: 2, pausedAt: null } }),
      exerciseMap
    );

    expect(JSON.parse(JSON.stringify(p))).toEqual(p);
    for (const value of Object.values(p)) {
      expect(["string", "number", "object"]).toContain(typeof value);
      if (typeof value === "object") expect(value).toBeNull();
    }
  });
});
