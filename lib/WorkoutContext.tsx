import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
} from "react";
import { saveWorkout } from "./api";
import { useAppData } from "./AppDataContext";
import type { Annotation, Workout, WorkoutTemplate } from "./types";
import { useLiveActivity } from "./useLiveActivity";
import {
  ActiveWorkout,
  initialWorkoutState,
  REST_TIME_S,
  workoutReducer,
} from "./workoutReducer";

type WorkoutContextValue = {
  active: ActiveWorkout | null;
  completedWorkout: Workout | null;
  startWorkout: (template?: WorkoutTemplate) => void;
  addExercise: (exerciseId: string) => void;
  addSet: (workoutExerciseId: string) => void;
  updateSet: (
    workoutExerciseId: string,
    setId: string,
    field: "weight" | "reps",
    value: number
  ) => void;
  toggleSetComplete: (workoutExerciseId: string, setId: string) => void;
  setAnnotation: (workoutExerciseId: string, annotation: Annotation) => void;
  setNotes: (workoutExerciseId: string, notes: string) => void;
  setCurrentExercise: (workoutExerciseId: string) => void;
  startRest: (durationS?: number) => void;
  pauseRest: () => void;
  resumeRest: () => void;
  adjustRest: (deltaS: number) => void;
  finishWorkout: () => void;
  discardWorkout: () => void;
  loadWorkout: (activeWorkout: ActiveWorkout) => void;
};

const WorkoutContext = createContext<WorkoutContextValue | null>(null);

export function WorkoutProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(workoutReducer, initialWorkoutState);
  const { refreshWorkouts, exerciseMap } = useAppData();

  useLiveActivity(state.active, state.completedWorkout, exerciseMap);

  useEffect(() => {
    AsyncStorage.setItem("current_workout", JSON.stringify(state.active));
  }, [state.active])

  const startWorkout = useCallback((template?: WorkoutTemplate) => {
    dispatch({ type: "START_WORKOUT", payload: { template } });
  }, []);

  const addExercise = useCallback((exerciseId: string) => {
    dispatch({ type: "ADD_EXERCISE", payload: { exerciseId } });
  }, []);

  const addSet = useCallback((workoutExerciseId: string) => {
    dispatch({ type: "ADD_SET", payload: { exerciseId: workoutExerciseId } });
  }, []);

  const updateSet = useCallback(
    (workoutExerciseId: string, setId: string, field: "weight" | "reps", value: number) => {
      dispatch({ type: "UPDATE_SET", payload: { workoutExerciseId, setId, field, value } });
    },
    []
  );

  const toggleSetComplete = useCallback((workoutExerciseId: string, setId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    dispatch({ type: "TOGGLE_SET_COMPLETE", payload: { workoutExerciseId, setId } });
  }, []);

  const setAnnotation = useCallback(
    (workoutExerciseId: string, annotation: Annotation) => {
      dispatch({ type: "SET_ANNOTATION", payload: { workoutExerciseId, annotation } });
    },
    []
  );

  const setNotes = useCallback(
    (workoutExerciseId: string, notes: string) => {
      dispatch({ type: "SET_NOTES", payload: { workoutExerciseId, notes } });
    }, []);

  const setCurrentExercise = useCallback((workoutExerciseId: string) => {
    dispatch({ type: "SET_CURRENT_EXERCISE", payload: { workoutExerciseId } });
  }, []);

  const startRest = useCallback((durationS: number = REST_TIME_S) => {
    dispatch({ type: "START_REST", payload: { durationS } });
  }, []);

  const pauseRest = useCallback(() => {
    dispatch({ type: "PAUSE_REST" });
  }, []);

  const resumeRest = useCallback(() => {
    dispatch({ type: "RESUME_REST" });
  }, []);

  const adjustRest = useCallback((deltaS: number) => {
    dispatch({ type: "ADJUST_REST", payload: { deltaS } });
  }, []);

  const finishWorkout = useCallback(() => {
    if (!state.active) return;
    const now = new Date();
    const durationSeconds = Math.floor(
      (now.getTime() - state.active.startedAt.getTime()) / 1000
    );
    const completed: Workout = {
      ...state.active.workout,
      finishedAt: now.toISOString(),
      durationSeconds,
    };
    dispatch({ type: "FINISH_WORKOUT", payload: completed });

    // Drop incomplete sets, then exercises left with no complete sets.
    const forSave: Workout = {
      ...completed,
      exercises: completed.exercises
        .map((ex) => ({
          ...ex,
          sets: ex.sets
            .filter((s) => s.completed)
            .map((s, i) => ({ ...s, setNumber: i + 1 })),
        }))
        .filter((ex) => ex.sets.length > 0),
    };

    saveWorkout(forSave).then(() => refreshWorkouts()).catch(console.error);
  }, [state.active, refreshWorkouts]);

  const discardWorkout = useCallback(() => {
    dispatch({ type: "DISCARD_WORKOUT" });
  }, []);

  const loadWorkout = useCallback((activeWorkout: ActiveWorkout) => {
    dispatch({ type: "LOAD_WORKOUT", payload: activeWorkout });
    router.navigate("/workout/active");
  }, []);

  const value = useMemo(() => ({
    active: state.active,
    completedWorkout: state.completedWorkout,
    startWorkout, addExercise, addSet, updateSet,
    toggleSetComplete, setAnnotation, finishWorkout,
    discardWorkout, loadWorkout, setNotes,
    setCurrentExercise, startRest, pauseRest, resumeRest, adjustRest
  }), [state.active, state.completedWorkout, startWorkout, addExercise, addSet, updateSet, toggleSetComplete, setAnnotation, finishWorkout, discardWorkout, loadWorkout, setNotes, setCurrentExercise, startRest, pauseRest, resumeRest, adjustRest]);


  return (
    <WorkoutContext.Provider
      value={value}
    >
      {children}
    </WorkoutContext.Provider>
  );
}

export function useWorkout(): WorkoutContextValue {
  const ctx = useContext(WorkoutContext);
  if (!ctx) throw new Error("useWorkout must be used within WorkoutProvider");
  return ctx;
}
