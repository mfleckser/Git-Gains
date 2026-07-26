import { useEffect, useRef } from "react";
import WorkoutLiveActivity from "@/modules/workout-live-activity";
import { deriveActivityProps, type WorkoutActivityProps } from "./liveActivityProps";
import type { Exercise, Workout } from "./types";
import type { ActiveWorkout } from "./workoutReducer";

/** How long the finished-workout banner lingers before the system clears it. */
const SUMMARY_LINGER_S = 60;

/**
 * Mirrors the in-progress workout onto an iOS Live Activity.
 *
 * Updates are deduplicated against the last payload actually sent. That is what
 * keeps this off the ActivityKit update budget: the reducer fires on every note
 * keystroke, but the props derived from it rarely change, and both timers are
 * rendered natively by SwiftUI so nothing needs a per-second push. In practice
 * this reduces to one update per set checked, exercise opened, or rest
 * adjustment.
 *
 * `completedWorkout` is what distinguishes finishing from discarding, since both
 * clear `active` — a finish leaves the summary up briefly, a discard does not.
 */
export function useLiveActivity(
  active: ActiveWorkout | null,
  completedWorkout: Workout | null,
  exerciseMap: Map<string, Exercise>
) {
  const idRef = useRef<string | null>(null);
  const lastPropsRef = useRef<WorkoutActivityProps | null>(null);
  const lastSentRef = useRef<string | null>(null);
  const startingRef = useRef(false);
  const reclaimedRef = useRef(false);

  useEffect(() => {
    const native = WorkoutLiveActivity;
    if (!native) return;

    // A previous launch may have been killed with an activity still on the Lock
    // Screen. Adopt it if a workout is still in progress, otherwise clear it.
    if (!reclaimedRef.current) {
      reclaimedRef.current = true;
      const orphans = native.getActivityIds();
      if (orphans.length > 0) {
        if (active) {
          idRef.current = orphans[0];
          // Any extras are duplicates from a crash; drop them by ending all but
          // the one we just adopted.
          orphans
            .slice(1)
            .forEach((id) => native.end(id, null, null).catch(() => {}));
        } else {
          native.endAll().catch(() => {});
        }
      }
    }

    if (!active) {
      const id = idRef.current;
      if (!id) return;
      idRef.current = null;
      lastSentRef.current = null;
      const finalProps = lastPropsRef.current;
      lastPropsRef.current = null;
      native
        .end(id, completedWorkout ? finalProps : null, completedWorkout ? SUMMARY_LINGER_S : null)
        .catch(() => {});
      return;
    }

    const props = deriveActivityProps(active, exerciseMap);
    const serialized = JSON.stringify(props);
    if (serialized === lastSentRef.current) return;
    lastSentRef.current = serialized;
    lastPropsRef.current = props;

    if (idRef.current) {
      native.update(idRef.current, props).catch(() => {});
      return;
    }

    // `start` is async, so guard against a second dispatch landing before the id
    // comes back and spawning a duplicate activity.
    if (startingRef.current) return;
    startingRef.current = true;
    native
      .start(props)
      .then((id) => {
        idRef.current = id;
      })
      .catch(() => {
        // Live Activities are switched off for this app; stop retrying until the
        // props change again.
        lastSentRef.current = null;
      })
      .finally(() => {
        startingRef.current = false;
      });
  }, [active, completedWorkout, exerciseMap]);
}
